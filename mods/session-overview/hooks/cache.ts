import type { EngineInterface, ModelForkResult } from 'claude-code'

import type { Clock, Warm } from '../types'

// The prompt cache: how long this chat's cache stays warm, and an opt-in keep warm that pings it
// shortly before it expires. register.tsx calls in here from its hooks and draws the result.

const CLOCK = { plugin: 'session-overview', key: 'cache' } as const
const WARM = { plugin: 'session-overview', key: 'warm' } as const
const FIVE_MIN = 5 * 60_000
export const ONE_HOUR = 60 * 60_000

// Keep warm: one tiny fork about 45 s before the cache would go cold. A fork
// re-sends the main thread's last request with one line after it, so the API
// reads the chat from its cache and the cache's timer starts again.
const LEAD = 45_000
const MAX_PINGS = 30
const MAX_MS = 2 * 60 * 60_000
const MAX_FAILS = 3
const RETRY_MS = 20_000
// No `effort` on the fork: a level other than the session's can cost a full
// cache write on some models. Asking for haste in the prompt keeps the cache
// read and avoids paying for thinking.
const PING_PROMPT = 'You have no tools here. Reply with the single word ok, straight away, without thinking it over.'

// How much of the transcript's end is read to find the cache length.
const TAIL_BYTES = 600_000
// A turn.start that never got its turn.complete stops blocking the clock after this.
const STALE_TURN_MS = 30 * 60_000

// Turns that are not the person typing: they do not end keep warm.
const BACKGROUND = new Set(['task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'projects-relay', 'channel', 'coordinator', 'observer', 'observer-activity', 'auto-continuation'])

// Module variables reset on a reload; the clock itself lives in $.state.
let sid = ''
let home = ''
let transcript = ''
let detected: 'unknown' | '5m' | '1h' = 'unknown'
let workingSince = 0
// When the main chat's newest request started: at the turn's start, or after its last tool result.
let requestAt = 0
let pinging = false

export const short = (tokens: number) => `${Math.round(tokens / 1000)}k`
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const ago = (ms: number) => {
  const m = Math.floor(ms / 60_000)
  return m < 1 ? 'just now' : m === 1 ? '1 min ago' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
}

/** Whole minutes while there is plenty of time, seconds for the last two minutes: few redraws of the pane. */
export const leftLabel = (ms: number) => (ms > 120_000 ? `${Math.ceil(ms / 60_000)} min` : mmss(ms))
/** What the pane shows for this clock; the state is written only when this changes. */
const shown = (c: Clock, now: number) => {
  const left = c.lastUse + c.ttlMs - now
  return left > 0 ? leftLabel(left) : ago(-left)
}

function ttl(): Pick<Clock, 'ttlMs' | 'ttlSource'> {
  if (detected === '1h') return { ttlMs: ONE_HOUR, ttlSource: 'detected' }
  if (detected === '5m') return { ttlMs: FIVE_MIN, ttlSource: 'detected' }
  return { ttlMs: FIVE_MIN, ttlSource: 'default' }
}

export async function getClock($: EngineInterface): Promise<Clock | null> {
  return (await $.state.get(CLOCK)).value ?? null
}
async function setClock($: EngineInterface, c: Clock | null) {
  await $.state.set(CLOCK, c)
}
export async function getWarm($: EngineInterface): Promise<Warm | null> {
  return (await $.state.get(WARM)).value ?? null
}
async function setWarm($: EngineInterface, w: Warm | null) {
  await $.state.set(WARM, w)
  redrawSoon($)
}

function redrawSoon($: EngineInterface) {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The next tick redraws anyway.
  }
}

function toast($: EngineInterface, text: string) {
  try {
    $.ui.toast(text)
  } catch {
    // A toast is only a hint.
  }
}

async function isWorking($: EngineInterface) {
  if (!workingSince) return false
  if ((await $.clock.now()) - workingSince > STALE_TURN_MS) workingSince = 0
  return workingSince !== 0
}

// ---- Cache length (5 min or 1 h) ----
// The mod API reports cache writes but not their length, so the newest
// main-thread reply in this chat's transcript is read for it. Only the usage
// fields are looked at; nothing is kept or written.

async function findTranscript($: EngineInterface) {
  if (transcript || !home || !sid) return transcript
  const projects = `${home}/.claude/projects`
  for (const d of await $.fs.list(projects).catch(() => [])) {
    if (d.kind !== 'dir' || d.name.startsWith('.')) continue
    const path = `${projects}/${d.name}/${sid}.jsonl`
    if (await $.fs.exists(path)) {
      transcript = path
      break
    }
  }
  return transcript
}

async function readTail($: EngineInterface, path: string): Promise<string> {
  const { size } = await $.fs.stat(path)
  if (size > TAIL_BYTES) {
    try {
      const r = await $.process.run(['tail', '-c', String(TAIL_BYTES), path], { timeoutMs: 10_000 })
      if (r.exitCode === 0) return r.stdout.split('\n').slice(1).join('\n')
    } catch {
      // No `tail` here: fall through to a whole read while that is allowed.
    }
    if (size > 4 * 1024 * 1024) return ''
  }
  const text = String(await $.fs.read(path))
  return text.length > TAIL_BYTES ? text.slice(-TAIL_BYTES) : text
}

async function detect($: EngineInterface) {
  const path = await findTranscript($)
  if (!path) return
  const lines = (await readTail($, path)).split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i] ?? ''
    if (!line.includes('"assistant"')) continue
    let j: { type?: string; isSidechain?: boolean; message?: { usage?: { cache_creation?: Record<string, number> } } }
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    if (j?.type !== 'assistant' || j.isSidechain) continue
    const cc = j.message?.usage?.cache_creation ?? {}
    // A reply can write both: 1 h breakpoints come first, so the conversation's tail is on 5 min.
    if ((cc.ephemeral_5m_input_tokens ?? 0) > 0) return void (detected = '5m')
    if ((cc.ephemeral_1h_input_tokens ?? 0) > 0) return void (detected = '1h')
  }
}

// ---- Keep warm ----

export async function startWarm($: EngineInterface): Promise<'on' | 'none' | 'cold'> {
  const c = await getClock($)
  if (!c || !c.lastUse) return 'none'
  // A cold cache would be written whole again by the first ping: that is no keep warm.
  if ((await $.clock.now()) >= c.lastUse + c.ttlMs) return 'cold'
  await setWarm($, { startedAt: await $.clock.now(), pings: 0, read: 0, write: 0, output: 0, cold: false, error: '', sending: false, failures: 0, retryAt: 0 })
  return 'on'
}

export async function stopWarm($: EngineInterface, why: string, shout = true) {
  if (!(await getWarm($))) return
  await setWarm($, null)
  if (shout) toast($, why)
}

async function warmTick($: EngineInterface) {
  // Claimed before any await, so two ticks can never both send a ping.
  if (pinging) return
  pinging = true
  let sent = false
  try {
    const w = await getWarm($)
    if (!w || (await isWorking($))) return
    const now = await $.clock.now()
    if (now - w.startedAt >= MAX_MS) return stopWarm($, 'Keep warm stopped after 2 hours. Press Keep warm to start it again.')
    if (w.pings >= MAX_PINGS) return stopWarm($, `Keep warm stopped after ${MAX_PINGS} pings. Press Keep warm to start it again.`)
    if (now < w.retryAt) return
    const c = await getClock($)
    if (!c || !c.lastUse || c.lastUse + c.ttlMs - now > LEAD) return
    // Gone cold (a sleeping laptop, a slow ping): a ping now would rewrite the whole chat.
    if (now >= c.lastUse + c.ttlMs) return stopWarm($, 'Keep warm stopped: the cache had already gone cold.')
    sent = true
    void ping($, now, w.startedAt)
      .catch(() => undefined)
      .finally(() => {
        pinging = false
      })
  } finally {
    if (!sent) pinging = false
  }
}

// `gen` is the keep warm run this ping belongs to (its startedAt): a run stopped meanwhile is never written back.
async function ping($: EngineInterface, start: number, gen: number) {
  const w0 = await getWarm($)
  if (!w0 || w0.startedAt !== gen) return
  await setWarm($, { ...w0, sending: true })
  let r: ModelForkResult | null = null
  try {
    r = await $.model.fork({ prompt: PING_PROMPT })
  } catch {
    r = null
  }
  if (r && !r.isAnswered && r.reason === 'nothing-to-fork') {
    return stopWarm($, 'Keep warm stopped: there is no reply to keep warm yet.')
  }
  const w = await getWarm($)
  // Stopped (or restarted) while the ping was out: a prompt, the Stop button.
  if (!w || w.startedAt !== gen) return
  const n = w.pings + 1
  const usage = r && 'usage' in r ? r.usage : null
  const read = usage?.cache_read_input_tokens ?? 0
  const write = usage?.cache_creation_input_tokens ?? 0
  const output = usage?.output_tokens ?? 0
  // An answer, or a reply with no words, still read the chat: the timer restarted.
  const ok = r !== null && (r.isAnswered || r.reason === 'empty-reply')
  const now = await $.clock.now()
  if (ok) {
    await setWarm($, { ...w, pings: n, read, write, output, cold: write > read, error: '', sending: false, failures: 0, retryAt: 0 })
    const c = await getClock($)
    if (c) await setClock($, { ...c, lastUse: Math.max(c.lastUse, start), now })
  } else {
    const error = r && !r.isAnswered && r.reason === 'api-error' ? `${r.error}${r.status ? ` ${r.status}` : ''}` : r && !r.isAnswered ? r.reason : 'error'
    const failures = w.failures + 1
    await setWarm($, { ...w, pings: n, error, sending: false, failures, retryAt: now + RETRY_MS })
    if (failures >= MAX_FAILS) return stopWarm($, `Keep warm stopped: ${MAX_FAILS} pings in a row failed (${error}).`)
  }
  if (n >= MAX_PINGS) await stopWarm($, `Keep warm stopped after ${MAX_PINGS} pings. Press Keep warm to start it again.`)
}

export function warmLine(w: Warm, left: number): string {
  const parts = ['Keeping warm']
  if (w.sending) parts.push(`sending ping ${w.pings + 1}`)
  else if (w.pings === 0) parts.push(`first ping in ${leftLabel(left - LEAD)}`)
  else parts.push(`ping ${w.pings}/${MAX_PINGS}`, `next in ${leftLabel(left - LEAD)}`)
  if (w.error) parts.push(`last ping failed (${w.error}), retrying`)
  else if (w.pings > 0 && w.cold) parts.push(`cache had gone cold: rewrote ${short(w.write)} tokens`)
  else if (w.pings > 0) parts.push(`last ping read ${short(w.read)} cached, ${w.output} output tokens`)
  return parts.join(' · ')
}

// ---- Clock ----

// The API counts the cache's time from the start of a request, not from the end of its reply.
async function restart($: EngineInterface, usedAt: number) {
  // /clear goes on under a new session id with no session.start: find the new transcript.
  const id = await $.session.id().catch(() => sid)
  if (id && id !== sid) {
    sid = id
    transcript = ''
    detected = 'unknown'
  }
  const now = await $.clock.now()
  const { context } = await $.session.usage()
  await detect($).catch(() => undefined)
  // A queued message may have started the next turn while this one was being recorded.
  await setClock($, { lastUse: usedAt || now, ...ttl(), tokens: context.tokens ?? 0, now, isWorking: workingSince !== 0 })
}

// Runs every second, but writes (and so redraws) only when the shown time changes.
async function tick($: EngineInterface) {
  const c = await getClock($)
  if (!c || !c.lastUse) return
  if (c.isWorking) {
    // A turn that never reported its end stops blocking the clock.
    if (!(await isWorking($))) await setClock($, { ...c, isWorking: false, now: await $.clock.now() })
    return
  }
  const now = await $.clock.now()
  if (shown(c, now) !== shown(c, c.now)) await setClock($, { ...c, now })
}

// ---- what register.tsx calls ----

export async function startCache($: EngineInterface) {
  sid = await $.session.id()
  home = (await $.env.get('HOME').catch(() => undefined)) ?? ''
  transcript = ''
  detected = 'unknown'
  workingSince = 0
  requestAt = 0
  $.clock.every(1000, () => {
    void tick($).catch(() => undefined)
    void warmTick($).catch(() => undefined)
  })
}

/** A turn of the main chat began: the cache is in use, so the countdown waits for its end. */
export async function cacheTurnStart($: EngineInterface, text: string | undefined) {
  if (pinging && text === PING_PROMPT) return
  workingSince = await $.clock.now()
  requestAt = workingSince
  const c = await getClock($)
  if (c) await setClock($, { ...c, isWorking: true })
}

/** A tool of the main chat finished: the next request starts now. */
export async function cacheToolEnd($: EngineInterface) {
  requestAt = await $.clock.now()
}

/** A turn of the main chat ended: the cache's time runs from its last request. */
export async function cacheTurnEnd($: EngineInterface) {
  workingSince = 0
  await restart($, requestAt)
}

/** The person is back: their own message ends keep warm. Background turns do not. */
export async function cachePrompt($: EngineInterface, text: string, origin: string) {
  if (text.trim() === PING_PROMPT || BACKGROUND.has(origin)) return
  await stopWarm($, 'Keep warm stopped: you sent a message.')
}

export async function toggleWarm($: EngineInterface) {
  if (await getWarm($)) return stopWarm($, '', false)
  if ((await startWarm($)) === 'cold') toast($, 'The cache has already gone cold: nothing to keep warm.')
}

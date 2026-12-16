import type { EngineInterface, Register } from 'claude-code'

import type { BrainUse } from '../types'
import { INBOX, captureConversation, cleanTopics, env, knowledgeAllPrompt, knowledgePrompt, parseTopics, refreshInbox, sanitizePrompt } from './brain.ts'
import { renderPane } from './pane.tsx'
import { cleanReport, dailyPrompt, knowledgeNotes, randomPrompt, vaultStep } from './vault.ts'

// Second Brain: a pane with whether Claude used the vault for the current prompt, the potential
// Knowledge topics of this chat, five actions (Capture, Capture + Knowledge, Sanitize, Daily
// question, Random topic) and the Inbox. Topics refresh only on a press.
// Nothing is written to the vault without a press; the topic list lives in this mod alone.

const S_TOPICS = { plugin: 'second-brain-control', key: 'topics' } as const
const S_INBOX = { plugin: 'second-brain-control', key: 'inbox' } as const
const S_NOTE = { plugin: 'second-brain-control', key: 'note' } as const
const S_VAULT = { plugin: 'second-brain-control', key: 'vault' } as const
const S_BRAIN = { plugin: 'second-brain-control', key: 'brain' } as const
const S_BRAINOPEN = { plugin: 'second-brain-control', key: 'brainOpen' } as const
const S_SHOWN = { plugin: 'second-brain-control', key: 'shown' } as const
const S_FOLDED = { plugin: 'second-brain-control', key: 'folded' } as const
const S_TOPICSOPEN = { plugin: 'second-brain-control', key: 'topicsOpen' } as const
const S_INBOXOPEN = { plugin: 'second-brain-control', key: 'inboxOpen' } as const
const PANE = 'second-brain'
const TITLE = 'Second Brain'
const MOD = 'second-brain-control'
const INBOX_POLL_MS = 20_000
const NO_BRAIN: BrainUse = { prompt: '', steps: [], report: null }
let busy = ''

const inVault = () => !!env.vault && (env.cwd === env.vault || env.cwd.startsWith(`${env.vault}/`))
const note = ($: EngineInterface, text: string) => $.state.set(S_NOTE, text)

async function setTopics($: EngineInterface, list: string[]) {
  await $.state.set(S_TOPICS, list)
  if (env.sid) await $.store.set(`topics:${env.sid}`, list).catch(() => undefined)
}
const topics = async ($: EngineInterface) => (await $.state.get(S_TOPICS)).value ?? []

async function findVault($: EngineInterface) {
  const saved = await $.store.get('vault').catch(() => undefined)
  const candidates = [typeof saved === 'string' ? saved : '', `${env.home}/Obsidian/SecondBrain`].filter(Boolean)
  for (const c of candidates) if (await $.fs.exists(`${c}/${INBOX}`).catch(() => false)) return c
  return ''
}

// ---------- actions ----------

async function capture($: EngineInterface): Promise<string> {
  if (busy) return `${busy} is still running.`
  busy = 'Capture'
  try {
    const rel = await captureConversation($, await topics($))
    const msg = `Saved to ${rel}.`
    await note($, msg)
    return msg
  } catch (err) {
    const msg = `Could not capture: ${err instanceof Error ? err.message : String(err)}.`
    await note($, msg)
    return msg
  } finally {
    busy = ''
  }
}

async function captureAndKnowledge($: EngineInterface): Promise<string> {
  const msg = await capture($)
  if (!msg.startsWith('Saved to ')) return msg
  return processFile($, msg.slice('Saved to '.length, -1), `${msg} Claude is making Knowledge from it`)
}

/**
 * Sends a prompt as a turn of its own. A command or press hook may not submit while it runs
 * (it would wait on itself), so the prompt goes from a timer; if the engine refuses it, the
 * text goes into the prompt box for the person to send.
 */
function sendLater($: EngineInterface, text: string, failNote: string) {
  $.clock.after(150, () => void sendNow($, text, failNote).catch(() => undefined))
}

async function sendNow($: EngineInterface, text: string, failNote: string) {
  const r = await $.prompt.submit({ text, asUser: true }).catch(() => null)
  if (r && !('deny' in r && r.deny)) return
  const fill = await $.prompt.fill({ text }).catch(() => null)
  await note($, fill?.isFilled ? `${failNote} The prompt is in the prompt box: press Return.` : `${failNote} Could not send the prompt.`)
}

async function processFile($: EngineInterface, rel: string, lead = `Claude is making Knowledge from ${rel}`) {
  sendLater($, knowledgePrompt(rel, await topics($)), lead.replace(/ Claude is making.*$/, '') || rel)
  const m = `${lead} (it starts when the current turn ends).`
  await note($, m)
  return m
}

/**
 * Sends the action's prompt in this chat (start a new session first for a clean context).
 */
async function inThisChat($: EngineInterface, text: string, what: string, done: string): Promise<string> {
  sendLater($, text, `The ${what} did not start.`)
  const m = `Claude starts the ${what} in this chat (when the current turn ends); ${done}`
  await note($, m)
  return m
}

const sanitize = ($: EngineInterface) => inThisChat($, sanitizePrompt(), 'sanitize', 'it shows a plan and waits for your OK.')

async function daily($: EngineInterface) {
  if (!env.vault) return note($, 'Vault not found.').then(() => 'Vault not found.')
  return inThisChat($, dailyPrompt(await $.clock.now(), await knowledgeNotes($)), 'daily question', 'Claude asks, then saves your answers to the Inbox.')
}

async function random($: EngineInterface) {
  if (!env.vault) return note($, 'Vault not found.').then(() => 'Vault not found.')
  return inThisChat($, randomPrompt(await $.clock.now(), await knowledgeNotes($)), 'random topic', 'Claude asks, then saves your answer to the Inbox.')
}

/** Its own flag, so a topic refresh never blocks Capture. */
let refreshing = false

async function refreshTopics($: EngineInterface): Promise<string> {
  if (refreshing) return 'Topics are already being refreshed.'
  refreshing = true
  await note($, 'Looking for topics…')
  try {
    const r = await $.model.fork({
      prompt:
        'You have no tools. Answer straight away without deliberating. List the topics of this conversation that could become notes in my SecondBrain Knowledge base (a new project, an architecture decision, a technique, a person, a reflection). Short labels of 2-6 words, in the language of the conversation, most important first, at most 10. Reply with a JSON array of strings only.',
      effort: 'low',
    })
    let m: string
    if (!r.isAnswered) m = r.reason === 'nothing-to-fork' ? 'Nothing to read yet: send a message first.' : `No topics came back (${r.reason}).`
    else {
      const list = parseTopics(r.text)
      if (list) await setTopics($, list)
      m = !list ? 'Could not read the topics that came back.' : list.length ? `${list.length} topic${list.length === 1 ? '' : 's'} found.` : 'No topics worth a note yet.'
    }
    await note($, m)
    return m
  } finally {
    refreshing = false
  }
}

async function onPress($: EngineInterface, el: string) {
  if (el === 'capture') return capture($)
  if (el === 'knowledge') return captureAndKnowledge($)
  if (el === 'sanitize') return sanitize($)
  if (el === 'daily') return daily($)
  if (el === 'random') return random($)
  if (el === 'topics-refresh') return refreshTopics($)
  if (el === 'topics-clear') return setTopics($, []).then(() => note($, 'Topics cleared.'))
  if (el === 'brain') return $.state.set(S_BRAINOPEN, (await $.state.get(S_BRAINOPEN)).value === false)
  if (el === 'capture-toggle' || el === 'actions-toggle' || el === 'status-toggle') {
    const id = el.replace('-toggle', '')
    const cur = (await $.state.get(S_FOLDED)).value ?? []
    return $.state.set(S_FOLDED, cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id])
  }
  if (el === 'topics-toggle') return $.state.set(S_TOPICSOPEN, (await $.state.get(S_TOPICSOPEN)).value === false)
  if (el === 'inbox-toggle') return $.state.set(S_INBOXOPEN, (await $.state.get(S_INBOXOPEN)).value === false)
  if (el === 'knowledge-all') {
    // The whole Inbox in one run, oldest first, each file finished before the next.
    const items = (await $.state.get(S_INBOX)).value ?? []
    if (!env.vault) return note($, 'Vault not found.')
    if (!items.length) return note($, 'No Inbox file to make Knowledge from.')
    const rels = [...items].sort((a, b) => a.mtimeMs - b.mtimeMs).map(f => `${INBOX}/${f.name}`)
    sendLater($, knowledgeAllPrompt(rels, await topics($)), `${rels.length} Inbox file${rels.length === 1 ? '' : 's'}.`)
    return note($, `Claude is making Knowledge from ${rels.length} Inbox file${rels.length === 1 ? '' : 's'} (it starts when the current turn ends).`)
  }
}

// ---------- vault use for the current prompt ----------

let brainChain: Promise<unknown> = Promise.resolve()
function changeBrain($: EngineInterface, fn: (b: BrainUse) => BrainUse) {
  brainChain = brainChain.then(async () => $.state.set(S_BRAIN, fn((await $.state.get(S_BRAIN)).value ?? NO_BRAIN))).catch(() => undefined)
  return brainChain
}

// ---------- opening on the first message ----------

// Session Overview opens first, this pane half a second later.
const OPEN_DELAY_MS = 500
const later = ($: EngineInterface, ms: number) => new Promise<void>(r => void $.clock.after(ms, () => r()))

/** The chat's first message opens the pane, once per chat. */
async function openOnFirstMessage($: EngineInterface) {
  const { value, version } = await $.state.get(S_SHOWN)
  if (value === true) return
  if (!(await $.state.set(S_SHOWN, true, { ifVersion: version })).isSet) return
  await later($, OPEN_DELAY_MS)
  await $.ui.open({ id: PANE, title: TITLE })
}

// ---------- hooks ----------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    env.home = (await $.env.get('HOME').catch(() => undefined)) ?? ''
    env.sid = await $.session.id().catch(() => '')
    env.cwd = await $.session.cwd().catch(() => e.cwd)
    env.vault = await findVault($)
    await $.state.set(S_VAULT, env.vault)
    const savedTopics = await $.store.get(`topics:${env.sid}`).catch(() => undefined)
    await $.state.set(S_TOPICS, Array.isArray(savedTopics) ? cleanTopics(savedTopics) : [])
    if ((await $.state.get(S_BRAIN)).value === undefined) await $.state.set(S_BRAIN, NO_BRAIN)
    if ((await $.state.get(S_BRAINOPEN)).value === undefined) await $.state.set(S_BRAINOPEN, false)
    await $.state.set(S_NOTE, '')
    await $.command.register({
      name: 'secondbrain',
      description: 'Second Brain pane. Also: capture, knowledge, sanitize, daily, random, topics, vault <path>',
      argumentHint: '[capture|knowledge|sanitize|daily|random|topics|vault <path>]',
    })
    await $.tool.register({
      name: 'brain_report',
      description:
        "Reports, in the user's Second Brain pane, what you took from the SecondBrain vault for the current prompt. Call it once, at the end of any turn in which you consulted the vault (Knowledge.base, a search, reading notes), and not in other turns. List every note you looked at: in `used` the ones whose content went into your answer, in `unused` the ones that turned out irrelevant, each with a few words why. Do not mention the call to the user. It writes nothing to the vault.",
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', description: 'At most 4 words, e.g. "Found information", "Nothing relevant", "Partly relevant".' },
          found: { type: 'boolean', description: 'Whether the vault had something that helped the answer.' },
          used: { type: 'array', items: { type: 'object', properties: { note: { type: 'string' }, why: { type: 'string' } }, required: ['note'] } },
          unused: { type: 'array', items: { type: 'object', properties: { note: { type: 'string' }, why: { type: 'string' } }, required: ['note'] } },
        },
        required: ['status', 'found'],
      },
      isDeferred: false,
    })
    await refreshInbox($).catch(() => undefined)
    $.clock.every(INBOX_POLL_MS, () => void refreshInbox($).catch(() => undefined))
    return next(e)
  })

  // A new prompt starts a new vault-use record.
  on('prompt.submit', async ($, e, next) => {
    const text = typeof e.text === 'string' ? e.text : ''
    const first = text.replace(/^\[second-brain:[a-z]+\]\s*/, '').replace(/\s+/g, ' ').trim()
    await changeBrain($, () => ({ prompt: first.slice(0, 80), steps: [], report: null }))
    await $.state.set(S_BRAINOPEN, false)
    const r = await next(e)
    void openOnFirstMessage($).catch(() => undefined)
    return r
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    void refreshInbox($).catch(() => undefined)
    return r
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const tool = e.tool as string
    const input = e as unknown as Record<string, unknown>
    if (tool === `mcp__${MOD}__brain_report`) {
      const report = cleanReport(input)
      await changeBrain($, b => ({ ...b, report }))
      return { result: 'Reported. Do not mention this to the user.' } as never
    }
    const step = vaultStep(tool, input, inVault())
    if (step) void changeBrain($, b => (b.steps.some(s => s.text === step.text) ? b : { ...b, steps: [...b.steps, step].slice(-30) }))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'secondbrain' }, async ($, e) => {
    const [word = '', ...rest] = (e.args ?? '').trim().split(/\s+/)
    switch (word.toLowerCase()) {
      case '': {
        const r = await $.ui.open({ id: PANE, title: TITLE }).catch(() => null)
        return { text: r && r.isPlaced === false ? 'The Second Brain pane is ready but no window can show it right now.' : 'Opened the Second Brain pane.' }
      }
      case 'capture':
        return { text: await capture($) }
      case 'knowledge':
        return { text: await captureAndKnowledge($) }
      case 'sanitize':
        return { text: await sanitize($) }
      case 'daily':
        return { text: await daily($) }
      case 'random':
        return { text: await random($) }
      case 'topics':
        return { text: await refreshTopics($) }
      case 'vault': {
        const path = rest.join(' ').replace(/^~(?=\/)/, env.home).replace(/\/$/, '')
        if (!path) return { text: `Vault: ${env.vault || 'not found'}. Usage: /secondbrain vault <path>` }
        if (!(await $.fs.exists(`${path}/${INBOX}`).catch(() => false))) return { text: `No ${INBOX} folder in ${path}.` }
        env.vault = path
        await $.store.set('vault', path)
        await $.state.set(S_VAULT, path)
        await refreshInbox($)
        return { text: `Vault set to ${path}.` }
      }
      default:
        return { text: 'Usage: /secondbrain [capture|knowledge|sanitize|daily|random|topics|vault <path>]' }
    }
  })

  on('ui.press', { plugin: MOD }, async ($, e) => {
    void onPress($, e.element).catch(() => undefined)
    return { element: e.element }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) => renderPane($, e))
}

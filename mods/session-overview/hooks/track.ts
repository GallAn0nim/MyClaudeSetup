import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AgentCost, AgentStep, Detail, Shot, SkillUse, Snapshot, Tokens } from '../types'
import { imageTokens } from './downsize'
import type { ShrunkShot } from './downsize'
import { priceOf, shortModel, usageTotal, usageUsd } from './util'
import type { Usage } from './util'

const SNAP = { plugin: 'session-overview', key: 'snap' } as const
const DETAIL = { plugin: 'session-overview', key: 'detail' } as const
const NOW = { plugin: 'session-overview', key: 'now' } as const

// register.tsx declares the same atoms (same refs and shape tags): the engine lists state per file.
const EMPTY_TOKENS: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, turns: 0, usd: 0, model: '' }
const skills = atom({ plugin: 'session-overview', key: 'skills' } as const, [] as SkillUse[], { shape: 'skills-1' })
const tokens = atom({ plugin: 'session-overview', key: 'tokens' } as const, EMPTY_TOKENS, { shape: 'tokens-1' })
const agents = atom({ plugin: 'session-overview', key: 'agents' } as const, [] as AgentCost[], { shape: 'agents-2' })
const shots = atom({ plugin: 'session-overview', key: 'shots' } as const, [] as Shot[], { shape: 'shots-1' })

const MAX_SHOTS = 24
const MAX_STEPS = 50
let home = ''
let seq = 0
export const setHome = (h: string) => (home = h)
const thumbDir = () => `${home}/.claude/mods-tmp/session-overview`

// ---- usage ----

export async function readUsage($: EngineInterface) {
  const u = await $.session.usage()
  const snap: Snapshot = {
    tokens: typeof u.context.tokens === 'number' ? u.context.tokens : null,
    window: u.context.window,
    usd: typeof u.cost?.usd === 'number' ? u.cost.usd : null,
    limits: u.rateLimits.map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt ?? null })),
  }
  await $.state.set(SNAP, snap)
}

let lastDetail = 0
export async function readDetail($: EngineInterface, force = false) {
  const now = await $.clock.now()
  if (!force && now - lastDetail < 15_000) return
  lastDetail = now
  const u = await $.session.usage({ breakdown: 'summary' })
  const b = u.context.breakdown
  if (!b) return
  const servers = new Map<string, { server: string; tools: number; loaded: number; tokens: number }>()
  for (const t of b.mcpTools) {
    const s = servers.get(t.serverName) ?? { server: t.serverName, tools: 0, loaded: 0, tokens: 0 }
    s.tools += 1
    if (t.isLoaded) {
      s.loaded += 1
      s.tokens += t.tokens
    }
    servers.set(t.serverName, s)
  }
  const detail: Detail = {
    model: b.model,
    total: b.totalTokens,
    max: b.rawMaxTokens,
    autoCompactAt: b.isAutoCompactEnabled && typeof b.autoCompactThreshold === 'number' ? b.autoCompactThreshold : null,
    rows: b.categories.map(c => ({ name: c.name, tokens: c.tokens, kind: c.kind })),
    memory: b.memoryFiles.map(m => ({ path: m.path, type: m.type, tokens: m.tokens })),
    mcp: [...servers.values()].sort((a, z) => z.tokens - a.tokens),
    skills: {
      count: b.skills?.totalSkills ?? 0,
      tokens: b.skills?.tokens ?? 0,
      top: (b.skills?.skillFrontmatter ?? []).map(s => ({ name: s.name, tokens: s.tokens })).sort((a, z) => z.tokens - a.tokens),
    },
    agents: b.agents.map(a => ({ name: a.agentType, tokens: a.tokens })),
    at: now,
  }
  await $.state.set(DETAIL, detail)
}

// ---- skills, tokens, agents ----

export async function noteSkill($: EngineInterface, name: string) {
  const now = await $.clock.now()
  await update($, skills, list => {
    const had = list.find(s => s.name === name)
    const rest = list.filter(s => s.name !== name)
    return [...rest, { name, count: (had?.count ?? 0) + 1, last: now }]
  })
}

export async function noteMainTurn($: EngineInterface, u: Usage & { model: string }) {
  await update($, tokens, t => ({
    input: t.input + u.input_tokens,
    output: t.output + u.output_tokens,
    cacheRead: t.cacheRead + u.cache_read_input_tokens,
    cacheWrite: t.cacheWrite + u.cache_creation_input_tokens,
    turns: t.turns + 1,
    usd: t.usd + usageUsd(u, u.model),
    model: u.model || t.model,
  }))
}

const newAgent = (id: string, description: string, type: string, model: string, startedAt: number): AgentCost => ({
  id, description, type, model, phase: 'working', failure: '', tokens: 0, usd: 0, startedAt, endedAt: 0, count: 0, steps: [],
})

export async function addAgent($: EngineInterface, id: string, description: string, type: string, model: string) {
  const now = await $.clock.now()
  await update($, agents, list =>
    list.some(a => a.id === id)
      ? // Found first through its own tool calls: fill in what the spawn knows.
        list.map(a => (a.id === id ? { ...a, description, type, model: a.model || shortModel(model) } : a))
      : [...list, newAgent(id, description, type, shortModel(model), now)].slice(-50),
  )
}

// Steps are recorded one at a time, in the order they came: looking an agent up must not let a later step pass.
let stepChain: Promise<unknown> = Promise.resolve()

/** A subagent's tool call. */
export function noteAgentStep($: EngineInterface, id: string, step: AgentStep) {
  stepChain = stepChain.then(() => recordStep($, id, step)).catch(() => undefined)
  return stepChain
}

/** An agent whose spawn this mod has not seen yet is taken from the engine's list. */
async function recordStep($: EngineInterface, id: string, step: AgentStep) {
  if (!(await read($, agents)).some(a => a.id === id)) {
    const a = (await $.agent.list()).find(x => x.id === id)
    // The engine's own forks are in no list: leave them out.
    if (!a) return
    await addAgent($, id, a.description || 'Subagent', a.type || 'subagent', '')
  }
  // One that finished and was sent more work is working again.
  await update($, agents, list =>
    list.map(a => (a.id === id ? { ...a, phase: 'working' as const, failure: '', endedAt: 0, count: a.count + 1, steps: [...a.steps, step].slice(-MAX_STEPS) } : a)),
  )
}

/** A subagent's turn ended; `failure` says why when it did not end well. */
export async function noteAgentTurn($: EngineInterface, id: string, u: (Usage & { model: string }) | undefined, failure: string) {
  const now = await $.clock.now()
  await update($, agents, list => {
    const base = list.some(a => a.id === id) ? list : [...list, newAgent(id, 'Subagent', 'subagent', '', now)]
    return base.map(a =>
      a.id !== id
        ? a
        : {
            ...a,
            phase: failure ? ('failed' as const) : ('done' as const),
            failure,
            endedAt: now,
            model: u?.model ? shortModel(u.model) : a.model,
            tokens: a.tokens + (u ? usageTotal(u) : 0),
            usd: a.usd + (u ? usageUsd(u, u.model) : 0),
          },
    )
  })
}

/** While a subagent works: moves its time on, and notices one that was stopped without ending its turn. */
export async function pollAgents($: EngineInterface) {
  const working = (await read($, agents)).filter(a => a.phase === 'working')
  if (!working.length) return
  const now = await $.clock.now()
  await $.state.set(NOW, now)
  const listed = await $.agent.list()
  const over = new Map<string, string>()
  for (const a of working) {
    const status = listed.find(x => x.id === a.id)?.status
    if (status === 'killed') over.set(a.id, 'stopped before it finished')
    else if (status === 'failed') over.set(a.id, 'ended with an error')
    else if (status === 'completed' || (status === undefined && now - a.startedAt > 60_000)) over.set(a.id, '')
  }
  if (!over.size) return
  await update($, agents, list =>
    list.map(a => {
      const failure = over.get(a.id)
      return failure === undefined || a.phase !== 'working' ? a : { ...a, phase: failure ? ('failed' as const) : ('done' as const), failure, endedAt: now }
    }),
  )
}

// ---- downsized images ----

async function addShot($: EngineInterface, shot: Omit<Shot, 'thumb' | 'file'>, b64: string) {
  const full: Shot = { ...shot, thumb: '', file: '' }
  await update($, shots, list => [...list.filter(s => s.id !== shot.id), full].slice(-MAX_SHOTS))
  void makeThumb($, shot.id, b64).catch(() => undefined)
}

/** Records the pictures this mod shrank in one tool call, with what each saved. */
export async function noteShots($: EngineInterface, callId: string, tool: string, list: ShrunkShot[]) {
  const now = await $.clock.now()
  const price = priceOf((await read($, tokens)).model).input
  for (const [i, s] of list.entries()) {
    const before = imageTokens(s.w, s.h)
    const after = imageTokens(s.nw, s.nh)
    await addShot($, { id: `${callId}-${i}`, at: now, tool, w: s.w, h: s.h, nw: s.nw, nh: s.nh, before, after, usdSaved: ((before - after) * price) / 1e6 }, s.base64)
  }
}

// Decodes stdin, writes a 160 px PNG (terminal) and a 160 px JPEG (printed as base64).
const THUMB = `set -e
in="$1"; png="$2"; jpg="$3"
mkdir -p "$(dirname "$in")"
trap 'rm -f "$in" "$jpg"' EXIT
base64 -D > "$in"
sips -Z 160 -s format png "$in" --out "$png" >/dev/null
sips -Z 160 -s format jpeg -s formatOptions 60 "$in" --out "$jpg" >/dev/null
base64 -i "$jpg"`

async function makeThumb($: EngineInterface, id: string, b64: string) {
  if (!home) return
  seq += 1
  const stem = `${thumbDir()}/${Date.now()}-${seq}`
  const png = `${stem}.png`
  const r = await $.process.run(['/bin/sh', '-c', THUMB, 'sh', `${stem}-in`, png, `${stem}.jpg`], { stdin: b64, timeoutMs: 20_000 })
  if (r.exitCode !== 0) return
  const thumb = r.stdout.replace(/\s+/g, '')
  await update($, shots, list =>
    list.map(s => (s.id === id ? { ...s, thumb, file: png } : s)),
  )
}

export async function cleanThumbs($: EngineInterface) {
  if (!home) return
  await $.process.run(['/usr/bin/find', thumbDir(), '-type', 'f', '-mtime', '+2', '-delete'], { timeoutMs: 10_000 }).catch(() => undefined)
}

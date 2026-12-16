/** What `$.session.usage()` last answered, flattened for drawing. */
export type Snapshot = {
  /** Context tokens of the last response; null before the first one. */
  tokens: number | null
  window: number
  /** Session cost in US dollars; null where the host keeps no ledger. */
  usd: number | null
  limits: { kind: string; percentUsed: number; resetsAt: string | null }[]
}

/** The /context breakdown, kept small: the rows and the lists under them. */
export type Detail = {
  model: string
  total: number
  max: number
  autoCompactAt: number | null
  rows: { name: string; tokens: number; kind: string }[]
  memory: { path: string; type: string; tokens: number }[]
  mcp: { server: string; tools: number; loaded: number; tokens: number }[]
  skills: { count: number; tokens: number; top: { name: string; tokens: number }[] }
  agents: { name: string; tokens: number }[]
  /** Clock time it was measured. */
  at: number
}

export type SkillUse = { name: string; count: number; last: number }

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number; turns: number; usd: number; model: string }

/** One tool call of a subagent. */
export type AgentStep = {
  kind: 'Command' | 'Connector' | 'Read' | 'Write' | 'Search' | 'Skill' | 'Web' | 'Subagent' | 'Tool'
  /** For the step list: "register.tsx". */
  label: string
  /** For the live line: "Reading register.tsx". */
  live: string
}

export type AgentCost = {
  id: string
  description: string
  type: string
  model: string
  phase: 'working' | 'done' | 'failed'
  /** Why it failed; '' otherwise. */
  failure: string
  tokens: number
  usd: number
  startedAt: number
  /** 0 while it works. */
  endedAt: number
  /** Tool calls in all. */
  count: number
  /** The last of them, oldest first; the last one is the live step. */
  steps: AgentStep[]
}

export type Shot = {
  id: string
  at: number
  tool: string
  w: number
  h: number
  nw: number
  nh: number
  before: number
  after: number
  usdSaved: number
  /** Small JPEG, base64, for the desktop pane; empty until made or when it failed. */
  thumb: string
  /** The same thumbnail as a PNG file, for the terminal's Image. */
  file: string
}

export type Clock = {
  /** When the last main-chat reply ended, in ms. 0 before the first reply. */
  lastEnd: number
  /** How long the cache stays warm after a reply, in ms. */
  ttlMs: number
  /** detected: read from this chat's transcript. default: a 5 min guess. */
  ttlSource: 'detected' | 'default'
  /** Context tokens the next message re-sends. */
  tokens: number
  /** The clock's last tick, in ms, so the pane redraws. */
  now: number
  /** True while a turn of the main chat runs: the cache is in use. */
  isWorking: boolean
}

export type Warm = {
  /** When keep warm was turned on, in ms: it stops by itself 2 hours later. */
  startedAt: number
  /** Pings sent so far: it stops by itself after 30. */
  pings: number
  /** Cache read tokens of the last ping. */
  read: number
  /** Cache write tokens of the last ping. */
  write: number
  /** Output tokens of the last ping. */
  output: number
  /** True when the last ping had to write the chat to the cache again. */
  cold: boolean
  /** Why the last ping failed, or ''. */
  error: string
  /** True while a ping is out. */
  sending: boolean
  /** Failed pings in a row: it stops after 3. */
  failures: number
  /** No new ping before this time, in ms (after a failure). */
  retryAt: number
}

/** PrepareHandoff, from the press to the line to paste. */
export type Handoff = {
  phase: 'working' | 'ready' | 'failed'
  /** The saved file's absolute path. */
  path: string
  /** What to paste into a new chat. */
  line: string
  /** ready: what it cost. failed: why. */
  detail: string
}

/** This chat's pictures: seen in tool results, made smaller, and their estimated tokens before and after. */
export type Totals = { seen: number; shrunk: number; before: number; after: number }

declare module 'claude-code' {
  interface PluginState {
    'session-overview': {
      snap: Snapshot
      detail: Detail | null
      open: boolean
      skills: Shaped<SkillUse[]>
      tokens: Shaped<Tokens>
      agents: Shaped<AgentCost[]>
      shots: Shaped<Shot[]>
      now: number
      /** Ids of the subagents whose step list is open. */
      openAgents: string[]
      /** Ids of the sections folded shut. */
      folded: string[]
      /** True once the pane has been opened for this chat's first message. */
      shown: boolean
      cache: Clock | null
      warm: Warm | null
      handoff: Handoff | null
      totals: Totals
    }
  }
}

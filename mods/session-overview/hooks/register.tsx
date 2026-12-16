import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentCost, Detail, Shot, SkillUse, Snapshot, Tokens } from '../types'
import { ago, cachePrompt, cacheTurnEnd, cacheTurnStart, leftLabel, ONE_HOUR, short, startCache, toggleWarm, warmLine } from './cache'
import { downsize, downsizeCommand, startDownsize } from './downsize'
import { copyLine, HANDOFF_AT, prepareHandoff, startHandoff } from './handoff'
import { pickModel } from './models'
import { describeStep } from './steps'
import { addAgent, cleanThumbs, noteAgentStep, noteAgentTurn, noteMainTurn, noteShots, noteSkill, pollAgents, readDetail, readUsage, setHome } from './track'
import { at, bar, barSvg, cut, elapsed, span, thumbSvg, tok, usd } from './util'

// Session Overview: one side pane with this chat's numbers. Context (press it for the /context
// breakdown) against the 300k handoff line, with PrepareHandoff; tokens, price and
// the prompt cache's countdown with keep warm; the 5-hour and weekly limits; skills used;
// subagent costs (and which model they run on, models.ts); and the browser screenshots this mod shrinks, with what that saved.

const PANE = 'session-overview'
// State refs and atoms are written out in each file that uses them (the engine lists state per
// file), so these repeat track.ts: keep the refs and shape tags the same in both.
const SNAP = { plugin: 'session-overview', key: 'snap' } as const
const DETAIL = { plugin: 'session-overview', key: 'detail' } as const
const EMPTY_TOKENS: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, turns: 0, usd: 0, model: '' }
const skills = atom({ plugin: 'session-overview', key: 'skills' } as const, [] as SkillUse[], { shape: 'skills-1' })
const tokens = atom({ plugin: 'session-overview', key: 'tokens' } as const, EMPTY_TOKENS, { shape: 'tokens-1' })
const agents = atom({ plugin: 'session-overview', key: 'agents' } as const, [] as AgentCost[], { shape: 'agents-2' })
const shots = atom({ plugin: 'session-overview', key: 'shots' } as const, [] as Shot[], { shape: 'shots-1' })
const OPEN = { plugin: 'session-overview', key: 'open' } as const
const FOLDED = { plugin: 'session-overview', key: 'folded' } as const
const NOW = { plugin: 'session-overview', key: 'now' } as const
const OPENAGENTS = { plugin: 'session-overview', key: 'openAgents' } as const
const SHOWN = { plugin: 'session-overview', key: 'shown' } as const
const CACHE = { plugin: 'session-overview', key: 'cache' } as const
const WARM = { plugin: 'session-overview', key: 'warm' } as const
const HANDOFF = { plugin: 'session-overview', key: 'handoff' } as const
const TITLE = 'Session Overview'
const TICK_MS = 30_000
const AGENTS_MS = 2_000

// Muted tones that sit with Claude's own UI: terracotta accent, soft status colours.
const ACCENT = '#d97757'
const GOOD = '#7fb685'
const WARN = '#d4a24c'
const BAD = '#e0645c'
const COLD = '#6f9bd1'
// Behind every second subagent. See-through grey, so it suits both the light and dark look.
const STRIPE = '#8080802e'

let ticker: { cancel(): void } | null = null
let agentTicker: { cancel(): void } | null = null

const safe = (p: Promise<unknown>) => void p.catch(() => undefined)
const limitColor = (pct: number) => (pct >= 90 ? BAD : pct >= 70 ? WARN : GOOD)
const limitName = (kind: string) => (kind === 'five_hour' ? '5-hour limit' : kind === 'seven_day' ? 'Weekly limit' : kind === 'spend_limit' ? 'Spend limit' : kind.replace(/_/g, ' '))

/** The chat's first message opens the pane. */
async function openOnFirstMessage($: EngineInterface) {
  const { value, version } = await $.state.get(SHOWN)
  if (value === true) return
  if (!(await $.state.set(SHOWN, true, { ifVersion: version })).isSet) return
  await readUsage($).catch(() => undefined)
  safe(readDetail($, true))
  await $.ui.open({ id: PANE, title: TITLE })
}

async function toggleFold($: EngineInterface, id: string) {
  const { value: cur = [] } = await $.state.get(FOLDED)
  await $.state.set(FOLDED, cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id])
}

async function toggleSteps($: EngineInterface, id: string) {
  const { value: cur = [] } = await $.state.get(OPENAGENTS)
  await $.state.set(OPENAGENTS, cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id])
}

async function toggleDetail($: EngineInterface) {
  const { value: open = false } = await $.state.get(OPEN)
  await $.state.set(OPEN, !open)
  if (!open) await readDetail($, true)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    setHome((await $.env.get('HOME').catch(() => undefined)) ?? '')
    await $.command.register({ name: 'session-overview', description: 'Open the Session Overview side pane', immediate: true })
    await $.command.register({
      name: 'downsize',
      description: 'Screenshot shrinking: status. full: next screenshot at full size. all on|off: also shrink other tools\' images. scale 0.5, min 512',
      argumentHint: '[full|all on|all off|scale <0.2-0.9>|min <px>]',
      immediate: true,
    })
    await startDownsize($)
    safe(startCache($))
    safe(startHandoff($))
    safe(readUsage($))
    safe(cleanThumbs($))
    ticker?.cancel()
    agentTicker?.cancel()
    agentTicker = $.clock.every(AGENTS_MS, () => safe(pollAgents($)))
    ticker = $.clock.every(TICK_MS, () => {
      safe($.clock.now().then(n => $.state.set(NOW, n)))
      safe(readUsage($))
    })
    safe($.clock.now().then(n => $.state.set(NOW, n)))
    return next(e)
  })

  // Opens the pane on the chat's first message, once per chat. The person's message ends keep warm.
  on('prompt.submit', async ($, e, next) => {
    safe(cachePrompt($, e.text ?? '', e.origin?.kind ?? ''))
    const r = await next(e)
    void openOnFirstMessage($).catch(() => undefined)
    return r
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'session-overview' }, async $ => {
    await readUsage($).catch(() => undefined)
    safe(readDetail($, true))
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Session Overview opened.' }
  })

  on('command.run', { command: 'downsize' }, async ($, e) => ({ text: await downsizeCommand($, e.args ?? '') }))

  on('session.measure', async ($, e, next) => {
    const r = await next(e)
    safe(readUsage($))
    const { value: open = false } = await $.state.get(OPEN)
    if (open) safe(readDetail($))
    return r
  })

  on('skill.prompt', async ($, e, next) => {
    safe(noteSkill($, e.skill))
    return next(e)
  })

  // A subagent started without a model gets one from the list in models.ts.
  on('agent.spawn', async ($, e, next) => {
    const model = e.model ?? pickModel(e)
    const r = await next(model === e.model ? e : { ...e, model })
    const id = (r as { agentId?: string }).agentId
    if (id) safe(addAgent($, id, e.description || 'Subagent', e.subagentType || 'subagent', (r as { model?: string }).model ?? model ?? ''))
    return r
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) await cacheTurnStart($, e.text).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId) {
      const failure = e.isAborted ? 'stopped before it finished' : e.reason === 'error' ? 'ended with an error' : e.reason === 'refusal' ? 'refused the task' : ''
      safe(noteAgentTurn($, e.agentId, e.usage, failure))
    }
    else {
      if (e.usage) safe(noteMainTurn($, e.usage))
      // A subagent's turn does not touch the main chat's cache.
      safe(cacheTurnEnd($))
    }
    safe(readUsage($))
    return r
  }).catch(($, e, next) => next(e))

  // A subagent's call becomes its live step. Browser screenshots are shrunk before Claude reads
  // them; on any failure the original stands.
  on('tool.call', async ($, e, next) => {
    if (e.agentId) safe(noteAgentStep($, e.agentId, describeStep(e.tool, e as unknown as Record<string, unknown>)))
    const r = await next(e)
    const small = await downsize($, e.tool, e as unknown as Record<string, unknown>, r as Parameters<typeof downsize>[3])
    if (!small) return r
    safe(noteShots($, e.tool_use_id, e.tool, small.shots))
    return { result: small.result as never, context: small.context }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const { Box, Text, Button } = els
    const Svg = e.surface !== 'terminal' && 'Svg' in els ? els.Svg : null
    const Image = e.surface === 'terminal' && 'Image' in els ? els.Image : null

    const { value: snap = { tokens: null, window: 0, usd: null, limits: [] } as Snapshot } = await $.state.get(SNAP)
    const { value: detail = null } = await $.state.get(DETAIL)
    const { value: open = false } = await $.state.get(OPEN)
    const { value: folded = [] } = await $.state.get(FOLDED)
    const { value: now = Date.now() } = await $.state.get(NOW)
    const { value: cache = null } = await $.state.get(CACHE)
    const { value: warm = null } = await $.state.get(WARM)
    const { value: hand = null } = await $.state.get(HANDOFF)
    const skillList = await read($, skills)
    const tk = await read($, tokens)
    const agentList = await read($, agents)
    const { value: openAgents = [] } = await $.state.get(OPENAGENTS)
    const shotList = await read($, shots)

    const W = Math.max(30, e.props.bodyColumns)
    const px = Math.floor(W * 6.5)
    const barW = Math.max(10, W - 2)

    const meter = (key: string, frac: number, color: string, mark?: number) => {
      if (Svg) return <Svg key={key} source={barSvg(frac, px, color, mark, BAD)} alt={`${Math.round(frac * 100)}%`} width={px} height={10} />
      const [a, b] = bar(frac, barW)
      if (mark !== undefined && mark > 0 && mark < 1) {
        // Terminal: draw the mark as a red │ inside the bar.
        const m = Math.min(barW - 1, Math.round(mark * barW))
        const s = (a + b).split('')
        const filled = a.length
        return (
          <Text key={key}>
            <Text color={color}>{s.slice(0, Math.min(m, filled)).join('')}</Text>
            <Text dimColor>{s.slice(Math.min(m, filled), m).join('')}</Text>
            <Text color={BAD}>│</Text>
            <Text color={color}>{s.slice(m + 1, Math.max(m + 1, filled)).join('')}</Text>
            <Text dimColor>{s.slice(Math.max(m + 1, filled)).join('')}</Text>
          </Text>
        )
      }
      return (
        <Text key={key}>
          <Text color={color}>{a}</Text>
          <Text dimColor>{b}</Text>
        </Text>
      )
    }
    const head = (id: string, t: string, right?: string) => (
      <Box marginTop={1} flexDirection="row" justifyContent="space-between">
        <Button key={`fold-${id}`} plain onPress={() => safe(toggleFold($, id))}>
          <Text bold dimColor>{`${folded.includes(id) ? '▸' : '▾'} ${t.toUpperCase()}`}</Text>
        </Button>
        {right ? <Text dimColor>{right}</Text> : null}
      </Box>
    )
    const shut = (id: string) => folded.includes(id)
    const row = (key: string, left: string, right: string, dim = false) => (
      <Box key={key} flexDirection="row" justifyContent="space-between">
        <Text dimColor={dim}>{cut(left, Math.max(4, W - right.length - 1))}</Text>
        <Text dimColor={dim}>{right}</Text>
      </Box>
    )

    // ---- context ----
    const handoff = HANDOFF_AT
    const ctx = snap.tokens ?? 0
    const win = snap.window || 1
    const ctxPct = Math.round((ctx / win) * 100)
    const ctxColor = ctx >= handoff ? BAD : ctx >= handoff * 0.8 ? WARN : ACCENT
    const toHandoff = handoff - ctx

    // The button writes a handoff at any time, and stands out past the line; the result stays until the next one.
    const handoffRows = () => {
      const isBusy = hand?.phase === 'working'
      return (
        <Box flexDirection="column" marginTop={1}>
          {hand?.phase === 'ready' ? (
            <Box flexDirection="column">
              <Text color={GOOD}>✓ Handoff ready. Paste this into a new chat:</Text>
              <Text wrap="wrap">{hand.line}</Text>
              <Text dimColor wrap="wrap">{`${hand.detail} · file deleted after 2 days`}</Text>
            </Box>
          ) : null}
          {hand?.phase === 'failed' ? <Text color={BAD} wrap="wrap">{`Handoff failed: ${hand.detail}`}</Text> : null}
          {isBusy ? <Text color={ACCENT}>Preparing the handoff with Sonnet 5.5…</Text> : null}
          <Box flexDirection="row" gap={1}>
            {hand?.phase === 'ready' ? <Button key="handoff-copy" label="Copy line" variant="primary" onPress={() => safe(copyLine($, hand.line, e.surface))} /> : null}
            {!isBusy ? (
              <Button key="handoff-prepare" label="PrepareHandoff" variant={toHandoff > 0 || hand?.phase === 'ready' ? 'secondary' : 'primary'} onPress={() => safe(prepareHandoff($))} />
            ) : null}
          </Box>
        </Box>
      )
    }

    // ---- prompt cache ----
    const cacheRows = () => {
      if (!cache?.lastEnd) return row('cache', 'Prompt cache', 'after the first reply', true)
      const left = cache.lastEnd + cache.ttlMs - cache.now
      const length = cache.ttlSource === 'detected' ? (cache.ttlMs === ONE_HOUR ? '1 h' : '5 min') : '5 min?'
      const isWarm = cache.isWorking || left > 0
      const color = cache.isWorking ? GOOD : left <= 0 ? COLD : left <= 60_000 ? BAD : left < cache.ttlMs / 2 ? WARN : GOOD
      const label = cache.isWorking ? 'in use' : left > 0 ? `warm for ${leftLabel(left)}` : `cold · ${ago(-left)}`
      return (
        <Box flexDirection="column" marginTop={1}>
          <Box flexDirection="row" justifyContent="space-between">
            <Text>{`Prompt cache · ${length}`}</Text>
            <Text color={color}>{label}</Text>
          </Box>
          {isWarm ? null : <Text dimColor wrap="wrap">{`next message re-writes ${short(cache.tokens)} (${cache.ttlMs === ONE_HOUR ? '2×' : '1.25×'})`}</Text>}
          {warm ? <Text color={warm.cold || warm.error ? BAD : COLD} wrap="wrap">{warmLine(warm, left)}</Text> : null}
          {isWarm || warm ? (
            <Box flexDirection="row">
              <Button key="keepwarm" label={warm ? 'Stop keeping warm' : 'Keep warm'} onPress={() => safe(toggleWarm($))} />
            </Box>
          ) : null}
        </Box>
      )
    }

    const detailRows = (d: Detail) => {
      const used = d.rows.filter(r => r.kind === 'used').sort((a, z) => z.tokens - a.tokens)
      const other = d.rows.filter(r => r.kind !== 'used')
      return (
        <Box flexDirection="column" borderStyle="round" paddingX={1} marginTop={1}>
          <Text dimColor>
            {d.model} · {tok(d.total)} / {tok(d.max)}
            {d.autoCompactAt ? ` · autocompact at ${tok(d.autoCompactAt)}` : ''}
          </Text>
          {used.map(r => row(`r-${r.name}`, r.name, `${tok(r.tokens)} · ${Math.round((r.tokens / d.max) * 100)}%`))}
          {other.map(r => row(`o-${r.name}`, r.name, tok(r.tokens), true))}
          {d.memory.length > 0 && <Text bold>Memory files</Text>}
          {d.memory.map(m => row(`m-${m.path}`, `${m.type} · ${m.path.split('/').slice(-2).join('/')}`, tok(m.tokens), true))}
          {d.mcp.length > 0 && <Text bold>MCP servers</Text>}
          {d.mcp.map(s => row(`s-${s.server}`, `${s.server} (${s.loaded}/${s.tools} loaded)`, tok(s.tokens), true))}
          {d.skills.count > 0 && <Text bold>Skill listing · {d.skills.count} skills · {tok(d.skills.tokens)}</Text>}
          {d.skills.top.slice(0, 8).map(s => row(`k-${s.name}`, s.name, tok(s.tokens), true))}
          {d.agents.length > 0 && <Text bold>Agent types</Text>}
          {d.agents.map(a => row(`a-${a.name}`, a.name, tok(a.tokens), true))}
          <Button key="refresh" plain onPress={() => safe(Promise.all([readDetail($, true), readUsage($)]))}>
            <Text dimColor>↻ Refresh breakdown</Text>
          </Button>
        </Box>
      )
    }

    // ---- tokens ----
    const sessionTok = tk.input + tk.output + tk.cacheRead + tk.cacheWrite
    const agentTok = agentList.reduce((n, a) => n + a.tokens, 0)
    const agentUsd = agentList.reduce((n, a) => n + a.usd, 0)

    const agentCard = (a: AgentCost, i: number) => {
      const isOpen = openAgents.includes(a.id)
      const [mark, color] = a.phase === 'working' ? ['●', ACCENT] : a.phase === 'done' ? ['✓', GOOD] : ['✗', BAD]
      const time = elapsed((a.endedAt || Math.max(now, a.startedAt)) - a.startedAt)
      const live = a.steps[a.steps.length - 1]?.live ?? 'Getting started'
      return (
        <Box key={`ag-${a.id}`} flexDirection="column" paddingBottom={1} backgroundColor={i % 2 && e.surface !== 'terminal' ? STRIPE : undefined}>
          <Box flexDirection="row" justifyContent="space-between">
            <Text>
              <Text color={color}>{mark}</Text> {cut(a.description, W - 12)}
            </Text>
            <Text dimColor>{a.usd ? `~${usd(a.usd)}` : '…'}</Text>
          </Box>
          <Text dimColor>
            {'  '}
            {cut([a.type, a.model, a.tokens ? `${tok(a.tokens)} tok` : '', time].filter(Boolean).join(' · '), W - 2)}
          </Text>
          {a.phase === 'working' ? <Text color={ACCENT}>{`  ${cut(live, W - 2)}`}</Text> : null}
          {a.phase === 'failed' ? <Text color={BAD}>{`  ${cut(a.failure, W - 2)}`}</Text> : null}
          {a.steps.length ? (
            <Button key={`steps-${a.id}`} plain onPress={() => safe(toggleSteps($, a.id))}>
              <Text dimColor>{`  ${isOpen ? '▾' : '▸'} ${a.count} step${a.count === 1 ? '' : 's'}`}</Text>
            </Button>
          ) : null}
          {isOpen && a.count > a.steps.length ? <Text dimColor>{`    ${a.count - a.steps.length} older not kept`}</Text> : null}
          {isOpen
            ? a.steps.map((s, i) => (
                <Text key={`st-${a.id}-${i}`}>
                  <Text dimColor>{`    ${s.kind.padEnd(10)}`}</Text>
                  {cut(s.label, W - 14)}
                </Text>
              ))
            : null}
        </Box>
      )
    }

    // ---- images ----
    const savedTok = shotList.reduce((n, s) => n + (s.before - s.after), 0)
    const savedUsd = shotList.reduce((n, s) => n + s.usdSaved, 0)
    const cols = Math.max(1, Math.floor(W / 18))
    const thumbPx = Math.floor((px - (cols - 1) * 8) / cols)
    const thumb = (s: (typeof shotList)[number]) => {
      const label = `−${tok(s.before - s.after)} · ${usd(s.usdSaved)}`
      const size = s.w ? `${s.w}×${s.h}→${s.nw || '?'}×${s.nh || '?'}` : ''
      const pic = Svg && s.thumb ? (
        <Svg source={thumbSvg(s.thumb, thumbPx, Math.round(thumbPx * 0.62))} alt={`Screenshot from ${s.tool}`} width={thumbPx} height={Math.round(thumbPx * 0.62)} />
      ) : Image && s.file ? (
        <Image source={{ file: s.file, format: 'png' }} columns={16} rows={5} alt="screenshot" />
      ) : (
        <Text dimColor>▢ picture</Text>
      )
      return (
        <Box key={`shot-${s.id}`} flexDirection="column" width={Math.floor(W / cols)} marginBottom={1}>
          {pic}
          <Text color={GOOD}>{cut(label, Math.floor(W / cols) - 1)}</Text>
          {size && <Text dimColor>{cut(size, Math.floor(W / cols) - 1)}</Text>}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" width={W}>
        <Box flexDirection="row" justifyContent="space-between">
          <Button key="ctx" plain onPress={() => safe(toggleDetail($))}>
            <Text dimColor>{open ? '▾ ' : '▸ '}</Text>
            <Text bold>Context</Text>
          </Button>
          <Text>
              {snap.tokens === null ? (
                <Text dimColor>no reading yet</Text>
              ) : (
                <Text>
                  {tok(ctx)} <Text dimColor>/ {tok(win)} · </Text>
                  {ctxPct}%
                </Text>
              )}
          </Text>
        </Box>
        {meter('ctx-bar', ctx / Math.max(win, handoff), ctxColor, handoff / Math.max(win, handoff))}
        <Box flexDirection="row" justifyContent="space-between">
          <Text dimColor>
            <Text color={BAD}>│</Text> Handoff at {tok(handoff)}
          </Text>
          <Text color={toHandoff <= 0 ? BAD : undefined} dimColor={toHandoff > 0}>
            {toHandoff > 0 ? `${tok(toHandoff)} to go` : `${tok(-toHandoff)} past`}
          </Text>
        </Box>
        {handoffRows()}
        {open && (detail ? detailRows(detail) : <Text dimColor>Measuring…</Text>)}

        {head('session', 'Session')}
        {shut('session') ? null : (
        <Box flexDirection="column">
        {row('price', 'Price (/cost)', snap.usd === null ? '—' : usd(snap.usd))}
        {row('tok', `Tokens · ${tk.turns} turn${tk.turns === 1 ? '' : 's'}`, tok(sessionTok + agentTok))}
        {row('tok-io', '  in / out', `${tok(tk.input)} / ${tok(tk.output)}`, true)}
        {row('tok-cache', '  cache read / write', `${tok(tk.cacheRead)} / ${tok(tk.cacheWrite)}`, true)}
        {agentTok > 0 && row('tok-agents', '  subagents', tok(agentTok), true)}
        {cacheRows()}
        </Box>
        )}

        {head('limits', 'Limits')}
        {shut('limits') ? null : (
        <Box flexDirection="column">
        {snap.limits.length === 0 && <Text dimColor>No reading yet (only on a subscription, after a reply).</Text>}
        {snap.limits.map((l, i) => (
          <Box key={`lim-${l.kind}`} flexDirection="column" marginTop={i ? 1 : 0}>
            <Box flexDirection="row" justifyContent="space-between">
              <Text>{limitName(l.kind)}</Text>
              <Text color={l.percentUsed >= 70 ? limitColor(l.percentUsed) : undefined}>{l.percentUsed}%</Text>
            </Box>
            {meter(`lim-b-${l.kind}`, l.percentUsed / 100, limitColor(l.percentUsed))}
            {l.resetsAt && (
              <Text dimColor>
                resets in {span(Date.parse(l.resetsAt) - now)} · {at(l.resetsAt, now)}
              </Text>
            )}
          </Box>
        ))}
        </Box>
        )}

        {head('skills', 'Skills used', skillList.length ? String(skillList.length) : undefined)}
        {shut('skills') ? null : (
        <Box flexDirection="column">
        {skillList.length === 0 && <Text dimColor>None yet.</Text>}
        {[...skillList].sort((a, z) => z.last - a.last).map(s => row(`sk-${s.name}`, s.name, s.count > 1 ? `×${s.count}` : '', false))}
        </Box>
        )}

        {head('agents', 'Subagents', agentList.length ? `${agentList.length} · ~${usd(agentUsd)}` : undefined)}
        {shut('agents') ? null : (
        <Box flexDirection="column">
        {agentList.length === 0 && <Text dimColor>None yet.</Text>}
        {agentList.map(agentCard)}
        </Box>
        )}

        {head('images', 'Downsized images', shotList.length ? String(shotList.length) : undefined)}
        {shut('images') ? null : (
        <Box flexDirection="column">
        {shotList.length === 0 ? (
          <Text dimColor>None yet. Shrunk browser screenshots show here.</Text>
        ) : (
          <Box flexDirection="column">
            <Text color={GOOD}>
              Saved ~{tok(savedTok)} tokens · ~{usd(savedUsd)} on first read
            </Text>
            <Box flexDirection="row" flexWrap="wrap" marginTop={1}>
              {[...shotList].reverse().map(thumb)}
            </Box>
          </Box>
        )}
        </Box>
        )}
      </Box>
    )
  })
}

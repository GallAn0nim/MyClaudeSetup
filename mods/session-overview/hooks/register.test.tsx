import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { pickModel } from './models'

const PANE = {
  plugin: 'session-overview',
  component: 'Pane',
  requestId: 'session-overview',
  props: { title: 'Session Overview', isFocused: false, bodyColumns: 44, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
} as const

const USAGE = {
  startedAt: 0,
  context: { tokens: 120_000, window: 1_000_000, percent: 12 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 42, resetsAt: '2030-01-01T12:00:00Z' },
    { kind: 'seven_day', percentUsed: 81.5, resetsAt: '2030-01-04T09:00:00Z' },
  ],
  cost: { usd: 3.21 },
}

test('the pane draws context, limits, price, turns, skills and agents on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'session-overview' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: USAGE }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('skill.prompt', (_, e) => ({ text: e.text }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure?.({ context: USAGE.context, rateLimits: USAGE.rateLimits, cost: USAGE.cost, changed: ['context'] } as never).catch?.(() => undefined)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /120k \/ 1\.00M/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Handoff at 300k/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /\$3\.21/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /5-hour limit/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Weekly limit/ })).toBeDefined()
    await ui.unmount()
  }
})

const TURN = { answer: 'hi', durationMs: 10, isAborted: false, turnId: 't1', reason: 'answer' } as const

type World = { tokens: number; files: Map<string, string>; asks: { model: string; effort?: string; prompt: string }[]; rows: string[]; forks: number; sipsFail?: boolean; gate?: Promise<void> }
const world = (over: Partial<World> = {}): World => ({ tokens: 320_000, files: new Map(), asks: [], rows: [], forks: 0, ...over })

function engine(on: On, w: World) {
  mock.store(on)
  const clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'sid-1' }))
  on('session.cwd', () => ({ value: '/Users/me/work' }))
  on('env.get', () => ({ value: '/Users/me' }))
  on('session.usage', async () => {
    await w.gate
    return { value: { startedAt: 0, context: { tokens: w.tokens, window: 1_000_000 }, rateLimits: [], cost: { usd: 1 } } } as never
  })
  on('session.messages', () => ({ value: [{ role: 'user', text: 'Please build the thing', toolUses: [] }, { role: 'assistant', text: 'Built it.', toolUses: [{ tool: 'Bash', input: { command: 'make' }, text: 'exit 2', isError: true }] }] }) as never)
  on('session.append', (_, e, next) => {
    const c = e.message.content
    w.rows.push(typeof c === 'string' ? c : JSON.stringify(c))
    return next(e)
  })
  on('fs.exists', (_, e) => ({ value: w.files.has(e.path) }) as never)
  on('fs.list', () => ({ value: [] }) as never)
  on('fs.read', (_, e) => ({ value: w.files.get(e.path) ?? '' }) as never)
  on('fs.write', (_, e) => {
    w.files.set(e.path, String(e.text))
    return { value: undefined } as never
  })
  on('process.run', (_, e) => {
    if (e.argv[0] === '/usr/bin/find') return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    if (w.sipsFail) return { value: { exitCode: 1, stdout: '', stderr: 'boom' } } as never
    return { value: { exitCode: 0, stdout: `IN 1600 1000\nOUT 800 500\n${SMALL}\n`, stderr: '' } } as never
  })
  on('model.complete', (_, e) => {
    w.asks.push({ model: e.model, effort: e.effort, prompt: e.prompt })
    return { value: { isAnswered: true, text: '# Handoff: build the thing\n\nkey sk-abcdefghijklmnopqrstuvwx', usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } as never
  })
  on('model.fork', () => {
    w.forks += 1
    return { value: { isAnswered: true, text: 'ok', usage: { input_tokens: 5, output_tokens: 1, cache_read_input_tokens: 150_000, cache_creation_input_tokens: 0 } } } as never
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('tool.call', () => ({ result: { content: [{ type: 'text', text: 'Screenshot size: 1600x1000' }, { type: 'image', data: BIG, mimeType: 'image/png' }] }, context: ['note from beneath'] }) as never)
  return clock
}

const BIG = 'iVBORbig'
const SMALL = 'iVBORsmall=='
const begin = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

test('PrepareHandoff is there before 300k too', async ($, on) => {
  const w = world({ tokens: 20_000 })
  const clock = engine(on, w)
  await begin($)
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'handoff-prepare' } as never)
  await clock.settle()
  await ui.unmount()
  expect(w.asks).toHaveLength(1)
})

test('PrepareHandoff asks Sonnet 5.5 at medium, saves the file and puts the line in the chat', async ($, on) => {
  const w = world()
  const clock = engine(on, w)
  await begin($)
  await clock.settle()
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'handoff-prepare' } as never)
  await clock.settle()
  await ui.unmount()
  expect(w.asks).toHaveLength(1)
  expect(w.asks[0]?.model).toBe('claude-sonnet-5-5')
  expect(w.asks[0]?.effort).toBe('medium')
  expect(w.asks[0]?.prompt).toContain('Please build the thing')
  expect(w.asks[0]?.prompt).toContain('ERROR: exit 2')
  const [path] = [...w.files.keys()]
  expect(path).toMatch(/^\/Users\/me\/.claude\/handoffs\/.*build-the-thing\.md$/)
  expect(w.files.get(path!)).toContain('<secret removed>')
  expect(w.rows.join()).toContain(`Kontynuuj pracę. Tu masz podsumowanie ostatniej sesji: ${path}`)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Handoff ready/ })).toBeDefined()
  await ui.unmount()
})

test('the cache counts down in the pane, then shows cold', async ($, on) => {
  const clock = engine(on, world())
  await begin($)
  await $.turn.complete(TURN as never)
  await clock.settle()
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /warm for 5 min/ })).toBeDefined()
  await ui.unmount()
  await clock.advance(6 * 60_000)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^cold · 1 min ago/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /re-writes 320k/ })).toBeDefined()
  await ui.unmount()
})

test('a queued message that starts at once keeps the cache in use', async ($, on) => {
  const w = world()
  const clock = engine(on, w)
  await begin($)
  await $.turn.complete(TURN as never)
  await clock.settle()
  // Reading the usage takes a moment, so the next turn starts before the last one is recorded.
  let open = () => {}
  w.gate = new Promise<void>(r => (open = r))
  await $.turn.complete(TURN as never)
  await $.turn.start({ text: 'queued', turnId: 't2' } as never)
  open()
  await clock.settle()
  await clock.advance(6 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^in use$/ })).toBeDefined()
  await ui.unmount()
})

test('keep warm pings before the cache goes cold and stops on a message', async ($, on) => {
  const w = world()
  const clock = engine(on, w)
  await begin($)
  await $.turn.complete(TURN as never)
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'keepwarm' } as never)
  await clock.settle()
  await ui.unmount()
  await clock.advance(4 * 60_000)
  expect(w.forks).toBe(0)
  await clock.advance(30_000)
  expect(w.forks).toBe(1)
  await $.prompt.submit({ text: 'hello', origin: { kind: 'human' } } as never)
  await clock.advance(10 * 60_000)
  expect(w.forks).toBe(1)
})

test('a subagent shows its live step and time, then its steps, and a failure', async ($, on) => {
  const clock = engine(on, world())
  let status = 'running'
  on('agent.spawn', () => ({ agentId: 'a1', model: 'claude-haiku-5-5' }) as never)
  on('agent.list', () => ({ value: [{ id: 'a1', description: 'Check links', type: 'Explore', status }] }) as never)
  await begin($)
  await $.agent.spawn({ description: 'Check links', subagentType: 'Explore', prompt: 'x' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/a/README.md', agentId: 'a1', tool_use_id: 't1' } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls', description: 'List files', agentId: 'a1', tool_use_id: 't2' } as never)
  await clock.advance(42_000)
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Running: List files/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Explore · Haiku 5\.5 · 0:42/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /README\.md/ })).toBe(undefined)
  await ui.press({ key: 'steps-a1' } as never)
  await clock.settle()
  await ui.unmount()
  status = 'killed'
  await clock.advance(2_000)
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /README\.md/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /stopped before it finished/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Running: List files/ })).toBe(undefined)
  await ui.unmount()
})

test('every second subagent has a background, except in the terminal', async ($, on) => {
  const clock = engine(on, world())
  let n = 0
  on('agent.spawn', () => ({ agentId: `a${++n}`, model: 'claude-haiku-5-5' }) as never)
  on('agent.list', () => ({ value: ['a1', 'a2', 'a3'].map(id => ({ id, description: id, type: 'Explore', status: 'running' })) }) as never)
  await begin($)
  for (const description of ['a1', 'a2', 'a3']) await $.agent.spawn({ description, subagentType: 'Explore', prompt: 'x' } as never)
  await clock.settle()
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const striped: boolean[] = []
    for (const id of ['a1', 'a2', 'a3']) {
      const card = (await ui.find({ key: `ag-${id}` } as never)) as unknown as { props: { backgroundColor?: string } } | undefined
      expect(card).toBeDefined()
      striped.push(Boolean(card?.props.backgroundColor))
    }
    expect(striped).toEqual([false, surface === 'desktop', false])
    await ui.unmount()
  }
})

test('a subagent with no model named gets the cheaper one from the list', async () => {
  const spawn = (subagentType: string, description: string, over: object = {}) =>
    pickModel({ subagentType, description, provider: { plugin: 'engine', tier: 'core' }, parentModel: 'claude-opus-5-5', fork: false, ...over } as never)
  expect(spawn('Explore', 'Find the config')).toBe('sonnet')
  expect(spawn('Explore', 'Podsumowanie historii gita')).toBe('haiku')
  expect(spawn('general-purpose', 'Summarize the report')).toBe('haiku')
  // Harder work, and types not on the list, stay as they are.
  expect(spawn('general-purpose', 'Summarize and fix the parser')).toBe(undefined)
  expect(spawn('general-purpose', 'Review the parser')).toBe(undefined)
  for (const hard of ['Summarize, fix the parser', 'List security bugs in auth', 'Summarize root cause of crash', 'Translate parser to Rust', 'Podsumuj błędy w logach']) {
    expect(spawn('general-purpose', hard)).toBe(undefined)
  }
  // Still easy, and a hard search falls back to its type's model.
  for (const easy of ['List all config files', 'Translate the README to Polish', 'Count TODO comments', 'Streść notatkę']) {
    expect(spawn('general-purpose', easy)).toBe('haiku')
  }
  expect(spawn('Explore', 'List security bugs in auth')).toBe('sonnet')
  expect(spawn('Plan', 'Summarize the plan')).toBe(undefined)
  expect(spawn('claude-code-guide', 'Find a setting')).toBe(undefined)
  // A named model, a fork, the person's own agent and a cheaper chat are left alone.
  expect(spawn('Explore', 'Find it', { model: 'opus' })).toBe(undefined)
  expect(spawn('Explore', 'Find it', { fork: true })).toBe(undefined)
  expect(spawn('Explore', 'Find it', { provider: { plugin: 'mine', tier: 'user' } })).toBe(undefined)
  expect(spawn('Explore', 'Find it', { parentModel: 'claude-haiku-5-5' })).toBe(undefined)
})

test('the picked model reaches the spawn, and a named one is kept', async ($, on) => {
  engine(on, world())
  const asked: unknown[] = []
  on('agent.spawn', (_, e) => {
    asked.push(e.model)
    return { agentId: `a${asked.length}`, model: e.model ?? 'claude-opus-5-5' } as never
  })
  await begin($)
  const base = { description: 'Find the config', subagentType: 'Explore', prompt: 'x', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'claude-opus-5-5', fork: false }
  await $.agent.spawn(base as never)
  await $.agent.spawn({ ...base, model: 'opus' } as never)
  expect(asked).toEqual(['sonnet', 'opus'])
})

const call = (tool: string) => ({ tool, action: 'screenshot', tool_use_id: 'tu1' }) as never
type Shot = { result: { content: Array<{ data?: string; text?: string }> }; context?: string[] }

test('a browser screenshot is shrunk, keeps its frame and shows in the pane', async ($, on) => {
  const clock = engine(on, world())
  await begin($)
  const r = (await $.tool.call(call('mcp__Claude_Browser__computer'))) as unknown as Shot
  expect(r.result.content[1]?.data).toBe(SMALL)
  expect(r.result.content[0]?.text).toContain('Screenshot size: 800x500 0.5-scale view; coordinate frame: 1600x1000')
  expect(r.context?.[0]).toBe('note from beneath')
  expect(r.context?.[1]).toContain('shrank this screenshot')
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Saved ~/ })).toBeDefined()
  await ui.unmount()
})

test('other tools are shrunk only after /downsize all on; /downsize full lets one through', async ($, on) => {
  engine(on, world())
  await begin($)
  const data = async (tool: string) => ((await $.tool.call(call(tool))) as unknown as Shot).result.content[1]?.data
  expect(await data('mcp__some_server__get_image')).toBe(BIG)
  await $.command.run({ command: 'downsize', args: 'all on' } as never)
  expect(await data('mcp__some_server__get_image')).toBe(SMALL)
  await $.command.run({ command: 'downsize', args: 'full' } as never)
  expect(await data('mcp__Claude_Browser__computer')).toBe(BIG)
  expect(await data('mcp__Claude_Browser__computer')).toBe(SMALL)
})

test('when shrinking fails the original passes through', async ($, on) => {
  engine(on, world({ sipsFail: true }))
  await begin($)
  const r = (await $.tool.call(call('mcp__claude-in-chrome__computer'))) as unknown as Shot
  expect(r.result.content[1]?.data).toBe(BIG)
  expect(r.context).toEqual(['note from beneath'])
})

test('the chat\'s first message opens the pane, once', async ($, on) => {
  const opened: string[] = []
  const clock = mock.clock(on, { now: 0 })
  on('command.register', (_, e) => ({ value: { command: (e as { name: string }).name } }))
  on('ui.open', (_, e) => {
    opened.push((e as { id: string }).id)
    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 1_000_000, percent: 0 }, rateLimits: [] } }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened.filter(id => id === 'session-overview')).toHaveLength(0)
  for (let i = 0; i < 3; i += 1) await $.prompt.submit({ text: `message ${i}` } as never)
  // Opening runs after the hook returns: later messages give it time to land.
  for (let i = 0; i < 5; i += 1) await $.prompt.submit({ text: 'more' } as never)
  // The panes open in a fixed order, each after its own delay on the clock.
  await clock.advance(2000)
  for (let i = 0; i < 3; i += 1) await $.prompt.submit({ text: 'later' } as never)
  expect(opened.filter(id => id === 'session-overview')).toHaveLength(1)
})

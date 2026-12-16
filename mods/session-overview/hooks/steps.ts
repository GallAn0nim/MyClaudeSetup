import type { AgentStep } from '../types'
import { cut } from './util'

// What a subagent's tool call is called in the pane: its kind, a short label for the step list,
// and plain words for the live line.

const base = (p: string) => p.split('/').filter(Boolean).pop() ?? p
const oneLine = (t: string) => t.replace(/\s+/g, ' ').trim()
const titleCase = (s: string) => s.split(/[-_\s]+/).filter(Boolean).map(w => w[0]!.toUpperCase() + w.slice(1)).join(' ')

/** "mcp__notion__get_page" reads "Notion: get page"; a server named by a random id reads "Connector". */
function connector(tool: string): AgentStep {
  const [, server = '', ...rest] = tool.split('__')
  const name = /^[0-9a-f]{8}-[0-9a-f-]*$/i.test(server) ? 'Connector' : titleCase(server.replace(/^(plugin_[^_]+_|claude_ai_)/i, '')) || 'Connector'
  const words = rest.join(' ').replace(/[-_]+/g, ' ')
  return { kind: 'Connector', label: `${name}: ${words}`, live: `${name}: ${words}` }
}

export function describeStep(tool: string, args: Record<string, unknown>): AgentStep {
  const s = (k: string) => (typeof args[k] === 'string' ? cut(oneLine(args[k] as string), 120) : '')
  const file = (verb: string, kind: AgentStep['kind'], key = 'file_path'): AgentStep => {
    const name = base(s(key)) || 'a file'
    return { kind, label: name, live: `${verb} ${name}` }
  }
  if (tool.startsWith('mcp__')) return connector(tool)
  switch (tool) {
    case 'Read':
      return file('Reading', 'Read')
    case 'Write':
      return file('Writing', 'Write')
    case 'Edit':
    case 'MultiEdit':
      return file('Editing', 'Write')
    case 'NotebookEdit':
      return file('Editing', 'Write', 'notebook_path')
    case 'Grep':
    case 'Glob':
      return { kind: 'Search', label: s('pattern') || 'files', live: `Searching files for ${s('pattern') || 'a pattern'}` }
    case 'Bash': {
      const label = s('description') || s('command') || 'a command'
      return { kind: 'Command', label, live: `Running: ${label}` }
    }
    case 'WebSearch':
      return { kind: 'Web', label: s('query') || 'web search', live: `Searching the web: ${s('query')}` }
    case 'WebFetch': {
      const host = /^https?:\/\/([^/]+)/.exec(s('url'))?.[1] ?? 'a web page'
      return { kind: 'Web', label: host, live: `Opening ${host}` }
    }
    case 'Skill':
      return { kind: 'Skill', label: s('skill') || 'a skill', live: `Using the skill ${s('skill')}` }
    case 'Agent':
    case 'Task':
      return { kind: 'Subagent', label: s('description') || 'a subagent', live: `Starting a subagent: ${s('description')}` }
    default:
      return { kind: 'Tool', label: tool, live: `Using ${tool}` }
  }
}

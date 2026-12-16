import type { AgentSpawnInput } from 'claude-code'

// Which model a subagent runs on when Claude names none. Left alone, it would take the chat's
// model, so plain searches and summaries would run on Opus. Edit the two lists to change it.

type Tier = 'haiku' | 'sonnet'

/** By agent type. Types not listed keep their own model, or the chat's. */
const BY_TYPE: Record<string, Tier> = {
  Explore: 'sonnet',
}

// Easy work, told by how the agent's short description starts (English or Polish).
const EASY = /^(summar|translat|count\b|list\b|streszcz|streść|podsum|przetłumacz|tłumacz|policz|wylistuj|wypisz)/i
const EASY_TYPES = new Set(['Explore', 'general-purpose', 'claude'])
// A second job in the description ("Summarize and fix") means it is not only easy work.
const MORE_WORK = /[,;&+]|\b(and|then|plus|i|oraz|potem)\b/i
// Words that mean judgement or code, however simply the description starts ("List security bugs").
const HARD =
  /bug|error|fail|crash|cause|secur|vulnerab|risk|fix|debug|review|refactor|\bcode|parser|błąd|błęd|awari|przyczyn|bezpiecz|ryzyk|napraw|popraw|\bkod|\b(rust|python|typescript|javascript|java|kotlin|swift|golang|sql)\b|\bto go\b|c#|c\+\+/i

const rank = (model: string) => (/haiku/i.test(model) ? 0 : /sonnet/i.test(model) ? 1 : 2)

type Spawn = Pick<AgentSpawnInput, 'subagentType' | 'description' | 'provider' | 'parentModel' | 'fork'> & Partial<Pick<AgentSpawnInput, 'model' | 'isTeammate' | 'workflow' | 'resume'>>

/** The cheaper model for this subagent, or undefined to leave the choice as it is. */
export function pickModel(e: Spawn): Tier | undefined {
  // A model named in the call always wins, and only built-in agent types are touched:
  // the person's own agents and plugins' agents may set a model in their definition.
  if (e.model || e.fork || e.resume || e.isTeammate || e.workflow || e.provider?.tier !== 'core') return undefined
  const text = (e.description ?? '').trim()
  const isEasy = EASY_TYPES.has(e.subagentType) && EASY.test(text) && !MORE_WORK.test(text) && !HARD.test(text)
  const tier = isEasy ? 'haiku' : BY_TYPE[e.subagentType]
  // Only ever down: a chat on Haiku keeps its subagents on Haiku.
  return tier && rank(tier) < rank(e.parentModel ?? '') ? tier : undefined
}

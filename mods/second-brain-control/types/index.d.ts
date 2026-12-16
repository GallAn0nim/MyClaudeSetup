/** One file in the vault's 00-Inbox. */
export type InboxItem = { name: string; size: number; mtimeMs: number }

/** One thing Claude did in the vault while answering the current prompt. */
export type BrainStep = { kind: 'base' | 'skill' | 'search' | 'read' | 'cli'; text: string }

/** What Claude said it took from the vault (the report tool). */
export type BrainReport = {
  /** A short status, e.g. "Found information". */
  status: string
  found: boolean
  used: { note: string; why: string }[]
  unused: { note: string; why: string }[]
}

/** Vault use for the current prompt; reset when a new prompt is sent. */
export type BrainUse = { prompt: string; steps: BrainStep[]; report: BrainReport | null }

declare module 'claude-code' {
  interface PluginState {
    'second-brain-control': {
      /** Potential Knowledge topics of this chat, newest understanding. */
      topics: string[]
      inbox: InboxItem[]
      /** A line under the actions after a press. */
      note: string
      /** The vault's absolute path; '' when it is not found. */
      vault: string
      /** Vault use for the current prompt, drawn as the brain indicator. */
      brain: BrainUse
      /** Whether the indicator's list is unfolded. */
      brainOpen: boolean
      /** Set once the pane has opened on this chat's first message. */
      shown: boolean
      /** Whether the potential-topics list is unfolded (undefined counts as open). */
      topicsOpen: boolean
      /** Whether the Inbox file list is unfolded (undefined counts as open). */
      inboxOpen: boolean
      /** Ids of the sections folded shut (capture, actions, status). */
      folded: string[]
    }
  }
}

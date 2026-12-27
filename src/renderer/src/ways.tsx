import type { Way } from '../../shared/types'
import { ClaudeIcon, CodeIcon, CursorIcon, TerminalIcon } from './icons'

export const WAY_FACES: Record<Way, { label: string; icon: React.ReactNode }> = {
  code: { label: 'Open in VS Code', icon: CodeIcon },
  cursor: { label: 'Open in Cursor', icon: CursorIcon },
  terminal: { label: 'Open in the terminal', icon: TerminalIcon },
  claude: { label: 'Open in Claude', icon: ClaudeIcon }
}

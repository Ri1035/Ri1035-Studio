import type { ReactNode } from 'react'
import type { ToolMeta } from '../../../engines/video/data/tools'

interface ToolShellProps {
  tool: ToolMeta
  children: ReactNode
  maxWidth?: string
}

export default function ToolShell({ children }: ToolShellProps) {
  return (
    <div className="video-tool-shell animate-fade-in">
      <div className="card video-tool-card">{children}</div>
    </div>
  )
}

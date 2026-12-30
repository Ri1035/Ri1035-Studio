import { createContext, useContext } from 'react'
import type { ToolMeta } from '../../../engines/video/data/tools'

export const ActiveVideoToolContext = createContext<ToolMeta | null>(null)

export function useActiveVideoTool(): ToolMeta | null {
  return useContext(ActiveVideoToolContext)
}

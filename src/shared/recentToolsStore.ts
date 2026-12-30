import { create } from 'zustand'

const STORAGE_KEY = 'ri1035_recent_tools_v1'
const MAX_RECENT = 6

function loadRecent(): string[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is string => typeof v === 'string').slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function saveRecent(ids: string[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
    }
  } catch {
    /* ignore */
  }
}

interface RecentToolsState {
  ids: string[]
  record: (commandId: string) => void
  clear: () => void
}

/** 记录用户最近访问的工具 ID（最多 6 条），用于 Ctrl+K 面板置顶直达 */
export const useRecentToolsStore = create<RecentToolsState>((set) => ({
  ids: loadRecent(),

  record: (commandId) =>
    set((state) => {
      if (!commandId) return state
      if (state.ids[0] === commandId) return state
      const next = [commandId, ...state.ids.filter((id) => id !== commandId)].slice(0, MAX_RECENT)
      saveRecent(next)
      return { ids: next }
    }),

  clear: () => {
    saveRecent([])
    set({ ids: [] })
  },
}))

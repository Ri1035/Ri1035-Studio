import { create } from 'zustand'

export type SidebarStudioKey = 'vector' | 'photo' | 'video' | 'tools'

const STORAGE_KEY = 'ri1035_sidebar_collapsed_v1'

type CollapsedMap = Record<SidebarStudioKey, boolean>

const DEFAULT_MAP: CollapsedMap = {
  vector: false,
  photo: false,
  video: false,
  tools: false,
}

function loadCollapsed(): CollapsedMap {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_MAP }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_MAP }
    const parsed = JSON.parse(raw) as Partial<CollapsedMap> | null
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_MAP }
    return {
      vector: Boolean(parsed.vector),
      photo: Boolean(parsed.photo),
      video: Boolean(parsed.video),
      tools: Boolean(parsed.tools),
    }
  } catch {
    return { ...DEFAULT_MAP }
  }
}

function saveCollapsed(map: CollapsedMap): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
    }
  } catch {
    /* ignore */
  }
}

interface SidebarState {
  collapsed: CollapsedMap
  toggle: (studio: SidebarStudioKey) => void
  setCollapsed: (studio: SidebarStudioKey, value: boolean) => void
}

/** 全站四大工坊左侧栏收起/展开共享状态（按工坊独立持久化，支持 Ctrl+B 与 [ 快捷键） */
export const useSidebarStore = create<SidebarState>((set) => ({
  collapsed: loadCollapsed(),

  toggle: (studio) =>
    set((s) => {
      const next: CollapsedMap = { ...s.collapsed, [studio]: !s.collapsed[studio] }
      saveCollapsed(next)
      return { collapsed: next }
    }),

  setCollapsed: (studio, value) =>
    set((s) => {
      if (s.collapsed[studio] === value) return s
      const next: CollapsedMap = { ...s.collapsed, [studio]: value }
      saveCollapsed(next)
      return { collapsed: next }
    }),
}))

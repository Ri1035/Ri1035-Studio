import { create } from 'zustand'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'ri1035_studio_theme_v1'

function readSavedTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    /* ignore storage failures */
  }
  return 'system'
}

function resolveSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeToDom(pref: ThemePreference): ResolvedTheme {
  const resolved: ResolvedTheme = pref === 'system' ? resolveSystemTheme() : pref
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
  }
  return resolved
}

interface ThemeStore {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (pref: ThemePreference) => void
  cyclePreference: () => void
  syncSystem: () => void
}

const initialPref = readSavedTheme()
const initialResolved = applyThemeToDom(initialPref)

export const useThemeStore = create<ThemeStore>((set, get) => ({
  preference: initialPref,
  resolved: initialResolved,
  setPreference: (pref) => {
    try {
      localStorage.setItem(STORAGE_KEY, pref)
    } catch {
      /* ignore */
    }
    const resolved = applyThemeToDom(pref)
    set({ preference: pref, resolved })
  },
  cyclePreference: () => {
    const cur = get().preference
    const next: ThemePreference = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system'
    get().setPreference(next)
  },
  syncSystem: () => {
    const pref = get().preference
    if (pref === 'system') {
      const resolved = applyThemeToDom('system')
      set({ resolved })
    }
  },
}))

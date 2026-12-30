import { create } from 'zustand'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

interface PwaState {
  /** 浏览器捕获到可安装事件时持有，调用 triggerInstall 即可拉起原生桌面安装弹窗 */
  deferredPrompt: BeforeInstallPromptEvent | null
  /** 是否已在独立桌面窗口（PWA standalone）运行 */
  installed: boolean
  /** Service Worker 离线壳状态 */
  swStatus: 'idle' | 'ready' | 'unsupported' | 'failed'
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  )
}

export const usePwaStore = create<PwaState>((set, get) => ({
  deferredPrompt: null,
  installed: detectStandalone(),
  swStatus: 'idle',

  triggerInstall: async () => {
    const promptEvt = get().deferredPrompt
    if (!promptEvt) return 'unavailable'
    await promptEvt.prompt()
    const choice = await promptEvt.userChoice
    set({
      deferredPrompt: null,
      installed: choice.outcome === 'accepted' ? true : get().installed,
    })
    return choice.outcome
  },
}))

let initialized = false

/** 在应用入口初始化 PWA 安装事件监听与离线应用壳注册（仅生产环境注册 SW，避免开发热更新干扰） */
export function initPwaSupport(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    usePwaStore.setState({ deferredPrompt: event as BeforeInstallPromptEvent })
  })

  window.addEventListener('appinstalled', () => {
    usePwaStore.setState({ deferredPrompt: null, installed: true })
  })

  if (!('serviceWorker' in navigator)) {
    usePwaStore.setState({ swStatus: 'unsupported' })
    return
  }

  // 开发模式下不注册 SW，生产构建与 preview 下正常激活离线壳
  if (import.meta.env.DEV) {
    usePwaStore.setState({ swStatus: 'ready' })
    return
  }

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(() => {
        usePwaStore.setState({ swStatus: 'ready' })
      })
      .catch(() => {
        usePwaStore.setState({ swStatus: 'failed' })
      })
  }

  if (document.readyState === 'complete') {
    register()
  } else {
    window.addEventListener('load', register, { once: true })
  }
}

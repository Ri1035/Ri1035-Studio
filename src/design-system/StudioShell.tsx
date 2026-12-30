import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  Compass,
  Film,
  Image as ImageIcon,
  Monitor,
  Moon,
  PenTool,
  Search,
  Sun,
  Wrench,
} from 'lucide-react'
import { inspectAllAiModels, subscribeAiCacheChanged } from '../engines/ai/modelHub'
import { findCommandByLocation, type CommandEntry } from '../shared/commandIndex'
import { useRecentToolsStore } from '../shared/recentToolsStore'
import { useSidebarStore, type SidebarStudioKey } from '../shared/sidebarStore'
import { useThemeStore } from '../shared/themeStore'
import { useDocumentTitle } from '../shared/useDocumentTitle'
import { APP_NAME, APP_VERSION } from '../version'
import { AiModelCenterModal, type ControlCenterTab } from './AiModelCenterModal'
import { CommandPaletteModal } from './CommandPaletteModal'

type StudioId = 'vector' | 'photo' | 'video' | 'tools' | 'home'
type TransitionDir = 'forward' | 'back' | 'home' | 'fade'

const STUDIO_ORDER: Record<StudioId, number> = {
  vector: 0,
  photo: 1,
  video: 2,
  tools: 3,
  home: 4,
}

function computeDirection(from: StudioId, to: StudioId): TransitionDir {
  if (from === to) return 'fade'
  if (to === 'home' || from === 'home') return 'home'
  return STUDIO_ORDER[to] > STUDIO_ORDER[from] ? 'forward' : 'back'
}

interface NavItem {
  id: Exclude<StudioId, 'home'>
  to: string
  label: string
  icon: typeof PenTool
}

const NAV_ITEMS: NavItem[] = [
  { id: 'vector', to: '/', label: '矢量与图标', icon: PenTool },
  { id: 'photo', to: '/photo', label: '图片工坊', icon: ImageIcon },
  { id: 'video', to: '/video', label: '音视频', icon: Film },
  { id: 'tools', to: '/tools', label: '开发工具', icon: Wrench },
]

function resolveStudioId(pathname: string): StudioId {
  if (pathname.startsWith('/home')) return 'home'
  if (pathname.startsWith('/photo') || pathname.startsWith('/eraser') || pathname.startsWith('/collage')) {
    return 'photo'
  }
  if (pathname.startsWith('/video')) return 'video'
  if (pathname.startsWith('/tools')) return 'tools'
  return 'vector'
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export interface StudioShellProps {
  children: ReactNode
  onPrefetchRoute?: (route: string) => void
  /** 由顶层 useDeferredValue(location) 提供的异步路由加载状态，驱动顶栏流光条 */
  isRouting?: boolean
}

export function StudioShell({ children, onPrefetchRoute, isRouting = false }: StudioShellProps) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const active = resolveStudioId(pathname)
  const { preference, setPreference, syncSystem } = useThemeStore()
  const toggleSidebar = useSidebarStore((s) => s.toggle)
  const recordRecent = useRecentToolsStore((s) => s.record)

  useDocumentTitle(pathname, search)

  // 自动记录当前访问的子工具，为 Ctrl+K 面板提供「最近使用」置顶入口
  useEffect(() => {
    const matched = findCommandByLocation(pathname, search)
    if (matched && matched.group !== 'system') {
      recordRecent(matched.id)
    }
  }, [pathname, search, recordRecent])

  const [isPending, startTransition] = useTransition()
  const [navDir, setNavDir] = useState<TransitionDir>('fade')
  const [controlCenterOpen, setControlCenterOpen] = useState(false)
  const [controlCenterTab, setControlCenterTab] = useState<ControlCenterTab>('general')
  const [commandOpen, setCommandOpen] = useState(false)
  const [cachedModelCount, setCachedModelCount] = useState(0)

  const navRef = useRef<HTMLElement>(null)
  const sliderRef = useRef<HTMLSpanElement>(null)
  const tabRefs = useRef<Partial<Record<Exclude<StudioId, 'home'>, HTMLAnchorElement | null>>>({})

  const openControlCenter = useCallback((tab: ControlCenterTab = 'general') => {
    setControlCenterTab(tab)
    setControlCenterOpen(true)
  }, [])

  const refreshModelCount = useCallback(async () => {
    try {
      const list = await inspectAllAiModels()
      setCachedModelCount(list.filter((m) => m.cached).length)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    let mounted = true
    const sync = () => {
      void inspectAllAiModels()
        .then((list) => {
          if (mounted) setCachedModelCount(list.filter((m) => m.cached).length)
        })
        .catch(() => {})
    }
    sync()
    const unsub = subscribeAiCacheChanged(sync)
    return () => {
      mounted = false
      unsub()
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => syncSystem()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [syncSystem])

  // 全局快捷键：Ctrl/Cmd+K 秒搜；Ctrl/Cmd+B 或非输入态 `[` 收起侧栏；非输入态 `?` 打开快捷键速查
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
        return
      }
      if (mod && e.key.toLowerCase() === 'b') {
        if (active !== 'home') {
          e.preventDefault()
          toggleSidebar(active as SidebarStudioKey)
        }
        return
      }
      if (!mod && !e.altKey && !isEditableTarget(e.target)) {
        if (e.key === '[' && active !== 'home') {
          toggleSidebar(active as SidebarStudioKey)
          return
        }
        if (e.key === '?') {
          e.preventDefault()
          setCommandOpen(false)
          openControlCenter('shortcuts')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const onOpenCmd = () => setCommandOpen(true)
    const onOpenHub = () => openControlCenter('general')
    window.addEventListener('studio:open-command-palette', onOpenCmd)
    window.addEventListener('studio:open-control-center', onOpenHub)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('studio:open-command-palette', onOpenCmd)
      window.removeEventListener('studio:open-control-center', onOpenHub)
    }
  }, [active, toggleSidebar, openControlCenter])

  // 顶栏滑动高亮胶囊直写 DOM Ref（零额外 React 重渲染，支持 ResizeObserver 实时贴合）
  const syncPill = useCallback(() => {
    const slider = sliderRef.current
    if (!slider) return
    if (active === 'home') {
      slider.classList.remove('is-visible')
      return
    }
    const el = tabRefs.current[active]
    if (!el) return
    slider.style.transform = `translate3d(${el.offsetLeft}px, 0, 0)`
    slider.style.width = `${el.offsetWidth}px`
    slider.classList.add('is-visible')
    if (navRef.current && navRef.current.scrollWidth > navRef.current.clientWidth + 4) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [active])

  useLayoutEffect(() => {
    syncPill()
  }, [syncPill])

  useEffect(() => {
    const navEl = navRef.current
    if (!navEl || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncPill())
    ro.observe(navEl)
    for (const item of NAV_ITEMS) {
      const tabEl = tabRefs.current[item.id]
      if (tabEl) ro.observe(tabEl)
    }
    return () => ro.disconnect()
  }, [syncPill])

  const navigateSmooth = useCallback(
    (to: string) => {
      const targetPathname = to.split('?')[0] || '/'
      const nextStudio = resolveStudioId(targetPathname)
      setNavDir(computeDirection(active, nextStudio))
      onPrefetchRoute?.(to)
      startTransition(() => {
        navigate(to)
      })
    },
    [active, navigate, onPrefetchRoute],
  )

  const handleNavClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, to: string) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
      navigateSmooth(to)
    },
    [navigateSmooth],
  )

  const handleCommandSelect = useCallback(
    (entry: CommandEntry) => {
      if (entry.route) {
        navigateSmooth(entry.route)
        return
      }
      if (entry.action === 'open-control-center') openControlCenter('general')
      else if (entry.action === 'open-shortcuts') openControlCenter('shortcuts')
      else if (entry.action === 'theme-light') setPreference('light')
      else if (entry.action === 'theme-dark') setPreference('dark')
      else if (entry.action === 'theme-system') setPreference('system')
    },
    [navigateSmooth, openControlCenter, setPreference],
  )

  const ThemeIcon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor
  const themeLabel = preference === 'dark' ? '深色' : preference === 'light' ? '浅色' : '自动'
  const showProgress = isPending || isRouting

  return (
    <div className="sk-shell">
      <header className="sk-topbar">
        <div className="sk-topbar-inner">
          <Link
            to="/"
            className="sk-brand"
            aria-label={APP_NAME}
            onMouseEnter={() => onPrefetchRoute?.('/')}
            onClick={(e) => handleNavClick(e, '/')}
          >
            <div className="sk-brand-mark">
              <img src="/logo.svg" alt="" />
            </div>
            <span className="sk-brand-title">{APP_NAME}</span>
            <span className="sk-version-tag">{APP_VERSION}</span>
          </Link>

          <nav className="sk-nav" ref={navRef} aria-label="工作台切换">
            <span ref={sliderRef} className="sk-nav-slider" aria-hidden="true" />
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = active === item.id
              return (
                <Link
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el
                  }}
                  to={item.to}
                  className={`sk-nav-item${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onMouseEnter={() => onPrefetchRoute?.(item.to)}
                  onFocus={() => onPrefetchRoute?.(item.to)}
                  onClick={(e) => handleNavClick(e, item.to)}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="sk-topbar-actions">
            <button
              type="button"
              className="sk-tool-pill sk-cmd-trigger"
              onClick={() => setCommandOpen(true)}
              title="快速检索全站本地工具（快捷键 Ctrl+K）"
              aria-label="全局快速检索（Ctrl+K）"
            >
              <Search size={13} />
              <span className="sk-tool-pill-label">速搜</span>
              <kbd className="sk-kbd-mini">Ctrl K</kbd>
            </button>

            <Link
              to="/home"
              className={`sk-tool-pill${active === 'home' ? ' is-active' : ''}`}
              title="个人主页与工作台总览（点击切换）"
              aria-current={active === 'home' ? 'page' : undefined}
              onMouseEnter={() => onPrefetchRoute?.('/home')}
              onFocus={() => onPrefetchRoute?.('/home')}
              onClick={(e) => handleNavClick(e, '/home')}
            >
              <Compass size={13} />
              <span className="sk-tool-pill-label">主页</span>
            </Link>

            <button
              type="button"
              className={`sk-tool-pill${controlCenterOpen ? ' is-active' : ''}`}
              onClick={() => openControlCenter('general')}
              title={`模型与外观中心（当前主题：${themeLabel} · 已缓存 ${cachedModelCount} 套模型 · 按 ? 查快捷键）`}
              aria-label={`模型与外观中心（当前主题：${themeLabel}）`}
            >
              <span className={`sk-dot ${cachedModelCount > 0 ? 'ok' : 'accent'}`} />
              <ThemeIcon size={13} />
              <span className="sk-tool-pill-label">
                模型与外观{cachedModelCount > 0 ? ` (${cachedModelCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* 弱网切路由时的 2px 晴蓝樱粉流光加载条 */}
        <div className={`sk-nav-progress${showProgress ? ' is-active' : ''}`} aria-hidden="true" />
      </header>

      <main className="sk-main">
        <span key={`sweep-${active}`} className={`sk-stage-sweep dir-${navDir}`} aria-hidden="true" />
        <div key={active} className={`sk-route-stage dir-${navDir}`}>
          {children}
        </div>
      </main>

      <AiModelCenterModal
        open={controlCenterOpen}
        activeTab={controlCenterTab}
        onTabChange={setControlCenterTab}
        onClose={() => setControlCenterOpen(false)}
        onChanged={() => void refreshModelCount()}
      />
      <CommandPaletteModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSelectEntry={handleCommandSelect}
        onHoverRoute={onPrefetchRoute}
      />
    </div>
  )
}

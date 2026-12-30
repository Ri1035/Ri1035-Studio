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
import { inspectAllAiModels } from '../engines/ai/modelHub'
import type { CommandEntry } from '../shared/commandIndex'
import { useSidebarStore, type SidebarStudioKey } from '../shared/sidebarStore'
import { useThemeStore } from '../shared/themeStore'
import { APP_NAME, APP_VERSION } from '../version'
import { AiModelCenterModal } from './AiModelCenterModal'
import { CommandPaletteModal } from './CommandPaletteModal'

type StudioId = 'vector' | 'photo' | 'video' | 'tools' | 'home'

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
}

export function StudioShell({ children, onPrefetchRoute }: StudioShellProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const active = resolveStudioId(pathname)
  const { preference, setPreference, syncSystem } = useThemeStore()
  const toggleSidebar = useSidebarStore((s) => s.toggle)

  const [isPending, startTransition] = useTransition()
  const [controlCenterOpen, setControlCenterOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [cachedModelCount, setCachedModelCount] = useState(0)

  const navRef = useRef<HTMLElement>(null)
  const sliderRef = useRef<HTMLSpanElement>(null)
  const tabRefs = useRef<Partial<Record<Exclude<StudioId, 'home'>, HTMLAnchorElement | null>>>({})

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
    void inspectAllAiModels()
      .then((list) => {
        if (mounted) setCachedModelCount(list.filter((m) => m.cached).length)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => syncSystem()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [syncSystem])

  // 全局快捷键：Ctrl/Cmd+K 打开 91 工具秒搜；Ctrl/Cmd+B 或非输入态 `[` 切换当前工坊侧栏收起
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
      if (!mod && !e.altKey && e.key === '[' && !isEditableTarget(e.target)) {
        if (active !== 'home') {
          e.preventDefault()
          toggleSidebar(active as SidebarStudioKey)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, toggleSidebar])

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

  // 使用 React 19 startTransition 防白闪路由切换，保持原页面稳定直至新工坊就绪
  const navigateSmooth = useCallback(
    (to: string) => {
      onPrefetchRoute?.(to)
      startTransition(() => {
        navigate(to)
      })
    },
    [navigate, onPrefetchRoute],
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
      if (entry.action === 'open-control-center') setControlCenterOpen(true)
      else if (entry.action === 'theme-light') setPreference('light')
      else if (entry.action === 'theme-dark') setPreference('dark')
      else if (entry.action === 'theme-system') setPreference('system')
    },
    [navigateSmooth, setPreference],
  )

  const ThemeIcon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor
  const themeLabel = preference === 'dark' ? '深色' : preference === 'light' ? '浅色' : '自动'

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
              title="快速检索全站 91 个本地工具（快捷键 Ctrl+K）"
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
              onClick={() => setControlCenterOpen(true)}
              title={`模型与外观中心（当前主题：${themeLabel} · 已缓存 ${cachedModelCount} 套模型）`}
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
        <div className={`sk-nav-progress${isPending ? ' is-active' : ''}`} aria-hidden="true" />
      </header>

      <main className="sk-main">
        <div key={active} className="sk-route-stage">
          {children}
        </div>
      </main>

      <AiModelCenterModal
        open={controlCenterOpen}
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

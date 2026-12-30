import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import {
  Compass,
  Cpu,
  Eraser,
  Film,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Monitor,
  Moon,
  PenTool,
  Sun,
  Wrench,
} from 'lucide-react'
import { inspectAllAiModels } from '../engines/ai/modelHub'
import { useThemeStore } from '../shared/themeStore'
import { APP_NAME, APP_VERSION } from '../version'
import { AboutModal } from './AboutModal'
import { AiModelCenterModal } from './AiModelCenterModal'

type StudioId = 'vector' | 'photo' | 'eraser' | 'collage' | 'video' | 'tools' | 'home'

interface NavItem {
  id: Exclude<StudioId, 'home'>
  to: string
  label: string
  icon: typeof PenTool
  milestone?: string
}

const NAV_ITEMS: NavItem[] = [
  { id: 'vector', to: '/', label: '矢量与图标', icon: PenTool },
  { id: 'photo', to: '/photo', label: '图片工坊', icon: ImageIcon },
  { id: 'eraser', to: '/eraser', label: '框选消除', icon: Eraser },
  { id: 'collage', to: '/collage', label: '拼图工坊', icon: LayoutGrid },
  { id: 'video', to: '/video', label: '音视频', icon: Film, milestone: 'M3' },
  { id: 'tools', to: '/tools', label: '开发工具', icon: Wrench, milestone: 'M3' },
]

function resolveStudioId(pathname: string): StudioId {
  if (pathname.startsWith('/home')) return 'home'
  if (pathname.startsWith('/photo')) return 'photo'
  if (pathname.startsWith('/eraser')) return 'eraser'
  if (pathname.startsWith('/collage')) return 'collage'
  if (pathname.startsWith('/video')) return 'video'
  if (pathname.startsWith('/tools')) return 'tools'
  return 'vector'
}

export function StudioShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const active = resolveStudioId(pathname)
  const { preference, cyclePreference, syncSystem } = useThemeStore()
  const [modelHubOpen, setModelHubOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [cachedModelCount, setCachedModelCount] = useState(0)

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

  const ThemeIcon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor
  const themeLabel = preference === 'dark' ? '深色' : preference === 'light' ? '浅色' : '自动'

  return (
    <div className="sk-shell">
      <header className="sk-topbar">
        <div className="sk-topbar-inner">
          <Link to="/" className="sk-brand" aria-label={APP_NAME}>
            <div className="sk-brand-mark">
              <img src="/logo.svg" alt="" />
            </div>
            <span className="sk-brand-title">{APP_NAME}</span>
            <span className="sk-version-tag">{APP_VERSION}</span>
          </Link>

          <nav className="sk-nav" aria-label="工作台切换">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = active === item.id
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`sk-nav-item${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.milestone && <span className="sk-nav-badge">{item.milestone}</span>}
                </Link>
              )
            })}
          </nav>

          <div className="sk-topbar-actions">
            <Link
              to="/home"
              className={`sk-tool-pill${active === 'home' ? ' is-active' : ''}`}
              title="个人主页与工作台总览（点击切换）"
              aria-current={active === 'home' ? 'page' : undefined}
            >
              <Compass size={13} />
              <span className="sk-tool-pill-label">主页</span>
            </Link>

            <button
              type="button"
              className="sk-tool-pill"
              onClick={() => setModelHubOpen(true)}
              title="管理本地按需外挂模型缓存"
            >
              <span className={`sk-dot ${cachedModelCount > 0 ? 'ok' : 'accent'}`} />
              <Cpu size={13} />
              <span className="sk-tool-pill-label">
                模型中心{cachedModelCount > 0 ? ` (${cachedModelCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              className="sk-tool-pill is-icon"
              onClick={cyclePreference}
              title={`外观主题：${themeLabel}（点击切换 自动 / 浅色 / 深色）`}
              aria-label={`外观主题：${themeLabel}`}
            >
              <ThemeIcon size={14} />
            </button>

            <button
              type="button"
              className="sk-tool-pill is-icon"
              onClick={() => setAboutOpen(true)}
              title={`关于 ${APP_NAME}`}
              aria-label={`关于 ${APP_NAME}`}
            >
              <Info size={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="sk-main">{children}</main>

      <AiModelCenterModal
        open={modelHubOpen}
        onClose={() => setModelHubOpen(false)}
        onChanged={() => void refreshModelCount()}
      />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}

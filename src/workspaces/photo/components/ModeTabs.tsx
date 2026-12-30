import { Link } from 'react-router'
import { ArrowUpRight, PenTool } from 'lucide-react'
import type { ModeId } from '../../../engines/photo/core/types'
import { MODE_GROUPS } from './modeMeta'

interface Props {
  mode: ModeId
  onChange: (mode: ModeId) => void
}

export function ModeTabs({ mode, onChange }: Props) {
  return (
    <aside className="photo-sidebar" aria-label="图片工具导航">
      <nav className="photo-sidebar-nav">
        {MODE_GROUPS.map((group) => (
          <div key={group.label} className="sidebar-group">
            <span className="sidebar-group-label">{group.label}</span>
            <div className="sidebar-group-items">
              {group.modes.map((m) => {
                const Icon = m.icon
                const isActive = mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`mode-tab${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onChange(m.id)}
                  >
                    <Icon size={15} className="mode-tab-icon" />
                    <span>{m.label}</span>
                  </button>
                )
              })}
              {group.label === '格式' && (
                <Link
                  to="/?tab=opt"
                  className="mode-tab mode-tab-link"
                  title="前往开屏主页「矢量与图标」执行完整 SVGO 深度压缩与几何合并"
                >
                  <PenTool size={15} className="mode-tab-icon" />
                  <span>SVG 压缩优化</span>
                  <ArrowUpRight size={12} className="mode-tab-ext" />
                </Link>
              )}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}

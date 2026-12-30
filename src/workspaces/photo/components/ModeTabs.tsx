import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { MODE_GROUPS, type PhotoViewMode } from './modeMeta'

interface Props {
  mode: PhotoViewMode
  collapsed: boolean
  onToggleCollapse: () => void
  onChange: (mode: PhotoViewMode) => void
}

export function ModeTabs({ mode, collapsed, onToggleCollapse, onChange }: Props) {
  return (
    <aside className={`photo-sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="图片工具导航">
      <div className="photo-sidebar-head">
        {!collapsed && <span className="photo-sidebar-brand">图片工具</span>}
        <button
          type="button"
          className="sk-sidebar-toggle"
          onClick={onToggleCollapse}
          title={collapsed ? '展开侧栏 (Ctrl+B)' : '收起侧栏 (Ctrl+B)'}
          aria-label={collapsed ? '展开图片工具侧栏' : '收起图片工具侧栏'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>
      </div>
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
                    title={collapsed ? `${m.label} · ${m.group}` : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onChange(m.id)}
                  >
                    <Icon size={15} className="mode-tab-icon" />
                    <span className="mode-tab-text">{m.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}

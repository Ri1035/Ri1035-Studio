import { Link } from 'react-router'
import { ArrowLeft, Layers } from 'lucide-react'

interface Props {
  title: string
  milestone: string
  description: string
  highlights: string[]
}

export default function ComingSoonWorkspace({ title, milestone, description, highlights }: Props) {
  return (
    <div
      style={{
        flex: 1,
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        backgroundColor: 'var(--sk-canvas)',
        backgroundImage: 'radial-gradient(var(--sk-canvas-dot) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div
        style={{
          width: 'min(520px, 100%)',
          padding: 28,
          borderRadius: 'var(--sk-r-lg)',
          background: 'var(--sk-surface)',
          border: '1px solid var(--sk-border-strong)',
          boxShadow: 'var(--sk-shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="sk-empty-icon" style={{ width: 42, height: 42, margin: 0 }}>
            <Layers size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{title}</h2>
              <span className="sk-version-tag">{milestone} 阶段迁入</span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--sk-text-2)' }}>{description}</p>
          </div>
        </div>

        <ul
          style={{
            margin: 0,
            padding: '12px 14px 12px 28px',
            borderRadius: 'var(--sk-r-sm)',
            background: 'var(--sk-surface-2)',
            border: '1px solid var(--sk-border)',
            fontSize: 12.5,
            color: 'var(--sk-text-2)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Link to="/" className="sk-btn sk-btn-primary">
            <ArrowLeft size={14} /> 返回矢量与图标主页
          </Link>
        </div>
      </div>
    </div>
  )
}

import { useEffect } from 'react'
import { Link } from 'react-router'
import { Compass, ExternalLink, Mail, ShieldCheck, X } from 'lucide-react'
import { APP_AUTHOR, APP_EMAIL, APP_NAME, APP_PROFILE, APP_TAGLINE, APP_VERSION } from '../version'

interface Props {
  open: boolean
  onClose: () => void
}

export function AboutModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sk-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={`关于 ${APP_NAME}`}>
      <div className="sk-modal" style={{ width: 'min(440px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="sk-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div className="sk-brand-mark" style={{ width: 42, height: 42, borderRadius: 11 }}>
              <img src="/logo.svg" alt={APP_NAME} style={{ width: 30, height: 30 }} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="sk-modal-title">{APP_NAME}</span>
                <span className="sk-version-tag">{APP_VERSION}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--sk-text-3)' }}>{APP_TAGLINE}</div>
            </div>
          </div>
          <button type="button" className="sk-tool-pill is-icon" onClick={onClose} aria-label="关闭">
            <X size={15} />
          </button>
        </div>

        <div className="sk-model-card" style={{ gap: 10, fontSize: 12.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--sk-text-3)' }}>作者</span>
            <span style={{ fontWeight: 600 }}>{APP_AUTHOR}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--sk-text-3)' }}>矢量引擎</span>
            <span>精绘亚像素 · resvg · VTracer · Potrace · SVGO</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--sk-text-3)' }}>隐私机制</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--sk-ok)', fontWeight: 600 }}>
              <ShieldCheck size={14} /> 100% 浏览器本地处理 · 零上传
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Link to="/home" className="sk-btn sk-btn-ghost" onClick={onClose}>
            <Compass size={14} /> 个人主页
          </Link>
          <a href={`mailto:${APP_EMAIL}`} className="sk-btn sk-btn-ghost">
            <Mail size={14} /> 联系邮箱
          </a>
          <a href={APP_PROFILE} target="_blank" rel="noopener noreferrer" className="sk-btn sk-btn-primary">
            <ExternalLink size={14} /> GitHub 主页
          </a>
        </div>
      </div>
    </div>
  )
}

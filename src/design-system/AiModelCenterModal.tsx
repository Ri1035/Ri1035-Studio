import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  AI_MODELS,
  clearAllStudioAiCaches,
  clearSingleAiModel,
  inspectAllAiModels,
  prefetchAiModel,
  probeWebGpu,
  type AiModelId,
  type AiModelStatus,
} from '../engines/ai/modelHub'
import { useThemeStore, type ThemePreference } from '../shared/themeStore'

interface Props {
  open: boolean
  onClose: () => void
  onChanged?: () => void
}

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemePreference
  label: string
  hint: string
  icon: typeof Monitor
}> = [
  { id: 'system', label: '跟随系统', hint: '自动同步设备外观', icon: Monitor },
  { id: 'light', label: '晴蓝浅色', hint: '清透微蓝空气感', icon: Sun },
  { id: 'dark', label: '午夜深色', hint: '沉静极光暗色模式', icon: Moon },
]

function fmtSize(bytes: number): string {
  if (bytes <= 0) return '0 MB'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

export function AiModelCenterModal({ open, onClose, onChanged }: Props) {
  const { preference, resolved, setPreference } = useThemeStore()
  const [statuses, setStatuses] = useState<Record<AiModelId, AiModelStatus>>({
    upscale: { id: 'upscale', cached: false, cachedBytes: 0 },
    matte: { id: 'matte', cached: false, cachedBytes: 0 },
    lama: { id: 'lama', cached: false, cachedBytes: 0 },
  })
  const [hasWebGpu, setHasWebGpu] = useState<boolean | null>(null)
  const [busyId, setBusyId] = useState<AiModelId | 'all' | null>(null)
  const [progressMap, setProgressMap] = useState<Partial<Record<AiModelId, number>>>({})
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    const [list, gpu] = await Promise.all([inspectAllAiModels(), probeWebGpu()])
    const next: Record<AiModelId, AiModelStatus> = {
      upscale: { id: 'upscale', cached: false, cachedBytes: 0 },
      matte: { id: 'matte', cached: false, cachedBytes: 0 },
      lama: { id: 'lama', cached: false, cachedBytes: 0 },
    }
    for (const item of list) next[item.id] = item
    setStatuses(next)
    setHasWebGpu(gpu)
  }, [])

  useEffect(() => {
    if (!open) return
    let active = true
    void Promise.all([inspectAllAiModels(), probeWebGpu()]).then(([list, gpu]) => {
      if (!active) return
      const next: Record<AiModelId, AiModelStatus> = {
        upscale: { id: 'upscale', cached: false, cachedBytes: 0 },
        matte: { id: 'matte', cached: false, cachedBytes: 0 },
        lama: { id: 'lama', cached: false, cachedBytes: 0 },
      }
      for (const item of list) next[item.id] = item
      setStatuses(next)
      setHasWebGpu(gpu)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      active = false
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  const totalBytes = Object.values(statuses).reduce((sum, s) => sum + (s.cached ? s.cachedBytes : 0), 0)
  const cachedCount = Object.values(statuses).filter((s) => s.cached).length
  const isolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated

  const handlePrefetch = async (id: AiModelId) => {
    setError('')
    setBusyId(id)
    setProgressMap((p) => ({ ...p, [id]: 1 }))
    try {
      await prefetchAiModel(id, (pct) => setProgressMap((p) => ({ ...p, [id]: pct })))
      await refresh()
      onChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusyId(null)
      setProgressMap((p) => {
        const next = { ...p }
        delete next[id]
        return next
      })
    }
  }

  const handleClearOne = async (id: AiModelId) => {
    setError('')
    setBusyId(id)
    try {
      await clearSingleAiModel(id)
      await refresh()
      onChanged?.()
    } finally {
      setBusyId(null)
    }
  }

  const handleClearAll = async () => {
    setError('')
    setBusyId('all')
    try {
      await clearAllStudioAiCaches()
      await refresh()
      onChanged?.()
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div
      className="sk-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="模型与外观控制中心"
    >
      <div className="sk-modal sk-modal-animate" onClick={(e) => e.stopPropagation()}>
        <div className="sk-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sk-brand-mark">
              <SlidersHorizontal size={15} style={{ color: 'var(--sk-accent)' }} />
            </div>
            <div>
              <div className="sk-modal-title">模型与外观中心</div>
              <div style={{ fontSize: 12, color: 'var(--sk-text-3)' }}>
                即时切换亮/暗主题 · 统一管理按需外挂 AI 模型缓存
              </div>
            </div>
          </div>
          <button type="button" className="sk-tool-pill is-icon" onClick={onClose} aria-label="关闭">
            <X size={15} />
          </button>
        </div>

        {/* ── 外观主题切换区 ── */}
        <div className="sk-ctrl-section">
          <div className="sk-ctrl-section-head">
            <span className="sk-ctrl-section-title">
              <Palette size={13} style={{ color: 'var(--sk-pink)' }} />
              外观主题
            </span>
            <span className="sk-ctrl-section-sub">
              当前生效：{resolved === 'dark' ? '午夜深色' : '晴蓝浅色'}
            </span>
          </div>
          <div className="sk-theme-seg" role="radiogroup" aria-label="外观主题选择">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const active = preference === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`sk-theme-seg-btn${active ? ' is-active' : ''}`}
                  onClick={() => setPreference(opt.id)}
                >
                  <span className="sk-theme-seg-icon">
                    <Icon size={14} />
                  </span>
                  <span className="sk-theme-seg-text">
                    <strong>{opt.label}</strong>
                    <small>{opt.hint}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── 本地外挂 AI 模型管理区 ── */}
        <div className="sk-ctrl-section">
          <div className="sk-ctrl-section-head">
            <span className="sk-ctrl-section-title">
              <Cpu size={13} style={{ color: 'var(--sk-accent)' }} />
              按需外挂模型中心
            </span>
            <span className="sk-ctrl-section-sub">首屏 0 字节 · R2 按需缓存</span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              fontSize: 12,
              padding: '9px 12px',
              borderRadius: 'var(--sk-r-sm)',
              background: 'var(--sk-surface-2)',
              border: '1px solid var(--sk-border)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span className={`sk-dot ${hasWebGpu ? 'ok' : ''}`} />
              WebGPU：{hasWebGpu === null ? '检测中' : hasWebGpu ? '可用（硬件加速）' : '不可用（自动回退 WASM）'}
            </span>
            <span style={{ color: 'var(--sk-border-strong)' }}>|</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span className={`sk-dot ${isolated ? 'ok' : ''}`} />
              多线程隔离：{isolated ? '已启用' : '未启用'}
            </span>
            <span style={{ color: 'var(--sk-border-strong)' }}>|</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <HardDrive size={13} />
              已缓存：{cachedCount}/{AI_MODELS.length}（{fmtSize(totalBytes)}）
            </span>
          </div>

          {error && (
            <div className="sk-callout" style={{ borderColor: 'var(--sk-err)', color: 'var(--sk-err)' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {AI_MODELS.map((model) => {
              const st = statuses[model.id]
              const pct = progressMap[model.id]
              const isBusy = busyId !== null
              return (
                <div key={model.id} className="sk-model-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
                        <span>{model.name}</span>
                        <span className="sk-nav-badge">{model.sizeLabel}</span>
                        <span className="sk-nav-badge">{model.license}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--sk-text-2)', marginTop: 2 }}>
                        {model.backendHint} · 适用：{model.scope}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                      {st.cached ? (
                        <>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11.5,
                              color: 'var(--sk-ok)',
                              fontWeight: 600,
                            }}
                          >
                            <CheckCircle2 size={14} /> 已缓存
                          </span>
                          <button
                            type="button"
                            className="sk-btn sk-btn-ghost sk-btn-xs"
                            disabled={isBusy}
                            onClick={() => void handleClearOne(model.id)}
                          >
                            <Trash2 size={12} /> 清除
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="sk-btn sk-btn-ghost sk-btn-xs"
                          disabled={isBusy}
                          onClick={() => void handlePrefetch(model.id)}
                        >
                          <Download size={12} />
                          {pct !== undefined ? `下载中 ${pct}%` : '预下载'}
                        </button>
                      )}
                    </div>
                  </div>
                  {pct !== undefined && (
                    <div className="sk-progress-track">
                      <div className="sk-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--sk-text-3)' }}>
            <ShieldCheck size={14} style={{ color: 'var(--sk-ok)' }} />
            所有推理均在浏览器本地完成，绝不上传任何素材
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="sk-btn sk-btn-subtle sk-btn-xs"
              disabled={busyId !== null}
              onClick={() => void refresh()}
            >
              <RefreshCw size={12} /> 刷新
            </button>
            <button
              type="button"
              className="sk-btn sk-btn-ghost sk-btn-xs"
              disabled={busyId !== null || cachedCount === 0}
              onClick={() => void handleClearAll()}
            >
              <Trash2 size={12} /> 清空全部缓存
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

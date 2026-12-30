import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Keyboard,
  Laptop,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  WifiOff,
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
import { usePwaStore } from '../shared/pwaInstall'
import { useThemeStore, type ThemePreference } from '../shared/themeStore'

export type ControlCenterTab = 'general' | 'shortcuts'

interface Props {
  open: boolean
  activeTab: ControlCenterTab
  onTabChange: (tab: ControlCenterTab) => void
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

const SHORTCUT_GROUPS: ReadonlyArray<{
  group: string
  items: ReadonlyArray<{ keys: string[]; label: string }>
}> = [
  {
    group: '全站导航与窗口',
    items: [
      { keys: ['Ctrl', 'K'], label: '打开全局 91 工具速搜与最近使用' },
      { keys: ['Ctrl', 'B'], label: '收起 / 展开当前工坊左侧导航栏' },
      { keys: ['['], label: '非输入状态下快速切换侧栏收起' },
      { keys: ['?'], label: '打开本快捷键速查面板' },
      { keys: ['Esc'], label: '关闭当前弹窗或浮层' },
    ],
  },
  {
    group: '矢量、图片与画布交互',
    items: [
      { keys: ['Ctrl', 'V'], label: '从剪贴板直接粘贴图片到当前画布' },
      { keys: ['Ctrl', 'Z'], label: '框选消除 / 拼图画布撤销一步' },
      { keys: ['Space', '拖拽'], label: '平移缩放后的高清画布视图' },
      { keys: ['滚轮'], label: '在框选消除 / 拼图画布无级缩放' },
      { keys: ['Delete'], label: '移除当前选中的框选区域或贴纸' },
    ],
  },
]

function fmtSize(bytes: number): string {
  if (bytes <= 0) return '0 MB'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

export function AiModelCenterModal({
  open,
  activeTab,
  onTabChange,
  onClose,
  onChanged,
}: Props) {
  const { preference, resolved, setPreference } = useThemeStore()
  const deferredPrompt = usePwaStore((s) => s.deferredPrompt)
  const pwaInstalled = usePwaStore((s) => s.installed)
  const swStatus = usePwaStore((s) => s.swStatus)
  const triggerInstall = usePwaStore((s) => s.triggerInstall)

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            <div className="sk-brand-mark" style={{ flexShrink: 0 }}>
              <SlidersHorizontal size={15} style={{ color: 'var(--sk-accent)' }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="sk-modal-title">模型与外观中心</div>
              <div style={{ fontSize: 12, color: 'var(--sk-text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                主题 · 桌面安装 · 外挂模型 · 快捷键
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <div className="sk-ctrl-tabs" role="tablist" aria-label="控制中心切换">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'general'}
                className={`sk-ctrl-tab${activeTab === 'general' ? ' is-active' : ''}`}
                onClick={() => onTabChange('general')}
              >
                <SlidersHorizontal size={12} /> 外观与模型
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'shortcuts'}
                className={`sk-ctrl-tab${activeTab === 'shortcuts' ? ' is-active' : ''}`}
                onClick={() => onTabChange('shortcuts')}
              >
                <Keyboard size={12} /> 快捷键
              </button>
            </div>
            <button type="button" className="sk-tool-pill is-icon" onClick={onClose} aria-label="关闭">
              <X size={15} />
            </button>
          </div>
        </div>

        {activeTab === 'shortcuts' ? (
          <div className="sk-shortcuts-wrap">
            {SHORTCUT_GROUPS.map((grp) => (
              <div key={grp.group} className="sk-ctrl-section">
                <div className="sk-ctrl-section-head">
                  <span className="sk-ctrl-section-title">
                    <Keyboard size={13} style={{ color: 'var(--sk-accent)' }} />
                    {grp.group}
                  </span>
                </div>
                <div className="sk-shortcut-list">
                  {grp.items.map((item) => (
                    <div key={item.label} className="sk-shortcut-row">
                      <span>{item.label}</span>
                      <span className="sk-shortcut-keys">
                        {item.keys.map((k, idx) => (
                          <span key={k} className="sk-shortcut-key-wrap">
                            {idx > 0 && <span className="sk-shortcut-plus">+</span>}
                            <kbd>{k}</kbd>
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ fontSize: 11.5, color: 'var(--sk-text-3)' }}>
              提示：macOS 用户可将 <code>Ctrl</code> 替换为 <code>⌘ Cmd</code>；在输入框内键入文字时不会误触发单键快捷键。
            </div>
          </div>
        ) : (
          <>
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

            {/* ── PWA 桌面独立窗口与离线壳 ── */}
            <div className="sk-ctrl-section">
              <div className="sk-ctrl-section-head">
                <span className="sk-ctrl-section-title">
                  <Laptop size={13} style={{ color: 'var(--sk-accent)' }} />
                  桌面应用与离线运行（PWA）
                </span>
                <span className="sk-ctrl-section-sub">
                  {swStatus === 'ready' ? '离线应用壳已就绪' : '标准网页运行'}
                </span>
              </div>
              <div className="sk-pwa-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className="sk-pwa-icon">
                    <WifiOff size={15} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--sk-text)' }}>
                      {pwaInstalled
                        ? '已以独立桌面窗口运行'
                        : '安装为无边框桌面应用，断网也可秒开工作台'}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--sk-text-2)', marginTop: 2 }}>
                      仅缓存同源应用壳与引擎静态文件，完整保留多线程隔离环境
                    </div>
                  </div>
                </div>
                {pwaInstalled ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11.5,
                      color: 'var(--sk-ok)',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    <CheckCircle2 size={14} /> 已安装
                  </span>
                ) : deferredPrompt ? (
                  <button
                    type="button"
                    className="sk-btn sk-btn-primary sk-btn-xs"
                    style={{ flexShrink: 0 }}
                    onClick={() => void triggerInstall()}
                  >
                    <Download size={12} /> 安装到桌面
                  </button>
                ) : (
                  <span className="sk-nav-badge" style={{ flexShrink: 0 }}>
                    可从地址栏图标安装
                  </span>
                )}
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
          </>
        )}
      </div>
    </div>
  )
}

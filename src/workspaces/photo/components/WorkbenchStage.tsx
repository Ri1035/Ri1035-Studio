import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  AlertTriangle,
  Download,
  Expand,
  Eye,
  FileImage,
  Image as ImageIcon,
  List,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { HandoffMenu } from '../../../design-system/HandoffMenu'
import {
  CLIP_RATIO_MAP,
  computePrintDimension,
  resizeCropPctRect,
  type CropHandle,
  type CropPctRect,
} from '../../../engines/photo/core/cropBoxMath'
import { computeTargetSize } from '../../../engines/photo/core/resize'
import type { ModeId, ProcessMeta, TaskSpec } from '../../../engines/photo/core/types'
import { saveBlob } from '../../../engines/photo/utils/download'
import { acceptForMode, filterFilesForMode } from '../../../engines/photo/utils/fileFilter'
import { formatBytes, formatRatio } from '../../../engines/photo/utils/format'
import { runTask } from '../../../engines/photo/workers/workerPool'
import type { TaskItem } from '../store/useTaskStore'
import { DropZone } from './DropZone'
import { PreviewDialog } from './PreviewDialog'
import { SplitCompare } from './SplitCompare'
import { TaskList } from './TaskList'
import type { UiSettings } from './ui-settings'

type StageView = 'canvas' | 'list'
type CanvasCompare = 'after' | 'before' | 'split'

interface LivePreviewResult {
  key: string
  url: string
  size: number
  meta: ProcessMeta
}

interface Props {
  mode: ModeId
  settings: UiSettings
  spec: TaskSpec
  specDirty: boolean
  tasks: TaskItem[]
  selectedId: string | null
  running: boolean
  notice: string
  onChangeSettings: (patch: Partial<UiSettings>) => void
  onFiles: (files: File[]) => void
  onReject: (msg: string) => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onClear: () => void
}

const CROP_HANDLES: ReadonlyArray<{ id: Exclude<CropHandle, 'move'>; cls: string; label: string }> = [
  { id: 'nw', cls: 'is-nw', label: '拖动左上角缩放' },
  { id: 'n', cls: 'is-n', label: '拖动上边缩放' },
  { id: 'ne', cls: 'is-ne', label: '拖动右上角缩放' },
  { id: 'e', cls: 'is-e', label: '拖动右边缩放' },
  { id: 'se', cls: 'is-se', label: '拖动右下角缩放' },
  { id: 's', cls: 'is-s', label: '拖动下边缩放' },
  { id: 'sw', cls: 'is-sw', label: '拖动左下角缩放' },
  { id: 'w', cls: 'is-w', label: '拖动左边缩放' },
]

function watermarkPosStyle(pos: UiSettings['wmPosition'], marginPct: number): CSSProperties {
  const m = `${marginPct}%`
  switch (pos) {
    case 'tl':
      return { top: m, left: m }
    case 'tr':
      return { top: m, right: m }
    case 'bl':
      return { bottom: m, left: m }
    case 'br':
      return { bottom: m, right: m }
    case 'center':
      return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
  }
}

function HeroCropCanvas({
  src,
  origWidth,
  origHeight,
  settings,
  onChange,
}: {
  src: string
  origWidth?: number
  origHeight?: number
  settings: UiSettings
  onChange: (patch: Partial<UiSettings>) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    handle: CropHandle
    startX: number
    startY: number
    initial: CropPctRect
  } | null>(null)

  const leftPct = Math.max(0, Math.min(100 - settings.clipW, settings.clipX))
  const topPct = Math.max(0, Math.min(100 - settings.clipH, settings.clipY))
  const targetAspect = CLIP_RATIO_MAP[settings.clipRatio] ?? null
  const imgAspect = origWidth && origHeight ? origWidth / origHeight : null

  const startDrag = (e: ReactPointerEvent<HTMLElement>, handle: CropHandle) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initial: { x: leftPct, y: topPct, w: settings.clipW, h: settings.clipH },
    }
  }

  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current
    const box = boxRef.current
    if (!d || !box) return
    const rect = box.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dxPct = ((e.clientX - d.startX) / rect.width) * 100
    const dyPct = ((e.clientY - d.startY) / rect.height) * 100
    const next = resizeCropPctRect(d.initial, d.handle, dxPct, dyPct, targetAspect, imgAspect)
    onChange({ clipX: next.x, clipY: next.y, clipW: next.w, clipH: next.h })
  }

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!dragRef.current) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    dragRef.current = null
  }

  const pxW = origWidth ? Math.max(1, Math.round((origWidth * settings.clipW) / 100)) : null
  const pxH = origHeight ? Math.max(1, Math.round((origHeight * settings.clipH) / 100)) : null

  return (
    <div ref={boxRef} className="hero-crop-wrap">
      <img src={src} alt="裁剪画布" className="hero-img" draggable={false} />
      <div
        className="clip-box"
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${settings.clipW}%`,
          height: `${settings.clipH}%`,
        }}
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="clip-thirds" aria-hidden="true">
          <span className="clip-third-v1" />
          <span className="clip-third-v2" />
          <span className="clip-third-h1" />
          <span className="clip-third-h2" />
        </div>
        <span className="clip-box-label">
          {pxW && pxH ? `${pxW} × ${pxH} px` : `${settings.clipW}% × ${settings.clipH}%`}
          {settings.clipRatio !== 'free' ? ` · ${settings.clipRatio}` : ''}
        </span>
        {CROP_HANDLES.map((h) => (
          <div
            key={h.id}
            role="slider"
            aria-label={h.label}
            aria-valuenow={settings.clipW}
            className={`clip-handle ${h.cls}`}
            onPointerDown={(e) => startDrag(e, h.id)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />
        ))}
      </div>
    </div>
  )
}

export function WorkbenchStage({
  mode,
  settings,
  spec,
  specDirty,
  tasks,
  selectedId,
  running,
  notice,
  onChangeSettings,
  onFiles,
  onReject,
  onSelect,
  onRemove,
  onClear,
}: Props) {
  const addInputRef = useRef<HTMLInputElement>(null)
  const [view, setView] = useState<StageView>('canvas')
  const [compareState, setCompareState] = useState<{ taskId: string; mode: CanvasCompare }>({
    taskId: '',
    mode: 'after',
  })
  const [dialogTaskId, setDialogTaskId] = useState<string | null>(null)
  const [holdingOriginal, setHoldingOriginal] = useState(false)
  const [livePreview, setLivePreview] = useState<LivePreviewResult | null>(null)
  const [liveEncodingKey, setLiveEncodingKey] = useState('')

  const liveReqIdRef = useRef(0)
  const liveUrlRef = useRef<string | null>(null)

  const doneTasks = tasks.filter((t) => t.status === 'done' && t.result)
  const totalIn = tasks.reduce((acc, t) => acc + t.size, 0)
  const totalOut = doneTasks.reduce((acc, t) => acc + (t.result?.size ?? 0), 0)

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null
  const dialogTask = dialogTaskId ? tasks.find((t) => t.id === dialogTaskId) ?? null : null

  const compareMode: CanvasCompare =
    selectedTask && compareState.taskId === selectedTask.id ? compareState.mode : 'after'
  const setCompareMode = (next: CanvasCompare) => {
    if (!selectedTask) return
    setCompareState({ taskId: selectedTask.id, mode: next })
  }

  // Squoosh 风格防抖单图实时压缩/格式转换预览（320ms 防抖 + 递增 ID 丢弃过期回包 + 严格 revoke）
  const supportsLiveCodec =
    (mode === 'compress' || mode === 'convert') &&
    Boolean(selectedTask?.previewUrl) &&
    !running &&
    (selectedTask?.size ?? 0) <= 15 * 1024 * 1024 &&
    !(selectedTask?.result && !specDirty)

  const liveKey = useMemo(() => {
    if (!supportsLiveCodec || !selectedTask) return ''
    return `${selectedTask.id}|${mode}|${spec.outputFormat}|${spec.compress.kind === 'quality' ? spec.compress.quality : 0}`
  }, [supportsLiveCodec, selectedTask, mode, spec])

  useEffect(() => {
    if (!liveKey || !selectedTask) {
      liveReqIdRef.current++
      return
    }
    const reqId = ++liveReqIdRef.current
    const timer = window.setTimeout(() => {
      setLiveEncodingKey(liveKey)
      void runTask(selectedTask.file, spec)
        .then(({ blob, meta }) => {
          if (reqId !== liveReqIdRef.current) return
          const nextUrl = URL.createObjectURL(blob)
          if (liveUrlRef.current) URL.revokeObjectURL(liveUrlRef.current)
          liveUrlRef.current = nextUrl
          setLivePreview({ key: liveKey, url: nextUrl, size: blob.size, meta })
          setLiveEncodingKey('')
        })
        .catch(() => {
          if (reqId === liveReqIdRef.current) setLiveEncodingKey('')
        })
    }, 320)

    return () => {
      window.clearTimeout(timer)
    }
  }, [liveKey, selectedTask, spec])
  const liveEncoding = Boolean(liveKey) && liveEncodingKey === liveKey

  useEffect(() => {
    return () => {
      if (liveUrlRef.current) URL.revokeObjectURL(liveUrlRef.current)
    }
  }, [])

  const handleAddFiles = (list: FileList | File[]) => {
    const { accepted, rejectedMessage } = filterFilesForMode(mode, list)
    if (rejectedMessage) onReject(rejectedMessage)
    if (accepted.length > 0) onFiles(accepted)
  }

  const toTransferFile = (task: TaskItem) => {
    const res = task.result
    return res
      ? new File([res.blob], res.outName, { type: res.blob.type || 'image/png' })
      : task.file
  }

  if (tasks.length === 0) {
    return (
      <section className="photo-stage">
        {notice && (
          <div className="stage-notice">
            <AlertTriangle size={14} /> {notice}
          </div>
        )}
        <DropZone mode={mode} onFiles={onFiles} onReject={onReject} />
      </section>
    )
  }

  const r = selectedTask?.result
  const activeLive = liveKey && livePreview?.key === liveKey ? livePreview : null
  const hasBefore = Boolean(selectedTask?.previewUrl)
  const hasFreshResult = Boolean(r?.url) && !specDirty
  const effectiveAfterUrl = hasFreshResult ? r!.url : (activeLive?.url ?? null)
  const effectiveAfterMeta = hasFreshResult ? r!.meta : (activeLive?.meta ?? null)
  const effectiveAfterSize = hasFreshResult ? r!.size : (activeLive?.size ?? null)
  const isUsingLivePreview = !hasFreshResult && Boolean(activeLive)

  const aspectChanged =
    effectiveAfterMeta &&
    effectiveAfterMeta.originalWidth > 0 &&
    effectiveAfterMeta.originalHeight > 0 &&
    effectiveAfterMeta.width > 0
      ? Math.abs(
          effectiveAfterMeta.originalWidth / effectiveAfterMeta.originalHeight -
            effectiveAfterMeta.width / effectiveAfterMeta.height,
        ) > 0.01
      : false
  const canSplit = hasBefore && Boolean(effectiveAfterUrl) && !aspectChanged

  const estResize =
    selectedTask?.origWidth && selectedTask?.origHeight && spec.mode === 'resize' && spec.resize.enabled
      ? computeTargetSize(selectedTask.origWidth, selectedTask.origHeight, spec.resize)
      : null

  const dpiPrintInfo =
    mode === 'dpi' && selectedTask?.origWidth && selectedTask?.origHeight
      ? computePrintDimension(selectedTask.origWidth, selectedTask.origHeight, settings.dpi)
      : null

  const showLiveEffect = (!hasFreshResult || compareMode === 'before') && !holdingOriginal
  const showHoldCompare =
    (mode === 'filter' || mode === 'watermark') && !hasFreshResult && hasBefore
  const showTopControls = Boolean(selectedTask && ((effectiveAfterUrl && hasBefore) || showHoldCompare))

  const liveFilterStyle: CSSProperties | undefined =
    mode === 'filter' && showLiveEffect
      ? {
          filter: `brightness(${settings.ftBrightness}%) contrast(${settings.ftContrast}%) saturate(${settings.ftSaturation}%) blur(${settings.ftBlur}px)`,
        }
      : undefined

  // 智能抠图画布实时底板预览（选择换底色时即时展示新纯色或渐变底）
  const removeBgBackdropStyle: CSSProperties | undefined =
    mode === 'remove-bg' && settings.rbAction === 'replace'
      ? settings.rbBgType === 'gradient'
        ? {
            background: `linear-gradient(${settings.rbDirection === 'horizontal' ? '90deg' : '180deg'}, ${settings.rbGradient1}, ${settings.rbGradient2})`,
          }
        : { background: settings.rbColor }
      : undefined

  return (
    <section className="photo-stage">
      <div className="stage-topbar">
        <div className="stage-stats">
          <span>
            共 <strong>{tasks.length}</strong> 张
          </span>
          <span className="stage-dot">·</span>
          <span>{formatBytes(totalIn)}</span>
          {doneTasks.length > 0 && (
            <>
              <span>→</span>
              <strong>{formatBytes(totalOut)}</strong>
              <span className={`badge ${totalOut <= totalIn ? 'shrink' : 'grow'}`}>
                {formatRatio(totalIn, totalOut)}
              </span>
              <span className="stage-done-count">
                已完成 {doneTasks.length}/{tasks.length}
              </span>
            </>
          )}
        </div>

        <div className="stage-top-actions">
          <div className="stage-view-toggle" role="tablist" aria-label="视图切换">
            <button
              type="button"
              className={`view-tab${view === 'canvas' ? ' active' : ''}`}
              onClick={() => setView('canvas')}
            >
              <ImageIcon size={13} /> 画布
            </button>
            <button
              type="button"
              className={`view-tab${view === 'list' ? ' active' : ''}`}
              onClick={() => setView('list')}
            >
              <List size={13} /> 列表
            </button>
          </div>

          <input
            ref={addInputRef}
            type="file"
            accept={acceptForMode(mode)}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) handleAddFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="stage-tool-btn"
            disabled={running}
            onClick={() => addInputRef.current?.click()}
          >
            <Plus size={14} /> 添加图片
          </button>
          <button
            type="button"
            className="stage-tool-btn ghost"
            disabled={running}
            onClick={onClear}
          >
            <Trash2 size={14} /> 清空
          </button>
        </div>
      </div>

      {notice && (
        <div className="stage-notice">
          <AlertTriangle size={14} /> {notice}
        </div>
      )}

      {view === 'list' ? (
        <div className="stage-list-scroll">
          <TaskList
            tasks={tasks}
            spec={spec}
            selectedId={selectedTask?.id ?? null}
            onSelect={(id) => onSelect(id)}
            onRemove={onRemove}
          />
        </div>
      ) : (
        <div className="stage-canvas-layout">
          <div className="hero-viewport">
            {showTopControls && selectedTask && (
              <div className="hero-top-controls">
                {effectiveAfterUrl && hasBefore ? (
                  <>
                    <div className="hero-pill-tabs" role="tablist" aria-label="对比模式">
                      <button
                        type="button"
                        className={`hero-pill-tab${compareMode === 'after' ? ' active' : ''}`}
                        onClick={() => setCompareMode('after')}
                      >
                        {isUsingLivePreview ? '实时效果' : '处理后'}
                      </button>
                      <button
                        type="button"
                        className={`hero-pill-tab${compareMode === 'before' ? ' active' : ''}`}
                        onClick={() => setCompareMode('before')}
                      >
                        原图
                      </button>
                      {canSplit && (
                        <button
                          type="button"
                          className={`hero-pill-tab${compareMode === 'split' ? ' active' : ''}`}
                          onClick={() => setCompareMode('split')}
                        >
                          拖拽对比
                        </button>
                      )}
                    </div>
                    {isUsingLivePreview && (
                      <span className="hero-live-badge">
                        <Sparkles size={11} /> 实时预估
                      </span>
                    )}
                    {hasFreshResult && (
                      <button
                        type="button"
                        className="hero-zoom-btn"
                        title="全屏放大对比"
                        onClick={() => setDialogTaskId(selectedTask.id)}
                      >
                        <Expand size={13} /> 放大
                      </button>
                    )}
                  </>
                ) : (
                  showHoldCompare && (
                    <button
                      type="button"
                      className={`hero-zoom-btn${holdingOriginal ? ' is-holding' : ''}`}
                      onPointerDown={() => setHoldingOriginal(true)}
                      onPointerUp={() => setHoldingOriginal(false)}
                      onPointerLeave={() => setHoldingOriginal(false)}
                      onPointerCancel={() => setHoldingOriginal(false)}
                    >
                      <Eye size={13} /> {holdingOriginal ? '正在显示原图' : '按住对比原图'}
                    </button>
                  )
                )}
              </div>
            )}

            <div className={`hero-surface${showTopControls ? ' has-top-controls' : ''}`}>
              {selectedTask ? (
                mode === 'clip' && selectedTask.previewUrl && !hasFreshResult ? (
                  <HeroCropCanvas
                    src={selectedTask.previewUrl}
                    origWidth={selectedTask.origWidth}
                    origHeight={selectedTask.origHeight}
                    settings={settings}
                    onChange={onChangeSettings}
                  />
                ) : effectiveAfterUrl && compareMode === 'split' && selectedTask.previewUrl ? (
                  <SplitCompare
                    beforeSrc={selectedTask.previewUrl}
                    afterSrc={effectiveAfterUrl}
                    name={selectedTask.name}
                    className="hero-split"
                  />
                ) : effectiveAfterUrl || selectedTask.previewUrl ? (
                  <div className="hero-media-frame" style={removeBgBackdropStyle}>
                    <img
                      className="hero-img"
                      src={
                        effectiveAfterUrl && compareMode !== 'before'
                          ? effectiveAfterUrl
                          : selectedTask.previewUrl || effectiveAfterUrl!
                      }
                      alt={selectedTask.name}
                      style={liveFilterStyle}
                    />
                    {mode === 'watermark' && showLiveEffect && settings.wmText.trim() && (
                      <span
                        className="hero-wm-preview"
                        style={{
                          ...watermarkPosStyle(settings.wmPosition, settings.wmMarginRatio),
                          color: settings.wmColor,
                          opacity: settings.wmOpacity / 100,
                          fontSize: `${Math.max(12, Math.round(settings.wmSizeRatio * 3.2))}px`,
                        }}
                      >
                        {settings.wmText}
                      </span>
                    )}
                    {mode === 'remove-bg' && settings.rbAction === 'replace' && !hasFreshResult && (
                      <span className="hero-bg-swatch-chip">
                        <i style={removeBgBackdropStyle} />
                        换底色已就绪 · 点击开始抠图合成
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="hero-fallback">
                    <FileImage size={40} />
                    <span>{selectedTask.name}</span>
                    <small>此格式暂不支持直接预览，点击右侧「开始处理」即可转换</small>
                  </div>
                )
              ) : null}

              {selectedTask?.status === 'running' && (
                <div className="hero-running-pill">
                  <Loader2 size={14} className="spin" />
                  <span>{selectedTask.progressLabel || '正在本地处理…'}</span>
                </div>
              )}

              {liveEncoding && selectedTask?.status !== 'running' && (
                <div className="hero-running-pill is-subtle">
                  <Loader2 size={13} className="spin" />
                  <span>正在生成实时画质预览…</span>
                </div>
              )}
            </div>

            {selectedTask && (
              <div className="hero-bottom-bar">
                <div className="hero-info-meta">
                  <span className="hero-filename" title={selectedTask.name}>
                    {selectedTask.name}
                  </span>
                  {r && !specDirty ? (
                    <>
                      {r.meta.width > 0 && r.meta.originalWidth > 0 && (
                        <span className="hero-dim-pill done">
                          {r.meta.originalWidth}×{r.meta.originalHeight} → {r.meta.width}×{r.meta.height} px
                        </span>
                      )}
                      {r.meta.dpi !== undefined && (
                        <span className="badge dpi-badge">
                          {r.meta.originalDpi != null
                            ? `${Math.round(r.meta.originalDpi)} → ${r.meta.dpi} DPI`
                            : `${r.meta.dpi} DPI`}
                        </span>
                      )}
                      <span className="hero-size-delta">
                        {formatBytes(selectedTask.size)} → {formatBytes(r.size)} ({formatRatio(selectedTask.size, r.size)})
                      </span>
                    </>
                  ) : isUsingLivePreview && effectiveAfterSize !== null ? (
                    <>
                      <span className="hero-dim-pill est">
                        预计 {formatBytes(selectedTask.size)} → {formatBytes(effectiveAfterSize)}（
                        {formatRatio(selectedTask.size, effectiveAfterSize)}）
                      </span>
                      {effectiveAfterMeta && (
                        <span className="hero-size-delta">
                          {effectiveAfterMeta.format.toUpperCase()}
                        </span>
                      )}
                    </>
                  ) : mode === 'dpi' ? (
                    <>
                      <span className="hero-dim-pill">
                        原图 {selectedTask.origDpi ? `${Math.round(selectedTask.origDpi)} DPI` : '未标 DPI'} → 目标{' '}
                        {settings.dpi} DPI
                      </span>
                      {dpiPrintInfo && (
                        <span className="hero-dim-pill est">
                          印刷约 {dpiPrintInfo.label}
                          {dpiPrintInfo.paperHint ? `（${dpiPrintInfo.paperHint}）` : ''}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      {estResize && selectedTask.origWidth && selectedTask.origHeight ? (
                        <span className="hero-dim-pill est">
                          原图 {selectedTask.origWidth}×{selectedTask.origHeight} → 预计 {estResize.width}×
                          {estResize.height} px
                        </span>
                      ) : selectedTask.origWidth && selectedTask.origHeight ? (
                        <span className="hero-dim-pill">
                          {selectedTask.origWidth}×{selectedTask.origHeight} px
                        </span>
                      ) : null}
                      <span className="hero-size-delta">{formatBytes(selectedTask.size)}</span>
                    </>
                  )}
                </div>

                <div className="hero-quick-actions">
                  {r && (
                    <button
                      type="button"
                      className="hero-action-btn primary"
                      onClick={() => saveBlob(r.blob, r.outName)}
                    >
                      <Download size={13} /> 下载此图
                    </button>
                  )}
                  <HandoffMenu
                    kind="raster"
                    exclude="photo"
                    sourceLabel="图片工坊"
                    buttonLabel="发送到"
                    placement="up"
                    getFiles={() => [toTransferFile(selectedTask)]}
                  />
                  {!r && selectedTask.previewUrl && (
                    <button
                      type="button"
                      className="hero-action-btn"
                      onClick={() => setDialogTaskId(selectedTask.id)}
                    >
                      <Expand size={13} /> 看大图
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="filmstrip" aria-label="图片队列">
            {tasks.map((t) => {
              const active = t.id === selectedTask?.id
              const tr = t.result
              const cardEst =
                !tr && t.origWidth && t.origHeight && spec.mode === 'resize' && spec.resize.enabled
                  ? computeTargetSize(t.origWidth, t.origHeight, spec.resize)
                  : null
              return (
                <div
                  key={t.id}
                  className={`film-card${active ? ' active' : ''}`}
                  onClick={() => onSelect(t.id)}
                >
                  <div className="film-thumb-wrap">
                    {t.previewUrl ? (
                      <img className="film-thumb" src={tr?.url || t.previewUrl} alt={t.name} />
                    ) : (
                      <div className="film-thumb film-thumb-empty">
                        <FileImage size={18} />
                      </div>
                    )}
                    <span className={`film-status-dot ${t.status}`} />
                  </div>

                  <div className="film-meta">
                    <div className="film-name" title={t.name}>
                      {t.name}
                    </div>
                    <div className="film-sub">
                      {t.status === 'running' ? (
                        <span className="film-running">{t.progressLabel || '处理中…'}</span>
                      ) : t.status === 'error' ? (
                        <span className="film-err">{t.error || '处理失败'}</span>
                      ) : tr ? (
                        <>
                          {tr.meta.width > 0 ? `${tr.meta.width}×${tr.meta.height}` : formatBytes(tr.size)}
                          {tr.meta.dpi !== undefined ? ` · ${tr.meta.dpi} DPI` : ` · ${formatRatio(t.size, tr.size)}`}
                        </>
                      ) : cardEst ? (
                        `预计 ${cardEst.width}×${cardEst.height}`
                      ) : t.origWidth && t.origHeight ? (
                        `${t.origWidth}×${t.origHeight}`
                      ) : (
                        formatBytes(t.size)
                      )}
                    </div>
                  </div>

                  <div className="film-actions" onClick={(e) => e.stopPropagation()}>
                    {tr && (
                      <button
                        type="button"
                        className="film-icon-btn download"
                        title="下载此图"
                        onClick={() => saveBlob(tr.blob, tr.outName)}
                      >
                        <Download size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="film-icon-btn"
                      title="移除"
                      onClick={() => onRemove(t.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {dialogTask && <PreviewDialog task={dialogTask} onClose={() => setDialogTaskId(null)} />}
    </section>
  )
}

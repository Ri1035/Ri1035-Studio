import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import {
  AlertTriangle,
  Archive,
  Download,
  Loader2,
  Play,
  RefreshCcw,
  Send,
  UploadCloud,
} from 'lucide-react'
import type { ModeId } from '../../engines/photo/core/types'
import { saveBlob } from '../../engines/photo/utils/download'
import { filterFilesForMode } from '../../engines/photo/utils/fileFilter'
import { zipBlobs } from '../../engines/photo/utils/zip'
import { useSidebarStore } from '../../shared/sidebarStore'
import { useStudioTransfer } from '../../shared/transferStore'
import { useGlobalFileDrop } from '../../shared/useGlobalFileDrop'
import { ModeTabs } from './components/ModeTabs'
import { MODE_META, type PhotoViewMode } from './components/modeMeta'
import { WorkbenchStage } from './components/WorkbenchStage'
import { Base64Panel } from './components/panels/Base64Panel'
import { ClipPanel } from './components/panels/ClipPanel'
import { CompressPanel } from './components/panels/CompressPanel'
import { ConvertPanel } from './components/panels/ConvertPanel'
import { DpiPanel } from './components/panels/DpiPanel'
import { FilterPanel } from './components/panels/FilterPanel'
import { GifPanel } from './components/panels/GifPanel'
import { RemoveBgPanel } from './components/panels/RemoveBgPanel'
import { ResizePanel } from './components/panels/ResizePanel'
import { SplitPanel } from './components/panels/SplitPanel'
import { TargetSizePanel } from './components/panels/TargetSizePanel'
import { WatermarkPanel } from './components/panels/WatermarkPanel'
import { buildSpec, loadUiSettings, saveUiSettings, type UiSettings } from './components/ui-settings'
import { useTaskStore, type TaskItem } from './store/useTaskStore'
import './photo.css'

const VALID_MODES: ReadonlySet<PhotoViewMode> = new Set([
  'compress',
  'target-size',
  'convert',
  'resize',
  'dpi',
  'split',
  'gif',
  'clip',
  'watermark',
  'filter',
  'base64',
  'remove-bg',
  'eraser',
  'collage',
])

const DEFAULT_MODE: PhotoViewMode = 'resize'
const EMBEDDED_MODES = new Set<PhotoViewMode>(['eraser', 'collage'])
const SELF_CONTAINED_THREE_COL_MODES = new Set<PhotoViewMode>(['split', 'base64'])

function makePasteName(file: File, index: number): File {
  if (file.name && file.name !== 'image.png' && file.name !== 'blob') return file
  const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
  const now = new Date()
  const stamp = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join('')
  const suffix = index > 0 ? `-${index + 1}` : ''
  return new File([file], `粘贴图片-${stamp}${suffix}.${ext}`, { type: file.type || 'image/png' })
}

function taskToBestFile(t: TaskItem): File {
  if (t.result) {
    return new File([t.result.blob], t.result.outName, { type: t.result.blob.type || 'image/png' })
  }
  return t.file
}

export interface PhotoWorkspaceProps {
  /** 由顶层 App 组合根注入的自治子工坊（框选消除 / 拼图工坊），保障跨工坊零直连隔离 */
  renderEmbeddedMode?: (mode: 'eraser' | 'collage') => ReactNode
}

export default function PhotoWorkspace({ renderEmbeddedMode }: PhotoWorkspaceProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const paramMode = searchParams.get('mode') as PhotoViewMode | null
  const mode: PhotoViewMode = paramMode && VALID_MODES.has(paramMode) ? paramMode : DEFAULT_MODE
  const isEmbedded = EMBEDDED_MODES.has(mode)
  const isSelfThreeCol = SELF_CONTAINED_THREE_COL_MODES.has(mode)
  const batchMode: ModeId = !isEmbedded && !isSelfThreeCol ? (mode as ModeId) : 'resize'
  const meta = MODE_META[mode]

  const [settings, setSettings] = useState<UiSettings>(loadUiSettings)
  const [notice, setNotice] = useState('')
  const [zipPercent, setZipPercent] = useState<number | null>(null)
  const [lastRunSpecKey, setLastRunSpecKey] = useState('')

  const {
    tasks,
    selectedId,
    running,
    addFiles,
    selectTask,
    removeTask,
    clearAll,
    promoteResultsToInput,
    startAll,
    startPending,
  } = useTaskStore()
  const consumeTransfer = useStudioTransfer((s) => s.consume)
  const sendFile = useStudioTransfer((s) => s.sendFile)
  const sendFiles = useStudioTransfer((s) => s.sendFiles)
  const sidebarCollapsed = useSidebarStore((s) => s.collapsed.photo)
  const toggleSidebar = useSidebarStore((s) => s.toggle)
  const setSidebarCollapsed = useSidebarStore((s) => s.setCollapsed)

  // 桌面窄屏笔记本（1025px~1180px）进入嵌入式框选消除/拼图时自动将外侧栏收起为 54px 迷你轨，给画布留足空间
  useEffect(() => {
    if (!isEmbedded || typeof window === 'undefined') return
    if (window.innerWidth > 1024 && window.innerWidth <= 1180) {
      setSidebarCollapsed('photo', true)
    }
  }, [isEmbedded, setSidebarCollapsed])

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null
  const firstPreviewTask = selectedTask?.previewUrl
    ? selectedTask
    : (tasks.find((t) => t.previewUrl) ?? null)
  const firstPreviewUrl = firstPreviewTask?.previewUrl ?? null
  const selectedAspect =
    selectedTask?.origWidth && selectedTask?.origHeight
      ? selectedTask.origWidth / selectedTask.origHeight
      : null

  const currentSpec = buildSpec(batchMode, settings)
  const currentSpecKey = JSON.stringify(currentSpec)
  const doneTasks = tasks.filter((t) => t.status === 'done' && t.result)
  const specDirty = doneTasks.length > 0 && lastRunSpecKey !== '' && lastRunSpecKey !== currentSpecKey

  const isBatchPipeline = !isEmbedded && !isSelfThreeCol

  const handleFiles = useCallback(
    (files: File[]) => {
      const added = addFiles(files)
      if (added < files.length) setNotice('一次最多处理 100 张，超出部分已忽略')
      else if (added > 0) setNotice('')
      if (added > 0 && settings.autoProcess && isBatchPipeline) {
        const spec = buildSpec(batchMode, settings)
        setLastRunSpecKey(JSON.stringify(spec))
        void startPending(spec)
      }
    },
    [addFiles, batchMode, isBatchPipeline, setLastRunSpecKey, setNotice, settings, startPending],
  )

  useEffect(() => {
    const incoming = consumeTransfer('photo')
    if (incoming?.files.length) addFiles(incoming.files)
  }, [consumeTransfer, addFiles])

  const handleDropFiles = useCallback(
    (files: FileList) => {
      const { accepted, rejectedMessage } = filterFilesForMode(batchMode, files)
      if (rejectedMessage) setNotice(rejectedMessage)
      if (accepted.length > 0) handleFiles(accepted)
    },
    [batchMode, handleFiles, setNotice],
  )

  const { dragging: globalDragging, dismiss: dismissDrop } = useGlobalFileDrop({
    enabled: isBatchPipeline,
    onDropFiles: handleDropFiles,
  })

  useEffect(() => {
    if (!isBatchPipeline) return
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      )
      if (files.length === 0) return
      e.preventDefault()
      const named = files.map((f, idx) => makePasteName(f, idx))
      const { accepted, rejectedMessage } = filterFilesForMode(batchMode, named)
      if (rejectedMessage) setNotice(rejectedMessage)
      if (accepted.length > 0) handleFiles(accepted)
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [batchMode, handleFiles, isBatchPipeline])

  const handleModeChange = useCallback(
    (next: PhotoViewMode) => {
      setNotice('')
      setSearchParams(next === DEFAULT_MODE ? {} : { mode: next }, { replace: true })
    },
    [setNotice, setSearchParams],
  )

  const patch = (p: Partial<UiSettings>) =>
    setSettings((s) => {
      const next = { ...s, ...p }
      saveUiSettings(next)
      return next
    })

  const handleStart = () => {
    setNotice('')
    setLastRunSpecKey(currentSpecKey)
    void startAll(currentSpec)
  }

  const handlePromoteResults = () => {
    const count = promoteResultsToInput()
    if (count > 0) {
      setLastRunSpecKey('')
      setNotice(`已将 ${count} 张处理结果载入输入队列，可直接切换任意工具继续编辑`)
    }
  }

  const handleExport = async () => {
    if (doneTasks.length === 0) return
    if (doneTasks.length === 1) {
      const r = doneTasks[0].result!
      saveBlob(r.blob, r.outName)
      return
    }
    setZipPercent(0)
    try {
      const blob = await zipBlobs(
        doneTasks.map((t) => ({ name: t.result!.outName, blob: t.result!.blob })),
        (p) => setZipPercent(Math.round(p)),
      )
      saveBlob(blob, 'Ri1035-Studio-打包.zip')
    } finally {
      setZipPercent(null)
    }
  }

  const sendQueueToEmbedded = () => {
    if (tasks.length === 0) return
    if (mode === 'eraser') {
      const target = selectedTask ?? tasks[0]
      sendFile('eraser', taskToBestFile(target), '图片工坊队列')
      return
    }
    if (mode === 'collage') {
      sendFiles(
        'collage',
        tasks.slice(0, 16).map(taskToBestFile),
        '图片工坊队列',
      )
    }
  }

  const primaryLabel = running
    ? `处理中 (${doneTasks.length}/${tasks.length})…`
    : tasks.length === 0
      ? '请先导入图片'
      : specDirty
        ? `重新处理${tasks.length > 1 ? `（${tasks.length} 张）` : ''}`
        : `开始处理${tasks.length > 1 ? `（${tasks.length} 张）` : ''}`

  return (
    <div className="ws-photo photo-scope">
      <div
        className={`photo-workbench${isEmbedded ? ' is-embedded' : ''}${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}
      >
        <ModeTabs
          mode={mode}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => toggleSidebar('photo')}
          onChange={handleModeChange}
        />

        {isEmbedded ? (
          <div className="photo-embedded-host">
            {tasks.length > 0 && (
              <div className="photo-queue-bridge">
                <span>
                  图片工坊队列中已有 <strong>{tasks.length}</strong> 张素材
                </span>
                <button type="button" className="photo-queue-bridge-btn" onClick={sendQueueToEmbedded}>
                  <Send size={12} />
                  {mode === 'eraser'
                    ? `一键导入当前选中图（${(selectedTask ?? tasks[0]).name}）`
                    : `一键导入${tasks.length > 16 ? '前 16 张' : `全部 ${tasks.length} 张`}到拼图`}
                </button>
              </div>
            )}
            <div key={mode} className="photo-embedded-stage sk-panel-enter">
              {renderEmbeddedMode?.(mode as 'eraser' | 'collage')}
            </div>
          </div>
        ) : mode === 'split' ? (
          <SplitPanel
            fallbackSrc={firstPreviewUrl}
            fallbackName={firstPreviewTask?.name}
            fallbackWidth={firstPreviewTask?.origWidth}
            fallbackHeight={firstPreviewTask?.origHeight}
            onOpenCollage={() => handleModeChange('collage')}
          />
        ) : mode === 'base64' ? (
          <Base64Panel
            fallbackFile={selectedTask ? taskToBestFile(selectedTask) : null}
            onAddToQueue={(file) => {
              addFiles([file])
            }}
          />
        ) : (
          <>
            <WorkbenchStage
              mode={batchMode}
              settings={settings}
              spec={currentSpec}
              specDirty={specDirty}
              tasks={tasks}
              selectedId={selectedTask?.id ?? null}
              running={running}
              notice={notice}
              onChangeSettings={patch}
              onFiles={handleFiles}
              onReject={setNotice}
              onSelect={selectTask}
              onRemove={removeTask}
              onClear={clearAll}
            />

            <aside className="photo-inspector" aria-label="参数设置">
              <div className="inspector-header">
                <div className="inspector-title-row">
                  <h2 className="inspector-title">{meta.label}</h2>
                  <span className="inspector-group-pill">{meta.group}</span>
                </div>
                <p className="inspector-desc">{meta.desc}</p>
              </div>

              <div key={batchMode} className="inspector-body sk-panel-enter">
                {batchMode === 'compress' && <CompressPanel settings={settings} onChange={patch} />}
                {batchMode === 'target-size' && <TargetSizePanel settings={settings} onChange={patch} />}
                {batchMode === 'convert' && <ConvertPanel settings={settings} onChange={patch} />}
                {batchMode === 'resize' && <ResizePanel settings={settings} onChange={patch} />}
                {batchMode === 'dpi' && (
                  <DpiPanel
                    settings={settings}
                    onChange={patch}
                    origWidth={selectedTask?.origWidth}
                    origHeight={selectedTask?.origHeight}
                    origDpi={selectedTask?.origDpi}
                  />
                )}
                {batchMode === 'gif' && <GifPanel settings={settings} onChange={patch} />}
                {batchMode === 'clip' && (
                  <ClipPanel settings={settings} onChange={patch} imgAspect={selectedAspect} />
                )}
                {batchMode === 'watermark' && <WatermarkPanel settings={settings} onChange={patch} />}
                {batchMode === 'filter' && <FilterPanel settings={settings} onChange={patch} />}
                {batchMode === 'remove-bg' && <RemoveBgPanel settings={settings} onChange={patch} />}
              </div>

              <div className="inspector-footer">
                {specDirty && !running && (
                  <div className="inspector-dirty-banner">
                    <AlertTriangle size={13} />
                    <span>参数已变更，点击下方重新处理生效</span>
                  </div>
                )}

                <label className="auto-run-row">
                  <input
                    type="checkbox"
                    checked={settings.autoProcess}
                    onChange={(e) => patch({ autoProcess: e.target.checked })}
                  />
                  <span>拖入图片后自动开始处理</span>
                </label>

                <button
                  type="button"
                  className="glossy-btn full-width"
                  disabled={running || tasks.length === 0}
                  onClick={handleStart}
                >
                  {running ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                  {primaryLabel}
                </button>

                {doneTasks.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="glossy-btn secondary full-width"
                      disabled={zipPercent !== null}
                      onClick={() => void handleExport()}
                    >
                      {doneTasks.length === 1 ? <Download size={15} /> : <Archive size={15} />}
                      {zipPercent !== null
                        ? `正在打包 ZIP (${zipPercent}%)…`
                        : doneTasks.length === 1
                          ? '下载图片'
                          : `打包下载 ZIP（${doneTasks.length} 张）`}
                    </button>
                    <button
                      type="button"
                      className="glossy-btn subtle full-width"
                      disabled={running}
                      title="把当前处理产物无损替换回输入队列，继续做压缩、缩放、改 DPI 或拼图"
                      onClick={handlePromoteResults}
                    >
                      <RefreshCcw size={14} /> 用结果继续处理（接力编辑）
                    </button>
                  </>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {globalDragging && isBatchPipeline && (
        <div className="photo-drop-overlay" onClick={dismissDrop} aria-hidden="true">
          <div className="photo-drop-overlay-card">
            <UploadCloud size={34} />
            <strong>松手即可导入到「{meta.label}」</strong>
            <span>单批支持最多 100 张 · 纯本地处理绝不上传</span>
          </div>
        </div>
      )}
    </div>
  )
}

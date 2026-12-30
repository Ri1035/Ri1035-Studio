import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Copy,
  Download,
  LayoutGrid,
  Library,
  Loader2,
  Redo2,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
  Type,
  Undo2,
  UploadCloud,
} from 'lucide-react'
import { HandoffMenu } from '../../design-system/HandoffMenu'
import {
  buildFilename,
  copyBlobToClipboard,
  downloadBlob,
  FORMAT_LABEL,
  renderToBlob,
  supportsWebp,
} from '../../engines/collage/lib/export'
import { ACCEPT_ATTR } from '../../engines/collage/lib/image'
import { exportLongImage, layoutLong, LONG_SLICE_HEIGHT, zipLongParts } from '../../engines/collage/lib/longCollage'
import { computeExportSize } from '../../engines/collage/lib/render'
import type { ExportFormat } from '../../engines/collage/types'
import { useStudioTransfer } from '../../shared/transferStore'
import { useGlobalFileDrop } from '../../shared/useGlobalFileDrop'
import { AssetPanel } from './components/AssetPanel'
import { CollageStage } from './components/CollageStage'
import { ExportPanel } from './components/ExportPanel'
import { LayoutPanel } from './components/LayoutPanel'
import { LongCollagePanel, type LongSubTab } from './components/LongCollagePanel'
import { LongStage } from './components/LongStage'
import { PhotoTray } from './components/PhotoTray'
import { StylePanel } from './components/StylePanel'
import { TextPanel } from './components/TextPanel'
import { WatermarkPanel } from './components/WatermarkPanel'
import { useAssets } from './hooks/useAssets'
import { useCollage } from './hooks/useCollage'
import { useLongCollage } from './hooks/useLongCollage'
import { useI18n } from './i18n'
import './collage.css'

type Tab = 'long' | 'layout' | 'style' | 'text' | 'assets'

function isEditableEl(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable
}

export default function CollageWorkspace() {
  const { t } = useI18n()
  const store = useCollage()
  const assetStore = useAssets()
  const longStore = useLongCollage()

  const [tab, setTab] = useState<Tab>('layout')
  const [longSubTab, setLongSubTab] = useState<LongSubTab>('images')
  const [busy, setBusy] = useState(false)
  const [copying, setCopying] = useState(false)
  const [longBusy, setLongBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<{ size: number; width: number; height: number } | null>(null)
  const [longResult, setLongResult] = useState<{ size: number; width: number; height: number; parts?: number } | null>(
    null,
  )
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const replaceIndexRef = useRef<number | null>(null)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  // 跨工坊内存导入：根据当前所处模式导入到对应工作区（长拼图或网格拼图）
  const { addFiles: addCollageFiles, notice: storeNotice, setNotice: setStoreNotice } = store
  const { addFiles: addLongFiles, notice: longNotice, setNotice: setLongNotice } = longStore
  const pendingCollage = useStudioTransfer((s) => s.pending.collage)
  const consumeTransfer = useStudioTransfer((s) => s.consume)
  useEffect(() => {
    if (!pendingCollage) return
    const incoming = consumeTransfer('collage')
    if (incoming?.files.length) {
      if (tab === 'long') {
        void addLongFiles(incoming.files)
      } else {
        void addCollageFiles(incoming.files)
      }
    }
  }, [pendingCollage, consumeTransfer, addCollageFiles, addLongFiles, tab])

  useEffect(() => {
    if (!storeNotice) return
    const timer = window.setTimeout(() => setStoreNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [storeNotice, setStoreNotice])

  useEffect(() => {
    if (!longNotice) return
    const timer = window.setTimeout(() => setLongNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [longNotice, setLongNotice])

  const visibleToast = toast ?? (tab === 'long' ? longNotice : storeNotice)

  // 全局撤销 / 重做快捷键：Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z、Ctrl/Cmd+Y
  const isLong = tab === 'long'
  const activeCanUndo = isLong ? longStore.canUndo : store.canUndo
  const activeCanRedo = isLong ? longStore.canRedo : store.canRedo
  const handleUndo = useCallback(() => {
    const ok = isLong ? longStore.undo() : store.undo()
    if (ok) showToast('已撤销上一步')
  }, [isLong, longStore, store, showToast])
  const handleRedo = useCallback(() => {
    const ok = isLong ? longStore.redo() : store.redo()
    if (ok) showToast('已重做')
  }, [isLong, longStore, store, showToast])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEl(e.target)) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        if (activeCanUndo) {
          e.preventDefault()
          handleUndo()
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (activeCanRedo) {
          e.preventDefault()
          handleRedo()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeCanUndo, activeCanRedo, handleUndo, handleRedo])

  const openPicker = useCallback((replaceIndex?: number) => {
    replaceIndexRef.current = replaceIndex ?? null
    const input = fileInputRef.current
    if (!input) return
    input.value = ''
    input.click()
  }, [])

  const handleInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files
      if (!files || files.length === 0) return
      const replaceIndex = replaceIndexRef.current
      replaceIndexRef.current = null
      if (replaceIndex != null) {
        await store.replacePhotoAt(replaceIndex, files[0])
      } else {
        await store.addFiles(files)
      }
    },
    [store],
  )

  const handleDropped = useCallback(
    async (files: FileList | File[]) => {
      if (tab === 'long') {
        await longStore.addFiles(files)
      } else {
        await store.addFiles(files)
      }
    },
    [longStore, store, tab],
  )

  const { dragging: globalDragging, dismiss: dismissDrop } = useGlobalFileDrop({
    onDropFiles: (files) => {
      void handleDropped(files)
    },
  })

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableEl(e.target)) return
      const items = e.clipboardData?.files
      if (items && items.length > 0) {
        e.preventDefault()
        void handleDropped(items)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [handleDropped])

  const handleExport = useCallback(async () => {
    if (store.filledCount === 0) return
    setBusy(true)
    try {
      let options = store.exportOptions
      if (options.format === 'webp' && !(await supportsWebp())) {
        showToast(t('unsupportedWebp'))
        options = { ...options, format: 'png' }
      }
      const result = await renderToBlob(store.scene, options)
      downloadBlob(result.blob, buildFilename(options.format, result.width))
      setLastResult({ size: result.blob.size, width: result.width, height: result.height })
    } catch (error) {
      showToast(`${t('exportFailed')}：${error instanceof Error ? error.message : ''}`)
    } finally {
      setBusy(false)
    }
  }, [store, showToast, t])

  const handleCopyGrid = useCallback(async () => {
    if (store.filledCount === 0) return
    setCopying(true)
    try {
      const result = await renderToBlob(store.scene, { ...store.exportOptions, format: 'png' })
      await copyBlobToClipboard(result.blob)
      showToast(t('copiedImage'))
    } catch (error) {
      showToast(`${t('copyFailed')}：${error instanceof Error ? error.message : ''}`)
    } finally {
      setCopying(false)
    }
  }, [store, showToast, t])

  const getGridHandoffFiles = useCallback(async () => {
    if (store.filledCount === 0) return []
    const options = { ...store.exportOptions, format: 'png' as ExportFormat }
    const result = await renderToBlob(store.scene, options)
    return [new File([result.blob], buildFilename('png', result.width), { type: 'image/png' })]
  }, [store])

  const handleLongExport = useCallback(async () => {
    const { photos, scene, exportState } = longStore
    if (photos.length === 0) return
    setLongBusy(true)
    try {
      let options = exportState
      if (options.format === 'webp' && !(await supportsWebp())) {
        showToast(t('unsupportedWebp'))
        options = { ...options, format: 'png' }
      }
      const parts = await exportLongImage(scene, options)
      const d = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
      const ext = options.format === 'jpeg' ? 'jpg' : options.format
      const baseName = `ri1035-long-${options.width}-${stamp}`

      if (parts.length > 1 && options.zipSlices) {
        const zipBlob = await zipLongParts(parts, baseName, ext)
        downloadBlob(zipBlob, `${baseName}_${parts.length}slices.zip`)
        showToast(`已将 ${parts.length} 段切片打包为 ZIP 下载`)
      } else {
        parts.forEach((part) => {
          const suffix = parts.length > 1 ? `_p${part.part}of${part.total}` : ''
          downloadBlob(part.blob, `${baseName}${suffix}.${ext}`)
        })
      }
      const first = parts[0]
      setLongResult({
        size: parts.reduce((sum, p) => sum + p.blob.size, 0),
        width: first.width,
        height: first.height,
        parts: parts.length,
      })
    } catch (error) {
      showToast(`${t('exportFailed')}：${error instanceof Error ? error.message : ''}`)
    } finally {
      setLongBusy(false)
    }
  }, [longStore, showToast, t])

  const handleCopyLong = useCallback(async () => {
    if (longStore.photos.length === 0) return
    setCopying(true)
    try {
      const parts = await exportLongImage(longStore.scene, {
        ...longStore.exportState,
        format: 'png',
        slice: false,
      })
      if (parts[0]) {
        await copyBlobToClipboard(parts[0].blob)
        showToast(t('copiedImage'))
      }
    } catch (error) {
      showToast(`${t('copyFailed')}：${error instanceof Error ? error.message : ''}`)
    } finally {
      setCopying(false)
    }
  }, [longStore, showToast, t])

  const getLongHandoffFiles = useCallback(async () => {
    if (longStore.photos.length === 0) return []
    const parts = await exportLongImage(longStore.scene, {
      ...longStore.exportState,
      format: 'png',
      slice: false,
    })
    return parts.map(
      (part, idx) =>
        new File([part.blob], `ri1035-long-${part.width}x${part.height}${parts.length > 1 ? `-p${idx + 1}` : ''}.png`, {
          type: 'image/png',
        }),
    )
  }, [longStore])

  const handleReset = useCallback(() => {
    const hasContent =
      store.photos.length > 0 ||
      store.texts.length > 0 ||
      store.overlays.length > 0 ||
      longStore.photos.length > 0 ||
      longStore.texts.length > 0
    if (hasContent && !window.confirm(t('resetConfirm'))) return
    store.clearAll()
    longStore.clearAll()
    setLastResult(null)
    setLongResult(null)
    setSelectedTextId(null)
  }, [store, longStore, t])

  const tabs: { key: Tab; label: string; icon: typeof LayoutGrid }[] = [
    { key: 'layout', label: t('tabLayout'), icon: LayoutGrid },
    { key: 'style', label: t('tabStyle'), icon: SlidersHorizontal },
    { key: 'text', label: t('tabText'), icon: Type },
    { key: 'assets', label: t('tabAssets'), icon: Library },
  ]

  const handleAddAssetToCollage = useCallback(
    (file: File) => {
      void store.addFiles([file])
    },
    [store],
  )

  const handleAddAssetAsOverlay = useCallback(
    (file: File, thumb: string, width: number, height: number) => {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(url)
        const id = `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
        store.addOverlay({
          id,
          thumb,
          width,
          height,
          x: 0.5,
          y: 0.5,
          scale: 1,
          rotation: 0,
          opacity: 1,
          borderWidth: 0,
          borderColor: '#ffffff',
          borderPattern: 'solid',
          source: img,
          name: file.name,
        })
      }
      img.onerror = () => URL.revokeObjectURL(url)
      img.src = url
    },
    [store],
  )

  const exportSize = computeExportSize(store.scene, store.exportOptions)
  const longExportLayout = layoutLong(longStore.photos, longStore.style, longStore.exportState.width)
  const longMainAxis =
    longStore.style.direction === 'horizontal' ? longExportLayout.width : longExportLayout.height
  const longSliceCount =
    longStore.exportState.slice && longStore.photos.length > 0
      ? Math.max(1, Math.ceil(longMainAxis / Math.max(1, longStore.exportState.segment ?? LONG_SLICE_HEIGHT)))
      : 1

  return (
    <div className="ws-collage collage-scope">
      <div className="app">
        <div className="app-body">
          <aside className="sidebar">
            <div className="collage-sidebar-head">
              <span className="collage-sidebar-title">拼图工坊 · 1~16 图 / 长拼图</span>
              <div className="collage-head-actions">
                <button
                  type="button"
                  className="btn btn-ghost collage-head-icon-btn"
                  disabled={!activeCanUndo}
                  onClick={handleUndo}
                  title={t('undo')}
                  aria-label={t('undo')}
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost collage-head-icon-btn"
                  disabled={!activeCanRedo}
                  onClick={handleRedo}
                  title={t('redo')}
                  aria-label={t('redo')}
                >
                  <Redo2 size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                  onClick={handleReset}
                  title={t('newProject')}
                >
                  <RotateCcw size={13} />
                  {t('newProject')}
                </button>
              </div>
            </div>

            <nav className="sidebar-tabs">
              <button
                type="button"
                className={`sidebar-tab is-long${tab === 'long' ? ' is-active' : ''}`}
                onClick={() => setTab('long')}
                aria-selected={tab === 'long'}
              >
                <Rows3 size={14} />
                {t('tabLong')}
              </button>
              <div className="sidebar-group-divider" />
              {tabs.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`sidebar-tab${tab === item.key ? ' is-active' : ''}`}
                    onClick={() => setTab(item.key)}
                    aria-selected={tab === item.key}
                  >
                    <Icon size={14} />
                    {item.label}
                  </button>
                )
              })}
            </nav>

            <div className="sidebar-body">
              {tab === 'long' && (
                <LongCollagePanel
                  store={longStore}
                  assetStore={assetStore}
                  subTab={longSubTab}
                  onSubTabChange={setLongSubTab}
                  selectedTextId={selectedTextId}
                  onSelectText={setSelectedTextId}
                  lastResult={longResult}
                />
              )}
              {tab === 'layout' && <LayoutPanel store={store} />}
              {tab === 'style' && (
                <>
                  <StylePanel store={store} />
                  <div className="divider" />
                  <div className="section-title">{t('tabExport')}</div>
                  <ExportPanel store={store} lastResult={lastResult} />
                </>
              )}
              {tab === 'text' && (
                <>
                  <TextPanel
                    store={store}
                    selectedTextId={selectedTextId}
                    onSelectText={setSelectedTextId}
                  />
                  <div className="divider" />
                  <div className="section-title">{t('tabWatermark')}</div>
                  <WatermarkPanel store={store} />
                </>
              )}
              {tab === 'assets' && (
                <AssetPanel
                  assetStore={assetStore}
                  onAddFileToCollage={handleAddAssetToCollage}
                  onAddAsOverlay={handleAddAssetAsOverlay}
                />
              )}
            </div>

            {tab !== 'long' ? (
              <div className="collage-sidebar-footer">
                <div className="collage-export-meta">
                  <span className="collage-export-dim">
                    {exportSize.width} × {exportSize.height} px
                  </span>
                  <div className="collage-format-pills" role="group" aria-label={t('exportFormat')}>
                    {(['png', 'jpeg', 'webp'] as ExportFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`collage-fmt-pill${store.exportOptions.format === fmt ? ' is-active' : ''}`}
                        onClick={() => store.setExportOptions({ format: fmt })}
                      >
                        {FORMAT_LABEL[fmt]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="collage-footer-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    style={{ flex: 1 }}
                    disabled={busy || store.filledCount === 0}
                    onClick={() => void handleExport()}
                  >
                    {busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                    {busy
                      ? t('downloading')
                      : store.filledCount === 0
                        ? '请先添加图片'
                        : `导出拼图 (${store.filledCount}/${store.slots.length})`}
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon collage-copy-btn"
                    disabled={copying || busy || store.filledCount === 0}
                    onClick={() => void handleCopyGrid()}
                    title={t('copyImage')}
                    aria-label={t('copyImage')}
                  >
                    {copying ? <Loader2 size={14} className="spin" /> : <Copy size={14} />}
                  </button>
                  {store.filledCount > 0 && (
                    <HandoffMenu
                      kind="raster"
                      exclude="collage"
                      sourceLabel="拼图工坊"
                      buttonLabel="发送"
                      size="sm"
                      placement="up"
                      getFiles={getGridHandoffFiles}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="collage-sidebar-footer">
                <div className="collage-export-meta">
                  <span className="collage-export-dim">
                    {longStore.photos.length > 0
                      ? `${longExportLayout.width} × ${longExportLayout.height} px${longSliceCount > 1 ? ` · ${longSliceCount} 段` : ''}`
                      : '长拼图待添加图片'}
                  </span>
                  <div className="collage-format-pills" role="group" aria-label={t('exportFormat')}>
                    {(['png', 'jpeg', 'webp'] as ExportFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`collage-fmt-pill${longStore.exportState.format === fmt ? ' is-active' : ''}`}
                        onClick={() => longStore.setExportState({ format: fmt })}
                      >
                        {FORMAT_LABEL[fmt]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="collage-footer-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    style={{ flex: 1 }}
                    disabled={longBusy || longStore.photos.length === 0}
                    onClick={() => void handleLongExport()}
                  >
                    {longBusy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                    {longBusy
                      ? t('downloading')
                      : longStore.photos.length === 0
                        ? '请先上传图片'
                        : longSliceCount > 1 && longStore.exportState.zipSlices
                          ? `打包 ZIP (${longSliceCount} 段)`
                          : `导出长图 (${longStore.photos.length} 张)`}
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon collage-copy-btn"
                    disabled={copying || longBusy || longStore.photos.length === 0}
                    onClick={() => void handleCopyLong()}
                    title={t('copyImage')}
                    aria-label={t('copyImage')}
                  >
                    {copying ? <Loader2 size={14} className="spin" /> : <Copy size={14} />}
                  </button>
                  {longStore.photos.length > 0 && (
                    <HandoffMenu
                      kind="raster"
                      exclude="collage"
                      sourceLabel="长拼图"
                      buttonLabel="发送"
                      size="sm"
                      placement="up"
                      getFiles={getLongHandoffFiles}
                    />
                  )}
                </div>
              </div>
            )}
          </aside>

          <main className="stage">
            {tab === 'long' ? (
              <LongStage
                store={longStore}
                selectedTextId={selectedTextId}
                onSelectText={setSelectedTextId}
                onEditText={(id) => {
                  setSelectedTextId(id)
                  setLongSubTab('text')
                }}
              />
            ) : (
              <>
                <CollageStage
                  store={store}
                  onPickFiles={openPicker}
                  onFilesDropped={handleDropped}
                  selectedTextId={selectedTextId}
                  onSelectText={setSelectedTextId}
                  onEditText={(id) => {
                    setSelectedTextId(id)
                    setTab('text')
                  }}
                />
                <PhotoTray
                  store={store}
                  onPickFiles={() => openPicker()}
                  onFilesDropped={handleDropped}
                />
              </>
            )}
          </main>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_ATTR}
          multiple
          hidden
          onChange={handleInputChange}
        />

        {globalDragging && (
          <div className="collage-drop-overlay" onClick={dismissDrop} aria-hidden="true">
            <div className="collage-drop-card">
              <UploadCloud size={32} />
              <strong>{tab === 'long' ? '松手即可添加到长拼图' : '松手即可导入到拼图画布'}</strong>
              <span>支持多选批量导入 · 本地浏览器合成不上传</span>
            </div>
          </div>
        )}

        {visibleToast && <div className="toast">{visibleToast}</div>}
      </div>
    </div>
  )
}

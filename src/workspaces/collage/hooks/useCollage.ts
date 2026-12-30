import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AssetOverlay,
  CanvasStyle,
  CellBorder,
  CellSizeScale,
  ExportOptions,
  GridLayout,
  OriginalGridConfig,
  PhotoItem,
  PhotoTransform,
  TextItem,
  WatermarkConfig,
} from '../../../engines/collage/types'
import { getLayoutsForCount, MAX_COUNT, MIN_COUNT } from '../../../engines/collage/lib/layouts'
import { applyTrackScale, fitOriginalGrid, parseRatio, solveOriginalGrid } from '../../../engines/collage/lib/geometry'
import { BASE_WIDTH, DEFAULT_TRANSFORM, effectiveStyle, type CollageScene } from '../../../engines/collage/lib/render'
import { DEFAULT_WATERMARK } from '../../../engines/collage/lib/watermark'
import { loadImageFiles } from '../../../engines/collage/lib/image'

/**
 * 编辑器状态管理（支持 30 步轻量撤销/重做、空画布批量导入自动适配张数、卸载自动释放 ObjectURL）
 */

export const DEFAULT_STYLE: CanvasStyle = {
  ratio: 'auto',
  customWidth: 1600,
  customHeight: 900,
  margin: 0,
  gap: 12,
  radius: 0,
  background: '#ffffff',
  bgType: 'solid',
  bgGradient: 'sky-sakura',
  bgBlurAmount: 28,
  cardShadow: 0,
  transparent: false,
  seamless: false,
}

export const DEFAULT_EXPORT: ExportOptions = {
  format: 'png',
  quality: 0.92,
  width: 2048,
}

/** 文字图层的默认参数 */
export const DEFAULT_TEXT = {
  fontFamily: 'sans-serif',
  fontSize: 48,
  color: '#111827',
  lineHeight: 1.25,
  letterSpacing: 0,
  align: 'center' as const,
  underline: false,
  strokeColor: '#111827',
  strokeWidth: 0,
  shadowColor: '#000000',
  shadowBlur: 0,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  opacity: 1,
  bgColor: '',
  bgPadding: 14,
  bgRadius: 14,
}

const SETTINGS_KEY = 'merge-image:settings'
const MAX_HISTORY = 30
const MERGE_WINDOW_MS = 450

/** 原图比例拼图默认配置（关闭；2 行 × 2 列，启用时会按图片数自动补足容量） */
export const DEFAULT_ORIG_GRID: OriginalGridConfig = { enabled: false, rows: 2, cols: 2 }

interface PersistedSettings {
  style: CanvasStyle
  exportOptions: ExportOptions
  origGrid: OriginalGridConfig
}

interface CollageSnapshot {
  count: number
  layoutIndex: number
  origGrid: OriginalGridConfig
  photos: PhotoItem[]
  transforms: Record<string, PhotoTransform>
  texts: TextItem[]
  cellBorders: Record<string, CellBorder>
  cellSizes: Record<string, CellSizeScale>
  cellTrack: Record<string, CellSizeScale>
  overlays: AssetOverlay[]
  style: CanvasStyle
}

function loadSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { style: DEFAULT_STYLE, exportOptions: DEFAULT_EXPORT, origGrid: DEFAULT_ORIG_GRID }
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>
    return {
      style: { ...DEFAULT_STYLE, ...(parsed.style ?? {}) },
      exportOptions: { ...DEFAULT_EXPORT, ...(parsed.exportOptions ?? {}) },
      origGrid: { ...DEFAULT_ORIG_GRID, ...(parsed.origGrid ?? {}) },
    }
  } catch {
    return { style: DEFAULT_STYLE, exportOptions: DEFAULT_EXPORT, origGrid: DEFAULT_ORIG_GRID }
  }
}

export function useCollage() {
  const [persisted] = useState(loadSettings)

  const [count, setCountRaw] = useState(2)
  const [layoutIndex, setLayoutIndexRaw] = useState(0)
  const [origGrid, setOrigGridRaw] = useState<OriginalGridConfig>(() => persisted.origGrid)
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [transforms, setTransforms] = useState<Record<string, PhotoTransform>>({})
  const [texts, setTexts] = useState<TextItem[]>([])
  const [cellBorders, setCellBorders] = useState<Record<string, CellBorder>>({})
  const [cellSizes, setCellSizes] = useState<Record<string, CellSizeScale>>({})
  const [cellTrack, setCellTrack] = useState<Record<string, CellSizeScale>>({})
  const [overlays, setOverlays] = useState<AssetOverlay[]>([])
  const [watermark, setWatermarkRaw] = useState<WatermarkConfig>(DEFAULT_WATERMARK)
  const [watermarkImage, setWatermarkImage] = useState<HTMLImageElement | null>(null)
  const [style, setStyleRaw] = useState<CanvasStyle>(() => persisted.style)
  const [exportOptions, setExportOptionsRaw] = useState<ExportOptions>(() => persisted.exportOptions)
  const [notice, setNotice] = useState<string | null>(null)

  // —— 撤销 / 重做栈与 ObjectURL 生命周期托管 ——
  const ownedUrlsRef = useRef<Set<string>>(new Set())
  const historyPastRef = useRef<CollageSnapshot[]>([])
  const historyFutureRef = useRef<CollageSnapshot[]>([])
  const lastMergeRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 })
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false })
  const syncHistoryFlags = useCallback(() => {
    setHistoryFlags({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    })
  }, [])

  const stateRef = useRef<CollageSnapshot>({
    count,
    layoutIndex,
    origGrid,
    photos,
    transforms,
    texts,
    cellBorders,
    cellSizes,
    cellTrack,
    overlays,
    style,
  })
  useEffect(() => {
    stateRef.current = {
      count,
      layoutIndex,
      origGrid,
      photos,
      transforms,
      texts,
      cellBorders,
      cellSizes,
      cellTrack,
      overlays,
      style,
    }
  })

  // 组件卸载时统一释放所有 ObjectURL，避免内存泄漏
  useEffect(() => {
    const urls = ownedUrlsRef.current
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u))
      urls.clear()
    }
  }, [])

  const pushHistory = useCallback((mergeKey?: string) => {
    const now = Date.now()
    if (
      mergeKey &&
      lastMergeRef.current.key === mergeKey &&
      now - lastMergeRef.current.ts < MERGE_WINDOW_MS &&
      historyPastRef.current.length > 0
    ) {
      lastMergeRef.current.ts = now
      return
    }
    lastMergeRef.current = { key: mergeKey ?? '', ts: now }
    const snap = stateRef.current
    historyPastRef.current = [...historyPastRef.current.slice(-(MAX_HISTORY - 1)), snap]
    historyFutureRef.current = []
    syncHistoryFlags()
  }, [syncHistoryFlags])

  const applySnapshot = useCallback((snap: CollageSnapshot) => {
    setCountRaw(snap.count)
    setLayoutIndexRaw(snap.layoutIndex)
    setOrigGridRaw(snap.origGrid)
    setPhotos(snap.photos)
    setTransforms(snap.transforms)
    setTexts(snap.texts)
    setCellBorders(snap.cellBorders)
    setCellSizes(snap.cellSizes)
    setCellTrack(snap.cellTrack)
    setOverlays(snap.overlays)
    setStyleRaw(snap.style)
  }, [])

  const undo = useCallback(() => {
    const past = historyPastRef.current
    if (past.length === 0) return false
    const previous = past[past.length - 1]
    historyPastRef.current = past.slice(0, -1)
    historyFutureRef.current = [stateRef.current, ...historyFutureRef.current.slice(0, MAX_HISTORY - 1)]
    lastMergeRef.current = { key: '', ts: 0 }
    applySnapshot(previous)
    syncHistoryFlags()
    return true
  }, [applySnapshot, syncHistoryFlags])

  const redo = useCallback(() => {
    const future = historyFutureRef.current
    if (future.length === 0) return false
    const next = future[0]
    historyFutureRef.current = future.slice(1)
    historyPastRef.current = [...historyPastRef.current.slice(-(MAX_HISTORY - 1)), stateRef.current]
    lastMergeRef.current = { key: '', ts: 0 }
    applySnapshot(next)
    syncHistoryFlags()
    return true
  }, [applySnapshot, syncHistoryFlags])

  const { canUndo, canRedo } = historyFlags

  const layouts = useMemo(() => getLayoutsForCount(count), [count])
  const layout: GridLayout = layouts[Math.min(layoutIndex, layouts.length - 1)] ?? layouts[0]

  // —— 设置持久化 ——
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ style, exportOptions, origGrid }))
    } catch {
      /* 隐私模式下 localStorage 可能不可写，忽略即可 */
    }
  }, [style, exportOptions, origGrid])

  const setCount = useCallback(
    (next: number) => {
      const clamped = Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.round(next)))
      if (clamped === stateRef.current.count) return
      pushHistory()
      setCellTrack({})
      setCountRaw(clamped)
      setLayoutIndexRaw((i) => (i < getLayoutsForCount(clamped).length ? i : 0))
    },
    [pushHistory],
  )

  const setLayoutIndex = useCallback(
    (index: number) => {
      const next = Math.max(0, index)
      if (next === stateRef.current.layoutIndex) return
      pushHistory()
      setCellTrack({})
      setLayoutIndexRaw(next)
    },
    [pushHistory],
  )

  const setOrigGrid = useCallback(
    (patch: Partial<OriginalGridConfig>) => {
      pushHistory()
      if (patch.enabled !== undefined) setCellTrack({})
      setOrigGridRaw((prev) => {
        const photoCount = stateRef.current.photos.length
        const clamp = (v: number) => Math.min(16, Math.max(1, Math.round(v) || 1))
        const next = { ...prev, ...patch }
        next.rows = clamp(next.rows)
        next.cols = clamp(next.cols)
        if (patch.enabled && patch.rows == null && patch.cols == null) {
          next.cols = clamp(Math.ceil(Math.sqrt(Math.max(1, photoCount))))
          next.rows = clamp(Math.ceil(Math.max(1, photoCount) / next.cols))
          return next
        }
        if (patch.rows != null && photoCount > 0) next.cols = clamp(Math.ceil(photoCount / next.rows))
        if (patch.cols != null && photoCount > 0) next.rows = clamp(Math.ceil(photoCount / next.cols))
        return next
      })
    },
    [pushHistory],
  )

  // 原图比例拼图启用时，导入图片数变化后派生自动补足容量
  const effectiveOrigGrid = useMemo<OriginalGridConfig>(() => {
    if (!origGrid.enabled || origGrid.rows * origGrid.cols >= photos.length) return origGrid
    let rows = Math.min(16, Math.max(1, Math.ceil(photos.length / Math.max(1, origGrid.cols))))
    let cols = origGrid.cols
    if (rows * cols < photos.length) cols = Math.min(16, Math.max(1, Math.ceil(photos.length / Math.max(1, rows))))
    if (rows * cols < photos.length) rows = Math.min(16, Math.max(1, Math.ceil(photos.length / Math.max(1, cols))))
    return { ...origGrid, rows, cols }
  }, [origGrid, photos.length])

  const setStyle = useCallback(
    (patch: Partial<CanvasStyle>) => {
      pushHistory('style')
      setStyleRaw((prev) => ({ ...prev, ...patch }))
    },
    [pushHistory],
  )

  const setExportOptions = useCallback((patch: Partial<ExportOptions>) => {
    setExportOptionsRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const setWatermark = useCallback((patch: Partial<WatermarkConfig>) => {
    setWatermarkRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  /** 追加图片；空画布一次导入 1~16 张时自动适配格子数 */
  const addFiles = useCallback(
    async (files: File[] | FileList) => {
      const { photos: loaded, errors } = await loadImageFiles(files)
      if (loaded.length > 0) {
        loaded.forEach((p) => {
          if (p.url) ownedUrlsRef.current.add(p.url)
        })
        const wasEmpty = stateRef.current.photos.length === 0
        const currentOrig = stateRef.current.origGrid.enabled
        pushHistory()
        setPhotos((prev) => [...prev, ...loaded])
        if (wasEmpty && !currentOrig) {
          const autoCount = Math.min(MAX_COUNT, Math.max(MIN_COUNT, loaded.length))
          if (autoCount !== stateRef.current.count) {
            setCellTrack({})
            setCountRaw(autoCount)
            setLayoutIndexRaw(0)
            setNotice(`已导入 ${loaded.length} 张图，自动切换为 ${autoCount} 图布局`)
          }
        }
      }
      if (errors.length > 0) setNotice(errors[0])
      return loaded.length
    },
    [pushHistory],
  )

  const removePhoto = useCallback(
    (id: string) => {
      pushHistory()
      setPhotos((prev) => prev.filter((p) => p.id !== id))
      setTransforms((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
    },
    [pushHistory],
  )

  /** 替换指定位置的图片 */
  const replacePhotoAt = useCallback(
    async (index: number, file: File) => {
      const { photos: loaded, errors } = await loadImageFiles([file])
      if (loaded.length === 0) {
        if (errors.length > 0) setNotice(errors[0])
        return
      }
      loaded.forEach((p) => {
        if (p.url) ownedUrlsRef.current.add(p.url)
      })
      pushHistory()
      setPhotos((prev) => {
        if (index < 0 || index > prev.length) return prev
        const next = prev.slice()
        next[index] = loaded[0]
        return next
      })
    },
    [pushHistory],
  )

  /** 交换两个格子里的图片 */
  const swapSlots = useCallback(
    (a: number, b: number) => {
      if (a === b || a < 0 || b < 0 || a >= stateRef.current.photos.length || b >= stateRef.current.photos.length) return
      pushHistory()
      setPhotos((prev) => {
        if (a === b || a < 0 || b < 0 || a >= prev.length || b >= prev.length) return prev
        const next = prev.slice()
        const tmp = next[a]
        next[a] = next[b]
        next[b] = tmp
        return next
      })
    },
    [pushHistory],
  )

  /** 拖拽排序：将 fromIndex 插入到 toIndex */
  const reorderPhotos = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= stateRef.current.photos.length ||
        toIndex >= stateRef.current.photos.length
      ) {
        return
      }
      pushHistory()
      setPhotos((prev) => {
        const next = prev.slice()
        const [moved] = next.splice(fromIndex, 1)
        next.splice(toIndex, 0, moved)
        return next
      })
    },
    [pushHistory],
  )

  const updateTransform = useCallback(
    (id: string, patch: Partial<PhotoTransform>) => {
      pushHistory(`transform:${id}`)
      setTransforms((prev) => ({
        ...prev,
        [id]: { ...(prev[id] ?? DEFAULT_TRANSFORM), ...patch },
      }))
    },
    [pushHistory],
  )

  const resetTransform = useCallback(
    (id: string) => {
      pushHistory()
      setTransforms((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
    },
    [pushHistory],
  )

  const clearAll = useCallback(() => {
    ownedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
    ownedUrlsRef.current.clear()
    historyPastRef.current = []
    historyFutureRef.current = []
    lastMergeRef.current = { key: '', ts: 0 }
    syncHistoryFlags()
    setPhotos([])
    setTransforms({})
    setTexts([])
    setCellBorders({})
    setCellSizes({})
    setCellTrack({})
    setOverlays([])
    setWatermarkRaw(DEFAULT_WATERMARK)
    setWatermarkImage(null)
  }, [syncHistoryFlags])

  // —— 文字图层 ——
  const textSeedRef = useRef(0)
  const addText = useCallback(
    (partial?: Partial<TextItem>): TextItem => {
      pushHistory()
      textSeedRef.current += 1
      const id = `t${Date.now().toString(36)}${textSeedRef.current.toString(36)}`
      const item: TextItem = {
        id,
        content: partial?.content ?? '',
        fontFamily: partial?.fontFamily ?? DEFAULT_TEXT.fontFamily,
        fontSize: partial?.fontSize ?? DEFAULT_TEXT.fontSize,
        color: partial?.color ?? DEFAULT_TEXT.color,
        bold: partial?.bold ?? false,
        italic: partial?.italic ?? false,
        rotation: partial?.rotation ?? 0,
        lineHeight: partial?.lineHeight ?? DEFAULT_TEXT.lineHeight,
        letterSpacing: partial?.letterSpacing ?? DEFAULT_TEXT.letterSpacing,
        align: partial?.align ?? DEFAULT_TEXT.align,
        underline: partial?.underline ?? DEFAULT_TEXT.underline,
        strokeColor: partial?.strokeColor ?? DEFAULT_TEXT.strokeColor,
        strokeWidth: partial?.strokeWidth ?? DEFAULT_TEXT.strokeWidth,
        shadowColor: partial?.shadowColor ?? DEFAULT_TEXT.shadowColor,
        shadowBlur: partial?.shadowBlur ?? DEFAULT_TEXT.shadowBlur,
        shadowOffsetX: partial?.shadowOffsetX ?? DEFAULT_TEXT.shadowOffsetX,
        shadowOffsetY: partial?.shadowOffsetY ?? DEFAULT_TEXT.shadowOffsetY,
        opacity: partial?.opacity ?? DEFAULT_TEXT.opacity,
        bgColor: partial?.bgColor ?? DEFAULT_TEXT.bgColor,
        bgPadding: partial?.bgPadding ?? DEFAULT_TEXT.bgPadding,
        bgRadius: partial?.bgRadius ?? DEFAULT_TEXT.bgRadius,
        scaleX: partial?.scaleX,
        scaleY: partial?.scaleY,
        skewX: partial?.skewX,
        x: partial?.x ?? 0.5,
        y: partial?.y ?? 0.5,
      }
      setTexts((prev) => [...prev, item])
      return item
    },
    [pushHistory],
  )

  const duplicateText = useCallback(
    (id: string): TextItem | null => {
      const origin = stateRef.current.texts.find((item) => item.id === id)
      if (!origin) return null
      return addText({
        ...origin,
        x: Math.min(0.92, origin.x + 0.04),
        y: Math.min(0.92, origin.y + 0.04),
      })
    },
    [addText],
  )

  const updateText = useCallback(
    (id: string, patch: Partial<TextItem>) => {
      pushHistory(`text:${id}`)
      setTexts((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
    },
    [pushHistory],
  )

  const removeText = useCallback(
    (id: string) => {
      pushHistory()
      setTexts((prev) => prev.filter((item) => item.id !== id))
    },
    [pushHistory],
  )

  // —— 单格边框 ——
  const updateCellBorder = useCallback(
    (cellName: string, patch: Partial<CellBorder>) => {
      pushHistory(`border:${cellName}`)
      setCellBorders((prev) => ({
        ...prev,
        [cellName]: { ...(prev[cellName] ?? { width: 0, color: '#000000', direction: 'center', pattern: 'solid' }), ...patch },
      }))
    },
    [pushHistory],
  )

  // —— 单格大小 ——
  const updateCellSize = useCallback(
    (cellName: string, patch: Partial<CellSizeScale>) => {
      pushHistory(`cellSize:${cellName}`)
      setCellSizes((prev) => ({
        ...prev,
        [cellName]: { ...(prev[cellName] ?? { w: 1, h: 1 }), ...patch },
      }))
    },
    [pushHistory],
  )

  // —— 自适应框体调整 ——
  const resizeCell = useCallback(
    (cellName: string, factor: number) => {
      pushHistory()
      setCellTrack((prev) => {
        const cur = prev[cellName] ?? { w: 1, h: 1 }
        const clamp = (v: number) => Math.min(3, Math.max(1 / 3, v))
        const nw = clamp(cur.w * factor)
        const nh = clamp(cur.h * factor)
        const next = { ...prev }
        if (Math.abs(nw - 1) <= 1e-6 && Math.abs(nh - 1) <= 1e-6) delete next[cellName]
        else next[cellName] = { w: nw, h: nh }
        return next
      })
    },
    [pushHistory],
  )

  const resetCellTrack = useCallback(
    (cellName: string) => {
      pushHistory()
      setCellTrack((prev) => {
        const next = { ...prev }
        delete next[cellName]
        return next
      })
    },
    [pushHistory],
  )

  const setCellTrackScale = useCallback(
    (cellName: string, scale: CellSizeScale) => {
      pushHistory(`track:${cellName}`)
      setCellTrack((prev) => {
        const clampTrack = (v: number) => Math.min(3, Math.max(1 / 3, v))
        const w = clampTrack(scale.w)
        const h = clampTrack(scale.h)
        const next = { ...prev }
        if (Math.abs(w - 1) <= 1e-6 && Math.abs(h - 1) <= 1e-6) delete next[cellName]
        else next[cellName] = { w, h }
        return next
      })
    },
    [pushHistory],
  )

  // —— 浮层素材 ——
  const addOverlay = useCallback(
    (overlay: AssetOverlay) => {
      pushHistory()
      setOverlays((prev) => [...prev, overlay])
    },
    [pushHistory],
  )

  const updateOverlay = useCallback(
    (id: string, patch: Partial<AssetOverlay>) => {
      pushHistory(`overlay:${id}`)
      setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
    },
    [pushHistory],
  )

  const removeOverlay = useCallback(
    (id: string) => {
      pushHistory()
      setOverlays((prev) => prev.filter((o) => o.id !== id))
    },
    [pushHistory],
  )

  const origSolution = useMemo(() => {
    if (!effectiveOrigGrid.enabled || photos.length === 0) return null
    const eff = effectiveStyle(style)
    const contentWidth = BASE_WIDTH - eff.margin * 2
    const sol = solveOriginalGrid(
      photos.map((p) => (p.width > 0 && p.height > 0 ? p.width / p.height : 1)),
      effectiveOrigGrid.rows,
      effectiveOrigGrid.cols,
      contentWidth,
      eff.gap,
    )
    let targetContentH: number | null = null
    if (style.ratio === 'custom') {
      const w = Math.max(1, style.customWidth || 1600)
      const h = Math.max(1, style.customHeight || 900)
      targetContentH = (BASE_WIDTH * h) / w - eff.margin * 2
    } else if (style.ratio !== 'auto') {
      targetContentH = BASE_WIDTH / parseRatio(style.ratio, 1) - eff.margin * 2
    }
    return fitOriginalGrid(sol, targetContentH)
  }, [effectiveOrigGrid.enabled, effectiveOrigGrid.rows, effectiveOrigGrid.cols, photos, style])

  const slots = useMemo<(PhotoItem | null)[]>(() => {
    if (origSolution) return origSolution.names.map((_, index) => photos[index] ?? null)
    const names: string[] = []
    for (const row of layout.areas) {
      for (const token of row.trim().split(/\s+/)) {
        if (token && !names.includes(token)) names.push(token)
      }
    }
    return names.map((_, index) => photos[index] ?? null)
  }, [origSolution, layout, photos])

  const effectiveLayout: GridLayout = useMemo(
    () => applyTrackScale(layout, cellTrack),
    [layout, cellTrack],
  )

  const scene: CollageScene = useMemo(
    () => ({
      layout: effectiveLayout,
      slots,
      transforms,
      style,
      originalGrid: origSolution,
      texts,
      cellBorders,
      cellSizes,
      overlays,
      watermark,
      watermarkImage,
    }),
    [effectiveLayout, slots, transforms, style, origSolution, texts, cellBorders, cellSizes, overlays, watermark, watermarkImage],
  )

  const filledCount = slots.filter(Boolean).length
  const emptyCount = slots.length - filledCount
  const unusedCount = Math.max(0, photos.length - slots.length)

  return {
    // 布局
    count,
    layouts,
    layout,
    layoutIndex: layouts.indexOf(layout),
    setCount,
    setLayoutIndex,
    // 原图比例拼图
    origGrid: effectiveOrigGrid,
    setOrigGrid,
    origSolution,
    // 图片
    photos,
    slots,
    filledCount,
    emptyCount,
    unusedCount,
    addFiles,
    removePhoto,
    replacePhotoAt,
    swapSlots,
    reorderPhotos,
    // 变换
    transforms,
    updateTransform,
    resetTransform,
    // 文字图层
    texts,
    addText,
    duplicateText,
    updateText,
    removeText,
    // 单格边框
    cellBorders,
    updateCellBorder,
    // 单格大小
    cellSizes,
    updateCellSize,
    // 自适应框体调整
    cellTrack,
    resizeCell,
    resetCellTrack,
    setCellTrackScale,
    // 浮层素材
    overlays,
    addOverlay,
    updateOverlay,
    removeOverlay,
    // 水印
    watermark,
    setWatermark,
    watermarkImage,
    setWatermarkImage,
    // 样式与导出
    style,
    setStyle,
    exportOptions,
    setExportOptions,
    scene,
    // 撤销 / 重做
    canUndo,
    canRedo,
    undo,
    redo,
    // 其它
    clearAll,
    notice,
    setNotice,
  }
}

export type CollageStore = ReturnType<typeof useCollage>

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExportFormat, PhotoItem, TextItem, WatermarkConfig } from '../../../engines/collage/types'
import { DEFAULT_WATERMARK } from '../../../engines/collage/lib/watermark'
import { loadImageFiles } from '../../../engines/collage/lib/image'
import { defaultLongStyle, layoutLong, type LongScene, type LongStyle } from '../../../engines/collage/lib/longCollage'

/**
 * 长拼图状态管理（支持纵向/横向拼接、拖拽排序、撤销/重做、卸载释放 ObjectURL 与 ZIP 打包）
 */

const DEFAULT_LONG_TEXT = {
  fontFamily: 'sans-serif',
  fontSize: 42,
  color: '#111827',
  lineHeight: 1.25,
}

const MAX_HISTORY = 30
const MERGE_WINDOW_MS = 450

export interface LongExportState {
  format: ExportFormat
  quality: number
  width: number
  slice: boolean
  segment: number
  zipSlices: boolean
}

const DEFAULT_EXPORT: LongExportState = {
  format: 'png',
  quality: 0.92,
  width: 750,
  slice: true,
  segment: 5000,
  zipSlices: true,
}

interface LongSnapshot {
  photos: PhotoItem[]
  style: LongStyle
  texts: TextItem[]
}

export function useLongCollage() {
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [style, setStyleRaw] = useState<LongStyle>(defaultLongStyle)
  const [texts, setTexts] = useState<TextItem[]>([])
  const [watermark, setWatermarkRaw] = useState<WatermarkConfig>(DEFAULT_WATERMARK)
  const [watermarkImage, setWatermarkImage] = useState<HTMLImageElement | null>(null)
  const [exportState, setExportStateRaw] = useState<LongExportState>(DEFAULT_EXPORT)
  const [notice, setNotice] = useState<string | null>(null)

  const ownedUrlsRef = useRef<Set<string>>(new Set())
  const historyPastRef = useRef<LongSnapshot[]>([])
  const historyFutureRef = useRef<LongSnapshot[]>([])
  const lastMergeRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 })
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false })
  const syncHistoryFlags = useCallback(() => {
    setHistoryFlags({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    })
  }, [])

  const stateRef = useRef<LongSnapshot>({ photos, style, texts })
  useEffect(() => {
    stateRef.current = { photos, style, texts }
  })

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
    historyPastRef.current = [...historyPastRef.current.slice(-(MAX_HISTORY - 1)), stateRef.current]
    historyFutureRef.current = []
    syncHistoryFlags()
  }, [syncHistoryFlags])

  const undo = useCallback(() => {
    const past = historyPastRef.current
    if (past.length === 0) return false
    const previous = past[past.length - 1]
    historyPastRef.current = past.slice(0, -1)
    historyFutureRef.current = [stateRef.current, ...historyFutureRef.current.slice(0, MAX_HISTORY - 1)]
    lastMergeRef.current = { key: '', ts: 0 }
    setPhotos(previous.photos)
    setStyleRaw(previous.style)
    setTexts(previous.texts)
    syncHistoryFlags()
    return true
  }, [syncHistoryFlags])

  const redo = useCallback(() => {
    const future = historyFutureRef.current
    if (future.length === 0) return false
    const next = future[0]
    historyFutureRef.current = future.slice(1)
    historyPastRef.current = [...historyPastRef.current.slice(-(MAX_HISTORY - 1)), stateRef.current]
    lastMergeRef.current = { key: '', ts: 0 }
    setPhotos(next.photos)
    setStyleRaw(next.style)
    setTexts(next.texts)
    syncHistoryFlags()
    return true
  }, [syncHistoryFlags])

  const { canUndo, canRedo } = historyFlags

  const setStyle = useCallback(
    (patch: Partial<LongStyle>) => {
      pushHistory('long-style')
      setStyleRaw((prev) => ({ ...prev, ...patch }))
    },
    [pushHistory],
  )

  const setWatermark = useCallback((patch: Partial<WatermarkConfig>) => {
    setWatermarkRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const setExportState = useCallback((patch: Partial<LongExportState>) => {
    setExportStateRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const addFiles = useCallback(
    async (files: File[] | FileList, atIndex?: number) => {
      const { photos: loaded, errors } = await loadImageFiles(files)
      if (loaded.length > 0) {
        loaded.forEach((p) => {
          if (p.url) ownedUrlsRef.current.add(p.url)
        })
        pushHistory()
        setPhotos((prev) => {
          if (atIndex == null || atIndex < 0 || atIndex > prev.length) return [...prev, ...loaded]
          const next = prev.slice()
          next.splice(atIndex, 0, ...loaded)
          return next
        })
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
    },
    [pushHistory],
  )

  const movePhoto = useCallback(
    (from: number, direction: -1 | 1) => {
      const to = from + direction
      if (from < 0 || to < 0 || from >= stateRef.current.photos.length || to >= stateRef.current.photos.length) return
      pushHistory()
      setPhotos((prev) => {
        if (from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev
        const next = prev.slice()
        const tmp = next[from]
        next[from] = next[to]
        next[to] = tmp
        return next
      })
    },
    [pushHistory],
  )

  /** 拖拽排序：将 fromIndex 移动至 toIndex */
  const reorderPhoto = useCallback(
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

  // —— 附加文字 ——
  const viewYRef = useRef(0.5)
  const [viewY, setViewYState] = useState(0.5)
  const setViewY = useCallback((v: number) => {
    const next = Math.min(1, Math.max(0, v))
    viewYRef.current = next
    setViewYState(next)
  }, [])

  const textSeedRef = useRef(0)
  const addText = useCallback(
    (partial?: Partial<TextItem>): TextItem => {
      pushHistory()
      textSeedRef.current += 1
      const item: TextItem = {
        id: `lt${Date.now().toString(36)}${textSeedRef.current.toString(36)}`,
        content: '',
        fontFamily: DEFAULT_LONG_TEXT.fontFamily,
        fontSize: DEFAULT_LONG_TEXT.fontSize,
        color: DEFAULT_LONG_TEXT.color,
        bold: false,
        italic: false,
        rotation: 0,
        lineHeight: DEFAULT_LONG_TEXT.lineHeight,
        letterSpacing: 0,
        align: 'center',
        underline: false,
        strokeWidth: 0,
        strokeColor: '#111827',
        shadowBlur: 0,
        shadowColor: '#000000',
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        opacity: 1,
        bgColor: '',
        bgPadding: 14,
        bgRadius: 14,
        scaleX: 1,
        scaleY: 1,
        x: 0.5,
        y: viewYRef.current ?? 0.5,
        ...partial,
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
        y: Math.min(0.95, origin.y + 0.03),
      })
    },
    [addText],
  )

  const updateText = useCallback(
    (id: string, patch: Partial<TextItem>) => {
      pushHistory(`long-text:${id}`)
      setTexts((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
    },
    [pushHistory],
  )

  const removeText = useCallback(
    (id: string) => {
      pushHistory()
      setTexts((prev) => prev.filter((it) => it.id !== id))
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
    setTexts([])
    setWatermarkRaw(DEFAULT_WATERMARK)
    setWatermarkImage(null)
  }, [syncHistoryFlags])

  const layout = useMemo(() => layoutLong(photos, style, style.width), [photos, style])

  const scene: LongScene = useMemo(
    () => ({ photos, style, texts, watermark, watermarkImage }),
    [photos, style, texts, watermark, watermarkImage],
  )

  return {
    photos,
    style,
    setStyle,
    texts,
    addText,
    duplicateText,
    updateText,
    removeText,
    viewY,
    setViewY,
    watermark,
    setWatermark,
    watermarkImage,
    setWatermarkImage,
    exportState,
    setExportState,
    layout,
    scene,
    addFiles,
    removePhoto,
    movePhoto,
    reorderPhoto,
    canUndo,
    canRedo,
    undo,
    redo,
    clearAll,
    notice,
    setNotice,
  }
}

export type LongStore = ReturnType<typeof useLongCollage>

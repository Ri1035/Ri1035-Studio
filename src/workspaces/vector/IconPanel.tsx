import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, Package, Play, RefreshCw, Send, Shapes, Upload } from 'lucide-react'
import { isAiModelCached, removeBackgroundAi } from '../../engines/ai/ai-matte.js'
import { detectWebGpuSupport } from '../../engines/ai/ai-runtime.js'
import { isAiUpscaleCached, upscaleImageAi } from '../../engines/ai/ai-upscale.js'
import {
  ICNS_SIZES,
  ICO_SIZES,
  ZIP_PNG_SIZES,
  buildIcnsBlob,
  buildIcoBlob,
  buildIconManifestJson,
  buildSquareSvg,
  buildZipBlob,
  findSubjectBounds,
  prepareIconWorkImage,
  renderSquareIconFromPrepared,
  rgbArrToHex,
} from '../../engines/vector/core/icon-studio.js'
import { dropBackgroundLayer } from '../../engines/vector/core/svg-enhance.js'
import {
  buildWireframeSvg,
  canvasToBlob,
  downloadBlob,
  fmtBytes,
  hasDrawable,
  imageDataToCanvas,
  loadRasterFile,
  makeIconDemoCanvas,
  parseSvgMeta,
  rasterizeViaCanvas,
  readSvgFile,
  revokeUrl,
  stripExt,
  yieldFrame,
} from '../../engines/vector/svgUtils'
import type {
  IconBackdrop,
  IconOpts,
  IconViewMode,
  ProgressState,
  StatEntry,
} from '../../engines/vector/types'
import {
  loadVendorEngine,
  renderWithResvg,
  runPrecisionInWorker,
  svgoOptimize,
} from '../../engines/vector/vendorLoader'

interface Props {
  incomingFiles: File[] | null
  onConsumedIncoming: () => void
  r2vSvg: { svg: string; fileName: string } | null
  onSendToStudio: (dest: 'photo' | 'eraser' | 'collage', file: File) => void
  onNotice: (msg: string, kind?: 'err' | 'info') => void
}

const MINI_SIZES = [64, 48, 32, 16]

const DEFAULT_ICON_OPTS: IconOpts = {
  bgMode: 'remove',
  fitMode: 'crop',
  paddingPct: 8,
  size: 512,
  sizePreset: '512',
  customSize: 512,
  plateBgSel: 'transparent',
  plateColor: '#FFFFFF',
  colorMode: 'color',
  radiusPct: 0,
  cornerShape: 'round',
  cornerSmoothing: 0.6,
  tolerance: 28,
  softness: 16,
  erode: 1,
  feather: 0,
  despill: 70,
  despeckle: 12,
  keepInnerWhite: true,
  forceMatte: false,
  aiUpscale: false,
}

type PreparedIcon = ReturnType<typeof prepareIconWorkImage> & {
  usedAi?: boolean
  aiFromCache?: boolean
  usedAiUpscale?: boolean
  aiUpscaleBackend?: string
}

export function IconPanel({
  incomingFiles,
  onConsumedIncoming,
  r2vSvg,
  onSendToStudio,
  onNotice,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [batch, setBatch] = useState<File[]>([])
  const [batchIdx, setBatchIdx] = useState(0)
  const [isSvg, setIsSvg] = useState(false)
  const [svgText, setSvgText] = useState('')
  const [imageData, setImageData] = useState<ImageData | null>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })

  const [opts, setOpts] = useState<IconOpts>(DEFAULT_ICON_OPTS)
  const [inspectorTab, setInspectorTab] = useState<'basic' | 'matte'>('basic')
  const [viewMode, setViewMode] = useState<IconViewMode>('png')
  const [backdrop, setBackdrop] = useState<IconBackdrop>('checker')
  const [sendMenuOpen, setSendMenuOpen] = useState(false)

  const [outBlob, setOutBlob] = useState<Blob | null>(null)
  const [outUrl, setOutUrl] = useState('')
  const [svgPreviewUrl, setSvgPreviewUrl] = useState('')
  const [wirePreviewUrl, setWirePreviewUrl] = useState('')
  const [miniItems, setMiniItems] = useState<{ size: number; url: string }[]>([])
  const [hint, setHint] = useState('等待导入图片或 SVG')
  const [bgKeyHint, setBgKeyHint] = useState('自动检测底色')
  const [aiBadge, setAiBadge] = useState('2.3 MB · 按需')
  const [matteAiCached, setMatteAiCached] = useState(false)

  const [busy, setBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState('')
  const [prog, setProg] = useState<ProgressState>({ active: false, pct: 0, label: '', state: 'idle' })
  const [stats, setStats] = useState<StatEntry[]>([])

  const preparedRef = useRef<PreparedIcon | null>(null)
  const prepKeyRef = useRef('')
  const aiUpCacheRef = useRef<{ imageData: ImageData; backend: string; ms: number } | null>(null)
  const outSvgRef = useRef({ text: '', key: '' })
  const svgRenderWRef = useRef(0)

  useEffect(() => {
    loadVendorEngine('resvg').catch(() => {})
    void (async () => {
      try {
        const [upC, mC, gpu] = await Promise.all([
          isAiUpscaleCached(),
          isAiModelCached(),
          detectWebGpuSupport(),
        ])
        setMatteAiCached(mC)
        const ep = gpu ? 'WebGPU' : 'WASM'
        setAiBadge(upC ? `已缓存 · ${ep}` : `2.3 MB · ${ep}`)
      } catch {
        /* ignore */
      }
    })()
  }, [])

  const revokeAll = useCallback(() => {
    setOutUrl((u) => {
      revokeUrl(u)
      return ''
    })
    setSvgPreviewUrl((u) => {
      revokeUrl(u)
      return ''
    })
    setWirePreviewUrl((u) => {
      revokeUrl(u)
      return ''
    })
    setMiniItems((list) => {
      list.forEach((m) => revokeUrl(m.url))
      return []
    })
  }, [])

  useEffect(() => revokeAll, [revokeAll])

  const getRuntimeOpts = useCallback((o: IconOpts) => {
    const size =
      o.sizePreset === 'custom'
        ? Math.max(16, Math.min(2048, Number.isFinite(o.customSize) ? o.customSize : 512))
        : Number(o.sizePreset) || 512
    const plateBg = o.plateBgSel === 'custom' ? o.plateColor : o.plateBgSel
    return {
      bgMode: o.bgMode,
      fitMode: o.fitMode,
      paddingPct: o.paddingPct,
      size,
      plateBg,
      colorMode: o.colorMode,
      radiusPct: o.radiusPct,
      cornerShape: o.cornerShape,
      cornerSmoothing: o.cornerSmoothing,
      tolerance: o.tolerance,
      softness: o.softness,
      erode: o.erode,
      feather: o.feather,
      despill: o.despill / 100,
      despeckle: o.despeckle,
      keepInnerWhite: o.keepInnerWhite,
      forceMatte: o.forceMatte,
      aiUpscale: o.aiUpscale,
    }
  }, [])

  const rasterizeSvgForIcon = useCallback(async (srcSvg: string, workWidth: number) => {
    const w = Math.max(512, Math.min(2048, Math.round(workWidth)))
    try {
      const { png, width, height } = await renderWithResvg(srcSvg, w, 'transparent')
      const bmp = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }))
      try {
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(bmp, 0, 0, width, height)
        return { imageData: ctx.getImageData(0, 0, width, height), w: width, h: height }
      } finally {
        bmp.close?.()
      }
    } catch {
      const meta = parseSvgMeta(srcSvg)
      const scale = w / Math.max(1, meta.w)
      const rw = Math.max(1, Math.round(meta.w * scale))
      const rh = Math.max(1, Math.round(meta.h * scale))
      const u = URL.createObjectURL(new Blob([srcSvg], { type: 'image/svg+xml' }))
      try {
        const c = await rasterizeViaCanvas(u, rw, rh, 'transparent', 'image/png')
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        return { imageData: ctx.getImageData(0, 0, rw, rh), w: rw, h: rh }
      } finally {
        URL.revokeObjectURL(u)
      }
    }
  }, [])

  const prepareWorkWithAi = useCallback(
    async (
      srcData: ImageData,
      rtOpts: ReturnType<typeof getRuntimeOpts>,
      srcIsSvg: boolean,
      onProgress?: (pct: number, lbl: string) => void,
      useCache = true,
    ): Promise<PreparedIcon> => {
      let workSrc = srcData
      let aiUpMeta = useCache ? aiUpCacheRef.current : null
      if (rtOpts.aiUpscale && !srcIsSvg) {
        if (aiUpMeta?.imageData) {
          workSrc = aiUpMeta.imageData
        } else {
          const res = await upscaleImageAi(srcData, {
            onProgress: (p, lbl) => onProgress?.(rtOpts.bgMode === 'ai' ? Math.round(p * 0.45) : p, lbl),
          })
          if (useCache) aiUpCacheRef.current = res
          aiUpMeta = res
          workSrc = res.imageData
          setAiBadge(`已缓存 · ${res.backend === 'webgpu' ? 'WebGPU' : 'WASM'}`)
        }
      }

      if (rtOpts.bgMode !== 'ai') {
        const prep = prepareIconWorkImage(workSrc, rtOpts) as PreparedIcon
        prep.usedAiUpscale = Boolean(aiUpMeta)
        prep.aiUpscaleBackend = aiUpMeta?.backend || ''
        return prep
      }

      const ai = await removeBackgroundAi(workSrc, {
        onProgress: (p, lbl) => onProgress?.(aiUpMeta ? 45 + Math.round(p * 0.55) : p, lbl),
      })
      setMatteAiCached(true)
      const workData = ai.imageData
      const bounds = findSubjectBounds(workData.data, workData.width, workData.height, {
        mode: 'alpha',
        alphaThreshold: 16,
      })
      return {
        workCanvas: imageDataToCanvas(workData),
        workData,
        bounds,
        bgMode: 'remove',
        borderColor: [255, 255, 255],
        detectedKey: [255, 255, 255],
        hadSourceAlpha: true,
        usedAi: true,
        aiFromCache: ai.fromCache,
        usedAiUpscale: Boolean(aiUpMeta),
        aiUpscaleBackend: aiUpMeta?.backend || '',
      }
    },
    [],
  )

  const ensureIconSvg = useCallback(
    async (rtOpts: ReturnType<typeof getRuntimeOpts>) => {
      const prepared = preparedRef.current
      if (!prepared) throw new Error('尚未载入图标素材')
      const svgKey = JSON.stringify({
        prepKey: prepKeyRef.current,
        fitMode: rtOpts.fitMode,
        paddingPct: rtOpts.paddingPct,
        size: rtOpts.size,
        plateBg: rtOpts.plateBg,
        colorMode: rtOpts.colorMode,
        radiusPct: rtOpts.radiusPct,
        cornerShape: rtOpts.cornerShape,
        bgMode: rtOpts.bgMode,
      })
      if (outSvgRef.current.text && outSvgRef.current.key === svgKey) return outSvgRef.current.text

      const wd = prepared.workData
      let rawSvg = ''
      if (isSvg && svgText) {
        rawSvg = svgText
        if (rtOpts.bgMode === 'remove' || rtOpts.bgMode === 'ai') {
          try {
            const bg = dropBackgroundLayer(rawSvg, { minChannel: 244, minNodes: 4 })
            if (bg.dropped) rawSvg = bg.svg
          } catch {
            /* ignore */
          }
        }
      } else {
        const vec = await runPrecisionInWorker(wd.data, wd.width, wd.height, {
          kind: 'art_blended',
          quality: 'medium',
          layout: 'cutout',
          groupByColor: true,
          strokeComp: true,
          cleanLines: true,
          fitCircles: true,
          fitGradients: true,
          dropWhiteBg: false,
        })
        rawSvg = vec.svg
      }
      const framed = buildSquareSvg(rawSvg, wd.width, wd.height, prepared.bounds, {
        ...rtOpts,
        bgMode: rtOpts.bgMode === 'keep' ? 'keep' : 'remove',
        borderColor: prepared.borderColor,
      })
      let finalSvg = framed.svg
      try {
        finalSvg = await svgoOptimize(finalSvg, {
          multipass: true,
          floatPrecision: 2,
          plugins: [
            {
              name: 'preset-default',
              params: { overrides: { collapseGroups: false, mergePaths: false, cleanupIds: false } },
            },
          ],
        })
      } catch {
        /* ignore */
      }
      outSvgRef.current = { text: finalSvg, key: svgKey }
      setSvgPreviewUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(new Blob([finalSvg], { type: 'image/svg+xml' }))
      })
      setWirePreviewUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(new Blob([buildWireframeSvg(finalSvg, rtOpts.size, rtOpts.size)], { type: 'image/svg+xml' }))
      })
      return finalSvg
    },
    [isSvg, svgText],
  )

  const generateIcon = useCallback(
    async (
      curImg = imageData,
      curIsSvg = isSvg,
      curSvgText = svgText,
      curDims = dims,
      curOpts = opts,
    ) => {
      if (!curImg && !curSvgText) return
      setBusy(true)
      setProg({ active: true, pct: 12, label: '准备画布', state: 'running' })
      const t0 = performance.now()
      try {
        const rtOpts = getRuntimeOpts(curOpts)
        let workImg = curImg
        let w = curDims.w
        let h = curDims.h

        const wantSvgW = Math.max(1024, Math.min(2048, rtOpts.size * 2))
        if (curIsSvg && curSvgText && (!workImg || svgRenderWRef.current < wantSvgW)) {
          setProg({ active: true, pct: 25, label: '高精度渲染 SVG', state: 'running' })
          await yieldFrame()
          const rendered = await rasterizeSvgForIcon(curSvgText, wantSvgW)
          workImg = rendered.imageData
          w = rendered.w
          h = rendered.h
          setImageData(rendered.imageData)
          setDims({ w, h })
          svgRenderWRef.current = wantSvgW
          preparedRef.current = null
          prepKeyRef.current = ''
        }
        if (!workImg) return

        const nextPrepKey =
          rtOpts.bgMode === 'ai'
            ? JSON.stringify({ bgMode: 'ai', aiUpscale: rtOpts.aiUpscale && !curIsSvg, w, h })
            : JSON.stringify({
                bgMode: rtOpts.bgMode,
                aiUpscale: rtOpts.aiUpscale && !curIsSvg,
                tolerance: rtOpts.tolerance,
                softness: rtOpts.softness,
                erode: rtOpts.erode,
                feather: rtOpts.feather,
                despill: rtOpts.despill,
                despeckle: rtOpts.despeckle,
                keepInnerWhite: rtOpts.keepInnerWhite,
                forceMatte: rtOpts.forceMatte,
                w,
                h,
              })

        if (!preparedRef.current || prepKeyRef.current !== nextPrepKey) {
          setProg({
            active: true,
            pct: 32,
            label: rtOpts.bgMode === 'ai' ? 'AI 复杂抠图处理中' : '扫描主体与透明边缘',
            state: 'running',
          })
          await yieldFrame()
          preparedRef.current = await prepareWorkWithAi(
            workImg,
            rtOpts,
            curIsSvg,
            (pct, lbl) => setProg({ active: true, pct: Math.min(72, Math.max(12, pct)), label: lbl, state: 'running' }),
            true,
          )
          prepKeyRef.current = nextPrepKey
        }

        setProg({ active: true, pct: 78, label: `渲染 ${rtOpts.size}×${rtOpts.size} PNG`, state: 'running' })
        await yieldFrame()
        const main = renderSquareIconFromPrepared(preparedRef.current, rtOpts.size, rtOpts)
        const pngBlob = await canvasToBlob(main.canvas, 'image/png')
        if (!pngBlob) throw new Error('PNG 编码失败')

        const minis: { size: number; url: string }[] = []
        for (const sz of MINI_SIZES) {
          const m = renderSquareIconFromPrepared(preparedRef.current, sz, rtOpts)
          const b = await canvasToBlob(m.canvas, 'image/png')
          if (b) minis.push({ size: sz, url: URL.createObjectURL(b) })
        }

        revokeAll()
        setOutBlob(pngBlob)
        setOutUrl(URL.createObjectURL(pngBlob))
        setMiniItems(minis)
        outSvgRef.current = { text: '', key: '' }

        const ms = performance.now() - t0
        const keyHex = rgbArrToHex(preparedRef.current.detectedKey).toUpperCase()
        setBgKeyHint(
          rtOpts.bgMode === 'ai'
            ? `IS-Net 抠图完成（${preparedRef.current.aiFromCache ? '本地缓存' : 'R2'}）`
            : rtOpts.bgMode === 'remove'
              ? preparedRef.current.hadSourceAlpha && !rtOpts.forceMatte
                ? '保留原透明通道'
                : `已去底 ${keyHex}`
              : `保留原底 ${keyHex}`,
        )
        const upTag = preparedRef.current.usedAiUpscale
          ? `AI ×2（${preparedRef.current.aiUpscaleBackend === 'webgpu' ? 'WebGPU' : 'WASM'}） · `
          : ''
        setHint(`${upTag}${rtOpts.size} × ${rtOpts.size} · ${Math.round(ms)} ms`)
        setStats([
          { label: '输出尺寸', value: `${rtOpts.size} × ${rtOpts.size}` },
          { label: 'PNG 体积', value: fmtBytes(pngBlob.size) },
          {
            label: '背景模式',
            value: rtOpts.bgMode === 'ai' ? 'AI 复杂抠图' : rtOpts.bgMode === 'remove' ? '去白底' : '保留原底',
          },
          { label: '耗时', value: String(Math.round(ms)), unit: 'ms' },
        ])
        setProg({ active: false, pct: 100, label: `完成 · ${Math.round(ms)}ms`, state: 'done' })
      } catch (err) {
        setProg({ active: false, pct: 0, label: '生成失败', state: 'error' })
        onNotice(`图标生成失败：${err instanceof Error ? err.message : String(err)}`, 'err')
      } finally {
        setBusy(false)
      }
    },
    [dims, getRuntimeOpts, imageData, isSvg, onNotice, opts, prepareWorkWithAi, rasterizeSvgForIcon, revokeAll, svgText],
  )

  const loadSingleFile = useCallback(
    async (f: File) => {
      try {
        const svgFlag = f.type === 'image/svg+xml' || /\.svgz?$/i.test(f.name)
        preparedRef.current = null
        prepKeyRef.current = ''
        aiUpCacheRef.current = null
        svgRenderWRef.current = 0
        outSvgRef.current = { text: '', key: '' }
        setViewMode('png')
        setFile(f)

        if (svgFlag) {
          const text = await readSvgFile(f)
          if (!/<svg[\s>]/i.test(text)) throw new Error('这不是一个有效的 SVG 文件')
          if (!hasDrawable(text)) throw new Error('这个 SVG 里没有任何可绘制内容')
          setIsSvg(true)
          setSvgText(text)
          setImageData(null)
          await generateIcon(null, true, text, { w: 0, h: 0 }, opts)
        } else {
          const res = await loadRasterFile(f)
          setIsSvg(false)
          setSvgText('')
          setImageData(res.imageData)
          setDims({ w: res.w, h: res.h })
          await generateIcon(res.imageData, false, '', { w: res.w, h: res.h }, opts)
        }
      } catch (err) {
        onNotice(`无法读取图标源图：${err instanceof Error ? err.message : String(err)}`, 'err')
      }
    },
    [generateIcon, onNotice, opts],
  )

  const loadFiles = useCallback(
    async (list: File[]) => {
      const arr = list.filter(Boolean)
      if (!arr.length) return
      if (arr.length === 1) {
        setBatch([])
        setBatchIdx(0)
        await loadSingleFile(arr[0])
      } else {
        setBatch(arr)
        setBatchIdx(0)
        await loadSingleFile(arr[0])
      }
    },
    [loadSingleFile],
  )

  useEffect(() => {
    if (!incomingFiles?.length) return
    const list = incomingFiles
    const timer = setTimeout(() => {
      void loadFiles(list)
      onConsumedIncoming()
    }, 0)
    return () => clearTimeout(timer)
  }, [incomingFiles, loadFiles, onConsumedIncoming])

  useEffect(() => {
    if ((viewMode === 'svg' || viewMode === 'wire') && preparedRef.current && !svgPreviewUrl) {
      void ensureIconSvg(getRuntimeOpts(opts)).catch((e) =>
        onNotice(`图标 SVG 预览失败：${e instanceof Error ? e.message : String(e)}`, 'err'),
      )
    }
  }, [ensureIconSvg, getRuntimeOpts, onNotice, opts, svgPreviewUrl, viewMode])

  const updateOpts = (patch: Partial<IconOpts>) => {
    setOpts((prev) => {
      const next = { ...prev, ...patch }
      if (imageData || svgText) {
        setTimeout(() => {
          void generateIcon(imageData, isSvg, svgText, dims, next)
        }, 90)
      }
      return next
    })
  }

  const handleExportSvg = async () => {
    if (!preparedRef.current) return
    setExportBusy('svg')
    try {
      const txt = await ensureIconSvg(getRuntimeOpts(opts))
      const base = file ? stripExt(file.name) : 'icon'
      downloadBlob(new Blob([txt], { type: 'image/svg+xml' }), `${base}-1x1.svg`)
    } catch (err) {
      onNotice(`SVG 导出失败：${err instanceof Error ? err.message : String(err)}`, 'err')
    } finally {
      setExportBusy('')
    }
  }

  const handleExportIco = async () => {
    if (!preparedRef.current) return
    setExportBusy('ico')
    try {
      const rtOpts = getRuntimeOpts(opts)
      const frames: { size: number; bytes: Uint8Array }[] = []
      for (const sz of ICO_SIZES) {
        const { canvas } = renderSquareIconFromPrepared(preparedRef.current, sz, rtOpts)
        const b = await canvasToBlob(canvas, 'image/png')
        if (b) frames.push({ size: sz, bytes: new Uint8Array(await b.arrayBuffer()) })
      }
      const base = file ? stripExt(file.name) : 'icon'
      downloadBlob(buildIcoBlob(frames), `${base}.ico`)
    } finally {
      setExportBusy('')
    }
  }

  const handleExportIcns = async () => {
    if (!preparedRef.current) return
    setExportBusy('icns')
    try {
      const rtOpts = getRuntimeOpts(opts)
      const frames: { size: number; bytes: Uint8Array }[] = []
      for (const sz of ICNS_SIZES) {
        const { canvas } = renderSquareIconFromPrepared(preparedRef.current, sz, rtOpts)
        const b = await canvasToBlob(canvas, 'image/png')
        if (b) frames.push({ size: sz, bytes: new Uint8Array(await b.arrayBuffer()) })
      }
      const base = file ? stripExt(file.name) : 'icon'
      downloadBlob(buildIcnsBlob(frames), `${base}.icns`)
    } finally {
      setExportBusy('')
    }
  }

  const handleExportZip = async () => {
    if (!preparedRef.current) return
    setExportBusy('zip')
    try {
      const rtOpts = getRuntimeOpts(opts)
      const base = (file ? stripExt(file.name) : 'icon').replace(/[^\w\-\u4e00-\u9fa5]/g, '_') || 'icon'
      const txt = await ensureIconSvg(rtOpts)
      const entries: { name: string; bytes: Uint8Array | string }[] = [{ name: `${base}.svg`, bytes: txt }]
      const icoSet = new Set(ICO_SIZES)
      const icnsSet = new Set(ICNS_SIZES)
      const icoFrames: { size: number; bytes: Uint8Array }[] = []
      const icnsFrames: { size: number; bytes: Uint8Array }[] = []

      for (const sz of ZIP_PNG_SIZES) {
        const { canvas } = renderSquareIconFromPrepared(preparedRef.current, sz, rtOpts)
        const b = await canvasToBlob(canvas, 'image/png')
        if (!b) continue
        const bytes = new Uint8Array(await b.arrayBuffer())
        entries.push({ name: `png/${base}-${sz}x${sz}.png`, bytes })
        if (icoSet.has(sz)) icoFrames.push({ size: sz, bytes })
        if (icnsSet.has(sz)) icnsFrames.push({ size: sz, bytes })
      }
      if (icoFrames.length) entries.push({ name: 'favicon.ico', bytes: new Uint8Array(await buildIcoBlob(icoFrames).arrayBuffer()) })
      if (icnsFrames.length) entries.push({ name: `${base}.icns`, bytes: new Uint8Array(await buildIcnsBlob(icnsFrames).arrayBuffer()) })
      entries.push({ name: 'manifest-icons.json', bytes: buildIconManifestJson(base, ZIP_PNG_SIZES) })
      downloadBlob(buildZipBlob(entries), `${base}-icon-pack.zip`)
    } catch (err) {
      onNotice(`全套 ZIP 打包失败：${err instanceof Error ? err.message : String(err)}`, 'err')
    } finally {
      setExportBusy('')
    }
  }

  const handleBatchZip = async () => {
    if (batch.length < 2) return
    setExportBusy('batch')
    setProg({ active: true, pct: 6, label: '批量打包图标套件', state: 'running' })
    try {
      const rtOpts = getRuntimeOpts(opts)
      const entries: { name: string; bytes: Uint8Array | string }[] = []
      const used = new Set<string>()
      for (let i = 0; i < batch.length; i++) {
        const f = batch[i]
        const pct = Math.round(((i + 0.2) / batch.length) * 90)
        setProg({ active: true, pct, label: `批量处理 ${i + 1}/${batch.length}：${f.name}`, state: 'running' })
        const rawBase = stripExt(f.name).replace(/[^\w\-\u4e00-\u9fa5]/g, '_') || `icon_${i + 1}`
        let uniq = rawBase
        let seq = 2
        while (used.has(uniq)) uniq = `${rawBase}_${seq++}`
        used.add(uniq)

        const fIsSvg = f.type === 'image/svg+xml' || /\.svgz?$/i.test(f.name)
        let imgD: ImageData
        let svgSrc = ''
        if (fIsSvg) {
          svgSrc = await readSvgFile(f)
          imgD = (await rasterizeSvgForIcon(svgSrc, Math.max(1024, rtOpts.size * 2))).imageData
        } else {
          imgD = (await loadRasterFile(f)).imageData
        }
        const prep = await prepareWorkWithAi(imgD, rtOpts, fIsSvg, undefined, false)
        const mainC = renderSquareIconFromPrepared(prep, rtOpts.size, rtOpts).canvas
        const mainB = await canvasToBlob(mainC, 'image/png')
        if (mainB) entries.push({ name: `${uniq}/${uniq}-${rtOpts.size}x${rtOpts.size}.png`, bytes: new Uint8Array(await mainB.arrayBuffer()) })

        const icoFrames: { size: number; bytes: Uint8Array }[] = []
        const icnsFrames: { size: number; bytes: Uint8Array }[] = []
        const allSizes = Array.from(new Set([...ICO_SIZES, ...ICNS_SIZES])).sort((a, b) => a - b)
        for (const sz of allSizes) {
          const b = await canvasToBlob(renderSquareIconFromPrepared(prep, sz, rtOpts).canvas, 'image/png')
          if (!b) continue
          const bytes = new Uint8Array(await b.arrayBuffer())
          if (ICO_SIZES.includes(sz)) icoFrames.push({ size: sz, bytes })
          if (ICNS_SIZES.includes(sz)) icnsFrames.push({ size: sz, bytes })
        }
        if (icoFrames.length) entries.push({ name: `${uniq}/${uniq}.ico`, bytes: new Uint8Array(await buildIcoBlob(icoFrames).arrayBuffer()) })
        if (icnsFrames.length) entries.push({ name: `${uniq}/${uniq}.icns`, bytes: new Uint8Array(await buildIcnsBlob(icnsFrames).arrayBuffer()) })

        let rawSvg = svgSrc
        if (!fIsSvg) {
          const vec = await runPrecisionInWorker(prep.workData.data, prep.workData.width, prep.workData.height, {
            kind: 'art_blended',
            quality: 'medium',
            layout: 'cutout',
            groupByColor: true,
            strokeComp: true,
            cleanLines: true,
            fitCircles: true,
            fitGradients: true,
            dropWhiteBg: false,
          })
          rawSvg = vec.svg
        }
        let sqSvg = buildSquareSvg(rawSvg, prep.workData.width, prep.workData.height, prep.bounds, {
          ...rtOpts,
          bgMode: rtOpts.bgMode === 'keep' ? 'keep' : 'remove',
          borderColor: prep.borderColor,
        }).svg
        try {
          sqSvg = await svgoOptimize(sqSvg, {
            multipass: true,
            floatPrecision: 2,
            plugins: [{ name: 'preset-default', params: { overrides: { collapseGroups: false, mergePaths: false, cleanupIds: false } } }],
          })
        } catch {
          /* ignore */
        }
        entries.push({ name: `${uniq}/${uniq}.svg`, bytes: sqSvg })
      }
      downloadBlob(buildZipBlob(entries), `ri1035-batch-${batch.length}-icons.zip`)
      setProg({ active: false, pct: 100, label: `批量完成 · ${batch.length} 项`, state: 'done' })
    } catch (err) {
      setProg({ active: false, pct: 0, label: '批量打包失败', state: 'error' })
      onNotice(`批量打包失败：${err instanceof Error ? err.message : String(err)}`, 'err')
    } finally {
      setExportBusy('')
    }
  }

  const backdropCls = backdrop === 'checker' ? 'sk-checker' : backdrop === 'light' ? 'sk-bg-light' : 'sk-bg-dark'

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.svg,.svgz"
        multiple
        hidden
        onChange={(e) => {
          const arr = Array.from(e.target.files || [])
          e.target.value = ''
          if (arr.length) void loadFiles(arr)
        }}
      />

      <section className="sk-stage">
        <div className="sk-stage-head">
          <div className="sk-stage-title-wrap">
            <span className="sk-stage-title">1:1 图标生成</span>
            <span className="sk-stage-hint">{hint}</span>
          </div>
          <div className="sk-btn-row">
            {file && (
              <button type="button" className="sk-btn sk-btn-ghost" onClick={() => fileRef.current?.click()}>
                <RefreshCw size={13} /> 换图
              </button>
            )}
            <button type="button" className="sk-btn sk-btn-primary" disabled={!file || busy} onClick={() => void generateIcon()}>
              <Play size={13} /> {busy ? '生成中…' : outBlob ? '刷新' : '生成图标'}
            </button>
            {outBlob && (
              <>
                <button type="button" className="sk-btn sk-btn-ghost sk-btn-xs" disabled={!!exportBusy} onClick={() => void handleExportSvg()}>
                  {exportBusy === 'svg' ? '…' : 'SVG'}
                </button>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost sk-btn-xs"
                  onClick={() => downloadBlob(outBlob, `${file ? stripExt(file.name) : 'icon'}-${getRuntimeOpts(opts).size}x${getRuntimeOpts(opts).size}.png`)}
                >
                  PNG
                </button>
                <button type="button" className="sk-btn sk-btn-ghost sk-btn-xs" disabled={!!exportBusy} onClick={() => void handleExportIco()}>
                  {exportBusy === 'ico' ? '…' : 'ICO'}
                </button>
                <button type="button" className="sk-btn sk-btn-ghost sk-btn-xs" disabled={!!exportBusy} onClick={() => void handleExportIcns()}>
                  {exportBusy === 'icns' ? '…' : 'ICNS'}
                </button>
                <button type="button" className="sk-btn sk-btn-ghost sk-btn-xs" disabled={!!exportBusy} onClick={() => void handleExportZip()}>
                  <Download size={12} /> {exportBusy === 'zip' ? '打包…' : '全套ZIP'}
                </button>
                <div className="sk-dropdown-wrap">
                  <button type="button" className="sk-btn sk-btn-subtle sk-btn-xs" onClick={() => setSendMenuOpen((v) => !v)}>
                    <Send size={12} /> <ChevronDown size={11} />
                  </button>
                  {sendMenuOpen && (
                    <div className="sk-dropdown-menu" onMouseLeave={() => setSendMenuOpen(false)}>
                      {(
                        [
                          ['photo', '发往 图片工坊'],
                          ['eraser', '发往 框选消除'],
                          ['collage', '发往 拼图工坊'],
                        ] as const
                      ).map(([dest, label]) => (
                        <button
                          key={dest}
                          type="button"
                          className="sk-dropdown-item"
                          onClick={() => {
                            setSendMenuOpen(false)
                            const f = new File([outBlob], `${file ? stripExt(file.name) : 'icon'}.png`, { type: 'image/png' })
                            onSendToStudio(dest, f)
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {outUrl && (
          <div className="sk-inspect-bar">
            <div className="sk-inspect-group">
              <div className="sk-seg">
                {(
                  [
                    ['png', 'PNG'],
                    ['svg', 'SVG'],
                    ['wire', '线框'],
                    ['scene', '系统场景'],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    className={`sk-seg-btn${viewMode === v ? ' is-active' : ''}`}
                    onClick={() => setViewMode(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="sk-seg">
                {(
                  [
                    ['checker', '棋盘格'],
                    ['light', '浅色'],
                    ['dark', '深色'],
                  ] as const
                ).map(([b, label]) => (
                  <button
                    key={b}
                    type="button"
                    className={`sk-seg-btn${backdrop === b ? ' is-active' : ''}`}
                    onClick={() => setBackdrop(b)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--sk-text-3)' }}>
              {getRuntimeOpts(opts).size} × {getRuntimeOpts(opts).size} px · 1:1 全平台图标套件
            </span>
          </div>
        )}

        {prog.active && (
          <div className="sk-progress-wrap">
            <div className="sk-progress-track">
              <div className="sk-progress-fill" style={{ width: `${prog.pct}%` }} />
            </div>
            <span>{prog.label}</span>
          </div>
        )}

        <div className="sk-stage-body">
          {!file ? (
            <div className="sk-empty-drop" onClick={() => fileRef.current?.click()}>
              <div className="sk-empty-icon">
                <Shapes size={24} />
              </div>
              <div className="sk-empty-title">点击选择或拖拽图片 / SVG 制作 1:1 软件图标</div>
              <div className="sk-empty-sub">
                支持多图批量处理 · Apple 超椭圆、单色/currentColor、OS 桌面重心预览 · 零依赖直出 SVG / PNG / ICO / ICNS / 13 文件全套 ZIP
              </div>
              <div className="sk-empty-actions">
                <button type="button" className="sk-btn sk-btn-primary" onClick={(e) => { e.stopPropagation(); fileRef.current?.click() }}>
                  <Upload size={13} /> 选择图片 / SVG
                </button>
                {r2vSvg && (
                  <button
                    type="button"
                    className="sk-btn sk-btn-ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      void loadSingleFile(new File([r2vSvg.svg], `${stripExt(r2vSvg.fileName)}.svg`, { type: 'image/svg+xml' }))
                    }}
                  >
                    导入「位图→矢量」结果
                  </button>
                )}
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={(e) => {
                    e.stopPropagation()
                    void (async () => {
                      const b = await canvasToBlob(makeIconDemoCanvas(), 'image/png')
                      if (b) await loadSingleFile(new File([b], 'demo-app-icon.png', { type: 'image/png' }))
                    })()
                  }}
                >
                  载入示例图标
                </button>
              </div>
            </div>
          ) : (
            <div className="sk-icon-stage-grid">
              <div className={`sk-icon-main-box ${backdropCls}`}>
                {viewMode === 'scene' && outUrl ? (
                  <div className="sk-os-scene">
                    <div className="sk-scene-card">
                      <div className="sk-scene-head">
                        <span>macOS Dock 视觉重心</span>
                        <span>42 pt</span>
                      </div>
                      <div className="sk-mac-dock">
                        <span className="sk-dock-ph" style={{ background: 'linear-gradient(135deg,#60A5FA,#2563EB)' }} />
                        <span className="sk-dock-ph" style={{ background: 'linear-gradient(135deg,#34D399,#059669)' }} />
                        <span className="sk-dock-self">
                          <img src={outUrl} alt="macOS Dock" />
                        </span>
                        <span className="sk-dock-ph" style={{ background: 'linear-gradient(135deg,#FBBF24,#D97706)' }} />
                        <span className="sk-dock-ph" style={{ background: 'linear-gradient(135deg,#F472B6,#DB2777)' }} />
                      </div>
                    </div>
                    <div className="sk-win-row">
                      <div className="sk-scene-card">
                        <div className="sk-scene-head">
                          <span>Windows 浅色任务栏</span>
                          <span>22 px</span>
                        </div>
                        <div className="sk-win-bar">
                          <span className="sk-win-ph" style={{ background: '#3B82F6' }} />
                          <span className="sk-win-ph" style={{ background: '#10B981' }} />
                          <span className="sk-win-self">
                            <img src={outUrl} alt="Win Light" />
                          </span>
                          <span className="sk-win-ph" style={{ background: '#F59E0B' }} />
                        </div>
                      </div>
                      <div className="sk-scene-card is-dark">
                        <div className="sk-scene-head">
                          <span>Windows 深色任务栏</span>
                          <span>22 px</span>
                        </div>
                        <div className="sk-win-bar">
                          <span className="sk-win-ph" style={{ background: '#60A5FA' }} />
                          <span className="sk-win-ph" style={{ background: '#34D399' }} />
                          <span className="sk-win-self">
                            <img src={outUrl} alt="Win Dark" />
                          </span>
                          <span className="sk-win-ph" style={{ background: '#FBBF24' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <img
                    src={
                      viewMode === 'svg'
                        ? svgPreviewUrl || outUrl
                        : viewMode === 'wire'
                          ? wirePreviewUrl || outUrl
                          : outUrl
                    }
                    alt="1:1 图标预览"
                  />
                )}
              </div>

              <div className="sk-icon-minis">
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--sk-text-2)' }}>实际像素</span>
                {miniItems.map((m) => (
                  <div key={m.size} className="sk-icon-mini-item">
                    <div className={`sk-icon-mini-box ${backdropCls}`}>
                      <img src={m.url} width={m.size} height={m.size} alt={`${m.size}×${m.size}`} />
                    </div>
                    <span>
                      {m.size}×{m.size}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {batch.length > 1 && (
          <div className="sk-bottom-bar">
            <span style={{ fontSize: 11.5, fontWeight: 600 }}>批量队列 {batch.length} 项</span>
            <div className="sk-swatches">
              {batch.map((f, i) => (
                <button
                  key={`${f.name}-${i}`}
                  type="button"
                  className={`sk-btn sk-btn-xs ${i === batchIdx ? 'sk-btn-primary' : 'sk-btn-subtle'}`}
                  onClick={() => {
                    setBatchIdx(i)
                    void loadSingleFile(f)
                  }}
                >
                  {f.name}
                </button>
              ))}
            </div>
            <button type="button" className="sk-btn sk-btn-primary sk-btn-xs" disabled={!!exportBusy} onClick={() => void handleBatchZip()}>
              <Package size={12} /> {exportBusy === 'batch' ? '批量打包中…' : '批量打包 ZIP'}
            </button>
          </div>
        )}

        {stats.length > 0 && (
          <div className="sk-stats-bar">
            {stats.map((s) => (
              <span key={s.label} className="sk-stat-item">
                {s.label} <b>{s.value}</b>
                {s.unit || ''}
              </span>
            ))}
          </div>
        )}
      </section>

      <aside className="sk-inspector">
        <div className="sk-inspector-tabs">
          <button
            type="button"
            className={`sk-inspector-tab${inspectorTab === 'basic' ? ' is-active' : ''}`}
            onClick={() => setInspectorTab('basic')}
          >
            外观与构图
          </button>
          <button
            type="button"
            className={`sk-inspector-tab${inspectorTab === 'matte' ? ' is-active' : ''}`}
            onClick={() => setInspectorTab('matte')}
          >
            去底微调
          </button>
        </div>

        <div className="sk-inspector-scroll">
          {inspectorTab === 'basic' ? (
            <>
              <div className="sk-section">
                <div className="sk-section-head">
                  <span>背景处理</span>
                  <span style={{ fontWeight: 400, color: 'var(--sk-text-3)' }}>{bgKeyHint}</span>
                </div>
                <div className="sk-seg is-block">
                  {(
                    [
                      ['remove', '去白底'],
                      ['ai', 'AI 抠图'],
                      ['keep', '不去底'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      className={`sk-seg-btn${opts.bgMode === m ? ' is-active' : ''}`}
                      onClick={() => updateOpts({ bgMode: m })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {opts.bgMode === 'ai' && (
                  <div className="sk-callout is-info">
                    {matteAiCached
                      ? '✓ IS-Net 模型已缓存在本地，直接离线推理'
                      : '首次按需从 Cloudflare R2 拉取约 42.4 MB 并永久缓存'}
                  </div>
                )}
                <label className="sk-check-row">
                  <span>AI 2× 高清修复（{aiBadge}）</span>
                  <input type="checkbox" checked={opts.aiUpscale} onChange={(e) => updateOpts({ aiUpscale: e.target.checked })} />
                </label>
              </div>

              <div className="sk-section">
                <div className="sk-section-head"><span>构图与留白</span></div>
                <div className="sk-seg is-block">
                  <button type="button" className={`sk-seg-btn${opts.fitMode === 'crop' ? ' is-active' : ''}`} onClick={() => updateOpts({ fitMode: 'crop' })}>
                    紧贴主体居中
                  </button>
                  <button type="button" className={`sk-seg-btn${opts.fitMode === 'contain' ? ' is-active' : ''}`} onClick={() => updateOpts({ fitMode: 'contain' })}>
                    保持原画幅
                  </button>
                </div>
                <div className="sk-field">
                  <div className="sk-field-row">
                    <span className="sk-field-label">安全留白</span>
                    <span className="sk-field-val">{opts.paddingPct}%</span>
                  </div>
                  <input type="range" className="sk-range" min={0} max={28} value={opts.paddingPct} onChange={(e) => updateOpts({ paddingPct: Number(e.target.value) })} />
                </div>
              </div>

              <div className="sk-section">
                <div className="sk-section-head"><span>底板、圆角与色彩</span></div>
                <div className="sk-field">
                  <span className="sk-field-label">输出尺寸（1:1）</span>
                  <select className="sk-select" value={opts.sizePreset} onChange={(e) => updateOpts({ sizePreset: e.target.value })}>
                    <option value="1024">1024 × 1024（App Store / macOS）</option>
                    <option value="512">512 × 512（通用标准）</option>
                    <option value="256">256 × 256（桌面图标）</option>
                    <option value="192">192 × 192（PWA）</option>
                    <option value="128">128 × 128</option>
                    <option value="64">64 × 64</option>
                    <option value="custom">自定义像素</option>
                  </select>
                </div>
                {opts.sizePreset === 'custom' && (
                  <input
                    type="number"
                    className="sk-input"
                    min={16}
                    max={2048}
                    value={opts.customSize}
                    onChange={(e) => updateOpts({ customSize: Number(e.target.value) || 512 })}
                  />
                )}
                <div className="sk-field">
                  <span className="sk-field-label">底板填充</span>
                  <select className="sk-select" value={opts.plateBgSel} onChange={(e) => updateOpts({ plateBgSel: e.target.value as IconOpts['plateBgSel'] })}>
                    <option value="transparent">透明（无底板）</option>
                    <option value="#FFFFFF">纯白底板</option>
                    <option value="#18181B">深炭黑底板</option>
                    <option value="custom">自定义纯色</option>
                  </select>
                </div>
                {opts.plateBgSel === 'custom' && (
                  <div className="sk-field-row">
                    <span className="sk-field-label">底板色</span>
                    <input type="color" value={opts.plateColor} onChange={(e) => updateOpts({ plateColor: e.target.value })} />
                  </div>
                )}
                <div className="sk-field">
                  <span className="sk-field-label">色彩模式</span>
                  <select className="sk-select" value={opts.colorMode} onChange={(e) => updateOpts({ colorMode: e.target.value as IconOpts['colorMode'] })}>
                    <option value="color">原色保留</option>
                    <option value="mono-dark">深黑单色（#18181B）</option>
                    <option value="mono-light">纯白单色（#FFFFFF）</option>
                    <option value="currentColor">SVG currentColor（自适应主题）</option>
                  </select>
                </div>
                <div className="sk-field">
                  <div className="sk-field-row">
                    <span className="sk-field-label">圆角与曲率</span>
                    <span className="sk-field-val">
                      {opts.radiusPct}%{opts.cornerShape === 'squircle' && opts.radiusPct > 0 ? ' · 超椭圆' : ''}
                    </span>
                  </div>
                  <div className="sk-seg is-block">
                    {(
                      [
                        ['直角', 0, 'round'],
                        ['圆角', 22, 'round'],
                        ['Apple超椭圆', 22, 'squircle'],
                        ['圆形', 50, 'round'],
                      ] as const
                    ).map(([label, r, shape]) => {
                      const on = opts.radiusPct === r && (r === 0 || r === 50 || opts.cornerShape === shape)
                      return (
                        <button
                          key={label}
                          type="button"
                          className={`sk-seg-btn${on ? ' is-active' : ''}`}
                          onClick={() => updateOpts({ radiusPct: r, cornerShape: shape })}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                  <input type="range" className="sk-range" min={0} max={50} value={opts.radiusPct} onChange={(e) => updateOpts({ radiusPct: Number(e.target.value) })} />
                </div>
              </div>
            </>
          ) : (
            <div className="sk-section">
              <div className="sk-section-head">
                <span>纯色去白底微调</span>
                <button
                  type="button"
                  className="sk-btn sk-btn-subtle sk-btn-xs"
                  onClick={() =>
                    updateOpts({
                      tolerance: 28,
                      softness: 16,
                      erode: 1,
                      feather: 0,
                      despill: 70,
                      despeckle: 12,
                      keepInnerWhite: true,
                      forceMatte: false,
                    })
                  }
                >
                  恢复默认
                </button>
              </div>
              {(
                [
                  ['tolerance', '去底容差', 0, 120],
                  ['erode', '边缘收缩（去白边）', 0, 3],
                  ['despill', '去色溢出', 0, 100],
                  ['softness', '边缘软度', 0, 60],
                  ['feather', '边缘羽化', 0, 4],
                  ['despeckle', '去噪强度', 0, 200],
                ] as const
              ).map(([key, label, min, max]) => (
                <div key={key} className="sk-field">
                  <div className="sk-field-row">
                    <span className="sk-field-label">{label}</span>
                    <span className="sk-field-val">{opts[key]}</span>
                  </div>
                  <input
                    type="range"
                    className="sk-range"
                    min={min}
                    max={max}
                    value={opts[key]}
                    onChange={(e) => updateOpts({ [key]: Number(e.target.value) } as Partial<IconOpts>)}
                  />
                </div>
              ))}
              <label className="sk-check-row">
                <span>保护图标内部白色（不抠白字/眼白）</span>
                <input type="checkbox" checked={opts.keepInnerWhite} onChange={(e) => updateOpts({ keepInnerWhite: e.target.checked })} />
              </label>
              <label className="sk-check-row">
                <span>对透明图仍强制去纯色底</span>
                <input type="checkbox" checked={opts.forceMatte} onChange={(e) => updateOpts({ forceMatte: e.target.checked })} />
              </label>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}

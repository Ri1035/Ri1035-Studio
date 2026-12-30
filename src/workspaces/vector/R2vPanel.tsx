import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Maximize2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { detectWebGpuSupport } from '../../engines/ai/ai-runtime.js'
import { isAiUpscaleCached, shouldRecommendAiUpscale, upscaleImageAi } from '../../engines/ai/ai-upscale.js'
import { rgbArrToHex } from '../../engines/vector/core/icon-studio.js'
import {
  mergeSameColorPaths,
  snapAdjacentBoundaries,
  unifyEqualRadiiInSvg,
} from '../../engines/vector/core/merge-paths.js'
import { preprocess } from '../../engines/vector/core/preprocess.js'
import { refineByRaster } from '../../engines/vector/core/refine.js'
import { restoreBackgroundColor, restoreProtectedColors } from '../../engines/vector/core/svg-compat.js'
import {
  addStrokeCompensation,
  dropBackgroundLayer,
  snapFillColors,
} from '../../engines/vector/core/svg-enhance.js'
import {
  ADV,
  EDGE_LABELS,
  ENGINE_LABEL,
  PRESETS,
  QUALITY_LABELS,
  SCHEMA,
  TEMPLATES,
  TYPE_LABELS,
  analyzeImage,
  buildEngineOptions,
  getDefaultParamsForPreset,
  recommendFromAnalysis,
  type ImageAnalysis,
  type TemplateDef,
} from '../../engines/vector/presets'
import {
  applySvgColorRemap,
  buildWireframeSvg,
  canvasToBlob,
  downloadBlob,
  ensureSvgSize,
  fmtBytes,
  loadRasterFile,
  makeDemoCanvas,
  resizeImageDataMaxSide,
  revokeUrl,
  stripExt,
  yieldFrame,
} from '../../engines/vector/svgUtils'
import type {
  PostProcessOpts,
  PreProcessOpts,
  ProgressState,
  R2vViewMode,
  StatEntry,
  VectorEngineId,
  VectorSubTab,
} from '../../engines/vector/types'
import {
  ensurePaperLoaded,
  loadVendorEngine,
  renderRgbaWithResvg,
  svgoOptimize,
  vectorizeRaster,
} from '../../engines/vector/vendorLoader'
import { VectorViewport } from './VectorViewport'

interface Props {
  incomingFile: File | null
  onConsumedIncoming: () => void
  onSvgReady: (svg: string, fileName: string) => void
  onSendToTab: (tab: VectorSubTab, file: File) => void
  onNotice: (msg: string, kind?: 'err' | 'info') => void
}

const DEFAULT_PRE: PreProcessOpts = {
  maxSide: 1600,
  denoise: true,
  smooth: 0,
  colors: 0,
  upsample: 'auto',
}

const DEFAULT_POST: PostProcessOpts = {
  enabled: true,
  tolerance: 0.5,
  fragOn: true,
  minArea: 6,
  edgeSmooth: 0,
  refine: false,
  fillSnap: true,
  dropBg: true,
  strokeComp: true,
}

function rgbKey(rgb: [number, number, number]): string {
  return rgbArrToHex(rgb).toLowerCase()
}

export function R2vPanel({
  incomingFile,
  onConsumedIncoming,
  onSvgReady,
  onSendToTab,
  onNotice,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [imageData, setImageData] = useState<ImageData | null>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })
  const [srcUrl, setSrcUrl] = useState('')
  const [svgUrl, setSvgUrl] = useState('')
  const [wireUrl, setWireUrl] = useState('')
  const [svgText, setSvgText] = useState('')
  const [rawSvgBeforeRemap, setRawSvgBeforeRemap] = useState('')
  const [outBlob, setOutBlob] = useState<Blob | null>(null)

  /* 引擎、模板、参数 */
  const [inspectorTab, setInspectorTab] = useState<'tpl' | 'params' | 'pipe'>('tpl')
  const [engine, setEngine] = useState<VectorEngineId>('precision')
  const [preset, setPreset] = useState('balanced')
  const [templateId, setTemplateId] = useState('daily')
  const [paramValues, setParamValues] = useState<Record<string, number | string>>(() =>
    getDefaultParamsForPreset('precision', 'balanced'),
  )
  const [advOpen, setAdvOpen] = useState(false)
  const [svgoOn, setSvgoOn] = useState(true)
  const [aiUpscale, setAiUpscale] = useState(false)
  const [preOpts, setPreOpts] = useState<PreProcessOpts>(DEFAULT_PRE)
  const [postOpts, setPostOpts] = useState<PostProcessOpts>(DEFAULT_POST)

  /* 检视视图 & 色板微调 */
  const [viewMode, setViewMode] = useState<R2vViewMode>('side')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [splitPos, setSplitPos] = useState(0.5)
  const [palette, setPalette] = useState<[number, number, number][]>([])
  const [customPalette, setCustomPalette] = useState<[number, number, number][] | null>(null)
  const [transparentColors, setTransparentColors] = useState<[number, number, number][]>([])
  const [colorRemap, setColorRemap] = useState<Record<string, string>>({})
  const [palEditIdx, setPalEditIdx] = useState(-1)

  /* 运行态 & 提示 */
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [hint, setHint] = useState('精绘亚像素引擎就绪')
  const [mergeNote, setMergeNote] = useState('')
  const [prog, setProg] = useState<ProgressState>({ active: false, pct: 0, label: '', state: 'idle' })
  const [stats, setStats] = useState<StatEntry[]>([])
  const [analysis, setAnalysis] = useState<{
    info: ImageAnalysis
    reco: { tplId: string; reason: string }
    suggestAiUp: boolean
  } | null>(null)
  const [aiUpBadge, setAiUpBadge] = useState('2.3 MB · 按需')

  const aiUpCacheRef = useRef<{ imageData: ImageData; backend: string; ms: number } | null>(null)
  const lastKeyRef = useRef('')

  useEffect(() => {
    void (async () => {
      try {
        const [cached, gpu] = await Promise.all([isAiUpscaleCached(), detectWebGpuSupport()])
        const ep = gpu ? 'WebGPU' : 'WASM'
        setAiUpBadge(cached ? `已缓存 · ${ep}` : `2.3 MB · ${ep}`)
      } catch {
        /* ignore */
      }
    })()
  }, [])

  useEffect(() => {
    return () => {
      revokeUrl(srcUrl)
      revokeUrl(svgUrl)
      revokeUrl(wireUrl)
    }
  }, [srcUrl, svgUrl, wireUrl])

  const isRgbTrans = useCallback(
    (rgb: number[], list = transparentColors) =>
      list.some(
        (tc) =>
          Math.abs(tc[0] - rgb[0]) <= 6 &&
          Math.abs(tc[1] - rgb[1]) <= 6 &&
          Math.abs(tc[2] - rgb[2]) <= 6,
      ),
    [transparentColors],
  )

  const commitVectorOutput = useCallback(
    (finalSvg: string, ms: number, fileName: string, w: number, h: number) => {
      const bytes = new Blob([finalSvg]).size
      const paths = (finalSvg.match(/<path/gi) || []).length
      const nodes = (finalSvg.match(/[MmLlCcSsQqTtAaZz]/g) || []).length

      setSvgText(finalSvg)
      setOutBlob(new Blob([finalSvg], { type: 'image/svg+xml' }))
      setSvgUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(new Blob([finalSvg], { type: 'image/svg+xml' }))
      })
      setWireUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(
          new Blob([buildWireframeSvg(finalSvg, w, h)], { type: 'image/svg+xml' }),
        )
      })
      setStats([
        { label: '输出体积', value: fmtBytes(bytes) },
        { label: '路径数', value: String(paths) },
        { label: '路径节点', value: String(nodes) },
        { label: '耗时', value: ms.toFixed(0), unit: 'ms' },
      ])
      onSvgReady(finalSvg, fileName)
    },
    [onSvgReady],
  )

  const loadFile = useCallback(
    async (f: File) => {
      try {
        const res = await loadRasterFile(f)
        setFile(f)
        setImageData(res.imageData)
        setDims({ w: res.w, h: res.h })
        setSrcUrl((prev) => {
          revokeUrl(prev)
          return URL.createObjectURL(f)
        })
        setSvgUrl((prev) => {
          revokeUrl(prev)
          return ''
        })
        setWireUrl((prev) => {
          revokeUrl(prev)
          return ''
        })
        setSvgText('')
        setRawSvgBeforeRemap('')
        setOutBlob(null)
        setPalette([])
        setCustomPalette(null)
        setTransparentColors([])
        setColorRemap({})
        setPalEditIdx(-1)
        setViewMode('side')
        setZoom(1)
        setPan({ x: 0, y: 0 })
        setStats([])
        setMergeNote('')
        aiUpCacheRef.current = null
        lastKeyRef.current = ''
        setHint(`${res.w} × ${res.h} · 待转换`)

        try {
          const info = analyzeImage(res.imageData)
          const reco = recommendFromAnalysis(info)
          const suggestAiUp = shouldRecommendAiUpscale(res.w, res.h, f.size, f.name)
          setAnalysis({ info, reco, suggestAiUp })
        } catch {
          setAnalysis(null)
        }
      } catch (err) {
        onNotice(`无法读取图片：${err instanceof Error ? err.message : String(err)}`, 'err')
      }
    },
    [onNotice],
  )

  useEffect(() => {
    if (!incomingFile) return
    const f = incomingFile
    const timer = setTimeout(() => {
      void loadFile(f)
      onConsumedIncoming()
    }, 0)
    return () => clearTimeout(timer)
  }, [incomingFile, loadFile, onConsumedIncoming])

  const runVectorize = useCallback(
    async (
      force = false,
      override?: {
        engine?: VectorEngineId
        preset?: string
        paramValues?: Record<string, number | string>
        preOpts?: PreProcessOpts
        postOpts?: PostProcessOpts
        customPalette?: [number, number, number][] | null
        transparentColors?: [number, number, number][]
        colorRemap?: Record<string, string>
      },
    ) => {
      if (!imageData || !file) return
      const effEngine = override?.engine ?? engine
      const effPreset = override?.preset ?? preset
      const effParams = override?.paramValues ?? paramValues
      const effPre = override?.preOpts ?? preOpts
      const effPost = override?.postOpts ?? postOpts
      const effCustomPal = override?.customPalette !== undefined ? override.customPalette : customPalette
      const effTrans = override?.transparentColors ?? transparentColors
      const effRemap = override?.colorRemap ?? colorRemap

      const options = buildEngineOptions(effEngine, effPreset, effParams)
      const isPrecision = effEngine === 'precision'
      const key = JSON.stringify({
        e: effEngine,
        o: options,
        s: svgoOn,
        p: effPre,
        q: effPost,
        au: aiUpscale,
        cp: isPrecision ? effCustomPal : null,
        tc: isPrecision ? effTrans : null,
        w: dims.w,
        h: dims.h,
        f: file.name,
      })

      if (!force && key === lastKeyRef.current && svgText) {
        setHint('已复用上次结果')
        return
      }

      setBusy(true)
      setProg({ active: true, pct: 8, label: '准备处理', state: 'running' })
      try {
        let workSource = imageData
        let aiUpMeta = aiUpCacheRef.current
        if (aiUpscale) {
          if (aiUpMeta?.imageData) {
            workSource = aiUpMeta.imageData
          } else {
            setProg({ active: true, pct: 10, label: '准备 AI 2× 高清修复', state: 'running' })
            const res = await upscaleImageAi(imageData, {
              onProgress: (p, label) =>
                setProg({
                  active: true,
                  pct: Math.min(34, Math.max(8, Math.round(p * 0.34))),
                  label,
                  state: 'running',
                }),
            })
            aiUpCacheRef.current = res
            aiUpMeta = res
            workSource = res.imageData
            setAiUpBadge(`已缓存 · ${res.backend === 'webgpu' ? 'WebGPU' : 'WASM'}`)
          }
        }

        const baseStage = aiUpscale ? 36 : 14
        setProg({
          active: true,
          pct: baseStage,
          label: isPrecision ? '准备原始梯度图' : '图像预处理',
          state: 'running',
        })

        let pw = workSource.width
        let ph = workSource.height
        let rgba: Uint8Array
        let upsampled = 0
        let bgShift: { from: number[]; shade: number } | null = null
        let protectedEls: { cx: number; cy: number; from: number[]; to: number[] }[] | null = null

        const preActive =
          effPre.maxSide > 0 || effPre.denoise || effPre.smooth > 0 || effPre.colors > 0 || effPre.upsample !== '0'

        if (isPrecision) {
          const capLimit = aiUpMeta && effPre.maxSide ? Math.max(effPre.maxSide, 1920) : effPre.maxSide
          const capped = capLimit ? resizeImageDataMaxSide(workSource, capLimit) : workSource
          pw = capped.width
          ph = capped.height
          rgba = new Uint8Array(capped.data)
          if (aiUpMeta && pw > dims.w) upsampled = pw / Math.max(1, dims.w)
        } else if (preActive) {
          await yieldFrame()
          const pre = preprocess(workSource, {
            maxSide: aiUpMeta && effPre.maxSide ? Math.max(effPre.maxSide, 1920) : effPre.maxSide,
            denoise: effPre.denoise,
            smooth: effPre.smooth,
            maxColors: effPre.colors,
            upsample: aiUpMeta ? false : effPre.upsample !== '0',
            onProgress: (p: number, label: string) =>
              setProg({ active: true, pct: baseStage + Math.round(p * 0.12), label, state: 'running' }),
          })
          const preStats = pre.stats as {
            width: number
            height: number
            upsampled?: number
            bgShift?: { from: number[]; shade: number } | null
            protectedElements?: { cx: number; cy: number; from: number[]; to: number[] }[] | null
          }
          pw = preStats.width
          ph = preStats.height
          upsampled = aiUpMeta && pw > dims.w ? pw / Math.max(1, dims.w) : preStats.upsampled || 0
          bgShift = preStats.bgShift || null
          protectedEls = preStats.protectedElements || null
          rgba = new Uint8Array(pre.imageData.data)
        } else {
          rgba = new Uint8Array(workSource.data)
          if (aiUpMeta && pw > dims.w) upsampled = pw / Math.max(1, dims.w)
        }

        const vecStage = aiUpscale ? 42 : 22
        setProg({
          active: true,
          pct: vecStage,
          label: isPrecision ? '精绘亚像素引擎计算中' : `运行 ${ENGINE_LABEL[effEngine]}`,
          state: 'running',
        })

        const t0 = performance.now()
        const vecRes = await vectorizeRaster({
          engine: effEngine,
          rgba,
          w: pw,
          h: ph,
          options: isPrecision
            ? {
                ...options,
                palette: effCustomPal && effCustomPal.length ? effCustomPal : undefined,
                transparentColors: effTrans.length ? effTrans : undefined,
                dropWhiteBg: effTrans.length ? false : effPost.dropBg,
                strokeComp: effPost.strokeComp,
                onProgress: (p: number, label: string) =>
                  setProg({
                    active: true,
                    pct: vecStage + Math.round(p * (0.86 - vecStage / 100)),
                    label,
                    state: 'running',
                  }),
              }
            : options,
        })

        let outSvg = vecRes.svg
        const precMeta = vecRes.meta
        let svgoMs = 0

        if (effPost.refine && effEngine === 'vtracer') {
          try {
            setProg({ active: true, pct: 84, label: '重栅格化精修', state: 'running' })
            const tgt = new ImageData(new Uint8ClampedArray(rgba), pw, ph)
            const px = pw * ph
            const refined = await refineByRaster(outSvg, tgt as unknown as Uint8ClampedArray, {
              render: (s: string) => renderRgbaWithResvg(s, pw),
              maxAnchors: px > 4e6 ? 8 : 16,
              trials: px > 4e6 ? 8 : 12,
              maxShift: 1.0,
              timeBudgetMs: 8000,
              precision: 2,
            })
            if (refined.improved) outSvg = refined.svg
          } catch (e) {
            console.warn('重栅格化精修跳过', e)
          }
        }

        if (effPost.dropBg && !isPrecision) {
          try {
            const bg = dropBackgroundLayer(outSvg, { minChannel: 250, minNodes: 80 })
            if (bg.dropped) outSvg = bg.svg
          } catch {
            /* ignore */
          }
        }

        if (svgoOn) {
          setProg({ active: true, pct: 90, label: 'SVGO 优化', state: 'running' })
          try {
            const t1 = performance.now()
            outSvg = await svgoOptimize(outSvg, {
              multipass: true,
              floatPrecision: isPrecision ? 2 : 3,
              plugins: isPrecision
                ? [
                    {
                      name: 'preset-default',
                      params: { overrides: { collapseGroups: false, mergePaths: false, cleanupIds: false } },
                    },
                  ]
                : ['preset-default'],
            })
            svgoMs = performance.now() - t1
          } catch {
            /* ignore */
          }
        }

        const isCutout = options.hierarchical === 'cutout'
        const minArea = effPost.fragOn ? effPost.minArea : 0
        if (isPrecision) {
          setMergeNote(
            precMeta
              ? `精绘亚像素：${precMeta.colors} 色 · ${precMeta.chains} 条共享边界链${precMeta.upscale > 1 ? ` · ×${precMeta.upscale} 亚像素反解` : ''}`
              : '',
          )
        } else if (effEngine === 'imagetracer') {
          setMergeNote('ImageTracer 为实验引擎：已跳过几何后处理')
        } else if (effPost.enabled || minArea > 0) {
          setProg({ active: true, pct: 93, label: '矢量后处理', state: 'running' })
          try {
            if (effPost.enabled && effPost.fillSnap) {
              const snap = snapFillColors(outSvg, { tol: 12 })
              if (snap.changed) outSvg = snap.svg
            }
            await ensurePaperLoaded()
            const mr = await mergeSameColorPaths(outSvg, {
              tolerance: effPost.tolerance,
              minArea,
              edgeSmooth: effPost.edgeSmooth,
              merge: effPost.enabled,
              geometry: !isCutout,
              imgData: new ImageData(new Uint8ClampedArray(rgba), pw, ph),
            })
            outSvg = mr.svg
            if (mr.stats) {
              setMergeNote(`图形 ${mr.stats.beforeShapes} → ${mr.stats.afterShapes}（${mr.stats.colorCount} 色）`)
            }
            if (!isCutout && effPost.enabled) {
              try {
                const radRes = unifyEqualRadiiInSvg(outSvg, { tolRatio: 0.18, minCount: 3 })
                if (radRes.unified > 0) outSvg = radRes.svg
              } catch {
                /* ignore */
              }
              try {
                const snapRes = snapAdjacentBoundaries(outSvg, { snapTol: 1.2 })
                if (snapRes.snapped > 0) outSvg = snapRes.svg
              } catch {
                /* ignore */
              }
            }
          } catch (e) {
            setMergeNote(`后处理跳过：${e instanceof Error ? e.message : String(e)}`)
          }
        } else {
          setMergeNote('')
        }

        if (!isPrecision && effPost.strokeComp) {
          try {
            const strokeW = 0.7 * (upsampled > 1 ? upsampled : 1)
            const st = addStrokeCompensation(outSvg, { width: strokeW })
            if (st.stroked) outSvg = st.svg
          } catch {
            /* ignore */
          }
        }

        if (protectedEls?.length) outSvg = restoreProtectedColors(outSvg, protectedEls)
        if (bgShift) outSvg = restoreBackgroundColor(outSvg, bgShift.from, bgShift.shade)
        outSvg =
          upsampled > 1
            ? ensureSvgSize(outSvg, pw / upsampled, ph / upsampled, true, pw, ph)
            : ensureSvgSize(outSvg, pw, ph)

        const ms = performance.now() - t0
        setRawSvgBeforeRemap(outSvg)

        if (isPrecision && precMeta && Array.isArray(precMeta.palette)) {
          const merged = precMeta.palette.map((c) => [...c] as [number, number, number])
          for (const tc of effTrans) {
            if (!merged.some((c) => Math.abs(c[0] - tc[0]) <= 6 && Math.abs(c[1] - tc[1]) <= 6 && Math.abs(c[2] - tc[2]) <= 6)) {
              merged.push([...tc])
            }
          }
          setPalette(merged)
          if (Object.keys(effRemap).length) {
            outSvg = applySvgColorRemap(outSvg, effRemap)
          }
        } else {
          setPalette([])
        }

        lastKeyRef.current = key
        commitVectorOutput(outSvg, ms, file.name, dims.w, dims.h)

        const parts: string[] = []
        if (aiUpMeta) parts.push(`AI ×2（${aiUpMeta.backend === 'webgpu' ? 'WebGPU' : 'WASM'}）`)
        if (isPrecision && precMeta) {
          let gTag = ''
          if (precMeta.gradients) {
            const lin = precMeta.linearGradients || 0
            const rad = precMeta.radialGradients || 0
            if (lin && rad) gTag = ` · ${lin}线性+${rad}径向渐变`
            else if (rad) gTag = ` · ${rad}径向渐变`
            else if (lin) gTag = ` · ${lin}线性渐变`
          }
          parts.push(`精绘 ${precMeta.colors} 色${gTag}`)
        }
        parts.push(`${ms.toFixed(0)} ms`)
        if (svgoMs > 0) parts.push(`SVGO ${svgoMs.toFixed(0)} ms`)
        setHint(parts.join(' · '))
        setProg({ active: false, pct: 100, label: `完成 · ${ms.toFixed(0)}ms`, state: 'done' })
      } catch (err) {
        setProg({ active: false, pct: 0, label: '转换失败', state: 'error' })
        onNotice(`转换失败：${err instanceof Error ? err.message : String(err)}`, 'err')
      } finally {
        setBusy(false)
      }
    },
    [
      aiUpscale,
      colorRemap,
      commitVectorOutput,
      customPalette,
      dims.h,
      dims.w,
      engine,
      file,
      imageData,
      onNotice,
      paramValues,
      postOpts,
      preOpts,
      preset,
      svgText,
      svgoOn,
      transparentColors,
    ],
  )

  const handleEngineSwitch = (nextEng: VectorEngineId) => {
    const firstPreset = Object.keys(PRESETS[nextEng])[0]
    setEngine(nextEng)
    setPreset(firstPreset)
    setParamValues(getDefaultParamsForPreset(nextEng, firstPreset))
    lastKeyRef.current = ''
    if (nextEng !== 'precision') {
      loadVendorEngine(nextEng).catch((e) => onNotice(`引擎加载失败：${String(e)}`, 'err'))
    }
  }

  const handlePresetSwitch = (nextPreset: string) => {
    setPreset(nextPreset)
    setParamValues(getDefaultParamsForPreset(engine, nextPreset))
    lastKeyRef.current = ''
  }

  const applyTemplate = (tpl: TemplateDef) => {
    const nextEngine = tpl.engine || 'precision'
    const nextPreset =
      nextEngine === 'precision' ? tpl.precPreset || 'balanced' : tpl.id === 'line' ? 'line' : 'logo'
    const nextParams = getDefaultParamsForPreset(nextEngine, nextPreset)
    if (nextEngine === 'vtracer') {
      Object.assign(nextParams, tpl.params, tpl.adv)
    }
    const nextPre: PreProcessOpts = {
      maxSide: tpl.pre.size,
      denoise: tpl.pre.denoise,
      smooth: tpl.pre.smooth,
      colors: tpl.pre.colors,
      upsample: tpl.pre.upsample ? 'auto' : '0',
    }
    const nextPost: PostProcessOpts = {
      ...postOpts,
      enabled: tpl.post.merge,
      tolerance: tpl.post.tol / 100,
      fragOn: tpl.post.frag,
      minArea: tpl.post.fragTol,
      edgeSmooth: tpl.post.edge || 0,
      fillSnap: tpl.post.fillSnap,
    }
    setEngine(nextEngine)
    setPreset(nextPreset)
    setTemplateId(tpl.id)
    setParamValues(nextParams)
    setPreOpts(nextPre)
    setPostOpts(nextPost)
    lastKeyRef.current = ''
    if (nextEngine !== 'precision') loadVendorEngine(nextEngine).catch(() => {})
    if (imageData) {
      void runVectorize(true, {
        engine: nextEngine,
        preset: nextPreset,
        paramValues: nextParams,
        preOpts: nextPre,
        postOpts: nextPost,
      })
    }
  }

  const loadDemo = async (kind: 'color' | 'line') => {
    const blob = await canvasToBlob(makeDemoCanvas(kind), 'image/png')
    if (blob) {
      await loadFile(new File([blob], kind === 'color' ? 'demo-logo.png' : 'demo-line.png', { type: 'image/png' }))
    }
  }

  const handleCopySvg = async () => {
    if (!svgText) return
    try {
      await navigator.clipboard.writeText(svgText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      onNotice('剪贴板写入被拒绝，请直接下载 SVG', 'err')
    }
  }

  const activePalColor = palEditIdx >= 0 && palEditIdx < palette.length ? palette[palEditIdx] : null
  const activePalBaseHex = activePalColor ? rgbKey(activePalColor) : ''
  const activePalShownHex = activePalBaseHex
    ? (colorRemap[activePalBaseHex] || activePalBaseHex).toLowerCase()
    : '#000000'
  const activePalTrans = activePalColor ? isRgbTrans(activePalColor) : false
  const nonTransCount = palette.filter((c) => !isRgbTrans(c)).length

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void loadFile(f)
        }}
      />

      <section className="sk-stage">
        <div className="sk-stage-head">
          <div className="sk-stage-title-wrap">
            <span className="sk-stage-title">位图 → 矢量</span>
            <span className="sk-stage-hint">{hint}</span>
          </div>
          <div className="sk-btn-row">
            {file && (
              <button type="button" className="sk-btn sk-btn-ghost" onClick={() => fileRef.current?.click()}>
                <RefreshCw size={13} /> 换图
              </button>
            )}
            <button
              type="button"
              className="sk-btn sk-btn-primary"
              disabled={!file || busy}
              onClick={() => void runVectorize(Boolean(svgText))}
            >
              <Play size={13} /> {busy ? '转换中…' : svgText ? '重新转换' : '开始转换'}
            </button>
            {outBlob && file && (
              <>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={() => downloadBlob(outBlob, `${stripExt(file.name)}.svg`)}
                >
                  <Download size={13} /> 下载 SVG
                </button>
                <button type="button" className="sk-btn sk-btn-subtle" onClick={() => void handleCopySvg()}>
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? '已复制' : '复制'}
                </button>
                <button
                  type="button"
                  className="sk-btn sk-btn-subtle"
                  onClick={() =>
                    onSendToTab('icon', new File([svgText], `${stripExt(file.name)}.svg`, { type: 'image/svg+xml' }))
                  }
                >
                  <Send size={13} /> 做图标
                </button>
              </>
            )}
          </div>
        </div>

        {file && (
          <div className="sk-inspect-bar">
            <div className="sk-inspect-group">
              <div className="sk-seg">
                {(
                  [
                    ['side', '并排对比'],
                    ['split', '拉链叠加'],
                    ['vector', '只看矢量'],
                    ['wire', '线框锚点'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    className={`sk-seg-btn${viewMode === m ? ' is-active' : ''}`}
                    disabled={m !== 'side' && !svgUrl}
                    onClick={() => setViewMode(m)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="sk-inspect-group">
              <button type="button" className="sk-btn sk-btn-subtle sk-btn-xs" onClick={() => setZoom((z) => Math.max(0.5, z / 1.35))} aria-label="缩小">
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                className="sk-btn sk-btn-subtle sk-btn-xs"
                onClick={() => {
                  setZoom(1)
                  setPan({ x: 0, y: 0 })
                }}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" className="sk-btn sk-btn-subtle sk-btn-xs" onClick={() => setZoom((z) => Math.min(8, z * 1.35))} aria-label="放大">
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className="sk-btn sk-btn-subtle sk-btn-xs"
                onClick={() => {
                  setZoom(1)
                  setPan({ x: 0, y: 0 })
                }}
                title="重置适应画布"
              >
                <Maximize2 size={12} /> 适应
              </button>
            </div>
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
                <Sparkles size={24} />
              </div>
              <div className="sk-empty-title">点击选择、拖拽或 Ctrl+V 粘贴图片开始矢量化</div>
              <div className="sk-empty-sub">
                自研亚像素共享边界精绘引擎 · 支持线性/径向渐变拟合、可视化调色板改色与 WebGPU AI 2× 高清修复
              </div>
              <div className="sk-empty-actions">
                <button type="button" className="sk-btn sk-btn-primary" onClick={(e) => { e.stopPropagation(); fileRef.current?.click() }}>
                  <Upload size={13} /> 选择图片
                </button>
                <button type="button" className="sk-btn sk-btn-ghost" onClick={(e) => { e.stopPropagation(); void loadDemo('color') }}>
                  彩色图形示例
                </button>
                <button type="button" className="sk-btn sk-btn-ghost" onClick={(e) => { e.stopPropagation(); void loadDemo('line') }}>
                  黑白线稿示例
                </button>
              </div>
            </div>
          ) : (
            <VectorViewport
              mode={viewMode}
              srcUrl={srcUrl}
              svgUrl={svgUrl}
              wireUrl={wireUrl}
              w={dims.w}
              h={dims.h}
              zoom={zoom}
              panX={pan.x}
              panY={pan.y}
              splitPos={splitPos}
              onZoomChange={setZoom}
              onPanChange={(x, y) => setPan({ x, y })}
              onSplitChange={setSplitPos}
            />
          )}
        </div>

        {/* 可视化调色板直改条（精绘引擎专属） */}
        {engine === 'precision' && svgText && palette.length > 0 && (
          <div className="sk-bottom-bar">
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--sk-text-2)', whiteSpace: 'nowrap' }}>
              色板 {nonTransCount} 色
            </span>
            <div className="sk-swatches">
              {palette.map((rgb, idx) => {
                const baseHex = rgbKey(rgb)
                const shown = (colorRemap[baseHex] || baseHex).toUpperCase()
                const trans = isRgbTrans(rgb)
                return (
                  <button
                    key={`${baseHex}-${idx}`}
                    type="button"
                    className={`sk-swatch${palEditIdx === idx ? ' is-active' : ''}${trans ? ' is-trans' : ''}`}
                    style={{ background: shown }}
                    title={`${shown}${trans ? '（已设为透明）' : ' · 点击改色 / 标透明 / 归并'}`}
                    onClick={() => setPalEditIdx((cur) => (cur === idx ? -1 : idx))}
                  />
                )
              })}
            </div>

            {activePalColor && (
              <div className="sk-pal-popover">
                <input
                  type="color"
                  value={activePalShownHex}
                  onChange={(e) => {
                    const nextHex = e.target.value.toLowerCase()
                    const nextRemap = { ...colorRemap, [activePalBaseHex]: nextHex }
                    setColorRemap(nextRemap)
                    if (rawSvgBeforeRemap && file) {
                      const updated = applySvgColorRemap(rawSvgBeforeRemap, nextRemap)
                      commitVectorOutput(updated, 0, file.name, dims.w, dims.h)
                    }
                  }}
                />
                <span style={{ fontFamily: 'var(--sk-mono)', fontSize: 11.5 }}>{activePalShownHex.toUpperCase()}</span>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost sk-btn-xs"
                  onClick={() => {
                    const nextTrans = activePalTrans
                      ? transparentColors.filter(
                          (tc) =>
                            !(
                              Math.abs(tc[0] - activePalColor[0]) <= 6 &&
                              Math.abs(tc[1] - activePalColor[1]) <= 6 &&
                              Math.abs(tc[2] - activePalColor[2]) <= 6
                            ),
                        )
                      : [...transparentColors, [...activePalColor] as [number, number, number]]
                    setTransparentColors(nextTrans)
                    setPalEditIdx(-1)
                    lastKeyRef.current = ''
                    void runVectorize(true, { transparentColors: nextTrans })
                  }}
                >
                  {activePalTrans ? '恢复显示' : '设为透明'}
                </button>
                {nonTransCount > 2 && !activePalTrans && (
                  <button
                    type="button"
                    className="sk-btn sk-btn-ghost sk-btn-xs"
                    onClick={() => {
                      const nextPal = palette
                        .filter((_, j) => j !== palEditIdx)
                        .map((c) => [...c] as [number, number, number])
                      setCustomPalette(nextPal)
                      setPalEditIdx(-1)
                      lastKeyRef.current = ''
                      void runVectorize(true, { customPalette: nextPal })
                    }}
                  >
                    移除并归并
                  </button>
                )}
              </div>
            )}

            {(customPalette || transparentColors.length > 0 || Object.keys(colorRemap).length > 0) && (
              <button
                type="button"
                className="sk-btn sk-btn-subtle sk-btn-xs"
                onClick={() => {
                  setCustomPalette(null)
                  setTransparentColors([])
                  setColorRemap({})
                  setPalEditIdx(-1)
                  lastKeyRef.current = ''
                  void runVectorize(true, { customPalette: null, transparentColors: [], colorRemap: {} })
                }}
              >
                重置色板
              </button>
            )}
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
            {mergeNote && <span className="sk-stat-item" style={{ color: 'var(--sk-text-3)' }}>{mergeNote}</span>}
          </div>
        )}
      </section>

      <aside className="sk-inspector">
        <div className="sk-inspector-tabs">
          {(
            [
              ['tpl', '风格模板'],
              ['params', '引擎参数'],
              ['pipe', '前后处理'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`sk-inspector-tab${inspectorTab === id ? ' is-active' : ''}`}
              onClick={() => setInspectorTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sk-inspector-scroll">
          {inspectorTab === 'tpl' && (
            <>
              {analysis && (
                <div className="sk-callout">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', fontWeight: 600 }}>
                    <span>{TYPE_LABELS[analysis.info.type]}</span>
                    <span style={{ color: 'var(--sk-accent)', fontSize: 11.5 }}>
                      {QUALITY_LABELS[analysis.info.quality]} · {analysis.info.colors} 色
                    </span>
                  </div>
                  <div style={{ color: 'var(--sk-text-2)' }}>
                    {analysis.reco.reason}
                    {analysis.suggestAiUp && !aiUpscale
                      ? ' 原图偏小或有压缩噪点，建议勾选下方「AI 高清修复 ×2」。'
                      : ''}
                  </div>
                  <button
                    type="button"
                    className="sk-btn sk-btn-primary sk-btn-xs"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                      const t = TEMPLATES.find((x) => x.id === analysis.reco.tplId)
                      if (t) applyTemplate(t)
                    }}
                  >
                    一键套用推荐：{TEMPLATES.find((x) => x.id === analysis.reco.tplId)?.name}
                  </button>
                </div>
              )}

              <div className="sk-section">
                <div className="sk-section-head"><span>场景模板（一键联动引擎与参数）</span></div>
                <div className="sk-preset-grid">
                  {TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`sk-preset-card${templateId === tpl.id ? ' is-active' : ''}`}
                      onClick={() => applyTemplate(tpl)}
                    >
                      <span className="sk-preset-name">{tpl.name}</span>
                      <span className="sk-preset-desc">{tpl.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="sk-section">
                <div className="sk-section-head">
                  <span>按需 AI 外挂</span>
                  <span className="sk-nav-badge">{aiUpBadge}</span>
                </div>
                <label className="sk-check-row">
                  <span>AI 高清修复 ×2（救低清/压缩糊图）</span>
                  <input
                    type="checkbox"
                    checked={aiUpscale}
                    onChange={(e) => {
                      setAiUpscale(e.target.checked)
                      lastKeyRef.current = ''
                    }}
                  />
                </label>
                <label className="sk-check-row">
                  <span>SVGO v4 清洁压缩输出</span>
                  <input
                    type="checkbox"
                    checked={svgoOn}
                    onChange={(e) => {
                      setSvgoOn(e.target.checked)
                      lastKeyRef.current = ''
                    }}
                  />
                </label>
              </div>
            </>
          )}

          {inspectorTab === 'params' && (
            <>
              <div className="sk-section">
                <div className="sk-section-head"><span>矢量化引擎</span></div>
                <div className="sk-seg is-block">
                  {(['precision', 'vtracer', 'potrace', 'imagetracer'] as VectorEngineId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`sk-seg-btn${engine === id ? ' is-active' : ''}`}
                      onClick={() => handleEngineSwitch(id)}
                    >
                      {id === 'precision' ? '精绘' : id === 'imagetracer' ? 'IT实验' : ENGINE_LABEL[id]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sk-section">
                <div className="sk-section-head"><span>引擎预设</span></div>
                <div className="sk-preset-grid">
                  {Object.entries(PRESETS[engine]).map(([id, def]) => (
                    <button
                      key={id}
                      type="button"
                      className={`sk-preset-card${preset === id ? ' is-active' : ''}`}
                      onClick={() => handlePresetSwitch(id)}
                    >
                      <span className="sk-preset-name">{def.name}</span>
                      <span className="sk-preset-desc">{def.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="sk-section">
                <div className="sk-section-head"><span>核心参数</span></div>
                {SCHEMA[engine].map((def) => {
                  const val = Number(paramValues[def.key] ?? def.def)
                  return (
                    <div key={def.key} className="sk-field">
                      <div className="sk-field-row">
                        <span className="sk-field-label">{def.label}</span>
                        <span className="sk-field-val">{val}</span>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={def.min}
                        max={def.max}
                        step={def.step}
                        value={val}
                        onChange={(e) => {
                          setParamValues((p) => ({ ...p, [def.key]: parseFloat(e.target.value) }))
                          lastKeyRef.current = ''
                        }}
                      />
                    </div>
                  )
                })}
              </div>

              {ADV[engine].length > 0 && (
                <div className="sk-section">
                  <button
                    type="button"
                    className="sk-section-head"
                    style={{ width: '100%' }}
                    onClick={() => setAdvOpen((o) => !o)}
                  >
                    <span>高级引擎参数</span>
                    {advOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {advOpen &&
                    ADV[engine].map((def) =>
                      def.type === 'select' ? (
                        <div key={def.key} className="sk-field">
                          <span className="sk-field-label">{def.label}</span>
                          <select
                            className="sk-select"
                            value={String(paramValues[def.key] ?? def.options[0][0])}
                            onChange={(e) => {
                              setParamValues((p) => ({ ...p, [def.key]: e.target.value }))
                              lastKeyRef.current = ''
                            }}
                          >
                            {def.options.map(([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div key={def.key} className="sk-field">
                          <div className="sk-field-row">
                            <span className="sk-field-label">{def.label}</span>
                            <span className="sk-field-val">{Number(paramValues[def.key] ?? def.def)}</span>
                          </div>
                          <input
                            type="range"
                            className="sk-range"
                            min={def.min}
                            max={def.max}
                            step={def.step}
                            value={Number(paramValues[def.key] ?? def.def)}
                            onChange={(e) => {
                              setParamValues((p) => ({ ...p, [def.key]: parseFloat(e.target.value) }))
                              lastKeyRef.current = ''
                            }}
                          />
                        </div>
                      ),
                    )}
                </div>
              )}
            </>
          )}

          {inspectorTab === 'pipe' && (
            <>
              <div className="sk-section">
                <div className="sk-section-head"><span>输入预处理</span></div>
                <div className="sk-field">
                  <span className="sk-field-label">转换尺寸上限</span>
                  <select
                    className="sk-select"
                    value={preOpts.maxSide}
                    onChange={(e) => {
                      setPreOpts((p) => ({ ...p, maxSide: Number(e.target.value) }))
                      lastKeyRef.current = ''
                    }}
                  >
                    <option value={1200}>1200 px（快速）</option>
                    <option value={1600}>1600 px（默认推荐）</option>
                    <option value={2400}>2400 px（高细节）</option>
                    <option value={0}>不限制原尺寸</option>
                  </select>
                </div>
                {engine !== 'precision' && (
                  <>
                    <label className="sk-check-row">
                      <span>中值去噪（消除 JPEG 杂点）</span>
                      <input
                        type="checkbox"
                        checked={preOpts.denoise}
                        onChange={(e) => setPreOpts((p) => ({ ...p, denoise: e.target.checked }))}
                      />
                    </label>
                    <div className="sk-field">
                      <span className="sk-field-label">小图自动上采样</span>
                      <select
                        className="sk-select"
                        value={preOpts.upsample}
                        onChange={(e) => setPreOpts((p) => ({ ...p, upsample: e.target.value as PreProcessOpts['upsample'] }))}
                      >
                        <option value="auto">自动（小图 ×2）</option>
                        <option value="0">关闭</option>
                        <option value="2">强制 ×2</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div className="sk-section">
                <div className="sk-section-head"><span>输出后处理</span></div>
                <label className="sk-check-row">
                  <span>自动剥离外部纯白背景</span>
                  <input
                    type="checkbox"
                    checked={postOpts.dropBg}
                    onChange={(e) => {
                      setPostOpts((p) => ({ ...p, dropBg: e.target.checked }))
                      lastKeyRef.current = ''
                    }}
                  />
                </label>
                <label className="sk-check-row">
                  <span>同色微描边防白缝</span>
                  <input
                    type="checkbox"
                    checked={postOpts.strokeComp}
                    onChange={(e) => {
                      setPostOpts((p) => ({ ...p, strokeComp: e.target.checked }))
                      lastKeyRef.current = ''
                    }}
                  />
                </label>
                {engine !== 'precision' && (
                  <>
                    <label className="sk-check-row">
                      <span>同色合并路径（Paper.js）</span>
                      <input
                        type="checkbox"
                        checked={postOpts.enabled}
                        onChange={(e) => setPostOpts((p) => ({ ...p, enabled: e.target.checked }))}
                      />
                    </label>
                    <label className="sk-check-row">
                      <span>近似色归并</span>
                      <input
                        type="checkbox"
                        checked={postOpts.fillSnap}
                        onChange={(e) => setPostOpts((p) => ({ ...p, fillSnap: e.target.checked }))}
                      />
                    </label>
                    <label className="sk-check-row">
                      <span>清除微小碎块</span>
                      <input
                        type="checkbox"
                        checked={postOpts.fragOn}
                        onChange={(e) => setPostOpts((p) => ({ ...p, fragOn: e.target.checked }))}
                      />
                    </label>
                    <div className="sk-field">
                      <div className="sk-field-row">
                        <span className="sk-field-label">边缘平滑</span>
                        <span className="sk-field-val">{EDGE_LABELS[postOpts.edgeSmooth]}</span>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={0}
                        max={3}
                        value={postOpts.edgeSmooth}
                        onChange={(e) => setPostOpts((p) => ({ ...p, edgeSmooth: Number(e.target.value) }))}
                      />
                    </div>
                    {engine === 'vtracer' && (
                      <label className="sk-check-row">
                        <span>重栅格化误差精修（实验）</span>
                        <input
                          type="checkbox"
                          checked={postOpts.refine}
                          onChange={(e) => setPostOpts((p) => ({ ...p, refine: e.target.checked }))}
                        />
                      </label>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  )
}

import { vectorizePrecision } from './core/precision-engine.js'
import type { VectorEngineId } from './types'

type VendorName = 'vtracer' | 'potrace' | 'resvg' | 'svgo' | 'imagetracer'

const ENGINE_TIMEOUT = 20_000

const slots: Record<VendorName, { mod: unknown; loading: Promise<unknown> | null }> = {
  vtracer: { mod: null, loading: null },
  potrace: { mod: null, loading: null },
  resvg: { mod: null, loading: null },
  svgo: { mod: null, loading: null },
  imagetracer: { mod: null, loading: null },
}

function vendorUrl(rel: string): string {
  return new URL(`/vendor/${rel}`, globalThis.location.origin).href
}

function withTimeout<T>(promise: Promise<T>, label: string, ms = ENGINE_TIMEOUT): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} 加载超时（${Math.round(ms / 1000)}s）`)),
        ms,
      )
    }),
  ])
}

export function loadVendorEngine(name: VendorName): Promise<unknown> {
  const slot = slots[name]
  if (slot.mod) return Promise.resolve(slot.mod)
  if (slot.loading) return slot.loading

  slot.loading = (async () => {
    try {
      if (name === 'vtracer') {
        const m = (await import(/* @vite-ignore */ vendorUrl('vtracer.js'))) as Record<string, unknown>
        if (typeof m.initVtracerWasm === 'function') await (m.initVtracerWasm as () => Promise<void>)()
        slot.mod = m
      } else if (name === 'potrace') {
        const m = (await import(/* @vite-ignore */ vendorUrl('potrace.js'))) as Record<string, unknown>
        if (typeof m.init === 'function') await (m.init as () => Promise<void>)()
        slot.mod = m
      } else if (name === 'resvg') {
        const m = (await import(/* @vite-ignore */ vendorUrl('resvg.mjs'))) as {
          initWasm: (resp: Response) => Promise<void>
          Resvg: new (svg: string, opts?: Record<string, unknown>) => {
            render: () => { asPng: () => Uint8Array; width: number; height: number; free?: () => void }
            free?: () => void
          }
        }
        const ac = new AbortController()
        const to = setTimeout(() => ac.abort(), ENGINE_TIMEOUT)
        const resp = await fetch(vendorUrl('resvg_bg.wasm'), { signal: ac.signal }).finally(() =>
          clearTimeout(to),
        )
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        const buf = await resp.arrayBuffer()
        await m.initWasm(new Response(buf, { headers: { 'Content-Type': 'application/wasm' } }))
        slot.mod = m
      } else if (name === 'imagetracer') {
        slot.mod = await import(/* @vite-ignore */ vendorUrl('imagetracer.js'))
      } else if (name === 'svgo') {
        slot.mod = await import(/* @vite-ignore */ vendorUrl('svgo.js'))
      }
      return slot.mod
    } catch (e) {
      slot.loading = null
      throw e
    }
  })()

  return slot.loading
}

async function loadVendorWithTimeout(name: VendorName, label: string): Promise<unknown> {
  try {
    return await withTimeout(loadVendorEngine(name), label)
  } catch (e) {
    slots[name].loading = null
    slots[name].mod = null
    throw e
  }
}

/* 预加载 Paper.js 到全局 window.paper，确保原版 core/merge-paths.js 零改动直接复用 */
let paperLoadPromise: Promise<unknown> | null = null
export function ensurePaperLoaded(): Promise<unknown> {
  const win = window as Window & { paper?: { setup?: (c: HTMLCanvasElement) => void } }
  if (win.paper) return Promise.resolve(win.paper)
  if (paperLoadPromise) return paperLoadPromise

  paperLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      s.remove()
      paperLoadPromise = null
      reject(new Error('Paper.js 加载超时（15s）'))
    }, 15_000)

    s.src = vendorUrl('paper-full.min.js')
    s.onload = () => {
      if (settled) return
      if (!win.paper) {
        settled = true
        clearTimeout(timer)
        paperLoadPromise = null
        reject(new Error('Paper.js 未挂载到全局'))
        return
      }
      settled = true
      clearTimeout(timer)
      try {
        win.paper.setup?.(document.createElement('canvas'))
      } catch {
        /* 已有上下文 */
      }
      resolve(win.paper)
    }
    s.onerror = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      s.remove()
      paperLoadPromise = null
      reject(new Error('Paper.js 加载失败'))
    }
    document.head.appendChild(s)
  })
  return paperLoadPromise
}

/* ---- 纯 JS Web Worker 调度器（精绘亚像素引擎专用，带 1.5s 握手超时自动降级主线程） ---- */
interface WorkerJob {
  resolve: (val: PrecisionResult) => void
  reject: (err: Error) => void
  onProgress?: (pct: number, label: string) => void
}

export interface PrecisionResult {
  svg: string
  colors: number
  chains: number
  upscale: number
  palette?: [number, number, number][] | number[][]
  gradients?: number
  linearGradients?: number
  radialGradients?: number
}

const precWorkerState: {
  worker: Worker | null
  ready: boolean
  failed: boolean
  readyPromise: Promise<Worker | null> | null
  seq: number
  jobs: Map<number, WorkerJob>
} = {
  worker: null,
  ready: false,
  failed: false,
  readyPromise: null,
  seq: 0,
  jobs: new Map(),
}

function disablePrecisionWorker(reason?: string) {
  if (reason) console.warn('精绘 Worker 降级到主线程：', reason)
  precWorkerState.failed = true
  precWorkerState.ready = false
  precWorkerState.readyPromise = null
  if (precWorkerState.worker) {
    try {
      precWorkerState.worker.terminate()
    } catch {
      /* ignore */
    }
    precWorkerState.worker = null
  }
  for (const job of precWorkerState.jobs.values()) {
    job.reject(new Error('__FALLBACK_MAIN__'))
  }
  precWorkerState.jobs.clear()
}

function ensurePrecisionWorker(): Promise<Worker | null> {
  if (precWorkerState.failed || typeof Worker === 'undefined') return Promise.resolve(null)
  if (precWorkerState.worker && precWorkerState.ready) return Promise.resolve(precWorkerState.worker)
  if (precWorkerState.readyPromise) return precWorkerState.readyPromise

  precWorkerState.readyPromise = new Promise((resolve) => {
    let settled = false
    const finish = (w: Worker | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(w)
    }
    const timer = setTimeout(() => {
      disablePrecisionWorker('握手超时（1.5s）')
      finish(null)
    }, 1500)

    try {
      const w = new Worker(new URL('./core/precision-worker.js', import.meta.url), {
        type: 'module',
      })
      precWorkerState.worker = w
      w.onmessage = (e: MessageEvent) => {
        const msg = e.data || {}
        if (msg.type === 'ready') {
          precWorkerState.ready = true
          finish(w)
          return
        }
        const job = precWorkerState.jobs.get(msg.id)
        if (!job) return
        if (msg.type === 'progress') {
          job.onProgress?.(msg.pct, msg.label)
        } else if (msg.type === 'done') {
          precWorkerState.jobs.delete(msg.id)
          job.resolve(msg.result)
        } else if (msg.type === 'error') {
          precWorkerState.jobs.delete(msg.id)
          job.reject(new Error(msg.message || 'Precision worker failed'))
        }
      }
      w.onerror = (err) => {
        disablePrecisionWorker(err?.message || 'Worker 启动异常')
        finish(null)
      }
    } catch (err) {
      disablePrecisionWorker(err instanceof Error ? err.message : String(err))
      finish(null)
    }
  })

  return precWorkerState.readyPromise
}

export async function runPrecisionInWorker(
  rgba: Uint8Array | Uint8ClampedArray,
  w: number,
  h: number,
  options: Record<string, unknown> = {},
): Promise<PrecisionResult> {
  const { onProgress, ...serialOpts } = options as {
    onProgress?: (pct: number, label: string) => void
    [key: string]: unknown
  }
  const worker = await ensurePrecisionWorker()
  if (!worker) {
    return (await vectorizePrecision(rgba, w, h, options)) as unknown as PrecisionResult
  }
  const id = ++precWorkerState.seq
  const copy = new Uint8ClampedArray(rgba)
  try {
    return await new Promise<PrecisionResult>((resolve, reject) => {
      precWorkerState.jobs.set(id, { resolve, reject, onProgress })
      worker.postMessage({ id, buffer: copy.buffer, width: w, height: h, options: serialOpts }, [
        copy.buffer,
      ])
    })
  } catch (err) {
    if (err instanceof Error && err.message === '__FALLBACK_MAIN__') {
      return (await vectorizePrecision(rgba, w, h, options)) as unknown as PrecisionResult
    }
    throw err
  }
}

export async function vectorizeRaster(opts: {
  engine: VectorEngineId
  rgba: Uint8Array | Uint8ClampedArray
  w: number
  h: number
  options: Record<string, unknown>
}): Promise<{ svg: string; meta: PrecisionResult | null }> {
  if (opts.engine === 'precision') {
    const meta = await runPrecisionInWorker(opts.rgba, opts.w, opts.h, opts.options)
    return { svg: meta.svg, meta }
  }
  if (opts.engine === 'imagetracer') {
    const m = (await loadVendorWithTimeout('imagetracer', 'ImageTracer')) as {
      default?: { imagedataToSVG: (img: unknown, o: unknown) => string }
      ImageTracer?: { imagedataToSVG: (img: unknown, o: unknown) => string }
    }
    const IT = m.default || m.ImageTracer
    if (!IT || typeof IT.imagedataToSVG !== 'function') throw new Error('ImageTracer 加载失败')
    const svg = IT.imagedataToSVG(
      { width: opts.w, height: opts.h, data: new Uint8ClampedArray(opts.rgba) },
      opts.options,
    )
    return { svg, meta: null }
  }
  if (opts.engine === 'potrace') {
    const m = (await loadVendorWithTimeout('potrace', 'Potrace')) as {
      potrace: (img: ImageData, o: unknown) => Promise<string>
    }
    const imgData = new ImageData(new Uint8ClampedArray(opts.rgba), opts.w, opts.h)
    const svg = await m.potrace(imgData, opts.options)
    return { svg, meta: null }
  }
  const m = (await loadVendorWithTimeout('vtracer', 'VTracer')) as {
    vectorize_rgba: (rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, o: unknown) => string
  }
  return { svg: m.vectorize_rgba(opts.rgba, opts.w, opts.h, opts.options), meta: null }
}

export async function svgoOptimize(svg: string, config: Record<string, unknown>): Promise<string> {
  const m = (await loadVendorWithTimeout('svgo', 'SVGO')) as {
    optimize: (s: string, c: Record<string, unknown>) => { data?: string }
  }
  const res = m.optimize(svg, config)
  return res?.data ? res.data : svg
}

export async function renderWithResvg(
  svg: string,
  width: number,
  background?: string,
): Promise<{ png: Uint8Array; width: number; height: number }> {
  const m = (await loadVendorWithTimeout('resvg', 'resvg')) as {
    Resvg: new (svg: string, opts?: Record<string, unknown>) => {
      render: () => { asPng: () => Uint8Array; width: number; height: number; free?: () => void }
      free?: () => void
    }
  }
  const o: Record<string, unknown> = { fitTo: { mode: 'width', value: width } }
  if (background && background !== 'transparent') o.background = background
  const inst = new m.Resvg(svg, o)
  let rendered: { asPng: () => Uint8Array; width: number; height: number; free?: () => void } | null = null
  try {
    rendered = inst.render()
    return { png: new Uint8Array(rendered.asPng()), width: rendered.width, height: rendered.height }
  } finally {
    rendered?.free?.()
    inst.free?.()
  }
}

export async function renderRgbaWithResvg(
  svg: string,
  width: number,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const { png, width: w, height: h } = await renderWithResvg(svg, width)
  const bmp = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }))
  try {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    return { data: ctx.getImageData(0, 0, w, h).data, width: w, height: h }
  } finally {
    bmp.close?.()
  }
}

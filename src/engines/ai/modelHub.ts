/**
 * 全站统一按需外挂 AI 模型中心（首屏 0 字节下载，共享自建 Cloudflare R2 与浏览器 Cache Storage）。
 * 统一纳管（全部归属自建 vectorkit-models R2 桶，支持多源自动降级）：
 *  1) AI 2× 超分去噪（2.30 MB · WebGPU 优先 / WASM 回退）
 *  2) IS-Net 复杂背景抠图（42.4 MB · WASM SIMD，矢量/图标/图片批处理三处共用）
 *  3) LaMa 精细消除（198 MB · 多核 WASM SIMD，自建 R2 首选 + HF 镜像/官方双兜底）
 *  4) DeepFilterNet3 人声降噪（32.6 MB · WASM SIMD · 48kHz 全频带播客级降噪）
 *  5) UVR MDX-Net 人声/伴奏分离（63.7 MB · WebGPU/WASM SIMD，高质量干声与纯伴奏提取）
 */

import { clearAllAiCaches } from './ai-runtime.js'

export type AiModelId = 'upscale' | 'matte' | 'lama' | 'denoise' | 'vocal-sep'

export interface AiModelDescriptor {
  id: AiModelId
  name: string
  sizeLabel: string
  bytesEstimate: number
  license: string
  backendHint: string
  scope: string
  cacheName: string
  cacheUrl: string
  downloadUrl: string
  fallbackUrls?: readonly string[]
  contentType: string
}

export interface AiModelStatus {
  id: AiModelId
  cached: boolean
  cachedBytes: number
}

export const AI_R2_VECTOR_ROOT = 'https://pub-fd9dfde9afe14a91be8d1ec991954f07.r2.dev/'
export const AI_R2_ERASER_BASE = `${AI_R2_VECTOR_ROOT}ai-eraser/v1`
export const AI_CACHE_CHANGED_EVENT = 'studio:ai-cache-changed'
export const AI_CACHE_CHANNEL_NAME = 'ri1035-studio-ai-cache'

export const AI_LAMA_SOURCES = [
  { id: 'r2', label: '自建 R2', url: `${AI_R2_ERASER_BASE}/lama_fp32.onnx` },
  {
    id: 'hfm',
    label: 'HF 镜像',
    url: 'https://hf-mirror.com/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
  },
  {
    id: 'hf',
    label: 'HuggingFace',
    url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
  },
] as const

/** 通知当前页与跨 Worker 监听器：AI 模型缓存状态已变更 */
export function notifyAiCacheChanged(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(AI_CACHE_CHANGED_EVENT))
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AI_CACHE_CHANNEL_NAME)
      ch.postMessage({ ts: Date.now() })
      ch.close()
    }
  } catch {
    /* ignore */
  }
}

/** 订阅 AI 模型缓存状态变更（同时监听本窗口事件与独立 Worker 广播） */
export function subscribeAiCacheChanged(listener: () => void): () => void {
  const onEvt = () => listener()
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener(AI_CACHE_CHANGED_EVENT, onEvt)
  }
  let ch: BroadcastChannel | null = null
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(AI_CACHE_CHANNEL_NAME)
      ch.onmessage = onEvt
    }
  } catch {
    ch = null
  }
  return () => {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener(AI_CACHE_CHANGED_EVENT, onEvt)
    }
    try {
      ch?.close()
    } catch {
      /* ignore */
    }
  }
}

export const AI_MODELS: readonly AiModelDescriptor[] = [
  {
    id: 'upscale',
    name: 'AI 2× 高清修复',
    sizeLabel: '2.3 MB',
    bytesEstimate: 2_300_000,
    license: 'CC-BY-4.0',
    backendHint: 'WebGPU 优先 · WASM SIMD 自动回退',
    scope: '矢量转换 · 图标生成',
    cacheName: 'vk-ai-models-v1',
    cacheUrl: `${AI_R2_VECTOR_ROOT}ai-upscale/v1/2xNomosUni_compact_otf_medium.onnx`,
    downloadUrl: `${AI_R2_VECTOR_ROOT}ai-upscale/v1/2xNomosUni_compact_otf_medium.onnx`,
    contentType: 'application/octet-stream',
  },
  {
    id: 'matte',
    name: 'IS-Net 复杂背景抠图',
    sizeLabel: '42.4 MB',
    bytesEstimate: 42_400_000,
    license: 'Apache-2.0',
    backendHint: 'ONNX Runtime 1.22 · WASM SIMD',
    scope: '矢量去背景 · 图标生成 · 图片批量抠图',
    cacheName: 'vk-ai-models-v1',
    cacheUrl: `${AI_R2_VECTOR_ROOT}ai-matte/v1/isnet-general-use-q8.onnx`,
    downloadUrl: `${AI_R2_VECTOR_ROOT}ai-matte/v1/isnet-general-use-q8.onnx`,
    contentType: 'application/octet-stream',
  },
  {
    id: 'lama',
    name: 'LaMa 精细消除',
    sizeLabel: '198 MB',
    bytesEstimate: 208_044_816,
    license: 'Apache-2.0',
    backendHint: 'ONNX Runtime 1.22 · 多核 WASM SIMD（隔离 Worker）',
    scope: '框选消除（默认 PatchMatch 零下载）',
    cacheName: 'koka-eraser-model-v1',
    cacheUrl: '/__model__/lama_fp32.onnx',
    downloadUrl: AI_LAMA_SOURCES[0].url,
    fallbackUrls: [AI_LAMA_SOURCES[1].url, AI_LAMA_SOURCES[2].url],
    contentType: 'application/octet-stream',
  },
  {
    id: 'denoise',
    name: 'DeepFilterNet3 人声降噪',
    sizeLabel: '32.6 MB',
    bytesEstimate: 34_135_648,
    license: 'MIT / Apache-2.0',
    backendHint: 'Rust WASM SIMD · 48kHz 全频带',
    scope: '音频降噪增强（默认频谱降噪零下载）',
    cacheName: 'vk-ai-models-v1',
    cacheUrl: `${AI_R2_VECTOR_ROOT}ai-audio/v1/deepfilternet3-simd.wasm`,
    downloadUrl: `${AI_R2_VECTOR_ROOT}ai-audio/v1/deepfilternet3-simd.wasm`,
    contentType: 'application/wasm',
  },
  {
    id: 'vocal-sep',
    name: 'UVR MDX-Net 人声伴奏分离',
    sizeLabel: '63.7 MB',
    bytesEstimate: 66_759_214,
    license: 'MIT',
    backendHint: 'ONNX Runtime 1.22 · WebGPU 优先 / WASM 回退',
    scope: '音频提取与分离（提取纯净人声 & 纯伴奏）',
    cacheName: 'vk-ai-models-v1',
    cacheUrl: `${AI_R2_VECTOR_ROOT}ai-audio/v1/Kim_Vocal_2.onnx`,
    downloadUrl: `${AI_R2_VECTOR_ROOT}ai-audio/v1/Kim_Vocal_2.onnx`,
    contentType: 'application/octet-stream',
  },
] as const

export async function probeWebGpu(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown> }
    }
    if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') return false
    const adapter = await nav.gpu.requestAdapter()
    return Boolean(adapter)
  } catch {
    return false
  }
}

export async function inspectAllAiModels(): Promise<AiModelStatus[]> {
  if (typeof caches === 'undefined') {
    return AI_MODELS.map((m) => ({ id: m.id, cached: false, cachedBytes: 0 }))
  }
  return Promise.all(
    AI_MODELS.map(async (m) => {
      try {
        const cache = await caches.open(m.cacheName)
        const hit = await cache.match(m.cacheUrl)
        if (!hit) return { id: m.id, cached: false, cachedBytes: 0 }
        const cl = Number(hit.headers.get('content-length') || 0)
        const size = cl || (await hit.clone().arrayBuffer()).byteLength
        return { id: m.id, cached: size > 1000, cachedBytes: size }
      } catch {
        return { id: m.id, cached: false, cachedBytes: 0 }
      }
    }),
  )
}

export async function clearSingleAiModel(id: AiModelId): Promise<void> {
  const desc = AI_MODELS.find((m) => m.id === id)
  if (!desc || typeof caches === 'undefined') return
  try {
    const cache = await caches.open(desc.cacheName)
    await cache.delete(desc.cacheUrl)
    notifyAiCacheChanged()
  } catch {
    /* ignore */
  }
}

export async function clearAllStudioAiCaches(): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    await clearAllAiCaches()
  } catch {
    /* ignore */
  }
  for (const name of new Set(AI_MODELS.map((m) => m.cacheName))) {
    try {
      await caches.delete(name)
    } catch {
      /* ignore */
    }
  }
  notifyAiCacheChanged()
}

async function fetchModelBytesWithProgress(
  url: string,
  bytesEstimate: number,
  onProgress?: (pct: number, loaded: number, total: number) => void,
): Promise<Uint8Array> {
  const resp = await fetch(url, { mode: 'cors', credentials: 'omit' })
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  const total = Number(resp.headers.get('content-length')) || bytesEstimate
  let bytes: Uint8Array
  if (resp.body && typeof resp.body.getReader === 'function') {
    const reader = resp.body.getReader()
    const chunks: Uint8Array[] = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.byteLength
      onProgress?.(Math.min(99, Math.round((loaded / Math.max(1, total)) * 100)), loaded, total)
    }
    bytes = new Uint8Array(loaded)
    let off = 0
    for (const c of chunks) {
      bytes.set(c, off)
      off += c.byteLength
    }
  } else {
    bytes = new Uint8Array(await resp.arrayBuffer())
    onProgress?.(99, bytes.byteLength, bytes.byteLength)
  }
  if (bytes.byteLength <= 1000) {
    throw new Error(`返回内容异常过小（${bytes.byteLength} B）`)
  }
  return bytes
}

export async function prefetchAiModel(
  id: AiModelId,
  onProgress?: (pct: number, loaded: number, total: number) => void,
): Promise<void> {
  const desc = AI_MODELS.find((m) => m.id === id)
  if (!desc) throw new Error(`未知模型：${id}`)
  const urls = [desc.downloadUrl, ...(desc.fallbackUrls ?? [])]
  const errors: string[] = []
  let bytes: Uint8Array | null = null

  for (const url of urls) {
    try {
      bytes = await fetchModelBytesWithProgress(url, desc.bytesEstimate, onProgress)
      break
    } catch (err) {
      errors.push(`${new URL(url).hostname}(${err instanceof Error ? err.message : String(err)})`)
    }
  }

  if (!bytes) {
    throw new Error(`模型拉取失败：${errors.join('；')}`)
  }

  if (typeof caches !== 'undefined') {
    const cache = await caches.open(desc.cacheName)
    const copy = new Uint8Array(bytes)
    await cache.put(
      desc.cacheUrl,
      new Response(copy.buffer, {
        status: 200,
        headers: {
          'Content-Type': desc.contentType,
          'Content-Length': String(copy.byteLength),
        },
      }),
    )
    notifyAiCacheChanged()
  }
  onProgress?.(100, bytes.byteLength, bytes.byteLength)
}

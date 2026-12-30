export interface OrtTensorLike {
  data: Float32Array
  dims: readonly number[]
}

export interface OrtSessionLike {
  inputNames: readonly string[]
  outputNames: readonly string[]
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensorLike>>
  release?: () => Promise<void>
}

export interface OrtLike {
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown
  InferenceSession: {
    create(bytes: Uint8Array, opts?: Record<string, unknown>): Promise<OrtSessionLike>
  }
}

export const AI_R2_ROOT: string
export const AI_RUNTIME_BASE: string
export const AI_ORT_WEBGPU_URL: string
export const AI_ORT_WASM_URL: string
export const AI_MODEL_CACHE_NAME: string
export const AI_CACHE_EVENT_NAME: string
export const AI_CACHE_CHANNEL_NAME: string

export function notifyAiCacheChanged(): void
export function registerAiSessionReset(fn: () => void | Promise<void>): void
export function detectWebGpuSupport(): Promise<boolean>
export function loadOrtRuntime(opts?: {
  preferWebGpu?: boolean
  onProgress?: (pct: number, label: string) => void
}): Promise<{ ort: OrtLike; hasWebGpu: boolean }>
export function createOrtSession(
  ort: OrtLike,
  modelBytes: Uint8Array,
  opts?: { preferWebGpu?: boolean; hasWebGpu?: boolean; graphOptimizationLevel?: string },
): Promise<{ session: OrtSessionLike; backend: 'webgpu' | 'wasm' }>
export function isModelUrlCached(url: string): Promise<boolean>
export function clearAllAiCaches(): Promise<void>
export function fetchCachedBytes(
  url: string,
  contentType?: string,
  onBytes?: (loaded: number, total: number, fromCache: boolean) => void,
): Promise<{ bytes: Uint8Array; fromCache: boolean }>

declare module './ai-runtime.js' {
  export const AI_R2_ROOT: string
  export const AI_MODEL_CACHE_NAME: string
  export function detectWebGpuSupport(): Promise<boolean>
  export function clearAllAiCaches(): Promise<void>
  export function isModelUrlCached(url: string): Promise<boolean>
}

declare module './ai-upscale.js' {
  export const AI_UPSCALE_MODEL_URL: string
  export function isAiUpscaleCached(): Promise<boolean>
  export function shouldRecommendAiUpscale(
    w: number,
    h: number,
    fileBytes?: number,
    fileName?: string,
  ): boolean
  export function upscaleImageAi(
    imageData: ImageData,
    opts?: { onProgress?: (pct: number, label: string) => void },
  ): Promise<{ imageData: ImageData; backend: string; ms: number; fromCache?: boolean }>
}

declare module './ai-matte.js' {
  export const AI_MATTE_MODEL_URL: string
  export function isAiModelCached(): Promise<boolean>
  export function clearAiModelCache(): Promise<void>
  export function removeBackgroundAi(
    imageData: ImageData,
    opts?: { onProgress?: (pct: number, label: string) => void },
  ): Promise<{ imageData: ImageData; fromCache: boolean; ms?: number }>
}

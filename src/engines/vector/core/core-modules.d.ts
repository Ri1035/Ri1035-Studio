declare module './precision-engine.js' {
  export function vectorizePrecision(
    rgba: Uint8Array | Uint8ClampedArray,
    w: number,
    h: number,
    options?: Record<string, unknown>,
  ): Promise<{
    svg: string
    colors: number
    chains: number
    upscale: number
    palette?: [number, number, number][]
    gradients?: number
    linearGradients?: number
    radialGradients?: number
  }>
}

declare module './matte.js' {
  export function detectBackgroundColor(imageData: ImageData): [number, number, number]
  export function removeSolidBackground(
    imageData: ImageData,
    opts?: Record<string, unknown>,
  ): { imageData: ImageData; key: [number, number, number] }
  export function opaqueRatio(imageData: ImageData): number
  export function protectInteriorFromMatte(
    srcRgba: Uint8ClampedArray,
    dstRgba: Uint8ClampedArray,
    w: number,
    h: number,
    band?: number,
  ): void
}

declare module './preprocess.js' {
  export function preprocess(
    imageData: ImageData,
    opts?: Record<string, unknown>,
  ): {
    imageData: ImageData
    stats: {
      width: number
      height: number
      upsampled?: number
      bgShift?: { from: string; shade: string } | null
      protectedElements?: unknown[] | null
      colorCount?: number
    }
  }
}

declare module './merge-paths.js' {
  export function mergeSameColorPaths(
    svgText: string,
    opts?: Record<string, unknown>,
  ): Promise<{
    svg: string
    stats?: {
      beforeShapes: number
      afterShapes: number
      mergeGroupsDone?: number
      droppedFragments?: number
      anchorsPruned?: number
      colorCount: number
      colors: string[]
    }
    warnings: string[]
  }>
  export function unifyEqualRadiiInSvg(
    svgText: string,
    opts?: Record<string, unknown>,
  ): { svg: string; unified: number }
  export function snapAdjacentBoundaries(
    svgText: string,
    opts?: Record<string, unknown>,
  ): { svg: string; snapped: number }
}

declare module './svg-enhance.js' {
  export function snapFillColors(
    svgText: string,
    opts?: Record<string, unknown>,
  ): { svg: string; changed: boolean }
  export function dropBackgroundLayer(
    svgText: string,
    opts?: Record<string, unknown>,
  ): { svg: string; dropped: boolean }
  export function addStrokeCompensation(
    svgText: string,
    opts?: Record<string, unknown>,
  ): { svg: string; stroked: boolean }
}

declare module './svg-compat.js' {
  export function restoreBackgroundColor(svgText: string, from: string, shade: string): string
  export function restoreProtectedColors(svgText: string, protectedEls: unknown[]): string
}

declare module './refine.js' {
  export function refineByRaster(
    svgText: string,
    target: ImageData,
    opts: Record<string, unknown>,
  ): Promise<{
    svg: string
    improved: boolean
    mseBefore: number
    mseAfter: number
    accepted: number
    renders: number
    ms: number
  }>
}

declare module './icon-studio.js' {
  export const ICO_SIZES: number[]
  export const ICNS_SIZES: number[]
  export const ZIP_PNG_SIZES: number[]
  export function rgbArrToHex(rgb: number[]): string
  export function findSubjectBounds(
    rgba: Uint8ClampedArray,
    w: number,
    h: number,
    opts?: Record<string, unknown>,
  ): Record<string, unknown>
  export function prepareIconWorkImage(
    imageData: ImageData,
    opts?: Record<string, unknown>,
  ): {
    workCanvas: HTMLCanvasElement
    workData: ImageData
    bounds: Record<string, unknown>
    bgMode: string
    borderColor: [number, number, number]
    detectedKey: [number, number, number]
    hadSourceAlpha: boolean
    usedAi?: boolean
    aiFromCache?: boolean
    usedAiUpscale?: boolean
    aiUpscaleBackend?: string
  }
  export function renderSquareIconFromPrepared(
    prepared: Record<string, unknown>,
    size: number,
    opts?: Record<string, unknown>,
  ): { canvas: HTMLCanvasElement }
  export function buildIcoBlob(frames: { size: number; bytes: Uint8Array }[]): Blob
  export function buildIcnsBlob(frames: { size: number; bytes: Uint8Array }[]): Blob
  export function buildSquareSvg(
    rawSvg: string,
    refW: number,
    refH: number,
    bounds: Record<string, unknown>,
    opts?: Record<string, unknown>,
  ): { svg: string }
  export function buildZipBlob(entries: { name: string; bytes: Uint8Array | string }[]): Blob
  export function buildIconManifestJson(baseName: string, sizes: number[]): string
}

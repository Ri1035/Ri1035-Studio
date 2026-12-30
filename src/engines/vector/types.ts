export type VectorSubTab = 'r2v' | 'v2r' | 'matte' | 'opt' | 'icon'

export type VectorEngineId = 'precision' | 'vtracer' | 'potrace' | 'imagetracer'

export type R2vViewMode = 'side' | 'split' | 'vector' | 'wire'

export type IconBgMode = 'remove' | 'ai' | 'keep'
export type IconFitMode = 'crop' | 'contain'
export type IconBackdrop = 'checker' | 'light' | 'dark'
export type IconViewMode = 'png' | 'svg' | 'wire' | 'scene'
export type IconCornerShape = 'round' | 'squircle'

export interface PreProcessOpts {
  maxSide: number
  denoise: boolean
  smooth: number
  colors: number
  upsample: 'auto' | '0' | '2'
}

export interface PostProcessOpts {
  enabled: boolean
  tolerance: number // 0.01..2.00
  fragOn: boolean
  minArea: number
  edgeSmooth: number // 0..3
  refine: boolean
  fillSnap: boolean
  dropBg: boolean
  strokeComp: boolean
}

export interface MatteOpts {
  engine: 'solid' | 'ai'
  keyMode: 'auto' | 'pick'
  keyHex: string
  tolerance: number
  softness: number
  erode: number
  feather: number
  despill: number // 0..100
  despeckle: number
  keepInner: boolean
  format: 'image/png' | 'image/webp'
  bg: 'transparent' | '#FFFFFF' | '#000000' | 'checker' | 'custom'
  bgColor: string
}

export interface IconOpts {
  bgMode: IconBgMode
  fitMode: IconFitMode
  paddingPct: number
  size: number
  sizePreset: string
  customSize: number
  plateBgSel: 'transparent' | '#FFFFFF' | '#18181B' | 'custom'
  plateColor: string
  colorMode: 'color' | 'mono-dark' | 'mono-light' | 'currentColor'
  radiusPct: number
  cornerShape: IconCornerShape
  cornerSmoothing: number
  tolerance: number
  softness: number
  erode: number
  feather: number
  despill: number // 0..100
  despeckle: number
  keepInnerWhite: boolean
  forceMatte: boolean
  aiUpscale: boolean
}

export interface ProgressState {
  active: boolean
  pct: number
  label: string
  state: 'idle' | 'running' | 'done' | 'error'
}

export interface StatEntry {
  label: string
  value: string
  unit?: string
}

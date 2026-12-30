import type { VectorEngineId } from './types'

export interface PresetDef {
  name: string
  desc: string
  opts: Record<string, number | string | boolean>
}

export interface SliderSchema {
  key: string
  label: string
  min: number
  max: number
  step: number
  def: number
}

export type AdvSchema =
  | {
      key: string
      label: string
      type: 'select'
      options: [string, string][]
    }
  | {
      key: string
      label: string
      type: 'range'
      min: number
      max: number
      step: number
      def: number
    }

export interface TemplateDef {
  id: string
  name: string
  desc: string
  engine: VectorEngineId
  precPreset: string
  params: Record<string, number>
  adv: { clustering: string; hierarchical: string }
  pre: { size: number; denoise: boolean; smooth: number; colors: number; upsample: boolean }
  post: {
    merge: boolean
    tol: number
    frag: boolean
    fragTol: number
    edge?: number
    fillSnap: boolean
  }
}

export const ENGINE_LABEL: Record<VectorEngineId, string> = {
  precision: '精绘亚像素',
  vtracer: 'VTracer',
  potrace: 'Potrace',
  imagetracer: 'ImageTracer',
}

export const EDGE_LABELS = ['关闭', '轻度', '标准', '强化']

export const TYPE_LABELS: Record<string, string> = {
  photo: '照片 / 连续色调图像',
  blend: '带融合边缘的图标（抗锯齿）',
  flat: '色块分明的图标（无融合）',
  line: '黑白线条 / 印章图形',
}

export const QUALITY_LABELS: Record<string, string> = {
  low: '分辨率偏低',
  mid: '分辨率中等',
  high: '分辨率充足',
}

/* 与 KOKA-SVG v10.4 逐项精确对齐的预设基线，不得随意回退 */
export const PRESETS: Record<VectorEngineId, Record<string, PresetDef>> = {
  precision: {
    balanced: {
      name: '默认均衡',
      desc: '抗锯齿解混 · 亚像素共享边界',
      opts: {
        kind: 'art_blended',
        quality: 'medium',
        layout: 'cutout',
        numColors: 0,
        toleranceScale: 1.0,
        smoothing: 1.0,
        cornerAngle: 120,
        minArea: 0,
        aaRejection: 'moderate',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 1,
      },
    },
    cartoon: {
      name: '卡通插画',
      desc: '保护浅色云朵、高光与小按钮',
      opts: {
        kind: 'art_blended',
        quality: 'high',
        layout: 'cutout',
        numColors: 0,
        toleranceScale: 0.9,
        smoothing: 1.0,
        cornerAngle: 120,
        minArea: 0,
        aaRejection: 'moderate',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 1,
      },
    },
    minimal: {
      name: '极简少节点',
      desc: '极致压缩节点 · 轮廓更圆润',
      opts: {
        kind: 'art_blended',
        quality: 'low',
        layout: 'cutout',
        numColors: 0,
        toleranceScale: 1.35,
        smoothing: 1.3,
        cornerAngle: 115,
        minArea: 0,
        aaRejection: 'aggressive',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 1,
      },
    },
    detail: {
      name: '高保真细节',
      desc: '保留细微高光、渐变与丰富层次',
      opts: {
        kind: 'art_blended',
        quality: 'high',
        layout: 'cutout',
        numColors: 0,
        toleranceScale: 0.85,
        smoothing: 0.85,
        cornerAngle: 125,
        minArea: 0,
        aaRejection: 'moderate',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 1,
      },
    },
    stacked: {
      name: '分层叠加',
      desc: '完整色块叠层 · 拖拽不露白缝',
      opts: {
        kind: 'art_blended',
        quality: 'medium',
        layout: 'stacked',
        numColors: 0,
        toleranceScale: 1.0,
        smoothing: 1.0,
        cornerAngle: 120,
        minArea: 0,
        aaRejection: 'moderate',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 1,
      },
    },
    flat: {
      name: '硬边扁平',
      desc: '无抗锯齿像素图与纯平图标',
      opts: {
        kind: 'art_flat',
        quality: 'medium',
        layout: 'cutout',
        numColors: 0,
        toleranceScale: 1.0,
        smoothing: 1.0,
        cornerAngle: 120,
        minArea: 0,
        aaRejection: 'none',
        cleanLines: 1,
        fitCircles: 1,
        fitGradients: 0,
      },
    },
  },
  imagetracer: {
    std: {
      name: '标准（16色）',
      desc: '节点极多 · 体积大（实验）',
      opts: { numberofcolors: 16, ltres: 1, qtres: 1, pathomit: 8 },
    },
    detail: {
      name: '高细节（32色）',
      desc: '最保真 · 体积可达数十 MB',
      opts: { numberofcolors: 32, ltres: 0.5, qtres: 0.5, pathomit: 2 },
    },
    lean: {
      name: '少节点（12色）',
      desc: '体积优先 · 细节让步',
      opts: { numberofcolors: 12, ltres: 2, qtres: 2, pathomit: 64 },
    },
    blur: {
      name: '选择性模糊',
      desc: '按对比度去噪（blurdelta）',
      opts: { numberofcolors: 16, ltres: 1, qtres: 1, pathomit: 8, blurradius: 2, blurdelta: 30 },
    },
  },
  vtracer: {
    logo: {
      name: 'Logo 图标',
      desc: '默认均衡 · 细节与节点兼顾',
      opts: {
        clustering: 'color-cluster',
        hierarchical: 'cutout',
        filterSpeckle: 8,
        simplify: 1,
        colorPrecision: 8,
        layerDifference: 16,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        mode: 'spline',
        pathPrecision: 1,
      },
    },
    detail: {
      name: '高细节',
      desc: '保留高光与细小结构',
      opts: {
        clustering: 'color-cluster',
        hierarchical: 'cutout',
        filterSpeckle: 4,
        simplify: 0,
        colorPrecision: 8,
        layerDifference: 16,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        mode: 'spline',
        pathPrecision: 2,
      },
    },
    photo: {
      name: '照片',
      desc: '连续色调 · 保留色彩过渡',
      opts: {
        preset: 'photo',
        hierarchical: 'cutout',
        filterSpeckle: 4,
        simplify: 1,
        colorPrecision: 8,
        layerDifference: 16,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        mode: 'spline',
        pathPrecision: 1,
      },
    },
    line: {
      name: '线稿 / 签名',
      desc: '黑白线条与轮廓',
      opts: {
        clustering: 'bw',
        adaptive: true,
        hierarchical: 'stacked',
        filterSpeckle: 2,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        mode: 'spline',
        pathPrecision: 2,
      },
    },
    poster: {
      name: '海报扁平',
      desc: '自动减色 · 体积更精简',
      opts: {
        preset: 'poster',
        maxColors: 12,
        hierarchical: 'stacked',
        simplify: 1.5,
        optimize: 2,
        filterSpeckle: 4,
        colorPrecision: 8,
        layerDifference: 16,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        mode: 'spline',
        pathPrecision: 2,
      },
    },
    pixel: {
      name: '像素画',
      desc: '保留硬边方格',
      opts: {
        clustering: 'color-cluster',
        hierarchical: 'stacked',
        mode: 'pixel',
        filterSpeckle: 0,
        colorPrecision: 8,
        maxIterations: 0,
        pathPrecision: 0,
      },
    },
    vmde: {
      name: '最高保真',
      desc: '保留更多细微层次',
      opts: {
        clustering: 'color-cluster',
        hierarchical: 'cutout',
        mode: 'spline',
        filterSpeckle: 6,
        simplify: 1,
        colorPrecision: 8,
        layerDifference: 16,
        cornerThreshold: 60,
        lengthThreshold: 4,
        maxIterations: 10,
        pathPrecision: 1,
      },
    },
  },
  potrace: {
    sharp: {
      name: '锐利线条',
      desc: '拐角保留，几何图形',
      opts: { turdsize: 2, alphamax: 0, opticurve: 1, opttolerance: 0.2, extractcolors: 0, turnpolicy: 4 },
    },
    smooth: {
      name: '圆润曲线',
      desc: '平滑，适合手绘',
      opts: { turdsize: 4, alphamax: 1.334, opticurve: 1, opttolerance: 0.4, extractcolors: 0, turnpolicy: 4 },
    },
    clean: {
      name: '强去噪',
      desc: '忽略零碎斑点',
      opts: { turdsize: 16, alphamax: 1, opticurve: 1, opttolerance: 0.3, extractcolors: 0, turnpolicy: 4 },
    },
    poster: {
      name: '海报分层',
      desc: '多色调分色输出',
      opts: {
        turdsize: 2,
        alphamax: 1,
        opticurve: 1,
        opttolerance: 0.2,
        extractcolors: 1,
        posterizelevel: 8,
        posterizationalgorithm: 1,
        turnpolicy: 4,
      },
    },
  },
}

export const SCHEMA: Record<VectorEngineId, SliderSchema[]> = {
  precision: [
    { key: 'numColors', label: '最大色数（0 自动）', min: 0, max: 64, step: 1, def: 0 },
    { key: 'toleranceScale', label: '曲线宽松度（越大节点越少）', min: 0.4, max: 3.0, step: 0.1, def: 1.0 },
    { key: 'smoothing', label: '轮廓平滑度', min: 0, max: 2.5, step: 0.1, def: 1.0 },
    { key: 'cornerAngle', label: '锐角保留阈值（°）', min: 60, max: 165, step: 5, def: 120 },
    { key: 'minArea', label: '忽略碎块面积（0 自动）', min: 0, max: 80, step: 2, def: 0 },
  ],
  vtracer: [
    { key: 'filterSpeckle', label: '去噪强度（越小越细）', min: 0, max: 32, step: 1, def: 8 },
    { key: 'layerDifference', label: '色层差异（越大越少）', min: 0, max: 64, step: 1, def: 16 },
    { key: 'maxColors', label: '最大色数（0 不限）', min: 0, max: 64, step: 1, def: 0 },
    { key: 'cornerThreshold', label: '拐角阈值', min: 0, max: 180, step: 1, def: 60 },
    { key: 'lengthThreshold', label: '细节保留度', min: 0, max: 20, step: 1, def: 4 },
  ],
  imagetracer: [
    { key: 'numberofcolors', label: '颜色数（越少越省）', min: 2, max: 64, step: 1, def: 16 },
    { key: 'pathomit', label: '丢弃短路径（去噪）', min: 0, max: 128, step: 1, def: 8 },
    { key: 'ltres', label: '直线拟合容差', min: 0.1, max: 4, step: 0.1, def: 1 },
    { key: 'qtres', label: '曲线拟合容差', min: 0.1, max: 4, step: 0.1, def: 1 },
  ],
  potrace: [
    { key: 'turdsize', label: '去噪（忽略斑点）', min: 0, max: 32, step: 1, def: 2 },
    { key: 'alphamax', label: '拐角平滑', min: 0, max: 1.334, step: 0.001, def: 1 },
    { key: 'opttolerance', label: '曲线容差', min: 0, max: 1, step: 0.01, def: 0.2 },
    { key: 'posterizelevel', label: '色调分层数', min: 1, max: 16, step: 1, def: 8 },
  ],
}

export const ADV: Record<VectorEngineId, AdvSchema[]> = {
  precision: [
    {
      key: 'kind',
      label: '图像类型',
      type: 'select',
      options: [
        ['art_blended', '抗锯齿图标 / 插画'],
        ['art_flat', '像素硬边 / 平涂'],
        ['photo', '连续色调 / 渐变'],
      ],
    },
    {
      key: 'quality',
      label: '精细档位',
      type: 'select',
      options: [
        ['medium', '均衡（推荐）'],
        ['high', '高细节保高光'],
        ['low', '极简少节点'],
      ],
    },
    {
      key: 'layout',
      label: '层级模式',
      type: 'select',
      options: [
        ['cutout', '无缝共享边界（紧凑）'],
        ['stacked', '完整叠层（易拖拽编辑）'],
      ],
    },
    {
      key: 'aaRejection',
      label: '抗锯齿去灰边',
      type: 'select',
      options: [
        ['moderate', '标准（推荐）'],
        ['aggressive', '强力去灰边'],
        ['none', '关闭'],
      ],
    },
    { key: 'cleanLines', label: '直边与圆角还原', type: 'select', options: [['1', '开启'], ['0', '关闭']] },
    { key: 'fitCircles', label: '正圆/椭圆图元还原', type: 'select', options: [['1', '开启'], ['0', '关闭']] },
    { key: 'fitGradients', label: '微渐变拟合', type: 'select', options: [['1', '自动识别'], ['0', '纯平色块']] },
  ],
  imagetracer: [],
  vtracer: [
    {
      key: 'clustering',
      label: '分区算法',
      type: 'select',
      options: [
        ['color-cluster', '色彩聚类（通用）'],
        ['bw', '黑白二值'],
        ['watershed', '分水岭'],
      ],
    },
    {
      key: 'hierarchical',
      label: '层级模式',
      type: 'select',
      options: [
        ['stacked', '堆叠（上层覆盖下层）'],
        ['cutout', '无缝共用边界（马赛克）'],
      ],
    },
    {
      key: 'mode',
      label: '曲线模式',
      type: 'select',
      options: [
        ['spline', '平滑样条'],
        ['polygon', '多边形'],
        ['pixel', '像素不简化'],
      ],
    },
    { key: 'colorPrecision', label: '颜色精度', type: 'range', min: 1, max: 8, step: 1, def: 8 },
    { key: 'pathPrecision', label: '路径精度', type: 'range', min: 0, max: 8, step: 1, def: 1 },
    { key: 'simplify', label: '曲线简化容差（0 关闭）', type: 'range', min: 0, max: 5, step: 0.5, def: 0 },
    { key: 'watershedDetail', label: '分水岭细节（仅分水岭生效）', type: 'range', min: 16, max: 512, step: 16, def: 128 },
    { key: 'optimize', label: '输出优化（0 关 / 1 清理 / 2 压缩）', type: 'range', min: 0, max: 2, step: 1, def: 0 },
  ],
  potrace: [
    {
      key: 'turnpolicy',
      label: '拐角策略',
      type: 'select',
      options: [
        ['4', '少数派（推荐）'],
        ['0', '黑色优先'],
        ['1', '白色优先'],
        ['5', '多数派'],
      ],
    },
    { key: 'opticurve', label: '曲线优化', type: 'select', options: [['1', '开启'], ['0', '关闭']] },
    { key: 'extractcolors', label: '彩色分层', type: 'select', options: [['0', '关闭（纯黑白）'], ['1', '开启（海报化）']] },
  ],
}

function presetParams(id: string): Record<string, number> {
  const o = PRESETS.vtracer[id].opts
  return {
    filterSpeckle: Number(o.filterSpeckle),
    layerDifference: Number(o.layerDifference),
    maxColors: 0,
    cornerThreshold: Number(o.cornerThreshold),
    lengthThreshold: Number(o.lengthThreshold),
  }
}

function presetAdv(id: string): { clustering: string; hierarchical: string } {
  const o = PRESETS.vtracer[id].opts
  return { clustering: String(o.clustering), hierarchical: String(o.hierarchical) }
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'daily',
    name: '默认均衡',
    desc: '亚像素精绘 · 节点减 80%',
    engine: 'precision',
    precPreset: 'balanced',
    params: presetParams('logo'),
    adv: presetAdv('logo'),
    pre: { size: 1600, denoise: true, smooth: 0, colors: 0, upsample: true },
    post: { merge: true, tol: 50, frag: true, fragTol: 6, fillSnap: true },
  },
  {
    id: 'artwork',
    name: '卡通插画',
    desc: '高细节抗锯齿 · 保小高光',
    engine: 'precision',
    precPreset: 'cartoon',
    params: { ...presetParams('logo'), filterSpeckle: 6 },
    adv: presetAdv('logo'),
    pre: { size: 1600, denoise: true, smooth: 0, colors: 0, upsample: true },
    post: { merge: true, tol: 150, frag: true, fragTol: 6, fillSnap: true },
  },
  {
    id: 'lean',
    name: '极简少节点',
    desc: '极致精简锚点 · 轮廓顺滑',
    engine: 'precision',
    precPreset: 'minimal',
    params: { filterSpeckle: 14, layerDifference: 16, maxColors: 0, cornerThreshold: 60, lengthThreshold: 8 },
    adv: presetAdv('logo'),
    pre: { size: 1600, denoise: true, smooth: 0, colors: 0, upsample: false },
    post: { merge: true, tol: 200, frag: true, fragTol: 8, fillSnap: true },
  },
  {
    id: 'faithful',
    name: '高保真细节',
    desc: '连续色调与丰富层次保留',
    engine: 'precision',
    precPreset: 'detail',
    params: { filterSpeckle: 4, layerDifference: 16, maxColors: 0, cornerThreshold: 60, lengthThreshold: 4 },
    adv: presetAdv('logo'),
    pre: { size: 2400, denoise: false, smooth: 0, colors: 0, upsample: true },
    post: { merge: false, tol: 30, frag: false, fragTol: 4, fillSnap: false },
  },
  {
    id: 'editable',
    name: '分层叠加',
    desc: '完整叠层 · 拖拽不露白缝',
    engine: 'precision',
    precPreset: 'stacked',
    params: presetParams('logo'),
    adv: { clustering: 'color-cluster', hierarchical: 'stacked' },
    pre: { size: 1600, denoise: true, smooth: 0, colors: 0, upsample: true },
    post: { merge: true, tol: 50, frag: true, fragTol: 6, fillSnap: true },
  },
  {
    id: 'line',
    name: '黑白线稿',
    desc: '纯黑白轮廓 · 文字与印章',
    engine: 'vtracer',
    precPreset: 'balanced',
    params: { filterSpeckle: 2, layerDifference: 16, maxColors: 0, cornerThreshold: 60, lengthThreshold: 4 },
    adv: { clustering: 'bw', hierarchical: 'stacked' },
    pre: { size: 1600, denoise: true, smooth: 0, colors: 0, upsample: true },
    post: { merge: false, tol: 50, frag: true, fragTol: 4, edge: 1, fillSnap: false },
  },
]

export function getDefaultParamsForPreset(
  engine: VectorEngineId,
  presetId: string,
): Record<string, number | string> {
  const preset = PRESETS[engine][presetId] ?? Object.values(PRESETS[engine])[0]
  const out: Record<string, number | string> = {}
  for (const def of SCHEMA[engine]) {
    const v = preset.opts[def.key]
    out[def.key] = v !== undefined ? Number(v) : def.def
  }
  for (const def of ADV[engine]) {
    const v = preset.opts[def.key]
    if (def.type === 'select') {
      out[def.key] = v !== undefined ? String(v) : def.options[0][0]
    } else {
      out[def.key] = v !== undefined ? Number(v) : def.def
    }
  }
  return out
}

export function buildEngineOptions(
  engine: VectorEngineId,
  presetId: string,
  values: Record<string, number | string>,
): Record<string, unknown> {
  const preset = PRESETS[engine][presetId] ?? Object.values(PRESETS[engine])[0]
  const base: Record<string, unknown> = { ...preset.opts }

  for (const def of SCHEMA[engine]) {
    const raw = values[def.key]
    base[def.key] = raw !== undefined ? Number(raw) : def.def
  }
  for (const def of ADV[engine]) {
    const raw = values[def.key]
    if (def.type === 'select') {
      const s = raw !== undefined ? String(raw) : def.options[0][0]
      base[def.key] = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s
    } else {
      base[def.key] = raw !== undefined ? Number(raw) : def.def
    }
  }

  if (engine === 'precision') {
    base.cleanLines = Boolean(Number(base.cleanLines))
    base.fitCircles = Boolean(Number(base.fitCircles))
    base.fitGradients = base.fitGradients === undefined ? true : Boolean(Number(base.fitGradients))
  } else if (engine === 'vtracer') {
    if (!base.maxColors) delete base.maxColors
    if (!base.simplify) delete base.simplify
    if (base.clustering !== 'watershed') delete base.watershedDetail
    if (!base.optimize) delete base.optimize
    if (base.clustering === 'bw') {
      delete base.colorPrecision
      delete base.layerDifference
      delete base.palette
      delete base.maxColors
    }
  } else if (engine === 'potrace' && !base.extractcolors) {
    delete base.posterizelevel
    delete base.posterizationalgorithm
  }

  return base
}

export interface ImageAnalysis {
  type: 'photo' | 'line' | 'blend' | 'flat'
  quality: 'low' | 'mid' | 'high'
  colors: number
  sampled: number
}

export function analyzeImage(imgData: ImageData): ImageAnalysis {
  const { width: w, height: h, data } = imgData
  const step = Math.max(1, Math.round(Math.min(w, h) / 420))
  let soft = 0
  let sharp = 0
  let events = 0
  const seen = new Map<number, number>()

  for (let y = 0; y < h - 1; y += step) {
    for (let x = 0; x < w - 1; x += step) {
      const i = (y * w + x) * 4
      if (data[i + 3] < 8) continue
      const key = ((data[i] >> 3) << 9) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
      seen.set(key, (seen.get(key) || 0) + 1)
      let d = 0
      if (x + 1 < w) {
        const j = (y * w + x + 1) * 4
        if (data[j + 3] >= 8) {
          const dr = data[i] - data[j]
          const dg = data[i + 1] - data[j + 1]
          const db = data[i + 2] - data[j + 2]
          const dd = Math.sqrt(dr * dr + dg * dg + db * db)
          if (dd > d) d = dd
        }
      }
      if (y + 1 < h) {
        const j = ((y + 1) * w + x) * 4
        if (data[j + 3] >= 8) {
          const dr = data[i] - data[j]
          const dg = data[i + 1] - data[j + 1]
          const db = data[i + 2] - data[j + 2]
          const dd = Math.sqrt(dr * dr + dg * dg + db * db)
          if (dd > d) d = dd
        }
      }
      if (d >= 12 && d < 100) soft++
      else if (d >= 100) sharp++
      events++
    }
  }

  const colors = seen.size
  const edgeEvents = soft + sharp
  const edgeBlendRatio = edgeEvents ? soft / edgeEvents : 0

  let type: ImageAnalysis['type']
  if (edgeEvents / (events || 1) < 0.005 && colors > 100) type = 'photo'
  else if (colors <= 2) type = 'line'
  else if (edgeBlendRatio > 0.25) type = 'blend'
  else type = 'flat'

  const minSide = Math.min(w, h)
  const quality: ImageAnalysis['quality'] = minSide < 600 ? 'low' : minSide <= 1400 ? 'mid' : 'high'
  return { type, quality, colors, sampled: events }
}

export function recommendFromAnalysis(a: ImageAnalysis): { tplId: string; reason: string } {
  if (a.type === 'photo') {
    return {
      tplId: 'faithful',
      reason: '连续色调或渐变较多，建议用「高保真细节」保留浅色过渡与细腻轮廓。',
    }
  }
  if (a.type === 'blend') {
    return {
      tplId: 'artwork',
      reason: '检测到抗锯齿混合边缘，「卡通插画」能更好保护高光与圆润轮廓。',
    }
  }
  if (a.type === 'line') {
    return {
      tplId: 'line',
      reason: '极少色数的线条图形，「黑白线稿」描摹最干净。',
    }
  }
  return {
    tplId: 'daily',
    reason: '色块分明的扁平图形，「默认均衡」兼顾细节还原与整洁度。',
  }
}

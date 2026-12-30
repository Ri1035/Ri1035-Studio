import type { TransferTarget } from './transferStore'

export type HandoffKind = 'raster' | 'svg' | 'any'

export interface HandoffTargetMeta {
  target: TransferTarget
  route: string
  label: string
  shortLabel: string
  accepts: HandoffKind
  multiple: boolean
}

/**
 * 跨工坊内存零拷贝流转注册表。
 * 新增、调整或精进工坊时只需维护此清单，所有工坊流转入口自动同步。
 */
export const HANDOFF_TARGETS: readonly HandoffTargetMeta[] = [
  {
    target: 'vector-r2v',
    route: '/?tab=r2v',
    label: '位图 → 矢量',
    shortLabel: '转矢量',
    accepts: 'raster',
    multiple: false,
  },
  {
    target: 'vector-icon',
    route: '/?tab=icon',
    label: '图标生成',
    shortLabel: '做图标',
    accepts: 'raster',
    multiple: true,
  },
  {
    target: 'vector-matte',
    route: '/?tab=matte',
    label: '去背景（矢量台）',
    shortLabel: '去背景',
    accepts: 'raster',
    multiple: false,
  },
  {
    target: 'vector-opt',
    route: '/?tab=opt',
    label: 'SVG 优化压缩',
    shortLabel: '优化 SVG',
    accepts: 'svg',
    multiple: false,
  },
  {
    target: 'vector-v2r',
    route: '/?tab=v2r',
    label: '矢量 → 位图',
    shortLabel: '转位图',
    accepts: 'svg',
    multiple: false,
  },
  {
    target: 'photo',
    route: '/photo',
    label: '图片工坊',
    shortLabel: '发图片',
    accepts: 'raster',
    multiple: true,
  },
  {
    target: 'eraser',
    route: '/photo?mode=eraser',
    label: '框选消除',
    shortLabel: '框选消除',
    accepts: 'raster',
    multiple: false,
  },
  {
    target: 'collage',
    route: '/photo?mode=collage',
    label: '拼图工坊',
    shortLabel: '发拼图',
    accepts: 'raster',
    multiple: true,
  },
] as const

export function getHandoffTargets(opts: {
  kind: HandoffKind
  exclude?: TransferTarget | TransferTarget[]
}): HandoffTargetMeta[] {
  const excluded = new Set(Array.isArray(opts.exclude) ? opts.exclude : opts.exclude ? [opts.exclude] : [])
  return HANDOFF_TARGETS.filter((item) => {
    if (excluded.has(item.target)) return false
    if (opts.kind === 'any') return true
    return item.accepts === 'any' || item.accepts === opts.kind
  })
}

import {
  Code2,
  Crop,
  Eraser,
  Film,
  Gauge,
  Grid3X3,
  LayoutGrid,
  Maximize2,
  Minimize2,
  RefreshCw,
  SlidersHorizontal,
  Target,
  Type,
  Wand2,
  type LucideIcon,
} from 'lucide-react'
import type { ModeId } from '../../../engines/photo/core/types'

/** 图片工坊完整视图模式：12 项批量/单图工具 + 融合内嵌的「框选消除」与「拼图工坊」 */
export type PhotoViewMode = ModeId | 'eraser' | 'collage'

export interface ModeMeta {
  id: PhotoViewMode
  label: string
  group: string
  desc: string
  icon: LucideIcon
}

export const MODE_GROUPS: { label: string; modes: ModeMeta[] }[] = [
  {
    label: '尺寸',
    modes: [
      {
        id: 'resize',
        label: '修改尺寸',
        group: '尺寸',
        desc: '按像素或比例高质量缩放，默认锁定纵横比不拉伸',
        icon: Maximize2,
      },
      {
        id: 'dpi',
        label: '修改 DPI',
        group: '尺寸',
        desc: '无损同步写入多段分辨率元数据，实时换算印刷物理尺寸',
        icon: Gauge,
      },
      {
        id: 'clip',
        label: '图片裁剪',
        group: '尺寸',
        desc: '8 控点自由或锁比例拖拽裁剪，支持三分参考线与像素浮标',
        icon: Crop,
      },
      {
        id: 'split',
        label: '网格切图',
        group: '尺寸',
        desc: '在原图上实时预览行列切线，一键切分并直发拼图或打包 ZIP',
        icon: Grid3X3,
      },
    ],
  },
  {
    label: '精修与拼图',
    modes: [
      {
        id: 'eraser',
        label: '框选消除',
        group: '精修与拼图',
        desc: '框选去水印/文字/杂物，框外逐字节无损导出，按需启用多核 LaMa',
        icon: Eraser,
      },
      {
        id: 'collage',
        label: '拼图工坊',
        group: '精修与拼图',
        desc: '1~16 图 207 套网格、原图不裁切与长拼图交叉渐变拼接切片',
        icon: LayoutGrid,
      },
    ],
  },
  {
    label: '压缩',
    modes: [
      {
        id: 'compress',
        label: '图片压缩',
        group: '压缩',
        desc: 'WebAssembly 本地编码，支持单图实时画质预览与拖拽分屏对比',
        icon: Minimize2,
      },
      {
        id: 'target-size',
        label: '指定大小',
        group: '压缩',
        desc: '自动二分调节压缩质量与尺寸逼近目标 KB / MB',
        icon: Target,
      },
      {
        id: 'gif',
        label: 'GIF 压缩',
        group: '压缩',
        desc: '保留动图帧数与循环，按强度或目标体积无上传压缩',
        icon: Film,
      },
    ],
  },
  {
    label: '格式',
    modes: [
      {
        id: 'convert',
        label: '格式转换',
        group: '格式',
        desc: 'JPG / PNG / WebP / AVIF / HEIC 批量高速互转与实时预览',
        icon: RefreshCw,
      },
      {
        id: 'base64',
        label: 'Base64',
        group: '格式',
        desc: '大画布预览与图片 ↔ Base64 双向即时编解码',
        icon: Code2,
      },
    ],
  },
  {
    label: '美化',
    modes: [
      {
        id: 'watermark',
        label: '图片水印',
        group: '美化',
        desc: '在画布实时预览文字水印位置、字号、透明度与颜色',
        icon: Type,
      },
      {
        id: 'filter',
        label: '图片滤镜',
        group: '美化',
        desc: '一键风格预设与参数微调，支持长按瞬时对比原图',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    label: '抠图',
    modes: [
      {
        id: 'remove-bg',
        label: '智能抠图',
        group: '抠图',
        desc: '复用全站自建 R2 IS-Net 模型，支持透明导出与纯色/渐变换底预演',
        icon: Wand2,
      },
    ],
  },
]

export const MODE_META: Record<PhotoViewMode, ModeMeta> = Object.fromEntries(
  MODE_GROUPS.flatMap((g) => g.modes.map((m) => [m.id, m])),
) as Record<PhotoViewMode, ModeMeta>

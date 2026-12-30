/**
 * 音视频精简工作台注册表（52+ 零散工具整合为 11 个高内聚工作台 + 右侧功能框子菜单）
 * 所有旧 52 项工具路由与 Ctrl+K 速搜均通过 resolveVideoWorkbench 无缝映射并预选对应子功能。
 */
import type { ToolCategory } from './tools'

export interface WorkbenchSubTool {
  id: string
  label: string
  desc: string
  keywords?: string[]
}

export interface VideoWorkbenchMeta {
  id: string
  name: string
  nameEn: string
  description: string
  category: ToolCategory
  tags: string[]
  /** 工作台包含的子功能列表（>=2 项时在功能框顶部展示分段子菜单） */
  subTools: WorkbenchSubTool[]
}

/** 音视频侧栏与总览分类展示顺序：音频工具位于格式转换上方 */
export const VIDEO_CATEGORY_ORDER: readonly ToolCategory[] = ['audio', 'convert', 'video']

export const VIDEO_WORKBENCHES: readonly VideoWorkbenchMeta[] = [
  // ── 音频工具（3 项，原 6 项整合 + 全新 AI 降噪 & AI 人声分离） ──
  {
    id: 'audio-extract',
    name: '音频提取与分离',
    nameEn: 'Audio Extract & Stems',
    description: '视频抽音轨（含区间截取）、AI 人声/纯伴奏双轨分离与视频消音',
    category: 'audio',
    tags: ['提取音频', '人声提取', '去人声', '纯伴奏', 'UVR', '消音'],
    subTools: [
      { id: 'extract-audio', label: '视频抽音轨', desc: '从视频提取 MP3/WAV/FLAC/OGG/AAC，支持指定时间段截取' },
      { id: 'vocal-separation', label: '人声 / 伴奏分离', desc: 'UVR Kim_Vocal_2 AI 双轨提取干声与纯伴奏 + 0 MB 快速立体声分离' },
      { id: 'mute-video', label: '视频消音', desc: '无损剔除视频全部音频轨道，秒出静音 MP4' },
    ],
  },
  {
    id: 'audio-denoise',
    name: '音频降噪增强',
    nameEn: 'Audio Denoise',
    description: '0 MB 极速频谱降噪 + DeepFilterNet3 48kHz AI 深度人声降噪',
    category: 'audio',
    tags: ['音频降噪', '去底噪', '去电流声', '去风噪', '人声增强', 'DeepFilterNet3'],
    subTools: [
      { id: 'audio-denoise', label: '智能人声降噪', desc: '内置零下载频谱降噪与按需 AI DeepFilterNet3 双引擎，支持降噪前后对比试听' },
    ],
  },
  {
    id: 'audio-edit',
    name: '音频剪辑与配乐',
    nameEn: 'Audio Edit & BGM',
    description: '音频裁剪、多轨拼接合并、码率压缩与视频加背景音乐',
    category: 'audio',
    tags: ['音频剪辑', '音频合并', '音频压缩', 'BGM', '配乐'],
    subTools: [
      { id: 'audio-trimmer', label: '音频剪辑', desc: '可视化时间轴精准裁剪音频片段' },
      { id: 'audio-merger', label: '音频合并', desc: '多段音频按顺序无缝拼接导出' },
      { id: 'audio-compress', label: '音频压缩', desc: '按目标码率高效压缩音频体积' },
      { id: 'add-bgm', label: '视频加 BGM', desc: '为视频添加背景音乐并支持循环与音量混合' },
    ],
  },

  // ── 格式转换（2 项，原 22 项合并） ──
  {
    id: 'video-converter',
    name: '视频格式转换',
    nameEn: 'Video Converter',
    description: 'MP4 / WebM / MOV / MKV 互转、无损转封装与批量转码',
    category: 'convert',
    tags: ['MP4', 'WebM', 'MOV', 'MKV', '无损转封装', '批量'],
    subTools: [
      { id: 'video-converter', label: '格式转码', desc: 'MP4 / WebM / MOV / MKV / AVI 自由互转', keywords: ['mov', 'mkv', 'webm', 'mp4'] },
      { id: 'stream-copy', label: '无损转封装', desc: '不重编码直拷音视频流，秒级无损换容器', keywords: ['remux', '无损', '极速'] },
      { id: 'batch-transcode', label: '批量转码', desc: '一次导入多个视频统一转码输出', keywords: ['批量', 'batch'] },
    ],
  },
  {
    id: 'audio-converter',
    name: '音频格式转换',
    nameEn: 'Audio Converter',
    description: 'MP3 / WAV / FLAC / OGG / AAC 任意互转与视频转音频',
    category: 'convert',
    tags: ['MP3', 'WAV', 'FLAC', 'OGG', 'M4A', 'AAC'],
    subTools: [
      { id: 'audio-converter', label: '万能音频转换', desc: '任意音频或视频输入，自由选择目标格式与码率', keywords: ['wav转mp3', 'mp3转wav', 'flac', 'ogg', 'm4a'] },
    ],
  },

  // ── 视频工具（6 项，原 21 项合并） ──
  {
    id: 'video-compress',
    name: '视频压缩',
    nameEn: 'Video Compress',
    description: '4 档场景预设智能瘦身与多文件批量压缩',
    category: 'video',
    tags: ['压缩', '瘦身', 'CRF', '批量'],
    subTools: [
      { id: 'video-compress', label: '单文件压缩', desc: '微信/网页/高清/极致 4 档场景预设与 CRF 微调' },
      { id: 'batch-compress', label: '批量压缩', desc: '一次性批量压缩多个视频文件' },
    ],
  },
  {
    id: 'video-timeline',
    name: '时间轴剪辑',
    nameEn: 'Video Timeline',
    description: '可视化裁剪片段、按节点切割与多片拖拽拼接',
    category: 'video',
    tags: ['剪辑', '裁剪', '分割', '拼接'],
    subTools: [
      { id: 'video-trimmer', label: '区间裁剪', desc: '精确到 0.1 秒的可视化时间轴截取' },
      { id: 'video-splitter', label: '分段切割', desc: '按时间点或等分切割成多个视频片段' },
      { id: 'video-merger', label: '多片拼接', desc: '多段视频按顺序无缝合并拼接' },
    ],
  },
  {
    id: 'video-frame',
    name: '画面编辑',
    nameEn: 'Frame Editor',
    description: '画面裁切、社媒尺寸调整、旋转镜像与色彩调节',
    category: 'video',
    tags: ['裁剪画面', '缩放', '旋转', '翻转', '调色'],
    subTools: [
      { id: 'video-crop', label: '画面裁剪', desc: '拖拽选框裁切视频画面，支持常用比例' },
      { id: 'video-resize', label: '尺寸调整', desc: '一键适配 1080p / 9:16 竖屏 / 1:1 方形' },
      { id: 'video-rotate', label: '旋转角度', desc: '顺时针 90° / 180° / 逆时针 90° 旋转' },
      { id: 'video-flip', label: '镜像翻转', desc: '水平镜像、垂直翻转或双向翻转' },
      { id: 'video-color', label: '视频调色', desc: '亮度、对比度、饱和度调节与一键黑白' },
    ],
  },
  {
    id: 'video-effects',
    name: '变速与特效',
    nameEn: 'Speed & Effects',
    description: '0.25x~4x 变速播放、倒放特效与帧率转换',
    category: 'video',
    tags: ['倍速', '慢放', '倒放', '帧率', '60fps'],
    subTools: [
      { id: 'video-speed', label: '倍速播放', desc: '0.25x 慢放到 4x 快放，音画同步调节' },
      { id: 'video-reverse', label: '视频倒放', desc: '画面与音频同步反向播放' },
      { id: 'fps-converter', label: '帧率转换', desc: '24fps 电影感 / 30fps 标准 / 60fps 流畅转换' },
    ],
  },
  {
    id: 'video-overlay',
    name: '水印与字幕',
    nameEn: 'Watermark & Subtitles',
    description: '添加/遮盖水印、内嵌/去除字幕与文字叠加',
    category: 'video',
    tags: ['水印', '去水印', '字幕', 'SRT', '文字'],
    subTools: [
      { id: 'add-watermark', label: '添加水印', desc: '叠加图片 Logo 水印，自由定位与透明度' },
      { id: 'remove-watermark', label: '去水印', desc: '框选视频水印区域柔和模糊遮盖' },
      { id: 'add-subtitles', label: '添加字幕', desc: '导入 SRT/VTT，支持硬字幕烧录或软字幕封装' },
      { id: 'remove-subtitles', label: '去除字幕', desc: '无损剔除软字幕轨或遮盖底部硬字幕' },
      { id: 'add-text', label: '添加文字', desc: '自定义位置、颜色与显示时段的文字叠加' },
    ],
  },
  {
    id: 'video-gif',
    name: '动图与抽帧',
    nameEn: 'GIF & Frames',
    description: '视频 ↔ GIF 互转、图集合成视频/GIF 与提取封面帧',
    category: 'video',
    tags: ['GIF', '动图', '图片转视频', '抽帧', '封面'],
    subTools: [
      { id: 'video-to-gif', label: '视频转 GIF', desc: '高画质调色板 GIF 生成，自定义帧率与宽度' },
      { id: 'gif-to-video', label: 'GIF 转视频', desc: '动图转 MP4，体积骤减更省流' },
      { id: 'image-to-video', label: '图片转视频', desc: '多张图片按顺序合成相册视频' },
      { id: 'image-to-gif', label: '图片转 GIF', desc: '多张照片合成动态 GIF 表情包' },
      { id: 'thumbnail-extract', label: '提取预览图', desc: '批量抽取视频关键帧并可直发图片/拼图工坊' },
    ],
  },
] as const

/** 旧两两互转路由自动映射至统一转换器并预选目标输出格式 */
const LEGACY_FORMAT_REDIRECTS: Record<string, { workbenchId: string; subToolId: string; presetFormat: string }> = {
  'mov-to-mp4': { workbenchId: 'video-converter', subToolId: 'video-converter', presetFormat: 'mp4' },
  'mkv-to-mp4': { workbenchId: 'video-converter', subToolId: 'video-converter', presetFormat: 'mp4' },
  'webm-to-mp4': { workbenchId: 'video-converter', subToolId: 'video-converter', presetFormat: 'mp4' },
  'mp4-to-mov': { workbenchId: 'video-converter', subToolId: 'video-converter', presetFormat: 'mov' },
  'mp4-to-webm': { workbenchId: 'video-converter', subToolId: 'video-converter', presetFormat: 'webm' },
  'video-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'wav-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'm4a-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'mp4-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'flac-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'ogg-to-mp3': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'mp3' },
  'mp3-to-wav': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'wav' },
  'flac-to-wav': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'wav' },
  'ogg-to-wav': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'wav' },
  'mp3-to-ogg': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'ogg' },
  'wav-to-ogg': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'ogg' },
  'wav-to-flac': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'flac' },
  'mp3-to-flac': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'flac' },
  'ogg-to-flac': { workbenchId: 'audio-converter', subToolId: 'audio-converter', presetFormat: 'flac' },
}

export interface ResolvedVideoRoute {
  workbench: VideoWorkbenchMeta
  subToolId: string
  presetFormat?: string
}

/**
 * 将任意音视频路由 ID（11 个核心工作台 ID、各子工具 ID、或全部历史 52 项旧路由）
 * 解析为所属精简工作台与默认激活的子功能。
 */
export function resolveVideoWorkbench(routeId: string): ResolvedVideoRoute | null {
  const legacy = LEGACY_FORMAT_REDIRECTS[routeId]
  if (legacy) {
    const wb = VIDEO_WORKBENCHES.find((w) => w.id === legacy.workbenchId)
    if (wb) return { workbench: wb, subToolId: legacy.subToolId, presetFormat: legacy.presetFormat }
  }

  for (const wb of VIDEO_WORKBENCHES) {
    if (wb.id === routeId) {
      return { workbench: wb, subToolId: wb.subTools[0].id }
    }
    const sub = wb.subTools.find((s) => s.id === routeId)
    if (sub) {
      return { workbench: wb, subToolId: sub.id }
    }
  }

  return null
}

export const TOTAL_VIDEO_WORKBENCHES = VIDEO_WORKBENCHES.length

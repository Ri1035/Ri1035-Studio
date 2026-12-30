import { CATEGORY_LABELS, TOOLS as VIDEO_TOOLS } from '../engines/video/data/tools'
import { resolveVideoWorkbench } from '../engines/video/data/workbenches'

export type CommandGroupId = 'vector' | 'photo' | 'video' | 'tools' | 'system'

export interface CommandEntry {
  id: string
  group: CommandGroupId
  groupLabel: string
  title: string
  desc: string
  route?: string
  action?: 'open-control-center' | 'open-shortcuts' | 'theme-light' | 'theme-dark' | 'theme-system'
  keywords: string[]
}

const VECTOR_COMMANDS: CommandEntry[] = [
  {
    id: 'vector-r2v',
    group: 'vector',
    groupLabel: '矢量与图标',
    title: '位图 → 矢量',
    desc: '亚像素共享边界精绘矢量化、渐变拟合与色板直改',
    route: '/?tab=r2v',
    keywords: ['svg', 'vector', 'trace', 'vtracer', 'potrace', '转矢量', '描摹', '高清修复'],
  },
  {
    id: 'vector-icon',
    group: 'vector',
    groupLabel: '矢量与图标',
    title: '1:1 图标生成',
    desc: '一键生成全平台 SVG / PNG / ICO / ICNS 与 13 文件 ZIP',
    route: '/?tab=icon',
    keywords: ['icon', 'favicon', 'ico', 'icns', 'app', '应用图标', '超椭圆'],
  },
  {
    id: 'vector-matte',
    group: 'vector',
    groupLabel: '矢量与图标',
    title: '去背景（矢量台）',
    desc: '纯色连通保护抠图与自建 R2 IS-Net 复杂主体去背景',
    route: '/?tab=matte',
    keywords: ['matte', 'bg', 'remove', '抠图', '去白底', '透明背景', 'isnet'],
  },
  {
    id: 'vector-v2r',
    group: 'vector',
    groupLabel: '矢量与图标',
    title: '矢量 → 位图',
    desc: 'resvg 高精度 SVG 渲染为多倍 PNG / JPG / WebP',
    route: '/?tab=v2r',
    keywords: ['resvg', 'raster', 'png', 'svg转png', '栅格化'],
  },
  {
    id: 'vector-opt',
    group: 'vector',
    groupLabel: '矢量与图标',
    title: 'SVG 优化压缩',
    desc: 'SVGO v4 无损清洁压缩与几何路径合并',
    route: '/?tab=opt',
    keywords: ['svgo', 'minify', 'compress', '优化', '瘦身'],
  },
]

const PHOTO_COMMANDS: CommandEntry[] = [
  {
    id: 'photo-resize',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '修改尺寸',
    desc: '按像素或百分比高质量缩放，默认锁定纵横比',
    route: '/photo',
    keywords: ['resize', 'scale', '缩放', '改大小', '分辨率'],
  },
  {
    id: 'photo-dpi',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '修改 DPI',
    desc: '无损同步写入多段打印 DPI 元数据，实时换算厘米尺寸',
    route: '/photo?mode=dpi',
    keywords: ['dpi', 'ppi', 'print', '打印', '300dpi', '寸照', '无损'],
  },
  {
    id: 'photo-clip',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '图片裁剪',
    desc: '8 控点自由或锁比例拖拽裁剪，支持三分参考线',
    route: '/photo?mode=clip',
    keywords: ['crop', 'clip', '裁剪', '裁切', '1:1', '16:9'],
  },
  {
    id: 'photo-split',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '网格切图',
    desc: '实时预览九宫格与自定义行列切线，切完一键发拼图',
    route: '/photo?mode=split',
    keywords: ['split', 'grid', '九宫格', '切图', '宫格'],
  },
  {
    id: 'photo-eraser',
    group: 'photo',
    groupLabel: '图片工坊 · 精修',
    title: '框选消除',
    desc: '框选去水印、文字与杂物，框外逐字节无损，按需多核 LaMa',
    route: '/photo?mode=eraser',
    keywords: ['eraser', 'inpaint', 'lama', 'watermark', '去水印', '去文字', '消除', '贴纸'],
  },
  {
    id: 'photo-collage',
    group: 'photo',
    groupLabel: '图片工坊 · 拼图',
    title: '拼图工坊',
    desc: '1~16 图 207 套网格布局、原图拼图与长拼图无缝拼接切片',
    route: '/photo?mode=collage',
    keywords: ['collage', 'merge', '拼图', '长图', '长拼图', '九宫格拼图'],
  },
  {
    id: 'photo-compress',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '图片压缩',
    desc: 'WASM 本地压缩，支持单图实时画质预览与拖拽分屏对比',
    route: '/photo?mode=compress',
    keywords: ['compress', 'squoosh', '压缩', '瘦身', '减小体积'],
  },
  {
    id: 'photo-target-size',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '指定大小压缩',
    desc: '自动二分逼近目标 KB / MB 体积（证件照/报名上传必备）',
    route: '/photo?mode=target-size',
    keywords: ['target', 'kb', 'mb', '指定体积', '限制大小'],
  },
  {
    id: 'photo-gif',
    group: 'photo',
    groupLabel: '图片工坊',
    title: 'GIF 压缩',
    desc: '保留动图帧率与循环，Gifsicle 本地无上传压缩',
    route: '/photo?mode=gif',
    keywords: ['gif', 'gifsicle', '动图', '表情包压缩'],
  },
  {
    id: 'photo-convert',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '格式转换',
    desc: 'JPG / PNG / WebP / AVIF / HEIC 批量高速互转与实时预览',
    route: '/photo?mode=convert',
    keywords: ['convert', 'webp', 'avif', 'heic', 'jpg', 'png', '转格式'],
  },
  {
    id: 'photo-base64',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '图片 Base64',
    desc: '大画布预览与图片 ↔ Base64 双向即时编解码',
    route: '/photo?mode=base64',
    keywords: ['base64', 'dataurl', '编码', '解码'],
  },
  {
    id: 'photo-watermark',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '图片水印',
    desc: '实时预览文字水印位置、字号、透明度与颜色',
    route: '/photo?mode=watermark',
    keywords: ['watermark', '加水印', '文字水印'],
  },
  {
    id: 'photo-filter',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '图片滤镜',
    desc: '6 套一键风格预设 + 亮度/对比度/饱和度/模糊与长按对比',
    route: '/photo?mode=filter',
    keywords: ['filter', '调色', '滤镜', '黑白', '日系', '胶片'],
  },
  {
    id: 'photo-remove-bg',
    group: 'photo',
    groupLabel: '图片工坊',
    title: '批量智能抠图',
    desc: '共享自建 R2 IS-Net 模型，支持批量透明抠图与证件/渐变换底',
    route: '/photo?mode=remove-bg',
    keywords: ['removebg', 'cutout', '抠图', '换底色', '证件照换底', 'isnet'],
  },
]

const DEV_COMMANDS: CommandEntry[] = [
  { id: 'dev-json', group: 'tools', groupLabel: '开发工具', title: 'JSON 解析', desc: 'JSON 格式化、压缩、校验与转义', route: '/tools/json-parser', keywords: ['json', 'format', '校验'] },
  { id: 'dev-base', group: 'tools', groupLabel: '开发工具', title: '进制转换', desc: '2 / 8 / 10 / 16 进制高精度互转', route: '/tools/base-converter', keywords: ['hex', 'bin', 'oct', '进制'] },
  { id: 'dev-b64', group: 'tools', groupLabel: '开发工具', title: '文本 Base64', desc: 'UTF-8 文本与文件的 Base64 编解码', route: '/tools/base64', keywords: ['base64', 'utf8', '编码'] },
  { id: 'dev-md5', group: 'tools', groupLabel: '开发工具', title: 'MD5 摘要', desc: '文本与本地文件 MD5 校验摘要', route: '/tools/md5', keywords: ['md5', 'hash', '校验'] },
  { id: 'dev-sha', group: 'tools', groupLabel: '开发工具', title: 'SHA 哈希', desc: 'SHA-1 / 256 / 384 / 512 安全哈希', route: '/tools/sha', keywords: ['sha', 'sha256', '哈希'] },
  { id: 'dev-url', group: 'tools', groupLabel: '开发工具', title: 'URL 编解码', desc: 'URL 参数拆解与编解码', route: '/tools/url', keywords: ['url', 'encode', 'decode', 'query'] },
  { id: 'dev-jwt', group: 'tools', groupLabel: '开发工具', title: 'JWT 解码', desc: '本地解析 Header、Payload 与过期时间', route: '/tools/jwt', keywords: ['jwt', 'token', 'auth'] },
  { id: 'dev-uuid', group: 'tools', groupLabel: '开发工具', title: 'UUID 生成', desc: '批量生成标准 UUID v4', route: '/tools/uuid', keywords: ['uuid', 'guid'] },
  { id: 'dev-cron', group: 'tools', groupLabel: '开发工具', title: 'Crontab 解析', desc: 'Cron 表达式中文语义与后续执行时间', route: '/tools/crontab', keywords: ['cron', 'crontab', '定时任务'] },
  { id: 'dev-html', group: 'tools', groupLabel: '开发工具', title: 'HTML 预览', desc: 'HTML / CSS 实时沙盒预览', route: '/tools/html-preview', keywords: ['html', 'css', '沙盒', '预览'] },
  { id: 'dev-qr', group: 'tools', groupLabel: '开发工具', title: '二维码生成', desc: '自定义尺寸、容错率与配色导出 PNG', route: '/tools/qrcode', keywords: ['qr', 'qrcode', '二维码'] },
  { id: 'dev-barcode', group: 'tools', groupLabel: '开发工具', title: '条形码生成', desc: '生成 EAN-13 / UPC-A / CODE128 条码', route: '/tools/barcode', keywords: ['barcode', '条形码', 'ean'] },
  { id: 'dev-picker', group: 'tools', groupLabel: '开发工具', title: '颜色拾取', desc: '屏幕取色器、对比度检查与色阶生成', route: '/tools/color-picker', keywords: ['color', 'picker', '取色', '吸管'] },
  { id: 'dev-color-conv', group: 'tools', groupLabel: '开发工具', title: '颜色转换', desc: 'HEX / RGB / HSL / HSV / CMYK / LAB 互转', route: '/tools/color-converter', keywords: ['hex', 'rgb', 'hsl', 'cmyk', '颜色'] },
  { id: 'dev-md', group: 'tools', groupLabel: '开发工具', title: 'Markdown 预览', desc: 'GFM 表格、任务列表与公式排版预览', route: '/tools/markdown', keywords: ['markdown', 'md', '文档'] },
  { id: 'dev-mermaid', group: 'tools', groupLabel: '开发工具', title: 'Mermaid 图表', desc: '流程图、时序图、类图绘制与导出 SVG', route: '/tools/mermaid', keywords: ['mermaid', 'diagram', '流程图', '时序图'] },
  { id: 'dev-latex', group: 'tools', groupLabel: '开发工具', title: 'LaTeX 公式转图', desc: 'KaTeX 数学公式渲染与高清 PNG 导出', route: '/tools/latex', keywords: ['latex', 'katex', '数学公式'] },
  { id: 'dev-code-img', group: 'tools', groupLabel: '开发工具', title: '代码转图片', desc: 'Shiki 语法高亮卡片与高清图导出', route: '/tools/code-to-image', keywords: ['code', 'shiki', '碳图', '代码截图'] },
  { id: 'dev-ts', group: 'tools', groupLabel: '开发工具', title: '时间戳转换', desc: '秒 / 毫秒时间戳与本地 / UTC 互转', route: '/tools/timestamp', keywords: ['timestamp', 'unix', '时间', '日期'] },
  { id: 'dev-geo', group: 'tools', groupLabel: '开发工具', title: 'GeoHash 编码', desc: '经纬度与 GeoHash 网格范围互转', route: '/tools/geohash', keywords: ['geohash', '经纬度', '坐标'] },
]

const VIDEO_COMMANDS: CommandEntry[] = VIDEO_TOOLS.map((t) => ({
  id: `video-${t.id}`,
  group: 'video',
  groupLabel: `音视频 · ${CATEGORY_LABELS[t.category].zh}`,
  title: t.name,
  desc: t.description,
  route: t.id === 'gif-compress' ? '/photo?mode=gif' : `/video/tool/${t.id}`,
  keywords: [t.id, t.nameEn, ...t.tags],
}))

const SYSTEM_COMMANDS: CommandEntry[] = [
  {
    id: 'sys-home',
    group: 'system',
    groupLabel: '工作台导航',
    title: '个人主页与工坊总览',
    desc: '查看四大工坊能力矩阵、外挂模型清单与创作者主页',
    route: '/home',
    keywords: ['home', '主页', '首页', '介绍', '总览'],
  },
  {
    id: 'sys-model-hub',
    group: 'system',
    groupLabel: '系统设置',
    title: '打开模型与外观中心',
    desc: '管理 2× 超分、IS-Net、LaMa 本地缓存与主题外观',
    action: 'open-control-center',
    keywords: ['model', 'ai', 'cache', '模型', '缓存', '设置'],
  },
  {
    id: 'sys-shortcuts',
    group: 'system',
    groupLabel: '系统设置',
    title: '查看全部键盘快捷键',
    desc: '速查 Ctrl+K 秒搜、Ctrl+B 收起侧栏、粘贴、撤销与画布导航',
    action: 'open-shortcuts',
    keywords: ['shortcut', 'hotkey', 'keyboard', '快捷键', '帮助', '问号'],
  },
  {
    id: 'sys-theme-light',
    group: 'system',
    groupLabel: '系统设置',
    title: '切换为晴蓝浅色主题',
    desc: '清透微蓝空气感浅色外观',
    action: 'theme-light',
    keywords: ['light', '浅色', '日间', '主题'],
  },
  {
    id: 'sys-theme-dark',
    group: 'system',
    groupLabel: '系统设置',
    title: '切换为午夜深色主题',
    desc: '沉静冷蓝极光深色外观',
    action: 'theme-dark',
    keywords: ['dark', '深色', '暗黑', '夜间', '主题'],
  },
  {
    id: 'sys-theme-system',
    group: 'system',
    groupLabel: '系统设置',
    title: '外观主题跟随系统',
    desc: '自动同步操作系统浅色/深色外观',
    action: 'theme-system',
    keywords: ['system', 'auto', '自动', '主题'],
  },
]

/** 全站 91 项本地工具 + 系统快捷指令统一索引 */
export const STUDIO_COMMANDS: readonly CommandEntry[] = [
  ...VECTOR_COMMANDS,
  ...PHOTO_COMMANDS,
  ...VIDEO_COMMANDS,
  ...DEV_COMMANDS,
  ...SYSTEM_COMMANDS,
]

export const TOTAL_STUDIO_TOOLS =
  VECTOR_COMMANDS.length + PHOTO_COMMANDS.length + VIDEO_COMMANDS.length + DEV_COMMANDS.length

/** 支持中英文、多词空格分词的轻量加权搜索 */
export function searchStudioCommands(query: string, limit = 24): CommandEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) {
    // 默认展示各工坊最常访问的代表入口
    const featuredIds = [
      'vector-r2v',
      'vector-icon',
      'photo-eraser',
      'photo-collage',
      'photo-compress',
      'photo-clip',
      'photo-dpi',
      'photo-split',
      'video-video-converter',
      'video-audio-denoise',
      'video-vocal-separation',
      'video-video-to-gif',
      'dev-json',
      'dev-qrcode',
      'sys-home',
      'sys-model-hub',
    ]
    return featuredIds
      .map((id) => STUDIO_COMMANDS.find((c) => c.id === id))
      .filter((c): c is CommandEntry => Boolean(c))
  }

  const tokens = q.split(/\s+/).filter(Boolean)
  const scored: { entry: CommandEntry; score: number }[] = []

  for (const entry of STUDIO_COMMANDS) {
    const titleLow = entry.title.toLowerCase()
    const descLow = entry.desc.toLowerCase()
    const groupLow = entry.groupLabel.toLowerCase()
    const kwLow = entry.keywords.join(' ').toLowerCase()
    const haystack = `${titleLow} ${groupLow} ${descLow} ${kwLow}`

    let matched = true
    let score = 0
    for (const tk of tokens) {
      if (!haystack.includes(tk)) {
        matched = false
        break
      }
      if (titleLow === tk) score += 100
      else if (titleLow.startsWith(tk)) score += 60
      else if (titleLow.includes(tk)) score += 40
      else if (kwLow.includes(tk)) score += 24
      else if (groupLow.includes(tk)) score += 14
      else score += 8
    }

    if (matched) scored.push({ entry, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s) => s.entry)
}

/** 根据当前 URL（pathname + search）反查对应的工具索引条目，用于动态标题与最近使用记忆 */
export function findCommandByLocation(pathname: string, search: string): CommandEntry | undefined {
  const params = new URLSearchParams(search)

  if (pathname === '/' || pathname === '/vector') {
    const tab = params.get('tab') || 'r2v'
    return STUDIO_COMMANDS.find((c) => c.route === `/?tab=${tab}`)
  }

  if (pathname === '/photo') {
    const mode = params.get('mode') || 'resize'
    return STUDIO_COMMANDS.find((c) => c.route === `/photo?mode=${mode}`)
  }

  if (pathname.startsWith('/video/tool/')) {
    const exact = STUDIO_COMMANDS.find((c) => c.route === pathname)
    if (exact) return exact
    const id = pathname.slice('/video/tool/'.length)
    const resolved = resolveVideoWorkbench(id)
    if (resolved) {
      return STUDIO_COMMANDS.find((c) => c.route === `/video/tool/${resolved.subToolId}`)
    }
  }

  if (pathname.startsWith('/tools/')) {
    return STUDIO_COMMANDS.find((c) => c.route === pathname)
  }

  if (pathname.startsWith('/home')) {
    return STUDIO_COMMANDS.find((c) => c.id === 'sys-home')
  }

  return undefined
}

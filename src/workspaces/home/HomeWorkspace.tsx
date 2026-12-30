import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Cpu,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Mic,
  Moon,
  MoveHorizontal,
  Music,
  PenTool,
  RotateCcw,
  Scissors,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Wand2,
  Wrench,
  Zap,
} from 'lucide-react'
import {
  AI_MODELS,
  inspectAllAiModels,
  subscribeAiCacheChanged,
  type AiModelId,
} from '../../engines/ai/modelHub'
import { useThemeStore } from '../../shared/themeStore'
import { APP_AUTHOR, APP_NAME, APP_PROFILE, APP_VERSION } from '../../version'
import { HomeParticlesCanvas } from './HomeParticlesCanvas'
import './home.css'

const CURRENT_YEAR = new Date().getFullYear()

type SandboxTab = 'vector' | 'photo' | 'audio' | 'code'

const VECTOR_PALETTES = [
  { id: 'sky-sakura', name: '晴蓝樱粉', c1: '#2192EB', c2: '#FF7B95', soft1: '#B1E0F6', soft2: '#FAC1D7' },
  { id: 'ocean-cyan', name: '冰川极光', c1: '#0EA5E9', c2: '#38BDF8', soft1: '#BAE6FD', soft2: '#A5F3FC' },
  { id: 'coral-bloom', name: '绯樱晚霞', c1: '#FF7B95', c2: '#FB7185', soft1: '#FAC1D7', soft2: '#FECDD3' },
  { id: 'royal-dusk', name: '星夜晴空', c1: '#2563EB', c2: '#EC4899', soft1: '#93C5FD', soft2: '#F9A8D4' },
] as const

const PHOTO_BACKDROPS = [
  { id: 'checker', label: '透明棋盘' },
  { id: 'sky', label: '晴蓝柔光' },
  { id: 'sakura', label: '樱粉胶片' },
] as const

const CODE_SKINS = [
  { id: 'midnight', label: '午夜极光', bg: '#111827', bar: '#1e293b', text: '#e2e8f0', kw: '#60a5fa', str: '#ff8da3' },
  { id: 'frost', label: '晴蓝冰晶', bg: '#f0f7fe', bar: '#e1f0fc', text: '#0f172a', kw: '#1d7ed6', str: '#e1496c' },
  { id: 'blossom', label: '樱粉晨曦', bg: '#fff5f8', bar: '#fde6ee', text: '#24141d', kw: '#2192eb', str: '#eb4d70' },
] as const

const SPECTRUM_BARS = [
  0.34, 0.58, 0.76, 0.48, 0.92, 0.68, 0.84, 0.52, 0.96, 0.74, 0.62, 0.88,
  0.79, 0.94, 0.61, 0.85, 0.49, 0.72, 0.91, 0.64, 0.78, 0.53, 0.69, 0.42,
]

const PIPELINE_STEPS = [
  {
    id: 'vectorize',
    step: '01',
    title: '亚像素矢量化',
    tag: '共享边界精绘',
    desc: '导入位图或粘贴截图，本地 Worker 即刻提取抗锯齿共享边界、自动拟合原生线性/径向渐变，输出超净 SVG 源码。',
    route: '/',
    cta: '前往矢量转换',
  },
  {
    id: 'matte',
    step: '02',
    title: '智能抠图去底',
    tag: '纯色保护 + IS-Net',
    desc: '既支持保护封闭内部白块的毫秒级纯色去底，也可按需调用 R2 缓存的 IS-Net 处理复杂自然背景，一键零拷贝送往任意工坊。',
    route: '/?tab=matte',
    cta: '体验智能去底',
  },
  {
    id: 'erase',
    step: '03',
    title: '框选无痕消除',
    tag: 'PatchMatch + LaMa',
    desc: '框选水印、文字或路人杂物，默认 0 流量 PatchMatch 秒级修补；复杂纹理按需启用多核 LaMa 模型，框外像素逐字节无损。',
    route: '/photo?mode=eraser',
    cta: '打开框选消除',
  },
  {
    id: 'collage',
    step: '04',
    title: '拼图与图标套件',
    tag: '207 套版式 · 13 文件图标包',
    desc: '修好的透明素材免导出直接接力排入 207 套网格/长卷拼图，或一键生成含 Apple 超椭圆、ICO、ICNS 的全平台软件图标包。',
    route: '/photo?mode=collage',
    cta: '进入拼图工坊',
  },
  {
    id: 'media',
    step: '05',
    title: '音视频 AI 精修',
    tag: 'DeepFilterNet3 + UVR',
    desc: '11 组清爽音视频工作台，支持多线程 FFmpeg 转码剪辑、48kHz 播客级 AI 人声降噪与 WebGPU 双轨人声/纯伴奏分离。',
    route: '/video/tool/vocal-separation',
    cta: '体验人声伴奏分离',
  },
] as const

const WORKSPACES = [
  {
    id: 'vector',
    to: '/',
    icon: PenTool,
    badge: '开屏主力',
    tone: 'pink' as const,
    metric: '5 大矢量模块 · 亚像素引擎',
    title: '矢量与图标工作台',
    summary:
      '亚像素共享边界精绘矢量化、resvg 高精度栅格化、纯色保护去背景、SVGO v4 无损压缩与 1:1 全套应用图标直出。',
    chips: [
      { label: '位图 → 矢量', to: '/?tab=r2v' },
      { label: '1:1 图标套件', to: '/?tab=icon' },
      { label: '去背景', to: '/?tab=matte' },
      { label: 'SVGO 压缩', to: '/?tab=opt' },
    ],
  },
  {
    id: 'photo',
    to: '/photo',
    icon: ImageIcon,
    badge: '14 项全能图像',
    tone: 'blue' as const,
    metric: '单批 100 张 · 实时双栏对比',
    title: '全能图片工坊',
    summary:
      '一站融合 8 控点裁剪、网格切线、DPI 物理印刷标尺、Squoosh 级实时压缩对比、框选消除（多核 LaMa）与 207 套拼图长卷。',
    chips: [
      { label: '框选消除', to: '/photo?mode=eraser' },
      { label: '拼图工坊', to: '/photo?mode=collage' },
      { label: '实时压缩', to: '/photo?mode=compress' },
      { label: '网格切图', to: '/photo?mode=split' },
    ],
  },
  {
    id: 'video',
    to: '/video',
    icon: Film,
    badge: '11 组核心工作台',
    tone: 'blue' as const,
    metric: '多线程 FFmpeg · 双音频 AI',
    title: '音视频工坊',
    summary:
      '精简收口的 11 组音视频工作台与右侧功能框分段子菜单，涵盖多线程极速转码、时间轴剪辑、48kHz AI 降噪与 UVR 人声伴奏分离。',
    chips: [
      { label: '音频 AI 降噪', to: '/video/tool/audio-denoise' },
      { label: '人声/伴奏分离', to: '/video/tool/vocal-separation' },
      { label: '视频压缩', to: '/video/tool/video-compress' },
      { label: '视频转 GIF', to: '/video/tool/video-to-gif' },
    ],
  },
  {
    id: 'tools',
    to: '/tools',
    icon: Wrench,
    badge: '20 款工具',
    tone: 'pink' as const,
    metric: '全宽自适应 · 可视化直出',
    title: '开发工具',
    summary:
      'JSON 解析、进制哈希、JWT、Crontab、全空间配色转换、代码转高清图、Logo 二维码/条码与 Markdown / Mermaid / KaTeX 实时渲染。',
    chips: [
      { label: '代码转图片', to: '/tools/code-to-image' },
      { label: 'Mermaid 图表', to: '/tools/mermaid' },
      { label: 'JSON 解析', to: '/tools/json-parser' },
      { label: '二维码生成', to: '/tools/qrcode' },
    ],
  },
] as const

const TECH_MARQUEE = [
  'React 19 Concurrent',
  'Vite 8 + TypeScript',
  'WebAssembly SIMD',
  'WebGPU Hardware Acceleration',
  'ONNX Runtime 1.22',
  'DeepFilterNet3 48kHz',
  'UVR MDX-Net Kim_Vocal_2',
  'Multi-thread FFmpeg.wasm',
  'Sub-pixel Shared-Boundary SVG',
  'COOP + COEP Isolation',
  'Zero-Copy Memory Bus',
  'PWA Offline Ready',
] as const

const QUICK_TOOLS_MARQUEE = [
  { label: '位图转 SVG 矢量', to: '/' },
  { label: 'macOS / Win 图标包', to: '/?tab=icon' },
  { label: '框选去水印杂物', to: '/photo?mode=eraser' },
  { label: '207 套拼图与长卷', to: '/photo?mode=collage' },
  { label: 'UVR 人声伴奏分离', to: '/video/tool/vocal-separation' },
  { label: '播客级 AI 音频降噪', to: '/video/tool/audio-denoise' },
  { label: '300 DPI 印刷改标尺', to: '/photo?mode=dpi' },
  { label: '九宫格无损切图', to: '/photo?mode=split' },
  { label: 'Shiki 代码转高清图', to: '/tools/code-to-image' },
  { label: 'Mermaid 矢量架构图', to: '/tools/mermaid' },
  { label: '视频高帧率转 GIF', to: '/video/tool/video-to-gif' },
  { label: 'IS-Net 批量智能抠图', to: '/photo?mode=remove-bg' },
] as const

const PILLARS = [
  {
    icon: ShieldCheck,
    title: '100% 本地零上传',
    desc: '全站算力运行于浏览器本地沙盒（WASM SIMD + WebGPU + Canvas），任何隐私素材均不触网上传。',
  },
  {
    icon: Zap,
    title: '单窗口内存零拷贝',
    desc: '跨工坊传输直接通过内存总线移交 File / Blob 引用，不新开标签页、不重复落盘导出。',
  },
  {
    icon: Cpu,
    title: '5 套 AI 严格按需',
    desc: '首屏 0 字节模型下载；5 套专业模型共享自建 R2 与持久 Cache Storage，用完随时一键清理。',
  },
  {
    icon: Layers,
    title: '工坊自治 · 独立隔离',
    desc: '引擎层与视图层严格单向解耦，静态门禁阻断跨工坊耦合，支持任意单一模块持续深度演进。',
  },
] as const

const STACK_TAGS = [
  'React 19',
  'TypeScript',
  'Vite 8',
  'WASM SIMD',
  'WebGPU',
  'ONNX 1.22',
  'FFmpeg MT',
  'resvg / SVGO',
] as const

function GitHubIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.53-1.17-1.53-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.1-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.02 10.02 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.45 4.92-4.79 5.18.38.33.71.97.71 1.96 0 1.42-.01 2.56-.01 2.91 0 .28.19.62.73.51A10.502 10.502 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
    </svg>
  )
}

export default function HomeWorkspace() {
  const rootRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const compareRef = useRef<HTMLDivElement>(null)

  const { resolved: resolvedTheme, setPreference } = useThemeStore()

  // ── 实时可交互沙盒状态 ──
  const [sandboxTab, setSandboxTab] = useState<SandboxTab>('vector')

  // 1) 矢量沙盒：可拖拽贝塞尔控制点 + 张力 + 配色 + 骨架开关
  const [ctrl1, setCtrl1] = useState({ x: 152, y: 46 })
  const [ctrl2, setCtrl2] = useState({ x: 286, y: 184 })
  const [draggingHandle, setDraggingHandle] = useState<'c1' | 'c2' | null>(null)
  const [curveSmooth, setCurveSmooth] = useState(84)
  const [paletteIdx, setPaletteIdx] = useState(0)
  const [showWireframe, setShowWireframe] = useState(true)

  // 2) 图像精修沙盒：可拖拽分屏滑杆 + 背景风格 + 压缩率
  const [splitPct, setSplitPct] = useState(54)
  const [splitDragging, setSplitDragging] = useState(false)
  const [photoBackdrop, setPhotoBackdrop] = useState<(typeof PHOTO_BACKDROPS)[number]['id']>('checker')
  const [photoQuality, setPhotoQuality] = useState(82)

  // 3) 音频 AI 沙盒：混音 / 纯人声 / 纯伴奏 + 48kHz 降噪净化
  const [audioStem, setAudioStem] = useState<'mix' | 'vocals' | 'inst'>('vocals')
  const [audioDenoiseOn, setAudioDenoiseOn] = useState(true)

  // 4) 代码成图沙盒：主题皮肤 + 圆角 + 外边距 + 复制状态
  const [codeSkinIdx, setCodeSkinIdx] = useState(0)
  const [codeRadius, setCodeRadius] = useState(16)
  const [codePad, setCodePad] = useState(22)
  const [copiedCode, setCopiedCode] = useState(false)

  // 5) 零拷贝接力管道激活节点 & 本机模型缓存状态
  const [activeStepIdx, setActiveStepIdx] = useState(0)
  const [cachedIds, setCachedIds] = useState<Partial<Record<AiModelId, boolean>>>({})

  useEffect(() => {
    let active = true
    const syncModels = () => {
      void inspectAllAiModels()
        .then((list) => {
          if (!active) return
          const next: Partial<Record<AiModelId, boolean>> = {}
          for (const item of list) next[item.id] = item.cached
          setCachedIds(next)
        })
        .catch(() => {})
    }
    syncModels()
    const unsub = subscribeAiCacheChanged(syncModels)
    return () => {
      active = false
      unsub()
    }
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'))
    if (typeof IntersectionObserver === 'undefined') {
      for (const el of items) el.classList.add('is-visible')
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            io.unobserve(entry.target)
          }
        }
      },
      { root, rootMargin: '0px 0px -5% 0px', threshold: 0.06 },
    )
    for (const el of items) io.observe(el)
    return () => io.disconnect()
  }, [])

  // 3D 磁性聚光卡片指针跟踪
  const handleTiltMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const px = x / Math.max(1, rect.width) - 0.5
    const py = y / Math.max(1, rect.height) - 0.5
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    el.style.setProperty('--rx', `${(-py * 4.5).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(px * 4.5).toFixed(2)}deg`)
  }, [])

  const handleTiltLeave = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }, [])

  // 矢量沙盒贝塞尔控制点拖拽
  const handleSvgPointerMove = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>) => {
      if (!draggingHandle || !svgRef.current) return
      const rect = svgRef.current.getBoundingClientRect()
      const vx = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 440)
      const vy = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 230)
      const clampedX = Math.max(36, Math.min(404, vx))
      const clampedY = Math.max(22, Math.min(208, vy))
      if (draggingHandle === 'c1') setCtrl1({ x: clampedX, y: clampedY })
      else setCtrl2({ x: clampedX, y: clampedY })
    },
    [draggingHandle],
  )

  // 分屏对比沙盒滑杆拖拽
  const updateSplitFromClientX = useCallback((clientX: number) => {
    const box = compareRef.current
    if (!box) return
    const rect = box.getBoundingClientRect()
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100
    setSplitPct(Math.max(8, Math.min(92, Math.round(pct))))
  }, [])

  const pal = VECTOR_PALETTES[paletteIdx]
  const codeSkin = CODE_SKINS[codeSkinIdx]

  // 根据张力滑块插值控制点与起止锚点的张开幅度
  const bezierGeom = useMemo(() => {
    const t = curveSmooth / 100
    const p0 = { x: 76, y: 166 }
    const p3 = { x: 364, y: 68 }
    const midX = (p0.x + p3.x) / 2
    const midY = (p0.y + p3.y) / 2
    const c1x = Math.round(midX + (ctrl1.x - midX) * (0.45 + t * 0.65))
    const c1y = Math.round(midY + (ctrl1.y - midY) * (0.45 + t * 0.65))
    const c2x = Math.round(midX + (ctrl2.x - midX) * (0.45 + t * 0.65))
    const c2y = Math.round(midY + (ctrl2.y - midY) * (0.45 + t * 0.65))
    const d = `M ${p0.x} ${p0.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p3.x} ${p3.y}`
    const areaD = `${d} L 364 196 L 76 196 Z`
    const approxLen = Math.round(
      Math.hypot(c1x - p0.x, c1y - p0.y) * 0.55 +
        Math.hypot(c2x - c1x, c2y - c1y) * 0.45 +
        Math.hypot(p3.x - c2x, p3.y - c2y) * 0.55,
    )
    const nodes = Math.max(4, Math.round(16 - t * 10))
    return { p0, p3, c1x, c1y, c2x, c2y, d, areaD, approxLen, nodes }
  }, [ctrl1, ctrl2, curveSmooth])

  const estOutKb = useMemo(() => Math.max(96, Math.round(280 + (photoQuality / 100) * 420)), [photoQuality])
  const savedPct = useMemo(() => Math.round((1 - estOutKb / 2450) * 100), [estOutKb])

  const openGlobalSearch = () => {
    window.dispatchEvent(new CustomEvent('studio:open-command-palette'))
  }

  const openModelHub = () => {
    window.dispatchEvent(new CustomEvent('studio:open-control-center'))
  }

  const handleCopyDemoCode = () => {
    const snippet = `const svg = await vectorizeSubpixel(bitmap, { gradient: true })\nsendZeroCopy('collage', svg)`
    void navigator.clipboard?.writeText(snippet).catch(() => {})
    setCopiedCode(true)
    window.setTimeout(() => setCopiedCode(false), 1800)
  }

  const sandboxTargetRoute =
    sandboxTab === 'vector'
      ? '/'
      : sandboxTab === 'photo'
        ? '/photo?mode=compress'
        : sandboxTab === 'audio'
          ? '/video/tool/vocal-separation'
          : '/tools/code-to-image'

  const sandboxTargetLabel =
    sandboxTab === 'vector'
      ? '进入矢量工作台'
      : sandboxTab === 'photo'
        ? '进入图片工坊'
        : sandboxTab === 'audio'
          ? '体验人声伴奏分离'
          : '打开代码转图片'

  const activePipeline = PIPELINE_STEPS[activeStepIdx]

  return (
    <div className="ws-home" ref={rootRef}>
      {/* 背景柔和动态极光网格层 */}
      <div className="ws-home-backdrop" aria-hidden="true">
        <div className="ws-aurora-blob is-sky" />
        <div className="ws-aurora-blob is-sakura" />
        <div className="ws-aurora-grid" />
      </div>

      {/* 晴蓝樱粉交互星尘粒子层（随视口常驻，不阻挡任何交互） */}
      <div className="ws-particles-sticky" aria-hidden="true">
        <HomeParticlesCanvas theme={resolvedTheme} />
      </div>

      <div className="ws-home-inner">
        {/* ══════════════ 第一屏：极光舞台 + 4 模式实时可交互工作台沙盒 ══════════════ */}
        <section className="ws-home-hero">
          <div className="ws-hero-ambience" aria-hidden="true">
            <span className="ws-float-orb is-orb-1" />
            <span className="ws-float-orb is-orb-2" />
            <span className="ws-float-node is-node-1" />
            <span className="ws-float-node is-node-2" />
            <span className="ws-float-ring is-ring-1" />
          </div>

          <div className="ws-home-kicker ws-hero-enter" style={{ ['--enter-delay' as string]: '0ms' }}>
            <span className="ws-kicker-shimmer" aria-hidden="true" />
            <Sparkles size={13} className="ws-kicker-spark" />
            <span>
              {APP_NAME} {APP_VERSION} · 纯本地全能创作工作室
            </span>
          </div>

          <h1 className="ws-home-headline ws-hero-enter" style={{ ['--enter-delay' as string]: '65ms' }}>
            矢量精绘、图像修图与音频 AI
            <br />
            <span className="ws-home-headline-accent">在一个本地窗口里惊艳迸发</span>
          </h1>

          <p className="ws-home-sub ws-hero-enter" style={{ ['--enter-delay' as string]: '130ms' }}>
            免安装、零上传、媲美原生桌面软件手感。依托 WebAssembly SIMD、多线程 FFmpeg 与 WebGPU 硬件加速，将 91+ 款专业视觉与多媒体工具无缝凝聚于同一画布。
          </p>

          {/* 4 项关键量化能力胶囊带 */}
          <div className="ws-hero-stats ws-hero-enter" style={{ ['--enter-delay' as string]: '175ms' }}>
            <div className="ws-stat-chip">
              <strong>4 大</strong>
              <span>自治创作工坊</span>
            </div>
            <div className="ws-stat-chip">
              <strong>91+</strong>
              <span>纯本地专业工具</span>
            </div>
            <div className="ws-stat-chip">
              <strong>5 套</strong>
              <span>R2 按需 AI 引擎</span>
            </div>
            <div className="ws-stat-chip is-pink">
              <strong>0 Byte</strong>
              <span>素材上传服务器</span>
            </div>
          </div>

          <div className="ws-home-cta-row ws-hero-enter" style={{ ['--enter-delay' as string]: '220ms' }}>
            <Link to="/" className="ws-home-btn-primary">
              <span>立即开启矢量创作</span>
              <ArrowRight size={16} />
            </Link>
            <button type="button" className="ws-home-btn-cmd" onClick={openGlobalSearch}>
              <Search size={15} />
              <span>秒搜全站 91 款工具</span>
              <kbd>Ctrl K</kbd>
            </button>
            <a href="#studio-matrix" className="ws-home-btn-ghost">
              探索工坊矩阵
            </a>
          </div>

          {/* ── 真正可交互的 4 模式实时创作沙盒 ── */}
          <div
            className="ws-playground ws-hero-enter"
            style={{ ['--enter-delay' as string]: '275ms' }}
            aria-label="交互式创作沙盒预览"
          >
            <div className="ws-pg-chrome">
              <div className="ws-pg-lights" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div className="ws-pg-tabs" role="tablist" aria-label="切换沙盒互动演示模式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sandboxTab === 'vector'}
                  className={`ws-pg-tab${sandboxTab === 'vector' ? ' is-active' : ''}`}
                  onClick={() => setSandboxTab('vector')}
                >
                  <PenTool size={13} />
                  <span>矢量精绘</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sandboxTab === 'photo'}
                  className={`ws-pg-tab${sandboxTab === 'photo' ? ' is-active' : ''}`}
                  onClick={() => setSandboxTab('photo')}
                >
                  <ImageIcon size={13} />
                  <span>分屏精修</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sandboxTab === 'audio'}
                  className={`ws-pg-tab${sandboxTab === 'audio' ? ' is-active' : ''}`}
                  onClick={() => setSandboxTab('audio')}
                >
                  <Music size={13} />
                  <span>音频 AI 分离</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sandboxTab === 'code'}
                  className={`ws-pg-tab${sandboxTab === 'code' ? ' is-active' : ''}`}
                  onClick={() => setSandboxTab('code')}
                >
                  <Code2 size={13} />
                  <span>代码成图</span>
                </button>
              </div>

              <div className="ws-pg-live-badge">
                <i />
                <span>可交互实时沙盒</span>
              </div>
            </div>

            <div className="ws-pg-body">
              {/* 左侧快捷说明与特征列表 */}
              <div className="ws-pg-rail">
                <div className="ws-pg-rail-caption">实时互动指南</div>
                {sandboxTab === 'vector' && (
                  <>
                    <div className="ws-pg-rail-pill is-on">拖拽画布蓝/粉圆柄改曲率</div>
                    <div className="ws-pg-rail-pill">亚像素共享边界无白缝</div>
                    <div className="ws-pg-rail-pill">原生线性与径向渐变拟合</div>
                    <div className="ws-pg-rail-pill">1:1 Apple 超椭圆图标包</div>
                  </>
                )}
                {sandboxTab === 'photo' && (
                  <>
                    <div className="ws-pg-rail-pill is-on">左右拖动画面分屏滑杆</div>
                    <div className="ws-pg-rail-pill">Squoosh 级实时体积预估</div>
                    <div className="ws-pg-rail-pill">PatchMatch / LaMa 消除</div>
                    <div className="ws-pg-rail-pill">207 套网格与长卷拼图</div>
                  </>
                )}
                {sandboxTab === 'audio' && (
                  <>
                    <div className="ws-pg-rail-pill is-on">点击切换干声 / 纯伴奏独奏</div>
                    <div className="ws-pg-rail-pill">UVR Kim_Vocal_2 WebGPU</div>
                    <div className="ws-pg-rail-pill">DeepFilterNet3 48kHz 降噪</div>
                    <div className="ws-pg-rail-pill">独立后台 Worker 零卡顿</div>
                  </>
                )}
                {sandboxTab === 'code' && (
                  <>
                    <div className="ws-pg-rail-pill is-on">切换主题与圆角实时换肤</div>
                    <div className="ws-pg-rail-pill">Shiki VS Code 同款高亮</div>
                    <div className="ws-pg-rail-pill">Mermaid 矢量架构图直出</div>
                    <div className="ws-pg-rail-pill">一键零拷贝发往拼图/图片</div>
                  </>
                )}

                <div className="ws-pg-rail-tip">
                  <Sparkles size={12} />
                  <span>试着拖动右侧滑块或直接点击画布元素！</span>
                </div>
              </div>

              {/* 中央实时可玩画布舞台 */}
              <div className="ws-pg-stage">
                {sandboxTab === 'vector' && (
                  <div className="ws-pg-vector-wrap">
                    <svg
                      ref={svgRef}
                      className={`ws-pg-svg${draggingHandle ? ' is-dragging' : ''}`}
                      viewBox="0 0 440 230"
                      fill="none"
                      onPointerMove={handleSvgPointerMove}
                      onPointerUp={() => setDraggingHandle(null)}
                      onPointerLeave={() => setDraggingHandle(null)}
                    >
                      <defs>
                        <linearGradient id="pgVecStroke" x1="76" y1="40" x2="364" y2="190" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor={pal.soft1} />
                          <stop offset="38%" stopColor={pal.c1} />
                          <stop offset="72%" stopColor={pal.soft2} />
                          <stop offset="100%" stopColor={pal.c2} />
                        </linearGradient>
                        <linearGradient id="pgVecArea" x1="220" y1="40" x2="220" y2="200" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor={pal.c1} stopOpacity="0.24" />
                          <stop offset="65%" stopColor={pal.c2} stopOpacity="0.12" />
                          <stop offset="100%" stopColor={pal.c2} stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      <rect
                        x="42"
                        y="20"
                        width="356"
                        height="190"
                        rx="20"
                        fill="url(#pgVecArea)"
                        stroke="url(#pgVecStroke)"
                        strokeOpacity="0.42"
                        strokeWidth="1.4"
                        strokeDasharray="6 5"
                        className="ws-mock-dash-frame"
                      />

                      <path d={bezierGeom.areaD} fill="url(#pgVecArea)" />

                      <path
                        id="pgLiveMotionPath"
                        d={bezierGeom.d}
                        stroke="url(#pgVecStroke)"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />

                      <g className="ws-motion-orb">
                        <circle r="8" fill={pal.soft1} fillOpacity="0.5">
                          <animateMotion dur="4.8s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.42 0 0.58 1;0.42 0 0.58 1">
                            <mpath href="#pgLiveMotionPath" />
                          </animateMotion>
                        </circle>
                        <circle r="3.6" fill={pal.c2} stroke="#ffffff" strokeWidth="1.5">
                          <animateMotion dur="4.8s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.42 0 0.58 1;0.42 0 0.58 1">
                            <mpath href="#pgLiveMotionPath" />
                          </animateMotion>
                        </circle>
                      </g>

                      {showWireframe && (
                        <>
                          <line
                            x1={bezierGeom.p0.x}
                            y1={bezierGeom.p0.y}
                            x2={bezierGeom.c1x}
                            y2={bezierGeom.c1y}
                            stroke={pal.c1}
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                          <line
                            x1={bezierGeom.p3.x}
                            y1={bezierGeom.p3.y}
                            x2={bezierGeom.c2x}
                            y2={bezierGeom.c2y}
                            stroke={pal.c2}
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                        </>
                      )}

                      {/* 端点方块 */}
                      <rect
                        x={bezierGeom.p0.x - 5.5}
                        y={bezierGeom.p0.y - 5.5}
                        width="11"
                        height="11"
                        rx="3"
                        fill="var(--sk-surface)"
                        stroke={pal.c1}
                        strokeWidth="2.2"
                      />
                      <rect
                        x={bezierGeom.p3.x - 5.5}
                        y={bezierGeom.p3.y - 5.5}
                        width="11"
                        height="11"
                        rx="3"
                        fill="var(--sk-surface)"
                        stroke={pal.c2}
                        strokeWidth="2.2"
                      />

                      {/* 可拖拽控制手柄 C1 & C2 */}
                      <g
                        className="ws-pg-drag-handle"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture?.(e.pointerId)
                          setDraggingHandle('c1')
                        }}
                      >
                        <circle cx={bezierGeom.c1x} cy={bezierGeom.c1y} r="15" fill={pal.c1} fillOpacity="0.14" />
                        <circle cx={bezierGeom.c1x} cy={bezierGeom.c1y} r="6.5" fill={pal.c1} stroke="#ffffff" strokeWidth="2" />
                      </g>

                      <g
                        className="ws-pg-drag-handle"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture?.(e.pointerId)
                          setDraggingHandle('c2')
                        }}
                      >
                        <circle cx={bezierGeom.c2x} cy={bezierGeom.c2y} r="15" fill={pal.c2} fillOpacity="0.16" />
                        <circle cx={bezierGeom.c2x} cy={bezierGeom.c2y} r="6.5" fill={pal.c2} stroke="#ffffff" strokeWidth="2" />
                      </g>
                    </svg>

                    <div className="ws-pg-stage-pill">
                      <span>拖拽彩色圆柄实时塑形</span>
                      <b>·</b>
                      <span>{bezierGeom.nodes} 锚点</span>
                      <b>·</b>
                      <span>弧长 {bezierGeom.approxLen}px</span>
                    </div>
                  </div>
                )}

                {sandboxTab === 'photo' && (
                  <div
                    ref={compareRef}
                    className={`ws-pg-compare bg-${photoBackdrop}`}
                    onDragStart={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      e.currentTarget.setPointerCapture?.(e.pointerId)
                      setSplitDragging(true)
                      updateSplitFromClientX(e.clientX)
                    }}
                    onPointerMove={(e) => {
                      if (splitDragging || e.buttons === 1) updateSplitFromClientX(e.clientX)
                    }}
                    onPointerUp={() => setSplitDragging(false)}
                    onPointerCancel={() => setSplitDragging(false)}
                  >
                    {/* 底层：精修后（去背景+纯净高光图形） */}
                    <div className="ws-pg-compare-after">
                      <div className="ws-pg-clean-gem">
                        <div className="ws-pg-gem-core" />
                        <span className="ws-pg-tag is-after">AI 去底 + 无损精修 · {estOutKb} KB (-{savedPct}%)</span>
                      </div>
                    </div>

                    {/* 顶层裁切：原图（带杂色背景与待消除框） */}
                    <div className="ws-pg-compare-before" style={{ width: `${splitPct}%` }}>
                      <div className="ws-pg-noisy-scene">
                        <div className="ws-pg-gem-core is-dull" />
                        <div className="ws-pg-watermark-box">待消除杂物框</div>
                        <span className="ws-pg-tag is-before">原始素材 · 2,450 KB</span>
                      </div>
                    </div>

                    {/* 分屏拉链手柄 */}
                    <div className="ws-pg-compare-line" style={{ left: `${splitPct}%` }}>
                      <div className="ws-pg-compare-knob" aria-label="左右拖动对比">
                        <MoveHorizontal size={14} strokeWidth={2.2} aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                )}

                {sandboxTab === 'audio' && (
                  <div className="ws-pg-audio-stage">
                    <div className="ws-pg-stem-pills">
                      <button
                        type="button"
                        className={`ws-pg-stem-btn${audioStem === 'mix' ? ' is-on' : ''}`}
                        onClick={() => setAudioStem('mix')}
                      >
                        原曲混音
                      </button>
                      <button
                        type="button"
                        className={`ws-pg-stem-btn is-vocal${audioStem === 'vocals' ? ' is-on' : ''}`}
                        onClick={() => setAudioStem('vocals')}
                      >
                        <Mic size={12} /> 纯净人声 (Vocals)
                      </button>
                      <button
                        type="button"
                        className={`ws-pg-stem-btn is-inst${audioStem === 'inst' ? ' is-on' : ''}`}
                        onClick={() => setAudioStem('inst')}
                      >
                        <Music size={12} /> 纯伴奏 (Instrumental)
                      </button>
                    </div>

                    <div className={`ws-pg-spectrum${audioDenoiseOn ? ' is-clean' : ' is-noisy'}`} aria-hidden="true">
                      {SPECTRUM_BARS.map((h, i) => {
                        const isVocalBand = i >= 5 && i <= 17
                        const muted =
                          (audioStem === 'vocals' && !isVocalBand) ||
                          (audioStem === 'inst' && isVocalBand)
                        return (
                          <span
                            key={i}
                            className={`ws-pg-bar ${isVocalBand ? 'is-vocal' : 'is-inst'}${muted ? ' is-muted' : ''}`}
                            style={{
                              ['--bar-h' as string]: `${Math.round(h * 100)}%`,
                              ['--bar-delay' as string]: `${(i % 7) * 110}ms`,
                            }}
                          />
                        )
                      })}
                    </div>

                    <div className="ws-pg-stage-pill">
                      <span>
                        {audioStem === 'vocals'
                          ? '正在独奏：UVR 纯净干声轨'
                          : audioStem === 'inst'
                            ? '正在独奏：立体声纯伴奏轨'
                            : '双轨全频带叠加播放'}
                      </span>
                      <b>·</b>
                      <span>{audioDenoiseOn ? '48kHz DeepFilter 降噪已开启' : '原始环境底噪未过滤'}</span>
                    </div>
                  </div>
                )}

                {sandboxTab === 'code' && (
                  <div className="ws-pg-code-stage" style={{ padding: `${codePad}px` }}>
                    <div
                      className="ws-pg-code-window"
                      style={{
                        background: codeSkin.bg,
                        color: codeSkin.text,
                        borderRadius: `${codeRadius}px`,
                      }}
                    >
                      <div className="ws-pg-code-bar" style={{ background: codeSkin.bar }}>
                        <div className="ws-pg-lights" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="ws-pg-code-title">studio-pipeline.ts</span>
                      </div>
                      <pre className="ws-pg-code-pre">
                        <code>
                          <span style={{ color: codeSkin.kw }}>const</span> svg ={' '}
                          <span style={{ color: codeSkin.kw }}>await</span> vectorizeSubpixel(bitmap, {'{'}
                          {'\n'}  gradient: <span style={{ color: codeSkin.str }}>true</span>,
                          {'\n'}  precision: <span style={{ color: codeSkin.str }}>&apos;subpixel&apos;</span>,
                          {'\n'}
                          {'}'})
                          {'\n'}sendZeroCopy(<span style={{ color: codeSkin.str }}>&apos;collage&apos;</span>, svg)
                        </code>
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              {/* 右侧现代统一 Inspector 实时控制面板 */}
              <div className="ws-pg-inspector">
                <div className="ws-pg-ins-head">
                  <SlidersHorizontal size={13} />
                  <span>实时属性检查器</span>
                </div>

                {sandboxTab === 'vector' && (
                  <div className="ws-pg-ins-body">
                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>曲线平滑张力</span>
                        <em>{curveSmooth}%</em>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={15}
                        max={100}
                        value={curveSmooth}
                        onChange={(e) => setCurveSmooth(Number(e.target.value))}
                      />
                    </div>

                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>渐变主题色板</span>
                        <em>{pal.name}</em>
                      </div>
                      <div className="ws-pg-swatches">
                        {VECTOR_PALETTES.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            className={`ws-pg-swatch${paletteIdx === idx ? ' is-active' : ''}`}
                            style={{ background: `linear-gradient(135deg, ${p.c1}, ${p.c2})` }}
                            title={p.name}
                            aria-label={p.name}
                            onClick={() => setPaletteIdx(idx)}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="ws-pg-switch-row">
                      <span>显示切线骨架</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showWireframe}
                        aria-label="显示切线骨架"
                        className={`sk-switch${showWireframe ? ' is-on' : ''}`}
                        onClick={() => setShowWireframe((v) => !v)}
                      />
                    </div>

                    <button
                      type="button"
                      className="ws-pg-mini-btn"
                      onClick={() => {
                        setCtrl1({ x: 152, y: 46 })
                        setCtrl2({ x: 286, y: 184 })
                        setCurveSmooth(84)
                      }}
                    >
                      <RotateCcw size={12} /> 复位控制手柄
                    </button>
                  </div>
                )}

                {sandboxTab === 'photo' && (
                  <div className="ws-pg-ins-body">
                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>分屏对比位置</span>
                        <em>{splitPct}%</em>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={8}
                        max={92}
                        value={splitPct}
                        onChange={(e) => setSplitPct(Number(e.target.value))}
                      />
                    </div>

                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>无损压缩品质</span>
                        <em>{photoQuality}</em>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={30}
                        max={98}
                        value={photoQuality}
                        onChange={(e) => setPhotoQuality(Number(e.target.value))}
                      />
                    </div>

                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>透明底板预览</span>
                      </div>
                      <div className="sk-seg is-block">
                        {PHOTO_BACKDROPS.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className={`sk-seg-btn${photoBackdrop === b.id ? ' is-active' : ''}`}
                            onClick={() => setPhotoBackdrop(b.id)}
                          >
                            {b.label.slice(0, 2)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {sandboxTab === 'audio' && (
                  <div className="ws-pg-ins-body">
                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>监听音轨切换</span>
                      </div>
                      <div className="sk-seg is-block">
                        <button
                          type="button"
                          className={`sk-seg-btn${audioStem === 'mix' ? ' is-active' : ''}`}
                          onClick={() => setAudioStem('mix')}
                        >
                          原曲
                        </button>
                        <button
                          type="button"
                          className={`sk-seg-btn${audioStem === 'vocals' ? ' is-active' : ''}`}
                          onClick={() => setAudioStem('vocals')}
                        >
                          干声
                        </button>
                        <button
                          type="button"
                          className={`sk-seg-btn${audioStem === 'inst' ? ' is-active' : ''}`}
                          onClick={() => setAudioStem('inst')}
                        >
                          伴奏
                        </button>
                      </div>
                    </div>

                    <div className="ws-pg-switch-row">
                      <span>48kHz AI 降噪净化</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={audioDenoiseOn}
                        aria-label="48kHz AI 降噪净化"
                        className={`sk-switch${audioDenoiseOn ? ' is-on' : ''}`}
                        onClick={() => setAudioDenoiseOn((v) => !v)}
                      />
                    </div>

                    <div className="ws-pg-audio-note">
                      WebGPU + 后台独立 Worker 驱动，长音频推理不阻塞主界面。
                    </div>
                  </div>
                )}

                {sandboxTab === 'code' && (
                  <div className="ws-pg-ins-body">
                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>卡片主题皮肤</span>
                      </div>
                      <div className="sk-seg is-block">
                        {CODE_SKINS.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            className={`sk-seg-btn${codeSkinIdx === idx ? ' is-active' : ''}`}
                            onClick={() => setCodeSkinIdx(idx)}
                          >
                            {s.label.slice(0, 2)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>窗口圆角</span>
                        <em>{codeRadius}px</em>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={6}
                        max={28}
                        value={codeRadius}
                        onChange={(e) => setCodeRadius(Number(e.target.value))}
                      />
                    </div>

                    <div className="ws-pg-field">
                      <div className="ws-pg-field-top">
                        <span>画布边距</span>
                        <em>{codePad}px</em>
                      </div>
                      <input
                        type="range"
                        className="sk-range"
                        min={10}
                        max={36}
                        value={codePad}
                        onChange={(e) => setCodePad(Number(e.target.value))}
                      />
                    </div>

                    <button type="button" className="ws-pg-mini-btn" onClick={handleCopyDemoCode}>
                      {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                      {copiedCode ? '已复制代码片段' : '复制示例代码'}
                    </button>
                  </div>
                )}

                <Link to={sandboxTargetRoute} className="ws-pg-launch-btn">
                  <span>{sandboxTargetLabel}</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════ 第二屏：四大核心架构支柱 + 交互式零拷贝接力管道 ══════════════ */}
        <section className="ws-home-section">
          <div className="ws-home-pillars">
            {PILLARS.map((item, idx) => {
              const Icon = item.icon
              return (
                <article
                  key={item.title}
                  className="ws-pillar-card ws-spotlight ws-reveal"
                  data-reveal=""
                  style={{ ['--stagger' as string]: `${idx * 65}ms` }}
                  onPointerMove={handleTiltMove}
                  onPointerLeave={handleTiltLeave}
                >
                  <div className="ws-pillar-icon">
                    <Icon size={18} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              )
            })}
          </div>

          {/* 交互式单窗口零拷贝流水线 */}
          <div className="ws-pipeline-card ws-reveal" data-reveal="">
            <div className="ws-pipeline-head">
              <div>
                <span className="ws-home-sec-eyebrow">ZERO-COPY WORKFLOW</span>
                <h3>单窗口内存接力流水线 · 点击工序预览流转</h3>
              </div>
              <span className="ws-pipeline-hint">免反复下载 · 零画质折损</span>
            </div>

            <div className="ws-pipeline-track" role="tablist" aria-label="零拷贝创作工序">
              <div className="ws-pipeline-beam" aria-hidden="true" />
              {PIPELINE_STEPS.map((s, idx) => {
                const on = idx === activeStepIdx
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={`ws-pipeline-node${on ? ' is-active' : ''}`}
                    onClick={() => setActiveStepIdx(idx)}
                  >
                    <span className="ws-pipeline-num">{s.step}</span>
                    <strong>{s.title}</strong>
                    <em>{s.tag}</em>
                  </button>
                )
              })}
            </div>

            <div key={activePipeline.id} className="ws-pipeline-detail">
              <div className="ws-pipeline-detail-text">
                <span className="ws-pipeline-step-pill">工序 {activePipeline.step} · {activePipeline.tag}</span>
                <p>{activePipeline.desc}</p>
              </div>
              <Link to={activePipeline.route} className="ws-pipeline-go">
                <span>{activePipeline.cta}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>

        {/* ══════════════ 第三屏：3D 磁性聚光 2×2 四大独立工坊 Bento 矩阵 ══════════════ */}
        <section id="studio-matrix" className="ws-home-section">
          <div className="ws-home-sec-head ws-reveal" data-reveal="">
            <span className="ws-home-sec-eyebrow">WORKSPACES MATRIX</span>
            <h2>四大自治工作台，彼此隔离又无缝协同</h2>
            <p>
              开屏直达「矢量与图标」即刻创作；图片、拼图、消除、音视频与开发者工具按需秒级懒加载，在任意工坊均可将产物一键移交下一环节。
            </p>
          </div>

          <div className="ws-bento-grid">
            {WORKSPACES.map((ws, idx) => {
              const Icon = ws.icon
              const isPrimary = ws.id === 'vector'
              return (
                <article
                  key={ws.id}
                  className={`ws-bento-card ws-tilt-card ws-spotlight ws-reveal${isPrimary ? ' is-primary' : ''} tone-${ws.tone}`}
                  data-reveal=""
                  style={{ ['--stagger' as string]: `${idx * 65}ms` }}
                  onPointerMove={handleTiltMove}
                  onPointerLeave={handleTiltLeave}
                >
                  <div className="ws-bento-top">
                    <div className="ws-bento-icon-group">
                      <div className="ws-bento-icon">
                        <Icon size={19} />
                      </div>
                      <span className="ws-bento-metric">{ws.metric}</span>
                    </div>
                    <span className={`ws-bento-badge${isPrimary ? ' is-primary' : ' is-ready'}`}>
                      <i />
                      {ws.badge}
                    </span>
                  </div>

                  <h3>{ws.title}</h3>
                  <p>{ws.summary}</p>

                  <div className="ws-bento-chips">
                    {ws.chips.map((chip) => (
                      <Link key={chip.label} to={chip.to} className="ws-bento-chip">
                        {chip.label}
                      </Link>
                    ))}
                  </div>

                  <div className="ws-bento-foot">
                    <Link to={ws.to} className="ws-bento-enter">
                      <span>打开工作台</span>
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        {/* ══════════════ 第四屏：6 列对称 Bento（上 2 + 下 3）的 5 套按需 AI 引擎矩阵 ══════════════ */}
        <section className="ws-home-section">
          <div className="ws-home-sec-head ws-reveal" data-reveal="">
            <span className="ws-home-sec-eyebrow">ON-DEMAND AI HUB</span>
            <h2>5 套按需外挂 AI 引擎，首屏 0 字节轻装上阵</h2>
            <p>
              全部模型与共享 ONNX Runtime 1.22 均托管于自建 Cloudflare R2，仅在首次启用对应增强功能时拉取并永久缓存至本地浏览器。
            </p>
          </div>

          <div className="ws-model-bento">
            {AI_MODELS.map((m, idx) => {
              const isCached = Boolean(cachedIds[m.id])
              const isHeroModel = idx < 2
              return (
                <article
                  key={m.id}
                  className={`ws-model-card ws-spotlight ws-reveal${isHeroModel ? ' is-featured' : ''}`}
                  data-reveal=""
                  style={{ ['--stagger' as string]: `${idx * 65}ms` }}
                  onPointerMove={handleTiltMove}
                  onPointerLeave={handleTiltLeave}
                  onClick={openModelHub}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openModelHub()
                    }
                  }}
                >
                  <div className="ws-model-card-top">
                    <div className="ws-model-title-wrap">
                      <Wand2 size={15} className="ws-model-wand" />
                      <strong>{m.name}</strong>
                    </div>
                    <div className="ws-model-badges">
                      <span className={`ws-model-state${isCached ? ' is-cached' : ''}`}>
                        <i />
                        {isCached ? '本机已就绪' : '按需 R2'}
                      </span>
                      <span className="ws-model-size">{m.sizeLabel}</span>
                    </div>
                  </div>

                  <div className="ws-model-meta-row">
                    <span>{m.backendHint}</span>
                    <em>{m.license}</em>
                  </div>

                  <div className="ws-model-scope">适用场景：{m.scope}</div>
                </article>
              )
            })}
          </div>

          <div className="ws-r2-strip ws-reveal" data-reveal="">
            <div className="ws-r2-strip-left">
              <span className="ws-r2-strip-dot" />
              <span>
                音视频多线程 <strong>FFmpeg.wasm</strong> 与共享 <strong>ONNX Runtime 1.22</strong> 亦托管于自建 R2 高速分发，随时可在控制中心预下载或一键清空缓存。
              </span>
            </div>
            <button type="button" className="ws-r2-manage-btn" onClick={openModelHub}>
              <HardDrive size={13} />
              <span>管理模型与缓存</span>
            </button>
          </div>
        </section>

        {/* ══════════════ 第五屏：双排反向无限丝滑跑马灯能力墙 ══════════════ */}
        <section className="ws-home-section ws-marquee-section ws-reveal" data-reveal="">
          <div className="ws-marquee-row" aria-label="核心技术底座">
            <div className="ws-marquee-track">
              {[...TECH_MARQUEE, ...TECH_MARQUEE].map((item, idx) => (
                <span key={`${item}-${idx}`} className="ws-marquee-pill">
                  <i />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="ws-marquee-row is-reverse" aria-label="高频工具快捷直达">
            <div className="ws-marquee-track">
              {[...QUICK_TOOLS_MARQUEE, ...QUICK_TOOLS_MARQUEE].map((tool, idx) => (
                <Link key={`${tool.label}-${idx}`} to={tool.to} className="ws-marquee-link">
                  <Scissors size={12} />
                  <span>{tool.label}</span>
                  <ArrowRight size={11} />
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════════ 第六屏：全息光环创作者名片（克制隐私，仅保留 GitHub 主页图标入口） ══════════════ */}
        <section className="ws-home-section">
          <div
            className="ws-author-card ws-spotlight ws-reveal"
            data-reveal=""
            onPointerMove={handleTiltMove}
            onPointerLeave={handleTiltLeave}
          >
            <div className="ws-author-left">
              <div className="ws-author-avatar-wrap">
                <div className="ws-author-halo" aria-hidden="true" />
                <div className="ws-author-avatar">
                  <img src="/logo.svg" alt={APP_AUTHOR} />
                </div>
              </div>

              <div className="ws-author-info">
                <div className="ws-author-eyebrow">INDEPENDENT CREATOR</div>
                <h2>{APP_AUTHOR}</h2>
                <p>
                  独立开发者与视觉工具制作者。专注于用 WebAssembly、WebGPU 与现代前端架构构建「打开即用、零隐私顾虑、媲美原生软件质感」的纯本地创作套件。
                  {APP_NAME} 将持续围绕矢量精绘、图像批处理、智能修图与音视频 AI 工作流长期打磨。
                </p>
                <div className="ws-author-tags">
                  {STACK_TAGS.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="ws-author-actions">
              <button
                type="button"
                className="ws-theme-quick-btn"
                onClick={() => setPreference(resolvedTheme === 'dark' ? 'light' : 'dark')}
                title="一键预览晴蓝浅色 / 午夜深色双主题"
              >
                {resolvedTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                <span>{resolvedTheme === 'dark' ? '切换晴蓝浅色' : '体验午夜深色'}</span>
              </button>

              <a
                href={APP_PROFILE}
                target="_blank"
                rel="noopener noreferrer"
                className="ws-github-icon-btn"
                title={`GitHub · ${APP_AUTHOR}`}
                aria-label={`访问 ${APP_AUTHOR} 的 GitHub 主页`}
              >
                <GitHubIcon size={24} />
              </a>
            </div>
          </div>
        </section>

        {/* ── 底部极简页脚 ── */}
        <footer className="ws-home-footer">
          <div className="ws-home-footer-brand">
            <img src="/logo.svg" alt="" />
            <span>
              {APP_NAME} {APP_VERSION} · © {CURRENT_YEAR} {APP_AUTHOR}
            </span>
          </div>
          <div className="ws-home-footer-links">
            <Link to="/">矢量与图标</Link>
            <Link to="/photo">图片工坊</Link>
            <Link to="/video">音视频</Link>
            <Link to="/tools">开发工具</Link>
          </div>
        </footer>
      </div>
    </div>
  )
}

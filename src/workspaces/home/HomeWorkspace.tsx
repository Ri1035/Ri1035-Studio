import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Cpu,
  Film,
  Image as ImageIcon,
  Layers,
  PenTool,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react'
import { AI_MODELS } from '../../engines/ai/modelHub'
import { APP_AUTHOR, APP_NAME, APP_PROFILE, APP_VERSION } from '../../version'
import './home.css'

const CURRENT_YEAR = new Date().getFullYear()

const WORKSPACES = [
  {
    id: 'vector',
    to: '/',
    icon: PenTool,
    badge: '开屏主力',
    tone: 'pink' as const,
    title: '矢量与图标工作台',
    summary:
      '亚像素共享边界精绘矢量化、resvg 高精度栅格化、纯色保护去背景、SVGO v4 无损压缩与 1:1 全套应用图标直出。',
    chips: [
      { label: '位图 → 矢量', to: '/?tab=r2v' },
      { label: '1:1 图标', to: '/?tab=icon' },
      { label: '去背景 / SVGO', to: '/?tab=matte' },
    ],
  },
  {
    id: 'photo',
    to: '/photo',
    icon: ImageIcon,
    badge: '14 项全能图像',
    tone: 'blue' as const,
    title: '全能图片工坊',
    summary:
      '一站式融合 8 控点裁剪、网格切线、无损 DPI 印刷标尺、实时压缩对比、框选消除（多核 LaMa）、207 套拼图长拼图与 IS-Net 批量抠图。',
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
    title: '音视频工坊',
    summary:
      '基于多线程 FFmpeg.wasm 与原生 WebCodecs 的精简剪辑转码台，支持无损裁剪拼接、GIF 动图、AI 音频降噪与人声伴奏分离。',
    chips: [
      { label: '视频转码', to: '/video/tool/video-converter' },
      { label: '音频降噪', to: '/video/tool/audio-denoise' },
      { label: '人声/伴奏分离', to: '/video/tool/vocal-separation' },
      { label: '视频转 GIF', to: '/video/tool/video-to-gif' },
    ],
  },
  {
    id: 'tools',
    to: '/tools',
    icon: Wrench,
    badge: '20 款工具',
    tone: 'pink' as const,
    title: '开发工具',
    summary:
      'JSON、编码哈希、JWT、Crontab、配色取色、代码转图片、二维码条码与 Markdown / Mermaid / KaTeX 全路由按需懒加载。',
    chips: [
      { label: 'JSON 解析', to: '/tools/json-parser' },
      { label: 'Mermaid 图表', to: '/tools/mermaid' },
      { label: '代码转图片', to: '/tools/code-to-image' },
    ],
  },
] as const

const PILLARS = [
  {
    icon: ShieldCheck,
    title: '100% 本地零上传',
    desc: '全站基于 WebAssembly、Canvas 2D 与 WebGPU 在本机浏览器执行，素材永不离开你的设备。',
  },
  {
    icon: Zap,
    title: '单窗口内存零拷贝',
    desc: '去背景、修图、框选消除、拼图与图标生成之间通过内存总线流转 File/Blob，免反复导出。',
  },
  {
    icon: Cpu,
    title: '按需外挂模型中心',
    desc: '首屏 0 字节 AI 流量；超分、IS-Net、LaMa、DeepFilterNet3 与 UVR 人声分离统一托管自建 R2 并本地持久缓存。',
  },
  {
    icon: Layers,
    title: '工坊自治 · 独立精进',
    desc: '纯算力内核与界面彻底解耦，配备错误边界隔离与零直连门禁，每个工坊均可独立升级。',
  },
] as const

const STACK_TAGS = [
  'React 19',
  'TypeScript',
  'Vite 8',
  'WebAssembly SIMD',
  'ONNX Runtime',
  'WebGPU',
  'resvg / VTracer / SVGO',
  'COOP + COEP 隔离',
] as const

function GitHubIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.17-1.53-1.17-1.53-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.1-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.02 10.02 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.45 4.92-4.79 5.18.38.33.71.97.71 1.96 0 1.42-.01 2.56-.01 2.91 0 .28.19.62.73.51A10.502 10.502 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
    </svg>
  )
}

export default function HomeWorkspace() {
  const rootRef = useRef<HTMLDivElement>(null)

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
      { root, rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
    )
    for (const el of items) io.observe(el)
    return () => io.disconnect()
  }, [])

  const handleSpotlightMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }, [])

  return (
    <div className="ws-home" ref={rootRef}>
      <div className="ws-home-inner">
        {/* ── Hero 营销展示区（含常驻晴蓝樱粉微尘几何浮标与呼吸极光） ── */}
        <section className="ws-home-hero">
          <div className="ws-home-glow" aria-hidden="true" />
          <div className="ws-hero-ambience" aria-hidden="true">
            <span className="ws-float-orb is-orb-1" />
            <span className="ws-float-orb is-orb-2" />
            <span className="ws-float-node is-node-1" />
            <span className="ws-float-node is-node-2" />
          </div>
          <div className="ws-home-kicker ws-hero-enter" style={{ ['--enter-delay' as string]: '0ms' }}>
            <Sparkles size={13} className="ws-kicker-spark" />
            <span>
              {APP_NAME} {APP_VERSION} · 纯本地创作工作室
            </span>
          </div>

          <h1 className="ws-home-headline ws-hero-enter" style={{ ['--enter-delay' as string]: '70ms' }}>
            矢量、图像与多媒体创作
            <br />
            <span className="ws-home-headline-accent">在一个窗口里顺滑完成</span>
          </h1>

          <p className="ws-home-sub ws-hero-enter" style={{ ['--enter-delay' as string]: '140ms' }}>
            为设计师、独立开发者与内容创作者打造的纯本地工作台。免安装、零上传，融合亚像素精绘矢量化、无损批处理、框选消除与拼图排版，首屏轻盈秒开，外挂模型严格按需加速。
          </p>

          <div className="ws-home-cta-row ws-hero-enter" style={{ ['--enter-delay' as string]: '210ms' }}>
            <Link to="/" className="ws-home-btn-primary">
              <span>进入矢量与图标工作台</span>
              <ArrowRight size={16} />
            </Link>
            <a href="#studio-matrix" className="ws-home-btn-ghost">
              浏览全部工坊
            </a>
          </div>

          {/* ── 拟真工作台微缩预览画框（纯矢量动效构造） ── */}
          <div
            className="ws-home-showcase ws-hero-enter"
            style={{ ['--enter-delay' as string]: '280ms' }}
            aria-label="工作台三栏界面示意"
          >
            <div className="ws-mock-chrome">
              <div className="ws-mock-lights" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="ws-mock-pills">
                <span className="is-on">矢量与图标</span>
                <span>图片工坊</span>
                <span>音视频</span>
                <span>开发工具</span>
              </div>
              <div className="ws-mock-status">
                <i /> 本地隔离引擎就绪
              </div>
            </div>

            <div className="ws-mock-body">
              <div className="ws-mock-rail">
                <div className="ws-mock-rail-item is-on">位图 → 矢量</div>
                <div className="ws-mock-rail-item">1:1 图标生成</div>
                <div className="ws-mock-rail-item">去背景</div>
                <div className="ws-mock-rail-item">矢量 → 位图</div>
                <div className="ws-mock-rail-item">SVGO 优化</div>
              </div>

              <div className="ws-mock-canvas">
                <svg
                  className="ws-mock-art"
                  viewBox="0 0 420 220"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="skHeroGrad" x1="64" y1="30" x2="348" y2="196" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#B1E0F6" />
                      <stop offset="36%" stopColor="#2192EB" />
                      <stop offset="74%" stopColor="#FAC1D7" />
                      <stop offset="100%" stopColor="#FF7B95" />
                    </linearGradient>
                  </defs>
                  <rect
                    x="74"
                    y="30"
                    width="272"
                    height="160"
                    rx="22"
                    fill="url(#skHeroGrad)"
                    fillOpacity="0.14"
                    stroke="url(#skHeroGrad)"
                    strokeWidth="1.6"
                    strokeDasharray="6 5"
                    className="ws-mock-dash-frame"
                  />
                  <path
                    id="skHeroMotionPath"
                    d="M114 152 C146 62, 206 58, 224 114 C242 168, 286 154, 314 78"
                    stroke="url(#skHeroGrad)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    className="ws-mock-curve"
                  />
                  {/* 常驻路径巡航光点（prefers-reduced-motion 下由 CSS 自动隐藏） */}
                  <g className="ws-motion-orb">
                    <circle r="7.5" fill="#B1E0F6" fillOpacity="0.45">
                      <animateMotion dur="5.6s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.42 0 0.58 1;0.42 0 0.58 1">
                        <mpath href="#skHeroMotionPath" />
                      </animateMotion>
                    </circle>
                    <circle r="3.4" fill="#FF7B95" stroke="#ffffff" strokeWidth="1.4">
                      <animateMotion dur="5.6s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.42 0 0.58 1;0.42 0 0.58 1">
                        <mpath href="#skHeroMotionPath" />
                      </animateMotion>
                    </circle>
                  </g>
                  <line x1="114" y1="152" x2="146" y2="62" stroke="#2192EB" strokeOpacity="0.6" strokeWidth="1.2" />
                  <line x1="224" y1="114" x2="286" y2="154" stroke="#FF7B95" strokeOpacity="0.65" strokeWidth="1.2" />
                  <circle cx="146" cy="62" r="4.5" fill="#2192EB" className="ws-mock-handle" />
                  <circle cx="286" cy="154" r="4.5" fill="#FF7B95" className="ws-mock-handle is-delay" />
                  <rect
                    x="109"
                    y="147"
                    width="10"
                    height="10"
                    rx="2.5"
                    fill="var(--sk-surface)"
                    stroke="#2192EB"
                    strokeWidth="2"
                  />
                  <rect
                    x="219"
                    y="109"
                    width="10"
                    height="10"
                    rx="2.5"
                    fill="var(--sk-surface)"
                    stroke="#2192EB"
                    strokeWidth="2"
                  />
                  <rect
                    x="309"
                    y="73"
                    width="10"
                    height="10"
                    rx="2.5"
                    fill="var(--sk-surface)"
                    stroke="#FF7B95"
                    strokeWidth="2"
                  />
                </svg>
                <div className="ws-mock-floating-chip">亚像素精绘 · 6 路径 · 1.5 KB SVG</div>
              </div>

              <div className="ws-mock-inspector">
                <div className="ws-mock-ins-title">属性检查器</div>
                <div className="ws-mock-bar">
                  <span>色彩聚类</span>
                  <b>12 色</b>
                </div>
                <div className="ws-mock-track">
                  <div style={{ width: '72%' }} />
                </div>
                <div className="ws-mock-bar">
                  <span>曲线平滑</span>
                  <b>高精度</b>
                </div>
                <div className="ws-mock-track">
                  <div style={{ width: '86%' }} />
                </div>
                <div className="ws-mock-swatches">
                  <span style={{ background: '#B1E0F6' }} title="#B1E0F6" />
                  <span style={{ background: '#2192EB' }} title="#2192EB" />
                  <span style={{ background: '#FAC1D7' }} title="#FAC1D7" />
                  <span style={{ background: '#FF7B95' }} title="#FF7B95" />
                  <span style={{ background: '#142033' }} title="#142033" />
                </div>
                <div className="ws-mock-action">内存直发至 图标 / 图片 / 拼图</div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 四大核心架构亮点（严格 4 列等高对称） ── */}
        <section className="ws-home-section">
          <div className="ws-home-pillars">
            {PILLARS.map((item, idx) => {
              const Icon = item.icon
              return (
                <article
                  key={item.title}
                  className="ws-pillar-card ws-reveal"
                  data-reveal=""
                  style={{ ['--stagger' as string]: `${idx * 70}ms` }}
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
        </section>

        {/* ── 四大工坊等高对称矩阵（2 × 2 严丝合缝） ── */}
        <section id="studio-matrix" className="ws-home-section">
          <div className="ws-home-sec-head ws-reveal" data-reveal="">
            <span className="ws-home-sec-eyebrow">WORKSPACES</span>
            <h2>四大独立工坊，彼此隔离又无缝联动</h2>
            <p>默认首屏直达「矢量与图标」进入创作；图片工坊一站汇聚批处理、框选消除与 207 套拼图，全站单窗口一键传图。</p>
          </div>

          <div className="ws-bento-grid">
            {WORKSPACES.map((ws, idx) => {
              const Icon = ws.icon
              const isPrimary = ws.id === 'vector'
              return (
                <article
                  key={ws.id}
                  className={`ws-bento-card ws-spotlight ws-reveal${isPrimary ? ' is-primary' : ''} tone-${ws.tone}`}
                  data-reveal=""
                  style={{ ['--stagger' as string]: `${idx * 65}ms` }}
                  onPointerMove={handleSpotlightMove}
                >
                  <div className="ws-bento-top">
                    <div className="ws-bento-icon">
                      <Icon size={19} />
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

        {/* ── 统一外挂模型中心一览（3 列等高对称 + R2 加速条） ── */}
        <section className="ws-home-section">
          <div className="ws-home-sec-head ws-reveal" data-reveal="">
            <span className="ws-home-sec-eyebrow">ON-DEMAND MODELS</span>
            <h2>轻装上阵，三套外挂模型严格按需加速</h2>
            <p>
              打开网站不主动下载任何模型权重；需要时从自建 R2 按需拉取并持久写入浏览器本地缓存，点击顶栏「模型与外观」可随时管理或清空。
            </p>
          </div>

          <div className="ws-model-grid">
            {AI_MODELS.map((m, idx) => (
              <div
                key={m.id}
                className="ws-model-overview-card ws-spotlight ws-reveal"
                data-reveal=""
                style={{ ['--stagger' as string]: `${idx * 75}ms` }}
                onPointerMove={handleSpotlightMove}
              >
                <div className="ws-model-overview-head">
                  <strong>{m.name}</strong>
                  <span>{m.sizeLabel}</span>
                </div>
                <div className="ws-model-overview-meta">
                  <span>{m.backendHint}</span>
                  <span>协议：{m.license}</span>
                </div>
                <div className="ws-model-overview-scope">适用：{m.scope}</div>
              </div>
            ))}
          </div>

          <div className="ws-r2-strip ws-reveal" data-reveal="">
            <span className="ws-r2-strip-dot" />
            <span>
              音视频多线程 <strong>FFmpeg.wasm</strong> 内核亦已托管至自建 Cloudflare R2 按需高速拉取，无首次开屏负担。
            </span>
          </div>
        </section>

        {/* ── 个人创作者主页卡片（精简克制，仅保留 GitHub 主页图标入口） ── */}
        <section className="ws-home-section">
          <div className="ws-author-card ws-reveal" data-reveal="">
            <div className="ws-author-left">
              <div className="ws-author-avatar">
                <img src="/logo.svg" alt={APP_AUTHOR} />
              </div>
              <div className="ws-author-info">
                <div className="ws-author-eyebrow">独立创作者</div>
                <h2>{APP_AUTHOR}</h2>
                <p>
                  独立开发者与视觉工具制作者。热衷于用 WebAssembly、WebGPU 与现代前端工程构建「打开即用、零隐私顾虑、媲美桌面原生手感」的本地创作软件。
                  {APP_NAME} 将持续围绕矢量精绘、图像批处理、智能修图与音视频工作流不断打磨。
                </p>
                <div className="ws-author-tags">
                  {STACK_TAGS.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="ws-author-actions">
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

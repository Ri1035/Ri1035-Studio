import { Link } from 'react-router'
import {
  ArrowRight,
  Cpu,
  Eraser,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Mail,
  PenTool,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react'
import { AI_MODELS } from '../../engines/ai/modelHub'
import { APP_AUTHOR, APP_EMAIL, APP_NAME, APP_PROFILE, APP_VERSION } from '../../version'
import './home.css'

const CURRENT_YEAR = new Date().getFullYear()

const WORKSPACES = [
  {
    id: 'vector',
    to: '/',
    icon: PenTool,
    badge: '开屏主力 · 已就绪',
    ready: true,
    featured: true,
    title: '矢量与图标工作台',
    summary:
      '亚像素精绘矢量化、resvg 高精度栅格化、纯色连通保护去背景、SVGO v4 深度无损优化，以及 1:1 全套应用图标（SVG / PNG / ICO / ICNS / ZIP）一站直出。',
    chips: [
      { label: '位图 → 矢量', to: '/?tab=r2v' },
      { label: '1:1 图标生成', to: '/?tab=icon' },
      { label: '去背景', to: '/?tab=matte' },
      { label: '矢量 → 位图', to: '/?tab=v2r' },
      { label: 'SVGO 优化', to: '/?tab=opt' },
    ],
  },
  {
    id: 'photo',
    to: '/photo',
    icon: ImageIcon,
    badge: '已就绪 · 12 项批处理',
    ready: true,
    title: '图片工坊',
    summary:
      '修改尺寸、多段无损 DPI 写入、拖拽裁剪、九宫格切图、WASM 压缩/指定体积、GIF 压缩、格式互转、水印滤镜与共享 R2 IS-Net 批量抠图。',
    chips: [
      { label: '无损 DPI', to: '/photo?mode=dpi' },
      { label: '指定大小', to: '/photo?mode=target-size' },
      { label: '批量抠图', to: '/photo?mode=remove-bg' },
    ],
  },
  {
    id: 'eraser',
    to: '/eraser',
    icon: Eraser,
    badge: '已就绪 · 框外无损',
    ready: true,
    title: '框选消除',
    summary:
      '矩形框选去除水印、文字与杂物，框外像素逐字节无损导出 PNG；默认毫秒级 PatchMatch 零下载，按需切换多核 WASM LaMa 精细模型与浮动贴纸。',
    chips: [
      { label: 'PatchMatch 零流量', to: '/eraser' },
      { label: '多核 LaMa', to: '/eraser' },
    ],
  },
  {
    id: 'collage',
    to: '/collage',
    icon: LayoutGrid,
    badge: '已就绪 · 207 套布局',
    ready: true,
    title: '拼图工坊',
    summary:
      '1~16 张图片网格拼图、原图比例不裁切拼图与长拼图交叉渐变拼接切片；支持自由文字、水印与跨工坊共享的本地透明贴纸素材库。',
    chips: [
      { label: '207 套网格', to: '/collage' },
      { label: '长拼图切片', to: '/collage' },
    ],
  },
  {
    id: 'video',
    to: '/video',
    icon: Film,
    badge: '已就绪 · 52 项工具',
    ready: true,
    title: '音视频工坊',
    summary:
      '基于多线程 FFmpeg.wasm 与原生 WebCodecs 的本地剪辑转码台，支持格式互转、无损裁剪拼接、抽帧与 GIF 生成，结果直发视觉工坊。',
    chips: [
      { label: '视频转码', to: '/video/tool/video-converter' },
      { label: '视频转 GIF', to: '/video/tool/video-to-gif' },
      { label: '多线程 FFmpeg', to: '/video' },
    ],
  },
  {
    id: 'tools',
    to: '/tools',
    icon: Wrench,
    badge: '已就绪 · 20 款工具',
    ready: true,
    title: '开发工具',
    summary:
      'JSON、编码哈希、JWT、Crontab、配色取色、代码美化图片、二维码条码与 Markdown/Mermaid/KaTeX 全路由按需懒加载。',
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
    desc: '全站基于 WebAssembly、Canvas 2D 与 WebGPU 在本机浏览器执行，任何原图、矢量稿与音视频永不离开你的设备。',
  },
  {
    icon: Zap,
    title: '单窗口内存零拷贝',
    desc: '去背景、修图、框选消除、拼图与图标生成之间直接通过内存总线流转 File/Blob，告别反复导出再上传。',
  },
  {
    icon: Cpu,
    title: '按需外挂模型中心',
    desc: '首屏永远 0 字节 AI 流量；超分、IS-Net 抠图与多核 LaMa 统一托管于 R2 并持久缓存，跨工坊共享一份权重。',
  },
  {
    icon: Layers,
    title: '工坊自治 · 独立精进',
    desc: '纯算力内核与界面彻底解耦、工坊级错误边界隔离与零直连门禁，未来任意单个工坊皆可独立升级演进。',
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

export default function HomeWorkspace() {
  return (
    <div className="ws-home">
      <div className="ws-home-inner">
        {/* ── Hero 营销展示区（Sketch 官网宽阔留白与高对比排版美学） ── */}
        <section className="ws-home-hero">
          <div className="ws-home-glow" aria-hidden="true" />
          <div className="ws-home-kicker">
            <Sparkles size={13} />
            <span>
              {APP_NAME} {APP_VERSION} · 纯本地创作工作室
            </span>
          </div>

          <h1 className="ws-home-headline">
            矢量、图像与多媒体创作
            <br />
            <span className="ws-home-headline-accent">在一个窗口里顺滑完成</span>
          </h1>

          <p className="ws-home-sub">
            为设计师、独立开发者与内容创作者打造的纯本地工作台。免安装、零上传，融合亚像素精绘矢量化、无损批处理、框选消除与拼图排版，首屏轻盈秒开，外挂模型严格按需加速。
          </p>

          <div className="ws-home-cta-row">
            <Link to="/" className="ws-home-btn-primary">
              <span>进入矢量与图标工作台</span>
              <ArrowRight size={16} />
            </Link>
            <a href="#studio-matrix" className="ws-home-btn-ghost">
              浏览全部工坊
            </a>
          </div>

          {/* ── 拟真工作台微缩预览画框（纯矢量构造，零图片负担，随亮/暗主题响应） ── */}
          <div className="ws-home-showcase" aria-label="工作台三栏界面示意">
            <div className="ws-mock-chrome">
              <div className="ws-mock-lights" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="ws-mock-pills">
                <span className="is-on">矢量与图标</span>
                <span>图片工坊</span>
                <span>框选消除</span>
                <span>拼图工坊</span>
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
                  />
                  <path
                    d="M114 152 C146 62, 206 58, 224 114 C242 168, 286 154, 314 78"
                    stroke="url(#skHeroGrad)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <line x1="114" y1="152" x2="146" y2="62" stroke="#2192EB" strokeOpacity="0.6" strokeWidth="1.2" />
                  <line x1="224" y1="114" x2="286" y2="154" stroke="#FF7B95" strokeOpacity="0.65" strokeWidth="1.2" />
                  <circle cx="146" cy="62" r="4" fill="#2192EB" />
                  <circle cx="286" cy="154" r="4" fill="#FF7B95" />
                  <rect x="109" y="147" width="10" height="10" rx="2" fill="var(--sk-surface)" stroke="#2192EB" strokeWidth="2" />
                  <rect x="219" y="109" width="10" height="10" rx="2" fill="var(--sk-surface)" stroke="#2192EB" strokeWidth="2" />
                  <rect x="309" y="73" width="10" height="10" rx="2" fill="var(--sk-surface)" stroke="#FF7B95" strokeWidth="2" />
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

        {/* ── 四大核心架构亮点 ── */}
        <section className="ws-home-section">
          <div className="ws-home-pillars">
            {PILLARS.map((item) => {
              const Icon = item.icon
              return (
                <article key={item.title} className="ws-pillar-card">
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

        {/* ── Bento Grid 六大工坊能力矩阵 ── */}
        <section id="studio-matrix" className="ws-home-section">
          <div className="ws-home-sec-head">
            <span className="ws-home-sec-eyebrow">WORKSPACES</span>
            <h2>六大独立工坊，彼此隔离又无缝联动</h2>
            <p>默认首屏直达「矢量与图标」进入创作；所有工坊均按路由懒加载，随时一键切换与传图。</p>
          </div>

          <div className="ws-bento-grid">
            {WORKSPACES.map((ws) => {
              const Icon = ws.icon
              return (
                <article
                  key={ws.id}
                  className={`ws-bento-card${'featured' in ws && ws.featured ? ' is-featured' : ''}${ws.ready ? '' : ' is-planned'}`}
                >
                  <div className="ws-bento-top">
                    <div className="ws-bento-icon">
                      <Icon size={19} />
                    </div>
                    <span className={`ws-bento-badge${ws.ready ? ' is-ready' : ''}`}>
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
                      <span>{ws.ready ? '打开工作台' : '查看规划'}</span>
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        {/* ── 统一外挂模型中心一览 ── */}
        <section className="ws-home-section">
          <div className="ws-home-sec-head">
            <span className="ws-home-sec-eyebrow">ON-DEMAND MODELS</span>
            <h2>轻装上阵，三套外挂模型严格按需加速</h2>
            <p>
              打开网站不主动下载任何模型权重；需要时从自建 R2 按需拉取并持久写入浏览器本地缓存，在顶栏「模型中心」可随时管理或清空。
            </p>
          </div>

          <div className="ws-model-grid">
            {AI_MODELS.map((m) => (
              <div key={m.id} className="ws-model-overview-card">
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
        </section>

        {/* ── 个人创作者主页卡片（Ri1035） ── */}
        <section className="ws-home-section">
          <div className="ws-author-card">
            <div className="ws-author-left">
              <div className="ws-author-avatar">
                <img src="/logo.svg" alt={APP_AUTHOR} />
              </div>
              <div className="ws-author-info">
                <div className="ws-author-eyebrow">个人主页 · 独立创作者</div>
                <h2>{APP_AUTHOR}</h2>
                <p>
                  独立开发者与视觉工具制作者。热衷于用 WebAssembly、WebGPU 与现代前端工程构建「打开即用、零隐私顾虑、媲美桌面原生手感」的本地创作软件。
                  {APP_NAME} 将长期围绕矢量精绘、图像批处理、智能修图与音视频工作流持续打磨。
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
                className="ws-home-btn-primary"
              >
                <ExternalLink size={15} />
                <span>访问 GitHub 主页</span>
              </a>
              <a href={`mailto:${APP_EMAIL}`} className="ws-home-btn-ghost">
                <Mail size={15} />
                <span>{APP_EMAIL}</span>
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
            <Link to="/eraser">框选消除</Link>
            <Link to="/collage">拼图工坊</Link>
          </div>
        </footer>
      </div>
    </div>
  )
}

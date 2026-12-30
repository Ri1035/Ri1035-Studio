import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  FileImage,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Scissors,
  Shapes,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react'
import type { VectorSubTab } from '../../engines/vector/types'
import { useSidebarStore } from '../../shared/sidebarStore'
import { useStudioTransfer } from '../../shared/transferStore'
import { useGlobalFileDrop } from '../../shared/useGlobalFileDrop'
import { IconPanel } from './IconPanel'
import { MattePanel } from './MattePanel'
import { OptPanel } from './OptPanel'
import { R2vPanel } from './R2vPanel'
import { V2rPanel } from './V2rPanel'

const SUB_TABS: { id: VectorSubTab; label: string; sub: string; icon: typeof PenTool }[] = [
  { id: 'r2v', label: '位图 → 矢量', sub: '亚像素精绘 · 渐变拟合', icon: PenTool },
  { id: 'icon', label: '图标生成', sub: '1:1 全平台图标套件', icon: Shapes },
  { id: 'matte', label: '去背景', sub: '纯色保护 · IS-Net', icon: Scissors },
  { id: 'v2r', label: '矢量 → 位图', sub: 'resvg 高精度渲染', icon: FileImage },
  { id: 'opt', label: '优化压缩', sub: 'SVGO v4 无损清洁', icon: Sparkles },
]

const VALID_TABS = new Set<VectorSubTab>(['r2v', 'v2r', 'matte', 'opt', 'icon'])

export default function VectorWorkspace() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const paramTab = searchParams.get('tab') as VectorSubTab | null
  const activeTab: VectorSubTab = paramTab && VALID_TABS.has(paramTab) ? paramTab : 'r2v'

  const [notice, setNotice] = useState<{ msg: string; kind: 'err' | 'info' } | null>(null)
  const [r2vSvg, setR2vSvg] = useState<{ svg: string; fileName: string } | null>(null)
  const [incomingByTab, setIncomingByTab] = useState<Partial<Record<VectorSubTab, File[]>>>({})

  const sendFile = useStudioTransfer((s) => s.sendFile)
  const consumeTransfer = useStudioTransfer((s) => s.consume)
  const railCollapsed = useSidebarStore((s) => s.collapsed.vector)
  const toggleSidebar = useSidebarStore((s) => s.toggle)

  const setTab = useCallback(
    (tab: VectorSubTab) => {
      if (tab === 'r2v') setSearchParams({}, { replace: true })
      else setSearchParams({ tab }, { replace: true })
    },
    [setSearchParams],
  )

  const showNotice = useCallback((msg: string, kind: 'err' | 'info' = 'err') => {
    setNotice({ msg, kind })
  }, [])

  /* 接收其他工坊通过内存总线传入的素材 */
  useEffect(() => {
    const targets: [VectorSubTab, 'vector-r2v' | 'vector-v2r' | 'vector-matte' | 'vector-opt' | 'vector-icon'][] = [
      ['r2v', 'vector-r2v'],
      ['v2r', 'vector-v2r'],
      ['matte', 'vector-matte'],
      ['opt', 'vector-opt'],
      ['icon', 'vector-icon'],
    ]
    for (const [tab, key] of targets) {
      const payload = consumeTransfer(key)
      if (payload?.files.length) {
        const timer = setTimeout(() => {
          setTab(tab)
          setIncomingByTab((prev) => ({ ...prev, [tab]: payload.files }))
        }, 0)
        return () => clearTimeout(timer)
      }
    }
  }, [consumeTransfer, setTab])

  const routeIncomingFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return
      setIncomingByTab((prev) => ({ ...prev, [activeTab]: files }))
    },
    [activeTab],
  )

  const { dragging, dismiss } = useGlobalFileDrop({
    onDropFiles: (list) => routeIncomingFiles(Array.from(list)),
  })

  /* 全局 Ctrl+V 剪贴板粘贴图片直达当前子工作台 */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const pasted: File[] = []
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile()
          if (f) pasted.push(f)
        }
      }
      if (pasted.length) routeIncomingFiles(pasted)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [routeIncomingFiles])

  const handleSendToTab = useCallback(
    (tab: VectorSubTab, file: File) => {
      setTab(tab)
      setIncomingByTab((prev) => ({ ...prev, [tab]: [file] }))
    },
    [setTab],
  )

  const handleSendToStudio = useCallback(
    (dest: 'photo' | 'eraser' | 'collage', file: File) => {
      sendFile(dest, file, '矢量与图标')
      navigate(dest === 'photo' ? '/photo' : `/photo?mode=${dest}`)
    },
    [navigate, sendFile],
  )

  const clearIncoming = useCallback((tab: VectorSubTab) => {
    setIncomingByTab((prev) => {
      if (!prev[tab]) return prev
      const next = { ...prev }
      delete next[tab]
      return next
    })
  }, [])

  return (
    <div className={`sk-studio${railCollapsed ? ' is-rail-collapsed' : ''}`}>
      <aside className="sk-rail" aria-label="矢量工具导航">
        <div>
          <div className="sk-rail-head">
            <div className="sk-rail-group-title">矢量与图标</div>
            <button
              type="button"
              className="sk-sidebar-toggle"
              onClick={() => toggleSidebar('vector')}
              title={railCollapsed ? '展开侧栏 (Ctrl+B)' : '收起侧栏 (Ctrl+B)'}
              aria-label={railCollapsed ? '展开矢量工具侧栏' : '收起矢量工具侧栏'}
              aria-expanded={!railCollapsed}
            >
              {railCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            </button>
          </div>
          <div className="sk-rail-list" role="tablist">
            {SUB_TABS.map((item) => {
              const Icon = item.icon
              const on = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  title={railCollapsed ? `${item.label} · ${item.sub}` : undefined}
                  className={`sk-rail-btn${on ? ' is-active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={16} style={{ flex: 'none' }} />
                  <span className="sk-rail-btn-label-wrap" style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', lineHeight: 1.25 }}>{item.label}</span>
                    <span className="sk-rail-btn-sub">{item.sub}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="sk-rail-footer">
          <div className="sk-rail-status">
            <span className="sk-dot ok" />
            <span>精绘引擎就绪</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--sk-text-3)' }}>
            <ShieldCheck size={13} style={{ color: 'var(--sk-ok)', flex: 'none' }} />
            <span>本地处理 · 零上传</span>
          </div>
        </div>
      </aside>

      {activeTab === 'r2v' && (
        <R2vPanel
          incomingFile={incomingByTab.r2v?.[0] ?? null}
          onConsumedIncoming={() => clearIncoming('r2v')}
          onSvgReady={(svg, fileName) => setR2vSvg({ svg, fileName })}
          onSendToTab={handleSendToTab}
          onNotice={showNotice}
        />
      )}
      {activeTab === 'icon' && (
        <IconPanel
          incomingFiles={incomingByTab.icon ?? null}
          onConsumedIncoming={() => clearIncoming('icon')}
          r2vSvg={r2vSvg}
          onSendToStudio={handleSendToStudio}
          onNotice={showNotice}
        />
      )}
      {activeTab === 'matte' && (
        <MattePanel
          incomingFile={incomingByTab.matte?.[0] ?? null}
          onConsumedIncoming={() => clearIncoming('matte')}
          onSendToTab={handleSendToTab}
          onSendToStudio={handleSendToStudio}
          onNotice={showNotice}
        />
      )}
      {activeTab === 'v2r' && (
        <V2rPanel
          incomingFile={incomingByTab.v2r?.[0] ?? null}
          onConsumedIncoming={() => clearIncoming('v2r')}
          onSendToTab={handleSendToTab}
          onNotice={showNotice}
        />
      )}
      {activeTab === 'opt' && (
        <OptPanel
          incomingFile={incomingByTab.opt?.[0] ?? null}
          onConsumedIncoming={() => clearIncoming('opt')}
          onSendToTab={handleSendToTab}
          onNotice={showNotice}
        />
      )}

      {notice && (
        <div className={`sk-notice${notice.kind === 'err' ? ' is-err' : ''}`} role="status">
          <span>{notice.msg}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="关闭提示">
            <X size={14} />
          </button>
        </div>
      )}

      {dragging && (
        <div className="sk-drop-overlay" onClick={dismiss}>
          <div className="sk-drop-card">
            <UploadCloud size={32} style={{ color: 'var(--sk-accent)' }} />
            <div style={{ fontSize: 15, fontWeight: 600 }}>松手即可导入当前工作台</div>
            <div style={{ fontSize: 12, color: 'var(--sk-text-3)' }}>支持 PNG · JPG · WebP · SVG · SVGZ（按 Esc 取消）</div>
          </div>
        </div>
      )}
    </div>
  )
}

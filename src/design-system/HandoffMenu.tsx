import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ChevronDown, Eraser, Image as ImageIcon, LayoutGrid, PenTool, Send, Sparkles } from 'lucide-react'
import { getHandoffTargets, type HandoffKind } from '../shared/handoffRegistry'
import { useStudioTransfer, type TransferTarget } from '../shared/transferStore'

interface Props {
  /** 待发送素材类型，用于自动过滤兼容的目标工坊 */
  kind?: HandoffKind
  /** 排除的目标（通常是当前所在工坊） */
  exclude?: TransferTarget | TransferTarget[]
  /** 仅允许显示指定目标（可选，保持声明顺序） */
  allow?: TransferTarget[]
  /** 点击具体目标时按需生成 File 列表（懒导出，不阻塞渲染） */
  getFiles: () => Promise<File[]> | File[]
  sourceLabel?: string
  buttonLabel?: string
  disabled?: boolean
  size?: 'xs' | 'sm'
  align?: 'left' | 'right'
  placement?: 'down' | 'up'
}

function targetIcon(target: TransferTarget) {
  if (target === 'photo') return ImageIcon
  if (target === 'eraser') return Eraser
  if (target === 'collage') return LayoutGrid
  if (target === 'vector-icon' || target === 'vector-matte') return Sparkles
  return PenTool
}

/**
 * 通用跨工坊内存零拷贝流转菜单。
 * 点击目标后直接将 File/Blob 写入内存总线并单窗口切换至目标工坊。
 */
export function HandoffMenu({
  kind = 'raster',
  exclude,
  allow,
  getFiles,
  sourceLabel,
  buttonLabel = '发送到',
  disabled = false,
  size = 'xs',
  align = 'right',
  placement = 'down',
}: Props) {
  const navigate = useNavigate()
  const sendFiles = useStudioTransfer((s) => s.sendFiles)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const allTargets = getHandoffTargets({ kind, exclude })
  const targets = allow
    ? allow
        .map((t) => allTargets.find((item) => item.target === t))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
    : allTargets

  if (targets.length === 0) return null

  const handlePick = async (target: TransferTarget, route: string, multiple: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      const files = await getFiles()
      if (!files.length) return
      const payload = multiple ? files : [files[0]]
      sendFiles(target, payload, sourceLabel)
      setOpen(false)
      navigate(route)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={wrapRef} className="sk-handoff-wrap">
      <button
        type="button"
        className={`sk-btn sk-btn-ghost${size === 'xs' ? ' sk-btn-xs' : ''}`}
        disabled={disabled || busy}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <Send size={size === 'xs' ? 12 : 13} />
        <span>{busy ? '流转中…' : buttonLabel}</span>
        <ChevronDown size={12} />
      </button>

      {open && (
        <div
          className={`sk-handoff-popover${align === 'left' ? ' is-left' : ''}${placement === 'up' ? ' is-up' : ''}`}
          role="menu"
          aria-label="跨工坊内存流转目标"
        >
          <div className="sk-handoff-head">内存零拷贝直发</div>
          {targets.map((item) => {
            const Icon = targetIcon(item.target)
            return (
              <button
                key={item.target}
                type="button"
                role="menuitem"
                className="sk-handoff-item"
                disabled={busy}
                onClick={() => void handlePick(item.target, item.route, item.multiple)}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

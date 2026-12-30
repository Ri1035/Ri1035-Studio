import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Clock,
  Compass,
  Cpu,
  Film,
  Image as ImageIcon,
  PenTool,
  Search,
  Wrench,
  X,
} from 'lucide-react'
import {
  STUDIO_COMMANDS,
  searchStudioCommands,
  TOTAL_STUDIO_TOOLS,
  type CommandEntry,
  type CommandGroupId,
} from '../shared/commandIndex'
import { useRecentToolsStore } from '../shared/recentToolsStore'

interface Props {
  open: boolean
  onClose: () => void
  onSelectEntry: (entry: CommandEntry) => void
  onHoverRoute?: (route: string) => void
}

function groupIcon(group: CommandGroupId) {
  switch (group) {
    case 'vector':
      return PenTool
    case 'photo':
      return ImageIcon
    case 'video':
      return Film
    case 'tools':
      return Wrench
    case 'system':
      return Cpu
  }
}

export function CommandPaletteModal({ open, onClose, onSelectEntry, onHoverRoute }: Props) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const recentIds = useRecentToolsStore((s) => s.ids)
  const clearRecent = useRecentToolsStore((s) => s.clear)

  const isBlankQuery = query.trim().length === 0

  const { results, recentCount } = useMemo(() => {
    if (!isBlankQuery) {
      return { results: searchStudioCommands(query, 28), recentCount: 0 }
    }
    const recentEntries = recentIds
      .map((id) => STUDIO_COMMANDS.find((c) => c.id === id))
      .filter((c): c is CommandEntry => Boolean(c))
    const recentSet = new Set(recentEntries.map((c) => c.id))
    const featured = searchStudioCommands('', 20).filter((c) => !recentSet.has(c.id))
    return {
      results: [...recentEntries, ...featured],
      recentCount: recentEntries.length,
    }
  }, [isBlankQuery, query, recentIds])

  const safeIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open || !listRef.current) return
    const el = listRef.current.querySelector<HTMLElement>(`[data-cmd-idx="${safeIndex}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [open, safeIndex])

  if (!open) return null

  const pick = (entry: CommandEntry) => {
    setQuery('')
    setActiveIndex(0)
    onClose()
    onSelectEntry(entry)
  }

  return (
    <div
      className="sk-modal-backdrop sk-cmd-backdrop"
      onClick={() => {
        setQuery('')
        onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label="全局工具快速检索"
    >
      <div
        className="sk-cmd-dialog sk-modal-animate"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            setQuery('')
            onClose()
          } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0))
          } else if (e.key === 'Enter' && results[safeIndex]) {
            e.preventDefault()
            pick(results[safeIndex])
          }
        }}
      >
        <div className="sk-cmd-input-row">
          <Search size={16} className="sk-cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="sk-cmd-input"
            placeholder={`搜索全站 ${TOTAL_STUDIO_TOOLS} 个本地工具（如：去水印、改 DPI、九宫格、转 GIF、二维码）…`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
          />
          {query && (
            <button
              type="button"
              className="sk-cmd-clear"
              aria-label="清空搜索"
              onClick={() => {
                setQuery('')
                setActiveIndex(0)
                inputRef.current?.focus()
              }}
            >
              <X size={14} />
            </button>
          )}
          <kbd className="sk-cmd-kbd">ESC</kbd>
        </div>

        <div className="sk-cmd-list" ref={listRef} role="listbox">
          {results.length === 0 ? (
            <div className="sk-cmd-empty">
              <Compass size={22} />
              <span>未找到与「{query}」匹配的工具，换个关键词试试</span>
            </div>
          ) : (
            results.map((entry, idx) => {
              const Icon = groupIcon(entry.group)
              const active = idx === safeIndex
              const showRecentHead = isBlankQuery && recentCount > 0 && idx === 0
              const showFeaturedHead = isBlankQuery && recentCount > 0 && idx === recentCount
              return (
                <div key={entry.id}>
                  {showRecentHead && (
                    <div className="sk-cmd-section-head">
                      <span>
                        <Clock size={11} /> 最近使用
                      </span>
                      <button
                        type="button"
                        className="sk-cmd-section-clear"
                        onClick={() => clearRecent()}
                      >
                        清除记录
                      </button>
                    </div>
                  )}
                  {showFeaturedHead && (
                    <div className="sk-cmd-section-head">
                      <span>常用推荐</span>
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-cmd-idx={idx}
                    className={`sk-cmd-item${active ? ' is-active' : ''}`}
                    onMouseEnter={() => {
                      setActiveIndex(idx)
                      if (entry.route) onHoverRoute?.(entry.route)
                    }}
                    onClick={() => pick(entry)}
                  >
                    <span className={`sk-cmd-icon group-${entry.group}`}>
                      <Icon size={15} />
                    </span>
                    <span className="sk-cmd-text">
                      <span className="sk-cmd-title-row">
                        <strong>{entry.title}</strong>
                        <span className="sk-cmd-group">{entry.groupLabel}</span>
                      </span>
                      <small>{entry.desc}</small>
                    </span>
                    <ArrowRight size={13} className="sk-cmd-arrow" />
                  </button>
                </div>
              )
            })
          )}
        </div>

        <div className="sk-cmd-foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> 切换 · <kbd>Enter</kbd> 直达 · <kbd>Ctrl+B</kbd> 收起侧栏 ·{' '}
            <kbd>?</kbd> 快捷键
          </span>
          <span>共 {TOTAL_STUDIO_TOOLS} 项本地工具 · 零上传</span>
        </div>
      </div>
    </div>
  )
}

import { type ComponentType, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { AlertCircle, History, PanelLeftClose, PanelLeftOpen, Search, Star, X } from 'lucide-react'
import { CATEGORY_LABELS, getToolById, type ToolCategory } from '../../../engines/video/data/tools'
import {
  resolveVideoWorkbench,
  TOTAL_VIDEO_WORKBENCHES,
  VIDEO_WORKBENCHES,
  type VideoWorkbenchMeta,
  type WorkbenchSubTool,
} from '../../../engines/video/data/workbenches'
import { SubpageTransitionStage } from '../../../design-system/PageTransitionLoader'
import { useSidebarStore } from '../../../shared/sidebarStore'
import { ActiveVideoToolContext } from './ActiveToolContext'
import { useFavorites } from '../hooks/useFavorites'
import HistoryPanel from './HistoryPanel'
import ErrorLogPanel from './ErrorLogPanel'
import { ToolIcon } from './ToolIcon'
import GenericToolPage from '../tools/GenericToolPage'
import { VideoConverter, StreamCopy, ExtractAudio, VideoCompress, VideoResize, AudioCompress, RemoveSubtitles } from '../tools/simple-special'
import { BatchTranscode, BatchCompress, VideoMerger, AudioMerger, ImageToVideo, ImageToGif } from '../tools/multi-file'
import { VideoTrimmer, VideoSplitter, AudioTrimmer } from '../tools/timeline'
import { VideoCrop, AddWatermark, RemoveWatermark, VideoColor, AddText, AddSubtitles } from '../tools/visual-edit'
import { VideoToGif } from '../tools/gif-tools'
import { ThumbnailExtract, AddBgm } from '../tools/misc'
import { AudioConverter, AudioDenoiseTool, VocalSeparationTool } from '../tools/audio-studio'
import '../video.css'

type FilterCat = 'all' | 'favorites' | ToolCategory

const CATEGORY_ORDER: ToolCategory[] = ['convert', 'video', 'audio']
const LAST_VIDEO_TOOL_KEY = 'ri1035_video_last_v1'

const SPECIAL_COMPONENTS: Record<string, ComponentType> = {
  'stream-copy': StreamCopy,
  'extract-audio': ExtractAudio,
  'video-compress': VideoCompress,
  'video-resize': VideoResize,
  'audio-compress': AudioCompress,
  'remove-subtitles': RemoveSubtitles,
  'batch-transcode': BatchTranscode,
  'batch-compress': BatchCompress,
  'video-merger': VideoMerger,
  'audio-merger': AudioMerger,
  'image-to-video': ImageToVideo,
  'image-to-gif': ImageToGif,
  'video-trimmer': VideoTrimmer,
  'video-splitter': VideoSplitter,
  'audio-trimmer': AudioTrimmer,
  'video-crop': VideoCrop,
  'add-watermark': AddWatermark,
  'remove-watermark': RemoveWatermark,
  'video-color': VideoColor,
  'add-text': AddText,
  'add-subtitles': AddSubtitles,
  'video-to-gif': VideoToGif,
  'thumbnail-extract': ThumbnailExtract,
  'add-bgm': AddBgm,
  'audio-denoise': AudioDenoiseTool,
  'vocal-separation': VocalSeparationTool,
}

function loadLastVideoToolId(): string {
  try {
    const saved = localStorage.getItem(LAST_VIDEO_TOOL_KEY)
    if (saved && saved !== 'gif-compress' && resolveVideoWorkbench(saved)) return saved
  } catch {
    /* ignore */
  }
  return 'video-converter'
}

interface FilteredWorkbenchItem {
  wb: VideoWorkbenchMeta
  matchedSubs: WorkbenchSubTool[]
}

/** 持久化精简双栏音视频工作台（11 个核心工作台 + 右侧功能框顶部子功能菜单，100% 兼容全部历史 52 路由） */
export function VideoWorkbench() {
  const { id: paramId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const resolvedId = paramId ?? loadLastVideoToolId()

  const resolvedRoute = useMemo(() => resolveVideoWorkbench(resolvedId), [resolvedId])
  const activeWorkbench = resolvedRoute?.workbench ?? null
  const activeSubId = resolvedRoute?.subToolId ?? ''
  const presetFormat = resolvedRoute?.presetFormat
  const activeTool = activeSubId ? getToolById(activeSubId) : undefined
  const activeSubMeta = activeWorkbench?.subTools.find((s) => s.id === activeSubId) ?? activeWorkbench?.subTools[0]

  const { favorites, toggleFavorite, isFavorite } = useFavorites()
  const sidebarCollapsed = useSidebarStore((s) => s.collapsed.video)
  const toggleSidebar = useSidebarStore((s) => s.toggle)
  const [cat, setCat] = useState<FilterCat>('all')
  const [query, setQuery] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [showErrors, setShowErrors] = useState(false)

  useEffect(() => {
    if (!activeSubId || resolvedId === 'gif-compress') return
    try {
      localStorage.setItem(LAST_VIDEO_TOOL_KEY, activeSubId)
    } catch {
      /* ignore */
    }
  }, [activeSubId, resolvedId])

  const isWorkbenchFav = (wb: VideoWorkbenchMeta) =>
    isFavorite(wb.id) || wb.subTools.some((s) => favorites.includes(s.id))

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()

    const filterWb = (wb: VideoWorkbenchMeta): FilteredWorkbenchItem | null => {
      if (!q) return { wb, matchedSubs: [] }
      const wbHit =
        wb.name.toLowerCase().includes(q) ||
        wb.nameEn.toLowerCase().includes(q) ||
        wb.description.toLowerCase().includes(q) ||
        wb.tags.some((t) => t.toLowerCase().includes(q))
      const matchedSubs = wb.subTools.filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.desc.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.keywords?.some((k) => k.toLowerCase().includes(q)) ?? false),
      )
      if (!wbHit && matchedSubs.length === 0) return null
      return { wb, matchedSubs }
    }

    if (cat === 'favorites') {
      const items = VIDEO_WORKBENCHES.filter((wb) => isFavorite(wb.id) || wb.subTools.some((s) => favorites.includes(s.id)))
        .map(filterWb)
        .filter((x): x is FilteredWorkbenchItem => Boolean(x))
      return items.length > 0 ? [{ key: 'favorites', label: '我的收藏', items }] : []
    }

    const cats = cat === 'all' ? CATEGORY_ORDER : [cat]
    return cats
      .map((c) => ({
        key: c,
        label: CATEGORY_LABELS[c].zh,
        items: VIDEO_WORKBENCHES.filter((wb) => wb.category === c)
          .map(filterWb)
          .filter((x): x is FilteredWorkbenchItem => Boolean(x)),
      }))
      .filter((g) => g.items.length > 0)
  }, [cat, favorites, isFavorite, query])

  // GIF 压缩统一由图片工坊的高速 gifsicle 引擎承接
  if (resolvedId === 'gif-compress') {
    return <Navigate to="/photo?mode=gif" replace />
  }

  const activeFav = activeWorkbench ? isWorkbenchFav(activeWorkbench) : false
  const SpecialComponent = activeSubId ? SPECIAL_COMPONENTS[activeSubId] : undefined

  const renderActiveContent = () => {
    if (!activeTool) {
      return (
        <div className="video-not-found">
          <p>该工具正在准备中</p>
        </div>
      )
    }
    if (activeSubId === 'video-converter') {
      return <VideoConverter key={`vc-${presetFormat ?? 'default'}`} defaultFormat={presetFormat} />
    }
    if (activeSubId === 'audio-converter') {
      return <AudioConverter key={`ac-${presetFormat ?? 'default'}`} defaultFormat={presetFormat} />
    }
    if (activeTool.pageType === 'generic') {
      return <GenericToolPage key={activeTool.id} forcedId={activeTool.id} />
    }
    if (SpecialComponent) {
      return <SpecialComponent key={activeTool.id} />
    }
    return (
      <div className="video-not-found">
        <p>该工具正在准备中</p>
      </div>
    )
  }

  return (
    <div className="ws-video video-scope">
      <div className={`video-workbench${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
        <aside className="video-sidebar" aria-label="音视频工具导航">
          <div className="video-sidebar-top">
            <div className="video-sidebar-search-row">
              <div className="video-search-box" style={{ flex: 1, minWidth: 0 }}>
                <Search size={14} className="video-search-icon" />
                <input
                  type="text"
                  className="video-search-input"
                  placeholder={`搜索 ${TOTAL_VIDEO_WORKBENCHES} 组音视频功能（如降噪 / 伴奏）…`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="video-search-clear"
                    aria-label="清空搜索"
                    onClick={() => setQuery('')}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="sk-sidebar-toggle"
                onClick={() => toggleSidebar('video')}
                title="收起左侧工具栏 (Ctrl+B)"
                aria-label="收起音视频工具栏"
                aria-expanded={!sidebarCollapsed}
              >
                <PanelLeftClose size={14} />
              </button>
            </div>

            <div className="video-cat-pills" role="tablist" aria-label="音视频分类">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'convert', label: '转换' },
                  { id: 'video', label: '视频' },
                  { id: 'audio', label: '音频' },
                  { id: 'favorites', label: '收藏' },
                ] as { id: FilterCat; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`video-cat-pill${cat === tab.id ? ' active' : ''}`}
                  onClick={() => setCat(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <nav className="video-sidebar-nav">
            {grouped.length === 0 ? (
              <p className="video-sidebar-empty">
                {cat === 'favorites' ? '暂未收藏功能组，点击星标即可收藏' : '未匹配到相关功能'}
              </p>
            ) : (
              grouped.map((g) => (
                <div key={g.key} className="video-nav-group">
                  <span className="video-nav-group-label">
                    <span>{g.label}</span>
                    <span>{g.items.length}</span>
                  </span>
                  {g.items.map(({ wb, matchedSubs }) => {
                    const isActive = activeWorkbench?.id === wb.id
                    const fav = isWorkbenchFav(wb)
                    const targetSub = matchedSubs[0]?.id ?? wb.subTools[0].id
                    return (
                      <div key={wb.id} className="video-nav-entry">
                        <div className={`video-nav-row${isActive ? ' active' : ''}`}>
                          <Link
                            to={`/video/tool/${targetSub}`}
                            className="video-nav-link"
                            aria-current={isActive ? 'page' : undefined}
                          >
                            <ToolIcon toolId={wb.id} category={wb.category} size={13} boxSize={24} />
                            <span className="video-nav-link-text">{wb.name}</span>
                            {wb.subTools.length > 1 && (
                              <span className="video-nav-count" title={`内置 ${wb.subTools.length} 项子功能`}>
                                {wb.subTools.length}
                              </span>
                            )}
                          </Link>
                          <button
                            type="button"
                            className={`video-fav-btn${fav ? ' is-fav' : ''}`}
                            title={fav ? '取消收藏' : '加入收藏'}
                            onClick={() => toggleFavorite(wb.id)}
                          >
                            <Star size={12} fill={fav ? '#f59e0b' : 'none'} />
                          </button>
                        </div>
                        {query.trim() && matchedSubs.length > 0 && wb.subTools.length > 1 && (
                          <div className="video-nav-subhits">
                            {matchedSubs.map((sub) => (
                              <Link
                                key={sub.id}
                                to={`/video/tool/${sub.id}`}
                                className={`video-nav-subhit${activeSubId === sub.id ? ' is-active' : ''}`}
                              >
                                {sub.label}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))
            )}
          </nav>

          <div className="video-sidebar-footer">
            <button type="button" className="video-foot-btn" onClick={() => setShowHistory(true)}>
              <History size={13} /> 处理历史
            </button>
            <button type="button" className="video-foot-btn" onClick={() => setShowErrors(true)}>
              <AlertCircle size={13} /> 错误日志
            </button>
          </div>
        </aside>

        <main className="video-main">
          {activeWorkbench && activeTool ? (
            <>
              <header className="video-main-header">
                <div className="video-main-title-wrap">
                  {sidebarCollapsed && (
                    <button
                      type="button"
                      className="sk-sidebar-toggle video-expand-btn"
                      onClick={() => toggleSidebar('video')}
                      title="展开左侧工具栏 (Ctrl+B)"
                      aria-label="展开音视频工具栏"
                    >
                      <PanelLeftOpen size={15} />
                    </button>
                  )}
                  <ToolIcon toolId={activeWorkbench.id} category={activeWorkbench.category} size={19} boxSize={40} />
                  <div>
                    <div className="video-main-title-row">
                      <h1 className="video-main-title">{activeWorkbench.name}</h1>
                      <span className="video-main-cat">{CATEGORY_LABELS[activeWorkbench.category].zh}</span>
                    </div>
                    <p className="video-main-desc">{activeSubMeta?.desc || activeWorkbench.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="apple-btn apple-btn-secondary apple-btn-sm"
                  onClick={() => toggleFavorite(activeWorkbench.id)}
                >
                  <Star size={14} color={activeFav ? '#f59e0b' : undefined} fill={activeFav ? '#f59e0b' : 'none'} />
                  {activeFav ? '已收藏' : '收藏'}
                </button>
              </header>

              {/* 功能框专属子菜单：同类多项操作收口为一排清爽胶囊，不再撑爆左侧栏 */}
              {activeWorkbench.subTools.length > 1 && (
                <div className="video-subnav-bar" role="tablist" aria-label={`${activeWorkbench.name}功能切换`}>
                  {activeWorkbench.subTools.map((sub) => {
                    const isCurrent = sub.id === activeSubId
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        className={`video-subnav-item${isCurrent ? ' is-active' : ''}`}
                        onClick={() => {
                          if (!isCurrent) navigate(`/video/tool/${sub.id}`)
                        }}
                      >
                        {sub.label}
                      </button>
                    )
                  })}
                </div>
              )}

              <div className="video-main-scroll">
                <ActiveVideoToolContext.Provider value={activeTool}>
                  <SubpageTransitionStage transitionKey={activeSubId}>
                    {renderActiveContent()}
                  </SubpageTransitionStage>
                </ActiveVideoToolContext.Provider>
              </div>
            </>
          ) : (
            <div className="video-not-found">
              <p>未找到对应音视频工具，请从左侧导航选择</p>
              <Link to="/video/tool/video-converter" className="btn-primary inline-flex">
                打开视频格式转换
              </Link>
            </div>
          )}
        </main>
      </div>

      {showHistory && <HistoryPanel onClose={() => setShowHistory(false)} />}
      {showErrors && <ErrorLogPanel onClose={() => setShowErrors(false)} />}
    </div>
  )
}

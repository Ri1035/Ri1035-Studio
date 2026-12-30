import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useMemo,
  type DragEvent,
  type ChangeEvent,
} from 'react'
import { Eye, EyeOff, FileAudio, FileVideo, UploadCloud, X } from 'lucide-react'
import { formatFileSize } from '../../../engines/video/lib/utils'

interface FileUploadProps {
  accept?: string
  multiple?: boolean
  onFilesSelected: (files: File[]) => void
  selectedFiles?: File[]
  onRemove?: (index: number) => void
  label?: string
  sublabel?: string
}

interface MediaMeta {
  key: string
  kind: 'video' | 'audio'
  duration?: number
  width?: number
  height?: number
}

function acceptBadges(accept: string): string[] {
  if (!accept || accept === '*') return ['MP4', 'WebM', 'MOV', 'MP3', 'WAV', '纯本地']
  if (accept.includes('video')) return ['MP4', 'WebM', 'MOV', 'MKV', 'AVI', '零上传']
  if (accept.includes('audio')) return ['MP3', 'WAV', 'FLAC', 'AAC', 'OGG', '零上传']
  if (accept.includes('image')) return ['PNG', 'JPG', 'WebP', 'GIF', '零上传']
  return ['纯本地引擎', '不上传云端']
}

function formatDuration(sec?: number): string | null {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return null
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function detectMediaKind(file: File): 'video' | 'audio' | null {
  if (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(file.name)) return 'video'
  if (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|aac|flac|m4a|opus)$/i.test(file.name)) return 'audio'
  return null
}

export default function FileUpload({
  accept = '*',
  multiple = false,
  onFilesSelected,
  selectedFiles = [],
  onRemove,
  label,
  sublabel,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [meta, setMeta] = useState<MediaMeta | null>(null)

  const singleFile = selectedFiles.length === 1 ? selectedFiles[0] : null
  const singleKind = singleFile ? detectMediaKind(singleFile) : null
  const singleKey = singleFile ? `${singleFile.name}:${singleFile.size}:${singleFile.lastModified}` : ''

  const previewUrl = useMemo(() => {
    if (!singleFile || !singleKind) return null
    return URL.createObjectURL(singleFile)
  }, [singleFile, singleKind])

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  // 无开销读取单文件原媒体时长与分辨率
  useEffect(() => {
    if (!previewUrl || !singleKind || !singleKey) return
    let alive = true
    const el = document.createElement(singleKind)
    el.preload = 'metadata'
    el.src = previewUrl
    const onLoaded = () => {
      if (!alive) return
      const next: MediaMeta = {
        key: singleKey,
        kind: singleKind,
        duration: Number.isFinite(el.duration) ? el.duration : undefined,
        width: el instanceof HTMLVideoElement && el.videoWidth > 0 ? el.videoWidth : undefined,
        height: el instanceof HTMLVideoElement && el.videoHeight > 0 ? el.videoHeight : undefined,
      }
      setMeta(next)
    }
    el.addEventListener('loadedmetadata', onLoaded, { once: true })
    return () => {
      alive = false
      el.removeAttribute('src')
      el.load()
    }
  }, [previewUrl, singleKind, singleKey])

  const activeMeta = meta && meta.key === singleKey ? meta : null

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) {
        setShowPreview(false)
        onFilesSelected(files)
      }
    },
    [onFilesSelected],
  )

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setShowPreview(false)
      onFilesSelected(files)
    }
    e.target.value = ''
  }

  const hasFiles = selectedFiles.length > 0
  const badges = acceptBadges(accept)
  const durationLabel = formatDuration(activeMeta?.duration)

  return (
    <div className={`video-upload-wrap${hasFiles ? ' has-files' : ' is-empty'}`}>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragging(false)
        }}
        onDrop={handleDrop}
        className={`video-dropzone${hasFiles ? ' is-compact' : ' is-hero'}${dragging ? ' is-dragging' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
        />
        <div className="video-dropzone-icon">
          <UploadCloud size={hasFiles ? 18 : 26} />
        </div>
        <div className="video-dropzone-copy">
          <p className="video-dropzone-title">
            {label ||
              (hasFiles
                ? multiple
                  ? '继续点击或拖拽添加更多文件'
                  : '点击或拖拽替换当前文件'
                : '点击选择或拖拽媒体文件到这里')}
          </p>
          <p className="video-dropzone-sub">
            {sublabel || '基于 FFmpeg.wasm 多线程与 WebCodecs，所有处理均在浏览器本地完成，文件绝不上传'}
          </p>
        </div>
        {!hasFiles && (
          <div className="video-dropzone-badges" aria-hidden="true">
            {badges.map((b) => (
              <span key={b} className="video-dropzone-badge">
                {b}
              </span>
            ))}
          </div>
        )}
      </div>

      {hasFiles && (
        <div className="mt-4 space-y-2.5">
          {selectedFiles.map((file, i) => {
            const isSingle = selectedFiles.length === 1 && i === 0
            const isAudio = detectMediaKind(file) === 'audio'
            return (
              <div key={`${file.name}-${i}`} className="video-file-card animate-fade-in">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {isAudio ? (
                      <FileAudio size={18} style={{ color: 'var(--ks-accent)', flexShrink: 0 }} />
                    ) : (
                      <FileVideo size={18} style={{ color: 'var(--ks-accent)', flexShrink: 0 }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate" style={{ margin: 0 }}>
                        {file.name}
                      </p>
                      <div className="video-file-meta">
                        <span>{formatFileSize(file.size)}</span>
                        {isSingle && activeMeta?.width && activeMeta?.height && (
                          <span>
                            · {activeMeta.width}×{activeMeta.height}
                          </span>
                        )}
                        {isSingle && durationLabel && <span>· {durationLabel}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {isSingle && previewUrl && (
                      <button
                        type="button"
                        className="video-preview-toggle"
                        onClick={() => setShowPreview((v) => !v)}
                      >
                        {showPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                        {showPreview ? '收起预览' : '预览原文件'}
                      </button>
                    )}
                    {onRemove && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setShowPreview(false)
                          onRemove(i)
                        }}
                        className="rounded-lg p-1.5 transition-colors hover:bg-[var(--sk-surface-3)]"
                        style={{ color: 'var(--ks-text-tertiary)' }}
                        title="移除"
                        aria-label="移除文件"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {isSingle && showPreview && previewUrl && (
                  <div className="mt-3 pt-3 border-t border-[var(--ks-border)]">
                    {singleKind === 'video' ? (
                      <video src={previewUrl} controls playsInline preload="metadata" className="video-result-video" />
                    ) : (
                      <audio src={previewUrl} controls preload="metadata" className="video-result-audio" />
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

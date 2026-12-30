import { useRef, useState, useCallback, type DragEvent, type ChangeEvent } from 'react'
import { FileVideo, UploadCloud, X } from 'lucide-react'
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

function acceptBadges(accept: string): string[] {
  if (!accept || accept === '*') return ['MP4', 'WebM', 'MOV', 'MP3', 'WAV', '纯本地']
  if (accept.includes('video')) return ['MP4', 'WebM', 'MOV', 'MKV', 'AVI', '零上传']
  if (accept.includes('audio')) return ['MP3', 'WAV', 'FLAC', 'AAC', 'OGG', '零上传']
  if (accept.includes('image')) return ['PNG', 'JPG', 'WebP', 'GIF', '零上传']
  return ['纯本地引擎', '不上传云端']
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

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) onFilesSelected(files)
    },
    [onFilesSelected],
  )

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) onFilesSelected(files)
    e.target.value = ''
  }

  const hasFiles = selectedFiles.length > 0
  const badges = acceptBadges(accept)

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
            {label || (hasFiles ? (multiple ? '继续点击或拖拽添加更多文件' : '点击或拖拽替换当前文件') : '点击选择或拖拽媒体文件到这里')}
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
        <div className="mt-4 space-y-2">
          {selectedFiles.map((file, i) => (
            <div
              key={`${file.name}-${i}`}
              className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 animate-fade-in"
              style={{ background: 'var(--ks-bg-subtle)', border: '1px solid var(--ks-border)' }}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <FileVideo size={18} style={{ color: 'var(--ks-accent)', flexShrink: 0 }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate" style={{ margin: 0 }}>
                    {file.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--ks-text-secondary)', margin: 0 }}>
                    {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              {onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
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
          ))}
        </div>
      )}
    </div>
  )
}

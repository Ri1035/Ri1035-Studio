import { useEffect, useMemo } from 'react'
import { formatFileSize } from '../../../engines/video/lib/utils'

interface Props {
  blob: Blob
  name: string
  inputSize?: number
  durationMs?: number
}

function detectPreviewKind(name: string, mime: string): 'video' | 'audio' | 'image' | 'none' {
  const lower = name.toLowerCase()
  const m = mime.toLowerCase()
  if (m.startsWith('image/') || /\.(gif|png|jpe?g|webp|bmp)$/.test(lower)) return 'image'
  if (m.startsWith('audio/') || /\.(mp3|wav|ogg|aac|flac|m4a|opus)$/.test(lower)) return 'audio'
  if (m.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/.test(lower)) return 'video'
  return 'none'
}

function formatElapsed(ms?: number): string | null {
  if (!ms || ms <= 0) return null
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

/**
 * 音视频处理结果即时预览与体积对比组件。
 * 自动识别视频/音频/图片并挂载原生本地播放器，卸载时自动释放 Object URL。
 */
export function MediaResultPreview({ blob, name, inputSize, durationMs }: Props) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  const kind = detectPreviewKind(name, blob.type)

  useEffect(() => {
    return () => URL.revokeObjectURL(url)
  }, [url])

  const diffInfo = useMemo(() => {
    if (!inputSize || inputSize <= 0) return null
    const delta = blob.size - inputSize
    const pct = Math.round((Math.abs(delta) / inputSize) * 1000) / 10
    if (delta < 0) return { label: `节省 ${pct}%`, tone: 'ok' as const }
    if (delta > 0) return { label: `增加 ${pct}%`, tone: 'neutral' as const }
    return { label: '体积持平', tone: 'neutral' as const }
  }, [blob.size, inputSize])

  const elapsed = formatElapsed(durationMs)

  return (
    <div className="video-result-preview-wrap">
      <div className="video-result-metrics">
        {inputSize && inputSize > 0 ? (
          <span className="video-metric-pill">
            原 {formatFileSize(inputSize)} → 新 <strong>{formatFileSize(blob.size)}</strong>
          </span>
        ) : (
          <span className="video-metric-pill">
            输出体积：<strong>{formatFileSize(blob.size)}</strong>
          </span>
        )}
        {diffInfo && (
          <span className={`video-metric-pill${diffInfo.tone === 'ok' ? ' is-ok' : ''}`}>
            {diffInfo.label}
          </span>
        )}
        {elapsed && <span className="video-metric-pill">本地耗时 {elapsed}</span>}
      </div>

      {kind === 'video' && (
        <div className="video-result-player-box">
          <video src={url} controls playsInline preload="metadata" className="video-result-video" />
        </div>
      )}
      {kind === 'audio' && (
        <div className="video-result-audio-box">
          <audio src={url} controls preload="metadata" className="video-result-audio" />
        </div>
      )}
      {kind === 'image' && (
        <div className="video-result-player-box">
          <img src={url} alt={name} className="video-result-img" />
        </div>
      )}
    </div>
  )
}

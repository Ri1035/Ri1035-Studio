import {
  ArrowLeftRight,
  AudioLines,
  Captions,
  CaptionsOff,
  Crop,
  Droplets,
  Eraser,
  Film,
  Gauge,
  Image as ImageIcon,
  Images,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Palette,
  RefreshCw,
  Rewind,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  SplitSquareHorizontal,
  Type,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react'
import type { ToolCategory } from '../../../engines/video/data/tools'

const ICON_MAP: Record<string, typeof Film> = {
  'video-converter': RefreshCw,
  'stream-copy': Zap,
  'batch-transcode': Layers,
  'video-to-gif': Sparkles,
  'gif-to-video': Film,
  'image-to-video': Images,
  'image-to-gif': ImageIcon,
  'gif-compress': Minimize2,
  'mov-to-mp4': ArrowLeftRight,
  'mkv-to-mp4': ArrowLeftRight,
  'webm-to-mp4': ArrowLeftRight,
  'mp4-to-mov': ArrowLeftRight,
  'mp4-to-webm': ArrowLeftRight,
  'video-compress': Minimize2,
  'batch-compress': Layers,
  'video-trimmer': Scissors,
  'video-splitter': SplitSquareHorizontal,
  'video-merger': Layers,
  'add-watermark': Droplets,
  'remove-watermark': Eraser,
  'video-color': Palette,
  'video-rotate': RotateCw,
  'video-flip': Sliders,
  'video-crop': Crop,
  'video-resize': Maximize2,
  'video-speed': Gauge,
  'video-reverse': Rewind,
  'fps-converter': Film,
  'add-subtitles': Captions,
  'remove-subtitles': CaptionsOff,
  'add-text': Type,
  'thumbnail-extract': Images,
  'add-bgm': Music,
  'extract-audio': AudioLines,
  'mute-video': VolumeX,
  'video-to-mp3': Music,
  'wav-to-mp3': AudioLines,
  'm4a-to-mp3': AudioLines,
  'mp4-to-mp3': Music,
  'mp3-to-wav': AudioLines,
  'flac-to-mp3': AudioLines,
  'ogg-to-mp3': AudioLines,
  'flac-to-wav': AudioLines,
  'ogg-to-wav': AudioLines,
  'mp3-to-ogg': AudioLines,
  'wav-to-ogg': AudioLines,
  'wav-to-flac': AudioLines,
  'mp3-to-flac': AudioLines,
  'ogg-to-flac': AudioLines,
  'audio-trimmer': Scissors,
  'audio-merger': Volume2,
  'audio-compress': Minimize2,
  'audio-converter': AudioLines,
  'audio-extract': Music,
  'audio-denoise': Wand2,
  'vocal-separation': Mic,
  'audio-edit': Volume2,
  'video-timeline': Scissors,
  'video-frame': Crop,
  'video-effects': Gauge,
  'video-overlay': Captions,
  'video-gif': Sparkles,
}

const CAT_COLORS: Record<ToolCategory, { bg: string; fg: string }> = {
  convert: { bg: 'var(--sk-accent-soft)', fg: 'var(--sk-accent)' },
  video: { bg: 'var(--sk-pink-soft)', fg: 'var(--sk-pink)' },
  audio: { bg: 'var(--sk-ok-soft)', fg: 'var(--sk-ok)' },
}

export function ToolIcon({
  toolId,
  category,
  size = 18,
  boxSize = 36,
}: {
  toolId: string
  category: ToolCategory
  size?: number
  boxSize?: number
}) {
  const Icon = ICON_MAP[toolId] ?? (category === 'audio' ? AudioLines : category === 'convert' ? RefreshCw : Film)
  const palette = CAT_COLORS[category]
  return (
    <span
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: Math.round(boxSize * 0.28),
        background: palette.bg,
        color: palette.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon size={size} />
    </span>
  )
}

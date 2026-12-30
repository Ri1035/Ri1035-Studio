/**
 * 简单参数型特殊工具
 * 包含：视频格式转换、无损转封装、提取音频、视频压缩、尺寸调整、音频压缩、去除字幕
 */
import { useState } from 'react'
import ToolShell from '../components/ToolShell'
import FileUpload from '../components/FileUpload'
import { useToolProcessor } from '../components/useToolProcessor'
import { getToolById } from '../../../engines/video/data/tools'
import { useI18n } from '../i18n'
import { QUALITY_OPTIONS } from '../../../engines/video/lib/ffmpegCommands'

/* ========== 视频格式转换 ========== */
export function VideoConverter({ defaultFormat = 'mp4' }: { defaultFormat?: string }) {
  const tool = getToolById('video-converter')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState(defaultFormat || 'mp4')
  const [qualityCrf, setQualityCrf] = useState('23')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const formats = [
    { value: 'mp4', label: 'MP4 (H.264 + AAC · 通用首选)' },
    { value: 'webm', label: 'WebM (VP9 + Opus · 网页高压缩)' },
    { value: 'mov', label: 'MOV (H.264 + AAC · 剪辑兼容)' },
    { value: 'mkv', label: 'MKV (H.264 + AAC · 多轨容器)' },
    { value: 'avi', label: 'AVI (MPEG4 + MP3 · 传统设备)' },
  ]

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    process({
      outputExt: format,
      inputFiles: [{ name: inputName, file }],
      native: format === 'webm' ? 'webm' : undefined,
      buildArgs: (inp, out) => {
        if (format === 'mp4') {
          return ['-i', inp[0], '-c:v', 'libx264', '-preset', 'fast', '-crf', qualityCrf, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]
        }
        if (format === 'webm') {
          return ['-i', inp[0], '-c:v', 'libvpx', '-crf', '30', '-b:v', '0', '-c:a', 'libvorbis', '-b:a', '128k', out]
        }
        if (format === 'mov') {
          return ['-i', inp[0], '-c:v', 'libx264', '-preset', 'fast', '-crf', qualityCrf, '-c:a', 'aac', '-b:a', '192k', out]
        }
        if (format === 'mkv') {
          return ['-i', inp[0], '-c:v', 'libx264', '-preset', 'fast', '-crf', qualityCrf, '-c:a', 'aac', '-b:a', '192k', out]
        }
        return ['-i', inp[0], '-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'libmp3lame', '-b:a', '192k', out]
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 animate-slide-up">
              <div>
                <label className="label">{t('outputFormat')}</label>
                <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
                  {formats.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              {['mp4', 'mov', 'mkv'].includes(format) && (
                <div>
                  <label className="label">画质与体积平衡</label>
                  <select className="select" value={qualityCrf} onChange={(e) => setQualityCrf(e.target.value)}>
                    <option value="19">高画质留档 (CRF 19)</option>
                    <option value="23">均衡推荐 (CRF 23)</option>
                    <option value="28">轻量体积 (CRF 28)</option>
                  </select>
                </div>
              )}
              <div className="sm:col-span-2 mt-2 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 无损转封装 ========== */
export function StreamCopy() {
  const tool = getToolById('stream-copy')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState('mp4')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    process({
      outputExt: format,
      inputFiles: [{ name: inputName, file }],
      buildArgs: (inp, out) => ['-i', inp[0], '-c', 'copy', '-movflags', '+faststart', out],
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 animate-slide-up">
              <div className="p-3 rounded-xl text-xs mb-4" style={{ background: 'var(--ks-success-soft)', color: 'var(--ks-success)' }}>
                无损转封装模式：直接复制音视频流不重新编码，画质零损失，秒级完成
              </div>
              <label className="label">{t('outputFormat')}</label>
              <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="mp4">MP4</option>
                <option value="mkv">MKV</option>
                <option value="mov">MOV</option>
              </select>
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 提取音频（支持可选区间截取） ========== */
export function ExtractAudio() {
  const tool = getToolById('extract-audio')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState('mp3')
  const [quality, setQuality] = useState('192k')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    const trimHead = startTime.trim() ? ['-ss', startTime.trim()] : []
    const trimTail = endTime.trim() ? ['-to', endTime.trim()] : []
    const useNative = !trimHead.length && !trimTail.length && format === 'ogg' ? 'ogg' : undefined
    process({
      outputExt: format,
      inputFiles: [{ name: inputName, file }],
      native: useNative,
      buildArgs: (inp, out) => {
        const base = [...trimHead, '-i', inp[0], ...trimTail, '-vn']
        if (format === 'mp3') return [...base, '-acodec', 'libmp3lame', '-b:a', quality, out]
        if (format === 'wav') return [...base, '-acodec', 'pcm_s16le', out]
        if (format === 'aac') return [...base, '-acodec', 'aac', '-b:a', quality, out]
        if (format === 'ogg') return [...base, '-acodec', 'libvorbis', '-b:a', '128k', out]
        if (format === 'flac') return [...base, '-acodec', 'flac', out]
        return [...base, '-acodec', 'libmp3lame', '-b:a', quality, out]
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*,audio/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 animate-slide-up">
              <div>
                <label className="label">{t('outputFormat')}</label>
                <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
                  <option value="mp3">MP3 (高兼容)</option>
                  <option value="wav">WAV (无损未压缩)</option>
                  <option value="aac">AAC (体积小)</option>
                  <option value="ogg">OGG (Opus)</option>
                  <option value="flac">FLAC (无损压缩)</option>
                </select>
              </div>
              {['mp3', 'aac'].includes(format) && (
                <div>
                  <label className="label">{t('quality')}</label>
                  <select className="select" value={quality} onChange={(e) => setQuality(e.target.value)}>
                    {QUALITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="label">开始时间（可选，如 00:00:05 或 5）</label>
                <input
                  type="text"
                  className="input"
                  placeholder="留空从片头开始"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div>
                <label className="label">结束时间（可选，如 00:01:30 或 90）</label>
                <input
                  type="text"
                  className="input"
                  placeholder="留空提取至片尾"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 mt-2 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    setStartTime('')
                    setEndTime('')
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 视频压缩（场景预设 + 精细微调） ========== */
interface CompressScene {
  id: string
  title: string
  badge: string
  desc: string
  crf: number
  maxHeight: 'original' | '1080' | '720' | '480'
  audioBitrate: string
}

const COMPRESS_SCENES: readonly CompressScene[] = [
  {
    id: 'chat',
    title: '微信 / 聊天小体积',
    badge: '720p · 省流',
    desc: '体积骤减 65%+，发群与邮件秒传',
    crf: 32,
    maxHeight: '720',
    audioBitrate: '96k',
  },
  {
    id: 'web',
    title: '网页 / 博客分享',
    badge: '720p · 均衡',
    desc: '清晰度与加载速度平衡，faststart 秒播',
    crf: 28,
    maxHeight: '720',
    audioBitrate: '128k',
  },
  {
    id: 'hd',
    title: 'B 站 / 高清留档',
    badge: '原尺寸 · 高清',
    desc: '保留原始分辨率，大幅去掉冗余码率',
    crf: 24,
    maxHeight: 'original',
    audioBitrate: '192k',
  },
  {
    id: 'tiny',
    title: '极致压榨体积',
    badge: '480p · 最小',
    desc: '极限控制文件大小，适合演示录屏',
    crf: 37,
    maxHeight: '480',
    audioBitrate: '64k',
  },
]

export function VideoCompress() {
  const tool = getToolById('video-compress')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [sceneId, setSceneId] = useState<string>('web')
  const [crf, setCrf] = useState<number>(28)
  const [maxHeight, setMaxHeight] = useState<'original' | '1080' | '720' | '480'>('720')
  const [audioBitrate, setAudioBitrate] = useState<string>('128k')
  const [muteAudio, setMuteAudio] = useState<boolean>(false)
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const applyScene = (scene: CompressScene) => {
    setSceneId(scene.id)
    setCrf(scene.crf)
    setMaxHeight(scene.maxHeight)
    setAudioBitrate(scene.audioBitrate)
  }

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    process({
      outputExt: 'mp4',
      inputFiles: [{ name: inputName, file }],
      buildArgs: (inp, out) => {
        const args = ['-i', inp[0]]
        if (maxHeight !== 'original') {
          args.push('-vf', `scale=-2:'min(${maxHeight},ih)'`)
        }
        args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', String(crf))
        if (muteAudio) {
          args.push('-an')
        } else {
          args.push('-c:a', 'aac', '-b:a', audioBitrate)
        }
        args.push('-movflags', '+faststart', out)
        return args
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 space-y-5 animate-slide-up">
              <div>
                <label className="label">一键场景预设</label>
                <div className="video-preset-grid">
                  {COMPRESS_SCENES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`video-preset-card${sceneId === s.id ? ' is-active' : ''}`}
                      onClick={() => applyScene(s)}
                    >
                      <div className="video-preset-head">
                        <strong>{s.title}</strong>
                        <span>{s.badge}</span>
                      </div>
                      <p>{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">画质系数 CRF：{crf}（越大体积越小）</label>
                  <input
                    type="range"
                    min={18}
                    max={42}
                    step={1}
                    value={crf}
                    onChange={(e) => {
                      setSceneId('custom')
                      setCrf(Number(e.target.value))
                    }}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="label">分辨率上限</label>
                  <select
                    className="select"
                    value={maxHeight}
                    onChange={(e) => {
                      setSceneId('custom')
                      setMaxHeight(e.target.value as typeof maxHeight)
                    }}
                  >
                    <option value="original">保持原始分辨率</option>
                    <option value="1080">最高 1080p</option>
                    <option value="720">最高 720p（推荐）</option>
                    <option value="480">最高 480p（极小）</option>
                  </select>
                </div>
                <div>
                  <label className="label">音频码率</label>
                  <select
                    className="select"
                    disabled={muteAudio}
                    value={audioBitrate}
                    onChange={(e) => {
                      setSceneId('custom')
                      setAudioBitrate(e.target.value)
                    }}
                  >
                    <option value="64k">64 kbps（语音）</option>
                    <option value="96k">96 kbps（轻量）</option>
                    <option value="128k">128 kbps（标准）</option>
                    <option value="192k">192 kbps（高保真）</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: 'var(--ks-text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={muteAudio}
                  onChange={(e) => setMuteAudio(e.target.checked)}
                />
                移除音轨以进一步减小体积（适合纯画面演示录屏）
              </label>

              <div className="flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 视频尺寸调整 ========== */
export function VideoResize() {
  const tool = getToolById('video-resize')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [preset, setPreset] = useState('1080p')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const presets = [
    { value: 'original', label: '保持原始', size: '-1:-1' },
    { value: '1080p', label: '1920×1080 (16:9 横屏高清)', size: '1920:1080' },
    { value: '720p', label: '1280×720 (16:9 标清)', size: '1280:720' },
    { value: '480p', label: '854×480 (16:9 轻量)', size: '854:480' },
    { value: 'tiktok', label: '1080×1920 (9:16 竖屏短视频)', size: '1080:1920' },
    { value: 'instagram', label: '1080×1080 (1:1 方形)', size: '1080:1080' },
    { value: 'youtube', label: '2560×1440 (2K 超清)', size: '2560:1440' },
  ]

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    const size = presets.find((p) => p.value === preset)?.size || '-1:-1'
    process({
      outputExt: 'mp4',
      inputFiles: [{ name: inputName, file }],
      buildArgs: (inp, out) => {
        if (preset === 'original') {
          return ['-i', inp[0], '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-c:a', 'copy', '-movflags', '+faststart', out]
        }
        return [
          '-i',
          inp[0],
          '-vf',
          `scale=${size}:force_original_aspect_ratio=decrease,pad=${size}:(ow-iw)/2:(oh-ih)/2`,
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '23',
          '-c:a',
          'aac',
          '-movflags',
          '+faststart',
          out,
        ]
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 animate-slide-up">
              <label className="label">{t('resolution')}</label>
              <select className="select" value={preset} onChange={(e) => setPreset(e.target.value)}>
                {presets.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 音频压缩 ========== */
export function AudioCompress() {
  const tool = getToolById('audio-compress')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [bitrate, setBitrate] = useState('128k')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'wav'}`
    process({
      outputExt: 'mp3',
      inputFiles: [{ name: inputName, file }],
      buildArgs: (inp, out) => ['-i', inp[0], '-vn', '-acodec', 'libmp3lame', '-b:a', bitrate, out],
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="audio/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 animate-slide-up">
              <label className="label">目标码率</label>
              <select className="select" value={bitrate} onChange={(e) => setBitrate(e.target.value)}>
                <option value="64k">64 kbps (极小 · 语音播客)</option>
                <option value="96k">96 kbps (轻量 · 均衡)</option>
                <option value="128k">128 kbps (标准 · 推荐)</option>
                <option value="192k">192 kbps (高音质音乐)</option>
              </select>
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/* ========== 去除字幕 ========== */
export function RemoveSubtitles() {
  const tool = getToolById('remove-subtitles')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState('soft')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const handleStart = () => {
    if (!file) return
    const inputName = `input_${Date.now()}.${file.name.split('.').pop() || 'mp4'}`
    process({
      outputExt: 'mp4',
      inputFiles: [{ name: inputName, file }],
      buildArgs: (inp, out) => {
        if (mode === 'soft') {
          return ['-i', inp[0], '-c:v', 'copy', '-c:a', 'copy', '-sn', '-movflags', '+faststart', out]
        }
        const fc =
          '[0:v]split[base][b];[b]crop=iw:ih*0.15:0:ih*0.85,boxblur=luma_radius=9:luma_power=2:chroma_radius=4:chroma_power=2[blur];[base][blur]overlay=0:H*0.85[v]'
        return ['-i', inp[0], '-filter_complex', fc, '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'fast', '-c:a', 'copy', '-movflags', '+faststart', out]
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              reset()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 animate-slide-up">
              <label className="label">字幕类型</label>
              <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="soft">软字幕（无损丢弃内封字幕轨，速度极快）</option>
                <option value="hard">硬字幕（底部 15% 区域柔和模糊遮盖）</option>
              </select>
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    reset()
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
          <ProgressView />
          <ErrorView />
        </>
      )}
    </ToolShell>
  )
}

/**
 * 音频全能专业工作台组件集合（v2.0）：
 *  1) AudioConverter       — 万能音频格式转换（整合原 14 项两两互转）
 *  2) AudioDenoiseTool     — 双引擎音频降噪增强（0 MB FFmpeg 频谱降噪 + 32.6 MB DeepFilterNet3 AI 48kHz）
 *  3) VocalSeparationTool  — 双引擎人声与纯伴奏分离（UVR Kim_Vocal_2 AI 双轨 + 0 MB 极速立体声）
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  HardDrive,
  Mic,
  Music,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react'
import ToolShell from '../components/ToolShell'
import FileUpload from '../components/FileUpload'
import ProgressBar from '../components/ProgressBar'
import { MediaResultPreview } from '../components/MediaResultPreview'
import { useToolProcessor } from '../components/useToolProcessor'
import { getToolById } from '../../../engines/video/data/tools'
import { QUALITY_OPTIONS } from '../../../engines/video/lib/ffmpegCommands'
import {
  buildFastDenoiseFilter,
  DFN3_WASM_URL,
  formatAudioDurationMinutes,
  isLongAudioDuration,
  runDeepFilterDenoise,
  type FastDenoisePresetId,
} from '../../../engines/video/lib/audioDenoise'
import {
  buildFastVocalFilter,
  KIM_VOCAL_2_URL,
  runAiVocalSeparation,
  type AiVocalSeparationResult,
  type FastVocalTarget,
} from '../../../engines/video/lib/vocalSeparator'
import { isModelUrlCached } from '../../../engines/ai/ai-runtime.js'
import { probeWebGpu, subscribeAiCacheChanged } from '../../../engines/ai/modelHub'
import { buildSafeOutputFileName } from '../../../engines/video/lib/outputName'
import { downloadBlob, formatFileSize } from '../../../engines/video/lib/utils'
import { addHistory, updateHistory } from '../../../engines/video/lib/history'
import { addErrorLog } from '../../../engines/video/lib/errorLog'

/** 轻量探测音视频文件时长（秒），仅用于长音频友好提示，失败静默返回 null */
function probeMediaDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null)
      return
    }
    const url = URL.createObjectURL(file)
    const media = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio')
    media.preload = 'metadata'
    const finish = (sec: number | null) => {
      media.onloadedmetadata = null
      media.onerror = null
      media.src = ''
      URL.revokeObjectURL(url)
      resolve(sec && Number.isFinite(sec) ? sec : null)
    }
    const timer = window.setTimeout(() => finish(null), 5000)
    media.onloadedmetadata = () => {
      window.clearTimeout(timer)
      finish(media.duration)
    }
    media.onerror = () => {
      window.clearTimeout(timer)
      finish(null)
    }
    media.src = url
  })
}
import { useI18n } from '../i18n'

/* ============================================================================
 * 1. 万能音频格式转换（替代原 14 项两两互转工具）
 * ============================================================================ */

const AUDIO_FORMATS = [
  { value: 'mp3', label: 'MP3（高兼容通用）', hasQuality: true },
  { value: 'wav', label: 'WAV（无损 PCM 未压缩）', hasQuality: false },
  { value: 'flac', label: 'FLAC（无损压缩，省 40~60% 体积）', hasQuality: false },
  { value: 'ogg', label: 'OGG（Vorbis / Opus 轻量网页音频）', hasQuality: false },
  { value: 'aac', label: 'AAC（M4A / 移动端高音质）', hasQuality: true },
] as const

export function AudioConverter({ defaultFormat = 'mp3' }: { defaultFormat?: string }) {
  const tool = getToolById('audio-converter')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState(defaultFormat || 'mp3')
  const [quality, setQuality] = useState('192k')
  const { processing, result, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const formatMeta = AUDIO_FORMATS.find((f) => f.value === format) ?? AUDIO_FORMATS[0]

  const handleStart = () => {
    if (!file) return
    const ext = file.name.split('.').pop() || 'mp3'
    const inputName = `input_${Date.now()}.${ext}`
    process({
      outputExt: format,
      inputFiles: [{ name: inputName, file }],
      native: format === 'ogg' ? 'ogg' : undefined,
      toolId: 'audio-converter',
      toolName: `音频格式转换 (${format.toUpperCase()})`,
      buildArgs: (inp, out) => {
        if (format === 'mp3') return ['-i', inp[0], '-vn', '-acodec', 'libmp3lame', '-b:a', quality, out]
        if (format === 'wav') return ['-i', inp[0], '-vn', '-acodec', 'pcm_s16le', out]
        if (format === 'flac') return ['-i', inp[0], '-vn', '-acodec', 'flac', out]
        if (format === 'ogg') return ['-i', inp[0], '-vn', '-acodec', 'libvorbis', '-b:a', '128k', out]
        return ['-i', inp[0], '-vn', '-acodec', 'aac', '-b:a', quality, out]
      },
    })
  }

  return (
    <ToolShell tool={tool}>
      <ResultView onReset={() => setFile(null)} />
      {!result && (
        <>
          <FileUpload
            accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.mp4,.mov,.mkv,.webm"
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
                  {AUDIO_FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              {formatMeta.hasQuality && (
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

/* ============================================================================
 * 2. 音频降噪增强（极速频谱降噪 0 MB + DeepFilterNet3 AI 深度降噪）
 * ============================================================================ */

const FAST_DENOISE_PRESETS: ReadonlyArray<{
  id: FastDenoisePresetId
  title: string
  badge: string
  desc: string
  nrDb: number
  voiceBoost: boolean
}> = [
  { id: 'speech', title: '会议 / 播客人声', badge: '推荐', desc: '滤除空调底噪并自动均衡人声响度', nrDb: 16, voiceBoost: true },
  { id: 'hum', title: '去风扇 / 电流声', badge: '强力去嗡', desc: '针对性消除低频交流电与主机风扇声', nrDb: 22, voiceBoost: false },
  { id: 'wind', title: '户外风噪 / 喷麦', badge: '高通切除', desc: '强力切低频风声，保留清晰对话', nrDb: 18, voiceBoost: true },
  { id: 'mild', title: '轻度保真清噪', badge: '低损伤', desc: '轻微压低底噪，最大程度保留原音细节', nrDb: 10, voiceBoost: false },
]

export function AudioDenoiseTool() {
  const tool = getToolById('audio-denoise')!
  const [engine, setEngine] = useState<'fast' | 'ai'>('fast')
  const [file, setFile] = useState<File | null>(null)
  const [outputFormat, setOutputFormat] = useState<'wav' | 'mp3' | 'flac'>('mp3')

  // 极速降噪参数
  const [fastPreset, setFastPreset] = useState<FastDenoisePresetId>('speech')
  const [nrDb, setNrDb] = useState(16)
  const [voiceBoost, setVoiceBoost] = useState(true)
  const fastProc = useToolProcessor()

  // AI DeepFilterNet3 参数与运行态
  const [aiCached, setAiCached] = useState<boolean | null>(null)
  const [attenLimit, setAttenLimit] = useState(80)
  const [postFilterBeta, setPostFilterBeta] = useState(0.02)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiPct, setAiPct] = useState(0)
  const [aiStage, setAiStage] = useState('')
  const [aiErr, setAiErr] = useState('')
  const [aiResult, setAiResult] = useState<{ blob: Blob; name: string; durationMs: number; inputSize: number } | null>(null)
  const [fileDurationSec, setFileDurationSec] = useState<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const sync = () => {
      void isModelUrlCached(DFN3_WASM_URL).then(setAiCached).catch(() => setAiCached(false))
    }
    sync()
    return subscribeAiCacheChanged(sync)
  }, [])

  useEffect(() => {
    if (!file) return
    let active = true
    void probeMediaDuration(file).then((sec) => {
      if (active) setFileDurationSec(sec)
    })
    return () => {
      active = false
    }
  }, [file])

  // 原文件 A/B 对比播放 URL
  const origUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  useEffect(() => {
    return () => {
      if (origUrl) URL.revokeObjectURL(origUrl)
    }
  }, [origUrl])

  const resetAll = () => {
    fastProc.reset()
    setAiResult(null)
    setAiErr('')
    setAiPct(0)
    setAiStage('')
  }

  const handleStartFast = () => {
    if (!file) return
    const ext = file.name.split('.').pop() || 'mp3'
    const inputName = `denoise_in_${Date.now()}.${ext}`
    const filter = buildFastDenoiseFilter({ preset: fastPreset, noiseReductionDb: nrDb, voiceBoost })
    fastProc.process({
      outputExt: outputFormat,
      inputFiles: [{ name: inputName, file }],
      toolId: 'audio-denoise',
      toolName: '音频降噪（极速频谱）',
      buildArgs: (inp, out) => {
        const codec =
          outputFormat === 'wav'
            ? ['-acodec', 'pcm_s16le']
            : outputFormat === 'flac'
              ? ['-acodec', 'flac']
              : ['-acodec', 'libmp3lame', '-b:a', '192k']
        return ['-i', inp[0], '-vn', '-af', filter, ...codec, out]
      },
    })
  }

  const handleStartAi = async () => {
    if (!file) return
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setAiBusy(true)
    setAiErr('')
    setAiResult(null)
    setAiPct(2)
    setAiStage('准备 DeepFilterNet3 AI 降噪引擎…')

    const startTime = Date.now()
    const record = addHistory({
      toolId: 'audio-denoise',
      toolName: '音频降噪（AI DeepFilterNet3）',
      inputFileName: file.name,
      inputFileSize: file.size,
      outputExt: outputFormat,
      status: 'processing',
    })

    try {
      const res = await runDeepFilterDenoise(file, {
        attenuationLimit: attenLimit,
        postFilterBeta,
        outputFormat,
        signal: ctrl.signal,
        onProgress: (pct, stage) => {
          setAiPct(pct)
          setAiStage(stage)
        },
      })
      const durationMs = Date.now() - startTime
      const outName = buildSafeOutputFileName(file, 'denoise', outputFormat).replace(
        new RegExp(`\\.${outputFormat}$`),
        `-denoise.${outputFormat}`,
      )
      setAiResult({ blob: res.blob, name: outName, durationMs, inputSize: file.size })
      setAiCached(true)
      updateHistory(record.id, {
        status: 'success',
        outputFileName: outName,
        outputFileSize: res.blob.size,
        duration: durationMs,
      })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e || 'AI 降噪失败')
      setAiErr(msg)
      updateHistory(record.id, { status: 'failed', errorMessage: msg, duration: Date.now() - startTime })
      if (msg !== '已取消处理') {
        addErrorLog({ type: 'error', message: msg, stack: e instanceof Error ? e.stack : undefined, toolId: 'audio-denoise' })
      }
    } finally {
      setAiBusy(false)
      abortRef.current = null
    }
  }

  const hasResult = Boolean(engine === 'fast' ? fastProc.result : aiResult)

  return (
    <ToolShell tool={tool}>
      {/* 功能框顶部引擎切换器 */}
      <div className="video-engine-switch" role="tablist" aria-label="降噪引擎模式">
        <button
          type="button"
          role="tab"
          aria-selected={engine === 'fast'}
          className={`video-engine-pill${engine === 'fast' ? ' is-active' : ''}`}
          disabled={fastProc.processing || aiBusy}
          onClick={() => {
            setEngine('fast')
            resetAll()
          }}
        >
          <Zap size={14} />
          <span>极速频谱降噪</span>
          <em>0 MB · 秒级</em>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={engine === 'ai'}
          className={`video-engine-pill${engine === 'ai' ? ' is-active' : ''}`}
          disabled={fastProc.processing || aiBusy}
          onClick={() => {
            setEngine('ai')
            resetAll()
          }}
        >
          <Wand2 size={14} />
          <span>AI 深度人声降噪</span>
          <em>{aiCached ? '已缓存 · DeepFilterNet3' : '32.6 MB 按需'}</em>
        </button>
      </div>

      {/* 结果区（含原声 vs 降噪后 A/B 对比试听） */}
      {engine === 'fast' && fastProc.result && (
        <div className="space-y-4">
          <fastProc.ResultView onReset={() => setFile(null)} />
          {origUrl && (
            <div className="video-ab-compare">
              <span>原音频参考试听（A/B 对比）</span>
              <audio src={origUrl} controls preload="metadata" className="w-full" />
            </div>
          )}
        </div>
      )}

      {engine === 'ai' && aiResult && (
        <div className="space-y-4">
          <div className="video-result-panel animate-slide-up">
            <div className="video-result-head">
              <div className="video-result-check">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--ks-text)', margin: 0 }}>
                  AI 深度降噪完成（DeepFilterNet3 · 48 kHz）
                </h3>
                <p className="text-xs" style={{ color: 'var(--ks-text-secondary)', margin: '2px 0 0' }}>
                  {aiResult.name}
                </p>
              </div>
            </div>
            <MediaResultPreview
              blob={aiResult.blob}
              name={aiResult.name}
              inputSize={aiResult.inputSize}
              durationMs={aiResult.durationMs}
            />
            <div className="mt-5 flex flex-wrap gap-3 justify-center">
              <button type="button" onClick={() => downloadBlob(aiResult.blob, aiResult.name)} className="btn-primary">
                <Download size={15} /> 下载降噪音频
              </button>
              <button type="button" onClick={() => setAiResult(null)} className="btn-secondary">
                <SlidersHorizontal size={14} /> 微调参数重做
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiResult(null)
                  setFile(null)
                }}
                className="btn-ghost"
              >
                处理新文件
              </button>
            </div>
          </div>
          {origUrl && (
            <div className="video-ab-compare">
              <span>原音频参考试听（A/B 对比）</span>
              <audio src={origUrl} controls preload="metadata" className="w-full" />
            </div>
          )}
        </div>
      )}

      {!hasResult && (
        <>
          <FileUpload
            accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.mp4,.mov,.mkv,.webm"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              setFileDurationSec(null)
              resetAll()
            }}
            onRemove={() => {
              setFile(null)
              setFileDurationSec(null)
              resetAll()
            }}
          />

          {engine === 'ai' && (
            <div className="video-model-banner mt-4">
              <HardDrive size={14} />
              <span>
                {aiCached
                  ? 'DeepFilterNet3 WASM SIMD（32.6 MB）已缓存至本机，已在独立后台线程离线执行 48kHz 播客级降噪，不阻塞界面且支持随时中断。'
                  : 'DeepFilterNet3（32.6 MB · MIT/Apache-2.0）在独立后台线程运行，仅首次点击时从自建 R2 按需拉取并永久缓存，可在顶栏「模型与外观」管理。'}
              </span>
            </div>
          )}

          {engine === 'ai' && file && isLongAudioDuration(fileDurationSec) && fileDurationSec !== null && (
            <div className="video-long-audio-tip mt-3">
              <Clock size={14} />
              <span>
                检测到较长音频（约 <strong>{formatAudioDurationMinutes(fileDurationSec)}</strong>）：AI 推理已运行于独立后台线程以保持页面流畅，并支持随时一键中断；如需极速出片可切换「极速频谱降噪」或先用「时间轴剪辑」分段处理。
              </span>
            </div>
          )}

          {file && engine === 'fast' && (
            <div className="mt-5 space-y-5 animate-slide-up">
              <div>
                <label className="label">降噪场景预设</label>
                <div className="video-preset-grid">
                  {FAST_DENOISE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`video-preset-card${fastPreset === p.id ? ' is-active' : ''}`}
                      onClick={() => {
                        setFastPreset(p.id)
                        setNrDb(p.nrDb)
                        setVoiceBoost(p.voiceBoost)
                      }}
                    >
                      <div className="video-preset-head">
                        <strong>{p.title}</strong>
                        <span>{p.badge}</span>
                      </div>
                      <p>{p.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">降噪强度：{nrDb} dB</label>
                  <input
                    type="range"
                    min={6}
                    max={35}
                    step={1}
                    value={nrDb}
                    onChange={(e) => setNrDb(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="label">输出格式</label>
                  <select
                    className="select"
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as 'wav' | 'mp3' | 'flac')}
                  >
                    <option value="mp3">MP3 (192kbps · 推荐)</option>
                    <option value="wav">WAV (无损未压缩)</option>
                    <option value="flac">FLAC (无损压缩)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: 'var(--ks-text-secondary)' }}>
                <input type="checkbox" checked={voiceBoost} onChange={(e) => setVoiceBoost(e.target.checked)} />
                开启人声动态响度均衡（自动拉平忽大忽小的说话声）
              </label>

              <div className="flex gap-3">
                <button type="button" onClick={handleStartFast} disabled={fastProc.processing} className="btn-primary flex-1">
                  开始极速降噪
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    resetAll()
                  }}
                  className="btn-secondary"
                >
                  重置
                </button>
              </div>
            </div>
          )}

          {file && engine === 'ai' && (
            <div className="mt-5 space-y-4 animate-slide-up">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">最大噪声抑制：{attenLimit} dB</label>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={attenLimit}
                    onChange={(e) => setAttenLimit(Number(e.target.value))}
                    className="w-full"
                  />
                  <span className="text-[11px]" style={{ color: 'var(--ks-text-tertiary)' }}>
                    越高背景越安静，建议 60~100 dB
                  </span>
                </div>
                <div>
                  <label className="label">后置残噪精修</label>
                  <select
                    className="select"
                    value={String(postFilterBeta)}
                    onChange={(e) => setPostFilterBeta(Number(e.target.value))}
                  >
                    <option value="0">关闭（最自然原声）</option>
                    <option value="0.02">轻度精修（推荐）</option>
                    <option value="0.05">强力清噪（嘈杂环境）</option>
                  </select>
                </div>
                <div>
                  <label className="label">输出格式</label>
                  <select
                    className="select"
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as 'wav' | 'mp3' | 'flac')}
                  >
                    <option value="wav">WAV (48kHz 无损 · 最快)</option>
                    <option value="mp3">MP3 (192kbps)</option>
                    <option value="flac">FLAC (无损压缩)</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3">
                <button type="button" onClick={() => void handleStartAi()} disabled={aiBusy} className="btn-primary flex-1">
                  <Sparkles size={15} /> 开始 AI 深度降噪
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => {
                    setFile(null)
                    resetAll()
                  }}
                  className="btn-secondary"
                >
                  重置
                </button>
              </div>
            </div>
          )}

          {engine === 'fast' && (
            <>
              <fastProc.ProgressView />
              <fastProc.ErrorView />
            </>
          )}

          {engine === 'ai' && aiBusy && (
            <div className="mt-5 animate-slide-up space-y-2.5">
              <ProgressBar progress={aiPct / 100} label={aiStage || 'AI 处理中…'} showPercent />
              <div className="flex justify-end">
                <button type="button" onClick={() => abortRef.current?.abort()} className="btn-secondary text-xs">
                  取消处理
                </button>
              </div>
            </div>
          )}

          {engine === 'ai' && aiErr && (
            <div className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap" style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}>
              {aiErr}
            </div>
          )}
        </>
      )}
    </ToolShell>
  )
}

/* ============================================================================
 * 3. 人声提取与纯伴奏分离（UVR Kim_Vocal_2 AI 双轨 + 0 MB 快速立体声分离）
 * ============================================================================ */

export function VocalSeparationTool() {
  const tool = getToolById('vocal-separation')!
  const [engine, setEngine] = useState<'ai' | 'fast'>('ai')
  const [file, setFile] = useState<File | null>(null)
  const [outputFormat, setOutputFormat] = useState<'wav' | 'mp3' | 'flac'>('mp3')
  const [overlap, setOverlap] = useState(0.25)

  // 零下载快速模式
  const [fastTarget, setFastTarget] = useState<FastVocalTarget>('instrumental')
  const fastProc = useToolProcessor()

  // AI UVR MDX-Net 状态
  const [aiCached, setAiCached] = useState<boolean | null>(null)
  const [hasWebGpu, setHasWebGpu] = useState<boolean | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiPct, setAiPct] = useState(0)
  const [aiStage, setAiStage] = useState('')
  const [aiErr, setAiErr] = useState('')
  const [aiResult, setAiResult] = useState<AiVocalSeparationResult | null>(null)
  const [fileDurationSec, setFileDurationSec] = useState<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const sync = () => {
      void isModelUrlCached(KIM_VOCAL_2_URL).then(setAiCached).catch(() => setAiCached(false))
    }
    sync()
    void probeWebGpu().then(setHasWebGpu).catch(() => setHasWebGpu(false))
    return subscribeAiCacheChanged(sync)
  }, [])

  useEffect(() => {
    if (!file) return
    let active = true
    void probeMediaDuration(file).then((sec) => {
      if (active) setFileDurationSec(sec)
    })
    return () => {
      active = false
    }
  }, [file])

  const vocalsUrl = useMemo(() => (aiResult ? URL.createObjectURL(aiResult.vocalsBlob) : ''), [aiResult])
  const instUrl = useMemo(() => (aiResult ? URL.createObjectURL(aiResult.instrumentalBlob) : ''), [aiResult])
  useEffect(() => {
    return () => {
      if (vocalsUrl) URL.revokeObjectURL(vocalsUrl)
      if (instUrl) URL.revokeObjectURL(instUrl)
    }
  }, [vocalsUrl, instUrl])

  const resetAll = () => {
    fastProc.reset()
    setAiResult(null)
    setAiErr('')
    setAiPct(0)
    setAiStage('')
  }

  const handleStartFast = () => {
    if (!file) return
    const ext = file.name.split('.').pop() || 'mp3'
    const inputName = `vocal_in_${Date.now()}.${ext}`
    const filter = buildFastVocalFilter(fastTarget)
    fastProc.process({
      outputExt: outputFormat,
      inputFiles: [{ name: inputName, file }],
      toolId: 'vocal-separation',
      toolName: fastTarget === 'instrumental' ? '极速伴奏提取' : '极速人声增强',
      buildArgs: (inp, out) => {
        const codec =
          outputFormat === 'wav'
            ? ['-acodec', 'pcm_s16le']
            : outputFormat === 'flac'
              ? ['-acodec', 'flac']
              : ['-acodec', 'libmp3lame', '-b:a', '192k']
        return ['-i', inp[0], '-vn', '-af', filter, ...codec, out]
      },
    })
  }

  const handleStartAi = async () => {
    if (!file) return
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setAiBusy(true)
    setAiErr('')
    setAiResult(null)
    setAiPct(2)
    setAiStage('准备 UVR Kim_Vocal_2 AI 音轨分离引擎…')

    const startTime = Date.now()
    const record = addHistory({
      toolId: 'vocal-separation',
      toolName: '人声与伴奏分离 (UVR Kim_Vocal_2)',
      inputFileName: file.name,
      inputFileSize: file.size,
      outputExt: outputFormat,
      status: 'processing',
    })

    try {
      const res = await runAiVocalSeparation(file, {
        overlap,
        outputFormat,
        signal: ctrl.signal,
        onProgress: (pct, stage) => {
          setAiPct(pct)
          setAiStage(stage)
        },
      })
      setAiResult(res)
      setAiCached(true)
      updateHistory(record.id, {
        status: 'success',
        outputFileName: `vocals+instrumental.${outputFormat}`,
        outputFileSize: res.vocalsBlob.size + res.instrumentalBlob.size,
        duration: Date.now() - startTime,
      })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e || 'AI 音轨分离失败')
      setAiErr(msg)
      updateHistory(record.id, { status: 'failed', errorMessage: msg, duration: Date.now() - startTime })
      if (msg !== '已取消处理') {
        addErrorLog({ type: 'error', message: msg, stack: e instanceof Error ? e.stack : undefined, toolId: 'vocal-separation' })
      }
    } finally {
      setAiBusy(false)
      abortRef.current = null
    }
  }

  const stemName = (suffix: string) => {
    const base = buildSafeOutputFileName(file ?? undefined, 'audio', outputFormat)
    return base.replace(new RegExp(`\\.${outputFormat}$`), `-${suffix}.${outputFormat}`)
  }

  const hasResult = Boolean(engine === 'fast' ? fastProc.result : aiResult)

  return (
    <ToolShell tool={tool}>
      <div className="video-engine-switch" role="tablist" aria-label="人声分离引擎">
        <button
          type="button"
          role="tab"
          aria-selected={engine === 'ai'}
          className={`video-engine-pill${engine === 'ai' ? ' is-active' : ''}`}
          disabled={fastProc.processing || aiBusy}
          onClick={() => {
            setEngine('ai')
            resetAll()
          }}
        >
          <Sparkles size={14} />
          <span>AI 专业双轨分离</span>
          <em>{aiCached ? '已缓存 · Kim_Vocal_2' : '63.7 MB 按需'}</em>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={engine === 'fast'}
          className={`video-engine-pill${engine === 'fast' ? ' is-active' : ''}`}
          disabled={fastProc.processing || aiBusy}
          onClick={() => {
            setEngine('fast')
            resetAll()
          }}
        >
          <Zap size={14} />
          <span>极速立体声分离</span>
          <em>0 MB · 1 秒出片</em>
        </button>
      </div>

      {/* AI 双轨结果：同时试听并分别下载纯净人声与纯伴奏 */}
      {engine === 'ai' && aiResult && (
        <div className="video-result-panel animate-slide-up">
          <div className="video-result-head">
            <div className="video-result-check">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--ks-text)', margin: 0 }}>
                人声与纯伴奏分离完成
              </h3>
              <p className="text-xs" style={{ color: 'var(--ks-text-secondary)', margin: '2px 0 0' }}>
                推理后端：{aiResult.backend === 'webgpu' ? 'WebGPU 硬件加速' : 'WASM SIMD'} · 耗时 {(aiResult.elapsedMs / 1000).toFixed(1)}s
              </p>
            </div>
          </div>

          <div className="video-stem-grid mt-4">
            <div className="video-stem-card">
              <div className="video-stem-head">
                <span className="video-stem-badge is-vocal">
                  <Mic size={14} /> 纯净人声（Vocals）
                </span>
                <span className="text-xs" style={{ color: 'var(--ks-text-tertiary)' }}>
                  {formatFileSize(aiResult.vocalsBlob.size)}
                </span>
              </div>
              <audio src={vocalsUrl} controls preload="metadata" className="w-full" />
              <button
                type="button"
                className="btn-primary w-full"
                onClick={() => downloadBlob(aiResult.vocalsBlob, stemName('vocals'))}
              >
                <Download size={14} /> 下载纯净人声
              </button>
            </div>

            <div className="video-stem-card">
              <div className="video-stem-head">
                <span className="video-stem-badge is-inst">
                  <Music size={14} /> 纯伴奏（Instrumental）
                </span>
                <span className="text-xs" style={{ color: 'var(--ks-text-tertiary)' }}>
                  {formatFileSize(aiResult.instrumentalBlob.size)}
                </span>
              </div>
              <audio src={instUrl} controls preload="metadata" className="w-full" />
              <button
                type="button"
                className="btn-secondary w-full"
                onClick={() => downloadBlob(aiResult.instrumentalBlob, stemName('instrumental'))}
              >
                <Download size={14} /> 下载纯伴奏
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3 justify-center">
            <button type="button" onClick={() => setAiResult(null)} className="btn-secondary">
              <SlidersHorizontal size={14} /> 微调参数重做
            </button>
            <button
              type="button"
              onClick={() => {
                setAiResult(null)
                setFile(null)
              }}
              className="btn-ghost"
            >
              处理新文件
            </button>
          </div>
        </div>
      )}

      {engine === 'fast' && <fastProc.ResultView onReset={() => setFile(null)} />}

      {!hasResult && (
        <>
          <FileUpload
            accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.mp4,.mov,.mkv,.webm"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              setFileDurationSec(null)
              resetAll()
            }}
            onRemove={() => {
              setFile(null)
              setFileDurationSec(null)
              resetAll()
            }}
          />

          {engine === 'ai' ? (
            <div className="video-model-banner mt-4">
              <Cpu size={14} />
              <span>
                UVR MDX-Net <strong>Kim_Vocal_2</strong>（63.7 MB · MIT）：独立后台线程一次推理同时输出<strong>纯净人声 + 纯伴奏</strong>双轨，支持随时中断。
                当前加速：{hasWebGpu ? 'WebGPU 可用（推荐，约 10~25s）' : 'WASM SIMD（无独立 WebGPU 时耗时略长）'} ·{' '}
                {aiCached ? '模型已缓存在本地' : '首次点击时从自建 R2 按需下载并永久缓存'}。
              </span>
            </div>
          ) : (
            <div className="video-model-banner mt-4">
              <Zap size={14} />
              <span>
                零下载快速体验：采用立体声中置相减/增强算法（1 秒出片），仅适用于标准立体声居中人声歌曲；如需录音室级纯净干声与伴奏，请切换左侧「AI 专业双轨分离」。
              </span>
            </div>
          )}

          {engine === 'ai' && file && isLongAudioDuration(fileDurationSec) && fileDurationSec !== null && (
            <div className="video-long-audio-tip mt-3">
              <Clock size={14} />
              <span>
                检测到较长音频（约 <strong>{formatAudioDurationMinutes(fileDurationSec)}</strong>）：UVR 推理将在独立后台线程运行（不卡界面，可随时秒断），整首长音频会占用较多本地显存/内存，建议超长音轨先用「时间轴剪辑」分段后分离。
              </span>
            </div>
          )}

          {file && engine === 'ai' && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 animate-slide-up">
              <div>
                <label className="label">分段重叠精度</label>
                <select className="select" value={String(overlap)} onChange={(e) => setOverlap(Number(e.target.value))}>
                  <option value="0.15">极速（重叠 15% · 速度快）</option>
                  <option value="0.25">均衡推荐（重叠 25%）</option>
                  <option value="0.4">高精细（重叠 40% · 过渡更丝滑）</option>
                </select>
              </div>
              <div>
                <label className="label">输出格式</label>
                <select
                  className="select"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as 'wav' | 'mp3' | 'flac')}
                >
                  <option value="wav">WAV (44.1kHz 无损 · 导出最快)</option>
                  <option value="mp3">MP3 (192kbps · 体积小)</option>
                  <option value="flac">FLAC (无损压缩)</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex gap-3 mt-1">
                <button type="button" onClick={() => void handleStartAi()} disabled={aiBusy} className="btn-primary flex-1">
                  <Sparkles size={15} /> 开始 AI 分离（同时输出人声 + 伴奏）
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => {
                    setFile(null)
                    resetAll()
                  }}
                  className="btn-secondary"
                >
                  重置
                </button>
              </div>
            </div>
          )}

          {file && engine === 'fast' && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 animate-slide-up">
              <div>
                <label className="label">提取目标</label>
                <select
                  className="select"
                  value={fastTarget}
                  onChange={(e) => setFastTarget(e.target.value as FastVocalTarget)}
                >
                  <option value="instrumental">提取纯伴奏（消除中置人声）</option>
                  <option value="vocals">突出中置人声（削弱两侧伴奏）</option>
                </select>
              </div>
              <div>
                <label className="label">输出格式</label>
                <select
                  className="select"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as 'wav' | 'mp3' | 'flac')}
                >
                  <option value="mp3">MP3 (192kbps)</option>
                  <option value="wav">WAV (无损)</option>
                  <option value="flac">FLAC (无损压缩)</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex gap-3 mt-1">
                <button type="button" onClick={handleStartFast} disabled={fastProc.processing} className="btn-primary flex-1">
                  开始快速分离
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    resetAll()
                  }}
                  className="btn-secondary"
                >
                  重置
                </button>
              </div>
            </div>
          )}

          {engine === 'fast' && (
            <>
              <fastProc.ProgressView />
              <fastProc.ErrorView />
            </>
          )}

          {engine === 'ai' && aiBusy && (
            <div className="mt-5 animate-slide-up space-y-2.5">
              <ProgressBar progress={aiPct / 100} label={aiStage || 'AI 分离中…'} showPercent />
              <div className="flex justify-end">
                <button type="button" onClick={() => abortRef.current?.abort()} className="btn-secondary text-xs">
                  取消处理
                </button>
              </div>
            </div>
          )}

          {engine === 'ai' && aiErr && (
            <div className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap" style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}>
              {aiErr}
            </div>
          )}
        </>
      )}
    </ToolShell>
  )
}

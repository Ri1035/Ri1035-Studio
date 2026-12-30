import { useRef, useState } from 'react'
import { useParams, Link } from 'react-router'
import { CheckCircle2, Download, SlidersHorizontal } from 'lucide-react'
import { getToolById } from '../../../engines/video/data/tools'
import { useI18n } from '../i18n'
import FileUpload from '../components/FileUpload'
import ProgressBar from '../components/ProgressBar'
import ToolShell from '../components/ToolShell'
import { ImageHandoffButtons } from '../components/ImageHandoffButtons'
import { MediaResultPreview } from '../components/MediaResultPreview'
import { cancelCurrentFFmpeg, isCancelledError, runFFmpegTask } from '../../../engines/video/lib/ffmpegEngine'
import { makeIoNames } from '../../../engines/video/lib/fileUrl'
import { generateFFmpegArgs, QUALITY_OPTIONS } from '../../../engines/video/lib/ffmpegCommands'
import { transcodeWithFallback, type NativeContainer } from '../../../engines/video/lib/webcodecs'
import { replaceExtension, downloadBlob } from '../../../engines/video/lib/utils'
import { addHistory, updateHistory } from '../../../engines/video/lib/history'
import { addErrorLog } from '../../../engines/video/lib/errorLog'

export default function GenericToolPage({ forcedId }: { forcedId?: string }) {
  const { id: paramId } = useParams<{ id: string }>()
  const tool = getToolById(forcedId ?? paramId ?? '')
  const { t } = useI18n()

  const [file, setFile] = useState<File | null>(null)
  const [params, setParams] = useState<Record<string, string>>({})
  const [quality, setQuality] = useState('192k')
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<{ blob: Blob; name: string; inputSize: number; durationMs: number } | null>(null)
  const [error, setError] = useState('')
  const [engineLoading, setEngineLoading] = useState(false)
  const cancelledRef = useRef(false)
  const historyIdRef = useRef<string | null>(null)
  const startTimeRef = useRef<number>(0)

  if (!tool) {
    return (
      <div className="text-center py-16">
        <p style={{ color: 'var(--ks-text-secondary)' }}>工具不存在</p>
        <Link to="/video" className="btn-primary mt-4 inline-flex">
          {t('back')}
        </Link>
      </div>
    )
  }

  const config = tool.genericConfig

  const handleCancel = () => {
    cancelledRef.current = true
    cancelCurrentFFmpeg()
    setProcessing(false)
    setEngineLoading(false)
    setProgress(0)
    setError('已取消处理')
    if (historyIdRef.current) {
      updateHistory(historyIdRef.current, {
        status: 'failed',
        errorMessage: '用户取消处理',
        duration: Date.now() - startTimeRef.current,
      })
    }
  }

  const handleStart = async () => {
    if (!file || !config) return
    cancelledRef.current = false
    setProcessing(true)
    setEngineLoading(true)
    setProgress(0)
    setError('')
    setResult(null)
    startTimeRef.current = Date.now()

    const record = addHistory({
      toolId: tool.id,
      toolName: tool.name,
      inputFileName: file.name,
      inputFileSize: file.size,
      outputExt: config.outputExt,
      status: 'processing',
    })
    historyIdRef.current = record.id

    const { inputName, outputName } = makeIoNames(file.name, config.outputExt)

    try {
      const allParams = { ...params }
      if (config.showQuality) allParams.quality = quality

      const args = generateFFmpegArgs(config.command, inputName, outputName, allParams)

      const container: NativeContainer | null =
        config.command === 'to-webm' ? 'webm' : config.command === 'to-ogg' ? 'ogg' : null

      const ffmpegRun = () =>
        runFFmpegTask({
          inputFiles: [{ name: inputName, file }],
          args,
          outputName,
          onProgress: (p) => {
            setEngineLoading(false)
            setProgress(p.progress)
          },
        })

      const blob = container
        ? await transcodeWithFallback({
            file,
            container,
            onProgress: (p) => {
              setEngineLoading(false)
              setProgress(p)
            },
            ffmpegFallback: ffmpegRun,
          })
        : await ffmpegRun()

      const durationMs = Date.now() - startTimeRef.current
      const outName = replaceExtension(file.name, config.outputExt)
      setResult({ blob, name: outName, inputSize: file.size, durationMs })
      updateHistory(record.id, {
        status: 'success',
        outputFileName: outName,
        outputFileSize: blob.size,
        duration: durationMs,
      })
    } catch (e: unknown) {
      if (cancelledRef.current || isCancelledError(e)) {
        setError('已取消处理')
        updateHistory(record.id, {
          status: 'failed',
          errorMessage: '用户取消处理',
          duration: Date.now() - startTimeRef.current,
        })
      } else {
        const errMsg = e instanceof Error ? e.message : '处理失败，请重试'
        setError(errMsg)
        updateHistory(record.id, {
          status: 'failed',
          errorMessage: errMsg,
          duration: Date.now() - startTimeRef.current,
        })
        addErrorLog({
          type: 'ffmpeg',
          message: errMsg,
          stack: e instanceof Error ? e.stack : undefined,
          toolId: tool.id,
        })
      }
    } finally {
      setProcessing(false)
      setEngineLoading(false)
    }
  }

  return (
    <ToolShell tool={tool}>
      {!result ? (
        <>
          <FileUpload
            accept={config?.accept || '*'}
            selectedFiles={file ? [file] : []}
            onFilesSelected={(files) => {
              setFile(files[0])
              setResult(null)
              setError('')
            }}
            onRemove={() => setFile(null)}
          />

          {file && config?.params && config.params.length > 0 && (
            <div className="mt-5 space-y-4 animate-slide-up">
              {config.params.map((p) => (
                <div key={p.key}>
                  <label className="label">{p.label}</label>
                  {p.type === 'select' && (
                    <select
                      className="select"
                      value={params[p.key] || String(p.default)}
                      onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                    >
                      {p.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {p.type === 'slider' && (
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        value={params[p.key] || String(p.default)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                      />
                      <span className="text-sm font-medium w-16 text-right" style={{ color: 'var(--ks-text-secondary)' }}>
                        {params[p.key] || p.default}
                        {p.unit}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {file && config?.showQuality && (
            <div className="mt-5 animate-slide-up">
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

          {processing && (
            <div className="mt-5 animate-slide-up space-y-2.5">
              <ProgressBar
                progress={progress}
                label={engineLoading ? t('loadingEngine') : t('processing')}
                indeterminate={engineLoading}
                showPercent={!engineLoading}
              />
              <div className="flex justify-end">
                <button type="button" onClick={handleCancel} className="btn-secondary text-xs">
                  取消处理
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap" style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}>
              {error}
            </div>
          )}

          {file && (
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                {processing ? t('processing') : t('start')}
              </button>
              {!processing && (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    setResult(null)
                    setError('')
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="video-result-panel animate-slide-up">
          <div className="video-result-head">
            <div className="video-result-check">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--ks-text)', margin: 0 }}>
                {t('done')}
              </h3>
              <p className="text-xs" style={{ color: 'var(--ks-text-secondary)', margin: '2px 0 0' }}>
                {result.name}
              </p>
            </div>
          </div>

          <MediaResultPreview
            blob={result.blob}
            name={result.name}
            inputSize={result.inputSize}
            durationMs={result.durationMs}
          />

          <div className="mt-5 flex flex-wrap gap-3 justify-center">
            <button type="button" onClick={() => downloadBlob(result.blob, result.name)} className="btn-primary">
              <Download size={15} /> {t('download')}
            </button>
            <button
              type="button"
              onClick={() => {
                setResult(null)
                setProgress(0)
                setError('')
              }}
              className="btn-secondary"
            >
              <SlidersHorizontal size={14} /> 微调参数重做
            </button>
            <button
              type="button"
              onClick={() => {
                setResult(null)
                setFile(null)
                setProgress(0)
                setError('')
              }}
              className="btn-ghost"
            >
              处理新文件
            </button>
          </div>
          <ImageHandoffButtons blob={result.blob} name={result.name} />
        </div>
      )}
    </ToolShell>
  )
}

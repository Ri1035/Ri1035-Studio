import { useState, useRef } from 'react'
import { CheckCircle2, Download, SlidersHorizontal } from 'lucide-react'
import ProgressBar from './ProgressBar'
import { ImageHandoffButtons } from './ImageHandoffButtons'
import { useActiveVideoTool } from './ActiveToolContext'
import { MediaResultPreview } from './MediaResultPreview'
import { cancelCurrentFFmpeg, isCancelledError, runFFmpegTask } from '../../../engines/video/lib/ffmpegEngine'
import { transcodeWithFallback, type NativeContainer } from '../../../engines/video/lib/webcodecs'
import { downloadBlob } from '../../../engines/video/lib/utils'
import { buildSafeOutputFileName } from '../../../engines/video/lib/outputName'
import { useI18n } from '../i18n'
import { addHistory, updateHistory } from '../../../engines/video/lib/history'
import { addErrorLog } from '../../../engines/video/lib/errorLog'

interface ResultState {
  blob: Blob
  name: string
  inputSize?: number
  durationMs?: number
}

interface UseToolProcessorOptions {
  outputExt: string
  buildArgs: (inputNames: string[], outputName: string, params: Record<string, string>) => string[]
  inputFiles: { name: string; file: File | Blob }[]
  native?: NativeContainer
  onSuccess?: (result: ResultState) => void
  toolId?: string
  toolName?: string
}

export function useToolProcessor() {
  const { t } = useI18n()
  const activeTool = useActiveVideoTool()
  const [processing, setProcessing] = useState(false)
  const [engineLoading, setEngineLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ResultState | null>(null)
  const historyIdRef = useRef<string | null>(null)
  const startTimeRef = useRef<number>(0)
  const cancelledRef = useRef(false)

  const cancel = () => {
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

  const process = async (opts: UseToolProcessorOptions) => {
    cancelledRef.current = false
    setProcessing(true)
    setEngineLoading(true)
    setProgress(0)
    setError('')
    setResult(null)
    startTimeRef.current = Date.now()

    const firstFile = opts.inputFiles[0]?.file
    const inputFileName = firstFile instanceof File ? firstFile.name : 'input'
    const inputFileSize = opts.inputFiles.reduce((sum, item) => sum + item.file.size, 0)
    const resolvedToolId = opts.toolId || activeTool?.id || 'unknown'
    const resolvedToolName = opts.toolName || activeTool?.name || '媒体处理'

    const record = addHistory({
      toolId: resolvedToolId,
      toolName: resolvedToolName,
      inputFileName,
      inputFileSize,
      outputExt: opts.outputExt,
      status: 'processing',
    })
    historyIdRef.current = record.id

    const outputName = `output_${Date.now()}.${opts.outputExt}`

    try {
      const args = opts.buildArgs(
        opts.inputFiles.map((f) => f.name),
        outputName,
        {},
      )

      const ffmpegRun = () =>
        runFFmpegTask({
          inputFiles: opts.inputFiles,
          args,
          outputName,
          onProgress: (p) => {
            setEngineLoading(false)
            setProgress(p.progress)
          },
        })

      const blob =
        opts.native && firstFile
          ? await transcodeWithFallback({
              file: firstFile,
              container: opts.native,
              onProgress: (p) => {
                setEngineLoading(false)
                setProgress(p)
              },
              ffmpegFallback: ffmpegRun,
            })
          : await ffmpegRun()

      const durationMs = Date.now() - startTimeRef.current
      const resultName = buildSafeOutputFileName(firstFile, opts.inputFiles[0]?.name, opts.outputExt)
      const r: ResultState = { blob, name: resultName, inputSize: inputFileSize, durationMs }
      setResult(r)

      updateHistory(record.id, {
        status: 'success',
        outputFileName: resultName,
        outputFileSize: blob.size,
        duration: durationMs,
      })

      opts.onSuccess?.(r)
    } catch (e: unknown) {
      if (cancelledRef.current || isCancelledError(e)) {
        setError('已取消处理')
        updateHistory(record.id, {
          status: 'failed',
          errorMessage: '用户取消处理',
          duration: Date.now() - startTimeRef.current,
        })
        return
      }
      const errMsg = e instanceof Error ? e.message : String(e || '处理失败，请重试')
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
        toolId: resolvedToolId,
      })
    } finally {
      setProcessing(false)
      setEngineLoading(false)
    }
  }

  const reset = () => {
    setResult(null)
    setProgress(0)
    setError('')
  }

  const ResultView = ({ onReset }: { onReset?: () => void }) => {
    if (!result) return null
    return (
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
            onClick={() => reset()}
            className="btn-secondary"
          >
            <SlidersHorizontal size={14} /> 微调参数重做
          </button>
          <button
            type="button"
            onClick={() => {
              reset()
              onReset?.()
            }}
            className="btn-ghost"
          >
            处理新文件
          </button>
        </div>
        <ImageHandoffButtons blob={result.blob} name={result.name} />
      </div>
    )
  }

  const ProgressView = () => {
    if (!processing) return null
    return (
      <div className="mt-5 animate-slide-up space-y-2.5">
        <ProgressBar
          progress={progress}
          label={engineLoading ? t('loadingEngine') : t('processing')}
          indeterminate={engineLoading}
          showPercent={!engineLoading}
        />
        <div className="flex justify-end">
          <button type="button" onClick={cancel} className="btn-secondary text-xs">
            取消处理
          </button>
        </div>
      </div>
    )
  }

  const ErrorView = () => {
    if (!error) return null
    return (
      <div
        className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap"
        style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}
      >
        {error}
      </div>
    )
  }

  return { processing, progress, error, result, process, cancel, reset, ResultView, ProgressView, ErrorView }
}

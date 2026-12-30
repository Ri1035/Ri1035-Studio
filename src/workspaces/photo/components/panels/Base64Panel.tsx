import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { base64ToBytes, bytesToBase64 } from '../../../../engines/photo/core/base64'
import { saveBlob } from '../../../../engines/photo/utils/download'
import { formatBytes } from '../../../../engines/photo/utils/format'
import { useGlobalFileDrop } from '../../../../shared/useGlobalFileDrop'

type B64Status = 'idle' | 'encoded' | 'decoded' | 'error'

interface Props {
  fallbackFile?: File | null
  onAddToQueue?: (file: File) => void
}

function detectDecodedMime(raw: string): { mime: string; ext: string } {
  const m = raw.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i)
  if (m) {
    const mime = m[1].toLowerCase()
    const ext = mime.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png'
    return { mime, ext }
  }
  return { mime: 'image/png', ext: 'png' }
}

/**
 * Base64 三栏大画布工作区：
 * 中央提供统一大图片框（拖放/粘贴/一键加载队列当前图 + 编解码大图预览），
 * 右侧提供 Data URL / 纯 Base64 复制下载与粘贴解码还原图片并回传队列。
 */
export function Base64Panel({ fallbackFile, onAddToQueue }: Props) {
  const [status, setStatus] = useState<B64Status>('idle')
  const [rawBase64, setRawBase64] = useState('')
  const [mime, setMime] = useState('image/png')
  const [withPrefix, setWithPrefix] = useState(true)
  const [fileName, setFileName] = useState('')
  const [fileSize, setFileSize] = useState(0)
  const [imgDim, setImgDim] = useState<{ w: number; h: number } | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [decodedFile, setDecodedFile] = useState<File | null>(null)
  const [decodeInput, setDecodeInput] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const [sentNotice, setSentNotice] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const urlRef = useRef<string | null>(null)

  const replacePreview = useCallback((next: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = next
    setPreviewUrl(next)
  }, [])

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
  }, [])

  const encodeFile = useCallback(
    async (file: File) => {
      setErrorMsg('')
      setDecodedFile(null)
      const buf = await file.arrayBuffer()
      const b64 = bytesToBase64(new Uint8Array(buf))
      setRawBase64(b64)
      setMime(file.type || 'image/png')
      setFileName(file.name)
      setFileSize(file.size)
      setImgDim(null)
      setStatus('encoded')
      replacePreview(URL.createObjectURL(file))
    },
    [replacePreview],
  )

  // 若进入 Base64 且当前为空，但图片工坊队列已有图片，自动编码队列选中图方便即刻使用
  useEffect(() => {
    if (status !== 'idle' || !fallbackFile) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) void encodeFile(fallbackFile)
    })
    return () => {
      cancelled = true
    }
  }, [status, fallbackFile, encodeFile])

  const { dragging, dismiss } = useGlobalFileDrop({
    enabled: true,
    onDropFiles: (list) => {
      const first = Array.from(list).find((f) => f.type.startsWith('image/'))
      if (first) void encodeFile(first)
    },
  })

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      void encodeFile(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [encodeFile])

  const outputText = rawBase64
    ? withPrefix
      ? `data:${mime};base64,${rawBase64}`
      : rawBase64
    : ''

  const handleDecode = () => {
    setErrorMsg('')
    if (!decodeInput.trim()) {
      setErrorMsg('请先粘贴 Base64 或 Data URL 内容')
      return
    }
    try {
      const bytes = base64ToBytes(decodeInput)
      const { mime: nextMime, ext } = detectDecodedMime(decodeInput)
      const ab = new ArrayBuffer(bytes.byteLength)
      new Uint8Array(ab).set(bytes)
      const blob = new Blob([ab], { type: nextMime })
      const nextFile = new File([blob], `decoded-image.${ext}`, { type: nextMime })
      setStatus('decoded')
      setRawBase64(bytesToBase64(bytes))
      setMime(nextMime)
      setFileName(nextFile.name)
      setFileSize(bytes.byteLength)
      setImgDim(null)
      setDecodedFile(nextFile)
      replacePreview(URL.createObjectURL(blob))
    } catch {
      setStatus('error')
      setErrorMsg('Base64 解码失败，请检查输入是否为合法 Base64 字符串')
    }
  }

  const copyResult = async () => {
    if (!outputText) return
    try {
      await navigator.clipboard.writeText(outputText)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = outputText
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const downloadTxt = () => {
    if (!outputText) return
    const base = fileName.replace(/\.[^.]+$/, '') || 'image'
    saveBlob(new Blob([outputText], { type: 'text/plain' }), `${base}.base64.txt`)
  }

  const resetAll = () => {
    setStatus('idle')
    setRawBase64('')
    setFileName('')
    setFileSize(0)
    setImgDim(null)
    setDecodedFile(null)
    setDecodeInput('')
    setErrorMsg('')
    replacePreview(null)
  }

  return (
    <>
      <section className="photo-stage">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void encodeFile(f)
          }}
        />

        {!previewUrl ? (
          <div className="stage-empty-wrap">
            <div
              className="dropzone"
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  inputRef.current?.click()
                }
              }}
            >
              <div className="dropzone-icon">
                <UploadCloud size={28} />
              </div>
              <div className="dropzone-title">拖拽图片到此处生成 Base64，或在右侧粘贴解码</div>
              <div className="dropzone-hint">
                支持大图即时预览、Data URL / 纯 Base64 切换与解码回传图片队列
              </div>
              <div className="dropzone-shortcut">
                <ClipboardPaste size={13} />
                <span>
                  支持任意处拖放，或按 <kbd>Ctrl+V</kbd> 直接粘贴图片
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="stage-topbar">
              <div className="stage-stats">
                <strong>{fileName || '未命名图片'}</strong>
                <span className="stage-dot">·</span>
                <span>{formatBytes(fileSize)}</span>
                {imgDim && (
                  <>
                    <span className="stage-dot">·</span>
                    <span className="hero-dim-pill">
                      {imgDim.w}×{imgDim.h} px
                    </span>
                  </>
                )}
                {outputText && (
                  <>
                    <span className="stage-dot">·</span>
                    <span className="hero-dim-pill est">
                      {outputText.length.toLocaleString()} 字符
                    </span>
                  </>
                )}
              </div>

              <div className="stage-top-actions">
                <button
                  type="button"
                  className="stage-tool-btn"
                  onClick={() => inputRef.current?.click()}
                >
                  <Plus size={14} /> 更换图片
                </button>
                <button type="button" className="stage-tool-btn ghost" onClick={resetAll}>
                  <Trash2 size={14} /> 清空
                </button>
              </div>
            </div>

            {errorMsg && <div className="stage-notice">{errorMsg}</div>}

            <div className="stage-canvas-layout">
              <div className="hero-viewport">
                <div className="hero-surface">
                  <div className="hero-media-frame">
                    <img
                      src={previewUrl}
                      alt={fileName || 'Base64 预览'}
                      className="hero-img"
                      onLoad={(e) =>
                        setImgDim({
                          w: e.currentTarget.naturalWidth,
                          h: e.currentTarget.naturalHeight,
                        })
                      }
                    />
                  </div>
                </div>
                {decodedFile && (
                  <div className="hero-bottom-bar">
                    <div className="hero-info-meta">
                      <span className="hero-dim-pill done">已从 Base64 解码还原</span>
                      <span className="hero-size-delta">{formatBytes(decodedFile.size)}</span>
                    </div>
                    <div className="hero-quick-actions">
                      <button
                        type="button"
                        className="hero-action-btn primary"
                        onClick={() => saveBlob(decodedFile, decodedFile.name)}
                      >
                        <Download size={13} /> 下载图片
                      </button>
                      {onAddToQueue && (
                        <button
                          type="button"
                          className="hero-action-btn"
                          onClick={() => {
                            onAddToQueue(decodedFile)
                            setSentNotice(true)
                            window.setTimeout(() => setSentNotice(false), 2000)
                          }}
                        >
                          <Layers size={13} /> {sentNotice ? '已加入队列' : '加入图片队列'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      <aside className="photo-inspector" aria-label="Base64 编解码设置">
        <div className="inspector-header">
          <div className="inspector-title-row">
            <h2 className="inspector-title">Base64</h2>
            <span className="inspector-group-pill">格式</span>
          </div>
          <p className="inspector-desc">图片与 Base64 双向互转，左侧实时大图预览</p>
        </div>

        <div className="inspector-body">
          <div className="panel">
            <div className="field">
              <div className="field-head">
                <span className="field-label">图片 → Base64 编码结果</span>
                <label className="b64-prefix-toggle">
                  <input
                    type="checkbox"
                    checked={withPrefix}
                    onChange={(e) => setWithPrefix(e.target.checked)}
                  />
                  <span>含 data: 前缀</span>
                </label>
              </div>
              <textarea
                className="glass-input b64-textarea"
                readOnly
                placeholder="在左侧选择或拖入图片后自动生成编码…"
                value={
                  outputText.length > 4000
                    ? `${outputText.slice(0, 4000)}\n…（已截断显示，复制与下载为完整内容）`
                    : outputText
                }
              />
              <div className="input-row">
                <button
                  type="button"
                  className="glossy-btn small"
                  disabled={!outputText}
                  onClick={() => void copyResult()}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? '已复制' : '复制编码'}
                </button>
                <button
                  type="button"
                  className="glossy-btn secondary small"
                  disabled={!outputText}
                  onClick={downloadTxt}
                >
                  <Download size={13} /> 下载 .txt
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">Base64 → 图片解码预览</span>
              <textarea
                className="glass-input b64-textarea"
                placeholder="粘贴 data:image/...;base64,xxxx 或纯 Base64 字符串"
                value={decodeInput}
                onChange={(e) => setDecodeInput(e.target.value)}
              />
              <button
                type="button"
                className="glossy-btn secondary small"
                onClick={handleDecode}
              >
                <ArrowDownToLine size={13} /> 解码到左侧大画布预览
              </button>
            </div>
          </div>
        </div>

        <div className="inspector-footer">
          <button
            type="button"
            className="glossy-btn full-width"
            onClick={() => inputRef.current?.click()}
          >
            <ImageIcon size={15} /> {previewUrl ? '选择新图片编码' : '选择图片编码'}
          </button>
        </div>
      </aside>

      {dragging && (
        <div className="photo-drop-overlay" onClick={dismiss} aria-hidden="true">
          <div className="photo-drop-overlay-card">
            <UploadCloud size={34} />
            <strong>松手即可导入到「Base64」</strong>
            <span>即刻生成完整编码并大图预览</span>
          </div>
        </div>
      )}
    </>
  )
}

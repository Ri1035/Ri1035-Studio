import { useCallback, useRef, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

/** UTF-8 安全的 Base64 编码（分块处理大文本） */
function encodeText(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** UTF-8 安全的 Base64 解码 */
function decodeText(b64: string): string {
  const binary = atob(b64.trim())
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

type Mode = 'encode' | 'decode'

export default function Base64Tool() {
  const [mode, setMode] = useState<Mode>('encode')
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const [imageData, setImageData] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleConvert = useCallback(() => {
    setError('')
    if (!input) {
      setOutput('')
      return
    }
    try {
      if (mode === 'encode') setOutput(encodeText(input))
      else setOutput(decodeText(input))
    } catch (err) {
      setOutput('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [input, mode])

  const handleImage = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => setImageData(String(reader.result ?? ''))
    reader.onerror = () => setError('读取图片失败')
    reader.readAsDataURL(file)
  }, [])

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2.5">
        {(
          [
            ['encode', '文本 → Base64'],
            ['decode', 'Base64 → 文本'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m)
              setOutput('')
              setError('')
            }}
            className={[
              'rounded-xl border border-[var(--sk-border-strong)] px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-[#2192EB] text-white border-transparent' : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={handleConvert}
          className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
        >
          立即转换
        </button>
        <span className="ml-auto text-xs font-bold text-[var(--sk-text-3)]">
          {output ? `${new Blob([output]).size} 字符` : '等待转换'}
        </span>
      </div>

      <div className="grid flex-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-bold" htmlFor="base64-input">
            {mode === 'encode' ? '输入文本' : '输入 Base64 字符串'}
          </label>
          <textarea
            id="base64-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder={mode === 'encode' ? '输入要编码的文本…' : '输入 Base64 字符串…'}
            className="min-h-[clamp(220px,34vh,420px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
        </div>

        <div className="flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">输出结果</span>
            {output && <CopyButton text={output} />}
          </div>
          {error ? (
            <div className="min-h-[clamp(220px,34vh,420px)] flex-1 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-bold text-red-600">
              {error}
            </div>
          ) : (
            <pre className="min-h-[clamp(220px,34vh,420px)] max-h-[50vh] flex-1 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3.5 font-mono text-xs break-all leading-relaxed text-white">
              {output || '转换结果将显示在这里'}
            </pre>
          )}
        </div>
      </div>

      <div className="border-t border-[var(--sk-border)] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">图片 → Base64（data URL）</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => e.target.files?.[0] && handleImage(e.target.files[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-1.5 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
          >
            选择图片
          </button>
        </div>
        {imageData ? (
          <div className="flex flex-wrap items-start gap-4">
            <img src={imageData} alt="预览" className="h-28 rounded-xl border border-[var(--sk-border-strong)] object-contain" />
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex justify-end">
                <CopyButton text={imageData} />
              </div>
              <pre className="max-h-40 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3 font-mono text-xs break-all text-white">
                {imageData}
              </pre>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--sk-text-3)]">选择一张图片，转换结果将显示为 data URL（完整图片编解码亦可前往图片工坊 → Base64）。</p>
        )}
      </div>
    </div>
  )
}

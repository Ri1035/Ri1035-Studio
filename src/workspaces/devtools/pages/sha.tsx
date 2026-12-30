import { useCallback, useRef, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const
type Algorithm = (typeof ALGORITHMS)[number]

async function digestBytes(data: ArrayBuffer, algorithm: Algorithm): Promise<string> {
  const buf = await crypto.subtle.digest(algorithm, data)
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export default function ShaTool() {
  const [algorithm, setAlgorithm] = useState<Algorithm>('SHA-256')
  const [input, setInput] = useState('')
  const [textHash, setTextHash] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [fileName, setFileName] = useState('')
  const [expected, setExpected] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleText = useCallback(async () => {
    setError('')
    if (!input) {
      setTextHash('')
      return
    }
    try {
      setBusy(true)
      const data = new TextEncoder().encode(input)
      setTextHash(await digestBytes(data.buffer, algorithm))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }, [input, algorithm])

  const handleFile = useCallback(
    async (file: File) => {
      setError('')
      setFileName(file.name)
      setFileHash('计算中…')
      try {
        const buf = await file.arrayBuffer()
        setFileHash(await digestBytes(buf, algorithm))
      } catch (err) {
        setFileHash('')
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [algorithm],
  )

  const actualForCompare = (fileHash && fileHash !== '计算中…' ? fileHash : textHash).trim().toLowerCase()
  const expectedClean = expected.trim().toLowerCase()
  const compareState =
    expectedClean && actualForCompare
      ? actualForCompare === expectedClean
        ? 'match'
        : 'mismatch'
      : 'idle'

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="sha-alg">
          哈希算法（Web Crypto 原生，数据不出浏览器）
        </label>
        <div className="flex flex-wrap gap-2">
          {ALGORITHMS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAlgorithm(a)}
              className={[
                'rounded-xl border border-[var(--sk-border-strong)] px-4 py-2 font-mono text-sm font-bold transition-colors',
                algorithm === a ? 'bg-[#2192EB] text-white border-transparent' : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
              ].join(' ')}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="grid flex-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-bold" htmlFor="sha-text">
            文本哈希
          </label>
          <textarea
            id="sha-text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="输入要计算哈希的文本…"
            className="min-h-[clamp(180px,30vh,380px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleText}
              disabled={busy}
              className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1] disabled:opacity-50"
            >
              计算哈希
            </button>
            {textHash && (
              <span className="flex items-center gap-2 font-mono text-sm">
                <code className="max-w-xl break-all rounded-lg bg-black px-2.5 py-1 text-white">{textHash}</code>
                <CopyButton text={textHash} label="" className="px-2 py-1 text-xs" />
              </span>
            )}
          </div>
        </div>

        <div
          className="flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-5"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files?.[0]
            if (f) void handleFile(f)
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold">文件哈希（{algorithm} · 支持拖放）</span>
            <input
              ref={fileRef}
              type="file"
              onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-1.5 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              选择文件
            </button>
          </div>
          {fileName ? (
            <div className="space-y-3">
              <div className="text-sm font-bold text-[var(--sk-text-2)]">{fileName}</div>
              {fileHash && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
                  <code className="max-w-xl break-all rounded-lg bg-black px-2.5 py-1 text-white">{fileHash}</code>
                  {fileHash !== '计算中…' && <CopyButton text={fileHash} label="" className="px-2 py-1 text-xs" />}
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--sk-border-strong)] p-6 text-center text-sm text-[var(--sk-text-3)] transition-colors hover:border-[#2192EB]"
            >
              点击或拖拽任意本地文件到此处计算 {algorithm} 校验值，全过程不上传网络
            </div>
          )}
        </div>
      </div>

      {/* 预期摘要一致性校验栏 */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-[var(--sk-text-2)]" htmlFor="sha-compare">
            预期 {algorithm} 比对校验（粘贴安装包官方校验值自动核对）
          </label>
          {compareState === 'match' && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: 'var(--sk-ok-soft)', color: 'var(--sk-ok)' }}>
              ✓ 校验完全一致
            </span>
          )}
          {compareState === 'mismatch' && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: 'var(--sk-err-soft)', color: 'var(--sk-err)' }}>
              ✗ 校验值不匹配
            </span>
          )}
        </div>
        <input
          id="sha-compare"
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
          spellCheck={false}
          placeholder={`粘贴预期的 ${algorithm} 十六进制摘要进行核对…`}
          className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3 py-2 font-mono text-xs outline-none focus:border-[#2192EB]"
        />
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
    </div>
  )
}

import { useCallback, useRef, useState } from 'react'
import SparkMD5 from 'spark-md5'
import { CopyButton } from '../../../shared/CopyButton'

export default function Md5Tool() {
  const [input, setInput] = useState('')
  const [textHash, setTextHash] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [fileName, setFileName] = useState('')
  const [expected, setExpected] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleText = useCallback(() => {
    setError('')
    if (!input) {
      setTextHash('')
      return
    }
    setTextHash(SparkMD5.hash(input))
  }, [input])

  const handleFile = useCallback((file: File) => {
    setError('')
    setFileName(file.name)
    setFileHash('计算中…')
    const reader = new FileReader()
    reader.onload = () => {
      const spark = new SparkMD5.ArrayBuffer()
      spark.append(reader.result as ArrayBuffer)
      setFileHash(spark.end())
    }
    reader.onerror = () => {
      setFileHash('')
      setError('读取文件失败')
    }
    reader.readAsArrayBuffer(file)
  }, [])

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
      <div className="grid flex-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-bold" htmlFor="md5-text">
            文本 MD5
          </label>
          <textarea
            id="md5-text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="输入要计算 MD5 的文本…"
            className="min-h-[clamp(200px,34vh,420px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleText}
              className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
            >
              计算 MD5
            </button>
            {textHash && (
              <span className="flex items-center gap-2 font-mono text-sm">
                <code className="break-all rounded-lg bg-black px-2.5 py-1 text-white">{textHash}</code>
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
            if (f) handleFile(f)
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold">文件 MD5 校验（支持拖放）</span>
            <input
              ref={fileRef}
              type="file"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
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
                  <code className="break-all rounded-lg bg-black px-2.5 py-1 text-white">{fileHash}</code>
                  {fileHash !== '计算中…' && <CopyButton text={fileHash} label="" className="px-2 py-1 text-xs" />}
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--sk-border-strong)] p-6 text-center text-sm text-[var(--sk-text-3)] transition-colors hover:border-[#2192EB]"
            >
              点击或拖拽任意本地文件到此处计算 MD5 摘要，全过程不上传网络
            </div>
          )}
        </div>
      </div>

      {/* 预期摘要一致性校验栏 */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-[var(--sk-text-2)]" htmlFor="md5-compare">
            预期 MD5 比对校验（粘贴官方摘要，自动忽略大小写与空白）
          </label>
          {compareState === 'match' && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: 'var(--sk-ok-soft)', color: 'var(--sk-ok)' }}>
              ✓ 摘要完全一致
            </span>
          )}
          {compareState === 'mismatch' && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: 'var(--sk-err-soft)', color: 'var(--sk-err)' }}>
              ✗ 摘要不匹配
            </span>
          )}
        </div>
        <input
          id="md5-compare"
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
          spellCheck={false}
          placeholder="粘贴预期的 32 位 MD5 摘要进行核对…"
          className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3 py-2 font-mono text-xs outline-none focus:border-[#2192EB]"
        />
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
    </div>
  )
}

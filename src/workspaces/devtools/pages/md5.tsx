import { useCallback, useRef, useState } from 'react'
import SparkMD5 from 'spark-md5'
import { CopyButton } from '../../../shared/CopyButton'

export default function Md5Tool() {
  const [input, setInput] = useState('')
  const [textHash, setTextHash] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [fileName, setFileName] = useState('')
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

  return (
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
          className="min-h-[clamp(220px,38vh,460px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm outline-none focus:border-[#2192EB]"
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

      <div className="flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">文件 MD5 校验</span>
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
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--sk-border-strong)] p-6 text-center text-sm text-[var(--sk-text-3)]">
            点击右上角选择任意本地文件计算 MD5 摘要，全过程不上传网络
          </div>
        )}
      </div>

      {error && <div className="lg:col-span-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
    </div>
  )
}

import { replaceExtension } from './utils'

/** 安全推导用户友好输出文件名（绝不出现前缀丢失变成 `.mp3` / `.mp4` 的情况） */
export function buildSafeOutputFileName(
  firstFile: File | Blob | undefined,
  virtualName: string | undefined,
  outputExt: string,
): string {
  const realName = firstFile instanceof File && firstFile.name.trim() ? firstFile.name.trim() : ''
  const cleanedVirtual = (virtualName || '').replace(/^input_\d+/, '').replace(/^\./, '')
  const baseSource = realName || cleanedVirtual || `output_${Date.now()}`
  const replaced = replaceExtension(baseSource, outputExt)
  if (!replaced || replaced.startsWith('.')) {
    return `output_${Date.now()}.${outputExt}`
  }
  return replaced
}

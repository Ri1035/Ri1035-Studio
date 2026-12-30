import { useEffect } from 'react'
import { APP_NAME } from '../version'
import { findCommandByLocation } from './commandIndex'

const DEFAULT_TITLE = `${APP_NAME} · 纯本地矢量与多媒体创作工作台`

/** 根据当前路径和查询参数推导清晰的浏览器标签页标题 */
export function resolveStudioTitle(pathname: string, search: string): string {
  if (pathname === '/' && !search) return DEFAULT_TITLE
  if (pathname.startsWith('/home')) return `个人主页 · ${APP_NAME}`

  const matched = findCommandByLocation(pathname, search)
  if (matched) return `${matched.title} · ${APP_NAME}`

  if (pathname.startsWith('/photo')) return `图片工坊 · ${APP_NAME}`
  if (pathname.startsWith('/video')) return `音视频工坊 · ${APP_NAME}`
  if (pathname.startsWith('/tools')) return `开发工具 · ${APP_NAME}`
  return DEFAULT_TITLE
}

/** 自动同步浏览器标签页标题，多标签工作流一目了然 */
export function useDocumentTitle(pathname: string, search: string): void {
  useEffect(() => {
    if (typeof document === 'undefined') return
    document.title = resolveStudioTitle(pathname, search)
  }, [pathname, search])
}

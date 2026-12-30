import { lazy } from 'react'

/**
 * 顶层组合根懒加载与悬停预加载工厂（位于 src/ 根层，严守工坊自治与分层隔离规范）。
 * 鼠标悬停顶栏或输入 Ctrl+K 时提前触发对应 chunk 拉取，首屏保持 0 字节额外加载。
 */
export const workspaceImporters = {
  vector: () => import('./workspaces/vector/VectorWorkspace'),
  photo: () => import('./workspaces/photo/PhotoWorkspace'),
  eraser: () => import('./workspaces/eraser/EraserWorkspace'),
  collage: () => import('./workspaces/collage/CollageWorkspace'),
  video: () => import('./workspaces/video/VideoWorkspace'),
  tools: () => import('./workspaces/devtools/DevToolsWorkspace'),
  home: () => import('./workspaces/home/HomeWorkspace'),
} as const

export type WorkspaceChunkKey = keyof typeof workspaceImporters

const prefetched = new Set<WorkspaceChunkKey>()

export function prefetchWorkspace(key: WorkspaceChunkKey): void {
  if (prefetched.has(key)) return
  prefetched.add(key)
  void workspaceImporters[key]().catch(() => {
    prefetched.delete(key)
  })
}

export function prefetchByRoute(to: string): void {
  if (to.startsWith('/home')) {
    prefetchWorkspace('home')
    return
  }
  if (to.startsWith('/photo')) {
    prefetchWorkspace('photo')
    if (to.includes('mode=eraser')) prefetchWorkspace('eraser')
    if (to.includes('mode=collage')) prefetchWorkspace('collage')
    return
  }
  if (to.startsWith('/eraser')) {
    prefetchWorkspace('photo')
    prefetchWorkspace('eraser')
    return
  }
  if (to.startsWith('/collage')) {
    prefetchWorkspace('photo')
    prefetchWorkspace('collage')
    return
  }
  if (to.startsWith('/video')) {
    prefetchWorkspace('video')
    return
  }
  if (to.startsWith('/tools')) {
    prefetchWorkspace('tools')
    return
  }
  prefetchWorkspace('vector')
}

export const LazyVectorWorkspace = lazy(workspaceImporters.vector)
export const LazyPhotoWorkspace = lazy(workspaceImporters.photo)
export const LazyEraserWorkspace = lazy(workspaceImporters.eraser)
export const LazyCollageWorkspace = lazy(workspaceImporters.collage)
export const LazyVideoWorkspace = lazy(workspaceImporters.video)
export const LazyDevToolsWorkspace = lazy(workspaceImporters.tools)
export const LazyHomeWorkspace = lazy(workspaceImporters.home)

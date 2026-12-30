import { Suspense, useCallback } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { StudioShell } from './design-system/StudioShell'
import { WorkspaceBoundary } from './design-system/WorkspaceBoundary'
import {
  LazyCollageWorkspace,
  LazyDevToolsWorkspace,
  LazyEraserWorkspace,
  LazyHomeWorkspace,
  LazyPhotoWorkspace,
  LazyVectorWorkspace,
  LazyVideoWorkspace,
  prefetchByRoute,
} from './workspaceLoaders'

function WorkspaceFallback() {
  return (
    <div
      style={{
        flex: 1,
        display: 'grid',
        placeItems: 'center',
        color: 'var(--sk-text-3)',
        fontSize: 13,
      }}
    >
      正在载入工作台…
    </div>
  )
}

export default function App() {
  // 组合根插槽注入：保持 photo / eraser / collage 三个工坊彻底零直连与独立错误边界
  const renderEmbeddedPhotoMode = useCallback((mode: 'eraser' | 'collage') => {
    if (mode === 'eraser') {
      return (
        <WorkspaceBoundary name="框选消除">
          <Suspense fallback={<WorkspaceFallback />}>
            <LazyEraserWorkspace />
          </Suspense>
        </WorkspaceBoundary>
      )
    }
    return (
      <WorkspaceBoundary name="拼图工坊">
        <Suspense fallback={<WorkspaceFallback />}>
          <LazyCollageWorkspace />
        </Suspense>
      </WorkspaceBoundary>
    )
  }, [])

  return (
    <BrowserRouter>
      <StudioShell onPrefetchRoute={prefetchByRoute}>
        <Suspense fallback={<WorkspaceFallback />}>
          <Routes>
            <Route
              path="/"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <LazyVectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/vector"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <LazyVectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/home"
              element={
                <WorkspaceBoundary name="个人主页">
                  <LazyHomeWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/photo"
              element={
                <WorkspaceBoundary name="图片工坊">
                  <LazyPhotoWorkspace renderEmbeddedMode={renderEmbeddedPhotoMode} />
                </WorkspaceBoundary>
              }
            />
            {/* 保留原独立路径向图片工坊融合子模式的兼容跳转 */}
            <Route path="/eraser" element={<Navigate to="/photo?mode=eraser" replace />} />
            <Route path="/collage" element={<Navigate to="/photo?mode=collage" replace />} />
            <Route
              path="/video"
              element={
                <WorkspaceBoundary name="音视频工坊">
                  <LazyVideoWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/video/tool/:id"
              element={
                <WorkspaceBoundary name="音视频工坊">
                  <LazyVideoWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/tools"
              element={
                <WorkspaceBoundary name="开发工具">
                  <LazyDevToolsWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/tools/:id"
              element={
                <WorkspaceBoundary name="开发工具">
                  <LazyDevToolsWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </StudioShell>
    </BrowserRouter>
  )
}

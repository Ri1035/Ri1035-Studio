import { Suspense, lazy, useCallback } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { StudioShell } from './design-system/StudioShell'
import { WorkspaceBoundary } from './design-system/WorkspaceBoundary'

const VectorWorkspace = lazy(() => import('./workspaces/vector/VectorWorkspace'))
const PhotoWorkspace = lazy(() => import('./workspaces/photo/PhotoWorkspace'))
const EraserWorkspace = lazy(() => import('./workspaces/eraser/EraserWorkspace'))
const CollageWorkspace = lazy(() => import('./workspaces/collage/CollageWorkspace'))
const VideoWorkspace = lazy(() => import('./workspaces/video/VideoWorkspace'))
const DevToolsWorkspace = lazy(() => import('./workspaces/devtools/DevToolsWorkspace'))
const HomeWorkspace = lazy(() => import('./workspaces/home/HomeWorkspace'))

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
            <EraserWorkspace />
          </Suspense>
        </WorkspaceBoundary>
      )
    }
    return (
      <WorkspaceBoundary name="拼图工坊">
        <Suspense fallback={<WorkspaceFallback />}>
          <CollageWorkspace />
        </Suspense>
      </WorkspaceBoundary>
    )
  }, [])

  return (
    <BrowserRouter>
      <StudioShell>
        <Suspense fallback={<WorkspaceFallback />}>
          <Routes>
            <Route
              path="/"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <VectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/vector"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <VectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/home"
              element={
                <WorkspaceBoundary name="个人主页">
                  <HomeWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/photo"
              element={
                <WorkspaceBoundary name="图片工坊">
                  <PhotoWorkspace renderEmbeddedMode={renderEmbeddedPhotoMode} />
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
                  <VideoWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/video/tool/:id"
              element={
                <WorkspaceBoundary name="音视频工坊">
                  <VideoWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/tools"
              element={
                <WorkspaceBoundary name="开发工具">
                  <DevToolsWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/tools/:id"
              element={
                <WorkspaceBoundary name="开发工具">
                  <DevToolsWorkspace />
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

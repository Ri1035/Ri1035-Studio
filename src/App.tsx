import { Suspense, useCallback, useDeferredValue } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { PageTransitionLoader } from './design-system/PageTransitionLoader'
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

/**
 * 真·零白闪路由容器：
 * 通过 React 19 useDeferredValue(location) 将路由渲染滞后到新工坊 chunk 就绪后再提交，
 * 弱网首次切换工坊时旧页面保持稳定不闪白，并由顶栏流光进度条 + 方向感知动画平滑衔接。
 */
function StudioRoutesShell() {
  const location = useLocation()
  const deferredLocation = useDeferredValue(location)
  const isRouting =
    location.pathname !== deferredLocation.pathname || location.search !== deferredLocation.search

  // 组合根插槽注入：保持 photo / eraser / collage 三个工坊彻底零直连与独立错误边界
  const renderEmbeddedPhotoMode = useCallback((mode: 'eraser' | 'collage') => {
    if (mode === 'eraser') {
      return (
        <WorkspaceBoundary name="框选消除">
          <Suspense
            fallback={
              <PageTransitionLoader compact label="正在准备框选消除画布" hint="PatchMatch 即时就绪 · 按需加载 LaMa" />
            }
          >
            <LazyEraserWorkspace />
          </Suspense>
        </WorkspaceBoundary>
      )
    }
    return (
      <WorkspaceBoundary name="拼图工坊">
        <Suspense
          fallback={
            <PageTransitionLoader compact label="正在准备拼图工坊" hint="207 套网格布局与长拼图切片" />
          }
        >
          <LazyCollageWorkspace />
        </Suspense>
      </WorkspaceBoundary>
    )
  }, [])

  return (
    <StudioShell onPrefetchRoute={prefetchByRoute} isRouting={isRouting}>
      <Suspense fallback={<PageTransitionLoader label="正在切换创作工作台" hint="纯本地引擎按需载入" />}>
        <Routes location={deferredLocation}>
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
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <StudioRoutesShell />
    </BrowserRouter>
  )
}

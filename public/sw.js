/**
 * Ri1035-Studio 轻量离线应用壳 Service Worker。
 * 严格仅处理同源静态资源与离线导航回退，绝不拦截外部 R2/CDN 跨域模型请求，
 * 完整保留服务端 COOP: same-origin 与 COEP: credentialless 跨源隔离头。
 */

const SHELL_CACHE = 'ri1035-studio-shell-v1.9'
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/logo.svg',
  '/icon-light-192.png',
  '/icon-light-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('ri1035-studio-shell-') && k !== SHELL_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isImmutableSameOriginAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/vendor/') ||
    pathname.startsWith('/ort/') ||
    pathname.startsWith('/ffmpeg-core/') ||
    pathname.startsWith('/ffmpeg-core-mt/')
  )
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // 跳过所有外部域名（如 R2 模型桶、CDN），避免干扰 COEP credentialless 策略
  if (url.origin !== self.location.origin) return
  if (url.pathname === '/sw.js') return

  // 页面导航请求：网络优先（确保实时更新与 COOP/COEP 头完整），断网时回退缓存的 index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone()
            void caches.open(SHELL_CACHE).then((c) => c.put('/index.html', copy))
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match('/index.html')
          return cached || Response.error()
        }),
    )
    return
  }

  // 同源指纹化静态资源与本地引擎核心：缓存优先，未命中再拉取并写入离线壳缓存
  if (isImmutableSameOriginAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone()
            void caches.open(SHELL_CACHE).then((c) => c.put(request, copy))
          }
          return response
        })
      }),
    )
    return
  }

  // 图标与清单等其他同源静态文件：Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone()
            void caches.open(SHELL_CACHE).then((c) => c.put(request, copy))
          }
          return response
        })
        .catch(() => cached || Response.error())
      return cached || networkFetch
    }),
  )
})

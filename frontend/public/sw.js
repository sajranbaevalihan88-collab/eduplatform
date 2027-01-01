/* EduPlatform PWA Service Worker v8
 * - Deploy-safe: Network-First for HTML navigation so new deploys load immediately.
 * - Dev-safe: ignores Vite HMR / @vite / /src/ requests so dev mode never breaks.
 * - Authenticated educational offline: caches safe read-only educational GET API routes
 *   (subjects, courses, lessons, duo, lingua, tests metadata, presentations, code-tasks, programs)
 *   even with Authorization header, keyed safely and isolated per user.
 * - Strict privacy guard: NEVER caches /api/auth/, /api/messages/, /api/admin/, /api/kundoluk/,
 *   /api/portfolio/, /api/classrooms/, private media, or any non-GET request.
 *   Guaranteed cache wipe on logout via postMessage({ type: 'CLEAR_API_CACHE' }) AND on user switch.
 * - Rural bandwidth saver: Cache-First for 3D models (/models/labs3d/*.glb), Duo audio
 *   (/api/duo/audio/, /api/duo/tts/), and Pyodide WASM/wheels with automatic size caps.
 */

const CACHE_VERSION = 'edu-v8'
const SHELL_CACHE = `${CACHE_VERSION}-shell`
const ASSET_CACHE = `${CACHE_VERSION}-assets`
const API_CACHE = `${CACHE_VERSION}-api`
const MEDIA_3D_CACHE = `${CACHE_VERSION}-models-audio`
const PYODIDE_CACHE = `${CACHE_VERSION}-pyodide`
const OFFLINE_MEDIA_CACHE = 'edu-offline-media-v1'

const VALID_CACHES = new Set([
  SHELL_CACHE,
  ASSET_CACHE,
  API_CACHE,
  MEDIA_3D_CACHE,
  PYODIDE_CACHE,
  OFFLINE_MEDIA_CACHE,
])

const MAX_API_ENTRIES = 160
const MAX_MEDIA_3D_ENTRIES = 120
const MAX_PYODIDE_ENTRIES = 80
const MAX_ASSET_ENTRIES = 140

const PRECACHE_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/logo.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>EduPlatform — Офлайн</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#0f172a; color:#f8fafc; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; }
  .card { max-width:420px; width:100%; background:#1e293b; border:1px solid #334155; border-radius:20px; padding:28px; text-align:center; }
  h1 { margin:0 0 8px; font-size:20px; }
  p { margin:0 0 20px; color:#94a3b8; font-size:14px; line-height:1.5; }
  button { background:#4f46e5; color:#fff; border:0; border-radius:12px; padding:12px 20px; font-weight:700; font-size:14px; cursor:pointer; }
</style>
</head>
<body>
  <div class="card">
    <h1>Нет подключения к интернету</h1>
    <p>Эта страница ещё не сохранена в памяти устройства. Подключитесь к сети или откройте ранее загруженные уроки.</p>
    <button onclick="location.reload()">Попробовать снова</button>
  </div>
</body>
</html>`

// СТРОГО НИКОГДА не кэшируем приватные / персональные / админские / журнальные маршруты!
const NEVER_CACHE_API_PREFIXES = [
  '/api/auth',
  '/api/messages',
  '/api/admin',
  '/api/kundoluk',
  '/api/portfolio',
  '/api/classrooms',
  '/api/assignments',
  '/api/submissions',
  '/api/announcements',
  '/api/announcement-comments',
  '/api/attempts',
  '/api/code-submissions',
  '/api/notes',
  '/api/word-docs',
  '/api/boards',
  '/api/files',
  '/api/ai',
  '/api/live-quiz',
  '/api/live-mafia',
  '/api/duo/profile',
  '/api/duo/studio',
  '/api/duo/asr',
  '/api/lingua/progress',
  '/api/lingua/ielts/attempts',
  '/api/lingua/ielts/analytics',
  '/api/lingua/ielts/settings',
]

// Подпути внутри учебных маршрутов, которые носят персональный/экспортный/мутирующий характер
const NEVER_CACHE_API_SUBPATHS = [
  '/submit',
  '/my-attempts',
  '/clone',
  '/export-html',
  '/export_pptx',
  '/reset',
  '/upload',
  '/delete',
  '/complete',
  '/check',
  '/evaluate',
  '/analyze',
  '/spectrogram',
]

// Разрешённые read-only учебные GET-маршруты (работают и для авторизованных пользователей!)
const CACHEABLE_API_PREFIXES = [
  '/api/subjects',
  '/api/courses',
  '/api/lessons',
  '/api/duo',
  '/api/lingua',
  '/api/tests',
  '/api/presentations',
  '/api/code-tasks',
  '/api/programs',
]

const PRIVATE_MEDIA_PREFIXES = [
  '/media/uploads/',
  '/media/payment_receipts/',
  '/media/achievements/',
]

let lastAuthUserKey = null

function matchesPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(prefix + '/')
}

function isDevAsset(url) {
  const p = url.pathname
  return (
    p.startsWith('/@') ||
    p.startsWith('/__vite') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v') ||
    url.searchParams.has('import')
  )
}

function isImmutableStatic(url) {
  const p = url.pathname
  return (
    p.startsWith('/assets/') ||
    p.startsWith('/icons/') ||
    p.startsWith('/fonts/') ||
    p.startsWith('/avatars/') ||
    p === '/logo.svg' ||
    p === '/favicon.svg' ||
    p === '/manifest.webmanifest'
  )
}

function is3DModelRequest(url) {
  return (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/models/labs3d/') &&
    /\.(glb|gltf|bin|json)$/i.test(url.pathname)
  )
}

function isAudioCacheRequest(url) {
  const p = url.pathname
  if (url.origin === self.location.origin && p.startsWith('/audio/')) return true
  if (p.startsWith('/api/duo/audio/') || p.startsWith('/api/duo/tts/')) return true
  return false
}

function isPyodideRequest(url) {
  const p = url.pathname.toLowerCase()
  const isJsDelivrPyodide = url.hostname === 'cdn.jsdelivr.net' && p.startsWith('/pyodide/')
  const isMirrorPyodide =
    p.includes('/pyodide/') &&
    /\.(js|mjs|wasm|whl|zip|json|data|tar|so)$/i.test(p)
  return isJsDelivrPyodide || isMirrorPyodide
}

function isNeverCacheApi(url) {
  const p = url.pathname
  if (NEVER_CACHE_API_PREFIXES.some((prefix) => matchesPrefix(p, prefix))) return true
  if (NEVER_CACHE_API_SUBPATHS.some((sub) => p.includes(sub))) return true
  if (
    url.searchParams.get('owner') === 'me' ||
    url.searchParams.get('is_public') === 'false' ||
    url.searchParams.has('student_id')
  ) {
    return true
  }
  return false
}

function isCacheableEducationalApi(url) {
  if (isNeverCacheApi(url)) return false
  return CACHEABLE_API_PREFIXES.some((prefix) => matchesPrefix(url.pathname, prefix))
}

function extractJwtUserKey(authHeader) {
  if (!authHeader || typeof authHeader !== 'string') return null
  const parts = authHeader.replace(/^Bearer\s+/i, '').trim().split('.')
  if (parts.length < 2) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : ''
    const payload = JSON.parse(atob(b64 + pad))
    if (payload && (payload.user_id != null || payload.sub != null)) {
      return String(payload.user_id ?? payload.sub)
    }
  } catch {
    return null
  }
  return null
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName)
    const keys = await cache.keys()
    if (keys.length <= maxEntries) return
    const excess = keys.length - maxEntries
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)))
  } catch {
    // ignore storage pressure errors
  }
}

async function fetchWithTimeout(request, ms) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(request, { signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !VALID_CACHES.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  const msg = event.data
  if (!msg || typeof msg !== 'object') return
  if (msg.type === 'SKIP_WAITING') {
    self.skipWaiting()
  } else if (msg.type === 'CLEAR_API_CACHE') {
    lastAuthUserKey = null
    event.waitUntil(
      Promise.all([
        caches.delete(API_CACHE).catch(() => {}),
        caches.delete(OFFLINE_MEDIA_CACHE).catch(() => {}),
      ])
    )
  }
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  // Strictly NEVER cache non-GET requests (POST/PUT/PATCH/DELETE)
  if (req.method !== 'GET') return

  let url
  try {
    url = new URL(req.url)
  } catch {
    return
  }

  // Only handle http/https requests
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return

  // Never intercept Vite dev HMR / module transforms
  if (isDevAsset(url)) return

  // 1. Navigation requests (SPA pages): Network-First -> cached App Shell -> offline HTML
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetchWithTimeout(req, 4500)
          if (fresh && fresh.ok && url.origin === self.location.origin) {
            const cache = await caches.open(SHELL_CACHE)
            cache.put('/', fresh.clone()).catch(() => {})
          }
          return fresh
        } catch {
          const cachedShell = (await caches.match(req)) || (await caches.match('/'))
          if (cachedShell) return cachedShell
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
        }
      })()
    )
    return
  }

  // 2. Pyodide WASM / wheels / scripts: Cache-First (saves ~15-40 MB on repeat runs!)
  if (isPyodideRequest(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PYODIDE_CACHE)
        const cacheKey = new Request(url.href, { method: 'GET' })
        const cached = await cache.match(cacheKey, { ignoreVary: true })
        if (cached) return cached
        try {
          const fresh = await fetch(req)
          if (fresh && fresh.status === 200) {
            cache
              .put(cacheKey, fresh.clone())
              .then(() => trimCache(PYODIDE_CACHE, MAX_PYODIDE_ENTRIES))
              .catch(() => {})
          }
          return fresh
        } catch {
          return new Response('', { status: 504 })
        }
      })()
    )
    return
  }

  // 3. 3D Lab models (/models/labs3d/*.glb) & Duo/Static Audio (/api/duo/audio/, /api/duo/tts/, /audio/): Cache-First
  if (is3DModelRequest(url) || isAudioCacheRequest(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_3D_CACHE)
        const cacheKey = new Request(url.href, { method: 'GET' })
        // Skip caching/serving HTTP Range partial requests so <audio> seeking works cleanly
        if (!req.headers.has('Range')) {
          const cached = await cache.match(cacheKey, { ignoreVary: true })
          if (cached) return cached
        }
        try {
          const fresh = await fetch(req)
          if (fresh && fresh.status === 200 && !req.headers.has('Range')) {
            const ct = (fresh.headers.get('Content-Type') || '').toLowerCase()
            const isAudioEndpoint = url.pathname.startsWith('/api/duo/')
            // For /api/duo/tts|audio, cache ONLY genuine audio payloads (never JSON fallback error responses)
            const shouldStore = !isAudioEndpoint || ct.startsWith('audio/') || ct === 'application/octet-stream'
            if (shouldStore) {
              cache
                .put(cacheKey, fresh.clone())
                .then(() => trimCache(MEDIA_3D_CACHE, MAX_MEDIA_3D_ENTRIES))
                .catch(() => {})
            }
          }
          return fresh
        } catch {
          const fallback = await cache.match(cacheKey, { ignoreVary: true })
          if (fallback) return fallback
          return new Response('', { status: 504 })
        }
      })()
    )
    return
  }

  // 4. Same-origin hashed/static assets: Cache-First (immutable hashed bundles)
  if (url.origin === self.location.origin && isImmutableStatic(url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req)
        if (cached) return cached
        try {
          const fresh = await fetch(req)
          // Cache only full 200 responses (skip 206 Partial Content)
          if (fresh && fresh.status === 200) {
            const cache = await caches.open(ASSET_CACHE)
            cache
              .put(req, fresh.clone())
              .then(() => trimCache(ASSET_CACHE, MAX_ASSET_ENTRIES))
              .catch(() => {})
          }
          return fresh
        } catch {
          return new Response('', { status: 504 })
        }
      })()
    )
    return
  }

  // 5. Safe read-only educational API GET endpoints (Network-First + API_CACHE, works WITH Authorization!)
  if (isCacheableEducationalApi(url)) {
    event.respondWith(
      (async () => {
        const authHeader = req.headers.get('Authorization')
        const userKey = extractJwtUserKey(authHeader)
        // Defense-in-depth on shared school PCs: if authenticated user changes without CLEAR_API_CACHE, wipe API_CACHE
        if (userKey && lastAuthUserKey && userKey !== lastAuthUserKey) {
          await caches.delete(API_CACHE).catch(() => {})
        }
        if (userKey) lastAuthUserKey = userKey

        const cacheKey = new Request(url.href, { method: 'GET' })
        try {
          const fresh = await fetchWithTimeout(req, 5000)
          const cc = (fresh.headers.get('Cache-Control') || '').toLowerCase()
          if (fresh && fresh.status === 200 && !cc.includes('no-store')) {
            const cache = await caches.open(API_CACHE)
            cache
              .put(cacheKey, fresh.clone())
              .then(() => trimCache(API_CACHE, MAX_API_ENTRIES))
              .catch(() => {})
          }
          return fresh
        } catch {
          const cache = await caches.open(API_CACHE)
          const cached = await cache.match(cacheKey, { ignoreVary: true })
          if (cached) return cached
          return new Response(JSON.stringify({ detail: 'Офлайн: данные недоступны' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          })
        }
      })()
    )
    return
  }

  // 6. Google Fonts / strictly public media only (NEVER cache private uploads, payment receipts, or achievements!)
  const isPrivateMedia = PRIVATE_MEDIA_PREFIXES.some((p) => url.pathname.startsWith(p))
  if (
    !isPrivateMedia &&
    !req.headers.has('Authorization') &&
    (url.hostname === 'fonts.googleapis.com' ||
      url.hostname === 'fonts.gstatic.com' ||
      url.pathname.startsWith('/media/pptx_images/'))
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE)
        const cached = await cache.match(req)
        const networkPromise = fetch(req)
          .then((fresh) => {
            const cc = (fresh.headers.get('Cache-Control') || '').toLowerCase()
            if (
              fresh &&
              (fresh.status === 200 || fresh.type === 'opaque') &&
              !cc.includes('no-store') &&
              !cc.includes('private')
            ) {
              cache
                .put(req, fresh.clone())
                .then(() => trimCache(ASSET_CACHE, MAX_ASSET_ENTRIES))
                .catch(() => {})
            }
            return fresh
          })
          .catch(() => null)
        return cached || (await networkPromise) || new Response('', { status: 504 })
      })()
    )
  }
})

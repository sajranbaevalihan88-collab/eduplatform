import axios from 'axios'
import { clearOfflineStore } from '../utils/offlineStore'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8001'

// База для WebSocket: из того же API-хоста (на проде фронт и бэк на разных
// доменах — брать window.location.host нельзя, сокет улетит не туда).
// http://x -> ws://x, https://x -> wss://x
export const WS_BASE = API.replace(/^http/, 'ws')
export const API_BASE = API

// Enforce https in production
if (API.startsWith('http://') && window.location.protocol === 'https:') {
  console.warn('API URL использует http при https — замени на https')
}

const client = axios.create({
  baseURL: `${API}/api`,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: false,
})

// singleflight для refresh: параллельные 401 ждут один запрос и переиспользуют новый токен
let _refreshPromise: Promise<string | null> | null = null
function doRefresh(api: string): Promise<string | null> {
  if (!_refreshPromise) {
    const refresh = localStorage.getItem('refresh')
    if (!refresh) return Promise.resolve(null)
    _refreshPromise = axios
      .post(`${api}/api/auth/jwt/refresh/`, { refresh })
      .then(r => {
        const nextAccess = r.data?.access || null
        if (nextAccess) {
          localStorage.setItem('access', nextAccess)
          localStorage.setItem('token', nextAccess)
        }
        if (r.data?.refresh) localStorage.setItem('refresh', r.data.refresh)
        return nextAccess
      })
      .catch(e => {
        console.error('JWT refresh failed', e)
        return null
      })
      .finally(() => {
        _refreshPromise = null
      })
  }
  return _refreshPromise
}

client.interceptors.request.use(cfg => {
  const token = localStorage.getItem('access') || localStorage.getItem('token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  if (typeof FormData !== 'undefined' && cfg.data instanceof FormData && cfg.headers) {
    delete cfg.headers['Content-Type']
    delete cfg.headers['content-type']
  }
  return cfg
})

// Разрешаем офлайн-кэш в localStorage ТОЛЬКО для публичных учебных справочников (без личных данных, чатов, оценок, ответов тестов)
const PUBLIC_OFFLINE_PREFIXES = ['/subjects', '/lessons', '/presentations', '/code-tasks', '/programs']

export function clearLocalSession() {
  ;['access', 'refresh', 'token', 'user', 'lesson-draft', 'edu-word-draft', 'edu-word-docs-v1'].forEach(k => {
    try { localStorage.removeItem(k) } catch { }
  })
  try {
    Object.keys(localStorage).forEach(k => {
      if (k.startsWith('offline_cache:')) localStorage.removeItem(k)
    })
  } catch { }
  try {
    clearOfflineStore()
  } catch { }
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_API_CACHE' })
    }
  } catch { }
}

function cacheKeyFor(cfg: any): string | null {
  if (!cfg || (cfg.method && cfg.method.toLowerCase() !== 'get')) return null
  if (cfg.responseType === 'blob') return null
  const u = String(cfg.url || '')
  if (!PUBLIC_OFFLINE_PREFIXES.some(p => u === p || u.startsWith(p + '/') || u.startsWith(p + '?'))) return null
  if (u.includes('owner=me') || u.includes('is_public=false')) return null
  const p = cfg.params ? JSON.stringify(cfg.params) : ''
  return `offline_cache:${u}:${p}`
}

client.interceptors.response.use(
  res => {
    try {
      const k = cacheKeyFor(res.config)
      if (k && res.data !== undefined) {
        const raw = JSON.stringify(res.data)
        if (raw.length < 120000) localStorage.setItem(k, raw)
      }
    } catch { }
    return res
  },
  async err => {
    const original = err.config as any
    // Работа при слабом интернете / офлайн: если сеть недоступна на GET-запросе, отдаём кеш из памяти браузера
    if (!err.response && original) {
      try {
        const k = cacheKeyFor(original)
        if (k) {
          const cached = localStorage.getItem(k)
          if (cached) {
            return {
              data: JSON.parse(cached),
              status: 200,
              statusText: 'OK (offline cache)',
              headers: {},
              config: original,
            }
          }
        }
      } catch { }
    }
    const status = err.response?.status
    const detail = err.response?.data?.detail || err.response?.data?.code || ''
    // Если токен ссылается на несуществующего пользователя (после пересоздания БД) — сразу логаут
    const isUserNotFound = typeof detail === 'string' && (detail.includes('User not found') || detail.includes('No active account') || detail.includes('not found'))
    if (status === 401 && isUserNotFound) {
      clearLocalSession()
      window.dispatchEvent(new Event('auth-change'))
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login'
      }
      return Promise.reject(err)
    }
    if (status === 401 && !original._retry) {
      original._retry = true
      const sentAuth = String(original.headers?.Authorization || '')
      const currentToken = localStorage.getItem('access') || localStorage.getItem('token')
      // Если параллельный запрос уже обновил токен, сразу повторяем с новым без повторного refresh
      if (currentToken && sentAuth && sentAuth !== `Bearer ${currentToken}`) {
        original.headers.Authorization = `Bearer ${currentToken}`
        return client(original)
      }
      const nextAccess = await doRefresh(API)
      if (nextAccess) {
        original.headers.Authorization = `Bearer ${nextAccess}`
        return client(original)
      }
      // refresh не сработал — сессия истекла, полностью чистим токены и офлайн-кэш
      const isAuthPage = window.location.pathname.includes('/login') || window.location.pathname.includes('/register')
      if (!isAuthPage && original.url && !String(original.url).includes('/auth/jwt/refresh')) {
        clearLocalSession()
        window.dispatchEvent(new Event('auth-change'))
      }
    }
    return Promise.reject(err)
  }
)

export default client
export const mediaUrl = (path?: string) => {
  if (!path) return ''
  // Абсолютный http/https — уже готов (бэк на проде отдаёт https://your-api.onrender.com/media/...)
  // Для деплоя не режем по origin — Render/S3/Supabase могут быть на другом домене
  if (path.startsWith('http://') || path.startsWith('https://')) {
    // блокируем только протокол-относительный и javascript:
    if (path.startsWith('javascript:')) return ''
    return path
  }
  if (path.startsWith('//')) return '' // block protocol-relative
  if (path.startsWith('javascript:') || path.startsWith('data:text/html')) return ''
  // Относительный /media/... — клеим к API origin (важно для прод: VITE_API_URL=https://api.yourdomain.com)
  if (path.startsWith('/')) return `${API}${path}`
  return `${API}/${path}`
}
// То же, но для показа ВНУТРИ СТРАНИЦЫ (iframe/img): в dev файл на localhost-бэкенде
// берём относительно текущего origin — vite проксирует /media на бэкенд. Chrome иногда
// отказывает iframe'ам в прямом коннекте к localhost:8001, а same-origin запрос идёт
// всегда (страница же открыта). В проде URL на другой домен — возвращаем как есть.
export const mediaSrc = (path?: string) => {
  const u = mediaUrl(path)
  if (!u) return ''
  try {
    const parsed = new URL(u, window.location.origin)
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return parsed.pathname + parsed.search
    }
  } catch { }
  return u
}

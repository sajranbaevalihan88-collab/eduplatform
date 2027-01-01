// Офлайн-хранилище EduPlatform (PWA для сёл и нестабильной связи):
// 1. Хранение до 100 уроков, тестов и метаданных в IndexedDB (`eduplatform_offline_v1`)
//    с автоматической миграцией из localStorage и чистым fallback на localStorage,
//    если IndexedDB недоступен (приватный режим / JSDOM / старые браузеры).
// 2. Синхронный write-through кэш в памяти для 100% обратной совместимости со всеми
//    существующими синхронными вызовами (`getOfflineLesson`, `isLessonSavedOffline`, и т.д.).
// 3. Очередь отправки пройденных тестов: если интернет пропал во время сдачи, ответы
//    сохраняются и автоматически отправляются в журнал при восстановлении связи.

import type { AxiosInstance } from 'axios'

const DB_NAME = 'eduplatform_offline_v1'
const DB_VERSION = 1
const STORE_LESSONS = 'lessons'
const STORE_QUEUE = 'queue'
const STORE_META = 'meta'

const LESSONS_KEY = 'edu-offline-lessons-v1'
const TESTS_KEY = 'edu-offline-tests-v1'
const QUEUE_KEY = 'edu-offline-test-queue-v1'
const MEDIA_CACHE = 'edu-offline-media-v1'

export const MAX_SAVED_LESSONS = 100

export interface OfflineLessonBundle {
  id: string
  savedAt: number
  lesson: any
  related: {
    files: any[]
    pres: any[]
    tests: any[]
    codes: any[]
  }
}

export interface PendingTestSubmit {
  testId: string
  testTitle: string
  answers: Record<string, any>
  violations?: { kind: string; at: string }[]
  violationCount?: number
  savedAt: number
}

export interface OfflineStats {
  lessonsCount: number
  maxLessons: number
  testsCount: number
  pendingSubmitsCount: number
  approxBytes: number
  approxSizeKB: number
  approxSizeMB: number
  formattedSize: string
  storageBackend: 'indexeddb' | 'localStorage'
}

type StorageBackend = 'indexeddb' | 'localStorage'

// Write-through in-memory mirror so sync getters stay 100% backwards-compatible
const memLessons = new Map<string, OfflineLessonBundle>()
const memTests = new Map<string, any>()
let memQueue: PendingTestSubmit[] = []

let dbInstance: IDBDatabase | null = null
let activeBackend: StorageBackend = 'localStorage'
let initPromise: Promise<StorageBackend> | null = null
let lsSeeded = false

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function removeLsKey(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key)
  } catch {}
}

function emitEvent(name: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(name))
    }
  } catch {}
}

function emitQueueChange(): void {
  emitEvent('offline-queue-change')
}

function emitStoreChange(): void {
  emitEvent('offline-store-change')
}

function seedMemoryFromLocalStorage(): void {
  if (lsSeeded) return
  lsSeeded = true
  const legacyLessons = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
  for (const [k, v] of Object.entries(legacyLessons)) {
    if (v && typeof v === 'object') {
      const id = String(v.id ?? k)
      if (!memLessons.has(id)) memLessons.set(id, { ...v, id })
    }
  }
  const legacyTests = readJson<Record<string, any>>(TESTS_KEY, {})
  for (const [k, v] of Object.entries(legacyTests)) {
    if (v && typeof v === 'object') {
      const id = String(v.id ?? k)
      if (!memTests.has(id)) memTests.set(id, v)
    }
  }
  const legacyQueue = readJson<PendingTestSubmit[]>(QUEUE_KEY, [])
  if (Array.isArray(legacyQueue) && legacyQueue.length > 0 && memQueue.length === 0) {
    memQueue = legacyQueue.map((item) => ({ ...item, testId: String(item.testId) }))
  }
}

function getIndexedDBFactory(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB
    }
    if (typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB) {
      return window.indexedDB
    }
  } catch {}
  return null
}

function openOfflineDB(): Promise<IDBDatabase | null> {
  const factory = getIndexedDBFactory()
  if (!factory) return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = factory.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_LESSONS)) {
          db.createObjectStore(STORE_LESSONS, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'testId' })
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, 'readonly')
      const store = tx.objectStore(storeName)
      const req = store.getAll()
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : [])
      req.onerror = () => reject(req.error)
    } catch (e) {
      reject(e)
    }
  })
}

function idbPut(db: IDBDatabase, storeName: string, value: any): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      store.put(value)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      store.delete(key)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

function idbClearAll(db: IDBDatabase): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_LESSONS, STORE_QUEUE, STORE_META], 'readwrite')
      tx.objectStore(STORE_LESSONS).clear()
      tx.objectStore(STORE_QUEUE).clear()
      tx.objectStore(STORE_META).clear()
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
}

function syncLessonsToLocalStorageFallback(): boolean {
  const obj: Record<string, OfflineLessonBundle> = {}
  for (const [k, v] of memLessons.entries()) obj[k] = v
  if (writeJson(LESSONS_KEY, obj)) return true

  // If localStorage hits 5MB quota, trim oldest lessons until it fits
  const sorted = Array.from(memLessons.values()).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0))
  while (sorted.length > 1) {
    const oldest = sorted.shift()!
    memLessons.delete(oldest.id)
    delete obj[oldest.id]
    if (writeJson(LESSONS_KEY, obj)) return true
  }
  return false
}

function syncTestsToLocalStorageFallback(): void {
  const obj: Record<string, any> = {}
  for (const [k, v] of memTests.entries()) obj[k] = v
  writeJson(TESTS_KEY, obj)
}

function syncQueueToLocalStorageFallback(): void {
  writeJson(QUEUE_KEY, memQueue)
}

export function initOfflineStore(): Promise<StorageBackend> {
  seedMemoryFromLocalStorage()
  if (initPromise) return initPromise

  initPromise = (async (): Promise<StorageBackend> => {
    const db = await openOfflineDB()
    if (!db) {
      activeBackend = 'localStorage'
      return activeBackend
    }

    dbInstance = db
    activeBackend = 'indexeddb'

    try {
      // 1. Load existing IndexedDB records into memory
      const [idbLessons, idbQueue, idbMeta] = await Promise.all([
        idbGetAll<OfflineLessonBundle>(db, STORE_LESSONS),
        idbGetAll<PendingTestSubmit>(db, STORE_QUEUE),
        idbGetAll<{ key: string; value: any }>(db, STORE_META),
      ])

      const idbLessonMap = new Map<string, OfflineLessonBundle>()
      for (const item of idbLessons) {
        if (item?.id) idbLessonMap.set(String(item.id), item)
      }

      const idbQueueMap = new Map<string, PendingTestSubmit>()
      for (const item of idbQueue) {
        if (item?.testId) idbQueueMap.set(String(item.testId), item)
      }

      const idbTestsMap = new Map<string, any>()
      for (const entry of idbMeta) {
        if (entry?.key?.startsWith('test:') && entry.value) {
          idbTestsMap.set(entry.key.slice(5), entry.value)
        }
      }

      // 2. Migrate any legacy localStorage items into IndexedDB (without overwriting newer IDB entries)
      const lsLessons = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
      let migratedAnyLsLesson = false
      for (const [k, v] of Object.entries(lsLessons)) {
        if (!v || typeof v !== 'object') continue
        const id = String(v.id ?? k)
        const existing = idbLessonMap.get(id)
        if (!existing || (v.savedAt || 0) > (existing.savedAt || 0)) {
          const normalized = { ...v, id }
          await idbPut(db, STORE_LESSONS, normalized)
          idbLessonMap.set(id, normalized)
          migratedAnyLsLesson = true
        }
      }

      const lsTests = readJson<Record<string, any>>(TESTS_KEY, {})
      let migratedAnyLsTest = false
      for (const [k, v] of Object.entries(lsTests)) {
        if (!v || typeof v !== 'object') continue
        const id = String(v.id ?? k)
        if (!idbTestsMap.has(id)) {
          await idbPut(db, STORE_META, { key: `test:${id}`, value: v })
          idbTestsMap.set(id, v)
          migratedAnyLsTest = true
        }
      }

      const lsQueue = readJson<PendingTestSubmit[]>(QUEUE_KEY, [])
      let migratedAnyLsQueue = false
      if (Array.isArray(lsQueue)) {
        for (const item of lsQueue) {
          if (!item?.testId) continue
          const tid = String(item.testId)
          const existing = idbQueueMap.get(tid)
          if (!existing || (item.savedAt || 0) > (existing.savedAt || 0)) {
            const normalized = { ...item, testId: tid }
            await idbPut(db, STORE_QUEUE, normalized)
            idbQueueMap.set(tid, normalized)
            migratedAnyLsQueue = true
          }
        }
      }

      // Free legacy heavy localStorage keys once safely migrated into IndexedDB
      if (Object.keys(lsLessons).length > 0 || migratedAnyLsLesson) {
        removeLsKey(LESSONS_KEY)
      }
      if (Object.keys(lsTests).length > 0 || migratedAnyLsTest) {
        removeLsKey(TESTS_KEY)
      }
      if ((Array.isArray(lsQueue) && lsQueue.length > 0) || migratedAnyLsQueue) {
        removeLsKey(QUEUE_KEY)
      }
      if (migratedAnyLsLesson || migratedAnyLsTest || migratedAnyLsQueue) {
        await idbPut(db, STORE_META, { key: 'migrated_from_ls_v1', value: Date.now() })
      }

      // 3. Merge IDB state into in-memory mirrors (keep any in-flight memory items newer than IDB)
      for (const [id, item] of idbLessonMap.entries()) {
        const mem = memLessons.get(id)
        if (!mem || (item.savedAt || 0) >= (mem.savedAt || 0)) {
          memLessons.set(id, item)
        }
      }
      for (const [id, tst] of idbTestsMap.entries()) {
        if (!memTests.has(id)) memTests.set(id, tst)
      }

      const prevQueueLen = memQueue.length
      const mergedQueue = new Map<string, PendingTestSubmit>()
      for (const item of idbQueueMap.values()) mergedQueue.set(item.testId, item)
      for (const item of memQueue) {
        const prev = mergedQueue.get(item.testId)
        if (!prev || (item.savedAt || 0) >= (prev.savedAt || 0)) {
          mergedQueue.set(item.testId, item)
        }
      }
      memQueue = Array.from(mergedQueue.values()).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0))
      if (memQueue.length !== prevQueueLen) {
        emitQueueChange()
      }
      emitStoreChange()
    } catch {
      // If IDB transactions fail unexpectedly (e.g. Firefox private mode), fall back cleanly
      activeBackend = 'localStorage'
      dbInstance = null
    }

    return activeBackend
  })()

  return initPromise
}

// Kick off hydration lazily in browser environments (never blocks import)
if (typeof window !== 'undefined') {
  seedMemoryFromLocalStorage()
  void initOfflineStore()
}

export async function saveLessonOffline(
  lesson: any,
  related: OfflineLessonBundle['related'],
): Promise<boolean> {
  if (!lesson?.id) return false
  await initOfflineStore()

  const id = String(lesson.id)
  const bundle: OfflineLessonBundle = { id, savedAt: Date.now(), lesson, related }
  memLessons.set(id, bundle)

  // Enforce MAX_SAVED_LESSONS (100) by evicting oldest bundles
  const evictedIds: string[] = []
  if (memLessons.size > MAX_SAVED_LESSONS) {
    const sorted = Array.from(memLessons.values()).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0))
    const toDrop = sorted.slice(0, memLessons.size - MAX_SAVED_LESSONS)
    for (const item of toDrop) {
      memLessons.delete(item.id)
      evictedIds.push(item.id)
    }
  }

  let persisted = false
  if (activeBackend === 'indexeddb' && dbInstance) {
    persisted = await idbPut(dbInstance, STORE_LESSONS, bundle)
    for (const oldId of evictedIds) {
      await idbDelete(dbInstance, STORE_LESSONS, oldId)
    }
    if (!persisted) {
      // Fallback to localStorage if IDB write fails
      persisted = syncLessonsToLocalStorageFallback()
    }
  } else {
    persisted = syncLessonsToLocalStorageFallback()
  }

  // Save attached tests so /tests/:id/take works offline
  if (related?.tests?.length) {
    for (const tst of related.tests) {
      if (tst?.id) {
        const tid = String(tst.id)
        memTests.set(tid, tst)
        if (activeBackend === 'indexeddb' && dbInstance) {
          await idbPut(dbInstance, STORE_META, { key: `test:${tid}`, value: tst })
        }
      }
    }
    if (activeBackend !== 'indexeddb' || !dbInstance) {
      syncTestsToLocalStorageFallback()
    }
  }

  // Cache public files (PDF / images) in Cache API if supported
  try {
    if (typeof window !== 'undefined' && 'caches' in window && related?.files?.length) {
      const cache = await caches.open(MEDIA_CACHE)
      for (const f of related.files) {
        const url = f?.file_url || f?.file
        if (typeof url === 'string' && (url.startsWith('/') || url.startsWith(window.location.origin))) {
          await cache.add(url).catch(() => {})
        }
      }
    }
  } catch {}

  emitStoreChange()
  return persisted
}

export function getOfflineLesson(id: string | number): OfflineLessonBundle | null {
  seedMemoryFromLocalStorage()
  const key = String(id)
  const hit = memLessons.get(key)
  if (hit) return hit
  if (activeBackend === 'localStorage') {
    const all = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
    return all[key] || null
  }
  return null
}

export async function getOfflineLessonAsync(id: string | number): Promise<OfflineLessonBundle | null> {
  await initOfflineStore()
  return getOfflineLesson(id)
}

export function isLessonSavedOffline(id: string | number): boolean {
  return Boolean(getOfflineLesson(id))
}

export function listOfflineLessons(): OfflineLessonBundle[] {
  seedMemoryFromLocalStorage()
  return Array.from(memLessons.values()).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
}

export async function listOfflineLessonsAsync(): Promise<OfflineLessonBundle[]> {
  await initOfflineStore()
  return listOfflineLessons()
}

export async function removeOfflineLesson(id: string | number): Promise<void> {
  seedMemoryFromLocalStorage()
  const key = String(id)
  memLessons.delete(key)
  emitStoreChange()

  await initOfflineStore()
  if (activeBackend === 'indexeddb' && dbInstance) {
    await idbDelete(dbInstance, STORE_LESSONS, key)
  } else {
    syncLessonsToLocalStorageFallback()
  }
}

export async function saveTestOffline(testObj: any): Promise<void> {
  if (!testObj?.id) return
  seedMemoryFromLocalStorage()
  const tid = String(testObj.id)
  memTests.set(tid, testObj)

  await initOfflineStore()
  if (activeBackend === 'indexeddb' && dbInstance) {
    await idbPut(dbInstance, STORE_META, { key: `test:${tid}`, value: testObj })
  } else {
    syncTestsToLocalStorageFallback()
  }
}

export function getOfflineTest(testId: string | number): any | null {
  seedMemoryFromLocalStorage()
  const tid = String(testId)
  if (memTests.has(tid)) return memTests.get(tid)
  if (activeBackend === 'localStorage') {
    const map = readJson<Record<string, any>>(TESTS_KEY, {})
    return map[tid] || null
  }
  return null
}

export async function getOfflineTestAsync(testId: string | number): Promise<any | null> {
  await initOfflineStore()
  return getOfflineTest(testId)
}

export function getPendingOfflineSubmits(): PendingTestSubmit[] {
  seedMemoryFromLocalStorage()
  return memQueue.slice()
}

export async function getPendingOfflineSubmitsAsync(): Promise<PendingTestSubmit[]> {
  await initOfflineStore()
  return memQueue.slice()
}

export async function enqueueOfflineTestSubmit(entry: Omit<PendingTestSubmit, 'savedAt'>): Promise<void> {
  seedMemoryFromLocalStorage()
  const tid = String(entry.testId)
  const item: PendingTestSubmit = { ...entry, testId: tid, savedAt: Date.now() }
  memQueue = memQueue.filter((x) => String(x.testId) !== tid)
  memQueue.push(item)
  emitQueueChange()

  await initOfflineStore()
  if (activeBackend === 'indexeddb' && dbInstance) {
    const ok = await idbPut(dbInstance, STORE_QUEUE, item)
    if (!ok) syncQueueToLocalStorageFallback()
  } else {
    syncQueueToLocalStorageFallback()
  }
}

let flushing = false

export async function flushOfflineQueue(
  client: AxiosInstance,
): Promise<{ synced: PendingTestSubmit[]; remaining: number }> {
  await initOfflineStore()
  if (flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { synced: [], remaining: memQueue.length }
  }
  const queue = memQueue.slice()
  if (queue.length === 0) return { synced: [], remaining: 0 }

  flushing = true
  const synced: PendingTestSubmit[] = []
  const keep: PendingTestSubmit[] = []
  try {
    for (const item of queue) {
      try {
        await client.post(`/tests/${item.testId}/submit/`, {
          answers: item.answers,
          violations: item.violations || [],
          violation_count: item.violationCount ?? (item.violations?.length || 0),
        })
        try {
          localStorage.setItem(`test_done_${item.testId}`, '1')
        } catch {}
        synced.push(item)
      } catch (e: any) {
        const st = e?.response?.status
        // Если сервер ответил 400/403/404 (например, тест уже сдан) — удаляем из очереди, чтобы не зацикливаться
        if (st && st >= 400 && st < 500) {
          synced.push(item)
        } else {
          keep.push(item)
        }
      }
    }
    memQueue = keep
    if (activeBackend === 'indexeddb' && dbInstance) {
      for (const item of synced) {
        await idbDelete(dbInstance, STORE_QUEUE, String(item.testId))
      }
    } else {
      syncQueueToLocalStorageFallback()
    }
    emitQueueChange()
  } finally {
    flushing = false
  }
  return { synced, remaining: keep.length }
}

function estimateJsonBytes(value: unknown): number {
  try {
    const str = JSON.stringify(value)
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length
    }
    return str.length * 2
  } catch {
    return 0
  }
}

function formatByteSize(bytes: number): string {
  if (bytes <= 0) return '0 КБ'
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} КБ`
  const mb = kb / 1024
  return `${mb.toFixed(2)} МБ`
}

export async function getOfflineStats(): Promise<OfflineStats> {
  await initOfflineStore()
  const lessonsArr = Array.from(memLessons.values())
  const testsArr = Array.from(memTests.values())
  const approxBytes =
    (lessonsArr.length ? estimateJsonBytes(lessonsArr) : 0) +
    (testsArr.length ? estimateJsonBytes(testsArr) : 0) +
    (memQueue.length ? estimateJsonBytes(memQueue) : 0)
  const approxSizeKB = Number((approxBytes / 1024).toFixed(2))
  const approxSizeMB = Number((approxBytes / (1024 * 1024)).toFixed(3))

  return {
    lessonsCount: lessonsArr.length,
    maxLessons: MAX_SAVED_LESSONS,
    testsCount: testsArr.length,
    pendingSubmitsCount: memQueue.length,
    approxBytes,
    approxSizeKB,
    approxSizeMB,
    formattedSize: formatByteSize(approxBytes),
    storageBackend: activeBackend,
  }
}

export async function clearOfflineStore(): Promise<void> {
  memLessons.clear()
  memTests.clear()
  memQueue = []
  removeLsKey(LESSONS_KEY)
  removeLsKey(TESTS_KEY)
  removeLsKey(QUEUE_KEY)
  emitQueueChange()
  emitStoreChange()

  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      await caches.delete(MEDIA_CACHE).catch(() => {})
    }
  } catch {}

  try {
    const backend = await initOfflineStore()
    if (backend === 'indexeddb' && dbInstance) {
      await idbClearAll(dbInstance)
    }
  } catch {}
}

/** Internal test helper to reset in-memory state & re-initialize backend cleanly in Vitest. */
export function __resetOfflineStoreForTests(): void {
  memLessons.clear()
  memTests.clear()
  memQueue = []
  if (dbInstance) {
    try {
      dbInstance.close()
    } catch {}
  }
  dbInstance = null
  activeBackend = 'localStorage'
  initPromise = null
  lsSeeded = false
  flushing = false
}

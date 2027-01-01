import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AxiosInstance } from 'axios'
import {
  __resetOfflineStoreForTests,
  clearOfflineStore,
  enqueueOfflineTestSubmit,
  flushOfflineQueue,
  getOfflineLesson,
  getOfflineLessonAsync,
  getOfflineStats,
  getOfflineTest,
  getPendingOfflineSubmits,
  initOfflineStore,
  isLessonSavedOffline,
  listOfflineLessons,
  listOfflineLessonsAsync,
  MAX_SAVED_LESSONS,
  removeOfflineLesson,
  saveLessonOffline,
  saveTestOffline,
} from './offlineStore'

/**
 * Lightweight, faithful in-memory IndexedDB mock (supports open, onupgradeneeded,
 * objectStoreNames, createObjectStore, transaction, getAll, put, delete, clear).
 */
function createMockIndexedDB() {
  const databases = new Map<string, Map<string, { keyPath: string; rows: Map<string, any> }>>()

  const makeFactory = () =>
    ({
      open(name: string) {
        const req: any = {
          result: null,
          error: null,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
          onblocked: null,
        }

        queueMicrotask(() => {
          let stores = databases.get(name)
          const isNew = !stores
          if (!stores) {
            stores = new Map()
            databases.set(name, stores)
          }

          const db: any = {
            name,
            objectStoreNames: {
              contains: (storeName: string) => stores!.has(storeName),
            },
            createObjectStore(storeName: string, opts?: { keyPath?: string }) {
              const kp = opts?.keyPath || 'id'
              if (!stores!.has(storeName)) {
                stores!.set(storeName, { keyPath: kp, rows: new Map() })
              }
              return {}
            },
            close() {},
            transaction(storeNames: string | string[]) {
              const names = Array.isArray(storeNames) ? storeNames : [storeNames]
              const tx: any = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                objectStore(storeName: string) {
                  if (!names.includes(storeName) || !stores!.has(storeName)) {
                    throw new Error(`Unknown store: ${storeName}`)
                  }
                  const st = stores!.get(storeName)!
                  return {
                    getAll() {
                      const r: any = { result: null, error: null, onsuccess: null, onerror: null }
                      queueMicrotask(() => {
                        r.result = Array.from(st.rows.values()).map((v) => structuredClone(v))
                        r.onsuccess?.({ target: r })
                      })
                      return r
                    },
                    put(val: any) {
                      const k = String(val[st.keyPath])
                      st.rows.set(k, structuredClone(val))
                      return {}
                    },
                    delete(key: string) {
                      st.rows.delete(String(key))
                      return {}
                    },
                    clear() {
                      st.rows.clear()
                      return {}
                    },
                  }
                },
              }
              queueMicrotask(() => {
                tx.oncomplete?.({ target: tx })
              })
              return tx
            },
          }

          req.result = db
          if (isNew && typeof req.onupgradeneeded === 'function') {
            req.onupgradeneeded({ target: req })
          }
          if (typeof req.onsuccess === 'function') {
            req.onsuccess({ target: req })
          }
        })

        return req
      },
    }) as unknown as IDBFactory

  return { factory: makeFactory(), databases }
}

const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine')

function setGlobalIndexedDB(val: any) {
  Object.defineProperty(globalThis, 'indexedDB', {
    value: val,
    configurable: true,
    writable: true,
  })
}

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', {
    value: online,
    configurable: true,
  })
}

describe('offlineStore', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetOfflineStoreForTests()
    setOnline(true)
  })

  afterEach(() => {
    __resetOfflineStoreForTests()
    if (originalIndexedDB) {
      Object.defineProperty(globalThis, 'indexedDB', originalIndexedDB)
    } else {
      setGlobalIndexedDB(undefined)
    }
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine)
    }
  })

  describe('localStorage fallback mode (no IndexedDB)', () => {
    beforeEach(() => {
      setGlobalIndexedDB(undefined)
    })

    it('saves, reads, lists, checks and removes lessons cleanly', async () => {
      const ok = await saveLessonOffline(
        { id: 42, title: 'Алгебра: квадратные уравнения', body: 'ax^2 + bx + c = 0' },
        {
          files: [],
          pres: [{ id: 1, title: 'Слайды' }],
          tests: [{ id: 7, title: 'Тест 1', questions: [] }],
          codes: [],
        },
      )
      expect(ok).toBe(true)
      expect(isLessonSavedOffline(42)).toBe(true)
      expect(isLessonSavedOffline(999)).toBe(false)

      const loaded = getOfflineLesson(42)
      expect(loaded).not.toBeNull()
      expect(loaded?.lesson.title).toBe('Алгебра: квадратные уравнения')
      expect(loaded?.related.pres).toHaveLength(1)

      // Attached test should also be saved offline
      expect(getOfflineTest(7)?.title).toBe('Тест 1')

      // List returns newest first
      await new Promise((r) => setTimeout(r, 5))
      await saveLessonOffline(
        { id: 43, title: 'Физика: закон Ома' },
        { files: [], pres: [], tests: [], codes: [] },
      )
      const list = listOfflineLessons()
      expect(list.map((b) => b.id)).toEqual(['43', '42'])

      await removeOfflineLesson(42)
      expect(isLessonSavedOffline(42)).toBe(false)
      expect(getOfflineLesson(42)).toBeNull()
      expect(listOfflineLessons().map((b) => b.id)).toEqual(['43'])
    })

    it('enqueues, deduplicates and flushes offline test submissions', async () => {
      const events: string[] = []
      const onQueue = () => events.push('queue')
      window.addEventListener('offline-queue-change', onQueue)

      await enqueueOfflineTestSubmit({
        testId: '10',
        testTitle: 'Тест A',
        answers: { q1: 1 },
      })
      // Duplicate testId updates entry rather than duplicating
      await enqueueOfflineTestSubmit({
        testId: '10',
        testTitle: 'Тест A (обновлён)',
        answers: { q1: 2 },
      })
      await enqueueOfflineTestSubmit({
        testId: '11',
        testTitle: 'Тест B (уже сдан 400)',
        answers: { q2: 3 },
      })
      await enqueueOfflineTestSubmit({
        testId: '12',
        testTitle: 'Тест C (ошибка сети 500)',
        answers: { q3: 4 },
      })

      expect(getPendingOfflineSubmits()).toHaveLength(3)
      expect(events.length).toBeGreaterThanOrEqual(3)

      const mockClient = {
        post: vi.fn(async (url: string) => {
          if (url === '/tests/10/submit/') return { data: { score: 100 } }
          if (url === '/tests/11/submit/') throw { response: { status: 400 } }
          throw { response: { status: 503 } }
        }),
      } as unknown as AxiosInstance

      // While offline, flush should do nothing
      setOnline(false)
      const offlineRes = await flushOfflineQueue(mockClient)
      expect(offlineRes.synced).toHaveLength(0)
      expect(offlineRes.remaining).toBe(3)
      expect(mockClient.post).not.toHaveBeenCalled()

      // Back online: 10 (200) synced, 11 (400) discarded as handled, 12 (503) remains queued
      setOnline(true)
      const onlineRes = await flushOfflineQueue(mockClient)
      expect(onlineRes.synced.map((s) => s.testId)).toEqual(['10', '11'])
      expect(onlineRes.remaining).toBe(1)
      expect(localStorage.getItem('test_done_10')).toBe('1')
      expect(getPendingOfflineSubmits().map((x) => x.testId)).toEqual(['12'])

      window.removeEventListener('offline-queue-change', onQueue)
    })

    it('computes offline stats and clears store completely', async () => {
      await saveLessonOffline(
        { id: 1, title: 'Кыргыз тили', content: 'Салам! '.repeat(200) },
        { files: [], pres: [], tests: [], codes: [] },
      )
      await saveTestOffline({ id: 55, title: 'Мини-тест' })
      await enqueueOfflineTestSubmit({ testId: '55', testTitle: 'Мини-тест', answers: {} })

      const stats = await getOfflineStats()
      expect(stats.storageBackend).toBe('localStorage')
      expect(stats.lessonsCount).toBe(1)
      expect(stats.maxLessons).toBe(MAX_SAVED_LESSONS)
      expect(stats.testsCount).toBe(1)
      expect(stats.pendingSubmitsCount).toBe(1)
      expect(stats.approxBytes).toBeGreaterThan(500)
      expect(stats.formattedSize).toMatch(/КБ|МБ/)

      await clearOfflineStore()
      const afterClear = await getOfflineStats()
      expect(afterClear.lessonsCount).toBe(0)
      expect(afterClear.testsCount).toBe(0)
      expect(afterClear.pendingSubmitsCount).toBe(0)
      expect(afterClear.approxBytes).toBe(0)
      expect(afterClear.formattedSize).toBe('0 КБ')
    })

    it('gracefully falls back to localStorage when indexedDB.open throws SecurityError', async () => {
      setGlobalIndexedDB({
        open() {
          throw new DOMException('Blocked in private mode', 'SecurityError')
        },
      })
      const backend = await initOfflineStore()
      expect(backend).toBe('localStorage')
      const ok = await saveLessonOffline(
        { id: 77, title: 'Приватный режим' },
        { files: [], pres: [], tests: [], codes: [] },
      )
      expect(ok).toBe(true)
      expect(getOfflineLesson(77)?.lesson.title).toBe('Приватный режим')
    })
  })

  describe('IndexedDB primary storage mode', () => {
    it('creates eduplatform_offline_v1 stores, persists across reload, and supports >15 up to 100 lessons', async () => {
      const mockIdb = createMockIndexedDB()
      setGlobalIndexedDB(mockIdb.factory)

      const backend = await initOfflineStore()
      expect(backend).toBe('indexeddb')

      // Verify required objectStores exist
      const dbStores = mockIdb.databases.get('eduplatform_offline_v1')
      expect(dbStores).toBeDefined()
      expect(dbStores?.has('lessons')).toBe(true)
      expect(dbStores?.has('queue')).toBe(true)
      expect(dbStores?.has('meta')).toBe(true)

      // Save 25 lessons (exceeds old localStorage 15-lesson limit!)
      for (let i = 1; i <= 25; i++) {
        await saveLessonOffline(
          { id: i, title: `Урок ${i}` },
          { files: [], pres: [], tests: [], codes: [] },
        )
      }
      expect(listOfflineLessons()).toHaveLength(25)

      await enqueueOfflineTestSubmit({ testId: '90', testTitle: 'ОРТ', answers: { a: 1 } })

      // Simulate full page reload: clear memory mirrors and re-hydrate from IndexedDB
      __resetOfflineStoreForTests()
      const reloadedLesson = await getOfflineLessonAsync(18)
      expect(reloadedLesson?.lesson.title).toBe('Урок 18')

      const reloadedAll = await listOfflineLessonsAsync()
      expect(reloadedAll).toHaveLength(25)
      expect(getPendingOfflineSubmits().map((q) => q.testId)).toEqual(['90'])

      const stats = await getOfflineStats()
      expect(stats.storageBackend).toBe('indexeddb')
      expect(stats.lessonsCount).toBe(25)
      expect(stats.pendingSubmitsCount).toBe(1)

      await removeOfflineLesson(18)
      __resetOfflineStoreForTests()
      expect(await getOfflineLessonAsync(18)).toBeNull()
      expect(await listOfflineLessonsAsync()).toHaveLength(24)

      await clearOfflineStore()
      __resetOfflineStoreForTests()
      expect(await listOfflineLessonsAsync()).toHaveLength(0)
      expect(getPendingOfflineSubmits()).toHaveLength(0)
    })

    it('enforces MAX_SAVED_LESSONS (100) by evicting oldest lessons', async () => {
      const mockIdb = createMockIndexedDB()
      setGlobalIndexedDB(mockIdb.factory)

      let now = 1_700_000_000_000
      const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => ++now)
      try {
        for (let i = 1; i <= 103; i++) {
          await saveLessonOffline(
            { id: i, title: `Урок #${i}` },
            { files: [], pres: [], tests: [], codes: [] },
          )
        }
        const all = await listOfflineLessonsAsync()
        expect(all).toHaveLength(MAX_SAVED_LESSONS)
        // Oldest 3 (1, 2, 3) evicted; newest 103 kept
        expect(getOfflineLesson(1)).toBeNull()
        expect(getOfflineLesson(2)).toBeNull()
        expect(getOfflineLesson(3)).toBeNull()
        expect(getOfflineLesson(4)?.lesson.title).toBe('Урок #4')
        expect(getOfflineLesson(103)?.lesson.title).toBe('Урок #103')
      } finally {
        nowSpy.mockRestore()
      }
    })

    it('automatically migrates existing legacy localStorage data into IndexedDB and frees localStorage', async () => {
      // Seed legacy localStorage entries as if written by old version
      localStorage.setItem(
        'edu-offline-lessons-v1',
        JSON.stringify({
          '5': {
            id: '5',
            savedAt: 1700000000500,
            lesson: { id: 5, title: 'Мигрированный урок' },
            related: { files: [], pres: [], tests: [], codes: [] },
          },
        }),
      )
      localStorage.setItem(
        'edu-offline-tests-v1',
        JSON.stringify({
          '88': { id: 88, title: 'Старый офлайн тест' },
        }),
      )
      localStorage.setItem(
        'edu-offline-test-queue-v1',
        JSON.stringify([
          { testId: '88', testTitle: 'Старый офлайн тест', answers: { q: 1 }, savedAt: 1700000000600 },
        ]),
      )

      const mockIdb = createMockIndexedDB()
      setGlobalIndexedDB(mockIdb.factory)

      const backend = await initOfflineStore()
      expect(backend).toBe('indexeddb')

      // Legacy keys should be freed from localStorage after migration
      expect(localStorage.getItem('edu-offline-lessons-v1')).toBeNull()
      expect(localStorage.getItem('edu-offline-tests-v1')).toBeNull()
      expect(localStorage.getItem('edu-offline-test-queue-v1')).toBeNull()

      // Data should survive a memory reset solely from IndexedDB!
      __resetOfflineStoreForTests()
      const migrated = await getOfflineLessonAsync(5)
      expect(migrated?.lesson.title).toBe('Мигрированный урок')
      expect(getOfflineTest(88)?.title).toBe('Старый офлайн тест')
      expect(getPendingOfflineSubmits()).toHaveLength(1)
      expect(getPendingOfflineSubmits()[0].testId).toBe('88')
    })
  })
})

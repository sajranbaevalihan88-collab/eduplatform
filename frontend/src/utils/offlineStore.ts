// Офлайн-хранилище EduPlatform (PWA для сёл и нестабильной связи):
// 1. Сохранение уроков + прикреплённых тестов и материалов на устройство (localStorage + Cache API).
// 2. Очередь отправки пройденных тестов: если интернет пропал во время сдачи, ответы не теряются
//    и автоматически уходят в журнал учителя при восстановлении связи.

import type { AxiosInstance } from 'axios'

const LESSONS_KEY = 'edu-offline-lessons-v1'
const TESTS_KEY = 'edu-offline-tests-v1'
const QUEUE_KEY = 'edu-offline-test-queue-v1'
const MEDIA_CACHE = 'edu-offline-media-v1'
const MAX_SAVED_LESSONS = 15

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

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function emitQueueChange() {
  try {
    window.dispatchEvent(new CustomEvent('offline-queue-change'))
  } catch {}
}

export async function saveLessonOffline(
  lesson: any,
  related: OfflineLessonBundle['related'],
): Promise<boolean> {
  if (!lesson?.id) return false
  const id = String(lesson.id)
  const all = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
  all[id] = { id, savedAt: Date.now(), lesson, related }

  // Ограничиваем число сохранённых уроков, чтобы не переполнить localStorage на старых телефонах
  const keys = Object.keys(all)
  if (keys.length > MAX_SAVED_LESSONS) {
    keys
      .sort((a, b) => (all[a].savedAt || 0) - (all[b].savedAt || 0))
      .slice(0, keys.length - MAX_SAVED_LESSONS)
      .forEach((k) => delete all[k])
  }
  const ok = writeJson(LESSONS_KEY, all)

  // Сохраняем прикреплённые тесты отдельно, чтобы их можно было открыть офлайн по /tests/:id/take
  if (related?.tests?.length) {
    const testsMap = readJson<Record<string, any>>(TESTS_KEY, {})
    for (const tst of related.tests) {
      if (tst?.id) testsMap[String(tst.id)] = tst
    }
    writeJson(TESTS_KEY, testsMap)
  }

  // Кэшируем публичные файлы (PDF/картинки) в Cache API, если браузер поддерживает
  try {
    if ('caches' in window && related?.files?.length) {
      const cache = await caches.open(MEDIA_CACHE)
      for (const f of related.files) {
        const url = f?.file_url || f?.file
        if (typeof url === 'string' && (url.startsWith('/') || url.startsWith(window.location.origin))) {
          await cache.add(url).catch(() => {})
        }
      }
    }
  } catch {}

  return ok
}

export function getOfflineLesson(id: string | number): OfflineLessonBundle | null {
  const all = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
  return all[String(id)] || null
}

export function isLessonSavedOffline(id: string | number): boolean {
  return Boolean(getOfflineLesson(id))
}

export function removeOfflineLesson(id: string | number): void {
  const all = readJson<Record<string, OfflineLessonBundle>>(LESSONS_KEY, {})
  delete all[String(id)]
  writeJson(LESSONS_KEY, all)
}

export function saveTestOffline(testObj: any): void {
  if (!testObj?.id) return
  const map = readJson<Record<string, any>>(TESTS_KEY, {})
  map[String(testObj.id)] = testObj
  writeJson(TESTS_KEY, map)
}

export function getOfflineTest(testId: string | number): any | null {
  const map = readJson<Record<string, any>>(TESTS_KEY, {})
  return map[String(testId)] || null
}

export function getPendingOfflineSubmits(): PendingTestSubmit[] {
  return readJson<PendingTestSubmit[]>(QUEUE_KEY, [])
}

export function enqueueOfflineTestSubmit(entry: Omit<PendingTestSubmit, 'savedAt'>): void {
  const list = getPendingOfflineSubmits().filter((x) => String(x.testId) !== String(entry.testId))
  list.push({ ...entry, testId: String(entry.testId), savedAt: Date.now() })
  writeJson(QUEUE_KEY, list)
  emitQueueChange()
}

let flushing = false

export async function flushOfflineQueue(
  client: AxiosInstance,
): Promise<{ synced: PendingTestSubmit[]; remaining: number }> {
  if (flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { synced: [], remaining: getPendingOfflineSubmits().length }
  }
  const queue = getPendingOfflineSubmits()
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
        localStorage.setItem(`test_done_${item.testId}`, '1')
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
    writeJson(QUEUE_KEY, keep)
    emitQueueChange()
  } finally {
    flushing = false
  }
  return { synced, remaining: keep.length }
}

export function clearOfflineStore(): void {
  try {
    localStorage.removeItem(LESSONS_KEY)
    localStorage.removeItem(TESTS_KEY)
    localStorage.removeItem(QUEUE_KEY)
    if ('caches' in window) caches.delete(MEDIA_CACHE).catch(() => {})
    emitQueueChange()
  } catch {}
}

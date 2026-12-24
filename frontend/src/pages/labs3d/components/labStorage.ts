const KEY_PREFIX = 'eduplatform_lab3d_done_'

export function loadCompletedTasks(labId: string): string[] {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + labId)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function saveCompletedTasks(labId: string, ids: string[]): void {
  try {
    localStorage.setItem(KEY_PREFIX + labId, JSON.stringify(Array.from(new Set(ids))))
  } catch {
    // ignore quota errors
  }
}

export function resetCompletedTasks(labId: string): void {
  try {
    localStorage.removeItem(KEY_PREFIX + labId)
  } catch {
    // ignore
  }
}

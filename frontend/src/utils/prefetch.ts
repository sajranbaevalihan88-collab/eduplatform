// Ленивый предзагрузчик тяжёлых модулей (3D-доска, PostgreSQL WASM, VS Code Monaco).
// Вызывается при наведении курсора на пункт меню или в свободный кадр браузера,
// чтобы переключение в 3D и открытие SQL/IDE происходило мгновенно без экранов загрузки.

const started = new Set<string>()

function runOnce(key: string, loader: () => Promise<unknown>) {
  if (started.has(key)) return
  started.add(key)
  loader().catch(() => {
    started.delete(key)
  })
}

export function prefetchBoard3D() {
  runOnce('board3d', () => import('../components/Board3D'))
}

export function prefetchBoard() {
  runOnce('board', () => import('../pages/Board'))
}

export function prefetchSqlLab() {
  runOnce('sql', () =>
    Promise.all([import('../pages/SqlLab'), import('../components/sql/sqlEngine')])
  )
}

export function prefetchEditor() {
  runOnce('editor', () => import('../pages/VSCodeEditor'))
}

export function prefetchByPath(path: string) {
  if (path === '/board') prefetchBoard()
  else if (path === '/sql') prefetchSqlLab()
  else if (path === '/editor') prefetchEditor()
}

import { TKINTER_SHIM_PY, TURTLE_SHIM_PY, PYGAME_SHIM_PY, MEDIA_HOOKS_PY } from './pyShims'

export interface PyVirtualFile {
  name: string
  content: string
  lang: string
}

// Карта имён Python-модулей -> пакет Pyodide (null = встроенный браузерный движок или stdlib в Pyodide)
export const BROWSER_PY_MODULE_MAP: Record<string, { label: string; pkg: string | null; gui?: boolean }> = {
  // Интерактивные GUI и графика (наши встроенные браузерные движки)
  tkinter: { label: 'tkinter', pkg: null, gui: true },
  Tkinter: { label: 'tkinter', pkg: null, gui: true },
  turtle: { label: 'turtle', pkg: null, gui: true },
  pygame: { label: 'pygame', pkg: null, gui: true },

  // Математика, наука о данных, графики, графика PIL, графы, ML
  numpy: { label: 'numpy', pkg: 'numpy' },
  matplotlib: { label: 'matplotlib', pkg: 'matplotlib', gui: true },
  pylab: { label: 'matplotlib', pkg: 'matplotlib', gui: true },
  pandas: { label: 'pandas', pkg: 'pandas' },
  scipy: { label: 'scipy', pkg: 'scipy' },
  sympy: { label: 'sympy', pkg: 'sympy' },
  sklearn: { label: 'scikit-learn', pkg: 'scikit-learn' },
  PIL: { label: 'Pillow', pkg: 'pillow', gui: true },
  networkx: { label: 'networkx', pkg: 'networkx' },
  bs4: { label: 'beautifulsoup4', pkg: 'beautifulsoup4' },
  lxml: { label: 'lxml', pkg: 'lxml' },
  yaml: { label: 'pyyaml', pkg: 'pyyaml' },
  pydantic: { label: 'pydantic', pkg: 'pydantic' },
  statsmodels: { label: 'statsmodels', pkg: 'statsmodels' },
  cv2: { label: 'opencv', pkg: 'opencv-python', gui: true },
  seaborn: { label: 'seaborn', pkg: 'micropip', gui: true },
  openpyxl: { label: 'openpyxl', pkg: 'micropip' },
  tabulate: { label: 'tabulate', pkg: 'micropip' },
  micropip: { label: 'micropip', pkg: 'micropip' },

  // Стандартные модули с виртуальной ФС / БД в браузере (заблокированы на сервере ради безопасности)
  sqlite3: { label: 'sqlite3', pkg: 'sqlite3' },
  io: { label: 'io', pkg: null },
  pathlib: { label: 'pathlib', pkg: null },
  os: { label: 'os', pkg: null },
  sys: { label: 'sys', pkg: null },
}

export const EDUCATIONAL_PY_LIBS_SUMMARY = [
  'tkinter',
  'turtle',
  'pygame',
  'numpy',
  'matplotlib',
  'pandas',
  'sympy',
  'scipy',
  'scikit-learn',
  'PIL (Pillow)',
  'networkx',
  'sqlite3',
  'beautifulsoup4',
]

function stripCommentsAndStrings(code: string): string {
  // Быстро убираем однострочные комментарии (# ...) для точного поиска import
  return code
    .split('\n')
    .map((ln) => {
      const idx = ln.indexOf('#')
      return idx >= 0 ? ln.slice(0, idx) : ln
    })
    .join('\n')
}

/**
 * Определяет, какие расширенные/GUI библиотеки импортируются в Python-коде.
 * Возвращает список найденных модулей (если пусто — код можно запускать мгновенно на сервере).
 */
export function detectBrowserPythonLibs(code: string, extraPyFiles: PyVirtualFile[] = []): string[] {
  const combined = [code, ...extraPyFiles.filter((f) => f.lang === 'python').map((f) => f.content)].join('\n')
  const clean = stripCommentsAndStrings(combined)
  const found = new Set<string>()

  for (const rawLine of clean.split(/\r?\n/)) {
    for (const stmt of rawLine.split(';')) {
      const s = stmt.trim()
      if (!s) continue
      const mFrom = /^from\s+([A-Za-z_][\w.]*)\s+import\b/.exec(s)
      if (mFrom) {
        const top = mFrom[1].split('.')[0]
        if (top && top in BROWSER_PY_MODULE_MAP) found.add(top)
        continue
      }
      const mImp = /^import\s+(.+)$/.exec(s)
      if (mImp) {
        for (const part of mImp[1].split(',')) {
          const top = part.trim().split(/\s+as\s+/)[0].trim().split('.')[0]
          if (top && top in BROWSER_PY_MODULE_MAP) found.add(top)
        }
      }
    }
  }
  // Также детектируем open(...) — на сервере open() запрещён, а в браузерной MemFS он полностью безопасен!
  if (/(?<![\w.])open\s*\(/.test(clean)) {
    found.add('io')
  }
  return Array.from(found)
}

function safeJsonForHtml(obj: unknown): string {
  // Экранируем <, > и разделители строк по стандарту RFC 8259 JSON,
  // чтобы HTML-комментарии <!-- --> и теги </script> из соседних файлов проекта никогда не ломали JSON.parse!
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

// Python-обёртка, которая:
// 1) монтирует файлы проекта и картинки в виртуальную ФС Pyodide
// 2) подключает tkinter / turtle / pygame / matplotlib / PIL хуки
// 3) при использовании pygame с циклом while + clock.tick/flip аккуратно преобразует цикл в async (60 FPS без зависания!)
const PY_RUNNER_BOOTSTRAP = String.raw`
import ast, asyncio, base64, builtins, io, json, os, sys, traceback, js

def __edp_mount_files(files_json):
    files = json.loads(files_json)
    os.makedirs('/home/pyodide', exist_ok=True)
    os.chdir('/home/pyodide')
    if '/home/pyodide' not in sys.path:
        sys.path.insert(0, '/home/pyodide')
    for f in files:
        name = str(f.get('name') or '').replace('\\', '/').lstrip('/')
        if not name or '..' in name.split('/'):
            continue
        parent = os.path.dirname(name)
        if parent:
            os.makedirs(parent, exist_ok=True)
        content = str(f.get('content') or '')
        if f.get('lang') == 'image' and content.startswith('data:') and ',' in content:
            try:
                raw = base64.b64decode(content.split(',', 1)[1])
                with open(name, 'wb') as fp:
                    fp.write(raw)
            except Exception:
                pass
        else:
            with open(name, 'w', encoding='utf-8') as fp:
                fp.write(content)

def __edp_setup_stdio(stdin_text):
    lines = [ln for ln in str(stdin_text or '').split('\n')] if str(stdin_text or '').strip() else []
    idx = [0]

    class _Stream:
        def __init__(self, kind):
            self.kind = kind
        def write(self, s):
            if s:
                js.window.edpPyOut(self.kind, str(s))
            return len(s)
        def flush(self):
            pass

    sys.stdout = _Stream('stdout')
    sys.stderr = _Stream('stderr')

    def _browser_input(prompt=''):
        p = str(prompt or '')
        if idx[0] < len(lines):
            val = lines[idx[0]]
            idx[0] += 1
            js.window.edpPyOut('stdout', f'{p}{val}\n')
            return val
        res = js.window.prompt(p or 'Введите значение (input):', '')
        val = '' if res is None else str(res)
        js.window.edpPyOut('stdout', f'{p}{val}\n')
        return val

    builtins.input = _browser_input

def __edp_transform_pygame_async(code):
    """Если код использует pygame + бесконечный while-цикл с flip/tick, делает цикл async для плавных 60 FPS."""
    if 'pygame' not in code or 'while ' not in code:
        return None
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return None

    changed = [False]

    class _TickRewriter(ast.NodeTransformer):
        def visit_While(self, node):
            self.generic_visit(node)
            has_tick = False
            has_flip = False
            for sub in ast.walk(node):
                if isinstance(sub, ast.Call) and isinstance(sub.func, ast.Attribute):
                    if sub.func.attr == 'tick':
                        has_tick = True
                    elif sub.func.attr in ('flip', 'update'):
                        has_flip = True
            if has_tick or has_flip:
                changed[0] = True
                if not has_tick:
                    node.body.append(
                        ast.Expr(
                            value=ast.Await(
                                value=ast.Call(
                                    func=ast.Attribute(value=ast.Name(id='asyncio', ctx=ast.Load()), attr='sleep', ctx=ast.Load()),
                                    args=[ast.Constant(value=0.016)],
                                    keywords=[],
                                )
                            )
                        )
                    )
            return node

        def visit_Call(self, node):
            self.generic_visit(node)
            if isinstance(node.func, ast.Attribute) and node.func.attr == 'tick':
                changed[0] = True
                node.func.attr = '_async_tick'
                return ast.Await(value=node)
            return node

        def visit_FunctionDef(self, node):
            # Не оборачиваем вложенные функции, кроме тех, где есть цикл с tick/flip
            sub_changed = [False]
            for s in ast.walk(node):
                if isinstance(s, ast.Call) and isinstance(s.func, ast.Attribute) and s.func.attr == 'tick':
                    sub_changed[0] = True
                    break
            if sub_changed[0]:
                self.generic_visit(node)
                return ast.AsyncFunctionDef(
                    name=node.name, args=node.args, body=node.body,
                    decorator_list=node.decorator_list, returns=node.returns,
                )
            return node

    tree = _TickRewriter().visit(tree)
    if not changed[0]:
        return None

    # Оборачиваем верхний уровень модуля в async def __edp_async_entry__()
    imports_and_body = [
        ast.Import(names=[ast.alias(name='asyncio', asname=None)])
    ] + tree.body
    async_fn = ast.AsyncFunctionDef(
        name='__edp_async_entry__',
        args=ast.arguments(posonlyargs=[], args=[], kwonlyargs=[], kw_defaults=[], defaults=[]),
        body=imports_and_body,
        decorator_list=[],
    )
    mod = ast.Module(body=[async_fn], type_ignores=[])
    ast.fix_missing_locations(mod)
    return compile(mod, '<main.py>', 'exec')

async def __edp_run_user_code(entry_name, code):
    import importlib
    importlib.invalidate_caches()
    __edp_install_plot_and_image_hooks()
    ns = {'__name__': '__main__', '__file__': entry_name}
    try:
        async_compiled = __edp_transform_pygame_async(code)
        if async_compiled is not None:
            exec(async_compiled, ns)
            await ns['__edp_async_entry__']()
        else:
            compiled = compile(code, entry_name, 'exec')
            exec(compiled, ns)
        # Если использовалась turtle, но ученик забыл turtle.done(), всё равно отрисовываем!
        if 'turtle' in sys.modules and hasattr(sys.modules['turtle'], '_flush'):
            sys.modules['turtle']._flush()
        # Если использовался matplotlib, но ученик забыл plt.show(), аккуратно отрисуем открытые графики!
        if 'matplotlib.pyplot' in sys.modules:
            plt = sys.modules['matplotlib.pyplot']
            if plt.get_fignums():
                plt.show()
        js.window.edpPyDone(True)
    except BaseException:
        js.window.edpPyErr(traceback.format_exc())
        js.window.edpPyDone(False)
`;

/**
 * Генерирует изолированный HTML-документ для запуска Python (Pyodide + tkinter/turtle/pygame/matplotlib/numpy/...)
 * внутри песочницы <iframe> панели Preview редактора VS Code.
 */
export function buildPyodidePreviewDoc(
  files: PyVirtualFile[],
  entryName: string,
  entryCode: string,
  detectedLibs: string[],
  stdinText = ''
): string {
  // Список официальных Pyodide-пакетов для предзагрузки
  const pkgsToLoad = new Set<string>()
  const micropipPkgs = new Set<string>()
  for (const lib of detectedLibs) {
    const meta = BROWSER_PY_MODULE_MAP[lib]
    if (!meta || !meta.pkg) continue
    if (meta.pkg === 'micropip') {
      pkgsToLoad.add('micropip')
      if (lib !== 'micropip') micropipPkgs.add(lib)
    } else {
      pkgsToLoad.add(meta.pkg)
    }
  }

  const customPyodideUrlRaw =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PYODIDE_INDEX_URL
      ? String((import.meta as any).env.VITE_PYODIDE_INDEX_URL).trim()
      : ''
  const customPyodideUrl = customPyodideUrlRaw
    ? customPyodideUrlRaw.endsWith('/')
      ? customPyodideUrlRaw
      : `${customPyodideUrlRaw}/`
    : ''

  const payload = {
    entryName,
    entryCode,
    files: files.map((f) => ({ name: f.name, content: f.content, lang: f.lang })),
    stdinText,
    detectedLibs,
    pkgs: Array.from(pkgsToLoad),
    micropipPkgs: Array.from(micropipPkgs),
    customPyodideUrl,
    shims: {
      tk: TKINTER_SHIM_PY,
      turtle: TURTLE_SHIM_PY,
      pygame: PYGAME_SHIM_PY,
      media: MEDIA_HOOKS_PY,
      boot: PY_RUNNER_BOOTSTRAP,
    },
  }

  const badgesHtml = detectedLibs
    .map((l) => `<span class="badge">${(BROWSER_PY_MODULE_MAP[l]?.label || l).replace(/[<>&]/g, '')}</span>`)
    .join('')

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Python Runtime — EduPlatform</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; width: 100%;
    background: #0b1120; color: #e2e8f0;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    overflow: hidden;
  }
  #app { display: flex; flex-direction: column; height: 100%; }
  #bar {
    display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;
    padding: 5px 10px; background: #111827; border-bottom: 1px solid #1f2937;
    font-size: 11.5px; flex-shrink: 0;
  }
  .dot-live {
    width: 8px; height: 8px; border-radius: 50%; background: #38bdf8;
    box-shadow: 0 0 10px #38bdf8; flex-shrink: 0;
  }
  .dot-live.ok { background: #22c55e; box-shadow: 0 0 10px #22c55e; }
  .dot-live.err { background: #ef4444; box-shadow: 0 0 10px #ef4444; }
  #status { color: #cbd5e1; font-weight: 500; flex: 1; min-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badges { display: flex; gap: 4px; flex-wrap: nowrap; flex-shrink: 0; }
  .badge {
    padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
    background: rgba(56,189,248,0.14); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.3);
    font-family: Consolas, monospace;
  }
  #stage {
    flex: 1; min-height: 0; overflow: auto; padding: 8px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  }
  /* Загрузчик */
  #loader {
    margin: auto; text-align: center; max-width: 360px; padding: 24px;
    border-radius: 16px; background: #111827; border: 1px solid #1f2937;
  }
  .spin {
    width: 34px; height: 34px; border-radius: 50%; margin: 0 auto 12px;
    border: 3px solid rgba(56,189,248,0.22); border-top-color: #38bdf8;
    animation: sp 0.8s linear infinite;
  }
  @keyframes sp { to { transform: rotate(360deg); } }
  #loader-title { font-weight: 700; font-size: 14px; color: #f8fafc; margin-bottom: 6px; }
  #loader-sub { font-size: 12px; color: #94a3b8; line-height: 1.45; }

  /* ── Окно Tkinter ── */
  #tk-stage { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .edp-tk-win {
    display: flex; flex-direction: column;
    min-width: 240px; max-width: 100%; max-height: 100%;
    border-radius: 10px; overflow: hidden;
    background: #f1f5f9; color: #0f172a;
    border: 1px solid #334155;
    box-shadow: 0 18px 46px rgba(0,0,0,0.45);
  }
  .edp-tk-win.edp-tk-has-canvas {
    width: auto !important;
    background: #0f172a;
    color: #e2e8f0;
  }
  .edp-tk-win.edp-tk-has-canvas .edp-tk-body {
    padding: 0;
    min-height: 0 !important;
    background: transparent;
    overflow: hidden;
  }
  .edp-tk-bar {
    height: 28px; background: #1e293b; color: #e2e8f0;
    display: flex; align-items: center; padding: 0 10px; gap: 8px;
    user-select: none; border-bottom: 1px solid #334155; flex-shrink: 0;
  }
  .edp-tk-dots { display: flex; gap: 5px; }
  .edp-tk-dots span { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
  .d-r { background: #ef4444; } .d-y { background: #f59e0b; } .d-g { background: #22c55e; }
  .edp-tk-title { font-size: 11.5px; font-weight: 600; flex: 1; text-align: center; padding-right: 36px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .edp-tk-body {
    padding: 12px; min-height: 140px; position: relative; overflow: auto;
    background: #f1f5f9; color: #0f172a;
  }
  .edp-tk-menubar {
    display: flex; gap: 2px; background: #e2e8f0; padding: 2px 6px;
    border-bottom: 1px solid #cbd5e1; font-size: 12px; color: #0f172a;
  }
  .edp-tk-mbtn, .edp-tk-mgroup summary {
    padding: 3px 8px; border-radius: 4px; cursor: pointer; background: transparent;
    border: none; font-size: 12px; color: #0f172a; list-style: none;
  }
  .edp-tk-mbtn:hover, .edp-tk-mgroup summary:hover { background: #cbd5e1; }
  .edp-tk-mgroup { position: relative; }
  .edp-tk-mdrop {
    position: absolute; top: 100%; left: 0; z-index: 50; min-width: 140px;
    background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px;
    box-shadow: 0 10px 25px rgba(0,0,0,0.2); display: flex; flex-direction: column;
  }
  .edp-tk-mdrop button {
    text-align: left; background: none; border: none; padding: 5px 8px;
    font-size: 12px; border-radius: 4px; cursor: pointer; color: #0f172a;
  }
  .edp-tk-mdrop button:hover { background: #e2e8f0; }
  .edp-tk-frame { min-width: 8px; min-height: 8px; }
  .edp-tk-labelframe {
    border: 1px solid #94a3b8; border-radius: 8px; padding: 8px 10px;
  }
  .edp-tk-legend { font-size: 12px; font-weight: 600; padding: 0 6px; }
  .edp-tk-label {
    padding: 2px 4px; font-size: 14px; line-height: 1.35; white-space: pre-wrap; max-width: 100%;
  }
  .edp-tk-btn {
    padding: 6px 14px; border-radius: 7px; border: 1px solid #cbd5e1;
    background: #e2e8f0; color: #0f172a; font-size: 13px; font-weight: 600;
    cursor: pointer; transition: filter 0.12s, transform 0.08s; max-width: 100%;
  }
  .edp-tk-btn:hover { filter: brightness(0.95); }
  .edp-tk-btn:active { transform: scale(0.97); }
  .edp-tk-entry {
    padding: 6px 9px; border-radius: 6px; border: 1px solid #94a3b8;
    background: #ffffff; color: #0f172a; font-size: 13px; outline: none; max-width: 100%;
  }
  .edp-tk-entry:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.2); }
  .edp-tk-text {
    padding: 8px; border-radius: 6px; border: 1px solid #94a3b8;
    background: #ffffff; color: #0f172a; font-family: Consolas, monospace; font-size: 13px;
    resize: both; outline: none; max-width: 100%;
  }
  .edp-tk-check {
    display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer;
    padding: 2px 4px;
  }
  .edp-tk-scale-wrap { display: inline-flex; align-items: center; gap: 8px; }
  .edp-tk-scale { width: 160px; accent-color: #2563eb; }
  .edp-tk-scale-val { font-size: 12px; font-family: Consolas, monospace; min-width: 28px; }
  .edp-tk-listbox {
    padding: 4px; border-radius: 6px; border: 1px solid #94a3b8;
    background: #fff; color: #0f172a; font-size: 13px; min-width: 160px;
  }
  .edp-tk-progress { width: 200px; height: 14px; accent-color: #2563eb; }
  .edp-tk-sep { width: 100%; border: none; border-top: 1px solid #cbd5e1; margin: 6px 0; }
  .edp-tk-canvas {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: calc(100vh - 86px);
    object-fit: contain;
    outline: none;
  }

  /* ── Модалка messagebox ── */
  #tk-modal-bg {
    position: fixed; inset: 0; z-index: 90; background: rgba(2,6,23,0.65);
    display: none; align-items: center; justify-content: center; padding: 16px;
  }
  #tk-modal {
    width: 100%; max-width: 340px; background: #1e293b; color: #f8fafc;
    border: 1px solid #334155; border-radius: 12px; padding: 16px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.55);
  }
  #tk-modal h4 { margin: 0 0 8px; font-size: 15px; }
  #tk-modal p { margin: 0 0 14px; font-size: 13px; color: #cbd5e1; white-space: pre-wrap; }
  #tk-modal button {
    float: right; padding: 6px 16px; border-radius: 7px; border: none;
    background: #2563eb; color: #fff; font-weight: 600; cursor: pointer;
  }

  /* ── Холсты Turtle / Pygame ── */
  .canvas-card {
    background: #111827; border: 1px solid #1f2937; border-radius: 12px;
    overflow: hidden; max-width: 100%; box-shadow: 0 16px 40px rgba(0,0,0,0.4);
  }
  .canvas-hdr {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 7px 12px; background: #1e293b; border-bottom: 1px solid #334155;
    font-size: 12px; font-weight: 600; color: #e2e8f0;
  }
  .canvas-hdr button {
    padding: 3px 9px; border-radius: 6px; border: 1px solid #475569;
    background: #334155; color: #f8fafc; font-size: 11px; cursor: pointer;
  }
  .canvas-hdr button:hover { background: #475569; }
  .canvas-body { padding: 4px; display: flex; justify-content: center; align-items: center; background: #020617; }
  .canvas-body canvas { max-width: 100%; max-height: calc(100vh - 96px); width: auto; height: auto; display: block; border-radius: 6px; outline: none; }

  /* ── Карточки Matplotlib / PIL ── */
  .fig-card {
    width: 100%; max-width: 760px; background: #111827; border: 1px solid #1f2937;
    border-radius: 12px; overflow: hidden; box-shadow: 0 14px 36px rgba(0,0,0,0.35);
  }
  .fig-card img { display: block; width: 100%; height: auto; background: #fff; }
  .fig-dl {
    text-decoration: none; padding: 3px 9px; border-radius: 6px;
    background: #2563eb; color: #fff; font-size: 11px; font-weight: 600;
  }

  /* ── Консольный вывод в Preview (если нет GUI) ── */
  #out-card {
    display: none; width: 100%; max-width: 760px;
    background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; overflow: hidden;
  }
  #out-pre {
    margin: 0; padding: 12px 14px; font-family: Consolas, 'JetBrains Mono', monospace;
    font-size: 12.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word;
    color: #e2e8f0; max-height: 420px; overflow: auto;
  }
  .err-text { color: #fca5a5; }
</style>
</head>
<body>
<div id="app">
  <div id="bar">
    <span id="dot" class="dot-live"></span>
    <span id="status">Загрузка Python 3.12 (WebAssembly)...</span>
    <div class="badges">${badgesHtml}</div>
  </div>
  <div id="stage">
    <div id="loader">
      <div class="spin"></div>
      <div id="loader-title">Подготовка Python в браузере</div>
      <div id="loader-sub">Загрузка Python-среды (~15–25 МБ, кэшируется в браузере один раз)…</div>
    </div>
    <div id="tk-stage" style="display:none"></div>
    <div id="media-stage" style="display:flex;flex-direction:column;align-items:center;gap:14px;width:100%"></div>
    <div id="out-card">
      <div class="canvas-hdr"><span>Консоль Python</span></div>
      <pre id="out-pre"></pre>
    </div>
  </div>
</div>
<div id="tk-modal-bg" onclick="if(event.target===this)this.style.display='none'">
  <div id="tk-modal">
    <h4 id="tk-modal-title"></h4>
    <p id="tk-modal-msg"></p>
    <button type="button" onclick="document.getElementById('tk-modal-bg').style.display='none'">OK</button>
    <div style="clear:both"></div>
  </div>
</div>
<script type="application/json" id="edp-payload">${safeJsonForHtml(payload)}</script>
<script>
(function(){
  const statusEl = document.getElementById('status');
  const dotEl = document.getElementById('dot');
  const loaderEl = document.getElementById('loader');
  const loaderSub = document.getElementById('loader-sub');
  const tkStage = document.getElementById('tk-stage');
  const mediaStage = document.getElementById('media-stage');
  const outCard = document.getElementById('out-card');
  const outPre = document.getElementById('out-pre');
  let hasVisual = false;
  let hasError = false;

  const post = (msg) => {
    try { parent.postMessage(Object.assign({ __edp_py: 1 }, msg), '*'); } catch (e) {}
  };
  const hideLoader = () => { if (loaderEl) loaderEl.style.display = 'none'; };

  window.addEventListener('error', (ev) => {
    hideLoader();
    const msg = (ev && ev.message) ? ev.message : 'Неизвестная ошибка скрипта';
    if (outPre) {
      outPre.textContent += '\\n[JS Error] ' + msg + '\\n';
      outCard.style.display = 'block';
    }
    if (statusEl) statusEl.textContent = 'Ошибка запуска Python';
    if (dotEl) dotEl.className = 'dot-live err';
    post({ kind: 'stderr', text: '[JS Error] ' + msg + '\\n' });
    post({ kind: 'done', passed: false });
  });

  let payload;
  try {
    payload = JSON.parse(document.getElementById('edp-payload').textContent);
  } catch (e) {
    hideLoader();
    const msg = 'Ошибка чтения файлов проекта: ' + (e && e.message ? e.message : String(e));
    outPre.textContent = msg;
    outCard.style.display = 'block';
    statusEl.textContent = 'Ошибка запуска';
    dotEl.className = 'dot-live err';
    post({ kind: 'stderr', text: msg + '\\n' });
    post({ kind: 'done', passed: false });
    return;
  }

  window.edpSetStatus = (text, kind) => {
    statusEl.textContent = text;
    dotEl.className = 'dot-live' + (kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : '');
    post({ kind: 'status', text });
  };

  window.edpPyOut = (streamKind, text) => {
    hideLoader();
    const str = String(text || '');
    // Matplotlib при первом импорте пишет инфо-строку в stderr — не считаем её ошибкой и не шумим в консоли
    if (streamKind === 'stderr' && /Matplotlib is building the font cache/i.test(str)) {
      return;
    }
    const span = document.createElement('span');
    if (streamKind === 'stderr') {
      span.className = 'err-text';
    }
    span.textContent = str;
    outPre.appendChild(span);
    outPre.scrollTop = outPre.scrollHeight;
    if (!hasVisual || hasError) outCard.style.display = 'block';
    post({ kind: streamKind, text: str });
  };

  window.edpPyErr = (tb) => {
    hasError = true;
    window.edpPyOut('stderr', tb + '\\n');
    window.edpSetStatus('Ошибка выполнения Python', 'err');
  };

  window.edpPyDone = (ok) => {
    hideLoader();
    if (!ok || hasError) {
      window.edpSetStatus('Завершено с ошибкой', 'err');
    } else if (!hasVisual) {
      outCard.style.display = 'block';
      if (!outPre.textContent.trim()) {
        outPre.textContent = '(программа выполнена без вывода)';
      }
      window.edpSetStatus('Готово', 'ok');
    } else {
      dotEl.className = 'dot-live ok';
    }
    post({ kind: 'done', passed: ok && !hasError });
  };

  window.edpEnsureTkStage = () => {
    hideLoader();
    hasVisual = true;
    tkStage.style.display = 'flex';
    return tkStage;
  };

  window.edpTkModal = (kind, title, msg) => {
    document.getElementById('tk-modal-title').textContent = title || 'Сообщение';
    document.getElementById('tk-modal-msg').textContent = msg || '';
    document.getElementById('tk-modal-bg').style.display = 'flex';
  };

  window.edpShowImage = (dataUrl, title) => {
    hideLoader();
    hasVisual = true;
    const card = document.createElement('div');
    card.className = 'fig-card';
    const hdr = document.createElement('div');
    hdr.className = 'canvas-hdr';
    const sp = document.createElement('span');
    sp.textContent = title || 'График Python';
    const dl = document.createElement('a');
    dl.className = 'fig-dl';
    dl.href = dataUrl;
    dl.download = (title || 'figure').replace(/[^\\wа-яА-ЯёЁ-]+/g, '_') + '.png';
    dl.textContent = 'Скачать PNG';
    hdr.appendChild(sp);
    hdr.appendChild(dl);
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = title || '';
    card.appendChild(hdr);
    card.appendChild(img);
    mediaStage.appendChild(card);
    window.edpSetStatus('Готово (изображение построено)', 'ok');
  };

  let pgTitleEl = null;
  window.edpEnsurePygameCanvas = (w, h) => {
    hideLoader();
    hasVisual = true;
    let card = document.getElementById('edp-pg-card');
    if (card) card.remove();
    card = document.createElement('div');
    card.id = 'edp-pg-card';
    card.className = 'canvas-card';
    const hdr = document.createElement('div');
    hdr.className = 'canvas-hdr';
    pgTitleEl = document.createElement('span');
    pgTitleEl.textContent = 'Pygame';
    hdr.appendChild(pgTitleEl);
    const body = document.createElement('div');
    body.className = 'canvas-body';
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h; cv.tabIndex = 0;
    body.appendChild(cv);
    card.appendChild(hdr);
    card.appendChild(body);
    mediaStage.appendChild(card);
    setTimeout(() => { try { cv.focus(); } catch(e){} }, 50);
    return cv;
  };
  window.edpSetPygameTitle = (t) => { if (pgTitleEl) pgTitleEl.textContent = t; };

  // ── Анимированный движок Turtle ──
  window.edpRenderTurtle = (jsonStr) => {
    hideLoader();
    hasVisual = true;
    const data = JSON.parse(jsonStr);
    let old = document.getElementById('edp-turtle-card');
    if (old) old.remove();
    const card = document.createElement('div');
    card.id = 'edp-turtle-card';
    card.className = 'canvas-card';
    const hdr = document.createElement('div');
    hdr.className = 'canvas-hdr';
    const sp = document.createElement('span');
    sp.textContent = data.title || 'Python Turtle';
    const btns = document.createElement('div');
    btns.style.display = 'flex'; btns.style.gap = '6px';
    const bRep = document.createElement('button'); bRep.textContent = 'Повторить';
    const bFast = document.createElement('button'); bFast.textContent = 'Мгновенно';
    btns.appendChild(bRep); btns.appendChild(bFast);
    hdr.appendChild(sp); hdr.appendChild(btns);
    const body = document.createElement('div');
    body.className = 'canvas-body';
    const cv = document.createElement('canvas');
    cv.width = data.w || 640; cv.height = data.h || 460;
    body.appendChild(cv);
    card.appendChild(hdr); card.appendChild(body);
    mediaStage.appendChild(card);

    const ctx = cv.getContext('2d');
    const ox = cv.width / 2, oy = cv.height / 2;
    const tx = (x) => ox + x;
    const ty = (y) => oy - y;
    const ops = data.ops || [];
    let rafId = 0;

    const drawTurtleCursor = (x, y, angDeg) => {
      ctx.save();
      ctx.translate(tx(x), ty(y));
      ctx.rotate(-angDeg * Math.PI / 180);
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.fill(); ctx.stroke();
      ctx.restore();
    };

    const drawUpTo = (limit, showCursor) => {
      let curBg = data.bg || '#0f172a';
      ctx.fillStyle = curBg;
      ctx.fillRect(0, 0, cv.width, cv.height);
      let lastX = 0, lastY = 0, lastA = 0, lastVis = true;
      for (let i = 0; i < limit && i < ops.length; i++) {
        const op = ops[i];
        const kind = op[0];
        if (kind === 'bg') {
          curBg = op[1]; ctx.fillStyle = curBg; ctx.fillRect(0, 0, cv.width, cv.height);
        } else if (kind === 'line') {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(tx(op[1]), ty(op[2]));
          ctx.lineTo(tx(op[3]), ty(op[4]));
          ctx.strokeStyle = op[5];
          ctx.lineWidth = op[6];
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
          lastX = op[3]; lastY = op[4]; lastA = op[8]; lastVis = op[9];
        } else if (kind === 'move') {
          lastX = op[1]; lastY = op[2]; lastA = op[3]; lastVis = op[4];
        } else if (kind === 'fill') {
          const pts = op[1];
          if (pts && pts.length >= 3) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(tx(pts[0][0]), ty(pts[0][1]));
            for (let k = 1; k < pts.length; k++) ctx.lineTo(tx(pts[k][0]), ty(pts[k][1]));
            ctx.closePath();
            ctx.fillStyle = op[2];
            ctx.fill();
            ctx.restore();
          }
        } else if (kind === 'dot') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(tx(op[1]), ty(op[2]), op[3] / 2, 0, Math.PI * 2);
          ctx.fillStyle = op[4];
          ctx.fill();
          ctx.restore();
        } else if (kind === 'text') {
          ctx.save();
          ctx.font = op[6] || '14px Arial';
          ctx.fillStyle = op[4] || '#fff';
          ctx.textAlign = op[5] === 'center' ? 'center' : (op[5] === 'right' ? 'right' : 'left');
          ctx.fillText(op[3], tx(op[1]), ty(op[2]));
          ctx.restore();
        }
      }
      if (showCursor && lastVis) drawTurtleCursor(lastX, lastY, lastA);
    };

    const play = (instant) => {
      cancelAnimationFrame(rafId);
      if (instant || ops.length === 0) {
        drawUpTo(ops.length, true);
        window.edpSetStatus('Turtle готово (' + ops.length + ' шагов)', 'ok');
        return;
      }
      let step = 1;
      const baseStep = Math.max(1, Math.ceil(ops.length / 260));
      const tick = () => {
        const cur = ops[Math.min(step, ops.length - 1)];
        const spd = (cur && cur[0] === 'line') ? cur[7] : 6;
        const inc = spd === 0 ? Math.max(25, baseStep * 8) : Math.max(baseStep, Math.ceil(spd * 0.7));
        step = Math.min(ops.length, step + inc);
        drawUpTo(step, true);
        if (step < ops.length) {
          rafId = requestAnimationFrame(tick);
        } else {
          window.edpSetStatus('Turtle готово (' + ops.length + ' шагов)', 'ok');
        }
      };
      rafId = requestAnimationFrame(tick);
    };
    bRep.onclick = () => play(false);
    bFast.onclick = () => play(true);
    play(!!data.instant);
  };

  function loadScript(src, timeoutMs) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      let done = false;
      const timer = setTimeout(() => {
        if (!done) { done = true; s.remove(); reject(new Error('Таймаут загрузки ' + src)); }
      }, timeoutMs || 20000);
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = () => { if (!done) { done = true; clearTimeout(timer); resolve(); } };
      s.onerror = () => { if (!done) { done = true; clearTimeout(timer); reject(new Error('Не удалось загрузить ' + src)); } };
      document.head.appendChild(s);
    });
  }

  async function main() {
    try {
      const cdns = [];
      if (payload.customPyodideUrl) cdns.push(payload.customPyodideUrl);
      cdns.push(
        'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/',
        'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
      );
      let isCached = false;
      try {
        if ('caches' in window) {
          for (const base of cdns) {
            const hit = await caches.match(base + 'pyodide.js', { ignoreVary: true });
            if (hit) { isCached = true; break; }
          }
        }
      } catch (e) {}
      if (isCached) {
        window.edpSetStatus('Загрузка Python-среды из кэша (0 МБ трафика)…');
        loaderSub.textContent = 'Загружаем Python из кэша браузера (0 МБ трафика)…';
      } else {
        window.edpSetStatus('Загрузка Python-среды (~15–25 МБ, кэшируется один раз)…');
        loaderSub.textContent = 'Загрузка Python-среды (~15–25 МБ, кэшируется в браузере один раз)…';
      }
      let baseUrl = null;
      for (const base of cdns) {
        try {
          await loadScript(base + 'pyodide.js');
          if (typeof loadPyodide === 'function') { baseUrl = base; break; }
        } catch (e) {}
      }
      if (!baseUrl) {
        throw new Error('Не удалось загрузить Pyodide CDN. Проверьте подключение к интернету.');
      }
      window.edpSetStatus(isCached ? 'Инициализация Python (из кэша)…' : 'Инициализация интерпретатора Python…');
      loaderSub.textContent = isCached ? 'Готово (из кэша), запускаем код…' : 'Запуск Python 3.12 WebAssembly…';
      const pyodide = await loadPyodide({ indexURL: baseUrl });

      // 1. Загружаем встроенные браузерные движки tkinter / turtle / pygame / hooks
      await pyodide.runPythonAsync(payload.shims.tk);
      await pyodide.runPythonAsync(payload.shims.turtle);
      await pyodide.runPythonAsync(payload.shims.pygame);
      await pyodide.runPythonAsync(payload.shims.media);
      await pyodide.runPythonAsync(payload.shims.boot);

      // 2. Монтируем файлы проекта и настраиваем stdout/stderr/input
      pyodide.globals.get('__edp_mount_files')(JSON.stringify(payload.files));
      pyodide.globals.get('__edp_setup_stdio')(payload.stdinText || '');

      // 3. Подгружаем нужные научные пакеты (numpy, matplotlib, pandas, sympy, scipy, pillow, ...)
      if (payload.pkgs && payload.pkgs.length > 0) {
        const listText = payload.pkgs.join(', ');
        window.edpSetStatus('Загрузка библиотек: ' + listText + '...');
        loaderSub.textContent = 'Подключаем: ' + listText + '...';
        await pyodide.loadPackage(payload.pkgs);
      }
      // 4. Также проверяем динамические импорты через Pyodide (например, если подключён другой пакет каталога)
      try {
        await pyodide.loadPackagesFromImports(payload.entryCode);
      } catch (e) {}

      // 5. Пакеты через micropip (seaborn, openpyxl, tabulate)
      if (payload.micropipPkgs && payload.micropipPkgs.length > 0) {
        window.edpSetStatus('Установка через micropip: ' + payload.micropipPkgs.join(', ') + '...');
        loaderSub.textContent = 'Устанавливаем пакеты: ' + payload.micropipPkgs.join(', ') + '...';
        const micropip = pyodide.pyimport('micropip');
        await micropip.install(payload.micropipPkgs);
      }

      // 6. Запускаем код пользователя
      window.edpSetStatus('Выполнение ' + payload.entryName + '...');
      await pyodide.globals.get('__edp_run_user_code')(payload.entryName, payload.entryCode);
    } catch (err) {
      hideLoader();
      const msg = (err && err.message) ? err.message : String(err);
      window.edpPyErr('Ошибка среды Python: ' + msg);
      window.edpPyDone(false);
    }
  }

  main();
})();
</script>
</body>
</html>`
}

/**
 * In-browser Python execution sandbox via Pyodide (WebAssembly).
 * Zero server load, 100% isolated from backend.
 */

export interface CodeTestCase {
  label: string
  args?: any[]
  expected?: any
  expected_stdout?: string
}

export interface TestCaseResult {
  label: string
  hidden: boolean
  passed: boolean
  expected: string
  actual: string
  error?: string
}

export interface CodeRunResult {
  allPassed: boolean
  passedCount: number
  totalCount: number
  stdout: string
  syntaxError?: string
  results: TestCaseResult[]
}

declare global {
  interface Window {
    loadPyodide?: (opts?: { indexURL?: string }) => Promise<any>
  }
}

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
let pyodidePromise: Promise<any> | null = null

export async function getPyodide(): Promise<any> {
  if (pyodidePromise) return pyodidePromise
  pyodidePromise = (async () => {
    if (!window.loadPyodide) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script')
        script.src = `${PYODIDE_CDN}pyodide.js`
        script.async = true
        script.onload = () => resolve()
        script.onerror = () => reject(new Error('Не удалось загрузить Pyodide (проверьте интернет)'))
        document.head.appendChild(script)
      })
    }
    return window.loadPyodide!({ indexURL: PYODIDE_CDN })
  })().catch((e) => {
    pyodidePromise = null
    throw e
  })
  return pyodidePromise
}

const HARNESS_PY = `
import io, json, sys, traceback

def _to_comparable(val):
    if isinstance(val, tuple):
        return [_to_comparable(x) for x in val]
    if isinstance(val, list):
        return [_to_comparable(x) for x in val]
    if isinstance(val, dict):
        return {str(k): _to_comparable(v) for k, v in val.items()}
    return val

def _run_challenge(user_code, mode, func_name, visible_tests, hidden_tests):
    ns = {}
    buf = io.StringIO()
    old_stdout = sys.stdout
    sys.stdout = buf
    try:
        exec(compile(user_code, '<solution.py>', 'exec'), ns)
    except Exception as exc:
        sys.stdout = old_stdout
        tb = traceback.format_exc(limit=3)
        return json.dumps({
            'allPassed': False,
            'passedCount': 0,
            'totalCount': len(visible_tests) + len(hidden_tests),
            'stdout': buf.getvalue(),
            'syntaxError': f"{type(exc).__name__}: {exc}",
            'results': [],
        })
    finally:
        sys.stdout = old_stdout

    captured_stdout = buf.getvalue().strip()
    all_tests = [(t, False) for t in visible_tests] + [(t, True) for t in hidden_tests]
    results = []
    passed_count = 0

    for tc, is_hidden in all_tests:
        label = tc.get('label', 'Тест')
        if mode == 'stdout':
            exp = str(tc.get('expected_stdout', '')).strip()
            ok = captured_stdout == exp
            if ok:
                passed_count += 1
            results.append({
                'label': label,
                'hidden': is_hidden,
                'passed': ok,
                'expected': exp,
                'actual': captured_stdout or '(пустой вывод)',
            })
        else:
            fn = ns.get(func_name)
            if not callable(fn):
                results.append({
                    'label': label,
                    'hidden': is_hidden,
                    'passed': False,
                    'expected': json.dumps(tc.get('expected'), ensure_ascii=False),
                    'actual': f'Функция {func_name}() не найдена',
                    'error': f'Определите функцию def {func_name}(...):',
                })
                continue
            try:
                args = tc.get('args', [])
                got = fn(*args)
                exp = tc.get('expected')
                ok = _to_comparable(got) == _to_comparable(exp)
                if ok:
                    passed_count += 1
                results.append({
                    'label': label,
                    'hidden': is_hidden,
                    'passed': ok,
                    'expected': json.dumps(exp, ensure_ascii=False),
                    'actual': json.dumps(_to_comparable(got), ensure_ascii=False),
                })
            except Exception as exc:
                results.append({
                    'label': label,
                    'hidden': is_hidden,
                    'passed': False,
                    'expected': json.dumps(tc.get('expected'), ensure_ascii=False),
                    'actual': f'{type(exc).__name__}: {exc}',
                    'error': str(exc),
                })

    total = len(all_tests)
    return json.dumps({
        'allPassed': total > 0 and passed_count == total,
        'passedCount': passed_count,
        'totalCount': total,
        'stdout': captured_stdout,
        'results': results,
    }, ensure_ascii=False)
`

let harnessLoaded = false

export async function runPythonChallenge(
  code: string,
  mode: 'stdout' | 'function',
  functionName: string,
  visibleTests: CodeTestCase[],
  hiddenTests: CodeTestCase[],
): Promise<CodeRunResult> {
  const py = await getPyodide()
  if (!harnessLoaded) {
    await py.runPythonAsync(HARNESS_PY)
    harnessLoaded = true
  }
  py.globals.set('_u_code', code)
  py.globals.set('_u_mode', mode)
  py.globals.set('_u_fn', functionName || '')
  py.globals.set('_u_vis', py.toPy(visibleTests || []))
  py.globals.set('_u_hid', py.toPy(hiddenTests || []))
  const raw = await py.runPythonAsync('_run_challenge(_u_code, _u_mode, _u_fn, _u_vis, _u_hid)')
  return JSON.parse(String(raw))
}

export async function runSimplePython(code: string): Promise<{ stdout: string; error?: string }> {
  const py = await getPyodide()
  if (!harnessLoaded) {
    await py.runPythonAsync(HARNESS_PY)
    harnessLoaded = true
  }
  py.globals.set('_s_code', code)
  const raw = await py.runPythonAsync(`
_s_buf = io.StringIO()
_s_old = sys.stdout
sys.stdout = _s_buf
_s_err = ''
try:
    exec(compile(_s_code, '<example.py>', 'exec'), {})
except Exception as _e:
    _s_err = f"{type(_e).__name__}: {_e}"
finally:
    sys.stdout = _s_old
json.dumps({'stdout': _s_buf.getvalue().strip(), 'error': _s_err}, ensure_ascii=False)
`)
  return JSON.parse(String(raw))
}

export function explainPythonError(rawError?: string, actual?: string): string {
  const err = String(rawError || '')
  if (actual === 'null' || actual === 'None') {
    return 'Функция ничего не вернула (None). Проверьте, что вы написали слово return перед ответом!'
  }
  if (err.includes('SyntaxError')) {
    return 'Ошибка синтаксиса: проверьте кавычки "", круглые скобки () и двоеточие : в конце строки def/if/for.'
  }
  if (err.includes('IndentationError')) {
    return 'Ошибка отступа: строки внутри def, if или for должны быть сдвинуты вправо на 4 пробела (клавиша Tab).'
  }
  if (err.includes('NameError')) {
    return 'Неизвестное имя: проверьте орфографию. Команды пишутся с маленькой буквы (print, len, int), а текст берётся в кавычки "текст".'
  }
  if (err.includes('TypeError')) {
    return 'Несовместимые типы: нельзя напрямую складывать строку и число — оберните строку в int() или число в str().'
  }
  if (err.includes('ZeroDivisionError')) {
    return 'Деление на ноль: проверьте делитель.'
  }
  return ''
}


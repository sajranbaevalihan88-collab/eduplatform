import { useEffect, useState } from 'react'
import { CheckCircle2, Code2, Eye, Lightbulb, Play, RotateCcw, Terminal, XCircle } from 'lucide-react'
import { CodeRunResult, CodeTestCase, explainPythonError, runPythonChallenge } from '../../utils/pyodideRunner'

interface Props {
  payload: {
    title: string
    statement: string
    mode: 'stdout' | 'function'
    function_name?: string
    starter_code: string
    solution_hint?: string
    solution_code?: string
    visible_tests: CodeTestCase[]
    hidden_tests: CodeTestCase[]
  }
  disabled?: boolean
  onResult: (ans: { passed_tests: boolean; code: string }) => void
}

export function CodeChallengePanel({ payload, disabled, onResult }: Props) {
  const [code, setCode] = useState(payload.starter_code || '')
  const [running, setRunning] = useState(false)
  const [loadingPy, setLoadingPy] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const [failedRuns, setFailedRuns] = useState(0)
  const [runRes, setRunRes] = useState<CodeRunResult | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    setCode(payload.starter_code || '')
    setRunRes(null)
    setShowHint(false)
    setShowSolution(false)
    setFailedRuns(0)
    setErr('')
  }, [payload.title, payload.starter_code])

  const handleRun = async () => {
    setRunning(true)
    setLoadingPy(true)
    setErr('')
    try {
      const res = await runPythonChallenge(
        code,
        payload.mode || 'function',
        payload.function_name || '',
        payload.visible_tests || [],
        payload.hidden_tests || [],
      )
      setRunRes(res)
      if (!res.allPassed) setFailedRuns((n) => n + 1)
      onResult({ passed_tests: res.allPassed, code })
    } catch (e: any) {
      setErr(e?.message || 'Ошибка запуска Python в браузере')
    } finally {
      setRunning(false)
      setLoadingPy(false)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const el = e.currentTarget
      const start = el.selectionStart
      const end = el.selectionEnd
      const next = code.slice(0, start) + '    ' + code.slice(end)
      setCode(next)
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 4
      })
    }
  }

  return (
    <div data-testid="code-challenge-panel" className="space-y-4">
      <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold uppercase text-indigo-700">
            <Code2 size={15} className="shrink-0" /> Практика кода · {payload.title}
          </span>
          {payload.solution_hint && (
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1"
            >
              <Lightbulb size={13} /> {showHint ? 'Скрыть подсказку' : 'Подсказка по коду'}
            </button>
          )}
        </div>
        <p className="text-sm font-bold text-slate-900">{payload.statement}</p>

        {payload.visible_tests && payload.visible_tests.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {payload.visible_tests.map((t, i) => (
              <span key={i} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono text-xs text-slate-700">
                {t.label}
              </span>
            ))}
          </div>
        )}

        {showHint && payload.solution_hint && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-mono text-amber-950 whitespace-pre-wrap">
            💡 {payload.solution_hint}
          </div>
        )}
      </div>

      {/* Редактор кода */}
      <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-sm">
        <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs text-slate-300">
          <span className="font-mono font-bold flex items-center gap-1.5">
            <Terminal size={13} className="text-emerald-400" /> solution.py (Python 3 · Pyodide)
          </span>
          <button
            type="button"
            disabled={disabled || running}
            onClick={() => {
              setCode(payload.starter_code || '')
              setRunRes(null)
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-white"
          >
            <RotateCcw size={12} /> Сбросить
          </button>
        </div>
        <textarea
          data-testid="python-code-editor"
          value={code}
          disabled={disabled}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          rows={7}
          className="w-full p-3.5 sm:p-4 bg-slate-950 text-emerald-100 font-mono text-base sm:text-sm leading-relaxed outline-none resize-y"
        />
        <div className="px-3.5 sm:px-4 py-2.5 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-[11px] text-slate-400">Tab = 4 пробела · Тесты запускаются в браузере</span>
          <button
            type="button"
            data-testid="run-code-tests-btn"
            disabled={disabled || running}
            onClick={handleRun}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <Play size={13} /> {loadingPy ? 'Запуск Python…' : 'Запустить тесты'}
          </button>
        </div>
      </div>

      {err && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">{err}</div>
      )}

      {/* Результаты тестов */}
      {runRes && (
        <div data-testid="code-test-results" className="space-y-2">
          <div
            className={`p-3 rounded-xl border text-xs font-extrabold flex items-center justify-between ${
              runRes.allPassed
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <span>
              {runRes.allPassed
                ? `✅ Все тесты пройдены (${runRes.passedCount}/${runRes.totalCount})! Можно нажать «Проверить».`
                : `❌ Пройдено ${runRes.passedCount}/${runRes.totalCount} тестов — исправьте код и запустите снова.`}
            </span>
          </div>

          {runRes.syntaxError && (
            <div className="space-y-1.5">
              <div className="p-3 rounded-xl bg-rose-950 text-rose-200 font-mono text-xs whitespace-pre-wrap">
                {runRes.syntaxError}
              </div>
              {explainPythonError(runRes.syntaxError) && (
                <div data-testid="friendly-py-error" className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
                  💡 Простыми словами: {explainPythonError(runRes.syntaxError)}
                </div>
              )}
            </div>
          )}

          {runRes.stdout && (
            <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 font-mono text-xs text-slate-700">
              <span className="font-bold text-slate-500">stdout:</span> {runRes.stdout}
            </div>
          )}

          <div className="grid gap-1.5">
            {runRes.results.map((r, i) => (
              <div
                key={i}
                className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                  r.passed ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-rose-50/70 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-start gap-1.5">
                  {r.passed ? (
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">{r.label}</div>
                    {!r.passed && (
                      <div className="space-y-1 mt-0.5">
                        <div className="font-mono text-[11px]">
                          Ожидалось: <b>{r.expected}</b> · Получено: <b>{r.actual}</b>
                        </div>
                        {explainPythonError(r.error, r.actual) && (
                          <div className="text-[11px] font-semibold text-amber-900">
                            💡 {explainPythonError(r.error, r.actual)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {!runRes.allPassed && failedRuns >= 2 && payload.solution_code && (
            <div className="pt-1 space-y-2">
              <button
                type="button"
                data-testid="show-solution-btn"
                onClick={() => setShowSolution((s) => !s)}
                className="text-xs font-extrabold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
              >
                <Eye size={14} /> {showSolution ? 'Скрыть готовый разбор' : 'Застряли? Показать готовый разбор решения'}
              </button>
              {showSolution && (
                <pre className="p-3.5 rounded-xl bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                  {payload.solution_code}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

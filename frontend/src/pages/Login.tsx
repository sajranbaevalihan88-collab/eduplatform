import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react'
import client, { clearLocalSession } from '../api/client'
import { useLang } from '../context/LangContext'
import { toast } from '../context/UIContext'

type AuthMode = 'login' | 'register' | 'code'
type CodeAction = 'login' | 'reset'

const KR_REGIONS = [
  'Бишкек',
  'Ош',
  'Чуйская область',
  'Ошская область',
  'Джалал-Абадская область',
  'Иссык-Кульская область',
  'Нарынская область',
  'Таласская область',
  'Баткенская область',
]

const L_DICT = {
  ru: {
    forgot_or_code: 'Забыли пароль? / Войти по коду',
    back_to_login: 'Вернуться ко входу по паролю',
    code_title: 'Вход или сброс пароля по коду',
    code_sub_step1: 'Введите почту — пришлём 6-значный код (действует 10 минут)',
    code_sub_step2: 'Введите 6-значный код из письма для',
    send_code: 'Отправить 6-значный код',
    sending: 'Отправляем…',
    resend_in: 'Повторно через',
    resend_now: 'Отправить код повторно',
    sec: 'с',
    change_email: 'Изменить email',
    tab_code_login: 'Войти по коду',
    tab_code_reset: 'Сбросить пароль',
    code_label: '6-значный код из письма (можно вставить Ctrl+V)',
    new_pass: 'Новый пароль (от 8 символов)',
    confirm_pass: 'Повторите новый пароль',
    btn_login_code: 'Войти по коду',
    btn_reset_pass: 'Сбросить пароль и войти',
    err_email_req: 'Укажите корректный адрес электронной почты',
    err_code_6: 'Введите все 6 цифр кода из письма',
    err_pass_min: 'Новый пароль должен быть не короче 8 символов',
    err_pass_match: 'Пароли не совпадают',
    code_sent_ok: 'Если аккаунт с этой почтой найден, код отправлен на почту.',
    reset_ok: 'Пароль обновлён — вы вошли в аккаунт!',
    login_code_ok: 'Вы успешно вошли по коду!',
    email_required_ph: 'Email (обязательно — для входа и сброса пароля)',
    opt_section: 'Учебный профиль (необязательно)',
    grade_ph: 'Класс (например 9А)',
    school_ph: 'Школа (например ШГ №1)',
    region_ph: 'Область / город',
    region_none: 'Область / город (необязательно)',
  },
  kg: {
    forgot_or_code: 'Сырсөздү унуттуңузбу? / Код менен кирүү',
    back_to_login: 'Сырсөз менен кирүүгө кайтуу',
    code_title: 'Код аркылуу кирүү же сырсөздү жаңылоо',
    code_sub_step1: 'Электрондук почтаңызды жазыңыз — 6 орундуу код жөнөтөбүз (10 мүнөт жарактуу)',
    code_sub_step2: 'Почтага келген 6 орундуу кодду киргизиңиз:',
    send_code: '6 орундуу код жөнөтүү',
    sending: 'Жөнөтүлүүдө…',
    resend_in: 'Кайра жөнөтүү:',
    resend_now: 'Кодду кайра жөнөтүү',
    sec: 'сек',
    change_email: 'Почтаны өзгөртүү',
    tab_code_login: 'Код менен кирүү',
    tab_code_reset: 'Сырсөздү жаңылоо',
    code_label: 'Каттагы 6 орундуу код (Ctrl+V менен чаптаса болот)',
    new_pass: 'Жаңы сырсөз (кеминде 8 белги)',
    confirm_pass: 'Жаңы сырсөздү кайталаңыз',
    btn_login_code: 'Код менен кирүү',
    btn_reset_pass: 'Сырсөздү жаңылап кирүү',
    err_email_req: 'Туура электрондук почта дарегин жазыңыз',
    err_code_6: 'Каттагы бардык 6 санды киргизиңиз',
    err_pass_min: 'Жаңы сырсөз кеминде 8 белгиден турушу керек',
    err_pass_match: 'Сырсөздөр дал келбейт',
    code_sent_ok: 'Бул почтага катталган аккаунт болсо, 6 орундуу код жөнөтүлдү.',
    reset_ok: 'Сырсөз жаңыланды — аккаунтка кирдиңиз!',
    login_code_ok: 'Код аркылуу ийгиликтүү кирдиңиз!',
    email_required_ph: 'Email (милдеттүү — кирүү жана сырсөздү калыбына келтирүү үчүн)',
    opt_section: 'Окуу профили (милдеттүү эмес)',
    grade_ph: 'Класс (мисалы 9А)',
    school_ph: 'Мектеп (мисалы №1 мектеп)',
    region_ph: 'Облус / шаар',
    region_none: 'Облус / шаар (милдеттүү эмес)',
  },
  en: {
    forgot_or_code: 'Forgot password? / Sign in with code',
    back_to_login: 'Back to password sign in',
    code_title: 'Sign in or reset password with code',
    code_sub_step1: 'Enter your email — we will send a 6-digit code (valid for 10 minutes)',
    code_sub_step2: 'Enter the 6-digit code sent to',
    send_code: 'Send 6-digit code',
    sending: 'Sending…',
    resend_in: 'Resend in',
    resend_now: 'Resend code',
    sec: 's',
    change_email: 'Change email',
    tab_code_login: 'Sign in with code',
    tab_code_reset: 'Reset password',
    code_label: '6-digit email code (paste with Ctrl+V supported)',
    new_pass: 'New password (min 8 characters)',
    confirm_pass: 'Confirm new password',
    btn_login_code: 'Sign in with code',
    btn_reset_pass: 'Reset password & sign in',
    err_email_req: 'Please enter a valid email address',
    err_code_6: 'Please enter all 6 digits of the code',
    err_pass_min: 'New password must be at least 8 characters',
    err_pass_match: 'Passwords do not match',
    code_sent_ok: 'If an account with this email exists, a 6-digit code has been sent.',
    reset_ok: 'Password updated — you are now signed in!',
    login_code_ok: 'Signed in with code!',
    email_required_ph: 'Email (required — for recovery & code sign-in)',
    opt_section: 'School profile (optional)',
    grade_ph: 'Grade (e.g. 9A)',
    school_ph: 'School name',
    region_ph: 'Region / city',
    region_none: 'Region / city (optional)',
  },
} as const

function extractError(err: any, fallback: string, serverDown: string): string {
  const data = err?.response?.data
  if (data) {
    if (typeof data === 'string') {
      return /<html|<!doctype|<body/i.test(data) ? serverDown : data
    }
    if (data.detail) return String(data.detail)
    if (data.error) return String(data.error)
    const parts: string[] = []
    for (const [k, v] of Object.entries(data)) {
      const arr = Array.isArray(v) ? v : [v]
      parts.push(`${k}: ${arr.join(', ')}`)
    }
    if (parts.length) return parts.join('\n')
    return JSON.stringify(data)
  }
  return err?.message || fallback
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Login() {
  const { t, lang } = useLang()
  const lt = L_DICT[lang] || L_DICT.ru
  const nav = useNavigate()

  const [mode, setMode] = useState<AuthMode>('login')
  const [form, setForm] = useState({
    username: '',
    password: '',
    email: '',
    role: 'student',
    grade: '',
    school_name: '',
    region: '',
  })
  const [error, setError] = useState<string>('')
  const [info, setInfo] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [showPass, setShowPass] = useState(false)

  // 2-step email code state
  const [codeStep, setCodeStep] = useState<1 | 2>(1)
  const [codeEmail, setCodeEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [codeAction, setCodeAction] = useState<CodeAction>('login')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPass, setShowNewPass] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const otpRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setInterval(() => {
      setCooldown(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [cooldown])

  const completeSession = async (access: string, refresh: string, userObj?: any) => {
    clearLocalSession()
    localStorage.setItem('access', access)
    localStorage.setItem('refresh', refresh)
    localStorage.setItem('token', access)
    let meData = userObj
    if (!meData) {
      const me = await client.get('/auth/me/', { headers: { Authorization: `Bearer ${access}` } })
      meData = me.data
    }
    localStorage.setItem('user', JSON.stringify(meData))
    window.dispatchEvent(new Event('auth-change'))
    nav(meData?.role === 'parent' ? '/children' : '/dashboard')
  }

  const submitLoginOrReg = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    setInfo('')
    const isReg = mode === 'register'
    if (form.username.trim().length < 3) {
      setError(t('login_err_login_min'))
      return
    }
    if (isReg && !EMAIL_RE.test(form.email.trim())) {
      setError(lt.err_email_req)
      return
    }
    if (form.password.length < 8) {
      setError(t('login_err_pass_min'))
      return
    }
    setBusy(true)
    try {
      if (isReg) {
        await client.post('/auth/register/', {
          username: form.username.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: 'student',
          grade: form.grade.trim(),
          school_name: form.school_name.trim(),
          region: form.region.trim(),
        })
        toast(t('login_reg_ok'), 'success')
        setInfo(t('login_reg_ok'))
        setMode('login')
        setError('')
      } else {
        const r = await client.post('/auth/jwt/create/', {
          username: form.username.trim(),
          password: form.password,
        })
        await completeSession(r.data.access, r.data.refresh)
      }
    } catch (err: any) {
      setError(extractError(err, t('error'), t('err_server_unavailable')))
    } finally {
      setBusy(false)
    }
  }

  const requestEmailCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (busy) return
    setError('')
    setInfo('')
    const cleaned = codeEmail.trim().toLowerCase()
    if (!EMAIL_RE.test(cleaned)) {
      setError(lt.err_email_req)
      return
    }
    setBusy(true)
    try {
      const r = await client.post('/auth/email-code/request/', {
        email: cleaned,
        purpose: codeAction,
      })
      setCodeEmail(cleaned)
      setCodeStep(2)
      setOtpDigits(['', '', '', '', '', ''])
      setCooldown(Number(r.data?.cooldown || 60))
      setInfo(r.data?.message || lt.code_sent_ok)
      window.setTimeout(() => otpRefs.current[0]?.focus(), 60)
    } catch (err: any) {
      const retry = err?.response?.data?.retry_after
      if (typeof retry === 'number' && retry > 0) setCooldown(retry)
      setError(extractError(err, t('error'), t('err_server_unavailable')))
    } finally {
      setBusy(false)
    }
  }

  const handleOtpChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, '')
    if (!digits) {
      setOtpDigits(prev => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }
    if (digits.length > 1) {
      // Вставка нескольких цифр (например, автоподстановка SMS/email на мобильном)
      setOtpDigits(prev => {
        const next = [...prev]
        for (let i = 0; i < digits.length && index + i < 6; i++) {
          next[index + i] = digits[i]
        }
        return next
      })
      const focusIdx = Math.min(5, index + digits.length)
      otpRefs.current[focusIdx]?.focus()
      return
    }
    setOtpDigits(prev => {
      const next = [...prev]
      next[index] = digits[0]
      return next
    })
    if (index < 5) otpRefs.current[index + 1]?.focus()
  }

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      e.preventDefault()
      setOtpDigits(prev => {
        const next = [...prev]
        next[index - 1] = ''
        return next
      })
      otpRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      otpRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault()
      otpRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text') || ''
    const digits = text.replace(/\D/g, '').slice(0, 6)
    if (!digits) return
    e.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < digits.length; i++) next[i] = digits[i]
    setOtpDigits(next)
    const focusIdx = Math.min(5, digits.length)
    otpRefs.current[focusIdx]?.focus()
  }

  const submitVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const codeStr = otpDigits.join('')
    if (codeStr.length !== 6) {
      setError(lt.err_code_6)
      return
    }
    if (codeAction === 'reset') {
      if (newPassword.length < 8) {
        setError(lt.err_pass_min)
        return
      }
      if (newPassword !== confirmPassword) {
        setError(lt.err_pass_match)
        return
      }
    }
    setBusy(true)
    try {
      const payload: Record<string, string> = {
        email: codeEmail.trim().toLowerCase(),
        code: codeStr,
        mode: codeAction,
      }
      if (codeAction === 'reset') payload.new_password = newPassword
      const r = await client.post('/auth/email-code/verify/', payload)
      toast(codeAction === 'reset' ? lt.reset_ok : lt.login_code_ok, 'success')
      await completeSession(r.data.access, r.data.refresh, r.data.user)
    } catch (err: any) {
      setError(extractError(err, t('error'), t('err_server_unavailable')))
    } finally {
      setBusy(false)
    }
  }

  const openCodeFlow = () => {
    setMode('code')
    setCodeStep(1)
    setError('')
    setInfo('')
    if (form.email && EMAIL_RE.test(form.email.trim())) {
      setCodeEmail(form.email.trim().toLowerCase())
    }
  }

  const inputCls =
    'w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none text-sm'

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white dark:bg-slate-800 dark:border-slate-700 rounded-2xl border p-5 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center gap-1 mb-1">
          <img src="/logo.svg" alt="EduPlatform" className="w-16 h-16 drop-shadow-md" />
          <div className="font-display font-bold text-lg dark:text-white">EduPlatform</div>
        </div>

        {mode === 'code' ? (
          <>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-center dark:text-white">
              {lt.code_title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
              {codeStep === 1 ? (
                lt.code_sub_step1
              ) : (
                <>
                  {lt.code_sub_step2}{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200 break-all">{codeEmail}</span>
                </>
              )}
            </p>

            {info && (
              <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{info}</span>
              </div>
            )}

            {codeStep === 1 ? (
              <form onSubmit={requestEmailCode} className="mt-5 space-y-3">
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    autoFocus
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    aria-label="Email"
                    value={codeEmail}
                    onChange={e => setCodeEmail(e.target.value)}
                    className={`${inputCls} pl-10`}
                    required
                  />
                </div>

                {error && (
                  <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || cooldown > 0}
                  className="w-full min-h-[48px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-60 flex items-center justify-center gap-2 transition text-sm"
                >
                  <Mail size={16} />
                  {busy
                    ? lt.sending
                    : cooldown > 0
                      ? `${lt.resend_in} ${cooldown} ${lt.sec}`
                      : lt.send_code}
                </button>
              </form>
            ) : (
              <form onSubmit={submitVerifyCode} className="mt-5 space-y-4">
                <div className="flex items-center justify-between text-xs gap-2">
                  <button
                    type="button"
                    onClick={() => { setCodeStep(1); setError(''); setInfo('') }}
                    className="text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium"
                  >
                    ← {lt.change_email}
                  </button>
                  <button
                    type="button"
                    disabled={busy || cooldown > 0}
                    onClick={() => requestEmailCode()}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 disabled:text-slate-400 dark:disabled:text-slate-500"
                  >
                    <RefreshCw size={12} />
                    {cooldown > 0 ? `${lt.resend_in} ${cooldown} ${lt.sec}` : lt.resend_now}
                  </button>
                </div>

                {/* 6-значный OTP инпут с поддержкой Ctrl+V */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2 text-center">
                    {lt.code_label}
                  </label>
                  <div className="grid grid-cols-6 gap-2" data-testid="otp-inputs">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={el => { otpRefs.current[idx] = el }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        aria-label={`Цифра ${idx + 1}`}
                        value={digit}
                        onChange={e => handleOtpChange(idx, e.target.value)}
                        onKeyDown={e => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        className="h-12 sm:h-14 w-full text-center font-mono text-xl sm:text-2xl font-extrabold rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/25 outline-none transition"
                      />
                    ))}
                  </div>
                </div>

                {/* Переключатель 2 действий: Войти по коду ИЛИ Сбросить пароль */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => { setCodeAction('login'); setError('') }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      codeAction === 'login'
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ShieldCheck size={14} /> {lt.tab_code_login}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCodeAction('reset'); setError('') }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      codeAction === 'reset'
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <KeyRound size={14} /> {lt.tab_code_reset}
                  </button>
                </div>

                {codeAction === 'reset' && (
                  <div className="space-y-2.5">
                    <div className="relative">
                      <input
                        type={showNewPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder={lt.new_pass}
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        className={`${inputCls} pr-11`}
                        minLength={8}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass(v => !v)}
                        aria-label={showNewPass ? t('login_hide_pass') : t('login_show_pass')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-700"
                      >
                        {showNewPass ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={lt.confirm_pass}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      className={inputCls}
                      minLength={8}
                      required
                    />
                  </div>
                )}

                {error && (
                  <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || otpDigits.join('').length !== 6}
                  className="w-full min-h-[48px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 flex items-center justify-center gap-2 transition text-sm"
                >
                  {busy
                    ? t('login_doing')
                    : codeAction === 'reset'
                      ? lt.btn_reset_pass
                      : lt.btn_login_code}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo('') }}
              className="w-full mt-4 text-sm text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft size={14} /> {lt.back_to_login}
            </button>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-display font-bold text-center dark:text-white">
              {mode === 'register' ? t('login_title_reg') : t('login')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
              {mode === 'register' ? t('login_sub_reg') : t('login_to_create')}
            </p>

            {info && (
              <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
                {info}
              </div>
            )}

            <form onSubmit={submitLoginOrReg} className="mt-6 space-y-3">
              <input
                placeholder={t('login_ph_user')}
                aria-label={t('login_ph_user')}
                autoComplete="username"
                autoCapitalize="none"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                className={inputCls}
                required
                minLength={3}
              />

              {mode === 'register' && (
                <input
                  type="email"
                  placeholder={lt.email_required_ph}
                  aria-label={t('login_ph_email')}
                  autoComplete="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  className={inputCls}
                  required
                />
              )}

              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder={t('login_ph_pass')}
                  aria-label={t('login_ph_pass')}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  className={`${inputCls} pr-11 tracking-wide`}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  aria-label={showPass ? t('login_hide_pass') : t('login_show_pass')}
                  aria-pressed={showPass}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2.5 min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 flex items-center justify-center"
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {mode === 'register' && (
                <>
                  <select
                    value={form.role}
                    onChange={e => setForm({ ...form, role: e.target.value })}
                    className={`${inputCls} dark:[color-scheme:dark]`}
                  >
                    <option value="student">{t('login_student')}</option>
                  </select>

                  <div className="pt-1 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {lt.opt_section}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        placeholder={lt.grade_ph}
                        aria-label={lt.grade_ph}
                        maxLength={16}
                        value={form.grade}
                        onChange={e => setForm({ ...form, grade: e.target.value })}
                        className={inputCls}
                      />
                      <select
                        aria-label={lt.region_ph}
                        value={form.region}
                        onChange={e => setForm({ ...form, region: e.target.value })}
                        className={`${inputCls} dark:[color-scheme:dark]`}
                      >
                        <option value="">{lt.region_none}</option>
                        {KR_REGIONS.map(r => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <input
                      placeholder={lt.school_ph}
                      aria-label={lt.school_ph}
                      maxLength={160}
                      value={form.school_name}
                      onChange={e => setForm({ ...form, school_name: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </>
              )}

              {error && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap">
                  {error}
                </div>
              )}

              <button
                disabled={busy}
                className="w-full min-h-[48px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-60 flex items-center justify-center gap-2 transition"
              >
                {busy ? (
                  <>
                    <span className="dot-typing inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />
                      <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />
                      <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />
                    </span>{' '}
                    {t('login_doing')}
                  </>
                ) : mode === 'register' ? (
                  t('login_btn_reg')
                ) : (
                  t('login_submit')
                )}
              </button>
            </form>

            {mode === 'login' && (
              <button
                type="button"
                onClick={openCodeFlow}
                className="w-full mt-3 py-2.5 min-h-[42px] rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/70 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 flex items-center justify-center gap-1.5 transition"
              >
                <KeyRound size={15} /> {lt.forgot_or_code}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'register' ? 'login' : 'register')
                setError('')
                setInfo('')
              }}
              className="w-full mt-3 text-sm text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
            >
              {mode === 'register' ? t('login_to_in') : t('login_to_reg')}
            </button>

            <div className="mt-6 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-slate-700 dark:text-emerald-200">
              {t('login_hint')}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

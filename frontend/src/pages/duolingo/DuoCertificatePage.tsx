import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Award, CheckCircle2, Printer, ShieldAlert, ArrowLeft } from 'lucide-react'
import client from '../../api/client'
import { useLang, type Lang } from '../../context/LangContext'

const TR: Record<Lang, {
  notFound: string
  invalidTitle: string
  toCourses: string
  verifying: string
  printPdf: string
  verifiedBadge: string
  certHeading: string
  completedTextBefore: string
  completedTextAfter: string
  examScore: string
  xpEarned: string
  levelLabel: string
  verifyId: string
}> = {
  ru: {
    notFound: 'Сертификат с таким кодом не найден',
    invalidTitle: 'Сертификат недействителен',
    toCourses: 'К курсам',
    verifying: 'Проверка сертификата…',
    printPdf: 'Печать / PDF',
    verifiedBadge: 'Подлинный сертификат EduPlatform',
    certHeading: 'Сертификат об окончании курса',
    completedTextBefore: 'успешно прошёл(а) интерактивный курс и подтвердил(а) знания на уровне ',
    completedTextAfter: ':',
    examScore: 'Экзамен',
    xpEarned: 'Набрано XP',
    levelLabel: 'Уровень',
    verifyId: 'ID верификации',
  },
  kg: {
    notFound: 'Мындай коддогу сертификат табылган жок',
    invalidTitle: 'Сертификат жараксыз',
    toCourses: 'Курстарга кайтуу',
    verifying: 'Сертификат текшерилүүдө…',
    printPdf: 'Басып чыгаруу / PDF',
    verifiedBadge: 'EduPlatform анык сертификаты',
    certHeading: 'Курсту аяктагандыгы жөнүндө сертификат',
    completedTextBefore: 'интерактивдүү курсту ийгиликтүү аяктап, төмөнкү деңгээлде билимин тастыктады: ',
    completedTextAfter: '',
    examScore: 'Сынак',
    xpEarned: 'Топтолгон XP',
    levelLabel: 'Деңгээл',
    verifyId: 'Текшерүү ID коду',
  },
  en: {
    notFound: 'Certificate with this verification code was not found',
    invalidTitle: 'Invalid Certificate',
    toCourses: 'Back to courses',
    verifying: 'Verifying certificate…',
    printPdf: 'Print / PDF',
    verifiedBadge: 'Verified EduPlatform Certificate',
    certHeading: 'Certificate of Course Completion',
    completedTextBefore: 'successfully completed the interactive course and verified proficiency at level ',
    completedTextAfter: ':',
    examScore: 'Exam',
    xpEarned: 'Total XP',
    levelLabel: 'Level',
    verifyId: 'Verification ID',
  },
}

export default function DuoCertificatePage() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru
  const { code } = useParams()
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code) return
    setError('')
    client
      .get(`/duo/certificates/verify/${code}/`)
      .then((r) => setData(r.data))
      .catch(() => setError(tr.notFound))
  }, [code, tr.notFound])

  if (error) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-4">
        <div className="p-6 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <ShieldAlert size={28} />
          <div>
            <div className="font-extrabold">{tr.invalidTitle}</div>
            <div className="text-xs">{error}</div>
          </div>
        </div>
        <Link to="/duo-courses" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-600">
          <ArrowLeft size={16} /> {tr.toCourses}
        </Link>
      </div>
    )
  }

  if (!data) return <div className="max-w-xl mx-auto p-6 text-sm text-slate-500 dark:text-slate-400">{tr.verifying}</div>

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link to="/duo-courses" className="inline-flex items-center gap-1 text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600">
          <ArrowLeft size={16} /> {tr.toCourses}
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Printer size={15} /> {tr.printPdf}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border-4 border-amber-400 p-5 sm:p-12 shadow-lg text-center space-y-4 sm:space-y-5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
          <CheckCircle2 size={14} /> {tr.verifiedBadge}
        </div>
        <Award size={48} className="mx-auto text-amber-500 sm:w-14 sm:h-14" />
        <div className="text-[11px] sm:text-xs uppercase tracking-widest text-slate-400 font-bold">{tr.certHeading}</div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white break-words">{data.learner_name}</h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          {tr.completedTextBefore}<b>{data.level_achieved}</b>{tr.completedTextAfter}
        </p>
        <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 break-words">{data.course_title}</div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-md mx-auto pt-2 text-xs">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
            <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">{data.final_score}%</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr.examScore}</div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
            <div className="text-sm sm:text-lg font-extrabold text-amber-600 dark:text-amber-400">{data.total_xp} XP</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr.xpEarned}</div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border dark:border-slate-700">
            <div className="text-sm font-extrabold text-indigo-700 dark:text-indigo-400">{data.level_achieved}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr.levelLabel}</div>
          </div>
        </div>
        <div className="pt-4 border-t dark:border-slate-800 text-[11px] sm:text-xs text-slate-400 font-mono break-all">
          {tr.verifyId}: {data.verification_code}
        </div>
      </div>
    </div>
  )
}

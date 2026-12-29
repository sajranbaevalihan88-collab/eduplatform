import { useLang } from '../../context/LangContext'
import client from '../../api/client'
import { toast } from '../../context/UIContext'

export type KLang = 'ru' | 'kg' | 'en'

const KDICT: Record<KLang, Record<string, string>> = {
  ru: {
    title: 'Э-Күндөлүк',
    subtitle: 'Электронный журнал, расписание, четвертные оценки и аналитика КР',
    tab_journal: 'Журнал и расписание',
    tab_quarters: 'Четверти и экзамены',
    tab_analytics: 'Четвертной отчёт',
    tab_homeroom: 'Мой класс',
    tab_bop: 'Учебники и объявления',
    today_hub: 'Сводка на сегодня',
    today_lessons: 'Уроки сегодня',
    no_today_lessons: 'На сегодня уроков в расписании нет',
    open_in_journal: 'Открыть в журнале',
    open_btn: 'Открыть',
    lessons_cnt: 'Уроков',
    students_short: 'уч.',
    room_short: 'каб.',
    q_short: 'ч.',
    lesson_short: 'у.',
    alerts_low_grades: 'Мало оценок (<3)',
    unfilled_topics: 'Без темы',
    unfilled_hw: 'Без ДЗ',
    absences_7d: 'Пропуски (7д)',
    year: 'Учебный год',
    quarter: 'Четверть',
    q1: 'I четверть',
    q2: 'II четверть',
    q3: 'III четверть',
    q4: 'IV четверть',
    annual: 'Годовая',
    transfer_exam: 'Переводной экз.',
    state_exam: 'Гос. экзамен',
    final: 'Аттестат (Итог)',
    classroom: 'Класс',
    subject: 'Предмет',
    all_students: 'Весь класс',
    sub_grid: 'Электронный журнал',
    sub_schedule: 'Расписание недели',
    new_lesson: 'Новый урок',
    gen_lessons: 'Заполнить даты',
    topics_list: 'Темы и ДЗ',
    export_excel: 'Excel',
    print: 'Печать',
    stamp_mode: 'Быстрые оценки',
    stamp_hint: 'Выберите оценку ниже и кликайте по клеткам — ставится в 1 клик',
    inline_hint: 'Клик по клетке — оценка/пропуск · Клик по дате сверху — тема и ДЗ урока',
    col_student: 'Ученик',
    col_count: 'Оц.',
    col_avg: 'Средний балл',
    col_forecast: 'Прогноз',
    col_quarter: 'Четверть',
    weighted_sum_col: 'Баллы / Вес',
    grade_label: 'Оценка',
    help_btn: 'Как пользоваться',
    more_tools: 'Ещё',
    need_min_3: 'Нужно мин. 3 оценки для аттестации за четверть',
    att_absent: 'НБ',
    att_late: 'Опоз',
    att_sick: 'Бол',
    att_excused: 'Уваж',
    att_absent_full: 'Не был (НБ)',
    att_late_full: 'Опоздал',
    att_sick_full: 'Болезнь',
    att_excused_full: 'Уважительная',
    clear: 'Очистить',
    second_grade: '+ 2-я оценка (5/4)',
    comment_ph: 'Комментарий ученику / родителю…',
    lesson_details: 'Тема урока и домашнее задание',
    ktp_pick: 'Готовая тема из программы КР',
    ktp_none: '— Выбрать тему из программы КР —',
    none_opt: '— Нет —',
    topic_label: 'Тема урока',
    topic_ph: 'Введите тему урока…',
    hw_label: 'Домашнее задание',
    hw_ph: 'Параграф, упражнения или ссылка на задание…',
    hw_due: 'Сдать до',
    work_type_label: 'Тип работы',
    weight_label: 'Вес',
    attach_lesson: 'Прикрепить урок EduPlatform',
    attach_test: 'Прикрепить тест EduPlatform',
    sync_test: 'Импорт оценок из теста',
    import_btn: 'Импорт',
    save: 'Сохранить',
    delete: 'Удалить',
    cancel: 'Отмена',
    close: 'Закрыть',
    retry: 'Повторить',
    load_error: 'Не удалось загрузить данные. Попробуйте ещё раз.',
    export_error: 'Ошибка экспорта',
    prev_week: 'Пред. неделя',
    today: 'Сегодня',
    next_week: 'След. неделя',
    auto_fill_q: 'Выставить всем по формуле',
    vacant_mode: 'Замещение (без учителя)',
    force_low: 'Учитывать при <3 оценок',
    achievement: 'Успеваемость (Жетишкендик)',
    grading_pct: 'Процент оценивания',
    attendance_rep: 'Посещаемость',
    quality_pct: '% качества',
    passing_pct: '% успеваемости',
    sou_pct: '% СОУ',
    totals: 'ИТОГО',
    tabel: 'Табель класса',
    subgroups: 'Подгруппы',
    characterizations: 'Характеристики',
    bop_catalog: 'Учебники и программы КР',
    notices: 'Уведомления',
    seed_bop: 'Загрузить учебники КР',
    diary_schedule: 'Расписание и ДЗ',
    diary_marks: 'Текущие оценки',
    diary_tabel: 'Четвертной табель',
    diary_attendance: 'Посещаемость',
    diary_notices: 'Уведомления',
    no_classes: 'Пока нет классов. Создайте класс в разделе «Классы», чтобы вести Э-Күндөлүк.',
  },
  kg: {
    title: 'Э-Күндөлүк',
    subtitle: 'Электрондук журнал, сабак расписаниеси, чейректик баалар жана аналитика',
    tab_journal: 'Журнал жана расписание',
    tab_quarters: 'Чейрек жана экзамен',
    tab_analytics: 'Чейрек отчёт',
    tab_homeroom: 'Менин классым',
    tab_bop: 'Окуу китептери',
    today_hub: 'Бүгүнкү кыскача маалымат',
    today_lessons: 'Бүгүнкү сабактар',
    no_today_lessons: 'Бүгүн расписаниеде сабактар жок',
    open_in_journal: 'Журналда ачуу',
    open_btn: 'Ачуу',
    lessons_cnt: 'Сабактар',
    students_short: 'окуучу',
    room_short: 'каб.',
    q_short: 'ч.',
    lesson_short: 'с.',
    alerts_low_grades: 'Баасы аз (<3)',
    unfilled_topics: 'Темасыз',
    unfilled_hw: 'Тапшырмасыз',
    absences_7d: 'Катышпоо (7к)',
    year: 'Окуу жылы',
    quarter: 'Чейрек',
    q1: 'I чейрек',
    q2: 'II чейрек',
    q3: 'III чейрек',
    q4: 'IV чейрек',
    annual: 'Жылдык баа',
    transfer_exam: 'Көчүрүү экзамен',
    state_exam: 'Мам. экзамен',
    final: 'Аттестат (Жыйынтык)',
    classroom: 'Класс',
    subject: 'Предмет',
    all_students: 'Бүт класс',
    sub_grid: 'Электрондук журнал',
    sub_schedule: 'Жумалык расписание',
    new_lesson: 'Жаңы сабак',
    gen_lessons: 'Күндөрдү толтуруу',
    topics_list: 'Темалар жана ҮТ',
    export_excel: 'Excel',
    print: 'Басып чыгаруу',
    stamp_mode: 'Ыкчам баа коюу',
    stamp_hint: 'Бааны тандап, уячаларды басыңыз — дароо коюлат',
    inline_hint: 'Уячаны басып баа, кош баа 5/4, катышпоо же комментарий коюңуз',
    col_student: 'Окуучу',
    col_count: 'Саны',
    col_avg: 'Орточо баа',
    col_forecast: 'Божомол',
    col_quarter: 'Чейрек',
    weighted_sum_col: 'Балл / Салмак',
    grade_label: 'Баа',
    help_btn: 'Жардам',
    more_tools: 'Дагы',
    need_min_3: 'Чейрек баасын коюу үчүн кеминде 3 баа керек',
    att_absent: 'Кж',
    att_late: 'Кеч',
    att_sick: 'Оору',
    att_excused: 'Инф',
    att_absent_full: 'Келген жок (Кж)',
    att_late_full: 'Кечикти (Кеч)',
    att_sick_full: 'Ооруп калды',
    att_excused_full: 'Себептүү (Инф)',
    clear: 'Тазалоо',
    second_grade: '+ 2-баа (5/4)',
    comment_ph: 'Окуучуга / ата-энеге комментарий…',
    lesson_details: 'Сабак: тема, КТП жана үй тапшырмасы',
    ktp_pick: 'КТПдан тема тандоо',
    ktp_none: '— КТП программасынан тема тандоо —',
    none_opt: '— Жок —',
    topic_label: 'Сабактын темасы',
    topic_ph: 'Сабактын темасын жазыңыз…',
    hw_label: 'Үй тапшырмасы',
    hw_ph: 'Параграф, көнүгүүлөр же шилтеме…',
    hw_due: 'Тапшыруу мөөнөтү',
    work_type_label: 'Иш түрү',
    weight_label: 'Салмагы',
    attach_lesson: 'EduPlatform сабагын тиркөө',
    attach_test: 'EduPlatform тестин тиркөө',
    sync_test: 'Тесттен бааларды алуу',
    import_btn: 'Импорт',
    save: 'Сактоо',
    delete: 'Өчүрүү',
    cancel: 'Жокко чыгаруу',
    close: 'Жабуу',
    retry: 'Кайталоо',
    load_error: 'Маалымат жүктөлгөн жок. Кайра аракет кылыңыз.',
    export_error: 'Экспорт катасы',
    prev_week: 'Мурунку жума',
    today: 'Бүгүн',
    next_week: 'Кийинки жума',
    auto_fill_q: 'Формула боюнча коюу',
    vacant_mode: '«Вакант» режими',
    force_low: '<3 баасы барларды кошуу',
    achievement: 'Жетишкендик',
    grading_pct: 'Баалоо пайызы',
    attendance_rep: 'Катышуу',
    quality_pct: '% сапат',
    passing_pct: '% жет.',
    sou_pct: '% СОУ',
    totals: 'ЖАЛПЫ',
    tabel: 'Класстын табели',
    subgroups: 'Класстын подгруппасы',
    characterizations: 'Мүнөздөмө',
    bop_catalog: 'БОП жана окуу китептери',
    notices: 'Эскертмелер',
    seed_bop: 'КР китептерин жүктөө',
    diary_schedule: 'Расписание жана ҮТ',
    diary_marks: 'Күнүмдүк баалар',
    diary_tabel: 'Чейрек баалары',
    diary_attendance: 'Катышуу',
    diary_notices: 'Эскертмелер',
    no_classes: 'Азырынча класстар жок. «Класстар» бөлүмүнөн класс түзүңүз.',
  },
  en: {
    title: 'E-Kundoluk',
    subtitle: 'Electronic journal, timetable, quarter grading & KR school analytics',
    tab_journal: 'Journal & Schedule',
    tab_quarters: 'Quarters & Exams',
    tab_analytics: 'Quarter Reports',
    tab_homeroom: 'My Class',
    tab_bop: 'Curriculum & Notices',
    today_hub: 'Today Overview',
    today_lessons: "Today's Lessons",
    no_today_lessons: 'No scheduled lessons today',
    open_in_journal: 'Open in journal',
    open_btn: 'Open',
    lessons_cnt: 'Lessons',
    students_short: 'st.',
    room_short: 'rm.',
    q_short: 'Q',
    lesson_short: 'L',
    alerts_low_grades: 'Low grades (<3)',
    unfilled_topics: 'Missing topic',
    unfilled_hw: 'Missing HW',
    absences_7d: 'Absences (7d)',
    year: 'Academic year',
    quarter: 'Quarter',
    q1: 'Quarter I',
    q2: 'Quarter II',
    q3: 'Quarter III',
    q4: 'Quarter IV',
    annual: 'Annual',
    transfer_exam: 'Transfer Exam',
    state_exam: 'State Exam',
    final: 'Final (Transcript)',
    classroom: 'Class',
    subject: 'Subject',
    all_students: 'Whole class',
    sub_grid: 'Electronic Journal',
    sub_schedule: 'Weekly Schedule',
    new_lesson: 'New Lesson',
    gen_lessons: 'Generate Dates',
    topics_list: 'Topics & HW',
    export_excel: 'Excel',
    print: 'Print',
    stamp_mode: 'Quick Stamp',
    stamp_hint: 'Pick a stamp and click cells to grade in one tap',
    inline_hint: 'Click any cell for grade, dual 5/4, attendance or comment',
    col_student: 'Student',
    col_count: 'Cnt',
    col_avg: 'Average',
    col_forecast: 'Est.',
    col_quarter: 'Quarter',
    weighted_sum_col: 'Points / Wt',
    grade_label: 'Grade',
    help_btn: 'How it works',
    more_tools: 'More',
    need_min_3: 'Minimum 3 grades required for quarter grade',
    att_absent: 'Abs',
    att_late: 'Late',
    att_sick: 'Sick',
    att_excused: 'Exc',
    att_absent_full: 'Absent',
    att_late_full: 'Late',
    att_sick_full: 'Sick',
    att_excused_full: 'Excused',
    clear: 'Clear',
    second_grade: '+ 2nd grade (5/4)',
    comment_ph: 'Comment for student / parent…',
    lesson_details: 'Lesson: Topic, Curriculum & Homework',
    ktp_pick: 'Pick topic from KR curriculum',
    ktp_none: '— Pick a curriculum topic —',
    none_opt: '— None —',
    topic_label: 'Lesson topic',
    topic_ph: 'Enter lesson topic…',
    hw_label: 'Homework',
    hw_ph: 'Paragraph, exercises, or assignment link…',
    hw_due: 'Due date',
    work_type_label: 'Work type',
    weight_label: 'Weight',
    attach_lesson: 'Attach EduPlatform Lesson',
    attach_test: 'Attach EduPlatform Quiz',
    sync_test: 'Import grades from Quiz',
    import_btn: 'Import',
    save: 'Save',
    delete: 'Delete',
    cancel: 'Cancel',
    close: 'Close',
    retry: 'Retry',
    load_error: 'Failed to load data. Please try again.',
    export_error: 'Export failed',
    prev_week: 'Prev week',
    today: 'Today',
    next_week: 'Next week',
    auto_fill_q: 'Auto-fill by formula',
    vacant_mode: 'Vacant teacher mode',
    force_low: 'Include students with <3 grades',
    achievement: 'Academic Quality',
    grading_pct: 'Grading Completion %',
    attendance_rep: 'Attendance %',
    quality_pct: 'Quality %',
    passing_pct: 'Passing %',
    sou_pct: 'SOU %',
    totals: 'TOTAL',
    tabel: 'Class Report Card',
    subgroups: 'Subgroups',
    characterizations: 'Characterizations',
    bop_catalog: 'Curriculum & Textbooks',
    notices: 'Notices',
    seed_bop: 'Load KR Textbooks',
    diary_schedule: 'Schedule & HW',
    diary_marks: 'Daily Marks',
    diary_tabel: 'Quarter Report',
    diary_attendance: 'Attendance',
    diary_notices: 'Notices',
    no_classes: 'No classes yet. Create a class in Classes first.',
  },
}

export function useKT() {
  const { lang } = useLang()
  const kLang: KLang = lang === 'kg' ? 'kg' : lang === 'en' ? 'en' : 'ru'
  const kt = (key: string) => KDICT[kLang][key] || KDICT.ru[key] || key
  return { kt, lang: kLang }
}

export const MONTHS_BY_LANG: Record<KLang, string[]> = {
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  kg: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}
export const WEEKDAYS_SHORT: Record<KLang, string[]> = {
  ru: ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  kg: ['', 'Дүй', 'Шей', 'Шар', 'Бей', 'Жум', 'Ише', 'Жек'],
  en: ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
}
export const WEEKDAYS_FULL: Record<KLang, string[]> = {
  ru: ['', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'],
  kg: ['', 'Дүйшөмбү', 'Шейшемби', 'Шаршемби', 'Бейшемби', 'Жума', 'Ишемби', 'Жекшемби'],
  en: ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
}

export function safeHttpUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null
  try {
    const u = new URL(raw.trim())
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.toString() : null
  } catch {
    return null
  }
}

export function extractApiError(e: any, fallback: string): string {
  const d = e?.response?.data
  if (!d) return fallback
  if (typeof d === 'string') return d
  if (typeof d.detail === 'string') return d.detail
  if (typeof d.error === 'string') return d.error
  for (const v of Object.values(d)) {
    if (Array.isArray(v) && v.length && typeof v[0] === 'string') return v[0]
    if (typeof v === 'string' && v.trim()) return v
  }
  return fallback
}

export function isCanceledErr(e: any): boolean {
  return e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError' || e?.name === 'AbortError'
}

export function gradePillClass(g?: number | string | null): string {
  const s = String(g ?? '').toLowerCase()
  if (s === '5') return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700'
  if (s === '4') return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700'
  if (s === '3') return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700'
  if (s === '2' || s === '1') return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-900/50 dark:text-rose-200 dark:border-rose-700'
  if (s === 'osv' || s === 'осв') return 'bg-violet-100 text-violet-700 border-violet-300 dark:bg-violet-900/40 dark:text-violet-300 dark:border-violet-700'
  if (s === 'ns' || s === 'нс' || s === 'no' || s === 'н/о') return 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600'
  return 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700'
}

export function attendanceBadgeClass(att?: string): string {
  if (att === 'absent') return 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-900/50 dark:text-rose-200 dark:border-rose-700'
  if (att === 'late') return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700'
  if (att === 'sick') return 'bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-900/50 dark:text-cyan-200 dark:border-cyan-700'
  if (att === 'excused') return 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600'
  return ''
}

export function attendanceLabel(att?: string, lang: KLang = 'ru'): string {
  const map: Record<string, [string, string, string]> = {
    absent: ['НБ (не был)', 'Кж (келген жок)', 'Absent'],
    late: ['Опоздал', 'Кечикти', 'Late'],
    sick: ['Болезнь', 'Оору', 'Sick'],
    excused: ['Уважительная', 'Себептүү', 'Excused'],
  }
  const idx = lang === 'kg' ? 1 : lang === 'en' ? 2 : 0
  return (att && map[att]) ? map[att][idx] : (att || '')
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return ''
  const parts = iso.slice(0, 10).split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}.${parts[1]}`
}

export function workTypeShort(wt: string, lang: KLang): string {
  const map: Record<string, [string, string, string]> = {
    regular: ['', '', ''],
    control: ['КР', 'ТИ', 'CW'],
    practical: ['ПР', 'ПИ', 'PR'],
    test: ['Тест', 'Тест', 'Quiz'],
    written: ['Письм', 'ЖИ', 'Wr'],
    lab: ['Лаб', 'ЛИ', 'Lab'],
  }
  const idx = lang === 'kg' ? 1 : lang === 'en' ? 2 : 0
  return (map[wt] || ['', '', ''])[idx]
}

export function workTypeLabel(wt: string, lang: KLang): string {
  const map: Record<string, [string, string, string]> = {
    regular: ['Оценка', 'Баа', 'Regular'],
    control: ['Контрольная', 'Текшерүү иши', 'Control'],
    practical: ['Практическая', 'Практикалык иш', 'Practical'],
    test: ['Тест', 'Тест', 'Test'],
    written: ['Письменная', 'Жазуу иши', 'Written'],
    lab: ['Лабораторная', 'Лабораториялык иш', 'Lab'],
  }
  const idx = lang === 'kg' ? 1 : lang === 'en' ? 2 : 0
  return (map[wt] || [wt, wt, wt])[idx]
}

export async function downloadKundolukCsv(
  params: Record<string, string | number | undefined>,
  filename: string,
  errLabel = 'Ошибка экспорта',
) {
  try {
    const clean: Record<string, string> = {}
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') clean[k] = String(v)
    })
    const res = await client.get('/kundoluk/export_csv/', { params: clean, responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  } catch (e: any) {
    toast(extractApiError(e, errLabel), 'error')
  }
}

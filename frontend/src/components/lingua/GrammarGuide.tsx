import { useState } from 'react'
import { CheckCircle2, XCircle, BookOpenCheck, Sparkles } from 'lucide-react'

type SectionId = 'letters' | 'harmony' | 'cases' | 'polite' | 'essay'

export default function GrammarGuide() {
  const [sec, setSec] = useState<SectionId>('letters')

  return (
    <div className="space-y-4">
      {/* Переключатель тем грамматики */}
      <div className="flex flex-wrap gap-2">
        {([
          ['letters', 'Ө, Ү, Ң — как писать и говорить'],
          ['harmony', 'Сингармонизм (Үндөштүк)'],
          ['cases', '6 падежей (Жөндөмөлөр)'],
          ['polite', 'Вежливая речь (Сиз)'],
          ['essay', 'Как писать эссе на B2–C1'],
        ] as [SectionId, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSec(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              sec === id
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. БУКВЫ Ө, Ү, Ң — ВИЗУАЛЬНАЯ СХЕМА АРТИКУЛЯЦИИ И ПРАВОПИСАНИЯ */}
      {sec === 'letters' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpenCheck size={18} className="text-emerald-600" /> Визуальная схема: Ө vs О · Ү vs У · Ң vs Н
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              В кыргызском языке <b>Ө, Ү, Ң</b> меняют смысл слова. Писать вместо них <i>о, у, н</i> — грубая орфографическая ошибка.
            </p>

            {/* Наглядная SVG-схема положения языка и губ */}
            <svg viewBox="0 0 560 220" className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700" role="img" aria-label="Схема артикуляции звуков Ө, Ү, Ң">
              {/* Заголовки колонок */}
              <rect x="12" y="12" width="170" height="196" rx="14" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.5" />
              <rect x="195" y="12" width="170" height="196" rx="14" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.5" />
              <rect x="378" y="12" width="170" height="196" rx="14" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.5" />

              {/* Карточка Ө */}
              <text x="97" y="42" textAnchor="middle" fontSize="22" fontWeight="800" fill="#065f46">Ө ө [ø]</text>
              <circle cx="97" cy="94" r="24" fill="none" stroke="#059669" strokeWidth="4" />
              <ellipse cx="97" cy="94" rx="11" ry="13" fill="#10b981" opacity="0.25" />
              <path d="M 62 128 Q 97 110 132 128" fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
              <polygon points="124,122 135,129 122,133" fill="#059669" />
              <text x="97" y="152" textAnchor="middle" fontSize="11" fontWeight="700" fill="#064e3b">Губы: «О» · Язык: вперёд</text>
              <text x="97" y="172" textAnchor="middle" fontSize="11" fill="#047857">он (10) ≠ өн (росток)</text>
              <text x="97" y="190" textAnchor="middle" fontSize="11" fill="#047857">көл (озеро) · сөз (слово)</text>

              {/* Карточка Ү */}
              <text x="280" y="42" textAnchor="middle" fontSize="22" fontWeight="800" fill="#1e40af">Ү ү [y]</text>
              <circle cx="280" cy="94" r="17" fill="none" stroke="#2563eb" strokeWidth="4" />
              <circle cx="280" cy="94" r="7" fill="#3b82f6" opacity="0.3" />
              <path d="M 245 128 Q 280 106 315 128" fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
              <polygon points="307,122 318,129 305,133" fill="#2563eb" />
              <text x="280" y="152" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e3a8a">Губы: узко «У» · Язык: «И»</text>
              <text x="280" y="172" textAnchor="middle" fontSize="11" fill="#1d4ed8">уу (яд) ≠ үү (звук)</text>
              <text x="280" y="190" textAnchor="middle" fontSize="11" fill="#1d4ed8">күн (день) · үн (голос)</text>

              {/* Карточка Ң */}
              <text x="463" y="42" textAnchor="middle" fontSize="22" fontWeight="800" fill="#92400e">Ң ң [ŋ]</text>
              <path d="M 432 108 Q 463 72 494 108" fill="none" stroke="#d97706" strokeWidth="3.5" />
              <path d="M 463 82 L 463 62" stroke="#d97706" strokeWidth="2.5" strokeDasharray="3 2" />
              <circle cx="463" cy="60" r="4" fill="#d97706" />
              <text x="463" y="128" textAnchor="middle" fontSize="10" fontWeight="700" fill="#b45309">Воздух через нос (корень языка)</text>
              <text x="463" y="152" textAnchor="middle" fontSize="11" fontWeight="700" fill="#78350f">Как англ. -ng (song)</text>
              <text x="463" y="172" textAnchor="middle" fontSize="11" fill="#92400e">тан (отрицай) ≠ таң (рассвет)</text>
              <text x="463" y="190" textAnchor="middle" fontSize="11" fill="#92400e">жаңы (новый) · чоң (большой)</text>
            </svg>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Типичные ошибки в письме и как писать правильно</h3>
            <div className="space-y-2 text-xs">
              {[
                { bad: 'келге бардык (неверно)', good: 'көлгө бардык (поехали на озеро)', why: 'После «ө» ставится мягкий губной аффикс «-гө»' },
                { bad: 'жаны китеп (неверно)', good: 'жаңы китеп (новая книга)', why: '«жаны» = его душа / рядом; «жаңы» = новый' },
                { bad: 'кун сайын (неверно)', good: 'күн сайын (каждый день)', why: '«күн» (день/солнце) всегда через мягкое «ү»' },
                { bad: 'кэрэк / бэриниз (неверно)', good: 'керек / бериңиз (нужно / дайте)', why: 'После согласной пишется «е», а не «э»; в «Сиз» всегда «ң»' },
                { bad: 'алма, жана алмурут (неверно)', good: 'алма жана алмурут (яблоко и груша)', why: 'Перед одиночным союзом «жана» запятая не ставится' },
              ].map((row, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold line-through">
                      <XCircle size={13} /> {row.bad}
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                      <CheckCircle2 size={13} /> {row.good}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.why}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. СИНГАРМОНИЗМ — МАТРИЦА 2×2 */}
      {sec === 'harmony' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Закон сингармонизма (Үндөштүк закону) — схема выбора аффикса
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Смотри на <b>последнюю гласную корня</b> — она диктует гласную в окончании (аффиксе):
          </p>

          <svg viewBox="0 0 600 185" className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700" role="img" aria-label="Матрица сингармонизма кыргызского языка">
            <rect x="14" y="14" width="280" height="72" rx="12" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.5" />
            <text x="28" y="36" fontSize="13" fontWeight="800" fill="#92400e">1. Твёрдые негубные: А, Ы</text>
            <text x="28" y="56" fontSize="11" fill="#78350f">Аффикс на -а / -ы: -лар, -да, -га, -дан</text>
            <text x="28" y="74" fontSize="11" fontWeight="700" fill="#b45309">Пример: ата → аталар, айыл → айылда</text>

            <rect x="306" y="14" width="280" height="72" rx="12" fill="#ffedd5" stroke="#ea580c" strokeWidth="1.5" />
            <text x="320" y="36" fontSize="13" fontWeight="800" fill="#9a3412">2. Твёрдые губные: О, У</text>
            <text x="320" y="56" fontSize="11" fill="#7c2d12">После О → -о (-лор, -до); после У → -а / -у</text>
            <text x="320" y="74" fontSize="11" fontWeight="700" fill="#c2410c">Пример: тоо → тоолор, окуу → окуучу</text>

            <rect x="14" y="98" width="280" height="72" rx="12" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.5" />
            <text x="28" y="120" fontSize="13" fontWeight="800" fill="#065f46">3. Мягкие негубные: Э, Е, И</text>
            <text x="28" y="140" fontSize="11" fill="#064e3b">Аффикс на -е / -и: -лер, -де, -ге, -ден</text>
            <text x="28" y="158" fontSize="11" fontWeight="700" fill="#047857">Пример: мектеп → мектепте, китеп → китептер</text>

            <rect x="306" y="98" width="280" height="72" rx="12" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.5" />
            <text x="320" y="120" fontSize="13" fontWeight="800" fill="#1e40af">4. Мягкие губные: Ө, Ү</text>
            <text x="320" y="140" fontSize="11" fill="#1e3a8a">Аффикс на -ө / -ү: -лөр, -дө, -гө, -дөн</text>
            <text x="320" y="158" fontSize="11" fontWeight="700" fill="#1d4ed8">Пример: көл → көлдө, күн → күндөр, үй → үйдө</text>
          </svg>
        </div>
      )}

      {/* 3. 6 ПАДЕЖЕЙ */}
      {sec === 'cases' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 overflow-x-auto">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">6 падежей кыргызского языка (Жөндөмөлөр)</h2>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b dark:border-slate-700 text-slate-500">
                <th className="py-2 pr-3">Падеж</th>
                <th className="py-2 pr-3">Вопросы</th>
                <th className="py-2 pr-3">Окончания</th>
                <th className="py-2">Пример в предложении</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-slate-800">
              {[
                ['Атооч (Именительный)', 'Ким? Эмне?', '— (основа)', 'Мектеп чоң. (Школа большая.)'],
                ['Илик (Родительный)', 'Кимдин? Эмненин?', '-нын/-дын/-тын (+ гармония)', 'Мектептин китепканасы. (Библиотека школы.)'],
                ['Барыш (Дательный)', 'Кимге? Кайда?', '-га/-ге/-го/-гө, -ка/-ке/-ко/-кө', 'Мен мектепке барам. (Я иду в школу.)'],
                ['Табыш (Винительный)', 'Кимди? Эмнени?', '-ны/-ды/-ты (+ гармония)', 'Китепти окудум. (Я прочитал книгу.)'],
                ['Жатыш (Местный)', 'Кимде? Кайда?', '-да/-де/-до/-дө, -та/-те/-то/-тө', 'Биз Бишкекте жашайбыз. (Мы живём в Бишкеке.)'],
                ['Чыгыш (Исходный)', 'Кимден? Кайдан?', '-дан/-ден/-дон/-дөн, -тан/-тен...', 'Оштон келдим. (Я приехал из Оша.)'],
              ].map(([name, q, end, ex], i) => (
                <tr key={i}>
                  <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">{name}</td>
                  <td className="py-2.5 pr-3 text-emerald-700 dark:text-emerald-400 font-semibold">{q}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{end}</td>
                  <td className="py-2.5 text-slate-700 dark:text-slate-300">{ex}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. ВЕЖЛИВАЯ РЕЧЬ */}
      {sec === 'polite' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Вежливая речь (Сылык кайрылуу) — как набрать 90–100% в диалогах</h2>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {[
              { title: 'Обращение к старшим', ky: 'Саламатсызбы, байке / эжеке!', ru: 'Здравствуйте, брат / сестра (уважительно).' },
              { title: 'Вежливая просьба (-ыңыз / -иңиз)', ky: 'Сураныч, эки килограмм тартып бериңизчи.', ru: 'Пожалуйста, взвесьте 2 килограмма.' },
              { title: 'Вежливый торг на базаре', ky: 'Эки килограмм алсам, 250 сомдон бересизби?', ru: 'Если возьму 2 кг, отдадите по 250 сомов?' },
              { title: 'В деканате / офисе', ky: 'Кирүүгө уруксатпы? Маалымкат алайын дедим эле.', ru: 'Разрешите войти? Я хотел(а) получить справку.' },
            ].map((item, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                <div className="font-bold text-emerald-800 dark:text-emerald-300">{item.title}</div>
                <div className="font-semibold text-slate-900 dark:text-white">{item.ky}</div>
                <div className="text-slate-500 dark:text-slate-400">{item.ru}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. КАК ПИСАТЬ ЭССЕ НА B2–C1 */}
      {sec === 'essay' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles size={18} className="text-emerald-600" /> Формула эссе на B2 / C1 (Кыргызтест)
          </h2>
          <div className="grid md:grid-cols-4 gap-3 text-xs">
            {[
              { n: '1. Киришүү (Введение)', words: '25–35 слов', tip: 'Актуальность темы + чёткий тезис. Связка: «Азыркы учурда... болуп саналат.»' },
              { n: '2. Аргумент 1', words: '45–55 слов', tip: 'Главная причина + объяснение. Связка: «Биринчиден... анткени...»' },
              { n: '3. Аргумент 2 + мисал', words: '45–55 слов', tip: 'Второй довод + пример из жизни КР. Связка: «Мындан тышкары... мисалы...»' },
              { n: '4. Жыйынтык (Вывод)', words: '30–40 слов', tip: 'Итог + предложение решения. Связка: «Жыйынтыктап айтканда... зарыл.»' },
            ].map((b, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="font-extrabold text-emerald-700 dark:text-emerald-400">{b.n}</div>
                <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{b.words}</div>
                <div className="text-slate-600 dark:text-slate-300">{b.tip}</div>
              </div>
            ))}
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
            <div className="font-bold text-amber-900 dark:text-amber-200">Заменяйте разговорные фразы на академические (для B2 → C1):</div>
            <div className="text-slate-700 dark:text-slate-300">
              ❌ «сакташ керек / коргош керек» → ✅ <b>«сактоо зарыл / коргоого тийиш»</b> ·
              ❌ «абдан жакшы» → ✅ <b>«натыйжалуу / маанилүү»</b> ·
              ❌ «мен ойлойм» → ✅ <b>«менин пикиримде / белгилей кетүү зарыл»</b>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

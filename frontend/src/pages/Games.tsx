import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Gamepad2, Zap, Layers, MonitorUp, ChevronRight } from 'lucide-react'
import { useLang } from '../context/LangContext'
import { canTeach } from '../utils/role'

function best(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

export default function Games() {
  const { t, lang } = useLang()
  const gLang = lang === 'en' || lang === 'kg' ? lang : 'ru'
  const [projector, setProjector] = useState(() => {
    try { return document.documentElement.classList.contains('projector') } catch { return false }
  })
  useEffect(() => {
    try {
      if (localStorage.getItem('projector-mode') === '1') {
        document.documentElement.classList.add('projector')
        setProjector(true)
      }
    } catch {}
  }, [])
  const toggleProjector = () => {
    try {
      const on = document.documentElement.classList.toggle('projector')
      setProjector(on)
      try { localStorage.setItem('projector-mode', on ? '1' : '0') } catch {}
    } catch {}
  }

  const arkanBest = best('edu-arkan-best')
  const sprintBest = best('edu-sprint-best-60') || best('edu-sprint-best-30') || best('edu-sprint-best-15')
  const memoryBest = best('edu-memory-best')
  const colorBest = best('edu-colormatch-best')
  const hangBest = best('edu-hangman-best')
  const wsBest = best('edu-wordsearch-best')
  const farmerBest = best('edu-farmer-best')
  const mbBest = best('edu-mathbattle-best')
  const smBest = best('edu-soundmem-best')
  const c4Best = best('edu-c4-best')
  const blocadeBest = best('edu-blocade-best')
  const bugBest = best('edu-bugfeature-best')
  const monopolyBest = best('edu-monopoly-best')
  const es4Best = best('edu-es4-best')
  const isHost = canTeach()

  const cards = [
    {
      to: '/games/president-sim',
      icon: '🏛️',
      title: gLang === 'en' ? 'ES: President Simulator' : gLang === 'kg' ? 'ЭС: Президент Симулятору' : 'ЭС: Симулятор Президента',
      desc:
        gLang === 'en'
          ? 'Full geopolitical & economic strategy game (16 countries, interactive world map, prices & taxes causal analyzer, construction, trade, diplomacy, army, laws & Sandbox mode).'
          : gLang === 'kg'
          ? 'Толук геосаясий жана экономикалык стратегия: 16 өлкө, дүйнөлүк карта, баалардын таасири, курулуш, соода, дипломатия, армия, мыйзамдар жана Кумкоргон (Песочница) режими!'
          : 'Полноценная геополитическая и экономическая стратегия в духе ЭС 4: 16 стран, интерактивная карта, детальное влияние цен и налогов, стройка, биржа, дипломатия, армия, законы и Песочница!',
      best: es4Best ? `🏆 ${es4Best}` : 'NEW · 16 стран · Карта · Песочница',
      ready: true,
    },
    {
      to: '/games/kyrgyz-monopoly',
      icon: '🏔️',
      title: gLang === 'en' ? 'Kyrgyz Monopoly' : 'Кыргыз Монополия',
      desc:
        gLang === 'en'
          ? 'Board game across all of Kyrgyzstan: all 7 regions & Bishkek VIP, 3D dice, airports, Toktogul HPP, yurts, resorts, auctions & Jailoo jackpot!'
          : gLang === 'kg'
          ? 'Бүт Кыргызстан боюнча үстөл оюну: 7 облус жана Бишкек VIP, 3D кубиктер, аэропорттор, Токтогул ГЭСи, боз үйлөр, аукциондор жана Жайлоо джекпоту!'
          : 'Настольная игра по всему Кыргызстану: все 7 областей и Бишкек VIP, 3D-кости, аэропорты, Токтогульская ГЭС, юрты, курорты, аукционы и джекпот Жайлоо!',
      best: monopolyBest
        ? `🏆 ${monopolyBest}`
        : gLang === 'en'
        ? 'NEW · 3D Dice · 7 Regions + Bishkek'
        : gLang === 'kg'
        ? 'ЖАҢЫ · 3D Кубик · 7 облус + Бишкек'
        : 'NEW · 3D-кости · 7 областей + Бишкек',
      ready: true,
    },
    {
      to: '/games/bug-feature',
      icon: '👾',
      title: gLang === 'en' ? 'BUG = FEATURE' : gLang === 'kg' ? 'КАТА = ФИЧА' : 'БАГ = ФИЧА',
      desc:
        gLang === 'en'
          ? 'Logic puzzle without boring quizzes: world rules sit on the floor as pushable code blocks (WALL = STOP, NOT, AND, FLOAT). Rewrite reality & build custom levels!'
          : gLang === 'kg'
          ? 'Тестсиз логикалык баш катырма: оюн эрежелери полдо код блоктору түрүндө жатат (ДУБАЛ = ТОКТО, NOT, AND, УЧУУ). Сөздөрдү түртүп эрежелерди өзгөрт!'
          : 'Логическая головоломка без тестов: законы мира лежат прямо на полу в виде блоков кода (СТЕНА = СТОП, NOT, AND, ПОЛЁТ). Двигай слова, взламывай правила и создавай свои уровни!',
      best: bugBest
        ? `🏆 ${bugBest}`
        : gLang === 'en'
        ? 'NEW · 24 Random Levels + Editor'
        : gLang === 'kg'
        ? 'ЖАҢЫ · 24 деңгээл + Конструктор'
        : 'NEW · Генератор + 15 уровней',
      ready: true,
    },
    {
      to: isHost ? '/mafia/host' : '/mafia', icon: '🕵️', title: 'Школьная Мафия Live',
      desc: 'Логика, тактика и дедукция на весь класс: вход по PIN/QR, роли Мафия, Дон, Доктор, Шериф и Мирные под контролем учителя.',
      best: '📡 PIN + QR Live', ready: true,
    },
    {
      to: '/games/blocade', icon: '🧱', title: t('games_blocade'),
      desc: t('games_blocade_desc'),
      best: blocadeBest ? `🏆 ${blocadeBest}` : null, ready: true,
    },
    {
      to: '/games/arkan', icon: '🤼', title: 'Аркан тартыш',
      desc: t('games_arkan_desc'),
      best: arkanBest ? `🏆 ${arkanBest}` : null, ready: true,
    },
    {
      to: '/games/sound-memory', icon: '🎵', title: t('games_soundmem'),
      desc: t('games_soundmem_desc'),
      best: smBest ? `🏆 ${t('mem_level')} ${smBest}` : null, ready: true,
    },
    {
      to: '/games/connect-four', icon: '🔴', title: t('games_c4'),
      desc: t('games_c4_desc'),
      best: c4Best ? `🏆 ${c4Best}` : null, ready: true,
    },
    {
      to: '/games/sprint', icon: '⌨️', title: t('games_sprint'),
      desc: t('games_sprint_desc'),
      best: sprintBest ? `🏆 ${sprintBest} WPM` : null, ready: true,
    },
    {
      to: '/games/memory', icon: '🐒', title: t('games_memory'),
      desc: t('games_memory_desc'),
      best: memoryBest ? `🏆 ${t('mem_level')} ${memoryBest}` : null, ready: true,
    },
    {
      to: '/games/colormatch', icon: '🎨', title: t('games_colormatch'),
      desc: t('games_colormatch_desc'),
      best: colorBest ? `🏆 ${t('cm_best')}: ${colorBest}` : null, ready: true,
    },
    {
      to: '/games/hangman', icon: '🎯', title: t('games_hangman'),
      desc: t('games_hangman_desc'),
      best: hangBest ? `🏆 ${t('hm_solved_n')}: ${hangBest}` : null, ready: true,
    },
    {
      to: '/games/word-search', icon: '🔎', title: t('games_wordsearch'),
      desc: t('ws_hub_desc'),
      best: wsBest ? `🏆 ${t('ws_level')} ${wsBest}` : null, ready: true,
    },
    {
      to: '/games/farmer', icon: '🧑‍🌾', title: t('games_farmer'),
      desc: t('fb_hub_desc'),
      best: farmerBest ? `🏆 ${farmerBest} ⭐` : null, ready: true,
    },
    {
      to: '/games/math-battle', icon: '⚔️', title: t('games_mathbattle'),
      desc: t('games_mathbattle_desc'),
      best: mbBest ? `🏆 ${mbBest}` : null, ready: true,
    },
    {
      to: isHost ? '/live/host' : '/live', icon: '⚡', title: t('games_livequiz'),
      desc: t('games_livequiz_desc'),
      best: '📡 PIN + QR Live', ready: true,
    },
  ]

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white flex items-center gap-2">
          <span className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-amber-400 text-white"><Gamepad2 size={20} /></span> {t('games')} <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">{cards.length}</span>
        </h1>
        <button onClick={toggleProjector} title={t('games_proj_hint')}
          aria-pressed={projector}
          className={`ml-auto px-4 py-2.5 min-h-[48px] rounded-xl font-bold flex items-center gap-2 border ${projector ? 'bg-amber-400 border-amber-500 text-slate-900' : 'bg-white dark:bg-slate-800 dark:text-white dark:border-slate-700'}`}>
          <MonitorUp size={18} /> {projector ? t('games_proj_on') : t('games_proj')}
        </button>
      </div>

      <p className="text-slate-500 dark:text-slate-400">
        {t('games_intro')}
      </p>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map(c => (
          <Link key={c.to} to={c.to}
            className="group bg-white dark:bg-slate-800 rounded-2xl border dark:border-slate-700 p-5 card-hover flex flex-col gap-2 min-h-[220px]">
            <div className="text-5xl">{c.icon}</div>
            <div className="font-display font-bold text-lg dark:text-white">{c.title}</div>
            <div className="text-sm text-slate-500 dark:text-slate-400 flex-1">{c.desc}</div>
            {c.best && <div className="text-sm font-bold text-amber-600 dark:text-amber-400">{c.best}</div>}
            <div className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
              {t('games_play')} <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        ))}
      </div>

      <div className="bg-indigo-50 dark:bg-blue-900/20 border border-indigo-200 dark:border-indigo-700 rounded-2xl p-4 text-sm dark:text-slate-200 flex items-start gap-2">
        <Zap size={16} className="mt-0.5 shrink-0 text-indigo-600" />
        <span>{t('games_tip_a')} <b>{t('games_tip_proj')}</b> {t('games_tip_b')}</span>
      </div>
    </div>
  )
}

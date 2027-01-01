import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import client, { WS_BASE } from '../api/client'
import { useLang, type Lang } from '../context/LangContext'
import { toast } from '../context/UIContext'
import { sfx } from '../utils/sfx'
import LiveAvatar, { AVATAR_CHARS, buildAvatarCode } from '../components/LiveAvatar'
import {
  Moon, Eye, EyeOff, Shuffle, Loader2, CheckCircle2, Trophy,
  Vote, Search, HeartPulse, Crosshair, ArrowLeft, Clock, Users,
} from 'lucide-react'

const ROLE_CARD_STYLE: Record<string, string> = {
  mafia: 'from-rose-950 via-red-900 to-slate-950 border-rose-500/50',
  don: 'from-purple-950 via-rose-950 to-slate-950 border-purple-400/60',
  doctor: 'from-emerald-950 via-teal-900 to-slate-950 border-emerald-400/50',
  sheriff: 'from-amber-950 via-yellow-900 to-slate-950 border-amber-400/50',
  citizen: 'from-slate-900 via-indigo-950 to-slate-950 border-sky-400/40',
}

const TR: Record<Lang, {
  hostEnded: string
  joinErr: string
  wsErr: string
  enterPinErr: string
  enterNameErr: string
  roomNotFoundErr: string
  allGames: string
  title: string
  subtitle: string
  pinLabel: string
  nameLabel: string
  namePh: string
  charTitle: string
  charSub: string
  shuffleBtn: string
  connectingBtn: string
  enterTownBtn: string
  inLobbyStatus: string
  aliveStatus: string
  eliminatedStatus: string
  hideRoleBtn: string
  myRoleBtn: string
  tapRevealTitle: string
  tapRevealSub: string
  teamMafia: string
  teamTown: string
  hideBtn: string
  mafiaTeammates: string
  aliveWord: string
  outWord: string
  lobbyWaitDesc: string
  eliminatedHeading: string
  eliminatedHint: string
  nightLabel: (r: number) => string
  mafiaPickPrompt: string
  pickedWord: string
  allyTag: string
  donCheckTitle: string
  donCheckedDone: string
  checkPlayerBtn: (name: string) => string
  donLogTitle: string
  nightLogItem: (r: number) => string
  isSheriffExcl: string
  notSheriff: string
  doctorPrompt: string
  meSuffix: string
  healedLastNight: string
  sheriffPrompt: string
  sheriffDone: string
  checkBtn: string
  citizenRiddleIntro: string
  riddleDone: string
  sheriffNotebook: string
  isMafiaBadge: string
  isCitizenBadge: string
  morningPhase: (r: number) => string
  discussPhase: (r: number) => string
  dayResultPhase: (r: number) => string
  alivePlayersLabel: (n: number) => string
  dayVoteHeading: string
  dayVoteDesc: string
  abstainBtn: string
  townWins: string
  mafiaWins: string
  allRolesTitle: string
}> = {
  ru: {
    hostEnded: 'Ведущий завершил игру',
    joinErr: 'Ошибка входа',
    wsErr: 'Не удалось подключиться к комнате',
    enterPinErr: 'Введи 6 цифр PIN-кода с экрана учителя',
    enterNameErr: 'Введи своё имя',
    roomNotFoundErr: 'Комната с таким PIN не найдена',
    allGames: 'Ко всем играм',
    title: 'Школьная Мафия',
    subtitle: 'Введи PIN-код с доски учителя, чтобы получить секретную роль',
    pinLabel: 'PIN-код комнаты (6 цифр)',
    nameLabel: 'Твоё имя',
    namePh: 'Например: Айбек',
    charTitle: 'Твой персонаж',
    charSub: 'Будет виден всем игрокам',
    shuffleBtn: 'Другой',
    connectingBtn: 'Подключаемся…',
    enterTownBtn: 'Войти в город',
    inLobbyStatus: 'В лобби',
    aliveStatus: '● В игре',
    eliminatedStatus: '👻 Выбыл',
    hideRoleBtn: 'Скрыть роль',
    myRoleBtn: 'Моя роль',
    tapRevealTitle: 'Нажми, чтобы открыть свою роль',
    tapRevealSub: 'Убедись, что соседи не смотрят в твой экран',
    teamMafia: 'Команда Мафии',
    teamTown: 'Команда Мирных',
    hideBtn: 'Спрятать',
    mafiaTeammates: 'Твои союзники по мафии:',
    aliveWord: 'жив',
    outWord: 'выбыл',
    lobbyWaitDesc: 'Ты в игре! Ждём, пока учитель раздаст роли всем участникам…',
    eliminatedHeading: 'Ты выбыл из города',
    eliminatedHint: 'Соблюдай тишину и не подсказывай живым игрокам — наблюдай, кто победит!',
    nightLabel: (r) => `🌙 Ночь ${r}`,
    mafiaPickPrompt: 'Выбери цель на эту ночь:',
    pickedWord: 'выбрал(а):',
    allyTag: 'свой',
    donCheckTitle: '🎩 Проверка Дона (найти Шерифа):',
    donCheckedDone: '✓ Проверка в эту ночь выполнена (смотри журнал ниже).',
    checkPlayerBtn: (name) => `Проверить ${name}`,
    donLogTitle: 'Журнал Дона:',
    nightLogItem: (r) => `Ночь ${r}`,
    isSheriffExcl: '⭐ ЭТО ШЕРИФ!',
    notSheriff: 'не шериф',
    doctorPrompt: 'Кого защитить этой ночью?',
    meSuffix: ' (я)',
    healedLastNight: 'Лечил в прошлую ночь',
    sheriffPrompt: 'Кого проверить на причастность к Мафии?',
    sheriffDone: '✓ Проверка выполнена! Результат записан в твой блокнот ниже.',
    checkBtn: 'Проверить →',
    citizenRiddleIntro: 'Город спит. Нажми любой вариант на загадке-прикрытии, чтобы никто не понял, у кого активная роль ночью:',
    riddleDone: '✓ Отлично! Ждём наступления утра…',
    sheriffNotebook: '📓 Блокнот Шерифа (только твой экран)',
    isMafiaBadge: '🔴 МАФИЯ',
    isCitizenBadge: '🟢 МИРНЫЙ',
    morningPhase: (r) => `☀️ Утро · Раунд ${r}`,
    discussPhase: (r) => `💬 Обсуждение · Раунд ${r}`,
    dayResultPhase: (r) => `⚖️ Итоги дня · Раунд ${r}`,
    alivePlayersLabel: (n) => `Живые игроки (${n}):`,
    dayVoteHeading: 'Голосование дня',
    dayVoteDesc: 'Выбери игрока, которого считаешь Мафией (можно изменить голос до закрытия):',
    abstainBtn: '🤝 Воздержаться (никого не изгонять)',
    townWins: 'Победа Мирных жителей!',
    mafiaWins: 'Победа Мафии!',
    allRolesTitle: 'Все роли этой партии:',
  },
  kg: {
    hostEnded: 'Алып баруучу оюнду аяктады',
    joinErr: 'Кирүүдө ката кетти',
    wsErr: 'Бөлмөгө туташуу мүмкүн болбоду',
    enterPinErr: 'Мугалимдин экранындагы 6 сандуу PIN-кодду жазыңыз',
    enterNameErr: 'Атыңызды жазыңыз',
    roomNotFoundErr: 'Мындай PIN-коддогу бөлмө табылган жок',
    allGames: 'Бардык оюндарга',
    title: 'Мектеп Мафиясы',
    subtitle: 'Жашыруун роль алуу үчүн мугалимдин доскасынан PIN-кодду жазыңыз',
    pinLabel: 'Бөлмөнүн PIN-коду (6 сан)',
    nameLabel: 'Сенин атың',
    namePh: 'Мисалы: Айбек',
    charTitle: 'Сенин каарманың',
    charSub: 'Бардык оюнчуларга көрүнөт',
    shuffleBtn: 'Башка',
    connectingBtn: 'Туташууда…',
    enterTownBtn: 'Шаарга кирүү',
    inLobbyStatus: 'Лоббиде',
    aliveStatus: '● Оюнда',
    eliminatedStatus: '👻 Чыкты',
    hideRoleBtn: 'Ролду жашыруу',
    myRoleBtn: 'Менин ролум',
    tapRevealTitle: 'Өз ролуңду ачуу үчүн бас',
    tapRevealSub: 'Жаныңдагылар экраныңды көрбөй турганын текшер',
    teamMafia: 'Мафия командасы',
    teamTown: 'Тынч жашоочулар командасы',
    hideBtn: 'Жашыруу',
    mafiaTeammates: 'Сенин мафия өнөктөштөрүң:',
    aliveWord: 'тирүү',
    outWord: 'чыкты',
    lobbyWaitDesc: 'Сен оюндасың! Мугалим бардык катышуучуларга ролдорду бөлүштүргөнүн күтүп жатабыз…',
    eliminatedHeading: 'Сен шаардан чыктың',
    eliminatedHint: 'Тынч отуруп, тирүү оюнчуларга ишарат кылба — ким жеңерин байкап тур!',
    nightLabel: (r) => `🌙 ${r}-түн`,
    mafiaPickPrompt: 'Бул түнгө максат танда:',
    pickedWord: 'тандады:',
    allyTag: 'өзүбүздүкү',
    donCheckTitle: '🎩 Дондун текшерүүсү (Шерифти табуу):',
    donCheckedDone: '✓ Бул түнкү текшерүү аткарылды (төмөнкү журналды кара).',
    checkPlayerBtn: (name) => `${name} — текшерүү`,
    donLogTitle: 'Дондун журналы:',
    nightLogItem: (r) => `${r}-түн`,
    isSheriffExcl: '⭐ БУЛ ШЕРИФ!',
    notSheriff: 'шериф эмес',
    doctorPrompt: 'Бул түнү кимди коргойсуң?',
    meSuffix: ' (мен)',
    healedLastNight: 'Өткөн түнү дарылаган',
    sheriffPrompt: 'Кимди Мафияга текшересиң?',
    sheriffDone: '✓ Текшерүү аткарылды! Жыйынтык төмөнкү блокнотуңа жазылды.',
    checkBtn: 'Текшерүү →',
    citizenRiddleIntro: 'Шаар уктап жатат. Түнкү активдүү роль кимде экени билинбеши үчүн табышмактан каалаган жоопту бас:',
    riddleDone: '✓ Азамат! Таң атышын күтүп жатабыз…',
    sheriffNotebook: '📓 Шерифтин блокноту (сенин экраныңда гана)',
    isMafiaBadge: '🔴 МАФИЯ',
    isCitizenBadge: '🟢 ТЫНЧ',
    morningPhase: (r) => `☀️ Таң · ${r}-раунд`,
    discussPhase: (r) => `💬 Талкуу · ${r}-раунд`,
    dayResultPhase: (r) => `⚖️ Күндүн жыйынтыгы · ${r}-раунд`,
    alivePlayersLabel: (n) => `Тирүү оюнчулар (${n}):`,
    dayVoteHeading: 'Күндүзгү добуш берүү',
    dayVoteDesc: 'Мафия деп шек санаган оюнчуну танда (жабылганга чейин добушту өзгөртсө болот):',
    abstainBtn: '🤝 Калыс калуу (эч кимди чыгарбоо)',
    townWins: 'Тынч жашоочулар жеңди!',
    mafiaWins: 'Мафия жеңди!',
    allRolesTitle: 'Бул оюндун бардык ролдору:',
  },
  en: {
    hostEnded: 'The host ended the game',
    joinErr: 'Failed to join',
    wsErr: 'Could not connect to the room',
    enterPinErr: 'Enter the 6-digit PIN from the teacher screen',
    enterNameErr: 'Enter your name',
    roomNotFoundErr: 'No room found with that PIN',
    allGames: 'All games',
    title: 'School Mafia',
    subtitle: 'Enter the PIN from the teacher board to receive your secret role',
    pinLabel: 'Room PIN (6 digits)',
    nameLabel: 'Your name',
    namePh: 'e.g., Alex',
    charTitle: 'Your avatar',
    charSub: 'Visible to all players',
    shuffleBtn: 'Shuffle',
    connectingBtn: 'Connecting…',
    enterTownBtn: 'Enter the town',
    inLobbyStatus: 'In lobby',
    aliveStatus: '● Alive',
    eliminatedStatus: '👻 Out',
    hideRoleBtn: 'Hide role',
    myRoleBtn: 'My role',
    tapRevealTitle: 'Tap to reveal your role',
    tapRevealSub: 'Make sure nobody nearby is peeking at your screen',
    teamMafia: 'Mafia Team',
    teamTown: 'Citizens Team',
    hideBtn: 'Hide',
    mafiaTeammates: 'Your Mafia teammates:',
    aliveWord: 'alive',
    outWord: 'out',
    lobbyWaitDesc: 'You are in! Waiting for the teacher to deal roles to everyone…',
    eliminatedHeading: 'You were eliminated',
    eliminatedHint: 'Stay quiet and do not give hints to living players — watch who wins!',
    nightLabel: (r) => `🌙 Night ${r}`,
    mafiaPickPrompt: 'Choose a target for tonight:',
    pickedWord: 'picked:',
    allyTag: 'ally',
    donCheckTitle: '🎩 Don Check (find the Sheriff):',
    donCheckedDone: '✓ Tonight check completed (see your log below).',
    checkPlayerBtn: (name) => `Check ${name}`,
    donLogTitle: 'Don Log:',
    nightLogItem: (r) => `Night ${r}`,
    isSheriffExcl: '⭐ THIS IS THE SHERIFF!',
    notSheriff: 'not sheriff',
    doctorPrompt: 'Who will you protect tonight?',
    meSuffix: ' (me)',
    healedLastNight: 'Protected last night',
    sheriffPrompt: 'Who do you want to investigate?',
    sheriffDone: '✓ Investigation complete! Result saved to your notebook below.',
    checkBtn: 'Check →',
    citizenRiddleIntro: 'The town sleeps. Tap any option on the cover riddle so nobody knows who has an active night role:',
    riddleDone: '✓ Done! Waiting for morning…',
    sheriffNotebook: '📓 Sheriff Notebook (your screen only)',
    isMafiaBadge: '🔴 MAFIA',
    isCitizenBadge: '🟢 CITIZEN',
    morningPhase: (r) => `☀️ Morning · Round ${r}`,
    discussPhase: (r) => `💬 Discussion · Round ${r}`,
    dayResultPhase: (r) => `⚖️ Day results · Round ${r}`,
    alivePlayersLabel: (n) => `Alive players (${n}):`,
    dayVoteHeading: 'Day Vote',
    dayVoteDesc: 'Vote for who you suspect is Mafia (you can change your vote until voting closes):',
    abstainBtn: '🤝 Abstain (vote nobody out)',
    townWins: 'Citizens Win!',
    mafiaWins: 'Mafia Wins!',
    allRolesTitle: 'All roles in this match:',
  },
}

export default function MafiaPlay() {
  const { lang } = useLang()
  const tr = TR[lang] || TR.ru

  const [params] = useSearchParams()
  const [pin, setPin] = useState(() => (params.get('pin') || '').replace(/\D/g, '').slice(0, 6))
  const [name, setName] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || 'null')
      return u?.first_name || u?.username || ''
    } catch { return '' }
  })
  const [charId, setCharId] = useState<string>(AVATAR_CHARS[0].id)
  const avatarCode = buildAvatarCode(charId)

  const [joining, setJoining] = useState(false)
  const [state, setState] = useState<any>(null)
  const [roleVisible, setRoleVisible] = useState(false)
  const [riddlePicked, setRiddlePicked] = useState<number | null>(null)
  const [localDiscussRem, setLocalDiscussRem] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const prevPhaseRef = useRef<string>('')

  useEffect(() => () => {
    try { wsRef.current?.close() } catch {}
  }, [])

  useEffect(() => {
    const cleanPin = (params.get('pin') || '').replace(/\D/g, '').slice(0, 6)
    if (cleanPin.length !== 6) return
    try {
      const savedToken = sessionStorage.getItem(`mafia-token-${cleanPin}`)
      if (savedToken) {
        connectWs(cleanPin, { token: savedToken })
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!state || state.phase !== 'day_discuss') return
    setLocalDiscussRem(state.discuss_rem || 0)
  }, [state?.phase, state?.discuss_rem, state?.discuss_paused])

  useEffect(() => {
    if (!state || state.phase !== 'day_discuss' || state.discuss_paused || localDiscussRem <= 0) return
    const id = window.setInterval(() => setLocalDiscussRem(s => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [state?.phase, state?.discuss_paused, localDiscussRem > 0])

  const connectWs = (cleanPin: string, joinPayload: Record<string, any>) => {
    try { wsRef.current?.close() } catch {}
    const ws = new WebSocket(`${WS_BASE}/ws/mafia/${cleanPin}/`)
    wsRef.current = ws
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'player_join', ...joinPayload }))
    }
    ws.onmessage = (ev) => {
      let m: any = null
      try { m = JSON.parse(ev.data) } catch { return }
      if (m.type === 'state') {
        setJoining(false)
        if (m.me?.token) {
          try { sessionStorage.setItem(`mafia-token-${cleanPin}`, m.me.token) } catch {}
        }
        if (m.phase !== prevPhaseRef.current) {
          if (m.phase === 'role_reveal') { setRoleVisible(false); sfx('lq.join') }
          else if (m.phase === 'night') { setRiddlePicked(null); sfx('ui.click') }
          else if (m.phase === 'finished') sfx('lq.podium')
          prevPhaseRef.current = m.phase
        }
        setState(m)
      } else if (m.type === 'toast') {
        toast(m.message, m.level === 'error' ? 'error' : 'info')
      } else if (m.type === 'room_closed') {
        toast(m.message || tr.hostEnded, 'info')
        setState(null)
      } else if (m.type === 'error') {
        setJoining(false)
        toast(m.message || tr.joinErr, 'error')
      }
    }
    ws.onerror = () => {
      setJoining(false)
      toast(tr.wsErr, 'error')
    }
  }

  const joinRoom = async () => {
    const cleanPin = pin.replace(/\D/g, '')
    if (cleanPin.length !== 6) { toast(tr.enterPinErr, 'error'); return }
    if (!name.trim()) { toast(tr.enterNameErr, 'error'); return }
    setJoining(true)
    try {
      await client.get(`/live-mafia/check/${cleanPin}/`)
    } catch {
      toast(tr.roomNotFoundErr, 'error')
      setJoining(false)
      return
    }
    connectWs(cleanPin, { name: name.trim(), avatar: avatarCode })
  }

  const send = (payload: Record<string, any>) => {
    try { wsRef.current?.send(JSON.stringify(payload)) } catch {}
  }

  const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

  // ==================== 1. ЭКРАН ВХОДА ПО PIN ====================
  if (!state) {
    return (
      <div className="max-w-md mx-auto py-4 sm:py-8 px-2 space-y-5 page-enter">
        <Link to="/games" className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1.5">
          <ArrowLeft size={16} /> {tr.allGames}
        </Link>

        <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 border border-indigo-500/30 shadow-2xl space-y-5">
          <div className="text-center space-y-1">
            <div className="text-4xl">🕵️</div>
            <h1 className="font-display font-extrabold text-2xl">{tr.title}</h1>
            <p className="text-xs text-slate-300">{tr.subtitle}</p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-indigo-200 mb-1">{tr.pinLabel}</label>
              <input
                value={pin}
                onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                placeholder="123456"
                className="w-full text-center font-mono font-black text-2xl tracking-[0.25em] py-3 rounded-2xl bg-white/10 border border-white/20 text-white placeholder:text-white/30 focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-200 mb-1">{tr.nameLabel}</label>
              <input
                value={name}
                onChange={e => setName(e.target.value.slice(0, 22))}
                onKeyDown={e => e.key === 'Enter' && joinRoom()}
                placeholder={tr.namePh}
                className="w-full px-4 py-3 rounded-2xl bg-white/10 border border-white/20 text-white font-semibold placeholder:text-white/35 focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <LiveAvatar code={avatarCode} size="md" />
                <div>
                  <div className="text-xs font-bold text-white">{tr.charTitle}</div>
                  <div className="text-[11px] text-slate-400">{tr.charSub}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCharId(AVATAR_CHARS[Math.floor(Math.random() * AVATAR_CHARS.length)].id)
                  sfx('ui.click')
                }}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Shuffle size={14} className="shrink-0" /> {tr.shuffleBtn}
              </button>
            </div>

            <button
              type="button"
              disabled={joining}
              onClick={joinRoom}
              className="w-full py-3.5 rounded-2xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-display font-extrabold text-base shadow-lg flex items-center justify-center gap-2 transition"
            >
              {joining ? <Loader2 size={18} className="animate-spin" /> : <Moon size={18} />}
              {joining ? tr.connectingBtn : tr.enterTownBtn}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ==================== 2. ВНУТРИ ИГРЫ ====================
  const me = state.me || {}
  const players: any[] = state.players || []
  const alivePlayers = players.filter(p => p.alive)
  const phase: string = state.phase || 'lobby'
  const isMafia = me.role === 'mafia' || me.role === 'don'
  const isDon = me.role === 'don'
  const isDoctor = me.role === 'doctor'
  const isSheriff = me.role === 'sheriff'
  const isCitizen = me.role === 'citizen'

  return (
    <div className="max-w-lg mx-auto py-3 px-2 pb-20 space-y-4 page-enter">
      <div className="rounded-2xl bg-slate-900 text-white border border-white/10 p-3.5 flex items-center justify-between gap-2 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <LiveAvatar code={me.avatar || avatarCode} size="sm" />
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{me.name}</div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>PIN {state.pin}</span>
              <span>•</span>
              <span className={me.alive ? 'text-emerald-400' : 'text-rose-400'}>
                {phase === 'lobby' ? tr.inLobbyStatus : me.alive ? tr.aliveStatus : tr.eliminatedStatus}
              </span>
            </div>
          </div>
        </div>

        {phase !== 'lobby' && (
          <button
            type="button"
            onClick={() => { setRoleVisible(v => !v); sfx('ui.click') }}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            {roleVisible ? <EyeOff size={14} /> : <Eye size={14} />}
            {roleVisible ? tr.hideRoleBtn : tr.myRoleBtn}
          </button>
        )}
      </div>

      {phase !== 'lobby' && (roleVisible || phase === 'role_reveal') && (
        <div className={`rounded-3xl p-5 text-white border shadow-2xl bg-gradient-to-br space-y-3 ${
          roleVisible ? (ROLE_CARD_STYLE[me.role] || ROLE_CARD_STYLE.citizen) : 'from-slate-900 to-slate-950 border-white/15'
        }`}>
          {!roleVisible ? (
            <button
              type="button"
              onClick={() => { setRoleVisible(true); sfx('fb.pick') }}
              className="w-full py-8 flex flex-col items-center justify-center gap-2 text-center"
            >
              <div className="text-4xl">🃏</div>
              <div className="font-display font-extrabold text-lg">{tr.tapRevealTitle}</div>
              <div className="text-xs text-slate-400">{tr.tapRevealSub}</div>
            </button>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest opacity-75">
                    {me.team === 'mafia' ? tr.teamMafia : tr.teamTown}
                  </div>
                  <h2 className="font-display font-extrabold text-2xl mt-0.5 flex items-center gap-2">
                    <span>{me.role_emoji}</span> {me.role_title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleVisible(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-black/30 hover:bg-black/45 text-xs font-bold"
                >
                  {tr.hideBtn}
                </button>
              </div>
              <p className="text-sm text-white/90 leading-relaxed">{me.role_desc}</p>
              {isMafia && me.teammates?.length > 0 && (
                <div className="p-3 rounded-xl bg-black/30 border border-rose-400/30 text-xs space-y-1">
                  <div className="font-bold text-rose-200">{tr.mafiaTeammates}</div>
                  {me.teammates.map((tm: any) => (
                    <div key={tm.id} className="flex items-center justify-between">
                      <span>🕶️ <b>{tm.name}</b> ({tm.role_title})</span>
                      <span className={tm.alive ? 'text-emerald-300' : 'text-slate-400'}>{tm.alive ? tr.aliveWord : tr.outWord}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {phase === 'lobby' && (
        <div className="rounded-3xl bg-slate-900 text-white border border-white/10 p-5 text-center space-y-4">
          <div className="text-4xl">🏙️</div>
          <div>
            <h2 className="font-display font-extrabold text-xl">{state.title}</h2>
            <p className="text-xs text-slate-300 mt-1">{tr.lobbyWaitDesc}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {players.map(p => (
              <span key={p.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs font-semibold">
                <LiveAvatar code={p.avatar} size="xs" /> {p.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {phase !== 'lobby' && phase !== 'finished' && !me.alive && (
        <div className="rounded-2xl bg-slate-900/90 text-slate-200 border border-white/10 p-5 text-center space-y-2">
          <div className="text-3xl">👻</div>
          <div className="font-bold text-base">{tr.eliminatedHeading}</div>
          <p className="text-xs text-slate-400">{tr.eliminatedHint}</p>
        </div>
      )}

      {phase === 'night' && me.alive && (
        <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 text-white border border-indigo-500/35 p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-300">{tr.nightLabel(state.round)}</span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/10">{me.role_emoji} {me.role_title}</span>
          </div>

          {isMafia && (
            <div className="space-y-3">
              <div className="font-bold text-base flex items-center gap-2 text-rose-200">
                <Crosshair size={18} /> {tr.mafiaPickPrompt}
              </div>
              {me.mafia_picks?.length > 0 && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs space-y-0.5">
                  {me.mafia_picks.map((pk: any, i: number) => (
                    <div key={i}>🕶️ <b>{pk.by}</b> {tr.pickedWord} <b className="text-rose-200">{pk.target_name}</b></div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 gap-2">
                {alivePlayers.map(p => {
                  const picked = me.my_night_target === p.id
                  const isMate = me.teammates?.some((t: any) => t.id === p.id) || p.id === me.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { send({ type: 'night_action', kind: 'mafia_kill', target_id: p.id }); sfx('ui.click') }}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                        picked
                          ? 'bg-rose-600 border-rose-400 text-white shadow-lg'
                          : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-bold text-sm">
                        <LiveAvatar code={p.avatar} size="sm" />
                        {p.name} {isMate ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/30">{tr.allyTag}</span> : null}
                      </span>
                      {picked && <CheckCircle2 size={18} />}
                    </button>
                  )
                })}
              </div>

              {isDon && (
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="font-bold text-sm text-purple-200 flex items-center gap-1.5">
                    {tr.donCheckTitle}
                  </div>
                  {me.my_don_checked ? (
                    <div className="text-xs text-emerald-300 font-semibold">{tr.donCheckedDone}</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {alivePlayers.filter(p => p.id !== me.id).map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => { send({ type: 'night_action', kind: 'don_check', target_id: p.id }); sfx('fb.pick') }}
                          className="px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-xs font-bold"
                        >
                          {tr.checkPlayerBtn(p.name)}
                        </button>
                      ))}
                    </div>
                  )}
                  {me.don_log?.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-black/30 border border-purple-400/30 text-xs space-y-1">
                      <div className="font-bold text-purple-200">{tr.donLogTitle}</div>
                      {me.don_log.map((l: any, idx: number) => (
                        <div key={idx}>{tr.nightLogItem(l.round)}: <b>{l.target_name}</b> — {l.is_sheriff ? tr.isSheriffExcl : tr.notSheriff}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {isDoctor && (
            <div className="space-y-3">
              <div className="font-bold text-base flex items-center gap-2 text-emerald-200">
                <HeartPulse size={18} /> {tr.doctorPrompt}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {alivePlayers.map(p => {
                  const picked = me.my_night_target === p.id
                  const blocked = me.last_healed_id === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={blocked}
                      onClick={() => { send({ type: 'night_action', kind: 'doctor_heal', target_id: p.id }); sfx('ui.click') }}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                        blocked
                          ? 'bg-white/5 border-white/5 opacity-40 cursor-not-allowed'
                          : picked
                            ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg'
                            : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-bold text-sm">
                        <LiveAvatar code={p.avatar} size="sm" />
                        {p.name}{p.id === me.id ? tr.meSuffix : ''}
                      </span>
                      {blocked ? <span className="text-[10px]">{tr.healedLastNight}</span> : picked ? <CheckCircle2 size={18} /> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {isSheriff && (
            <div className="space-y-3">
              <div className="font-bold text-base flex items-center gap-2 text-amber-200">
                <Search size={18} /> {tr.sheriffPrompt}
              </div>
              {me.my_night_target ? (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-sm font-bold text-amber-100">
                  {tr.sheriffDone}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {alivePlayers.filter(p => p.id !== me.id).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { send({ type: 'night_action', kind: 'sheriff_check', target_id: p.id }); sfx('fb.pick') }}
                      className="p-3 rounded-xl border bg-white/5 hover:bg-amber-500/20 border-white/15 hover:border-amber-400/50 flex items-center justify-between gap-2 text-left transition"
                    >
                      <span className="flex items-center gap-2.5 font-bold text-sm">
                        <LiveAvatar code={p.avatar} size="sm" />
                        {p.name}
                      </span>
                      <span className="text-xs font-bold text-amber-300">{tr.checkBtn}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {isCitizen && (
            <div className="space-y-3">
              <div className="text-sm text-slate-300">{tr.citizenRiddleIntro}</div>
              {me.riddle && (
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="font-bold text-sm text-indigo-100">{me.riddle.q}</div>
                  <div className="grid grid-cols-1 gap-2">
                    {me.riddle.opts.map((opt: string, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setRiddlePicked(idx)
                          send({ type: 'night_action', kind: 'decoy' })
                          sfx('ui.click')
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition ${
                          riddlePicked === idx
                            ? 'bg-indigo-600 border-indigo-400 text-white'
                            : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {(me.riddle.done || riddlePicked !== null) && (
                    <div className="text-xs text-emerald-300 font-semibold">{tr.riddleDone}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {isSheriff && me.sheriff_log?.length > 0 && phase !== 'lobby' && (
        <div className="rounded-2xl bg-amber-950/80 text-amber-50 border border-amber-400/40 p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wide text-amber-300">{tr.sheriffNotebook}</div>
          <div className="space-y-1.5">
            {me.sheriff_log.map((item: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between text-xs bg-black/25 px-3 py-2 rounded-xl">
                <span>{tr.nightLogItem(item.round)}: <b>{item.target_name}</b></span>
                <span className={`font-extrabold px-2 py-0.5 rounded-md ${item.is_mafia ? 'bg-rose-500/30 text-rose-200' : 'bg-emerald-500/30 text-emerald-200'}`}>
                  {item.is_mafia ? tr.isMafiaBadge : tr.isCitizenBadge}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(phase === 'morning' || phase === 'day_discuss' || phase === 'day_result') && (
        <div className="rounded-3xl bg-slate-900 text-white border border-white/10 p-5 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {phase === 'morning' ? tr.morningPhase(state.round) : phase === 'day_discuss' ? tr.discussPhase(state.round) : tr.dayResultPhase(state.round)}
            </span>
            {phase === 'day_discuss' && (
              <span className="font-mono font-extrabold text-sm bg-white/10 px-2.5 py-1 rounded-lg flex items-center gap-1">
                <Clock size={13} /> {fmtTime(localDiscussRem)}
              </span>
            )}
          </div>
          {state.last_event?.headline && (
            <div className="font-display font-bold text-lg">{state.last_event.headline}</div>
          )}
          {state.last_event?.sub && (
            <div className="text-xs text-slate-300">{state.last_event.sub}</div>
          )}
          <div className="pt-2 border-t border-white/10">
            <div className="text-xs font-bold text-slate-400 mb-2 flex items-center gap-1.5">
              <Users size={13} /> {tr.alivePlayersLabel(alivePlayers.length)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {alivePlayers.map(p => (
                <span key={p.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs font-semibold">
                  <LiveAvatar code={p.avatar} size="xs" /> {p.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === 'day_vote' && me.alive && (
        <div className="rounded-3xl bg-slate-900 text-white border border-amber-400/40 p-5 space-y-3 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="font-display font-extrabold text-lg flex items-center gap-2 text-amber-300">
              <Vote size={19} /> {tr.dayVoteHeading}
            </span>
            <span className="text-xs font-mono text-slate-300">
              {state.votes?.voted_count || 0}/{state.votes?.alive_count || alivePlayers.length}
            </span>
          </div>
          <p className="text-xs text-slate-300">{tr.dayVoteDesc}</p>
          <div className="grid grid-cols-1 gap-2">
            {alivePlayers.filter(p => p.id !== me.id).map(p => {
              const voted = me.my_vote === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { send({ type: 'day_vote', target_id: p.id }); sfx('ui.click') }}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                    voted
                      ? 'bg-amber-400 border-amber-300 text-slate-950 font-extrabold shadow-lg'
                      : 'bg-white/5 hover:bg-white/10 border-white/15 text-white font-bold'
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-sm">
                    <LiveAvatar code={p.avatar} size="sm" />
                    {p.name}
                  </span>
                  {voted && <CheckCircle2 size={18} />}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => { send({ type: 'day_vote', target_id: 'skip' }); sfx('ui.click') }}
              className={`p-3 rounded-xl border text-center text-xs font-bold transition ${
                me.my_vote === 'skip'
                  ? 'bg-slate-200 text-slate-950 border-white'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-300'
              }`}
            >
              {tr.abstainBtn}
            </button>
          </div>
        </div>
      )}

      {phase === 'finished' && (
        <div className={`rounded-3xl p-5 text-white border shadow-2xl space-y-4 ${
          state.winner === 'town'
            ? 'bg-gradient-to-br from-emerald-950 to-slate-950 border-emerald-400/50'
            : 'bg-gradient-to-br from-rose-950 to-slate-950 border-rose-400/50'
        }`}>
          <div className="text-center space-y-1">
            <Trophy className="mx-auto text-amber-300" size={38} />
            <h2 className="font-display font-extrabold text-2xl">
              {state.winner === 'town' ? tr.townWins : tr.mafiaWins}
            </h2>
            <p className="text-xs text-slate-200">{state.winner_reason}</p>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <div className="text-xs font-bold text-slate-300 mb-1">{tr.allRolesTitle}</div>
            {players.map(p => (
              <div key={p.id} className="flex items-center justify-between text-xs bg-black/25 px-3 py-2 rounded-xl">
                <span className="flex items-center gap-2 font-bold">
                  <LiveAvatar code={p.avatar} size="xs" />
                  {p.name}
                </span>
                <span className="font-bold">{p.role_emoji} {p.role_title}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

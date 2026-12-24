/**
 * Pure causal macroeconomic simulation engine for «Симулятор государства 3D» (KGS / Kyrgyzstan-inspired Sandbox).
 * Zero React/Three.js dependencies — 100% deterministic & unit-tested.
 */

export interface PolicyLevers {
  // Prices & tariffs
  fuelPrice: number         // сом/л (45..150), base 66
  electricityTariff: number // сом/кВт·ч (0.8..5.5), base 1.25
  internetTariff: number    // сом/мес (300..2500), base 850
  // Taxes & trade
  vatRate: number           // НДС % (0..28), base 12
  businessTax: number       // Налог на МСБ / прибыль % (2..35), base 10
  importTariff: number      // Пошлины на импорт % (0..45), base 10
  carTax: number            // Налог и растаможка на авто % (0..50), base 12
  // Money, social & resources
  keyRate: number           // Ключевая ставка НБ % (3..28), base 10
  moneyPrinting: number     // Эмиссия («печатный станок») % от базы (0..35), base 0
  minWage: number           // Минимальная зарплата / пенсии (сом, 10000..65000), base 22000
  goldExportRate: number    // Темп добычи и экспорта золота/недр % (0..100), base 45
  // Budget priorities (0..100 each — normalized into budget spend)
  eduItBudget: number       // Образование и IT (base 24)
  energyInfraBudget: number // Энергетика, ГЭС и дороги (base 26)
  socialAgroBudget: number  // Медицина и субсидии АПК (base 28)
}

export interface ConsumerBasket {
  bread: number       // Лепёшка / хлеб (сом)
  meatKg: number      // Мясо 1 кг (сом)
  transit: number     // Проезд в маршрутке/автобусе (сом)
  utilities: number   // Свет + вода + отопление (сом/мес)
  internet: number    // Интернет (сом/мес)
  rent1Br: number     // Аренда 1-комн. квартиры (сом/мес)
  avgSalary: number   // Средняя зарплата (сом/мес)
  monthlyBasket: number // Базовая корзина семьи (сом/мес)
  disposable: number  // Остаток после базовой корзины (сом/мес)
}

export interface PopulationGroup {
  id: 'workers' | 'business' | 'farmers' | 'it_youth' | 'pensioners' | 'industry'
  name: string
  approval: number // 0..100
  delta: number    // change since last quarter
  moodNote: string
}

export interface HistoryPoint {
  quarter: number
  gdp: number          // млрд сом
  gdpGrowth: number    // % г/г
  inflation: number    // % г/г
  exchangeRate: number // сом за $1
  approval: number     // 0..100
  budgetBalance: number // млрд сом
  debtPctGdp: number   // % от ВВП
  energyReserve: number // % запас мощности (-40..+50)
}

export interface CausalNode {
  step: number
  icon: string
  label: string
  deltaText: string
  tone: 'pos' | 'neg' | 'warn' | 'neutral'
}

export interface CausalChainReport {
  leverKey: keyof PolicyLevers
  leverLabel: string
  fromVal: string
  toVal: string
  summary: string
  steps: CausalNode[]
  winners: string[]
  losers: string[]
}

export interface ShockModifiers {
  oilShock: number        // 0..60 (% global fuel surge)
  winterSeverity: number  // 0..45 (% extra electricity load)
  helicopterCash: number  // one-time demand/inflation impulse decaying over quarters
  itBoom: number          // positive productivity impulse
}

export interface StateSimState {
  quarter: number // 1 = Q1 Year 1
  sandboxMode: boolean
  scenarioId: string
  levers: PolicyLevers
  shocks: ShockModifiers
  // Core Macro indicators
  gdp: number             // млрд сом (base 1250)
  gdpGrowth: number       // % годовых
  inflation: number       // % годовых
  unemployment: number    // %
  exchangeRate: number    // сом / USD (base 87.5)
  treasury: number        // Казна (резерв, млрд сом, base 85)
  budgetRevenue: number   // Доходы за квартал (млрд сом)
  budgetExpense: number   // Расходы за квартал (млрд сом)
  budgetBalance: number   // Профицит / дефицит за квартал (млрд сом)
  debtPctGdp: number      // Госдолг % ВВП (base 44)
  shadowEconomy: number   // Теневая экономика % (base 24)
  energyReserve: number   // % запас энергосети (>0 норма, <0 веерные отключения!)
  airQuality: number      // Экология / чистота воздуха 0..100 (100 = чисто, <35 = смог)
  goldReservesLeft: number // Остаток запасов недр % (0..100)
  humanCapital: number    // Накопленный капитал образования и IT (lagged!)
  infraLevel: number      // Состояние дорог, ГЭС и сетей (0..100)
  approval: number        // Общее одобрение 0..100
  lowApprovalStreak: number // сколько кварталов подряд одобрение < 15%
  // Derived
  basket: ConsumerBasket
  groups: PopulationGroup[]
  news: string[]
  activeCrises: string[]
  failedReason: string | null
  victoryReached: boolean
  history: HistoryPoint[]
}

export interface ScenarioPreset {
  id: string
  title: string
  subtitle: string
  description: string
  sandboxDefault: boolean
  levers: Partial<PolicyLevers>
  shocks?: Partial<ShockModifiers>
  overrides?: Partial<Pick<StateSimState, 'treasury' | 'debtPctGdp' | 'energyReserve' | 'inflation' | 'approval'>>
  goalText: string
}

export const BASE_LEVERS: PolicyLevers = {
  fuelPrice: 66,
  electricityTariff: 1.25,
  internetTariff: 850,
  vatRate: 12,
  businessTax: 10,
  importTariff: 10,
  carTax: 12,
  keyRate: 10,
  moneyPrinting: 0,
  minWage: 22000,
  goldExportRate: 45,
  eduItBudget: 26,
  energyInfraBudget: 28,
  socialAgroBudget: 30,
}

export const SCENARIOS: ScenarioPreset[] = [
  {
    id: 'sandbox_kg',
    title: 'Песочница: Полный контроль',
    subtitle: 'Свободный режим · Все рычаги и шоки',
    description: 'Крути любые цены, тарифы, налоги, ставку ЦБ и печатный станок без принудительного проигрыша — изучай реальные последствия.',
    sandboxDefault: true,
    levers: {},
    goalText: 'Протестируй любые реформы, кризисы и сценарии с кнопкой Undo.',
  },
  {
    id: 'winter_energy',
    title: 'Зимний энергокризис',
    subtitle: 'ГЭС на пределе · Риск блэкаута',
    description: 'Тариф на свет (0.9 сом) ниже себестоимости, зима суровая (+35% нагрузки). Поднимешь тариф — протесты; оставишь низким — веерные отключения и остановка заводов!',
    sandboxDefault: false,
    levers: { electricityTariff: 0.9, energyInfraBudget: 16 },
    shocks: { winterSeverity: 35 },
    overrides: { energyReserve: -12, treasury: 55 },
    goalText: 'Выведи запас энергосети > +10% и удержи одобрение ≥ 45%.',
  },
  {
    id: 'fuel_shock',
    title: 'Топливный шок (+55%)',
    subtitle: 'Мировая нефть взлетела',
    description: 'Мировые цены на ГСМ подскочили. Выбирай: отпустить цену бензина (удар по продуктам и проезду) или субсидировать из казны (риск дефицита бюджета).',
    sandboxDefault: false,
    levers: { fuelPrice: 98, importTariff: 12 },
    shocks: { oilShock: 45 },
    overrides: { inflation: 12.5 },
    goalText: 'Сбей инфляцию ниже 8% и удержи рост ВВП > 2.5%.',
  },
  {
    id: 'populist_printer',
    title: 'Эксперимент «Печатный станок»',
    subtitle: 'Что будет, если раздать всем деньги?',
    description: 'Налоги снижены почти до нуля, минималка задрана до 50 000 сом, включена эмиссия 25%. Посмотри, как за 4 квартала разгоняется гиперинфляция и рушится сом!',
    sandboxDefault: true,
    levers: { vatRate: 3, businessTax: 4, minWage: 50000, moneyPrinting: 25, keyRate: 4 },
    shocks: { helicopterCash: 30 },
    goalText: 'Увидь гиперинфляцию в действии, затем попробуй спасти экономику!',
  },
  {
    id: 'economic_miracle',
    title: 'Экономическое чудо',
    subtitle: 'Испытание · Удвоить ВВП без кризисов',
    description: 'Сбалансируй тарифы, инвестируй в образование/IT и энергетику, сдержи инфляцию < 6% и выведи страну в процветание.',
    sandboxDefault: false,
    levers: {},
    goalText: 'Достигни ВВП ≥ 1 650 млрд сом при инфляции < 6.5% и одобрении ≥ 65%.',
  },
]

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (v: number) => Math.round(v * 10) / 10
const r0 = (v: number) => Math.round(v)

export function computeBasket(
  levers: PolicyLevers,
  inflation: number,
  exchangeRate: number,
  humanCapital: number,
  gdp: number,
): ConsumerBasket {
  const fuelRatio = levers.fuelPrice / BASE_LEVERS.fuelPrice
  const elecRatio = levers.electricityTariff / BASE_LEVERS.electricityTariff
  const vatFactor = (100 + levers.vatRate) / (100 + BASE_LEVERS.vatRate)
  const importFactor = 1 + (levers.importTariff - BASE_LEVERS.importTariff) * 0.0045
  const fxFactor = exchangeRate / 87.5
  const infDrift = 1 + Math.max(-0.08, (inflation - 6) * 0.014)
  const agroRelief = 1 - Math.max(0, levers.socialAgroBudget - 30) * 0.0022

  // Concrete everyday prices in KGS (сом)
  const logisticsIndex = 0.65 + 0.35 * fuelRatio
  const bread = r0(clamp(35 * (0.55 + 0.25 * fuelRatio + 0.2 * elecRatio) * vatFactor * infDrift * agroRelief, 20, 450))
  const meatKg = r0(clamp(620 * logisticsIndex * vatFactor * (0.7 + 0.3 * fxFactor) * infDrift * agroRelief, 380, 6500))
  const transit = r0(clamp(20 * (0.45 + 0.55 * fuelRatio) * (1 + (levers.carTax - 12) * 0.004) * infDrift, 12, 220))
  const utilities = r0(clamp(1650 * (0.4 + 0.6 * elecRatio) * infDrift, 900, 18000))
  const internet = r0(levers.internetTariff)
  const rent1Br = r0(clamp(26000 * (0.65 + 0.35 * fxFactor) * (1 + (levers.keyRate - 10) * 0.008) * infDrift, 14000, 220000))

  // Average salary grows with GDP, human capital (IT/edu) and minWage floor (partially)
  const productivity = (gdp / 1250) * (1 + (humanCapital - 50) * 0.004)
  const avgSalary = r0(
    clamp(
      36000 * productivity * (1 + Math.max(0, inflation - 6) * 0.0065) +
        (levers.minWage - BASE_LEVERS.minWage) * 0.42,
      18000,
      280000,
    ),
  )

  // Monthly basic basket for a household (food + transit + utilities + internet + housing share)
  const monthlyBasket = r0(bread * 45 + meatKg * 7 + transit * 60 + utilities + internet + rent1Br * 0.48 + 4200 * importFactor * vatFactor * fxFactor)
  const disposable = avgSalary - monthlyBasket

  return { bread, meatKg, transit, utilities, internet, rent1Br, avgSalary, monthlyBasket, disposable }
}

function buildGroups(
  levers: PolicyLevers,
  basket: ConsumerBasket,
  inflation: number,
  unemployment: number,
  energyReserve: number,
  airQuality: number,
  prev?: PopulationGroup[],
): PopulationGroup[] {
  const prevMap = new Map(prev?.map((g) => [g.id, g.approval]) ?? [])
  const realIncomeScore = clamp(55 + (basket.disposable / Math.max(12000, basket.monthlyBasket)) * 45, 5, 95)
  const blackoutPenalty = energyReserve < 0 ? Math.abs(energyReserve) * 1.15 : 0
  const infPenalty = Math.max(0, inflation - 7) * 1.65

  const raw: Array<Omit<PopulationGroup, 'delta'>> = [
    {
      id: 'workers',
      name: 'Рабочие и семьи',
      approval: clamp(
        realIncomeScore - infPenalty - blackoutPenalty * 0.7 - (levers.fuelPrice - 66) * 0.22 - (levers.carTax - 12) * 0.25 + (levers.minWage - 22000) * 0.0005 - unemployment * 1.2,
        4,
        96,
      ),
      moodNote:
        basket.disposable < 0
          ? 'Зарплаты не хватает на базовую корзину!'
          : levers.fuelPrice > 90
            ? 'Дорогой бензин ударил по проезду и продуктам.'
            : energyReserve < 0
              ? 'Возмущены веерными отключениями света!'
              : 'Уровень жизни стабильный.',
    },
    {
      id: 'business',
      name: 'Предприниматели (МСБ)',
      approval: clamp(
        72 - (levers.businessTax - 10) * 1.75 - (levers.vatRate - 12) * 1.15 - (levers.keyRate - 10) * 1.4 - (levers.minWage - 22000) * 0.0007 - blackoutPenalty * 0.9 - (levers.internetTariff - 850) * 0.008,
        5,
        96,
      ),
      moodNote:
        levers.businessTax > 20 || levers.vatRate > 19
          ? 'Налоги душат бизнес — компании уходят в тень!'
          : levers.keyRate > 17
            ? 'Кредиты слишком дорогие для развития.'
            : 'Условия для бизнеса приемлемые.',
    },
    {
      id: 'farmers',
      name: 'Фермеры и регионы',
      approval: clamp(
        60 - (levers.fuelPrice - 66) * 0.45 + (levers.socialAgroBudget - 28) * 0.75 + (levers.importTariff - 10) * 0.55 - blackoutPenalty * 0.4,
        5,
        96,
      ),
      moodNote:
        levers.fuelPrice > 88
          ? 'Дорогая солярка бьёт по посевной и урожаю.'
          : levers.importTariff > 18
            ? 'Пошлины защитили местных фермеров от дешёвого импорта.'
            : 'Сельское хозяйство работает в штатном режиме.',
    },
    {
      id: 'it_youth',
      name: 'Студенты и IT',
      approval: clamp(
        66 - (levers.internetTariff - 850) * 0.025 + (levers.eduItBudget - 26) * 0.85 - (levers.importTariff - 10) * 0.45 + (airQuality - 60) * 0.28 - infPenalty * 0.5,
        5,
        98,
      ),
      moodNote:
        levers.internetTariff > 1500
          ? 'Дорогой интернет тормозит учёбу и IT-стартапы!'
          : levers.eduItBudget >= 36
            ? 'Гранты и IT-программы ускоряют рост стартапов.'
            : 'Следят за качеством интернета и образования.',
    },
    {
      id: 'pensioners',
      name: 'Пенсионеры',
      approval: clamp(
        58 + (levers.minWage - 22000) * 0.0009 + (levers.socialAgroBudget - 28) * 0.6 - infPenalty * 1.35 - (levers.electricityTariff - 1.25) * 9.5 - blackoutPenalty * 0.9,
        4,
        96,
      ),
      moodNote:
        inflation > 14
          ? 'Инфляция стремительно съедает пенсии!'
          : levers.electricityTariff > 2.6
            ? 'Тяжело оплачивать выросшие счета за электричество.'
            : 'Пенсий хватает на базовые нужды.',
    },
    {
      id: 'industry',
      name: 'Заводы и энергетика',
      approval: clamp(
        58 + (levers.electricityTariff - 1.25) * 8.0 + (levers.energyInfraBudget - 28) * 0.65 - (levers.businessTax - 10) * 0.95 - (levers.keyRate - 10) * 0.9 - blackoutPenalty * 1.1 + (levers.goldExportRate - 45) * 0.25,
        5,
        96,
      ),
      moodNote:
        energyReserve < 0
          ? 'Сети перегружены, цеха встают без электричества!'
          : levers.electricityTariff < 1.1
            ? 'ГЭС и ТЭЦ работают в убыток, не хватает средств на ремонт.'
            : 'Энергосистема и заводы загружены стабильно.',
    },
  ]

  return raw.map((g) => {
    const ap = r0(g.approval)
    const old = prevMap.get(g.id) ?? ap
    return { ...g, approval: ap, delta: ap - old }
  })
}

export function createInitialState(scenarioId = 'sandbox_kg'): StateSimState {
  const preset = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0]
  const levers: PolicyLevers = { ...BASE_LEVERS, ...preset.levers }
  const shocks: ShockModifiers = {
    oilShock: preset.shocks?.oilShock ?? 0,
    winterSeverity: preset.shocks?.winterSeverity ?? 0,
    helicopterCash: preset.shocks?.helicopterCash ?? 0,
    itBoom: preset.shocks?.itBoom ?? 0,
  }

  const gdp = 1250
  const inflation = preset.overrides?.inflation ?? 6.4
  const exchangeRate = 87.5
  const treasury = preset.overrides?.treasury ?? 85
  const debtPctGdp = preset.overrides?.debtPctGdp ?? 44
  const energyReserve = preset.overrides?.energyReserve ?? 14
  const airQuality = 68
  const humanCapital = 52
  const infraLevel = 58
  const unemployment = 5.4
  const shadowEconomy = 24

  const basket = computeBasket(levers, inflation, exchangeRate, humanCapital, gdp)
  const groups = buildGroups(levers, basket, inflation, unemployment, energyReserve, airQuality)
  const approval = preset.overrides?.approval ?? r0(groups.reduce((a, g) => a + g.approval, 0) / groups.length)

  return {
    quarter: 1,
    sandboxMode: preset.sandboxDefault,
    scenarioId: preset.id,
    levers,
    shocks,
    gdp,
    gdpGrowth: 4.2,
    inflation,
    unemployment,
    exchangeRate,
    treasury,
    budgetRevenue: 94.5,
    budgetExpense: 92.0,
    budgetBalance: 2.5,
    debtPctGdp,
    shadowEconomy,
    energyReserve,
    airQuality,
    goldReservesLeft: 100,
    humanCapital,
    infraLevel,
    approval,
    lowApprovalStreak: 0,
    basket,
    groups,
    news: [
      `Сценарий «${preset.title}» запущен. Меняйте любые цены, тарифы и налоги — цепочка последствий видна сразу!`,
    ],
    activeCrises: energyReserve < 0 ? ['⚡ Дефицит электроэнергии (веерные отключения)'] : [],
    failedReason: null,
    victoryReached: false,
    history: [
      {
        quarter: 1,
        gdp,
        gdpGrowth: 4.2,
        inflation,
        exchangeRate,
        approval,
        budgetBalance: 2.5,
        debtPctGdp,
        energyReserve,
      },
    ],
  }
}

/** Advance simulation by 1 quarter with realistic macroeconomic causal equations & lags */
export function stepQuarter(prev: StateSimState, nextLevers?: PolicyLevers): StateSimState {
  const L = nextLevers ?? prev.levers
  const S: ShockModifiers = {
    oilShock: Math.max(0, prev.shocks.oilShock * 0.86),
    winterSeverity: Math.max(0, prev.shocks.winterSeverity * 0.85),
    helicopterCash: Math.max(0, prev.shocks.helicopterCash * 0.65),
    itBoom: Math.max(0, prev.shocks.itBoom * 0.85),
  }

  // 1. Shadow Economy (Laffer Curve: spikes nonlinearly when VAT > 16% or Business Tax > 16% or MinWage outruns productivity)
  const taxBurden = Math.max(0, L.vatRate - 14) * 0.85 + Math.max(0, L.businessTax - 13) * 1.15
  const wageBurden = Math.max(0, (L.minWage - 28000) / 1000) * 0.45
  const targetShadow = clamp(18 + taxBurden * 1.45 + wageBurden - (L.eduItBudget - 24) * 0.15, 10, 68)
  const shadowEconomy = r1(prev.shadowEconomy + (targetShadow - prev.shadowEconomy) * 0.35)

  // 2. Energy System & Infrastructure (tariff self-sufficiency + energy budget vs winter load & GDP growth)
  const elecCostBreakEven = 1.65 + (prev.inflation - 6) * 0.04
  const energySelfFunding = (L.electricityTariff - elecCostBreakEven) * 14
  const energyInvest = (L.energyInfraBudget - 24) * 0.72
  const demandGrowth = (prev.gdp / 1250 - 1) * 18 + S.winterSeverity * 0.65
  const targetEnergy = clamp(14 + energySelfFunding + energyInvest - demandGrowth, -42, 48)
  const energyReserve = r1(prev.energyReserve + (targetEnergy - prev.energyReserve) * 0.42)

  // 3. Human Capital (lagged education + IT + cheap internet!) & Infrastructure
  const internetDrag = Math.max(0, (L.internetTariff - 1100) / 100) * 0.42
  const internetBoost = Math.max(0, (900 - L.internetTariff) / 100) * 0.32
  const humanCapital = r1(clamp(prev.humanCapital + (L.eduItBudget - 24) * 0.16 + internetBoost - internetDrag + S.itBoom * 0.08, 20, 100))
  const infraLevel = r1(clamp(prev.infraLevel + (L.energyInfraBudget - 24) * 0.18 + (energyReserve < 0 ? -1.4 : 0.3), 18, 100))

  // 4. Gold & Natural Resource Depletion + Ecology / Air Quality
  const goldReservesLeft = r1(clamp(prev.goldReservesLeft - L.goldExportRate * 0.032, 0, 100))
  const effectiveGoldExport = goldReservesLeft > 2 ? L.goldExportRate : L.goldExportRate * 0.15
  const carTrafficSmog = Math.max(0, (18 - L.carTax) * 0.45) + Math.max(0, (70 - L.fuelPrice) * 0.18)
  const goldEcoHit = Math.max(0, (L.goldExportRate - 55) * 0.32)
  const targetAir = clamp(74 - carTrafficSmog - goldEcoHit + (L.energyInfraBudget - 26) * 0.25, 18, 96)
  const airQuality = r1(prev.airQuality + (targetAir - prev.airQuality) * 0.35)

  // 5. Inflation (Cost-push: fuel + electricity + VAT + import tariffs; Demand-pull: money printing + helicopter cash + excess minWage; Dampener: key rate)
  const effectiveFuel = L.fuelPrice * (1 + S.oilShock * 0.004)
  const fuelPush = ((effectiveFuel - BASE_LEVERS.fuelPrice) / BASE_LEVERS.fuelPrice) * 7.8
  const elecPush = Math.max(0, (L.electricityTariff - BASE_LEVERS.electricityTariff) * 1.45)
  const vatPush = (L.vatRate - BASE_LEVERS.vatRate) * 0.36
  const importPush = (L.importTariff - BASE_LEVERS.importTariff) * 0.18
  const printingPush = L.moneyPrinting * 1.55 + Math.pow(Math.max(0, L.moneyPrinting - 10), 1.35) * 0.45
  const wageDemandPush = Math.max(0, (L.minWage - 26000) / 1000) * 0.28 + S.helicopterCash * 0.38
  const keyRateCool = (L.keyRate - 10) * 0.48
  const targetInflation = clamp(
    5.4 + fuelPush + elecPush + vatPush + importPush + printingPush + wageDemandPush - keyRateCool,
    -1.5,
    135,
  )
  const inflation = r1(prev.inflation + (targetInflation - prev.inflation) * 0.46)

  // 6. Exchange Rate (сом/$): weakens with inflation & money printing, strengthens with high key rate & gold export FX inflows
  const fxDeltaPct =
    (inflation - 5.5) * 0.0048 +
    L.moneyPrinting * 0.0042 -
    (L.keyRate - 10) * 0.0024 -
    (effectiveGoldExport - 45) * 0.0007
  const exchangeRate = r1(clamp(prev.exchangeRate * (1 + fxDeltaPct), 55, 650))

  // 7. Real GDP Growth (% annualized): driven by human capital, infra, IT/internet; hurt by high taxes, high key rate, blackouts, hyperinflation, Dutch disease
  const blackoutDrag = energyReserve < 0 ? Math.abs(energyReserve) * 0.24 : 0
  const taxDrag = (L.businessTax - 10) * 0.22 + (L.vatRate - 12) * 0.1
  const creditDrag = (L.keyRate - 10) * 0.24
  const infDrag = Math.max(0, inflation - 11) * 0.26
  const eduInfraBoost = (humanCapital - 50) * 0.095 + (infraLevel - 55) * 0.065 + S.itBoom * 0.12
  const internetProd = (850 - L.internetTariff) * 0.0012
  const importProtection = Math.min(1.1, Math.max(-1.2, (L.importTariff - 10) * 0.04)) - Math.max(0, L.importTariff - 25) * 0.08
  const goldGdpBoost = (effectiveGoldExport - 45) * 0.04 - Math.max(0, effectiveGoldExport - 80) * 0.06
  const gdpGrowth = r1(
    clamp(3.6 + eduInfraBoost + internetProd + importProtection + goldGdpBoost - blackoutDrag - taxDrag - creditDrag - infDrag, -14, 14),
  )
  const gdp = r1(Math.max(450, prev.gdp * (1 + gdpGrowth / 400)))

  // 8. Unemployment (%): drops with GDP growth, rises with high business tax / high minWage / blackouts
  const targetUnemp = clamp(
    5.6 - (gdpGrowth - 3.0) * 0.48 + Math.max(0, (L.minWage - 30000) / 1000) * 0.16 + Math.max(0, L.businessTax - 16) * 0.18 + (energyReserve < 0 ? 1.8 : 0),
    1.8,
    28,
  )
  const unemployment = r1(prev.unemployment + (targetUnemp - prev.unemployment) * 0.38)

  // 9. State Budget (Quarterly, млрд сом): Laffer Curve reduces effective tax base via shadowEconomy!
  const formalShare = (100 - shadowEconomy) / 100
  const quarterlyGdp = gdp / 4
  const vatRev = quarterlyGdp * (L.vatRate / 100) * formalShare * 0.92
  const bizRev = quarterlyGdp * (L.businessTax / 100) * formalShare * 0.65
  const exciseRev = (L.fuelPrice - 40) * 0.16 + L.carTax * 0.28 + L.importTariff * 0.42
  const goldRev = effectiveGoldExport * 0.36 * (exchangeRate / 87.5)
  const budgetRevenue = r1(Math.max(15, vatRev + bizRev + exciseRev + goldRev))

  // Subsidies if government forces fuel or electricity far below market/cost!
  const fuelSubsidy = Math.max(0, (62 + S.oilShock * 0.65 - L.fuelPrice) * 0.34)
  const elecSubsidy = Math.max(0, (elecCostBreakEven - L.electricityTariff) * 9.5)
  const socialCost = (L.minWage / 22000) * 26 + L.socialAgroBudget * 0.58
  const debtInterest = (prev.debtPctGdp / 100) * quarterlyGdp * (0.04 + L.keyRate * 0.0025)
  const budgetExpense = r1(
    20 + L.eduItBudget * 0.56 + L.energyInfraBudget * 0.58 + socialCost + fuelSubsidy + elecSubsidy + debtInterest,
  )

  const printingCash = L.moneyPrinting * 0.95
  const budgetBalance = r1(budgetRevenue - budgetExpense)
  let treasury = r1(prev.treasury + budgetBalance + printingCash)
  let debtPctGdp = prev.debtPctGdp
  if (treasury < 0) {
    // Borrow to cover negative treasury
    const borrowed = Math.abs(treasury)
    debtPctGdp = r1(debtPctGdp + (borrowed / gdp) * 100)
    treasury = 0
  } else if (budgetBalance > 4 && debtPctGdp > 15) {
    // Pay down a slice of debt during surplus
    debtPctGdp = r1(Math.max(10, debtPctGdp - (budgetBalance * 0.35 / gdp) * 100))
  }
  // Real GDP growth naturally shrinks debt/GDP ratio slightly
  debtPctGdp = r1(clamp(debtPctGdp / (1 + gdpGrowth / 400), 5, 220))

  // 10. Basket & 6 Population Groups
  const basket = computeBasket(L, inflation, exchangeRate, humanCapital, gdp)
  const groups = buildGroups(L, basket, inflation, unemployment, energyReserve, airQuality, prev.groups)
  const approval = r0(groups.reduce((a, g) => a + g.approval, 0) / groups.length)
  const lowApprovalStreak = approval < 15 ? prev.lowApprovalStreak + 1 : 0

  // 11. Active Crises & Live News Headlines
  const activeCrises: string[] = []
  if (energyReserve < 0) activeCrises.push('⚡ Энергокризис: веерные отключения в кварталах!')
  if (inflation >= 22) activeCrises.push(`🔥 Скачок инфляции (${inflation}%/год): деньги стремительно обесцениваются!`)
  if (approval < 30) activeCrises.push('📢 Массовые митинги на центральной площади!')
  if (shadowEconomy >= 38) activeCrises.push(`🕶️ Кривая Лаффера: ${shadowEconomy}% бизнеса ушло в тень!`)
  if (debtPctGdp >= 85) activeCrises.push(`💣 Долговая яма: госдолг достиг ${debtPctGdp}% ВВП!`)
  if (goldReservesLeft < 15) activeCrises.push('⛏️ Запасы золота на исходе — валютная выручка падает!')
  if (airQuality < 38) activeCrises.push('🌫️ Сильный смог в столице из-за трафика и добычи!')

  const news: string[] = []
  if (L.fuelPrice > prev.levers.fuelPrice + 5) {
    news.push(`⛽ Бензин вырос до ${L.fuelPrice} сом/л → проезд стал ${basket.transit} сом, хлеб ${basket.bread} сом.`)
  } else if (L.fuelPrice < prev.levers.fuelPrice - 5) {
    news.push(`⛽ Бензин снижен до ${L.fuelPrice} сом/л — логистика подешевела, фермеры довольны.`)
  }
  if (L.electricityTariff > prev.levers.electricityTariff + 0.35) {
    news.push(`⚡ Тариф на свет ${L.electricityTariff} сом/кВт·ч: ГЭС получили средства на ремонт, но счета выросли до ${basket.utilities} сом/мес.`)
  }
  if (L.moneyPrinting >= 10) {
    news.push(`🖨️ Печатный станок (${L.moneyPrinting}%) разогнал инфляцию до ${inflation}% и ослабил сом до ${exchangeRate} за $1!`)
  }
  if (L.internetTariff >= 1400) {
    news.push(`📶 Дорогой интернет (${L.internetTariff} сом/мес) тормозит IT-экспорт и онлайн-образование.`)
  }
  if (energyReserve < 0) {
    news.push(`🔌 Нехватка мощности (${energyReserve}%): в жилых районах и цехах отключают свет.`)
  }
  if (news.length === 0) {
    news.push(
      gdpGrowth >= 5
        ? `📈 Экономический подъём: ВВП вырос на +${gdpGrowth}%, средняя зарплата ${basket.avgSalary.toLocaleString('ru-RU')} сом.`
        : `📊 Квартал ${prev.quarter + 1}: ВВП ${gdp} млрд, инфляция ${inflation}%, одобрение ${approval}%.`,
    )
  }

  // 12. Win / Fail checks (ONLY halt when sandboxMode === false; in Sandbox we show crisis alerts but never lock!)
  let failedReason: string | null = null
  if (!prev.sandboxMode) {
    if (debtPctGdp >= 110 && treasury <= 0) {
      failedReason = `Дефолт государства: госдолг достиг ${debtPctGdp}% ВВП, а казна полностью пуста.`
    } else if (lowApprovalStreak >= 2) {
      failedReason = `Отставка правительства: одобрение населения держалось ниже 15% два квартала подряд (причина: ${activeCrises[0] || 'падение уровня жизни'}).`
    } else if (inflation >= 50) {
      failedReason = `Гиперинфляция (${inflation}%/год): национальная валюта потеряла доверие из-за эмиссии или ценового шока.`
    }
  }

  let victoryReached = prev.victoryReached
  if (!victoryReached && !failedReason) {
    if (prev.scenarioId === 'winter_energy' && energyReserve >= 10 && approval >= 45) victoryReached = true
    if (prev.scenarioId === 'fuel_shock' && inflation <= 8 && gdpGrowth >= 2.5) victoryReached = true
    if (prev.scenarioId === 'economic_miracle' && gdp >= 1650 && inflation <= 6.5 && approval >= 65) victoryReached = true
  }

  const nextQ = prev.quarter + 1
  const nextPoint: HistoryPoint = {
    quarter: nextQ,
    gdp,
    gdpGrowth,
    inflation,
    exchangeRate,
    approval,
    budgetBalance,
    debtPctGdp,
    energyReserve,
  }

  return {
    ...prev,
    quarter: nextQ,
    levers: { ...L },
    shocks: S,
    gdp,
    gdpGrowth,
    inflation,
    unemployment,
    exchangeRate,
    treasury,
    budgetRevenue,
    budgetExpense,
    budgetBalance,
    debtPctGdp,
    shadowEconomy,
    energyReserve,
    airQuality,
    goldReservesLeft,
    humanCapital,
    infraLevel,
    approval,
    lowApprovalStreak,
    basket,
    groups,
    news: [...news, ...prev.news].slice(0, 8),
    activeCrises,
    failedReason,
    victoryReached,
    history: [...prev.history, nextPoint].slice(-28),
  }
}

const LEVER_META: Record<keyof PolicyLevers, { label: string; unit: string }> = {
  fuelPrice: { label: 'Цена на бензин / ГСМ', unit: 'сом/л' },
  electricityTariff: { label: 'Тариф на свет', unit: 'сом/кВт·ч' },
  internetTariff: { label: 'Тариф на интернет', unit: 'сом/мес' },
  vatRate: { label: 'НДС', unit: '%' },
  businessTax: { label: 'Налог на бизнес (МСБ)', unit: '%' },
  importTariff: { label: 'Пошлины на импорт', unit: '%' },
  carTax: { label: 'Налог / растаможка авто', unit: '%' },
  keyRate: { label: 'Ключевая ставка ЦБ', unit: '%' },
  moneyPrinting: { label: 'Печатный станок (эмиссия)', unit: '%' },
  minWage: { label: 'Мин. зарплата и пенсии', unit: 'сом' },
  goldExportRate: { label: 'Экспорт золота / недр', unit: '%' },
  eduItBudget: { label: 'Бюджет: Образование и IT', unit: '%' },
  energyInfraBudget: { label: 'Бюджет: ГЭС и дороги', unit: '%' },
  socialAgroBudget: { label: 'Бюджет: Медицина и АПК', unit: '%' },
}

/**
 * Generates an instant, exact "What happens if I change X?" causal chain by running a 2-quarter lookahead comparison
 * between baseline (current state) and the proposed lever change!
 */
export function explainLeverChange(
  current: StateSimState,
  key: keyof PolicyLevers,
  newValue: number,
): CausalChainReport {
  const oldVal = current.levers[key]
  const meta = LEVER_META[key]
  const fmt = (v: number) => `${key === 'electricityTariff' ? v.toFixed(2) : Math.round(v)} ${meta.unit}`

  const base2 = stepQuarter(stepQuarter(current, current.levers), current.levers)
  const altLevers: PolicyLevers = { ...current.levers, [key]: newValue }
  const alt2 = stepQuarter(stepQuarter(current, altLevers), altLevers)

  const dInf = r1(alt2.inflation - base2.inflation)
  const dGdp = r1(alt2.gdpGrowth - base2.gdpGrowth)
  const dApp = alt2.approval - base2.approval
  const dBal = r1(alt2.budgetBalance - base2.budgetBalance)
  const dShadow = r1(alt2.shadowEconomy - base2.shadowEconomy)
  const dEnergy = r1(alt2.energyReserve - base2.energyReserve)
  const dBread = alt2.basket.bread - base2.basket.bread
  const dTransit = alt2.basket.transit - base2.basket.transit
  const dUtil = alt2.basket.utilities - base2.basket.utilities
  const dFx = r1(alt2.exchangeRate - base2.exchangeRate)
  const dAir = r1(alt2.airQuality - base2.airQuality)

  const sgn = (n: number, suffix = '') => `${n > 0 ? '+' : ''}${n}${suffix}`
  const dirUp = newValue >= oldVal

  const steps: CausalNode[] = [
    {
      step: 1,
      icon: '🎛️',
      label: meta.label,
      deltaText: `${fmt(oldVal)} → ${fmt(newValue)}`,
      tone: 'neutral',
    },
  ]

  if (key === 'fuelPrice') {
    steps.push(
      { step: 2, icon: '🚚', label: 'Логистика, проезд и продукты', deltaText: `Проезд ${sgn(dTransit, ' сом')} · Хлеб ${sgn(dBread, ' сом')}`, tone: dirUp ? 'neg' : 'pos' },
      { step: 3, icon: '📈', label: 'Инфляция (ИПЦ)', deltaText: sgn(dInf, '% г/г'), tone: dInf > 0.3 ? 'neg' : dInf < -0.3 ? 'pos' : 'neutral' },
    )
  } else if (key === 'electricityTariff') {
    steps.push(
      { step: 2, icon: '⚡', label: 'Запас энергосети (ГЭС/ТЭЦ)', deltaText: sgn(dEnergy, '%'), tone: dEnergy >= 0 ? 'pos' : 'neg' },
      { step: 3, icon: '💡', label: 'Счета семей за свет', deltaText: sgn(dUtil, ' сом/мес'), tone: dUtil > 0 ? 'neg' : 'pos' },
    )
  } else if (key === 'vatRate' || key === 'businessTax') {
    steps.push(
      { step: 2, icon: '🕶️', label: 'Теневая экономика (кривая Лаффера)', deltaText: sgn(dShadow, '%'), tone: dShadow > 0.5 ? 'warn' : 'pos' },
      { step: 3, icon: '💰', label: 'Бюджет и рост ВВП', deltaText: `Бюджет ${sgn(dBal, ' млрд')} · ВВП ${sgn(dGdp, '%')}`, tone: dGdp < -0.3 ? 'neg' : 'pos' },
    )
  } else if (key === 'moneyPrinting') {
    steps.push(
      { step: 2, icon: '🔥', label: 'Инфляция и курс доллара', deltaText: `Инфляция ${sgn(dInf, '%')} · Доллар ${sgn(dFx, ' сом')}`, tone: dInf > 0.5 ? 'neg' : 'pos' },
      { step: 3, icon: '🛒', label: 'Удар по ценам корзины', deltaText: `Хлеб ${sgn(dBread, ' сом')} · Остаток ${sgn(alt2.basket.disposable - base2.basket.disposable, ' сом')}`, tone: 'warn' },
    )
  } else if (key === 'internetTariff') {
    steps.push(
      { step: 2, icon: '💻', label: 'IT-сектор и человеческий капитал', deltaText: `Рост ВВП ${sgn(dGdp, '%')} · Капитал ${sgn(r1(alt2.humanCapital - base2.humanCapital))}`, tone: dirUp ? 'neg' : 'pos' },
      { step: 3, icon: '🎓', label: 'Реакция студентов и IT', deltaText: sgn((alt2.groups.find((g) => g.id === 'it_youth')?.approval ?? 0) - (base2.groups.find((g) => g.id === 'it_youth')?.approval ?? 0), '%'), tone: dirUp ? 'neg' : 'pos' },
    )
  } else if (key === 'carTax') {
    steps.push(
      { step: 2, icon: '🌫️', label: 'Воздух в городе и трафик', deltaText: `Экология ${sgn(dAir)} · Проезд ${sgn(dTransit, ' сом')}`, tone: dAir >= 0 ? 'pos' : 'warn' },
      { step: 3, icon: '💰', label: 'Сборы в бюджет', deltaText: sgn(dBal, ' млрд/кв'), tone: dBal >= 0 ? 'pos' : 'neg' },
    )
  } else if (key === 'goldExportRate') {
    steps.push(
      { step: 2, icon: '💵', label: 'Валюта и бюджет (экспорт золота)', deltaText: `Бюджет ${sgn(dBal, ' млрд')} · Доллар ${sgn(dFx, ' сом')}`, tone: dBal >= 0 ? 'pos' : 'warn' },
      { step: 3, icon: '⛰️', label: 'Запасы недр и экология', deltaText: `Экология ${sgn(dAir)} · Запас ${alt2.goldReservesLeft}%`, tone: dAir < 0 ? 'warn' : 'pos' },
    )
  } else if (key === 'keyRate') {
    steps.push(
      { step: 2, icon: '🏦', label: 'Инфляция и курс сома', deltaText: `Инфляция ${sgn(dInf, '%')} · Доллар ${sgn(dFx, ' сом')}`, tone: dInf <= 0 ? 'pos' : 'neg' },
      { step: 3, icon: '🏗️', label: 'Кредиты и рост ВВП', deltaText: `ВВП ${sgn(dGdp, '%')} · Аренда ${sgn(alt2.basket.rent1Br - base2.basket.rent1Br, ' сом')}`, tone: dGdp < 0 ? 'warn' : 'pos' },
    )
  } else {
    steps.push(
      { step: 2, icon: '📊', label: 'Инфляция и ВВП (прогноз 2 кв.)', deltaText: `Инфляция ${sgn(dInf, '%')} · ВВП ${sgn(dGdp, '%')}`, tone: dGdp >= 0 && dInf <= 0.5 ? 'pos' : 'warn' },
      { step: 3, icon: '💰', label: 'Баланс бюджета', deltaText: sgn(dBal, ' млрд/кв'), tone: dBal >= 0 ? 'pos' : 'neg' },
    )
  }

  steps.push({
    step: 4,
    icon: dApp >= 0 ? '😊' : '😠',
    label: 'Итог: Одобрение граждан',
    deltaText: `${sgn(dApp, '%')} (до ${alt2.approval}%)`,
    tone: dApp > 0 ? 'pos' : dApp < -1 ? 'neg' : 'neutral',
  })

  const winners: string[] = []
  const losers: string[] = []
  if (dBal >= 1.5) winners.push(`Бюджет (${sgn(dBal, ' млрд/кв')})`)
  if (dBal <= -1.5) losers.push(`Бюджет (${sgn(dBal, ' млрд/кв')})`)
  if (dEnergy >= 3) winners.push(`Энергосистема (${sgn(dEnergy, '%')})`)
  if (dEnergy <= -3) losers.push(`Энергосистема (риск отключений)`)
  for (const g of alt2.groups) {
    const baseG = base2.groups.find((x) => x.id === g.id)
    const diff = g.approval - (baseG?.approval ?? g.approval)
    if (diff >= 2) winners.push(`${g.name} (+${diff}%)`)
    else if (diff <= -2) losers.push(`${g.name} (${diff}%)`)
  }
  if (winners.length === 0) winners.push('Без резких выгодоприобретателей')
  if (losers.length === 0) losers.push('Без серьёзных потерь')

  const summary =
    dInf > 2
      ? `Осторожно: за 2 квартала инфляция вырастет на +${dInf}%, корзина семьи подорожает.`
      : dBal < -4
        ? `Нагрузка на казну: дефицит усилится на ${dBal} млрд сом за квартал.`
        : dGdp > 0.4
          ? `Реформа ускорит рост ВВП на +${dGdp}% в год.`
          : `Сдержанный эффект: одобрение ${sgn(dApp, '%')}, бюджет ${sgn(dBal, ' млрд')}.`

  return {
    leverKey: key,
    leverLabel: meta.label,
    fromVal: fmt(oldVal),
    toVal: fmt(newValue),
    summary,
    steps,
    winners: winners.slice(0, 3),
    losers: losers.slice(0, 3),
  }
}

export function applySandboxShock(
  state: StateSimState,
  shock: 'oil' | 'winter' | 'helicopter' | 'it_boom' | 'bailout',
): StateSimState {
  if (shock === 'oil') {
    return {
      ...state,
      shocks: { ...state.shocks, oilShock: clamp(state.shocks.oilShock + 50, 0, 80) },
      levers: { ...state.levers, fuelPrice: clamp(Math.round(state.levers.fuelPrice * 1.35), 45, 150) },
      news: ['🌍 ШОК: Мировые цены на нефть взлетели на +50%! Бензин и логистика резко дорожают.', ...state.news].slice(0, 8),
    }
  }
  if (shock === 'winter') {
    return {
      ...state,
      shocks: { ...state.shocks, winterSeverity: clamp(state.shocks.winterSeverity + 40, 0, 60) },
      energyReserve: r1(state.energyReserve - 16),
      news: ['❄️ ШОК: Аномально суровая зима! Нагрузка на ГЭС и ТЭЦ выросла на +40%.', ...state.news].slice(0, 8),
    }
  }
  if (shock === 'helicopter') {
    return {
      ...state,
      shocks: { ...state.shocks, helicopterCash: clamp(state.shocks.helicopterCash + 45, 0, 75) },
      treasury: r1(Math.max(0, state.treasury - 40)),
      approval: clamp(state.approval + 8, 0, 100),
      news: ['💸 ШОК: Всем гражданам раздали по 100 000 сом! Впереди скачок спроса и инфляции.', ...state.news].slice(0, 8),
    }
  }
  if (shock === 'it_boom') {
    return {
      ...state,
      shocks: { ...state.shocks, itBoom: clamp(state.shocks.itBoom + 25, 0, 45) },
      humanCapital: r1(clamp(state.humanCapital + 6, 0, 100)),
      news: ['🚀 ШОК: В страну зашли крупные IT-инвесторы и технопарки! Растёт экспорт услуг.', ...state.news].slice(0, 8),
    }
  }
  // bailout: replenish treasury in sandbox
  return {
    ...state,
    treasury: r1(state.treasury + 60),
    news: ['🏦 ПЕСОЧНИЦА: В казну добавлено +60 млрд сом (внешний грант / резерв).', ...state.news].slice(0, 8),
  }
}

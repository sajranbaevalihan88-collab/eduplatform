/**
 * Core TypeScript definitions for «ЭС: Симулятор Президента» (/games/president-sim).
 */

export type ResourceId =
  | 'food'
  | 'energy'
  | 'fuel'
  | 'gold'
  | 'metals'
  | 'goods'
  | 'electronics'
  | 'weapons'

export type BuildingId =
  | 'farm'
  | 'power_plant'
  | 'mine'
  | 'refinery'
  | 'factory'
  | 'it_park'
  | 'hospital'
  | 'arms_plant'

export type LawId =
  | 'it_tax_holiday'
  | 'free_healthcare'
  | 'anti_corruption'
  | 'contract_army'
  | 'eco_standards'
  | 'free_press'
  | 'agro_subsidies'
  | 'border_control'
  | 'digital_gov'
  | 'price_monitoring'

export type IdeologyId = 'democracy' | 'free_market' | 'social_dem' | 'technocracy' | 'autocracy'

export type MinisterDept = 'finance' | 'energy' | 'defense' | 'science' | 'interior'
export type MinisterTier = 0 | 1 | 2 // 0 = Базовый, 1 = Профи, 2 = Топ-эксперт

export type TechId =
  | 'green_energy'
  | 'ai_gov'
  | 'agrotech'
  | 'drones'
  | 'cyber_shield'
  | 'smart_logistics'
  | 'nanomed'
  | 'satellites'

export type MilitaryUnitId = 'infantry' | 'armor' | 'aviation' | 'air_defense' | 'drones_unit'

export interface PolicyLevers {
  fuelPrice: number         // сом/л (45..150)
  electricityTariff: number // сом/кВт·ч (0.8..5.5)
  internetTariff: number    // сом/мес (300..2500)
  vatRate: number           // НДС % (0..28)
  businessTax: number       // Налог на МСБ % (2..35)
  importTariff: number      // Пошлины % (0..45)
  carTax: number            // Налог на авто % (0..50)
  keyRate: number           // Ключевая ставка % (3..28)
  moneyPrinting: number     // Эмиссия % (0..35)
  minWage: number           // Мин. зарплата / пенсии (10000..65000 сом)
}

export interface CitizenBasket {
  bread: number
  meatKg: number
  transit: number
  utilities: number
  internet: number
  rent: number
  avgSalary: number
  monthlyCost: number
  disposable: number
}

export interface PriceImpactStep {
  step: number
  icon: string
  title: string
  delta: string
  tone: 'pos' | 'neg' | 'warn' | 'neutral'
}

export interface PriceImpactPreview {
  key: keyof PolicyLevers
  label: string
  fromText: string
  toText: string
  steps: PriceImpactStep[]
  winners: string[]
  losers: string[]
}

export interface CountrySeed {
  id: string
  name: string
  flag: string
  capital: string
  region: 'Центральная Азия' | 'Евразия' | 'Восток' | 'Запад'
  color: string
  /** SVG map coordinates (viewBox 0 0 1000 520) */
  mapX: number
  mapY: number
  polygon: string
  neighbors: string[]
  startGdp: number        // $ млрд
  startPop: number        // млн чел
  startTreasury: number   // $ млн (игровые единицы; для КР дублируем курс в сомах)
  startArmy: number       // индекс военной мощи
  startResources: Record<ResourceId, number>
  startBuildings: Record<BuildingId, number>
  specialty: string
}

export interface CountryState {
  id: string
  name: string
  flag: string
  capital: string
  region: CountrySeed['region']
  color: string
  gdp: number           // $ млрд
  population: number    // млн
  armyPower: number     // боевая мощь
  relations: number     // -100..+100 к игроку
  embassy: boolean
  tradePact: boolean
  nonAggression: boolean
  alliance: boolean
  sanctionsOnUs: boolean
  ourSanctions: boolean
  atWar: boolean
  annexedByPlayer: boolean
  warScore: number      // -100..+100 прогресс текущей войны
}

export interface BuildingDef {
  id: BuildingId
  name: string
  icon: string
  cost: number          // $ млн
  upkeep: number        // $ млн / мес
  produces: Partial<Record<ResourceId, number>>
  consumes?: Partial<Record<ResourceId, number>>
  gdpBonus: number      // $ млрд/мес прироста
  desc: string
}

export interface LawDef {
  id: LawId
  name: string
  icon: string
  costPerMonth: number  // $ млн / мес
  approvalMod: number
  gdpMod: number
  corruptionMod: number
  ecoMod: number
  armyMod: number
  desc: string
}

export interface IdeologyDef {
  id: IdeologyId
  name: string
  icon: string
  gdpMod: number
  approvalMod: number
  taxEffMod: number
  armyMod: number
  desc: string
}

export interface TechDef {
  id: TechId
  name: string
  icon: string
  scienceCost: number
  moneyCost: number
  desc: string
  effectText: string
}

export interface EventOption {
  label: string
  hint: string
  treasuryDelta?: number
  approvalDelta?: number
  stabilityDelta?: number
  inflationDelta?: number
  corruptionDelta?: number
  energyDelta?: number
  gdpPctDelta?: number
  relationsAllDelta?: number
  resourceDelta?: Partial<Record<ResourceId, number>>
}

export interface GameEvent {
  id: string
  title: string
  icon: string
  category: 'Экономика' | 'Энергетика' | 'Общество' | 'Дипломатия' | 'Безопасность'
  description: string
  options: [EventOption, EventOption, EventOption]
}

export interface BattleReport {
  targetId: string
  targetName: string
  won: boolean
  ourPower: number
  enemyPower: number
  ourLosses: number
  enemyLosses: number
  warScoreGain: number
  summary: string
}

export interface HistorySample {
  turn: number
  label: string
  gdp: number
  treasury: number
  inflation: number
  approval: number
  armyPower: number
}

export interface PresidentGameState {
  version: number
  turn: number           // 1 = Янв 2026
  year: number
  month: number          // 1..12
  playerCountryId: string
  sandboxMode: boolean
  peacefulMode: boolean
  // Core national stats
  treasury: number       // $ млн
  monthlyRevenue: number
  monthlyExpense: number
  monthlyBalance: number
  imfDebt: number        // $ млн (кредит МВФ)
  gdp: number            // $ млрд
  gdpGrowth: number      // % г/г
  population: number     // млн
  inflation: number      // % г/г
  exchangeRate: number   // сом / $1
  shadowEconomy: number  // %
  approval: number       // 0..100
  stability: number      // 0..100
  corruption: number     // 0..100 (ниже = лучше)
  ecology: number        // 0..100 (выше = чище)
  sciencePoints: number
  energyBalance: number  // профицит/дефицит энергии
  // Detailed policies & citizen basket
  levers: PolicyLevers
  basket: CitizenBasket
  // Economy & assets
  resources: Record<ResourceId, number>
  netResources: Record<ResourceId, number>
  marketPrices: Record<ResourceId, number>
  buildings: Record<BuildingId, number>
  // Politics
  ideology: IdeologyId
  laws: Record<LawId, boolean>
  ministers: Record<MinisterDept, MinisterTier>
  unlockedTechs: TechId[]
  // Military
  units: Record<MilitaryUnitId, number>
  armyPower: number
  // World & Diplomacy
  countries: Record<string, CountryState>
  // Events & Logs
  pendingEvent: GameEvent | null
  lastBattle: BattleReport | null
  news: string[]
  crises: string[]
  lowApprovalMonths: number
  gameOverReason: string | null
  victoryReached: boolean
  history: HistorySample[]
}

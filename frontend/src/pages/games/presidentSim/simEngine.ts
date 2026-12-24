import {
  BattleReport,
  BuildingId,
  CitizenBasket,
  CountryState,
  IdeologyId,
  LawId,
  MilitaryUnitId,
  MinisterDept,
  MinisterTier,
  PolicyLevers,
  PresidentGameState,
  PriceImpactPreview,
  PriceImpactStep,
  ResourceId,
  TechId,
} from './types'
import {
  BASE_POLICY_LEVERS,
  BUILDINGS,
  GAME_EVENTS,
  IDEOLOGIES,
  LAWS,
  MILITARY_UNITS,
  MINISTER_TIER_COST,
  RESOURCE_META,
  TECHS,
  WORLD_COUNTRIES,
} from './worldData'

export const SAVE_STORAGE_KEY = 'edu-president-sim-save-v1'
export const BEST_STORAGE_KEY = 'edu-es4-best'

const MONTHS_RU = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (v: number) => Math.round(v * 10) / 10
const r0 = (v: number) => Math.round(v)

export function formatGameDate(year: number, month: number): string {
  return `${MONTHS_RU[(month - 1) % 12]} ${year}`
}

export function computeCitizenBasket(
  levers: PolicyLevers,
  inflation: number,
  exchangeRate: number,
  gdpRatio: number,
  laws: Record<LawId, boolean>,
): CitizenBasket {
  const fuelRatio = levers.fuelPrice / BASE_POLICY_LEVERS.fuelPrice
  const elecRatio = levers.electricityTariff / BASE_POLICY_LEVERS.electricityTariff
  const vatFactor = (100 + levers.vatRate) / (100 + BASE_POLICY_LEVERS.vatRate)
  const fxFactor = exchangeRate / 87.5
  const infFactor = 1 + Math.max(-0.08, (inflation - 6) * 0.015)
  const agroRelief = laws.agro_subsidies ? 0.9 : 1.0
  const priceCap = laws.price_monitoring ? 0.94 : 1.0

  const bread = r0(clamp(35 * (0.55 + 0.25 * fuelRatio + 0.2 * elecRatio) * vatFactor * infFactor * agroRelief * priceCap, 18, 500))
  const meatKg = r0(clamp(620 * (0.62 + 0.38 * fuelRatio) * vatFactor * (0.72 + 0.28 * fxFactor) * infFactor * agroRelief * priceCap, 350, 7000))
  const transit = r0(clamp(20 * (0.45 + 0.55 * fuelRatio) * (1 + (levers.carTax - 12) * 0.004) * infFactor, 10, 250))
  const utilities = r0(clamp(1650 * (0.38 + 0.62 * elecRatio) * infFactor, 850, 20000))
  const internet = r0(levers.internetTariff)
  const rent = r0(clamp(26000 * (0.65 + 0.35 * fxFactor) * (1 + (levers.keyRate - 10) * 0.007) * infFactor, 12000, 250000))
  const avgSalary = r0(
    clamp(36500 * Math.max(0.6, gdpRatio) * (1 + Math.max(0, inflation - 6) * 0.006) + (levers.minWage - 22000) * 0.42, 16000, 340000),
  )
  const monthlyCost = r0(bread * 45 + meatKg * 7 + transit * 60 + utilities + internet + rent * 0.48 + 4000 * vatFactor * fxFactor)
  return { bread, meatKg, transit, utilities, internet, rent, avgSalary, monthlyCost, disposable: avgSalary - monthlyCost }
}

export function calcArmyPower(
  units: Record<MilitaryUnitId, number>,
  ideology: IdeologyId,
  laws: Record<LawId, boolean>,
  defenseTier: MinisterTier,
  unlockedTechs: TechId[],
): number {
  const raw =
    units.infantry * MILITARY_UNITS.infantry.power +
    units.armor * MILITARY_UNITS.armor.power +
    units.aviation * MILITARY_UNITS.aviation.power +
    units.air_defense * MILITARY_UNITS.air_defense.power +
    units.drones_unit * MILITARY_UNITS.drones_unit.power

  const ideoMod = IDEOLOGIES.find((i) => i.id === ideology)?.armyMod ?? 0
  const lawMod = (laws.contract_army ? 14 : 0) + (laws.border_control ? 4 : 0)
  const techMod = (unlockedTechs.includes('drones') ? 22 : 0) + (unlockedTechs.includes('satellites') ? 10 : 0)
  const minMod = defenseTier * 9
  return r0(raw * (1 + (ideoMod + lawMod + techMod + minMod) / 100))
}

export function createNewGame(
  playerCountryId = 'kg',
  sandboxMode = true,
  peacefulMode = false,
): PresidentGameState {
  const seed = WORLD_COUNTRIES.find((c) => c.id === playerCountryId) ?? WORLD_COUNTRIES[0]
  const countries: Record<string, CountryState> = {}
  for (const c of WORLD_COUNTRIES) {
    const isNeighbor = seed.neighbors.includes(c.id)
    const baseRel = c.id === seed.id ? 100 : isNeighbor ? 35 : 15
    countries[c.id] = {
      id: c.id,
      name: c.name,
      flag: c.flag,
      capital: c.capital,
      region: c.region,
      color: c.color,
      gdp: c.startGdp,
      population: c.startPop,
      armyPower: c.startArmy,
      relations: baseRel,
      embassy: isNeighbor,
      tradePact: c.id === 'kz' || c.id === 'uz' || c.id === 'ru',
      nonAggression: isNeighbor,
      alliance: false,
      sanctionsOnUs: false,
      ourSanctions: false,
      atWar: false,
      annexedByPlayer: false,
      warScore: 0,
    }
  }

  const laws: Record<LawId, boolean> = {
    it_tax_holiday: false,
    free_healthcare: false,
    anti_corruption: false,
    contract_army: false,
    eco_standards: false,
    free_press: true,
    agro_subsidies: false,
    border_control: false,
    digital_gov: true,
    price_monitoring: false,
  }

  const scaleArmy = Math.max(1, Math.round(seed.startArmy / 140))
  const units: Record<MilitaryUnitId, number> = {
    infantry: 3 * scaleArmy,
    armor: 1 * scaleArmy,
    aviation: scaleArmy >= 3 ? Math.round(scaleArmy * 0.6) : 0,
    air_defense: 1 * Math.max(1, Math.floor(scaleArmy / 2)),
    drones_unit: 0,
  }

  const marketPrices: Record<ResourceId, number> = {
    food: RESOURCE_META.food.basePrice,
    energy: RESOURCE_META.energy.basePrice,
    fuel: RESOURCE_META.fuel.basePrice,
    gold: RESOURCE_META.gold.basePrice,
    metals: RESOURCE_META.metals.basePrice,
    goods: RESOURCE_META.goods.basePrice,
    electronics: RESOURCE_META.electronics.basePrice,
    weapons: RESOURCE_META.weapons.basePrice,
  }

  const levers = { ...BASE_POLICY_LEVERS }
  const basket = computeCitizenBasket(levers, 6.2, 87.5, 1.0, laws)
  const armyPower = calcArmyPower(units, 'democracy', laws, 0, [])
  countries[seed.id].armyPower = armyPower

  return {
    version: 1,
    turn: 1,
    year: 2026,
    month: 1,
    playerCountryId: seed.id,
    sandboxMode,
    peacefulMode,
    treasury: seed.startTreasury,
    monthlyRevenue: r1(seed.startTreasury * 0.24),
    monthlyExpense: r1(seed.startTreasury * 0.2),
    monthlyBalance: r1(seed.startTreasury * 0.04),
    imfDebt: 0,
    gdp: seed.startGdp,
    gdpGrowth: 4.5,
    population: seed.startPop,
    inflation: 6.2,
    exchangeRate: 87.5,
    shadowEconomy: 22,
    approval: 66,
    stability: 72,
    corruption: 34,
    ecology: 68,
    sciencePoints: 25,
    energyBalance: 14,
    levers,
    basket,
    resources: { ...seed.startResources },
    netResources: { food: 6, energy: 8, fuel: 2, gold: 4, metals: 4, goods: 5, electronics: 3, weapons: 2 },
    marketPrices,
    buildings: { ...seed.startBuildings },
    ideology: 'democracy',
    laws,
    ministers: { finance: 0, energy: 0, defense: 0, science: 0, interior: 0 },
    unlockedTechs: [],
    units,
    armyPower,
    countries,
    pendingEvent: null,
    lastBattle: null,
    news: [
      `${seed.flag} Вы возглавили государство ${seed.name} (${seed.capital})! ${sandboxMode ? 'Режим Песочницы: полный контроль.' : 'Режим Карьеры Президента.'}`,
    ],
    crises: [],
    lowApprovalMonths: 0,
    gameOverReason: null,
    victoryReached: false,
    history: [
      { turn: 1, label: 'Янв 2026', gdp: seed.startGdp, treasury: seed.startTreasury, inflation: 6.2, approval: 66, armyPower },
    ],
  }
}

export function advanceMonth(prev: PresidentGameState, overrideLevers?: PolicyLevers): PresidentGameState {
  if (prev.gameOverReason && !prev.sandboxMode) return prev
  const L = overrideLevers ?? prev.levers
  const seed = WORLD_COUNTRIES.find((c) => c.id === prev.playerCountryId) ?? WORLD_COUNTRIES[0]
  const ideo = IDEOLOGIES.find((i) => i.id === prev.ideology) ?? IDEOLOGIES[0]

  // 1. Resource Production & Consumption from Buildings + Techs + Ministers
  const net: Record<ResourceId, number> = {
    food: 0, energy: 0, fuel: 0, gold: 0, metals: 0, goods: 0, electronics: 0, weapons: 0,
  }
  let buildingUpkeep = 0
  let buildingGdpDelta = 0
  for (const b of BUILDINGS) {
    const cnt = prev.buildings[b.id] || 0
    if (cnt <= 0) continue
    buildingUpkeep += cnt * b.upkeep
    buildingGdpDelta += cnt * b.gdpBonus
    for (const [rk, amt] of Object.entries(b.produces)) {
      let mult = 1.0
      if (rk === 'food' && (prev.unlockedTechs.includes('agrotech') || prev.laws.agro_subsidies)) mult += 0.25
      if (rk === 'energy' && prev.unlockedTechs.includes('green_energy')) mult += 0.25
      if (rk === 'energy') mult += prev.ministers.energy * 0.14
      net[rk as ResourceId] += Math.round((amt || 0) * cnt * mult)
    }
    if (b.consumes) {
      for (const [rk, amt] of Object.entries(b.consumes)) {
        net[rk as ResourceId] -= (amt || 0) * cnt
      }
    }
  }

  // Population & Army consumption (scales cleanly with country size)
  const popScale = Math.max(1, Math.pow(prev.population / 7.2, 0.55))
  net.food -= Math.round(28 * popScale)
  net.energy -= Math.round((26 + Math.max(0, 1.4 - L.electricityTariff) * 14) * popScale)
  net.fuel -= Math.round(12 * popScale)
  net.goods -= Math.round(14 * popScale)

  // Apply net resources to stockpiles
  const resources: Record<ResourceId, number> = { ...prev.resources }
  for (const rk of Object.keys(resources) as ResourceId[]) {
    resources[rk] = Math.max(0, Math.round(resources[rk] + net[rk]))
  }
  const foodShortage = resources.food === 0 && net.food < 0
  const energyShortage = resources.energy === 0 && net.energy < 0
  const fuelShortage = resources.fuel === 0 && net.fuel < 0
  const energyBalance = r0(net.energy + (L.electricityTariff - 1.25) * 10 + prev.ministers.energy * 6)

  // 2. Laws & Ministers Aggregate Modifiers
  let lawsCost = 0
  let lawsApproval = 0
  let lawsGdp = 0
  let lawsCorr = 0
  let lawsEco = 0
  for (const lw of LAWS) {
    if (!prev.laws[lw.id]) continue
    lawsCost += lw.costPerMonth
    lawsApproval += lw.approvalMod
    lawsGdp += lw.gdpMod
    lawsCorr += lw.corruptionMod
    lawsEco += lw.ecoMod
  }
  const ministerCost = (Object.values(prev.ministers) as MinisterTier[]).reduce<number>((s, t) => s + MINISTER_TIER_COST[t], 0)
  const unitUpkeep = (Object.keys(prev.units) as MilitaryUnitId[]).reduce((s, u) => s + prev.units[u] * MILITARY_UNITS[u].upkeep, 0)

  // 3. Shadow Economy (Laffer Curve) & Corruption & Ecology
  const taxStress = Math.max(0, L.vatRate - 14) * 0.9 + Math.max(0, L.businessTax - 13) * 1.15
  const techShadowCut = (prev.unlockedTechs.includes('ai_gov') ? 8 : 0) + (prev.laws.digital_gov ? 3 : 0) + (prev.laws.border_control ? 3 : 0)
  const targetShadow = clamp(18 + taxStress * 1.4 + Math.max(0, (L.minWage - 30000) / 1000) * 0.4 - techShadowCut, 8, 68)
  const shadowEconomy = r1(prev.shadowEconomy + (targetShadow - prev.shadowEconomy) * 0.3)

  const targetCorr = clamp(32 + lawsCorr - prev.ministers.interior * 5 - (prev.unlockedTechs.includes('ai_gov') ? 10 : 0) + (prev.ideology === 'autocracy' ? 8 : 0), 4, 85)
  const corruption = r1(prev.corruption + (targetCorr - prev.corruption) * 0.2)

  const targetEco = clamp(68 + lawsEco + (prev.unlockedTechs.includes('green_energy') ? 8 : 0) - prev.buildings.factory * 1.4 - prev.buildings.mine * 1.5 + (L.carTax - 12) * 0.35, 15, 98)
  const ecology = r1(prev.ecology + (targetEco - prev.ecology) * 0.25)

  // 4. Inflation & Exchange Rate (Real Causal Chain!)
  const fuelInfMul = prev.unlockedTechs.includes('smart_logistics') ? 0.7 : 1.0
  const fuelPush = ((L.fuelPrice - BASE_POLICY_LEVERS.fuelPrice) / BASE_POLICY_LEVERS.fuelPrice) * 7.8 * fuelInfMul
  const elecPush = Math.max(0, (L.electricityTariff - 1.25) * 1.5)
  const vatPush = (L.vatRate - 12) * 0.38
  const importPush = (L.importTariff - 10) * 0.18
  const printingPush = L.moneyPrinting * 1.65 + Math.pow(Math.max(0, L.moneyPrinting - 10), 1.35) * 0.5
  const wagePush = Math.max(0, (L.minWage - 26000) / 1000) * 0.28
  const shortagePush = (foodShortage ? 4.5 : 0) + (fuelShortage ? 3.5 : 0)
  const keyRateCool = (L.keyRate - 10) * 0.52 + prev.ministers.finance * 0.8
  const targetInf = clamp(5.5 + fuelPush + elecPush + vatPush + importPush + printingPush + wagePush + shortagePush - keyRateCool, -1.5, 140)
  const inflation = r1(prev.inflation + (targetInf - prev.inflation) * 0.38)

  const fxDelta = (inflation - 5.5) * 0.0042 + L.moneyPrinting * 0.004 - (L.keyRate - 10) * 0.0022 - (net.gold > 0 ? 0.0015 : 0)
  const exchangeRate = r1(clamp(prev.exchangeRate * (1 + fxDelta), 50, 750))

  // 5. GDP & Population & Science
  const allCountries = Object.values(prev.countries)
  const tradePacts = allCountries.filter((c) => c.tradePact && c.id !== prev.playerCountryId).length
  const sanctionsCount = allCountries.filter((c) => c.sanctionsOnUs).length
  const warsCount = allCountries.filter((c) => c.atWar).length

  const internetImpact = (850 - L.internetTariff) * 0.0012
  const taxDrag = (L.businessTax - 10) * 0.22 + (L.vatRate - 12) * 0.09
  const creditDrag = (L.keyRate - 10) * 0.22
  const techGdp = (prev.unlockedTechs.includes('smart_logistics') ? 0.4 : 0) + (prev.unlockedTechs.includes('satellites') ? 0.8 : 0)
  const gdpGrowth = r1(
    clamp(
      3.0 +
        ideo.gdpMod +
        lawsGdp +
        techGdp +
        internetImpact +
        tradePacts * 0.22 +
        prev.ministers.science * 0.3 -
        taxDrag -
        creditDrag -
        Math.max(0, inflation - 11) * 0.24 -
        sanctionsCount * 0.8 -
        warsCount * 1.4 -
        (energyShortage ? 3.2 : 0),
      -15,
      15,
    ),
  )
  const gdp = r1(Math.max(seed.startGdp * 0.35, prev.gdp * (1 + gdpGrowth / 1200) + buildingGdpDelta * 0.05))
  const popGrowth = (0.0008 + prev.buildings.hospital * 0.00018 + (prev.unlockedTechs.includes('nanomed') ? 0.0004 : 0) - (foodShortage ? 0.002 : 0))
  const population = r1(Math.max(0.5, prev.population * (1 + popGrowth)))

  const scienceGain = r0(
    (6 + prev.buildings.it_park * 6 + prev.ministers.science * 5 + Math.max(0, (1000 - L.internetTariff) / 100)) *
      (prev.ideology === 'technocracy' ? 1.3 : 1.0) *
      (prev.unlockedTechs.includes('satellites') ? 1.15 : 1.0),
  )
  const sciencePoints = prev.sciencePoints + Math.max(2, scienceGain)

  // 6. State Budget ($ млн / месяц)
  const formalFactor = (100 - shadowEconomy) / 100
  const corrLeak = 1 - corruption * 0.0038
  const taxBase = Math.max(120, Math.pow(gdp, 0.72) * 32)
  const vatRev = taxBase * (L.vatRate / 12) * 0.45 * formalFactor
  const bizRev = taxBase * (L.businessTax / 10) * 0.35 * formalFactor
  const exciseRev = (L.fuelPrice - 40) * 0.9 + L.carTax * 1.4 + L.importTariff * 1.5
  const tradeBonus = 1 + tradePacts * 0.05 - sanctionsCount * 0.08 + ideo.taxEffMod + prev.ministers.finance * 0.06
  const monthlyRevenue = r1(Math.max(40, (vatRev + bizRev + exciseRev) * corrLeak * Math.max(0.4, tradeBonus)))

  const imfInterest = r1(prev.imfDebt * 0.012)
  const socialBill = r1((L.minWage / 22000) * Math.max(45, taxBase * 0.25))
  const subsidyBill = r1(Math.max(0, 62 - L.fuelPrice) * 1.8 + Math.max(0, 1.5 - L.electricityTariff) * 32)
  const monthlyExpense = r1(buildingUpkeep + lawsCost + ministerCost + unitUpkeep + socialBill + subsidyBill + imfInterest)
  const printBonus = L.moneyPrinting * 4.5
  const monthlyBalance = r1(monthlyRevenue - monthlyExpense)
  const treasury = r1(prev.treasury + monthlyBalance + printBonus)

  // 7. Citizen Basket, Approval & Stability
  const basket = computeCitizenBasket(L, inflation, exchangeRate, gdp / seed.startGdp, prev.laws)
  const realIncomeBoost = clamp((basket.disposable / Math.max(12000, basket.monthlyCost)) * 22, -22, 18)
  const targetApproval = clamp(
    58 +
      ideo.approvalMod +
      lawsApproval +
      realIncomeBoost +
      prev.buildings.hospital * 1.4 +
      (prev.unlockedTechs.includes('nanomed') ? 8 : 0) -
      Math.max(0, inflation - 8) * 1.5 -
      (L.fuelPrice - 66) * 0.22 -
      (L.electricityTariff - 1.25) * 5.2 -
      (L.internetTariff - 850) * 0.008 -
      (L.carTax - 12) * 0.2 -
      (energyShortage ? 14 : 0) -
      (foodShortage ? 16 : 0) -
      warsCount * 6,
    3,
    98,
  )
  const approval = r0(prev.approval + (targetApproval - prev.approval) * 0.35)
  const targetStab = clamp(
    60 + (approval - 50) * 0.55 + prev.ministers.interior * 6 + (prev.unlockedTechs.includes('cyber_shield') ? 5 : 0) - corruption * 0.25 - warsCount * 8 - (energyShortage ? 10 : 0),
    5,
    99,
  )
  const stability = r0(prev.stability + (targetStab - prev.stability) * 0.3)

  // 8. World Market Price Fluctuations (deterministic wave per turn)
  const nextTurn = prev.turn + 1
  const marketPrices: Record<ResourceId, number> = { ...prev.marketPrices }
  ;(Object.keys(RESOURCE_META) as ResourceId[]).forEach((rk, i) => {
    const wave = 1 + 0.16 * Math.sin(nextTurn * 0.45 + i * 1.7) + (rk === 'fuel' ? (L.fuelPrice - 66) * 0.003 : 0)
    marketPrices[rk] = r1(Math.max(4, RESOURCE_META[rk].basePrice * wave))
  })

  // 9. Update AI Countries gently
  const countries: Record<string, CountryState> = {}
  const armyPower = calcArmyPower(prev.units, prev.ideology, prev.laws, prev.ministers.defense, prev.unlockedTechs)
  for (const [cid, c] of Object.entries(prev.countries)) {
    if (cid === prev.playerCountryId) {
      countries[cid] = { ...c, gdp, population, armyPower }
    } else if (c.annexedByPlayer) {
      countries[cid] = { ...c }
    } else {
      const relDrift = (c.embassy ? 0.5 : 0) + (c.tradePact ? 0.8 : 0) + (c.alliance ? 1.0 : 0) - (c.ourSanctions ? 2 : 0) - (c.atWar ? 5 : 0)
      countries[cid] = {
        ...c,
        gdp: r1(c.gdp * (1 + 0.0025 + ((cid.charCodeAt(0) % 4) * 0.0005))),
        armyPower: r0(c.armyPower * (c.atWar ? 1.012 : 1.003)),
        relations: r0(clamp(c.relations + relDrift, -100, 100)),
      }
    }
  }

  // 10. Crises & Interactive Event Trigger
  const crises: string[] = []
  if (energyShortage) crises.push('⚡ Веерные отключения: нехватка электроэнергии!')
  if (foodShortage) crises.push('🌾 Дефицит продовольствия: срочно закупите еду или постройте фермы!')
  if (inflation >= 22) crises.push(`🔥 Гиперинфляция (${inflation}%/год)!`)
  if (approval < 28) crises.push('📢 Массовые протесты и угроза отставки!')
  if (treasury < -200) crises.push('💣 Казна в глубоком минусе — возьмите кредит МВФ или урежьте расходы!')
  if (shadowEconomy >= 38) crises.push(`🕶️ Кривая Лаффера: ${shadowEconomy}% экономики в тени!`)

  let pendingEvent = prev.pendingEvent
  if (!pendingEvent && nextTurn % 3 === 0) {
    const idx = Math.floor(nextTurn / 3 - 1) % GAME_EVENTS.length
    pendingEvent = GAME_EVENTS[idx]
  }

  // 11. Date & Career Win/Fail Checks
  const nextMonth = (prev.month % 12) + 1
  const nextYear = prev.month === 12 ? prev.year + 1 : prev.year
  const lowApprovalMonths = approval < 15 ? prev.lowApprovalMonths + 1 : 0
  let gameOverReason: string | null = null
  if (!prev.sandboxMode) {
    if (lowApprovalMonths >= 3) {
      gameOverReason = 'Импичмент и революция: рейтинг одобрения держался ниже 15% три месяца подряд.'
    } else if (treasury < -1200 && prev.imfDebt > gdp * 80) {
      gameOverReason = 'Дефолт государства: казна пуста и долг перед МВФ вышел из-под контроля.'
    } else if (inflation >= 60) {
      gameOverReason = `Экономический коллапс: гиперинфляция достигла ${inflation}% в год.`
    }
  }

  const news = [...prev.news]
  if (nextMonth === 1 && nextYear > 2026) {
    news.unshift(`🗓️ Наступил ${nextYear} год! ВВП: $${gdp} млрд (${gdpGrowth >= 0 ? '+' : ''}${gdpGrowth}%), Одобрение: ${approval}%.`)
  }
  if (energyShortage) news.unshift('🔌 Энергосеть не справляется — постройте ГЭС или купите энергию на бирже!')
  if (foodShortage) news.unshift('🍞 Нехватка продовольствия — цены на еду ползут вверх!')

  const label = formatGameDate(nextYear, nextMonth)
  const history = [...prev.history, { turn: nextTurn, label, gdp, treasury, inflation, approval, armyPower }].slice(-36)

  return {
    ...prev,
    turn: nextTurn,
    year: nextYear,
    month: nextMonth,
    treasury,
    monthlyRevenue,
    monthlyExpense,
    monthlyBalance,
    gdp,
    gdpGrowth,
    population,
    inflation,
    exchangeRate,
    shadowEconomy,
    approval,
    stability,
    corruption,
    ecology,
    sciencePoints,
    energyBalance,
    levers: { ...L },
    basket,
    resources,
    netResources: net,
    marketPrices,
    armyPower,
    countries,
    pendingEvent,
    news: news.slice(0, 12),
    crises,
    lowApprovalMonths,
    gameOverReason,
    history,
  }
}

const LEVER_LABELS: Record<keyof PolicyLevers, { name: string; unit: string }> = {
  fuelPrice: { name: 'Цена бензина / ГСМ', unit: 'сом/л' },
  electricityTariff: { name: 'Тариф на свет', unit: 'сом/кВт·ч' },
  internetTariff: { name: 'Тариф на интернет', unit: 'сом/мес' },
  vatRate: { name: 'НДС', unit: '%' },
  businessTax: { name: 'Налог на бизнес (МСБ)', unit: '%' },
  importTariff: { name: 'Пошлины на импорт', unit: '%' },
  carTax: { name: 'Налог на авто', unit: '%' },
  keyRate: { name: 'Ключевая ставка ЦБ', unit: '%' },
  moneyPrinting: { name: 'Печатный станок', unit: '%' },
  minWage: { name: 'Мин. зарплата / пенсии', unit: 'сом' },
}

export function previewPriceChange(
  state: PresidentGameState,
  key: keyof PolicyLevers,
  newValue: number,
): PriceImpactPreview {
  const meta = LEVER_LABELS[key]
  const fmt = (v: number) => `${key === 'electricityTariff' ? v.toFixed(2) : Math.round(v)} ${meta.unit}`
  const base3 = advanceMonth(advanceMonth(advanceMonth(state, state.levers), state.levers), state.levers)
  const altL = { ...state.levers, [key]: newValue }
  const alt3 = advanceMonth(advanceMonth(advanceMonth(state, altL), altL), altL)

  const sgn = (n: number, u = '') => `${n > 0 ? '+' : ''}${n}${u}`
  const dInf = r1(alt3.inflation - base3.inflation)
  const dApp = alt3.approval - base3.approval
  const dBal = r1(alt3.monthlyBalance - base3.monthlyBalance)
  const dGdp = r1(alt3.gdpGrowth - base3.gdpGrowth)
  const dBread = alt3.basket.bread - base3.basket.bread
  const dTransit = alt3.basket.transit - base3.basket.transit
  const dUtil = alt3.basket.utilities - base3.basket.utilities
  const dShadow = r1(alt3.shadowEconomy - base3.shadowEconomy)
  const dFx = r1(alt3.exchangeRate - base3.exchangeRate)

  const steps: PriceImpactStep[] = [
    { step: 1, icon: '🎛️', title: meta.name, delta: `${fmt(state.levers[key])} → ${fmt(newValue)}`, tone: 'neutral' },
  ]

  if (key === 'fuelPrice') {
    steps.push(
      { step: 2, icon: '🚚', title: 'Проезд и продукты', delta: `Проезд ${sgn(dTransit, ' с')} · Хлеб ${sgn(dBread, ' с')}`, tone: newValue > state.levers[key] ? 'neg' : 'pos' },
      { step: 3, icon: '📈', title: 'Инфляция (3 мес.)', delta: sgn(dInf, '% г/г'), tone: dInf > 0.3 ? 'neg' : 'pos' },
    )
  } else if (key === 'electricityTariff') {
    steps.push(
      { step: 2, icon: '⚡', title: 'Энергобаланс', delta: sgn(alt3.energyBalance - base3.energyBalance, ' МВт'), tone: alt3.energyBalance >= base3.energyBalance ? 'pos' : 'neg' },
      { step: 3, icon: '💡', title: 'Счета за свет', delta: sgn(dUtil, ' сом/мес'), tone: dUtil > 0 ? 'neg' : 'pos' },
    )
  } else if (key === 'vatRate' || key === 'businessTax') {
    steps.push(
      { step: 2, icon: '🕶️', title: 'Тень (Лаффер)', delta: sgn(dShadow, '%'), tone: dShadow > 0.5 ? 'warn' : 'pos' },
      { step: 3, icon: '💰', title: 'Бюджет и ВВП', delta: `${sgn(dBal, ' $м/м')} · ВВП ${sgn(dGdp, '%')}`, tone: dGdp < -0.3 ? 'neg' : 'pos' },
    )
  } else if (key === 'moneyPrinting') {
    steps.push(
      { step: 2, icon: '🔥', title: 'Инфляция и курс', delta: `${sgn(dInf, '%')} · $ ${sgn(dFx, ' с')}`, tone: dInf > 0.5 ? 'neg' : 'pos' },
      { step: 3, icon: '🛒', title: 'Цены корзины', delta: `Хлеб ${sgn(dBread, ' с')}`, tone: 'warn' },
    )
  } else {
    steps.push(
      { step: 2, icon: '📊', title: 'ВВП и Инфляция', delta: `ВВП ${sgn(dGdp, '%')} · Инфл ${sgn(dInf, '%')}`, tone: dGdp >= 0 && dInf <= 0.5 ? 'pos' : 'warn' },
      { step: 3, icon: '💰', title: 'Бюджет/мес', delta: sgn(dBal, ' $ млн'), tone: dBal >= 0 ? 'pos' : 'neg' },
    )
  }

  steps.push({
    step: 4,
    icon: dApp >= 0 ? '😊' : '😠',
    title: 'Одобрение граждан',
    delta: `${sgn(dApp, '%')} (до ${alt3.approval}%)`,
    tone: dApp > 0 ? 'pos' : dApp < -1 ? 'neg' : 'neutral',
  })

  const winners: string[] = []
  const losers: string[] = []
  if (dBal >= 5) winners.push(`Казна (${sgn(dBal, ' $ млн/мес')})`)
  if (dBal <= -5) losers.push(`Казна (${sgn(dBal, ' $ млн/мес')})`)
  if (dGdp >= 0.3) winners.push(`Рост ВВП (${sgn(dGdp, '%')})`)
  if (dGdp <= -0.3) losers.push(`Бизнес и ВВП (${sgn(dGdp, '%')})`)
  if (dApp >= 2) winners.push(`Население (+${dApp}%)`)
  if (dApp <= -2) losers.push(`Население (${dApp}%)`)
  if (dInf >= 1.5) losers.push(`Покупатели (инфляция +${dInf}%)`)
  if (winners.length === 0) winners.push('Баланс стабилен')
  if (losers.length === 0) losers.push('Без резких потерь')

  return { key, label: meta.name, fromText: fmt(state.levers[key]), toText: fmt(newValue), steps, winners, losers }
}

export function buildStructure(state: PresidentGameState, buildingId: BuildingId): PresidentGameState {
  const def = BUILDINGS.find((b) => b.id === buildingId)
  if (!def) return state
  if (!state.sandboxMode && state.treasury < def.cost) return state
  const cost = state.sandboxMode && state.treasury < def.cost ? 0 : def.cost
  return {
    ...state,
    treasury: r1(state.treasury - cost),
    buildings: { ...state.buildings, [buildingId]: (state.buildings[buildingId] || 0) + 1 },
    news: [`🏗️ Построено: ${def.icon} ${def.name} (всего: ${(state.buildings[buildingId] || 0) + 1}).`, ...state.news].slice(0, 12),
  }
}

export function tradeResource(state: PresidentGameState, resourceId: ResourceId, qtyDelta: number): PresidentGameState {
  const unitPrice = state.marketPrices[resourceId]
  const sanctionsPenalty = Object.values(state.countries).some((c) => c.sanctionsOnUs) ? 1.2 : 1.0
  const tradeBonus = Object.values(state.countries).filter((c) => c.tradePact && c.id !== state.playerCountryId).length >= 3 ? 1.08 : 1.0

  if (qtyDelta > 0) {
    // Buy
    const totalCost = r1(qtyDelta * unitPrice * sanctionsPenalty)
    if (state.treasury < totalCost) return state
    return {
      ...state,
      treasury: r1(state.treasury - totalCost),
      resources: { ...state.resources, [resourceId]: state.resources[resourceId] + qtyDelta },
      news: [`🚢 Импорт: куплено ${qtyDelta} ${RESOURCE_META[resourceId].icon} за $${totalCost} млн.`, ...state.news].slice(0, 12),
    }
  } else {
    // Sell
    const sellQty = Math.min(Math.abs(qtyDelta), state.resources[resourceId])
    if (sellQty <= 0) return state
    const revenue = r1(sellQty * unitPrice * 0.92 * tradeBonus)
    return {
      ...state,
      treasury: r1(state.treasury + revenue),
      resources: { ...state.resources, [resourceId]: state.resources[resourceId] - sellQty },
      news: [`🚢 Экспорт: продано ${sellQty} ${RESOURCE_META[resourceId].icon} за +$${revenue} млн.`, ...state.news].slice(0, 12),
    }
  }
}

export function toggleLaw(state: PresidentGameState, lawId: LawId): PresidentGameState {
  const nextVal = !state.laws[lawId]
  const def = LAWS.find((l) => l.id === lawId)
  return {
    ...state,
    laws: { ...state.laws, [lawId]: nextVal },
    news: [`📜 Закон «${def?.name}» ${nextVal ? 'принят' : 'отменён'}.`, ...state.news].slice(0, 12),
  }
}

export function setIdeology(state: PresidentGameState, ideology: IdeologyId): PresidentGameState {
  const def = IDEOLOGIES.find((i) => i.id === ideology)
  const armyPower = calcArmyPower(state.units, ideology, state.laws, state.ministers.defense, state.unlockedTechs)
  return {
    ...state,
    ideology,
    armyPower,
    stability: r0(clamp(state.stability - 4, 5, 99)),
    news: [`🏛️ Принята новая государственная идеология: ${def?.icon} ${def?.name}.`, ...state.news].slice(0, 12),
  }
}

export function upgradeMinister(state: PresidentGameState, dept: MinisterDept, tier: MinisterTier): PresidentGameState {
  const ministers = { ...state.ministers, [dept]: tier }
  const armyPower = calcArmyPower(state.units, state.ideology, state.laws, ministers.defense, state.unlockedTechs)
  return {
    ...state,
    ministers,
    armyPower,
  }
}

export function researchTech(state: PresidentGameState, techId: TechId): PresidentGameState {
  if (state.unlockedTechs.includes(techId)) return state
  const def = TECHS.find((t) => t.id === techId)
  if (!def) return state
  if (!state.sandboxMode && (state.sciencePoints < def.scienceCost || state.treasury < def.moneyCost)) return state
  const unlockedTechs: TechId[] = [...state.unlockedTechs, techId]
  const armyPower = calcArmyPower(state.units, state.ideology, state.laws, state.ministers.defense, unlockedTechs)
  return {
    ...state,
    sciencePoints: Math.max(0, state.sciencePoints - def.scienceCost),
    treasury: r1(state.treasury - (state.sandboxMode && state.treasury < def.moneyCost ? 0 : def.moneyCost)),
    unlockedTechs,
    armyPower,
    news: [`🔬 Открыта технология: ${def.icon} ${def.name} (${def.effectText})!`, ...state.news].slice(0, 12),
  }
}

export function recruitUnit(state: PresidentGameState, unitId: MilitaryUnitId, qty = 1): PresidentGameState {
  if (unitId === 'drones_unit' && !state.unlockedTechs.includes('drones') && !state.sandboxMode) return state
  const def = MILITARY_UNITS[unitId]
  const moneyCost = def.cost * qty
  const weapCost = def.weaponsCost * qty
  if (!state.sandboxMode && (state.treasury < moneyCost || state.resources.weapons < weapCost)) return state
  const units = { ...state.units, [unitId]: state.units[unitId] + qty }
  const armyPower = calcArmyPower(units, state.ideology, state.laws, state.ministers.defense, state.unlockedTechs)
  const countries = {
    ...state.countries,
    [state.playerCountryId]: { ...state.countries[state.playerCountryId], armyPower },
  }
  return {
    ...state,
    treasury: r1(state.treasury - (state.sandboxMode && state.treasury < moneyCost ? 0 : moneyCost)),
    resources: { ...state.resources, weapons: Math.max(0, state.resources.weapons - weapCost) },
    units,
    armyPower,
    countries,
    news: [`⚔️ Нанято в армию: ${qty}× ${def.icon} ${def.name} (мощь армии: ${armyPower}).`, ...state.news].slice(0, 12),
  }
}

export type DiplomacyActionId =
  | 'embassy'
  | 'trade_pact'
  | 'non_aggression'
  | 'alliance'
  | 'sanctions'
  | 'improve'
  | 'spy'
  | 'declare_war'
  | 'make_peace'

export function diplomacyAction(
  state: PresidentGameState,
  targetId: string,
  action: DiplomacyActionId,
): PresidentGameState {
  const target = state.countries[targetId]
  if (!target || targetId === state.playerCountryId || target.annexedByPlayer) return state

  const nextTarget = { ...target }
  let treasury = state.treasury
  let msg = ''

  if (action === 'embassy') {
    if (nextTarget.embassy || (!state.sandboxMode && treasury < 50)) return state
    treasury = r1(treasury - 50)
    nextTarget.embassy = true
    nextTarget.relations = clamp(nextTarget.relations + 15, -100, 100)
    msg = `🏛️ Открыто посольство в ${target.flag} ${target.name} (+15 отношений).`
  } else if (action === 'improve') {
    if (!state.sandboxMode && treasury < 35) return state
    treasury = r1(treasury - 35)
    nextTarget.relations = clamp(nextTarget.relations + 14, -100, 100)
    msg = `🤝 Дипломатический визит в ${target.flag} ${target.name} (+14 отношений).`
  } else if (action === 'trade_pact') {
    if (nextTarget.tradePact || (!state.sandboxMode && nextTarget.relations < 20)) return state
    nextTarget.tradePact = true
    nextTarget.relations = clamp(nextTarget.relations + 12, -100, 100)
    msg = `🚢 Подписан торговый договор с ${target.flag} ${target.name}! (+5% к доходам торговли).`
  } else if (action === 'non_aggression') {
    if (nextTarget.nonAggression || nextTarget.atWar) return state
    nextTarget.nonAggression = true
    nextTarget.relations = clamp(nextTarget.relations + 10, -100, 100)
    msg = `🕊️ Пакт о ненападении с ${target.flag} ${target.name}.`
  } else if (action === 'alliance') {
    if (nextTarget.alliance || (!state.sandboxMode && nextTarget.relations < 55)) return state
    nextTarget.alliance = true
    nextTarget.nonAggression = true
    nextTarget.relations = clamp(nextTarget.relations + 20, -100, 100)
    msg = `🛡️ Военно-политический союз с ${target.flag} ${target.name}!`
  } else if (action === 'sanctions') {
    nextTarget.ourSanctions = !nextTarget.ourSanctions
    nextTarget.tradePact = false
    nextTarget.relations = clamp(nextTarget.relations + (nextTarget.ourSanctions ? -25 : 10), -100, 100)
    nextTarget.sanctionsOnUs = nextTarget.ourSanctions && nextTarget.relations < -20
    msg = nextTarget.ourSanctions
      ? `🚫 Введены экономические санкции против ${target.flag} ${target.name}.`
      : `✅ Санкции против ${target.flag} ${target.name} сняты.`
  } else if (action === 'spy') {
    if (!state.sandboxMode && treasury < 80) return state
    treasury = r1(treasury - 80)
    nextTarget.gdp = r1(nextTarget.gdp * 0.96)
    nextTarget.armyPower = r0(nextTarget.armyPower * 0.94)
    nextTarget.relations = clamp(nextTarget.relations - 18, -100, 100)
    msg = `🕵️ Спецоперация в ${target.flag} ${target.name}: ВВП и армия противника ослаблены!`
  } else if (action === 'declare_war') {
    if (state.peacefulMode || nextTarget.atWar) return state
    nextTarget.atWar = true
    nextTarget.alliance = false
    nextTarget.tradePact = false
    nextTarget.nonAggression = false
    nextTarget.relations = -100
    nextTarget.warScore = 0
    msg = `⚔️ ОБЪЯВЛЕНА ВОЙНА государству ${target.flag} ${target.name}!`
  } else if (action === 'make_peace') {
    if (!nextTarget.atWar) return state
    nextTarget.atWar = false
    nextTarget.relations = -20
    const reparations = nextTarget.warScore > 25 ? r0(nextTarget.warScore * 4) : 0
    treasury = r1(treasury + reparations)
    msg =
      reparations > 0
        ? `🕊️ Мир с ${target.flag} ${target.name}! Получены репарации +$${reparations} млн.`
        : `🕊️ Подписан мирный договор с ${target.flag} ${target.name}.`
  }

  return {
    ...state,
    treasury,
    countries: { ...state.countries, [targetId]: nextTarget },
    news: [msg, ...state.news].slice(0, 12),
  }
}

export function launchBattle(state: PresidentGameState, targetId: string): PresidentGameState {
  const target = state.countries[targetId]
  if (!target || !target.atWar || target.annexedByPlayer) return state

  const alliesBonus = Object.values(state.countries)
    .filter((c) => c.alliance && c.id !== state.playerCountryId)
    .reduce((s, a) => s + Math.round(a.armyPower * 0.15), 0)
  const supplyMod = state.resources.fuel >= 15 && state.resources.weapons >= 5 ? 1.0 : 0.72
  const ourEffective = r0((state.armyPower + alliesBonus) * supplyMod)
  const enemyEffective = Math.max(40, target.armyPower)

  const won = ourEffective >= enemyEffective * 0.92
  const ratio = clamp(ourEffective / Math.max(1, enemyEffective), 0.35, 2.5)
  const ourLossRate = won ? clamp(0.12 / ratio, 0.04, 0.18) : clamp(0.26 / ratio, 0.15, 0.4)
  const enemyLossRate = won ? clamp(0.28 * ratio, 0.2, 0.55) : clamp(0.12 * ratio, 0.05, 0.2)

  const nextUnits: Record<MilitaryUnitId, number> = {
    infantry: Math.max(1, Math.floor(state.units.infantry * (1 - ourLossRate))),
    armor: Math.max(0, Math.floor(state.units.armor * (1 - ourLossRate))),
    aviation: Math.max(0, Math.floor(state.units.aviation * (1 - ourLossRate * 0.8))),
    air_defense: Math.max(0, Math.floor(state.units.air_defense * (1 - ourLossRate * 0.7))),
    drones_unit: Math.max(0, Math.floor(state.units.drones_unit * (1 - ourLossRate * 0.6))),
  }
  const newArmyPower = calcArmyPower(nextUnits, state.ideology, state.laws, state.ministers.defense, state.unlockedTechs)
  const ourLosses = Math.max(0, state.armyPower - newArmyPower)
  const enemyLosses = r0(target.armyPower * enemyLossRate)
  const newEnemyPower = Math.max(20, target.armyPower - enemyLosses)
  const warScoreGain = won ? r0(clamp(28 * ratio, 20, 55)) : -20
  const nextWarScore = clamp(target.warScore + warScoreGain, -100, 100)
  const annexed = nextWarScore >= 100

  const nextTarget: CountryState = {
    ...target,
    armyPower: annexed ? 0 : newEnemyPower,
    warScore: nextWarScore,
    atWar: !annexed,
    annexedByPlayer: annexed,
  }

  const report: BattleReport = {
    targetId,
    targetName: `${target.flag} ${target.name}`,
    won,
    ourPower: ourEffective,
    enemyPower: enemyEffective,
    ourLosses,
    enemyLosses,
    warScoreGain,
    summary: annexed
      ? `🏆 ПОЛНАЯ ПОБЕДА! ${target.name} присоединена (+ВВП и ресурсы).`
      : won
        ? `✅ Победа в сражении! Прогресс войны: ${nextWarScore}%.`
        : `❌ Поражение! Укрепите армию, технологии или закупите топливо/оружие.`,
  }

  return {
    ...state,
    treasury: r1(state.treasury + (annexed ? Math.round(target.gdp * 8) : 0)),
    gdp: r1(state.gdp + (annexed ? target.gdp * 0.55 : 0)),
    population: r1(state.population + (annexed ? target.population * 0.8 : 0)),
    resources: {
      ...state.resources,
      fuel: Math.max(0, state.resources.fuel - 15),
      weapons: Math.max(0, state.resources.weapons - 6),
    },
    units: nextUnits,
    armyPower: newArmyPower,
    countries: {
      ...state.countries,
      [state.playerCountryId]: { ...state.countries[state.playerCountryId], armyPower: newArmyPower },
      [targetId]: nextTarget,
    },
    lastBattle: report,
    news: [report.summary, ...state.news].slice(0, 12),
  }
}

export function takeImfLoan(state: PresidentGameState, amount = 300): PresidentGameState {
  return {
    ...state,
    treasury: r1(state.treasury + amount),
    imfDebt: r1(state.imfDebt + amount),
    news: [`🏦 Взят кредит МВФ на +$${amount} млн (долг: $${r1(state.imfDebt + amount)} млн).`, ...state.news].slice(0, 12),
  }
}

export function repayImfLoan(state: PresidentGameState, amount = 300): PresidentGameState {
  const pay = Math.min(amount, state.imfDebt, Math.max(0, state.treasury))
  if (pay <= 0) return state
  return {
    ...state,
    treasury: r1(state.treasury - pay),
    imfDebt: r1(state.imfDebt - pay),
    news: [`✅ Погашен долг МВФ на $${r1(pay)} млн (остаток: $${r1(state.imfDebt - pay)} млн).`, ...state.news].slice(0, 12),
  }
}

export function resolveEvent(state: PresidentGameState, optionIndex: number): PresidentGameState {
  const ev = state.pendingEvent
  if (!ev) return state
  const opt = ev.options[optionIndex] ?? ev.options[0]

  const resources = { ...state.resources }
  if (opt.resourceDelta) {
    for (const [k, v] of Object.entries(opt.resourceDelta)) {
      resources[k as ResourceId] = Math.max(0, resources[k as ResourceId] + (v || 0))
    }
  }

  const countries = { ...state.countries }
  if (opt.relationsAllDelta) {
    for (const cid of Object.keys(countries)) {
      if (cid !== state.playerCountryId) {
        countries[cid] = { ...countries[cid], relations: clamp(countries[cid].relations + opt.relationsAllDelta, -100, 100) }
      }
    }
  }

  return {
    ...state,
    treasury: r1(state.treasury + (opt.treasuryDelta ?? 0)),
    approval: r0(clamp(state.approval + (opt.approvalDelta ?? 0), 3, 98)),
    stability: r0(clamp(state.stability + (opt.stabilityDelta ?? 0), 5, 99)),
    inflation: r1(clamp(state.inflation + (opt.inflationDelta ?? 0), -1.5, 140)),
    corruption: r1(clamp(state.corruption + (opt.corruptionDelta ?? 0), 3, 90)),
    gdp: r1(state.gdp * (1 + (opt.gdpPctDelta ?? 0) / 100)),
    resources,
    countries,
    pendingEvent: null,
    news: [`${ev.icon} ${ev.title} → «${opt.label}» (${opt.hint}).`, ...state.news].slice(0, 12),
  }
}

export function sandboxCheat(
  state: PresidentGameState,
  action: 'add_cash' | 'add_resources' | 'add_science' | 'clear_debt' | 'trigger_event',
): PresidentGameState {
  if (action === 'add_cash') {
    return { ...state, treasury: r1(state.treasury + 1500), news: ['🏖️ Песочница: +$1 500 млн в казну.', ...state.news].slice(0, 12) }
  }
  if (action === 'add_resources') {
    const resources = { ...state.resources }
    ;(Object.keys(resources) as ResourceId[]).forEach((k) => (resources[k] += 100))
    return { ...state, resources, news: ['🏖️ Песочница: +100 ко всем 8 ресурсам.', ...state.news].slice(0, 12) }
  }
  if (action === 'add_science') {
    return { ...state, sciencePoints: state.sciencePoints + 120, news: ['🏖️ Песочница: +120 очков науки.', ...state.news].slice(0, 12) }
  }
  if (action === 'clear_debt') {
    return { ...state, imfDebt: 0, inflation: 5.5, approval: 75, news: ['🏖️ Песочница: долг МВФ списан, экономика стабилизирована.', ...state.news].slice(0, 12) }
  }
  const ev = GAME_EVENTS[state.turn % GAME_EVENTS.length]
  return { ...state, pendingEvent: ev }
}

export function saveGame(state: PresidentGameState): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state))
    const seed = WORLD_COUNTRIES.find((c) => c.id === state.playerCountryId)
    localStorage.setItem(BEST_STORAGE_KEY, `${seed?.flag ?? '🏛️'} $${state.gdp}B · ${state.year}`)
  } catch {
    // ignore quota errors
  }
}

export function loadSavedGame(): PresidentGameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PresidentGameState
    if (!parsed || parsed.version !== 1 || !parsed.countries) return null
    return parsed
  } catch {
    return null
  }
}

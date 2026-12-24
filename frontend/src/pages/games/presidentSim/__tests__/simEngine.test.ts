import { describe, expect, it } from 'vitest'
import {
  advanceMonth,
  buildStructure,
  createNewGame,
  diplomacyAction,
  launchBattle,
  previewPriceChange,
  recruitUnit,
  repayImfLoan,
  researchTech,
  resolveEvent,
  sandboxCheat,
  takeImfLoan,
  tradeResource,
} from '../simEngine'

describe('PresidentSim (ES4-style) game engine', () => {
  it('initializes distinct countries with authentic starting stats', () => {
    const kg = createNewGame('kg', true, false)
    const us = createNewGame('us', false, false)

    expect(kg.playerCountryId).toBe('kg')
    expect(us.gdp).toBeGreaterThan(kg.gdp * 500)
    expect(us.armyPower).toBeGreaterThan(kg.armyPower * 5)
    expect(Object.keys(kg.countries)).toHaveLength(16)
  })

  it('raising fuel price increases bread, transit, and inflation and previews exact causal chain', () => {
    const s0 = createNewGame('kg', true, false)
    const preview = previewPriceChange(s0, 'fuelPrice', 125)
    expect(preview.steps.length).toBeGreaterThanOrEqual(4)
    expect(preview.losers.length).toBeGreaterThan(0)

    const base3 = advanceMonth(advanceMonth(advanceMonth(s0)))
    const hiFuel = { ...s0.levers, fuelPrice: 125 }
    const alt3 = advanceMonth(advanceMonth(advanceMonth(s0, hiFuel), hiFuel), hiFuel)

    expect(alt3.basket.bread).toBeGreaterThan(base3.basket.bread)
    expect(alt3.basket.transit).toBeGreaterThan(base3.basket.transit)
    expect(alt3.inflation).toBeGreaterThan(base3.inflation + 2)
    expect(alt3.approval).toBeLessThan(base3.approval)
  })

  it('money printing triggers hyperinflation and currency crash; high taxes raise Laffer shadow economy', () => {
    let sPrint = createNewGame('kg', true, false)
    const pLevers = { ...sPrint.levers, moneyPrinting: 30, keyRate: 4 }
    for (let i = 0; i < 6; i++) sPrint = advanceMonth(sPrint, pLevers)
    expect(sPrint.inflation).toBeGreaterThan(40)
    expect(sPrint.exchangeRate).toBeGreaterThan(105)

    let sTax = createNewGame('kg', true, false)
    const tLevers = { ...sTax.levers, vatRate: 26, businessTax: 32 }
    for (let i = 0; i < 5; i++) sTax = advanceMonth(sTax, tLevers)
    expect(sTax.shadowEconomy).toBeGreaterThan(38)
  })

  it('building structures deducts treasury and increases resource production', () => {
    const s0 = createNewGame('kg', false, false)
    const before = s0.buildings.power_plant
    const s1 = buildStructure(s0, 'power_plant')
    expect(s1.buildings.power_plant).toBe(before + 1)
    expect(s1.treasury).toBeLessThan(s0.treasury)

    const next0 = advanceMonth(s0)
    const next1 = advanceMonth(s1)
    expect(next1.netResources.energy).toBeGreaterThan(next0.netResources.energy)
  })

  it('world market trading buys and sells resources and rejects unaffordable purchases', () => {
    const s0 = createNewGame('kg', false, false)
    const sold = tradeResource(s0, 'gold', -10)
    expect(sold.resources.gold).toBe(s0.resources.gold - 10)
    expect(sold.treasury).toBeGreaterThan(s0.treasury)

    const bought = tradeResource(sold, 'fuel', 10)
    expect(bought.resources.fuel).toBe(sold.resources.fuel + 10)
    expect(bought.treasury).toBeLessThan(sold.treasury)

    const rejected = tradeResource(s0, 'weapons', 5000)
    expect(rejected.treasury).toBe(s0.treasury)
  })

  it('diplomacy actions update relations, trade pacts, alliances, and sanctions', () => {
    let s = createNewGame('kg', false, false)
    s = diplomacyAction(s, 'tr', 'embassy')
    expect(s.countries.tr.embassy).toBe(true)
    s = diplomacyAction(s, 'tr', 'improve')
    s = diplomacyAction(s, 'tr', 'trade_pact')
    expect(s.countries.tr.tradePact).toBe(true)

    s = diplomacyAction(s, 'ir', 'sanctions')
    expect(s.countries.ir.ourSanctions).toBe(true)
    expect(s.countries.ir.relations).toBeLessThan(0)
  })

  it('military recruitment, tech research, war declaration, and battle resolution work cleanly', () => {
    let s = createNewGame('kg', true, false)
    s = sandboxCheat(s, 'add_cash')
    s = sandboxCheat(s, 'add_resources')
    s = sandboxCheat(s, 'add_science')
    s = researchTech(s, 'drones')
    expect(s.unlockedTechs).toContain('drones')

    const beforePower = s.armyPower
    s = recruitUnit(s, 'drones_unit', 3)
    expect(s.armyPower).toBeGreaterThan(beforePower + 100)

    s = diplomacyAction(s, 'tj', 'declare_war')
    expect(s.countries.tj.atWar).toBe(true)
    s = launchBattle(s, 'tj')
    expect(s.lastBattle).not.toBeNull()
    expect(s.lastBattle?.won).toBe(true)
  })

  it('handles IMF loans, interactive events, and sandbox no-lockout mode', () => {
    let s = createNewGame('kg', true, false)
    s = takeImfLoan(s, 300)
    expect(s.imfDebt).toBe(300)
    s = repayImfLoan(s, 100)
    expect(s.imfDebt).toBe(200)

    s = sandboxCheat(s, 'trigger_event')
    expect(s.pendingEvent).not.toBeNull()
    s = resolveEvent(s, 0)
    expect(s.pendingEvent).toBeNull()

    // Sandbox never sets gameOverReason even under extreme hyperinflation
    for (let i = 0; i < 8; i++) {
      s = advanceMonth(s, { ...s.levers, moneyPrinting: 35, keyRate: 3 })
    }
    expect(s.inflation).toBeGreaterThan(55)
    expect(s.gameOverReason).toBeNull()
  })
})

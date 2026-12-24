import { describe, expect, it } from 'vitest'
import {
  applySandboxShock,
  createInitialState,
  explainLeverChange,
  stepQuarter,
} from '../economyEngine'

describe('economyEngine macroeconomic causal laws', () => {
  it('raising fuel price increases bread, transit, and inflation while lowering workers approval', () => {
    const s0 = createInitialState('sandbox_kg')
    const base2 = stepQuarter(stepQuarter(s0))
    const highFuel = { ...s0.levers, fuelPrice: 120 }
    const alt2 = stepQuarter(stepQuarter(s0, highFuel), highFuel)

    expect(alt2.basket.transit).toBeGreaterThan(base2.basket.transit)
    expect(alt2.basket.bread).toBeGreaterThan(base2.basket.bread)
    expect(alt2.inflation).toBeGreaterThan(base2.inflation + 2)
    expect(alt2.approval).toBeLessThan(base2.approval)

    const report = explainLeverChange(s0, 'fuelPrice', 120)
    expect(report.steps.length).toBeGreaterThanOrEqual(4)
    expect(report.losers.length).toBeGreaterThan(0)
  })

  it('money printing causes high inflation and weakens exchange rate', () => {
    const s0 = createInitialState('sandbox_kg')
    let cur = s0
    const printLevers = { ...s0.levers, moneyPrinting: 30, keyRate: 4 }
    for (let i = 0; i < 4; i++) {
      cur = stepQuarter(cur, printLevers)
    }
    expect(cur.inflation).toBeGreaterThan(35)
    expect(cur.exchangeRate).toBeGreaterThan(s0.exchangeRate + 15)
  })

  it('excessive VAT and business taxes trigger Laffer curve shadow economy growth', () => {
    const s0 = createInitialState('sandbox_kg')
    let cur = s0
    const highTax = { ...s0.levers, vatRate: 26, businessTax: 32 }
    for (let i = 0; i < 4; i++) {
      cur = stepQuarter(cur, highTax)
    }
    expect(cur.shadowEconomy).toBeGreaterThan(s0.shadowEconomy + 15)
    expect(cur.gdpGrowth).toBeLessThan(s0.gdpGrowth - 3)
  })

  it('winter energy deficit triggers blackout unless electricity tariff or energy budget is raised', () => {
    const winter = createInitialState('winter_energy')
    const afterDoNothing = stepQuarter(stepQuarter(winter))
    expect(afterDoNothing.energyReserve).toBeLessThan(0)
    expect(afterDoNothing.activeCrises.some((c) => c.includes('Энергокризис'))).toBe(true)

    const fixedLevers = { ...winter.levers, electricityTariff: 2.9, energyInfraBudget: 50 }
    let recovered = winter
    for (let i = 0; i < 4; i++) {
      recovered = stepQuarter(recovered, fixedLevers)
    }
    expect(recovered.energyReserve).toBeGreaterThan(afterDoNothing.energyReserve + 15)
  })

  it('high internet tariff hurts IT/students and human capital; sandbox mode never hard-locks on crisis', () => {
    const s0 = createInitialState('sandbox_kg')
    const expensiveNet = { ...s0.levers, internetTariff: 2400 }
    const sNet = stepQuarter(stepQuarter(s0, expensiveNet), expensiveNet)
    const sBase = stepQuarter(stepQuarter(s0))

    expect(sNet.humanCapital).toBeLessThan(sBase.humanCapital)
    const itNet = sNet.groups.find((g) => g.id === 'it_youth')!.approval
    const itBase = sBase.groups.find((g) => g.id === 'it_youth')!.approval
    expect(itNet).toBeLessThan(itBase)

    // Even after extreme sandbox shocks, sandboxMode keeps failedReason === null
    let extreme = applySandboxShock(s0, 'helicopter')
    extreme = applySandboxShock(extreme, 'oil')
    for (let i = 0; i < 4; i++) {
      extreme = stepQuarter(extreme, { ...extreme.levers, moneyPrinting: 35 })
    }
    expect(extreme.sandboxMode).toBe(true)
    expect(extreme.failedReason).toBeNull()
  })
})

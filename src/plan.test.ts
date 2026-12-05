import { describe, expect, it } from 'vitest'
import { FLEET } from './fleet'
import { formatTime } from './format'
import { autoPlan, emptyPlan, evaluate, moveOrder, samePlan } from './plan'
import { randomDay, sampleDay } from './sample'

function dump(day = sampleDay(), plan = autoPlan(day.orders, FLEET)): string {
  const kpis = evaluate(day.orders, FLEET, plan)
  const lines = kpis.vans.map((van) => {
    const stops = van.stops
      .map((stop) => `${stop.orderId}${stop.onTime ? '' : ' LATE'}`)
      .join(' ')
    return `${van.van.name} ${stops || 'empty'} back ${formatTime(van.returnMin)} load ${van.loadPct.toFixed(0)}%`
  })
  return `score ${kpis.score} assigned ${kpis.assigned}/${kpis.total} on-time ${kpis.onTimePct} unassigned ${kpis.unassigned}\n${lines.join('\n')}`
}

describe('moveOrder', () => {
  it('assigns, reorders, moves and unassigns without duplicates', () => {
    let plan = emptyPlan(FLEET)
    plan = moveOrder(plan, 'D01', 'fb1', 0)
    plan = moveOrder(plan, 'D02', 'fb1', 1)
    expect(plan.routes.fb1).toEqual(['D01', 'D02'])

    plan = moveOrder(plan, 'D01', 'fb1', 2)
    expect(plan.routes.fb1).toEqual(['D02', 'D01'])

    plan = moveOrder(plan, 'D01', 'fb2', 0)
    expect(plan.routes.fb1).toEqual(['D02'])
    expect(plan.routes.fb2).toEqual(['D01'])

    plan = moveOrder(plan, 'D02', null, 0)
    expect(plan.routes.fb1).toEqual([])
    expect(plan.routes.fb2).toEqual(['D01'])

    const seen = Object.values(plan.routes).flat()
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('moves a stop down one place when the target index skips the removed slot', () => {
    let plan = emptyPlan(FLEET)
    plan = moveOrder(plan, 'D01', 'fb1', 0)
    plan = moveOrder(plan, 'D02', 'fb1', 1)
    plan = moveOrder(plan, 'D03', 'fb1', 2)
    plan = moveOrder(plan, 'D01', 'fb1', 2)
    expect(plan.routes.fb1).toEqual(['D02', 'D01', 'D03'])
    plan = moveOrder(plan, 'D03', 'fb1', 1)
    expect(plan.routes.fb1).toEqual(['D02', 'D03', 'D01'])
  })
})

describe('evaluate', () => {
  it('scores an empty board at zero', () => {
    const day = sampleDay()
    const kpis = evaluate(day.orders, FLEET, emptyPlan(FLEET))
    expect(kpis.score).toBe(0)
    expect(kpis.unassigned).toBe(day.orders.length)
    expect(kpis.onTimePct).toBeNull()
    expect(kpis.miles).toBe(0)
    expect(kpis.parts.coverage + kpis.parts.onTime + kpis.parts.capacity + kpis.parts.shift).toBe(0)
  })

  it('treats a nearby opening drop as on time and inside capacity', () => {
    const day = sampleDay()
    const plover = day.orders.find((order) => order.name === 'Plover Pantry')
    expect(plover).toBeTruthy()
    const plan = moveOrder(emptyPlan(FLEET), plover!.id, FLEET[0].id, 0)
    const kpis = evaluate(day.orders, FLEET, plan)
    expect(kpis.vans[0].stops[0].onTime).toBe(true)
    expect(kpis.vans[0].overCapacity).toBe(false)
    expect(kpis.score).toBeGreaterThan(0)
  })

  it('flags a van that is over its pallet deck and drops the capacity points', () => {
    const day = sampleDay()
    let plan = emptyPlan(FLEET)
    for (const order of day.orders.slice(0, 6)) {
      plan = moveOrder(plan, order.id, 'fb1', 99)
    }
    const kpis = evaluate(day.orders, FLEET, plan)
    expect(kpis.vans[0].overCapacity).toBe(true)
    expect(kpis.anyOver).toBe(true)
    expect(kpis.parts.capacity).toBe(0)
  })
})

describe('autoPlan', () => {
  it('builds a capacity-safe plan for the sample day', () => {
    const day = sampleDay()
    const plan = autoPlan(day.orders, FLEET)
    const again = autoPlan(day.orders, FLEET)
    expect(samePlan(plan, again)).toBe(true)

    const kpis = evaluate(day.orders, FLEET, plan)
    const detail = dump(day, plan)
    expect(kpis.vans.every((van) => !van.overCapacity), detail).toBe(true)
    expect(kpis.assigned, detail).toBeGreaterThanOrEqual(15)
    expect(kpis.unassigned, detail).toBeLessThanOrEqual(4)
    expect(kpis.onTimePct ?? 0, detail).toBeGreaterThanOrEqual(0.9)
    expect(kpis.score, detail).toBeGreaterThanOrEqual(80)
    expect(
      kpis.vans.every((van) => van.orderIds.length === 0 || van.withinShift),
      detail,
    ).toBe(true)
    expect(kpis.miles, detail).toBeLessThan(560)

    const high = day.orders.filter((order) => order.priority === 'high')
    const assigned = new Set(Object.values(plan.routes).flat())
    for (const order of high) {
      expect(assigned.has(order.id), `${order.id} should be planned\n${detail}`).toBe(true)
    }

    const seen = Object.values(plan.routes).flat()
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('keeps random days inside capacity', () => {
    for (let seed = 2; seed <= 26; seed++) {
      const day = randomDay(seed)
      expect(day.orders.length).toBeGreaterThanOrEqual(16)
      expect(day.orders.length).toBeLessThanOrEqual(19)
      const ids = day.orders.map((order) => order.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const order of day.orders) {
        expect(order.pallets).toBeGreaterThanOrEqual(1)
        expect(order.pallets).toBeLessThanOrEqual(4)
        expect(order.windowEnd).toBeGreaterThan(order.windowStart)
        expect(order.kg).toBeGreaterThan(0)
      }
      const plan = autoPlan(day.orders, FLEET)
      const kpis = evaluate(day.orders, FLEET, plan)
      expect(kpis.vans.every((van) => !van.overCapacity), dump(day, plan)).toBe(true)
      expect(kpis.assigned, dump(day, plan)).toBeGreaterThan(0)
    }
  })
})

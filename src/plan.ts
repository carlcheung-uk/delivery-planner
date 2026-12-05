import { DEPOT, milesBetween, serviceMinutes, travelMinutes } from './geo'
import type { Kpis, Order, Plan, Priority, ScoreParts, StopStat, Van, VanStat } from './types'

export const SCORE = {
  coverage: 45,
  onTime: 30,
  capacity: 15,
  shift: 10,
} as const

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  standard: 1,
  low: 2,
}

export function emptyPlan(vans: Van[]): Plan {
  const routes: Record<string, string[]> = {}
  for (const van of vans) routes[van.id] = []
  return { routes }
}

export function samePlan(a: Plan, b: Plan): boolean {
  const keys = new Set([...Object.keys(a.routes), ...Object.keys(b.routes)])
  for (const key of keys) {
    const left = a.routes[key] ?? []
    const right = b.routes[key] ?? []
    if (left.length !== right.length) return false
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== right[i]) return false
    }
  }
  return true
}

export function vanOf(plan: Plan, orderId: string): string | null {
  for (const [vanId, ids] of Object.entries(plan.routes)) {
    if (ids.includes(orderId)) return vanId
  }
  return null
}

/**
 * Move an order to a van at `toIndex` in the list as it looks before the move.
 * Pass `toVanId` null to send it back to the unassigned pile.
 * Reordering within a van uses the same index rules as a drag onto that list.
 */
export function moveOrder(
  plan: Plan,
  orderId: string,
  toVanId: string | null,
  toIndex: number,
): Plan {
  let fromVan: string | null = null
  let fromIndex = -1
  for (const [vanId, ids] of Object.entries(plan.routes)) {
    const index = ids.indexOf(orderId)
    if (index >= 0) {
      fromVan = vanId
      fromIndex = index
      break
    }
  }

  const routes: Record<string, string[]> = {}
  for (const [vanId, ids] of Object.entries(plan.routes)) {
    routes[vanId] = ids.filter((id) => id !== orderId)
  }

  if (toVanId !== null) {
    let index = toIndex
    if (fromVan === toVanId && fromIndex >= 0 && fromIndex < index) index -= 1
    const list = routes[toVanId] ?? []
    const clamped = Math.max(0, Math.min(index, list.length))
    list.splice(clamped, 0, orderId)
    routes[toVanId] = list
  }

  return { routes }
}

type Sim = {
  miles: number
  returnMin: number
  withinShift: boolean
  stops: StopStat[]
  totalLate: number
  kg: number
  pallets: number
}

export function simulate(van: Van, orderIds: string[], byId: Map<string, Order>): Sim {
  let clock = van.shiftStart
  let pos = { x: DEPOT.x, y: DEPOT.y }
  let miles = 0
  let kg = 0
  let pallets = 0
  let totalLate = 0
  const stops: StopStat[] = []

  for (const id of orderIds) {
    const order = byId.get(id)
    if (!order) continue
    const leg = milesBetween(pos, order)
    miles += leg
    clock += travelMinutes(leg)
    const arrivalMin = clock
    const lateMinutes = Math.max(0, arrivalMin - order.windowEnd)
    const early = arrivalMin < order.windowStart
    if (early) clock = order.windowStart
    clock += serviceMinutes(order.pallets)
    totalLate += lateMinutes
    kg += order.kg
    pallets += order.pallets
    stops.push({
      orderId: id,
      arrivalMin,
      onTime: lateMinutes === 0,
      early,
      lateMinutes,
      legMiles: leg,
    })
    pos = order
  }

  const back = orderIds.length ? milesBetween(pos, DEPOT) : 0
  miles += back
  clock += travelMinutes(back)

  return {
    miles,
    returnMin: clock,
    withinShift: clock <= van.shiftEnd + 0.01,
    stops,
    totalLate,
    kg,
    pallets,
  }
}

function compareOrders(a: Order, b: Order): number {
  return (
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    a.windowStart - b.windowStart ||
    a.windowEnd - a.windowStart - (b.windowEnd - b.windowStart) ||
    a.id.localeCompare(b.id)
  )
}

function fitsCapacity(van: Van, ids: string[], order: Order, byId: Map<string, Order>): boolean {
  let kg = order.kg
  let pallets = order.pallets
  for (const id of ids) {
    const sitting = byId.get(id)
    if (!sitting) continue
    kg += sitting.kg
    pallets += sitting.pallets
  }
  return kg <= van.kg && pallets <= van.pallets
}

/** Refuse a slot that would make this drop very late or push the van well past its shift. */
function acceptable(van: Van, sim: Sim, orderId: string): boolean {
  const stop = sim.stops.find((item) => item.orderId === orderId)
  if (!stop || stop.lateMinutes > 40) return false
  if (sim.returnMin > van.shiftEnd + 45) return false
  return !sim.stops.some((item) => item.lateMinutes > 45)
}

/**
 * Priority and time-window first. Each order is inserted where it keeps
 * both capacity limits, then adds the least lateness, overtime and cost.
 * Routes are reordered, then anything left over gets a second look.
 */
export function autoPlan(orders: Order[], vans: Van[]): Plan {
  const byId = new Map(orders.map((order) => [order.id, order]))
  const routes: Record<string, string[]> = {}
  for (const van of vans) routes[van.id] = []

  const place = (order: Order): boolean => {
    let best: { vanId: string; index: number; penalty: number } | null = null
    for (const van of vans) {
      const ids = routes[van.id]
      if (!fitsCapacity(van, ids, order, byId)) continue
      const base = simulate(van, ids, byId)
      for (let index = 0; index <= ids.length; index++) {
        const trial = ids.slice()
        trial.splice(index, 0, order.id)
        const next = simulate(van, trial, byId)
        if (!acceptable(van, next, order.id)) continue
        const penalty = routeScore(van, next) - routeScore(van, base)
        if (best === null || penalty < best.penalty) best = { vanId: van.id, index, penalty }
      }
    }
    if (!best) return false
    routes[best.vanId].splice(best.index, 0, order.id)
    return true
  }

  const sorted = [...orders].sort(compareOrders)
  for (const order of sorted) place(order)

  const reorder = () => {
    for (const van of vans) routes[van.id] = bestSequence(van, routes[van.id], byId)
  }
  reorder()

  for (const order of sorted) {
    const already = vans.some((van) => routes[van.id].includes(order.id))
    if (already) continue
    if (!place(order)) continue
    const van = vans.find((item) => routes[item.id].includes(order.id))
    if (van) routes[van.id] = bestSequence(van, routes[van.id], byId)
  }
  reorder()

  return { routes }
}

function routeScore(van: Van, sim: Sim): number {
  const overtime = Math.max(0, sim.returnMin - van.shiftEnd)
  return sim.totalLate * 30 + overtime * 8 + sim.miles * van.costPerMile
}

/** Best stop order for one van. Small routes are searched fully; longer ones are improved by swaps. */
function bestSequence(van: Van, ids: string[], byId: Map<string, Order>): string[] {
  if (ids.length <= 1) return ids.slice()
  if (ids.length > 8) return improveBySwaps(van, ids, byId)

  let bestIds = ids.slice()
  let bestScore = Number.POSITIVE_INFINITY
  const current = ids.slice()

  const consider = () => {
    const sim = simulate(van, current, byId)
    const score = routeScore(van, sim)
    if (score < bestScore) {
      bestScore = score
      bestIds = current.slice()
    }
  }

  const visit = (n: number) => {
    if (n === 1) {
      consider()
      return
    }
    for (let i = 0; i < n; i++) {
      visit(n - 1)
      const swapWith = n % 2 === 0 ? i : 0
      const tmp = current[swapWith]
      current[swapWith] = current[n - 1]
      current[n - 1] = tmp
    }
  }

  visit(current.length)
  return bestIds
}

function improveBySwaps(van: Van, ids: string[], byId: Map<string, Order>): string[] {
  let current = ids.slice()
  let improved = true
  while (improved) {
    improved = false
    let bestScore = routeScore(van, simulate(van, current, byId))
    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const trial = current.slice()
        const tmp = trial[i]
        trial[i] = trial[j]
        trial[j] = tmp
        const score = routeScore(van, simulate(van, trial, byId))
        if (score + 0.01 < bestScore) {
          bestScore = score
          current = trial
          improved = true
        }
      }
    }
  }
  return current
}

function roundParts(raw: number[]): number[] {
  const floors = raw.map((value) => Math.floor(value))
  const leftover = Math.max(
    0,
    Math.round(raw.reduce((sum, value) => sum + value, 0)) - floors.reduce((sum, value) => sum + value, 0),
  )
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index)
  const out = floors.slice()
  for (let i = 0; i < leftover && i < order.length; i++) out[order[i].index] += 1
  return out
}

export function evaluate(orders: Order[], vans: Van[], plan: Plan): Kpis {
  const byId = new Map(orders.map((order) => [order.id, order]))
  const seen = new Set<string>()
  const vanStats: VanStat[] = vans.map((van) => {
    const orderIds = (plan.routes[van.id] ?? []).filter((id) => byId.has(id) && !seen.has(id))
    for (const id of orderIds) seen.add(id)
    const sim = simulate(van, orderIds, byId)
    const kgPct = van.kg === 0 ? 0 : (sim.kg / van.kg) * 100
    const palletPct = van.pallets === 0 ? 0 : (sim.pallets / van.pallets) * 100
    return {
      van,
      orderIds,
      kg: sim.kg,
      pallets: sim.pallets,
      kgPct,
      palletPct,
      loadPct: Math.max(kgPct, palletPct),
      overCapacity: sim.kg > van.kg || sim.pallets > van.pallets,
      miles: sim.miles,
      cost: sim.miles * van.costPerMile,
      returnMin: sim.returnMin,
      withinShift: orderIds.length === 0 || sim.withinShift,
      stops: sim.stops,
      totalLate: sim.totalLate,
    }
  })

  const assigned = vanStats.reduce((sum, van) => sum + van.orderIds.length, 0)
  const total = orders.length
  const onTimeCount = vanStats.reduce(
    (sum, van) => sum + van.stops.filter((stop) => stop.onTime).length,
    0,
  )
  const used = vanStats.filter((van) => van.orderIds.length > 0)
  const anyOver = vanStats.some((van) => van.overCapacity)
  const miles = vanStats.reduce((sum, van) => sum + van.miles, 0)
  const cost = vanStats.reduce((sum, van) => sum + van.cost, 0)

  const coveragePoints = total === 0 ? 0 : SCORE.coverage * (assigned / total)
  const onTimePoints = assigned === 0 ? 0 : SCORE.onTime * (onTimeCount / assigned)
  const capacityPoints = assigned === 0 || anyOver ? 0 : SCORE.capacity
  const shiftPoints =
    used.length === 0 ? 0 : SCORE.shift * (used.filter((van) => van.withinShift).length / used.length)
  const [coverage, onTime, capacity, shift] = roundParts([
    coveragePoints,
    onTimePoints,
    capacityPoints,
    shiftPoints,
  ])
  const parts: ScoreParts = { coverage, onTime, capacity, shift }

  return {
    score: coverage + onTime + capacity + shift,
    parts,
    assigned,
    unassigned: total - assigned,
    total,
    onTimeCount,
    onTimePct: assigned === 0 ? null : onTimeCount / assigned,
    miles,
    cost,
    anyOver,
    vans: vanStats,
  }
}

export type Priority = 'high' | 'standard' | 'low'

export type Order = {
  id: string
  name: string
  postcode: string
  area: string
  areaName: string
  x: number
  y: number
  kg: number
  pallets: number
  windowStart: number
  windowEnd: number
  priority: Priority
}

export type Van = {
  id: string
  name: string
  type: string
  kg: number
  pallets: number
  shiftStart: number
  shiftEnd: number
  costPerMile: number
  color: string
}

export type Day = {
  label: string
  seed: number | null
  orders: Order[]
}

export type Plan = {
  routes: Record<string, string[]>
}

export type StopStat = {
  orderId: string
  arrivalMin: number
  onTime: boolean
  early: boolean
  lateMinutes: number
  legMiles: number
}

export type VanStat = {
  van: Van
  orderIds: string[]
  kg: number
  pallets: number
  kgPct: number
  palletPct: number
  loadPct: number
  overCapacity: boolean
  miles: number
  cost: number
  returnMin: number
  withinShift: boolean
  stops: StopStat[]
  totalLate: number
}

export type ScoreParts = {
  coverage: number
  onTime: number
  capacity: number
  shift: number
}

export type Kpis = {
  score: number
  parts: ScoreParts
  assigned: number
  unassigned: number
  total: number
  onTimeCount: number
  onTimePct: number | null
  miles: number
  cost: number
  anyOver: boolean
  vans: VanStat[]
}

export type Point = { x: number; y: number }

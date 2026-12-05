import type { Point } from './types'

/** Grid units are a stylised Midlands sketch, scaled to rough road miles. */
export const MILES_PER_UNIT = 1.15
export const SPEED_MPH = 34
export const SERVICE_BASE_MIN = 10
export const SERVICE_PER_PALLET_MIN = 2

export const AREAS = [
  { code: 'ST', name: 'Stoke-on-Trent', x: 28, y: 16 },
  { code: 'DE', name: 'Derby', x: 62, y: 14 },
  { code: 'NG', name: 'Nottingham', x: 84, y: 18 },
  { code: 'WV', name: 'Wolverhampton', x: 16, y: 34 },
  { code: 'WS', name: 'Walsall', x: 34, y: 36 },
  { code: 'DY', name: 'Dudley', x: 22, y: 52 },
  { code: 'B', name: 'Birmingham', x: 42, y: 50 },
  { code: 'B79', name: 'Tamworth', x: 58, y: 36 },
  { code: 'CV', name: 'Coventry', x: 74, y: 52 },
  { code: 'LE', name: 'Leicester', x: 96, y: 34 },
  { code: 'WR', name: 'Worcester', x: 34, y: 66 },
  { code: 'NN', name: 'Northampton', x: 104, y: 58 },
] as const

export const DEPOT = {
  name: 'Marrowgate Depot',
  postcode: 'B79',
  x: 58,
  y: 36,
}

export const COMPANY = 'Fenn & Bridle'

export function areaByCode(code: string) {
  const area = AREAS.find((item) => item.code === code)
  if (!area) throw new Error(`Unknown area ${code}`)
  return area
}

export function milesBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y) * MILES_PER_UNIT
}

export function travelMinutes(miles: number): number {
  return (miles / SPEED_MPH) * 60
}

export function serviceMinutes(pallets: number): number {
  return SERVICE_BASE_MIN + SERVICE_PER_PALLET_MIN * pallets
}

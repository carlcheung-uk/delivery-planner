import { minutes } from './format'
import { areaByCode } from './geo'
import type { Day, Order, Priority } from './types'

/** Fictional customers for a portfolio demo. Not real businesses. */
const NAMES = [
  'Bramblewick Bakehouse',
  'Holt Lane Remedies',
  'Pennywhistle Books',
  'Redcroft Hardware',
  'Mallow Paper Co.',
  'Quill & Crate',
  'Northglass Frames',
  'Hester Joinery',
  'Plover Pantry',
  'Kindling Toys',
  'Sable Thread',
  'Orchard Mile Grocers',
  'Wrenfield Sundries',
  'Copperkettle Catering',
  'Lowmeadow Nurseries',
  'Ashbinder Print',
  'Tallow & Co.',
  'Dunlin Office Fit',
  'Merrin Sports',
  'Yellowbrick Supplies',
  'Cinderpath Shoes',
  'Hart & Ribbon',
  'Quietloom Textiles',
  'Cobnut Confectionery',
  'Nightjar Lighting',
  'Moss & Mallet Tools',
  'Ferncourt Linens',
  'Hayrick Farm Shop',
  'Spindle & Spoke',
  'Fieldnote Stationers',
]

const DISTRICTS: Record<string, string[]> = {
  ST: ['ST1', 'ST3', 'ST4', 'ST6'],
  DE: ['DE1', 'DE21', 'DE24'],
  NG: ['NG1', 'NG5', 'NG8'],
  WV: ['WV1', 'WV3', 'WV10'],
  WS: ['WS1', 'WS2', 'WS10'],
  B: ['B1', 'B15', 'B24', 'B73'],
  DY: ['DY1', 'DY2', 'DY5'],
  B79: ['B77', 'B78', 'B79'],
  CV: ['CV1', 'CV3', 'CV6'],
  LE: ['LE1', 'LE2', 'LE4'],
  WR: ['WR1', 'WR4', 'WR5'],
  NN: ['NN1', 'NN3', 'NN4'],
}

type Draft = {
  name: string
  postcode: string
  area: string
  dx: number
  dy: number
  kg: number
  pallets: number
  start: number
  end: number
  priority: Priority
}

function makeOrder(index: number, draft: Draft): Order {
  const area = areaByCode(draft.area)
  return {
    id: `D${String(index + 1).padStart(2, '0')}`,
    name: draft.name,
    postcode: draft.postcode,
    area: area.code,
    areaName: area.name,
    x: area.x + draft.dx,
    y: area.y + draft.dy,
    kg: draft.kg,
    pallets: draft.pallets,
    windowStart: draft.start,
    windowEnd: draft.end,
    priority: draft.priority,
  }
}

const CURATED: Draft[] = [
  { name: 'Bramblewick Bakehouse', postcode: 'B15', area: 'B', dx: -3, dy: 1, kg: 220, pallets: 2, start: minutes(8, 0), end: minutes(10, 30), priority: 'high' },
  { name: 'Holt Lane Remedies', postcode: 'B73', area: 'B', dx: 3, dy: -5, kg: 90, pallets: 1, start: minutes(8, 30), end: minutes(11, 0), priority: 'high' },
  { name: 'Pennywhistle Books', postcode: 'CV1', area: 'CV', dx: -1, dy: -2, kg: 150, pallets: 1, start: minutes(9, 0), end: minutes(12, 0), priority: 'standard' },
  { name: 'Redcroft Hardware', postcode: 'WS2', area: 'WS', dx: 1, dy: 1, kg: 460, pallets: 2, start: minutes(8, 0), end: minutes(11, 30), priority: 'high' },
  { name: 'Mallow Paper Co.', postcode: 'LE2', area: 'LE', dx: -2, dy: 2, kg: 340, pallets: 2, start: minutes(10, 0), end: minutes(13, 30), priority: 'standard' },
  { name: 'Quill & Crate', postcode: 'NG1', area: 'NG', dx: 1, dy: -1, kg: 200, pallets: 2, start: minutes(9, 0), end: minutes(12, 0), priority: 'standard' },
  { name: 'Northglass Frames', postcode: 'DE1', area: 'DE', dx: 2, dy: 2, kg: 310, pallets: 2, start: minutes(8, 0), end: minutes(11, 0), priority: 'high' },
  { name: 'Hester Joinery', postcode: 'ST4', area: 'ST', dx: -1, dy: 2, kg: 520, pallets: 2, start: minutes(7, 30), end: minutes(11, 30), priority: 'high' },
  { name: 'Plover Pantry', postcode: 'B79', area: 'B79', dx: 4, dy: 2, kg: 80, pallets: 1, start: minutes(7, 30), end: minutes(9, 30), priority: 'high' },
  { name: 'Kindling Toys', postcode: 'WV1', area: 'WV', dx: 2, dy: 1, kg: 270, pallets: 2, start: minutes(11, 0), end: minutes(14, 30), priority: 'standard' },
  { name: 'Sable Thread', postcode: 'LE4', area: 'LE', dx: 2, dy: 3, kg: 140, pallets: 1, start: minutes(12, 0), end: minutes(16, 0), priority: 'low' },
  { name: 'Orchard Mile Grocers', postcode: 'CV6', area: 'CV', dx: -4, dy: 2, kg: 420, pallets: 2, start: minutes(8, 0), end: minutes(10, 30), priority: 'high' },
  { name: 'Wrenfield Sundries', postcode: 'B24', area: 'B', dx: 5, dy: -2, kg: 70, pallets: 1, start: minutes(10, 0), end: minutes(13, 0), priority: 'standard' },
  { name: 'Copperkettle Catering', postcode: 'NG5', area: 'NG', dx: -3, dy: 3, kg: 250, pallets: 2, start: minutes(11, 0), end: minutes(14, 30), priority: 'standard' },
  { name: 'Lowmeadow Nurseries', postcode: 'WR4', area: 'WR', dx: 2, dy: -1, kg: 480, pallets: 2, start: minutes(9, 0), end: minutes(13, 30), priority: 'standard' },
  { name: 'Ashbinder Print', postcode: 'DY2', area: 'DY', dx: 2, dy: 1, kg: 260, pallets: 1, start: minutes(10, 30), end: minutes(15, 0), priority: 'low' },
  { name: 'Tallow & Co.', postcode: 'NN3', area: 'NN', dx: -2, dy: 1, kg: 160, pallets: 1, start: minutes(13, 0), end: minutes(16, 30), priority: 'low' },
  { name: 'Dunlin Office Fit', postcode: 'WS10', area: 'WS', dx: -3, dy: 3, kg: 380, pallets: 2, start: minutes(9, 30), end: minutes(12, 30), priority: 'standard' },
]

export function sampleDay(): Day {
  return {
    label: 'Sample weekday',
    seed: null,
    orders: CURATED.map((draft, index) => makeOrder(index, draft)),
  }
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}

function snapHalfHour(total: number): number {
  return Math.round(total / 30) * 30
}

function palletRoll(rand: () => number): number {
  const roll = rand()
  if (roll < 0.38) return 1
  if (roll < 0.72) return 2
  if (roll < 0.92) return 3
  return 4
}

export function randomDay(seed: number): Day {
  const rand = mulberry32(seed || 1)
  const count = 16 + Math.floor(rand() * 4)
  const names = shuffle(NAMES, rand).slice(0, count)
  const areaCodes = ['ST', 'DE', 'NG', 'WV', 'WS', 'B', 'DY', 'B79', 'CV', 'LE', 'WR', 'NN']

  const orders: Order[] = names.map((name, index) => {
    const area = areaCodes[Math.floor(rand() * areaCodes.length)]
    const districts = DISTRICTS[area]
    const postcode = districts[Math.floor(rand() * districts.length)]
    const roll = rand()
    const priority: Priority = roll < 0.28 ? 'high' : roll < 0.75 ? 'standard' : 'low'
    const startBase =
      priority === 'high'
        ? minutes(7, 30) + rand() * 90
        : priority === 'standard'
          ? minutes(8, 30) + rand() * 180
          : minutes(11, 0) + rand() * 120
    const start = Math.min(snapHalfHour(startBase), minutes(14, 0))
    const duration = 150 + Math.floor(rand() * 4) * 30
    const end = Math.min(minutes(17, 0), start + duration)
    const pallets = palletRoll(rand)
    const kg = pallets * (90 + Math.floor(rand() * 110)) + Math.floor(rand() * 30)
    return makeOrder(index, {
      name,
      postcode,
      area,
      dx: (rand() - 0.5) * 7,
      dy: (rand() - 0.5) * 5,
      kg,
      pallets,
      start,
      end: Math.max(end, start + 120),
      priority,
    })
  })

  const palletTotal = () => orders.reduce((sum, order) => sum + order.pallets, 0)
  let guard = 0
  while (palletTotal() > 34 && guard < 40) {
    guard += 1
    const target =
      [...orders].reverse().find((order) => order.priority === 'low' && order.pallets > 1) ??
      [...orders].reverse().find((order) => order.pallets > 1)
    if (!target) break
    target.pallets -= 1
    target.kg = Math.max(40, target.kg - 90)
  }
  guard = 0
  while (palletTotal() < 28 && guard < 20) {
    guard += 1
    const target = orders.find((order) => order.pallets < 4)
    if (!target) break
    target.pallets += 1
    target.kg += 100
  }

  return {
    label: `Generated day ${seed}`,
    seed,
    orders,
  }
}

import { minutes } from './format'
import type { Van } from './types'

export const FLEET: Van[] = [
  {
    id: 'fb1',
    name: 'FB-01',
    type: 'Sprinter',
    kg: 950,
    pallets: 4,
    shiftStart: minutes(7, 30),
    shiftEnd: minutes(16, 30),
    costPerMile: 1.35,
    color: '#0f6e6b',
  },
  {
    id: 'fb2',
    name: 'FB-02',
    type: 'Sprinter',
    kg: 1100,
    pallets: 6,
    shiftStart: minutes(8, 0),
    shiftEnd: minutes(17, 0),
    costPerMile: 1.42,
    color: '#1d4e89',
  },
  {
    id: 'fb3',
    name: 'FB-03',
    type: 'Luton',
    kg: 1700,
    pallets: 8,
    shiftStart: minutes(7, 0),
    shiftEnd: minutes(16, 30),
    costPerMile: 1.78,
    color: '#9a3412',
  },
  {
    id: 'fb4',
    name: 'FB-04',
    type: '7.5 tonne',
    kg: 2800,
    pallets: 12,
    shiftStart: minutes(6, 30),
    shiftEnd: minutes(16, 30),
    costPerMile: 2.25,
    color: '#3f6212',
  },
]

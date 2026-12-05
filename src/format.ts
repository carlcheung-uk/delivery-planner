const gbp = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
})

export function minutes(hours: number, mins: number): number {
  return hours * 60 + mins
}

export function formatTime(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes)
  const wrapped = ((rounded % (24 * 60)) + 24 * 60) % (24 * 60)
  const h = Math.floor(wrapped / 60)
  const m = wrapped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatWindow(start: number, end: number): string {
  return `${formatTime(start)}–${formatTime(end)}`
}

export function formatMiles(miles: number): string {
  return `${miles.toFixed(1)} mi`
}

export function formatGBP(amount: number): string {
  return gbp.format(amount)
}

export function formatPct(value: number): string {
  return `${Math.round(value)}%`
}

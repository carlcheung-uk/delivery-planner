import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { FLEET } from './fleet'
import { formatGBP, formatMiles, formatPct, formatTime, formatWindow } from './format'
import { AREAS, COMPANY, DEPOT, SERVICE_BASE_MIN, SERVICE_PER_PALLET_MIN, SPEED_MPH } from './geo'
import { SCORE, autoPlan, emptyPlan, evaluate, moveOrder, samePlan, vanOf } from './plan'
import { randomDay, sampleDay } from './sample'
import type { Day, Kpis, Order, Plan, StopStat, VanStat } from './types'

type DropTarget = { vanId: string | null; index: number }
type DragState = { id: string; x: number; y: number; target: DropTarget | null }

const PORTFOLIO = 'https://carlcheung-uk.github.io/'

function targetAt(x: number, y: number): DropTarget | null {
  const elements = document.elementsFromPoint(x, y)
  for (const element of elements) {
    if (!(element instanceof Element)) continue
    const stop = element.closest('[data-stop-index]')
    if (stop instanceof HTMLElement && stop.dataset.vanId) {
      const index = Number(stop.dataset.stopIndex)
      const rect = stop.getBoundingClientRect()
      const after = y > rect.top + rect.height / 2
      return { vanId: stop.dataset.vanId, index: index + (after ? 1 : 0) }
    }
    const zone = element.closest('[data-dropzone]')
    if (zone instanceof HTMLElement) {
      if (zone.dataset.dropzone === 'unassigned') return { vanId: null, index: 0 }
      if (zone.dataset.vanId) {
        return { vanId: zone.dataset.vanId, index: Number(zone.dataset.count ?? '0') }
      }
    }
  }
  return null
}

function intro(day: Day): string {
  return `${day.orders.length} fictional orders are unassigned. Drag one onto a van, or select it and choose a van. The score rewards coverage, on-time drops and staying within capacity.`
}

function stopStatus(stop: StopStat): string {
  if (!stop.onTime) return `Late by ${Math.max(1, Math.round(stop.lateMinutes))} min`
  if (stop.early) return 'Early · waits'
  return 'On time'
}

function returnLabel(stat: VanStat): string {
  if (stat.orderIds.length === 0) return 'Still at the depot'
  const back = `Back ${formatTime(stat.returnMin)}`
  if (stat.withinShift) return back
  const over = Math.max(1, Math.round(stat.returnMin - stat.van.shiftEnd))
  return `${back} · ${over} min over shift`
}

function priorityLabel(priority: Order['priority']): string {
  if (priority === 'high') return 'High'
  if (priority === 'low') return 'Flexible'
  return 'Standard'
}

export function App() {
  const [day, setDay] = useState<Day>(() => sampleDay())
  const [plan, setPlan] = useState<Plan>(() => emptyPlan(FLEET))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hintOpen, setHintOpen] = useState(true)
  const [howOpen, setHowOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [note, setNote] = useState(() => intro(sampleDay()))
  const [drag, setDrag] = useState<DragState | null>(null)
  const planRef = useRef(plan)
  const suppressClick = useRef(false)
  planRef.current = plan

  const byId = useMemo(() => new Map(day.orders.map((order) => [order.id, order])), [day.orders])
  const kpis = useMemo(() => evaluate(day.orders, FLEET, plan), [day.orders, plan])
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null
  const selectedVan = selected ? vanOf(plan, selected.id) : null

  useEffect(() => {
    if (selectedId && !byId.has(selectedId)) setSelectedId(null)
  }, [byId, selectedId])

  function toggleSelect(orderId: string) {
    setSelectedId((current) => (current === orderId ? null : orderId))
  }

  function applyPlan(next: Plan, message: string) {
    if (samePlan(planRef.current, next)) return
    planRef.current = next
    setPlan(next)
    setNote(message)
  }

  function describeMove(order: Order, next: Plan, dest: DropTarget): string {
    const k = evaluate(day.orders, FLEET, next)
    if (dest.vanId === null) {
      return `${order.name} is back with the unassigned orders. Score ${k.score}. ${k.unassigned} still to place.`
    }
    const van = FLEET.find((item) => item.id === dest.vanId)
    const stat = k.vans.find((item) => item.van.id === dest.vanId)
    const warn = stat?.overCapacity ? ' That van is over capacity.' : ''
    return `${order.name} is on ${van?.name ?? 'a van'}. Score ${k.score}. ${k.unassigned} still unassigned.${warn}`
  }

  function commitMove(orderId: string, dest: DropTarget) {
    const order = byId.get(orderId)
    if (!order) return
    const next =
      dest.vanId === null
        ? moveOrder(planRef.current, orderId, null, 0)
        : moveOrder(planRef.current, orderId, dest.vanId, dest.index)
    applyPlan(next, describeMove(order, next, dest))
  }

  function assignSelected(vanId: string) {
    if (!selected) return
    const index = (planRef.current.routes[vanId] ?? []).length
    commitMove(selected.id, { vanId, index })
  }

  function unassignSelected() {
    if (!selected) return
    commitMove(selected.id, { vanId: null, index: 0 })
  }

  function beginDrag(event: ReactPointerEvent, orderId: string) {
    if (event.pointerType === 'touch' || event.button !== 0) return
    const control = (event.target as Element).closest('button')
    if (
      control &&
      !control.classList.contains('drag-surface') &&
      !control.classList.contains('drag-handle')
    ) {
      return
    }
    event.preventDefault()
    const pointerId = event.pointerId
    const startX = event.clientX
    const startY = event.clientY
    let started = false
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return
        started = true
        suppressClick.current = true
        window.getSelection()?.removeAllRanges()
      }
      setDrag({
        id: orderId,
        x: ev.clientX,
        y: ev.clientY,
        target: targetAt(ev.clientX, ev.clientY),
      })
    }
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', finish, true)
      setDrag(null)
      if (!started) return
      const dest = targetAt(ev.clientX, ev.clientY)
      if (dest) commitMove(orderId, dest)
      window.setTimeout(() => {
        suppressClick.current = false
      }, 50)
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', finish, true)
  }

  function onCardClick(orderId: string) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    toggleSelect(orderId)
  }

  function runAuto() {
    const next = autoPlan(day.orders, FLEET)
    const k = evaluate(day.orders, FLEET, next)
    const left =
      k.unassigned === 0
        ? 'Every order has a van.'
        : `${k.unassigned} still unassigned. ${k.anyOver ? 'A van is over capacity.' : 'No van is over capacity.'}`
    applyPlan(next, `Auto-plan placed ${k.assigned} of ${k.total}. Score ${k.score}. ${left}`)
  }

  function resetBoard() {
    const next = emptyPlan(FLEET)
    planRef.current = next
    setPlan(next)
    setSelectedId(null)
    setNote(intro(day))
  }

  function newDay() {
    let seed = 2 + Math.floor(Math.random() * 9000)
    if (seed === day.seed) seed += 1
    const nextDay = randomDay(seed)
    const next = emptyPlan(FLEET)
    planRef.current = next
    setDay(nextDay)
    setPlan(next)
    setSelectedId(null)
    setNote(intro(nextDay))
  }

  const dragged = drag ? byId.get(drag.id) : null
  const hotUnassigned = drag?.target?.vanId === null

  return (
    <div className={drag ? 'app is-dragging' : 'app'}>
      <a className="skip" href="#planner">
        Skip to planner
      </a>
      <header className="site-header">
        <div className="brand">
          <Logo />
          <div>
            <h1>Delivery Planner</h1>
            <p>
              {COMPANY} · {DEPOT.name}
              <span> · Fictional sample · {day.label}</span>
            </p>
          </div>
        </div>
        <div className="toolbar">
          <button type="button" className="btn btn-ghost" onClick={() => setHowOpen(true)}>
            How it works
          </button>
          <button type="button" className="btn btn-primary" onClick={runAuto}>
            Auto-plan
          </button>
          <button type="button" className="btn btn-ghost" onClick={resetBoard}>
            Reset
          </button>
          <button type="button" className="btn btn-ghost" onClick={newDay} aria-label="New random day">
            <span className="wide">New random day</span>
            <span className="narrow">New day</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setSheetOpen(true)}
            aria-label="Export run sheet"
          >
            <span className="wide">Export run sheet</span>
            <span className="narrow">Run sheet</span>
          </button>
        </div>
      </header>

      {hintOpen && (
        <div className="hint">
          <p>
            <strong>Tip.</strong> Drag an order onto a van, or tap it and choose a van. Reorder stops to hit the time windows.
          </p>
          <button type="button" className="btn btn-tiny" onClick={() => setHintOpen(false)}>
            Dismiss hint
          </button>
        </div>
      )}

      <section className="kpis" aria-label="Plan summary">
        <article className="kpi kpi-score">
          <p className="kpi-label">Plan score</p>
          <p className="kpi-value">{kpis.score}</p>
          <p className="kpi-sub">Out of 100</p>
        </article>
        <article className="kpi">
          <p className="kpi-label">Unassigned</p>
          <p className="kpi-value">{kpis.unassigned}</p>
          <p className="kpi-sub">
            {kpis.assigned} of {kpis.total} placed
          </p>
        </article>
        <article className="kpi">
          <p className="kpi-label">On time</p>
          <p className="kpi-value">{kpis.onTimePct === null ? '—' : formatPct(kpis.onTimePct * 100)}</p>
          <p className="kpi-sub">
            {kpis.assigned === 0 ? 'No drops yet' : `${kpis.onTimeCount} of ${kpis.assigned} drops`}
          </p>
        </article>
        <article className="kpi">
          <p className="kpi-label">Est. miles</p>
          <p className="kpi-value">{kpis.miles.toFixed(0)}</p>
          <p className="kpi-sub">Includes return</p>
        </article>
        <article className="kpi">
          <p className="kpi-label">Est. cost</p>
          <p className="kpi-value">{formatGBP(kpis.cost)}</p>
          <p className="kpi-sub">Cost per mile × distance</p>
        </article>
      </section>

      <p className="status" role="status">
        {note}
      </p>

      {selected && (
        <div className="assign-bar" role="region" aria-label="Assign selected order">
          <p>
            <strong>{selected.name}</strong>
            <span>
              {' '}
              {selected.postcode} · {selectedVan ? `on ${FLEET.find((van) => van.id === selectedVan)?.name}` : 'unassigned'}
            </span>
          </p>
          <div className="assign-actions">
            {FLEET.map((van) => (
              <button
                key={van.id}
                type="button"
                className="btn btn-van"
                aria-pressed={selectedVan === van.id}
                onClick={() => assignSelected(van.id)}
              >
                <i style={{ background: van.color }} aria-hidden="true" />
                {van.name}
              </button>
            ))}
            <button type="button" className="btn btn-quiet" onClick={unassignSelected} disabled={!selectedVan}>
              Unassign
            </button>
          </div>
        </div>
      )}

      <main id="planner" className="workspace">
        <section className="orders" aria-labelledby="unassigned-heading">
          <div className="panel-head">
            <h2 id="unassigned-heading">Unassigned</h2>
            <p>{kpis.unassigned}</p>
          </div>
          <ul
            className={hotUnassigned ? 'order-list is-hot' : 'order-list'}
            data-dropzone="unassigned"
          >
            {kpis.unassigned === 0 && (
              <li className="empty-copy">Every order is on a van. Drag one back here to change the plan.</li>
            )}
            {day.orders
              .filter((order) => !Object.values(plan.routes).some((ids) => ids.includes(order.id)))
              .map((order) => (
                <li key={order.id}>
                  <div
                    id={`order-${order.id}`}
                    className={selectedId === order.id ? 'order-card is-selected' : 'order-card'}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedId === order.id}
                    onPointerDown={(event) => beginDrag(event, order.id)}
                    onClick={() => onCardClick(order.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        toggleSelect(order.id)
                      }
                    }}
                  >
                    <OrderBody order={order} />
                  </div>
                </li>
              ))}
          </ul>
        </section>

        <div className="stage">
          <section className="map-panel" aria-labelledby="map-heading">
            <div className="panel-head">
              <h2 id="map-heading">Zones</h2>
              <p>Not a road map</p>
            </div>
            <ZoneMap
              orders={day.orders}
              kpis={kpis}
              byId={byId}
              selectedId={selectedId}
              onSelect={toggleSelect}
            />
          </section>

          <section className="vans" aria-labelledby="fleet-heading">
            <div className="panel-head">
              <h2 id="fleet-heading">Fleet</h2>
              <p>
                {FLEET.reduce((sum, van) => sum + van.pallets, 0)} pallets ·{' '}
                {FLEET.reduce((sum, van) => sum + van.kg, 0).toLocaleString('en-GB')} kg
              </p>
            </div>
            <div className="van-grid">
              {kpis.vans.map((stat) => (
                <VanCard
                  key={stat.van.id}
                  stat={stat}
                  byId={byId}
                  selectedId={selectedId}
                  drag={drag}
                  onSelect={onCardClick}
                  onDrag={beginDrag}
                  onMove={(orderId, index) => commitMove(orderId, { vanId: stat.van.id, index })}
                  onRemove={(orderId) => commitMove(orderId, { vanId: null, index: 0 })}
                />
              ))}
            </div>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <p>
          © 2026 <a href={PORTFOLIO}>Carl Cheung</a> · Built with AI tools (Grok Bot and Cursor)
        </p>
      </footer>

      <Dialog open={howOpen} onClose={() => setHowOpen(false)} labelledBy="how-title">
        <div className="dialog-head">
          <h2 id="how-title">How it works</h2>
          <button type="button" className="btn btn-quiet" onClick={() => setHowOpen(false)}>
            Close
          </button>
        </div>
        <div className="dialog-body">
          <p>
            A fictional Midlands depot has more timed drops than one van can take, and each van has a weight limit, a pallet deck, a shift and a cost per mile.
          </p>
          <p>
            Assign orders and reorder the stops. Load, miles, cost, on-time rate and a plan score update as you go. Auto-plan is a priority and time-window heuristic with capacity checks, so you can compare it with your own plan.
          </p>
          <p>Built by Carl Cheung using AI tools. The company, depot and customers are made up, and nothing is uploaded.</p>
          <details>
            <summary>Score and assumptions</summary>
            <ul>
              <li>
                Score is {SCORE.coverage} points for the share of orders assigned, {SCORE.onTime} for the share that arrive on time, {SCORE.capacity} if at least one order is assigned and every van is within both limits, and {SCORE.shift} for the share of used vans back before the shift ends.
              </li>
              <li>Early arrivals wait for the window and still count as on time. Late means the van arrives after the window closes.</li>
              <li>
                Miles are straight-line distances on the zone grid, scaled to rough Midlands roads, at {SPEED_MPH} mph. Each stop takes {SERVICE_BASE_MIN} minutes plus {SERVICE_PER_PALLET_MIN} minutes per pallet. Vans leave at the start of the shift and return to the depot. This is not live traffic.
              </li>
              <li>Load is the higher of the weight percentage and the pallet percentage. Going over either one flags the van. Auto-plan will not do that. You can, so the warning is visible.</li>
              <li>Keyboard: select an order with Enter, choose a van in the assign bar, then use the arrow buttons to reorder stops.</li>
            </ul>
          </details>
        </div>
      </Dialog>

      <Dialog open={sheetOpen} onClose={() => setSheetOpen(false)} labelledBy="sheet-title" wide>
        <div className="dialog-head">
          <h2 id="sheet-title">Run sheet</h2>
          <div className="dialog-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              Print
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setSheetOpen(false)}>
              Close
            </button>
          </div>
        </div>
        <div className="dialog-body">
          <RunSheet day={day} kpis={kpis} byId={byId} />
        </div>
      </Dialog>

      <div className="print-root">
        <RunSheet day={day} kpis={kpis} byId={byId} />
      </div>

      {dragged && drag && (
        <div className="ghost" style={{ left: drag.x, top: drag.y }}>
          <strong>{dragged.name}</strong>
          <span>
            {dragged.postcode} · {dragged.pallets} pal
          </span>
        </div>
      )}
    </div>
  )
}

function OrderBody({ order }: { order: Order }) {
  return (
    <>
      <div className="card-top">
        <span className="code">{order.id}</span>
        <span className={`pill pill-${order.priority}`}>{priorityLabel(order.priority)}</span>
      </div>
      <p className="card-name">{order.name}</p>
      <p className="card-meta">
        {order.postcode} · {order.areaName}
      </p>
      <p className="card-meta">
        {order.kg} kg · {order.pallets} {order.pallets === 1 ? 'pallet' : 'pallets'} · {formatWindow(order.windowStart, order.windowEnd)}
      </p>
    </>
  )
}

function ZoneMap({
  orders,
  kpis,
  byId,
  selectedId,
  onSelect,
}: {
  orders: Order[]
  kpis: Kpis
  byId: Map<string, Order>
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const colorOf = new Map<string, string>()
  for (const stat of kpis.vans) {
    for (const id of stat.orderIds) colorOf.set(id, stat.van.color)
  }

  return (
    <div className="map-wrap">
      <svg className="map-svg" viewBox="0 0 120 74" role="group" aria-label="Stylised zone map of today's drops">
        <rect className="map-bg" x="0" y="0" width="120" height="74" rx="3" />
        {AREAS.filter((area) => area.code !== 'B79').map((area) => {
          const crowded = area.code === 'B' || area.code === 'DY' || area.code === 'WS'
          const x = crowded ? area.x - 6.6 : area.x
          const y = crowded ? area.y + 1.2 : area.y - 7.2
          return (
            <g key={area.code} aria-hidden="true">
              <circle className="zone-blob" cx={area.x} cy={area.y} r="5.2" />
              <text className="zone-label" x={x} y={y} textAnchor={crowded ? 'end' : 'middle'}>
                {area.code}
              </text>
            </g>
          )
        })}
        {kpis.vans.map((stat) => {
          if (stat.orderIds.length === 0) return null
          const points = [
            `${DEPOT.x},${DEPOT.y}`,
            ...stat.orderIds.map((id) => {
              const order = byId.get(id)
              return order ? `${order.x},${order.y}` : null
            }),
            `${DEPOT.x},${DEPOT.y}`,
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <polyline
              key={stat.van.id}
              points={points}
              fill="none"
              stroke={stat.van.color}
              strokeWidth="0.7"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )
        })}
        <g aria-hidden="true">
          <rect className="depot-mark" x={DEPOT.x - 1.7} y={DEPOT.y - 1.7} width="3.4" height="3.4" />
          <text className="depot-label" x={DEPOT.x + 2.8} y={DEPOT.y - 2.4} textAnchor="start">
            B79
          </text>
        </g>
        {orders.map((order) => {
          const color = colorOf.get(order.id) ?? '#5c6b7a'
          const selected = selectedId === order.id
          return (
            <g
              key={order.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${order.name}, ${order.postcode}, ${colorOf.has(order.id) ? 'assigned' : 'unassigned'}`}
              onClick={() => onSelect(order.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(order.id)
                }
              }}
            >
              <circle
                cx={order.x}
                cy={order.y}
                r={selected ? 2.15 : 1.55}
                fill={color}
                stroke="#fffcf7"
                strokeWidth={selected ? 0.45 : 0.28}
              />
            </g>
          )
        })}
      </svg>
      <ul className="legend">
        <li>
          <i className="swatch depot" aria-hidden="true" /> Depot
        </li>
        {FLEET.map((van) => (
          <li key={van.id}>
            <i className="swatch" style={{ background: van.color }} aria-hidden="true" />
            {van.name}
          </li>
        ))}
        <li>
          <i className="swatch idle" aria-hidden="true" /> Unassigned
        </li>
      </ul>
    </div>
  )
}

function VanCard({
  stat,
  byId,
  selectedId,
  drag,
  onSelect,
  onDrag,
  onMove,
  onRemove,
}: {
  stat: VanStat
  byId: Map<string, Order>
  selectedId: string | null
  drag: DragState | null
  onSelect: (id: string) => void
  onDrag: (event: ReactPointerEvent, orderId: string) => void
  onMove: (orderId: string, index: number) => void
  onRemove: (orderId: string) => void
}) {
  const hot = drag?.target?.vanId === stat.van.id
  const insertAt = hot ? drag?.target?.index : null
  return (
    <article
      className={stat.overCapacity ? 'van is-over' : hot ? 'van is-hot' : 'van'}
      style={{ ['--van' as string]: stat.van.color }}
      data-dropzone="van"
      data-van-id={stat.van.id}
      data-count={stat.orderIds.length}
    >
      <header className="van-head">
        <div>
          <h3>
            {stat.van.name} <span>{stat.van.type}</span>
          </h3>
          <p>
            {formatWindow(stat.van.shiftStart, stat.van.shiftEnd)} · {formatGBP(stat.van.costPerMile)} / mile
          </p>
        </div>
        <p className={stat.overCapacity ? 'load-flag is-over' : 'load-flag'}>
          {stat.overCapacity ? 'Over capacity' : stat.orderIds.length ? `${Math.round(stat.loadPct)}% load` : 'Empty'}
        </p>
      </header>
      <div className="meters" aria-hidden="true">
        <Meter pct={stat.kgPct} over={stat.kg > stat.van.kg} />
        <Meter pct={stat.palletPct} over={stat.pallets > stat.van.pallets} />
      </div>
      <p className="van-usage">
        {stat.kg} / {stat.van.kg} kg · {stat.pallets} / {stat.van.pallets} pallets
      </p>
      <ol className="stops">
        {stat.orderIds.length === 0 && <li className="empty-copy">Drop orders here</li>}
        {stat.orderIds.map((id, index) => {
          const order = byId.get(id)
          const stop = stat.stops[index]
          if (!order || !stop) return null
          return (
            <li key={id} data-stop-index={index} data-van-id={stat.van.id}>
              {insertAt === index && <div className="insert-mark" />}
              <div className={selectedId === id ? 'stop is-selected' : 'stop'}>
                <button
                  type="button"
                  className="icon-btn drag-handle"
                  tabIndex={-1}
                  aria-hidden="true"
                  onPointerDown={(event) => onDrag(event, id)}
                >
                  <Grip />
                </button>
                <button
                  type="button"
                  className="stop-main drag-surface"
                  aria-pressed={selectedId === id}
                  onPointerDown={(event) => onDrag(event, id)}
                  onClick={() => onSelect(id)}
                >
                  <span className="stop-index">{index + 1}</span>
                  <span>
                    <strong>{order.name}</strong>
                    <em>
                      {order.postcode} · {formatTime(stop.arrivalMin)} · {order.kg} kg · {order.pallets} pal
                    </em>
                  </span>
                  <span className={stop.onTime ? 'timing is-ok' : 'timing is-late'}>{stopStatus(stop)}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Move ${order.name} up`}
                  disabled={index === 0}
                  onClick={() => onMove(id, index - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Move ${order.name} down`}
                  disabled={index === stat.orderIds.length - 1}
                  onClick={() => onMove(id, index + 2)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove ${order.name} from ${stat.van.name}`}
                  onClick={() => onRemove(id)}
                >
                  ×
                </button>
              </div>
            </li>
          )
        })}
        {insertAt === stat.orderIds.length && stat.orderIds.length > 0 && (
          <li>
            <div className="insert-mark" />
          </li>
        )}
      </ol>
      <p className="van-foot">
        {stat.orderIds.length ? formatMiles(stat.miles) : '0.0 mi'} · {formatGBP(stat.cost)} · {returnLabel(stat)}
      </p>
    </article>
  )
}

function Meter({ pct, over }: { pct: number; over: boolean }) {
  return (
    <div className={over ? 'meter is-over' : 'meter'}>
      <span style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  )
}

function RunSheet({ day, kpis, byId }: { day: Day; kpis: Kpis; byId: Map<string, Order> }) {
  const unassigned = day.orders.filter(
    (order) => !kpis.vans.some((van) => van.orderIds.includes(order.id)),
  )
  return (
    <article className="sheet">
      <p className="sheet-kicker">
        {COMPANY} · {DEPOT.name} · {day.label}
      </p>
      <p className="sheet-note">
        Fictional sample. Estimated times assume a {SPEED_MPH} mph zone-grid journey, {SERVICE_BASE_MIN} minutes at each stop plus {SERVICE_PER_PALLET_MIN} minutes per pallet, and a return to the depot.
      </p>
      <p className="sheet-summary">
        Score {kpis.score} · {kpis.assigned} of {kpis.total} assigned · on time{' '}
        {kpis.onTimePct === null ? '—' : formatPct(kpis.onTimePct * 100)} · {formatMiles(kpis.miles)} · {formatGBP(kpis.cost)}
      </p>
      {kpis.vans.map((stat) => (
        <section key={stat.van.id} className="sheet-van">
          <h3>
            {stat.van.name} · {stat.van.type}
          </h3>
          <p>
            Shift {formatWindow(stat.van.shiftStart, stat.van.shiftEnd)} · {formatGBP(stat.van.costPerMile)} per mile ·{' '}
            {stat.kg}/{stat.van.kg} kg · {stat.pallets}/{stat.van.pallets} pallets
            {stat.overCapacity ? ' · OVER CAPACITY' : ''} · {returnLabel(stat)}
          </p>
          {stat.orderIds.length === 0 ? (
            <p>No drops assigned.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Arrive</th>
                  <th>Drop</th>
                  <th>Postcode</th>
                  <th>Window</th>
                  <th>Kg</th>
                  <th>Pal</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stat.orderIds.map((id, index) => {
                  const order = byId.get(id)
                  const stop = stat.stops[index]
                  if (!order || !stop) return null
                  return (
                    <tr key={id}>
                      <td>{index + 1}</td>
                      <td>{formatTime(stop.arrivalMin)}</td>
                      <td>{order.name}</td>
                      <td>{order.postcode}</td>
                      <td>{formatWindow(order.windowStart, order.windowEnd)}</td>
                      <td>{order.kg}</td>
                      <td>{order.pallets}</td>
                      <td>{stopStatus(stop)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <p>
            {formatMiles(stat.miles)} · {formatGBP(stat.cost)}
          </p>
        </section>
      ))}
      <section className="sheet-van">
        <h3>Unassigned</h3>
        {unassigned.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {unassigned.map((order) => (
              <li key={order.id}>
                {order.id} {order.name} · {order.postcode} · {order.kg} kg · {order.pallets} pal ·{' '}
                {formatWindow(order.windowStart, order.windowEnd)} · {priorityLabel(order.priority)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}

function Dialog({
  open,
  onClose,
  labelledBy,
  wide,
  children,
}: {
  open: boolean
  onClose: () => void
  labelledBy: string
  wide?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={wide ? 'panel panel-wide' : 'panel'}
      aria-labelledby={labelledBy}
      onClose={onClose}
    >
      {children}
    </dialog>
  )
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#10232b" />
      <path d="M7 25c6-1 8-10 11-10s5 8 11 6" fill="none" stroke="#7ee0d6" strokeWidth="2" strokeLinecap="round" />
      <circle cx="8" cy="24.5" r="2" fill="#f4f0e6" />
      <circle cx="18" cy="15" r="2" fill="#f4f0e6" />
      <circle cx="28" cy="21" r="2" fill="#f4f0e6" />
    </svg>
  )
}

function Grip() {
  return (
    <svg viewBox="0 0 12 16" width="12" height="16" aria-hidden="true">
      <circle cx="3" cy="3" r="1.2" />
      <circle cx="9" cy="3" r="1.2" />
      <circle cx="3" cy="8" r="1.2" />
      <circle cx="9" cy="8" r="1.2" />
      <circle cx="3" cy="13" r="1.2" />
      <circle cx="9" cy="13" r="1.2" />
    </svg>
  )
}

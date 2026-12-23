import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { addressOf, changePart, openPart, titleOfTrip } from './account.ts'
import { cityOf, cityWith, placeOf } from './cities/index.ts'
import { clock, cityNow, dayName, hasDates } from './dates.ts'
import { Map } from './Map.tsx'
import { areaAt, pointOf } from './maps.ts'
import { describeSeason, isInSeason, monthName } from './places.ts'
import { describeLeg, hoursOn, minutesOf, planDays, putIn, roundUp, schedule, startOf, swapsFor, timesOf, walkingMinutes, wayBack, type Day, type Stop, type Swap } from './plan.ts'
import { StopSheet } from './StopSheet.tsx'
import type { Detail, Part, Trip } from './trips.ts'
import { suggestPlaces } from './suggestions.ts'
import { useOffline, usePlan } from './usePlan.ts'
import { hop, lookUp, notesFor, takeOutDay } from './way.ts'

export default function Plan({ trip, part, startDay }: { trip: Trip; part: Part; startDay: number }) {
  const [chosen, setDay] = useState(startDay)
  const [selected, setSelected] = useState<string>()
  const [undo, setUndo] = useState<{ text: string; before: Pick<Part, 'kept' | 'plan' | 'details' | 'out' | 'added'> }>()
  const [spoken, setSpoken] = useState('')
  const { kept, days, dayDates, calendar, setDays } = usePlan(trip, part)
  const offline = useOffline()

  // Someone else can make the trip shorter while a later day is open
  const day = Math.min(chosen, days.length - 1)
  const ids = days[day]
  const { hotel, dates, details = {} } = part
  const today = calendar[day]
  const stops = schedule(ids, today)
  const walking = walkingMinutes(stops, today)
  const back = wayBack(stops, today)
  // Only what belongs in the town of this day
  const notPlanned = kept.filter((id) => !days.flat().includes(id) && !today.not?.includes(id)).map((id) => placeOf(id)!)
  // Out of season on every day of the stay
  const shut = notPlanned.filter((place) => place.months && calendar.every(({ month }) => !isInSeason(place, month)))
  const left = notPlanned.filter((place) => !shut.includes(place))
  const open = stops.find(({ place }) => place.id === selected)
  const city = cityOf(part.city)
  // On a day out, the town nearby, with the bus there and back
  const town = cityOf(today.city ?? part.city)
  const ride = today.city ? hop(part.city, today.city) : undefined
  // To have something to swap with. Without a connection, that's only what is on the trip already
  useEffect(() => void (city.town && suggestPlaces(city.id).catch(() => {})), [city])
  // After a change the stop or the button that was tapped can be gone, so the focus goes to Undo
  const undoButton = useRef<HTMLButtonElement>(null)
  useEffect(() => undoButton.current?.focus(), [undo])

  const openDay = (index: number) => {
    setDay(index)
    setUndo(undefined)
  }
  /** Changes the plan in a way that one tap takes back */
  const change = (text: string, next: string[][], more?: Partial<Part>) => {
    setUndo({ text, before: { kept: part.kept, plan: part.plan, details: part.details, out: part.out, added: part.added } })
    setDays(next, more)
    setSelected(undefined)
  }
  const without = (id: string) => days.map((list) => list.filter((other) => other !== id))
  const move = (from: number, to: number) => {
    if (to < 0 || to >= ids.length || from === to) return
    const next = ids.toSpliced(from, 1).toSpliced(to, 0, ids[from])
    setUndo(undefined)
    setDays(days.with(day, next))
    setSpoken(`${placeOf(ids[from])!.name} is now stop ${to + 1} of ${ids.length}.`)
  }
  const moveTo = ({ id, name }: Stop['place'], index: number) => {
    const next = without(id)
    change(`Moved ${name} to ${dayName(dates, index)}.`, next.with(index, putIn(next[index], id, calendar[index])))
  }
  const swap = (old: string, { place, days: next, fromDay }: Swap) => {
    // A new place takes the old one's spot in your kept places too
    const isNew = fromDay === undefined && !kept.includes(place.id)
    const rest = { ...details, [old]: { ...details[old], time: undefined } }
    change(`Swapped ${placeOf(old)!.name} for ${place.name}.`, next, { kept: isNew ? kept.map((id) => (id === old ? place.id : id)) : kept, details: rest })
  }
  const setDetail = (id: string, detail: Detail) => {
    const next = { ...details, [id]: detail }
    // A new time can change where in the day it belongs
    const isMoved = detail.time !== undefined && detail.time !== details[id]?.time
    const list = isMoved ? putIn(without(id)[day], id, { ...today, times: timesOf(next) }) : ids
    setDays(days.with(day, list), { details: next })
    setSelected(undefined)
    setUndo(undefined)
  }
  const planAgain = () => {
    // What has a fixed time or was added by hand stays on its day
    const fixed = days.map((list, i) => list.filter((id) => calendar[i].times?.[id] !== undefined || placeOf(id)!.own))
    const fresh = planDays(kept, calendar.map((one, i) => ({ ...one, not: [...(one.not ?? []), ...fixed.flatMap((list, other) => (other === i ? [] : list))] })))
    change('Planned the days again.', fresh)
    if (!fixed.flat().length) changePart(trip, part, { plan: null })
  }
  const stayHere = () => {
    setUndo({ text: `${dayName(dates, day)} is a day in ${city.name} again.`, before: { kept: part.kept, plan: part.plan, details: part.details, out: part.out, added: part.added } })
    changePart(trip, part, takeOutDay(part, town.id))
  }
  const { drag, startDrag } = useDrag(move)
  const onKey = (index: number) => (event: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    move(index, index + by)
  }

  return (
    <main className="plan" data-city={today.city}>
      <a className="on-map" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <Map city={town.id} stops={stops} hotel={today.hotel} back={back} />
      <div className="day">
        <h1>
          {town.name}
          {ride && <span className="hidden">, a day out from {city.name}</span>}
        </h1>
        <div className="plan-nav">
          <div className="filters" role="group" aria-label="Choose a day">
            {dayDates.map((date, i) => (
              <button key={date} aria-pressed={i === day} aria-label={dayName(dates, i) + (calendar[i].city ? `, a day out in ${cityOf(calendar[i].city!).name}` : '')} onClick={() => openDay(i)}>
                {dayName(dates, i, 'short')}
              </button>
            ))}
          </div>
        </div>
        <header className="day-head">
          {ride && (
            <p className="day-out">
              A day out in <span>{town.name}</span>
            </p>
          )}
          <p className="note">
            {stops.length === 0
              ? 'Nothing planned yet.'
              : `${count(stops.length, 'stop')}${walking ? `, ${count(walking, 'minute')} of walking` : ''}`}
          </p>
          {notesFor(trip, part, dayDates[day]).map(({ text, isOpen, to }) => (
            <p key={text} className="note">
              {text}{' '}
              {isOpen && (
                <a href="#way" onClick={() => openPart(to)}>
                  Add the times
                </a>
              )}
            </p>
          ))}
          <div role="status">
            <span className="hidden">{spoken}</span>
            {undo && (
              <p className="undo">
                {undo.text}
                <button
                  ref={undoButton}
                  className="quiet"
                  onClick={() => {
                    changePart(trip, part, undo.before)
                    setUndo(undefined)
                    // The day it was about
                    document.querySelector<HTMLElement>('.plan-nav [aria-pressed="true"]')?.focus()
                  }}
                >
                  Undo
                </button>
              </p>
            )}
          </div>
        </header>
        <ol className="timeline">
          {ride && stops.length > 0 && (
            <li className="stop home">
              <span className="time">{clock(today.start - ride.minutes - ride.after)}</span>
              <div>
                <p>Bus to {town.name}</p>
                <p className="leg">
                  About {ride.minutes} min from {city.name}.{' '}
                  <a href={lookUp('bus', part, { city: town.id }, hasDates(dates) ? dayDates[day] : undefined)} target="_blank" rel="noreferrer">
                    Look up connections
                  </a>
                </p>
              </div>
            </li>
          )}
          {!ride && hotel && stops.length > 0 && (
            <li className="stop home">
              <span className="time">{clock(startOf(today).leave)}</span>
              <p>From {hotel.name}</p>
            </li>
          )}
          {stops.map((stop, i) => {
            const { place, leg, closed, late, fixed, missed } = stop
            const about = [place.own && 'Your own stop', fixed !== undefined && 'Fixed', leg && describeLeg(leg)]
            return (
              <li key={place.id} className="stop" data-stop style={drag && { transform: `translateY(${drag.shift(i)}px)`, transition: drag.from === i ? 'none' : undefined, zIndex: drag.from === i ? 1 : undefined }}>
                <span className="time">{clock(stop.arrive)}</span>
                <h2>
                  <button aria-haspopup="dialog" onClick={() => setSelected(place.id)}>
                    {place.name}
                  </button>
                </h2>
                <div className="detail">
                  <p className="leg">{about.filter(Boolean).join(' · ')}</p>
                  {details[place.id]?.note && <p className="own-note">{details[place.id].note}</p>}
                  {missed > 0 && <p className="closed">You can’t be there at {clock(fixed!)}, only {count(missed, 'minute')} later.</p>}
                  {closed && <p className="closed">{describeHours(stop, today)}</p>}
                  {late && !closed && <p className="closed">Too late: you leave the city at {clock(today.end!)}.</p>}
                </div>
                {stops.length > 1 && (
                  <button className="handle" aria-label={`Reorder ${place.name}`} aria-description="Drag it, or use the up and down arrow keys" onPointerDown={startDrag(i)} onKeyDown={onKey(i)} />
                )}
              </li>
            )
          })}
          {today.hotel && back && (
            <li className="stop home">
              <span className="time">{clock(roundUp(stops.at(-1)!.leave + minutesOf(back)))}</span>
              <div>
                <p>{ride ? `Bus back to ${city.name}` : `Back at ${today.hotel.name}`}</p>
                {ride ? (
                  <p className="leg">
                    {back.walk} min walk to {today.hotel.name}, then about {ride.minutes} min.{' '}
                    <a href={lookUp('bus', { city: town.id }, part, hasDates(dates) ? dayDates[day] : undefined)} target="_blank" rel="noreferrer">
                      Look up connections
                    </a>
                  </p>
                ) : (
                  <p className="leg">{describeLeg(back)}</p>
                )}
              </div>
            </li>
          )}
        </ol>
        {today.stops > 0 && (
          <a className="quiet add-stop" href={`#add/${day + 1}`}>
            Add a stop
          </a>
        )}
        <footer className="plan-foot">
          {shut.length > 0 && (
            <section className="left">
              <p>Closed on your dates</p>
              <ul className="rows">
                {shut.map(({ id, name, months }) => (
                  <li key={id}>
                    <p>
                      {name}
                      <span>{describeSeason(months!)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {left.length > 0 && (
            <section className="left">
              <p>No room for these. Add a day, swap something out, or put them here yourself.</p>
              <ul className="rows">
                {left.map(({ id, name }) => (
                  <li key={id}>
                    <button onClick={() => change(`Put ${name} on ${dayName(dates, day)}.`, days.with(day, putIn(ids, id, today)))}>
                      {name}
                      <span>Put it here</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {part.plan && (
            <button className="quiet" onClick={planAgain}>
              Plan the days again for me
            </button>
          )}
          {dayDates.includes(cityNow(city.zone).date) && (
            <a className="quiet" href="#today">
              Back to today
            </a>
          )}
          <a className="quiet" href={addressOf(trip, '#places', city.id)}>
            Change your places
          </a>
          {ride && (
            <button className="quiet" onClick={stayHere}>
              Spend this day in {city.name} instead
            </button>
          )}
          <a className="quiet" href="#stay">
            {hotel ? 'Change your hotel or times' : 'Add your hotel and arrival times'}
          </a>
          <p>
            {city.town
              ? 'We don’t know the opening hours here, so check them before you go.'
              : hasDates(dates)
                ? 'Opening hours can differ on public holidays, so check before you go.'
                : 'Once you choose your dates, the plan takes the opening hours of each day into account.'}
          </p>
          {offline && <p role="status">Saved offline</p>}
        </footer>
      </div>
      {open && (
        <StopSheet
          key={open.place.id}
          stop={open}
          detail={details[open.place.id] ?? {}}
          dates={dates}
          dayDates={dayDates}
          calendar={calendar}
          day={day}
          swaps={() => (
            <Swaps
              swaps={swapsFor(days, day, stops.indexOf(open), calendar)}
              dayName={(index) => dayName(dates, index)}
              onSwap={(choice) => swap(open.place.id, choice)}
            />
          )}
          travel={(index) => notesFor(trip, part, dayDates[index]).map(({ text }) => text).join(' ')}
          onMove={(index) => moveTo(open.place, index)}
          onDetail={(detail) => setDetail(open.place.id, detail)}
          onRemove={() => change(`Took out ${open.place.name}.`, without(open.place.id), { kept: kept.filter((id) => id !== open.place.id) })}
          onClose={() => setSelected(undefined)}
        />
      )}
    </main>
  )
}

type Drag = { from: number; to: number; by: number; height: number }

/** Dragging a stop by its handle, with a finger or a mouse. The others make room while it moves. */
function useDrag(onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag>()
  const startDrag = (from: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return
    const handle = event.currentTarget
    const rows = [...handle.closest('ol')!.querySelectorAll<HTMLElement>('[data-stop]')].map((row) => row.getBoundingClientRect())
    const middles = rows.map((row) => row.top + row.height / 2 + scrollY)
    const [first, height] = [event.pageY, rows[from].height]
    const [top, bottom] = [rows[from].top + scrollY, rows[from].bottom + scrollY]
    let to = from
    const follow = (event: globalThis.PointerEvent) => {
      const by = event.pageY - first
      // It trades places with the next one as soon as its edge is halfway over it
      to = middles.filter((middle, i) => (i < from ? middle < top + by : i > from && middle < bottom + by)).length
      setDrag({ from, to, by, height })
      const edge = event.clientY < 90 ? -12 : event.clientY > innerHeight - 90 ? 12 : 0
      if (edge) scrollBy(0, edge)
    }
    const stop = (event: globalThis.PointerEvent) => {
      handle.removeEventListener('pointermove', follow)
      handle.removeEventListener('pointerup', stop)
      handle.removeEventListener('pointercancel', stop)
      setDrag(undefined)
      if (event.type === 'pointerup') onMove(from, to)
    }
    handle.setPointerCapture(event.pointerId)
    handle.addEventListener('pointermove', follow)
    handle.addEventListener('pointerup', stop)
    handle.addEventListener('pointercancel', stop)
  }
  const shift = (i: number) => {
    const { from, to, by, height } = drag!
    return i === from ? by : i > from && i <= to ? -height : i < from && i >= to ? height : 0
  }
  return { drag: drag && { ...drag, shift }, startDrag }
}

type SwapsProps = { swaps: Swap[]; dayName: (day: number) => string; onSwap: (swap: Swap) => void }

function Swaps({ swaps, dayName, onSwap }: SwapsProps) {
  if (!swaps.length) return <p className="closed">Nothing else is open at this time.</p>
  return (
    <ul className="swaps">
      {swaps.map((swap) => (
        <li key={swap.place.id}>
          <button onClick={() => onSwap(swap)}>
            {swap.place.name}
            <span>
              {swap.fromDay === undefined ? swap.place.area || areaAt(cityWith(swap.place.id).id, pointOf(swap.place.id)) || swap.place.kind : `Trade with ${dayName(swap.fromDay)}`},{' '}
              {count(swap.minutes, 'minute')} of walking that day
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function describeHours({ place, arrive }: Stop, { weekday, month }: Day) {
  if (place.months && !isInSeason(place, month)) return `Closed in ${monthName(month!)}. ${describeSeason(place.months)}.`
  const hours = hoursOn(place, weekday, month)
  if (hours && arrive < hours[0] * 60) return `Closed then: it opens at ${clock(hours[0] * 60)}.`
  return hours ? `Too late: it closes at ${clock(hours[1] * 60)}.` : 'Closed all day.'
}

import { useEffect, useRef, useState } from 'react'
import { Ask } from './Ask.tsx'
import { activeTrips, addressOf, changePart, changeTrip, nameOfTrip, newPart, newTrip, useAccount, useIsOnline } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { addDays, countDays, dayName, daysFrom, formatMonth, formatRange, type Dates } from './dates.ts'
import { dayOutsFrom, nextRun, pickGetaways, regionFor, regionNear, runsOn, type Getaway, type Region } from './getaways.ts'
import type { City } from './places.ts'
import { styleOf, travel, usualPace } from './travel.ts'
import { datesOf, overlapping, type Part, type Trip } from './trips.ts'
import { addDayOut, daysOut, freeDays, hop, takeOutDay } from './way.ts'

const checkedIn = ({ checked }: Getaway) => `Checked in ${formatMonth(`${checked}-01`)}`
const nameOf = (getaway: Getaway) => cityOf(getaway.id).name

type ActionProps = { trip: Trip; part: Part; town: City; onSaid: (text: string) => void }

/** A day out in a guide town nearby: add it, on the day chosen when there's more than one, or take it out again */
export function DayOutAction({ trip, part, town, onSaid }: ActionProps) {
  const city = cityOf(part.city)
  const [isPicking, setPicking] = useState(false)
  const [isAsking, setAsking] = useState(false)
  // The day button that was tapped is gone once it's added, so the row's own button takes the focus
  const [focus, setFocus] = useState<{ id: string }>()
  useEffect(() => document.getElementById(focus?.id ?? '')?.focus(), [focus])
  const out = daysOut(trip, part).find((out) => out.city === town.id)
  const { free, why, short } = freeDays(trip, part, town.id)
  const { stops } = styleOf(trip, trip.group?.travel ?? travel)
  const button = `out-${town.id}-button`
  const add = (day: number) => {
    changePart(trip, part, addDayOut(part, { day, city: town.id }, stops))
    setPicking(false)
    onSaid(`${town.name} added to ${dayName(part.dates, day)}.`)
    setFocus({ id: button })
  }
  if (out && isAsking)
    return (
      <Ask
        question={`Take the day out in ${town.name} off ${dayName(part.dates, out.day)}? Its places go too.`}
        yes="Take it out"
        no="Keep it"
        onYes={() => {
          changePart(trip, part, takeOutDay(part, town.id))
          setAsking(false)
          onSaid(`${dayName(part.dates, out.day)} is a day in ${city.name} again.`)
          setFocus({ id: button })
        }}
        onNo={() => {
          setAsking(false)
          setFocus({ id: button })
        }}
      />
    )
  if (out)
    return (
      <div className="day-out">
        <p>Day out on {dayName(part.dates, out.day)}</p>
        <button id={button} className="quiet" aria-label={`Take out the day out in ${town.name}`} onClick={() => setAsking(true)}>
          Take it out
        </button>
      </div>
    )
  if (!free.length) return <p className="note">No free day in {city.name} for this.</p>
  return (
    <>
      <button
        id={button}
        className="quiet"
        aria-label={`Add a day out in ${town.name}`}
        {...(free.length > 1 && { 'aria-expanded': isPicking })}
        onClick={() => (free.length === 1 ? add(free[0]) : setPicking(!isPicking))}
      >
        Add a day out
      </button>
      {isPicking && (
        <>
          <p id={`out-${town.id}`}>Which day?</p>
          <div className="days" role="group" aria-labelledby={`out-${town.id}`} aria-describedby={why ? `out-${town.id}-why` : undefined}>
            {Array.from({ length: countDays(part.dates) }, (_, i) => {
              const isFree = free.includes(i)
              const day = dayName(part.dates, i, 'short')
              return (
                <button key={i} aria-label={isFree ? dayName(part.dates, i) : `${day}, ${short[i] ?? 'not free'}`} aria-disabled={!isFree || undefined} onClick={() => isFree && add(i)}>
                  {day}
                </button>
              )
            })}
          </div>
          {why && <p id={`out-${town.id}-why`}>{why}</p>}
        </>
      )}
    </>
  )
}

/** At the end of Today: days out from the town you're staying in. Never a new trip, as these dates are taken */
export function DayOuts({ trip, part, today }: { trip: Trip; part: Part; today: string }) {
  const [said, setSaid] = useState('')
  const isOnline = useIsOnline()
  const rows = dayOutsFrom(part, today)
  const city = cityOf(part.city)
  if (!rows.length) return null
  return (
    <section className="day-outs" aria-labelledby="day-outs">
      <h2 id="day-outs">Day outs from {city.name}</h2>
      <ul>
        {rows.map((row) => {
          const town = 'guide' in row ? row.guide : cityOf(row.getaway.id)
          return (
            <li key={town.id} data-city={'guide' in row ? town.id : undefined}>
              {/* Towns without a guide have no photo yet, and no grey square instead */}
              {town.photo && <CityPhoto city={town} isSmall />}
              <div>
                <h3>{town.name}</h3>
                {'guide' in row ? (
                  <>
                    <p className="prose">{row.guide.why}</p>
                    <p className="note">about {hop(city.id, town.id).minutes} min by bus</p>
                    <DayOutAction trip={trip} part={part} town={town} onSaid={setSaid} />
                  </>
                ) : (
                  <>
                    <p className="prose">{row.getaway.line}</p>
                    <p className="note">{row.getaway.fact}</p>
                    <div className="day-out">
                      <p className="note">{checkedIn(row.getaway)}</p>
                      {!isOnline ? (
                        <p className="note">Check times needs a connection</p>
                      ) : (
                        <a className="quiet" href={row.getaway.source} target="_blank" rel="noreferrer" aria-label={`Check times for ${town.name}, opens in a new tab`}>
                          Check times
                        </a>
                      )}
                    </div>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="note">That’s all for now.</p>
      <p className="note" role="status">
        {said}
      </p>
      <a className="quiet another" href="#search">
        Plan another trip
      </a>
    </section>
  )
}

/** Home's ideas for a trip a day away, from where you are. Asks where that is when it isn't known */
export function Getaways({ today, todayIn, when, onChangeDates }: { today: string; todayIn?: string; /** The search's dates, if chosen */ when?: Dates; onChangeDates: (city: City) => void }) {
  const { trips } = useAccount()
  const [chosen, setChosen] = useState(() => localStorage.getItem('region'))
  const [isAsking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const [clash, setClash] = useState<{ getaway: Getaway; other: Trip }>()
  // After a region is chosen the buttons are gone, so the focus goes to the ideas' heading
  const isMoving = useRef(false)
  const from = regionFor(todayIn, chosen)
  if (from === null) return null
  const choose = (region: Region) => {
    localStorage.setItem('region', region)
    setChosen(region)
    setAsking(false)
    isMoving.current = true
    setNote('')
  }
  // The position is compared here, and only the region is kept
  const locate = () => {
    setNote('Looking for you')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const region = regionNear([coords.latitude, coords.longitude])
        if (region) choose(region)
        else setNote('We don’t have ideas for where you are yet.')
      },
      () => setNote('Your phone didn’t share its position.'),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 },
    )
  }
  if (!from || isAsking)
    return (
      <section className="where-now" aria-labelledby="where-now">
        <h2
          id="where-now"
          tabIndex={-1}
          ref={(heading) => {
            if (!heading || !isMoving.current) return
            isMoving.current = false
            heading.focus()
          }}
        >
          Where are you now?
        </h2>
        <p className="note">We’ll show trips that are a day away.</p>
        <div className="regions">
          <button className="button plain" onClick={() => choose('coast')}>
            Slovenian coast
          </button>
          <button className="button plain" onClick={() => choose('ljubljana')}>
            Ljubljana
          </button>
        </div>
        {'geolocation' in navigator && (
          <button className="quiet" onClick={locate}>
            Use my location
          </button>
        )}
        <p className="note" role="status">
          {note}
        </p>
      </section>
    )

  const tomorrow = addDays(today, 1)
  const rows = pickGetaways(from.region, tomorrow)
  const photos = rows.flatMap(({ photo }) => photo ?? [])
  // A new unsaved trip, one day long or two for a night, on the first day it runs that's free of other trips:
  // from the search's first day if there is one, otherwise from tomorrow. Taken days are refused
  const plan = (getaway: Getaway) => {
    const length = getaway.kind === 'night' ? 2 : 1
    const isFree = (date: string) => runsOn(getaway, date) && overlapping(activeTrips(trips), daysFrom(date, length)).length === 0
    const from = when && when.start > today ? when.start : tomorrow
    const days = Array.from({ length: 28 }, (_, i) => addDays(from, i))
    const start = days.find(isFree) ?? nextRun(getaway, from) ?? nextRun(getaway, tomorrow)!
    const dates = daysFrom(start, length)
    const [other] = overlapping(activeTrips(trips), dates)
    if (other) return setClash({ getaway, other })
    const trip = newTrip(getaway.id)
    changeTrip(trip, { parts: [newPart(getaway.id, dates)], people: { adults: 2, children: 0 }, pace: usualPace() })
    location.hash = addressOf(trip, '#places', getaway.id)
  }
  const describe = (getaway: Getaway) => (
    <>
      <p className="prose">{getaway.line}</p>
      <p className="note">{getaway.fact}</p>
      <p className="kind">{getaway.kind === 'day' ? 'Day trip' : 'One night'}</p>
      <p className="note">{checkedIn(getaway)}</p>
    </>
  )
  return (
    <section className="getaways" aria-labelledby="getaways">
      <header>
        <h2
          id="getaways"
          tabIndex={-1}
          ref={(heading) => {
            if (!heading || !isMoving.current) return
            isMoving.current = false
            heading.focus()
          }}
        >
          From {from.name}
        </h2>
        {!todayIn && (
          <button
            className="quiet"
            onClick={() => {
              isMoving.current = true
              setAsking(true)
            }}
          >
            Not here?
          </button>
        )}
      </header>
      <ul>
        {rows.map((getaway) => {
          const town = cityOf(getaway.id)
          return (
            <li key={getaway.id} data-city={town.photo ? town.id : undefined}>
              <a
                href="#places"
                onClick={(event) => {
                  event.preventDefault()
                  plan(getaway)
                }}
              >
                {getaway.photo ? (
                  <img src={`/photos/${getaway.photo.file}`} alt="" style={{ objectPosition: getaway.photo.focus }} />
                ) : (
                  town.photo && <CityPhoto city={town} isSmall />
                )}
                <div>
                  <h3>{nameOf(getaway)}</h3>
                  {describe(getaway)}
                </div>
              </a>
              {clash?.getaway === getaway && (
                <div className="refused" role="status">
                  <p>
                    You already have a trip on these dates: {nameOfTrip(clash.other)}, {formatRange(datesOf(clash.other))}.
                  </p>
                  <a className="quiet" href={addressOf(clash.other)}>
                    Open {nameOfTrip(clash.other).replace(' (not saved)', '')}
                  </a>
                  <button className="quiet" onClick={() => onChangeDates(town)}>
                    Change the dates
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="note">That’s all for now.</p>
      {photos.length > 0 && (
        <details className="credits">
          <summary>Photo credits</summary>
          <p>Photos are cropped and resized.</p>
          {photos.map((photo) => (
            <p key={photo.file}>
              <a href={photo.source}>{photo.title}</a> by {photo.author}, <a href={photo.licenceUrl}>{photo.licence}</a>
            </p>
          ))}
        </details>
      )}
    </section>
  )
}

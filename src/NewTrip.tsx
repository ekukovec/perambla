import { useEffect, useRef, useState } from 'react'
import { changeTrip, describeGroup, isMine, newPart, newTrip, readTravellers, titleOfTrip, type User } from './account.ts'
import { Calendar } from './Calendar.tsx'
import { CityPhoto } from './CityPhoto.tsx'
import { cities, cityOf, learn } from './cities/index.ts'
import { MAX_DAYS, addDays, countDays, daysFrom, formatRange, hasDates, someday, type Dates } from './dates.ts'
import type { City } from './places.ts'
import { takeOutDay } from './way.ts'
import { findTowns, simple, type FoundTown } from './towns.ts'
import { TravellerLink } from './Traveller.tsx'
import { paces, styleOf, travel, type Pace } from './travel.ts'
import { MAX_PARTS, MAX_PEOPLE, datesOf, inOrder, type Traveller, type Trip } from './trips.ts'

/** Any city in the world, the ones with a guide first. When it `isForPeople`, travellers too. */
export function CityField({ onChoose, isForPeople }: { onChoose: (city: City) => void; isForPeople?: boolean }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ for: string; towns: FoundTown[]; failed?: boolean }>({ for: '', towns: [] })
  const wanted = simple(text)
  useEffect(() => {
    let isLatest = true
    findTowns(wanted).then(
      (towns) => isLatest && setFound({ for: wanted, towns }),
      () => isLatest && setFound({ for: wanted, towns: [], failed: true }),
    )
    return () => void (isLatest = false)
  }, [wanted])
  const [people, setPeople] = useState<{ for: string; travellers: Traveller[] }>({ for: '', travellers: [] })
  useEffect(() => {
    if (!isForPeople || wanted.length < 2) return
    let isLatest = true
    const show = (travellers: Traveller[]) => isLatest && setPeople({ for: wanted, travellers })
    const timer = setTimeout(() => void readTravellers({ name: wanted }).then(show, () => show([])), 250)
    return () => {
      isLatest = false
      clearTimeout(timer)
    }
  }, [wanted, isForPeople])
  const travellers = isForPeople && people.for === wanted ? people.travellers : []
  const guides = wanted ? cities.filter(({ name }) => simple(name).startsWith(wanted)) : []
  // While the next letter is looked up, the towns that still match stay
  const towns = found.towns.filter(({ town }) => !cities.some(({ name, country }) => name === town.name && country === town.country))
  const isDone = found.for === wanted && wanted.length > 1 && (!isForPeople || people.for === wanted)
  return (
    <div className="city-field">
      <label className="field">
        {isForPeople ? 'Search' : 'Where to?'}
        <input value={text} placeholder={isForPeople ? 'Cities and travellers' : 'Choose a city'} autoComplete="off" onChange={(event) => setText(event.target.value)} />
      </label>
      <ul aria-label={isForPeople ? 'Found' : 'Cities'}>
        {guides.map((city) => (
          <li key={city.id} data-city={city.id}>
            <button type="button" onClick={() => onChoose(city)}>
              <span>
                {city.name}, {city.country}
                <small>Perambla guide</small>
              </span>
              <img src={`/photos/${city.photo.file}`} alt="" />
            </button>
          </li>
        ))}
        {travellers.map((person) => (
          <li key={person.id}>
            <TravellerLink person={person} />
          </li>
        ))}
        {wanted.length > 1 &&
          towns.map(({ id, region, town }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  learn(id, town)
                  onChoose(cityOf(id))
                }}
              >
                {[town.name, region, town.country].filter(Boolean).join(', ')}
              </button>
            </li>
          ))}
      </ul>
      <p className="small" role="status">
        {isDone && !guides.length && !towns.length && !travellers.length && (found.failed ? 'The list of cities didn’t load. Check your connection.' : `${isForPeople ? 'Nothing' : 'No city'} found. Check the spelling, or try ${isForPeople ? 'the' : 'its'} English name.`)}
      </p>
    </div>
  )
}

type StepperProps = { label: string; value: number; min: number; max: number; onChange: (value: number) => void }

const Stepper = ({ label, value, min, max, onChange }: StepperProps) => (
  <div className="stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
      −
    </button>
    <output>{value}</output>
    <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
      +
    </button>
  </div>
)

const usualPace = () => (Object.keys(paces) as Pace[]).find((pace) => paces[pace] === travel.stops)!

/** A city in the form. While there are no dates, only its `days` count. */
type Row = { id: string; city?: City; dates?: Dates; days: number }
const emptyRow = (city?: City): Row => ({ id: crypto.randomUUID(), city, days: 3 })

const inDays = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`

/** One city after the other, from a first day on */
function layOut(rows: Row[], start: string): Row[] {
  let next = start
  return rows.map((row) => {
    const dates = daysFrom(next, row.days)
    next = addDays(dates.end, 1)
    return { ...row, dates }
  })
}

type Props = { user: User | null; trip?: Trip; start?: City; isAdding?: boolean }

/** Where, when and who. The same form makes a trip and changes one. `isAdding` opens it with room for another city. */
export function NewTrip({ user, trip, start, isAdding }: Props) {
  const [before] = useState(trip?.parts ?? [])
  const [rows, setRows] = useState<Row[]>(() => {
    const now = before.map(({ id, city, dates }) => ({ id, city: cityOf(city), dates, days: countDays(dates) }))
    return isAdding || !trip ? [...now, emptyRow(start)] : now
  })
  // Only one city is open at a time. Alone, it always is
  const [opened, setOpened] = useState(isAdding || rows.length === 1 ? rows.at(-1)!.id : '')
  const [isUndated, setUndated] = useState(!!trip && !hasDates(datesOf(trip)))
  const [isChoosing, setChoosing] = useState(!!start && !trip)
  const [people, setPeople] = useState(trip?.people ?? { adults: 2, children: 0 })
  const [pace, setPace] = useState<Pace>(trip?.pace ?? usualPace())
  const [error, setError] = useState('')
  // A second tap before the next screen shows would save it twice
  const isSaved = useRef(false)
  const { stops } = styleOf({ pace, people }, travel)
  const open = rows.length === 1 ? rows[0] : rows.find(({ id }) => id === opened)
  const canAdd = rows.length < MAX_PARTS && rows.every(({ city }) => city)

  const change = (id: string, changes: Partial<Row>) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)))
    setError('')
  }
  const show = (row: Row) => {
    setOpened(row.id)
    setChoosing(!isUndated)
  }
  const add = () => {
    const row = emptyRow()
    setRows([...rows, row])
    show(row)
  }
  const remove = ({ id, city }: Row) => {
    const kept = trip?.parts.find((part) => part.id === id)?.kept.length
    if (kept && !confirm(`Take ${city!.name} out of the trip? What you kept and planned there goes too, once you save.`)) return
    setRows(rows.filter((row) => row.id !== id))
    setError('')
  }
  const forgetDates = () => {
    setRows(rows.map((row) => ({ ...row, days: row.dates ? countDays(row.dates) : row.days })))
    setUndated(true)
    setError('')
  }

  const save = () => {
    // Someone who tapped "Add another city" and then thought better of it
    const filled = rows.filter(({ city }, i) => city || (!i && rows.length === 1))
    if (filled.some(({ city }) => !city)) return setError('Choose a city first.')
    const missing = !isUndated && filled.find(({ dates }) => !dates)
    if (missing) {
      show(missing)
      return setError(`Add your dates${filled.length > 1 ? ` in ${missing.city!.name}` : ''}, or tap “I don’t know the dates yet”.`)
    }
    const chosen = (isUndated ? layOut(filled, someday(1).start) : filled).map((row) => ({ ...row, city: row.city!, dates: row.dates! }))
    chosen.sort((a, b) => a.dates.start.localeCompare(b.dates.start) || a.dates.end.localeCompare(b.dates.end))
    const clash = chosen.findIndex(({ dates }, i) => i > 0 && dates.start < chosen[i - 1].dates.end)
    if (clash > 0)
      return setError(`${chosen[clash].city.name} starts before you leave ${chosen[clash - 1].city.name}. The last day in one city can be the first in the next, but not more.`)
    // A day out past the end of a shorter stay goes, with what was kept there
    const lostIn = (id: string, dates: Dates) => (trip?.parts.find((part) => part.id === id)?.out ?? []).filter(({ day }) => day >= countDays(dates))
    const lost = chosen.flatMap(({ id, dates }) => lostIn(id, dates))
    if (!lost.every(({ city }) => confirm(`Take the day out in ${cityOf(city).name} off the trip? Its places go too, once you save.`))) return
    const parts = chosen.flatMap(({ id, city, dates }) => {
      const part = trip?.parts.find((part) => part.id === id)
      if (part) return [lostIn(id, dates).reduce((next, { city }) => ({ ...next, ...takeOutDay(next, city) }), { ...part, dates })]
      // Someone else can have taken it out in the meantime
      return before.some((part) => part.id === id) ? [] : [newPart(city.id, dates)]
    })
    // Or added one
    const others = trip?.parts.filter(({ id }) => !before.some((part) => part.id === id)) ?? []
    if (!parts.length && !others.length) return setError('Someone else took this city out of the trip. Go back to see it now.')
    if (isSaved.current) return
    isSaved.current = true
    changeTrip(trip ?? newTrip(chosen[0].city.id), { parts: inOrder([...parts, ...others]), people, pace })
    const isTogether = user && people.adults + people.children > 1
    location.hash = trip ? '#trip' : isTogether ? '#coming' : rows.length > 1 ? '#trip' : '#places'
  }
  const deleteTrip = () => {
    if (!trip || !confirm(`Delete this trip? It will be gone ${describeGroup(trip) ? 'for everyone on it' : 'from all your devices'}.`)) return
    changeTrip(trip, { deleted: true })
    location.hash = user ? '#trips' : '#home'
  }

  const pictured = open?.city ?? rows.find(({ city }) => city)?.city
  const cityForm = (row: Row) => {
    const { id, city, dates, days } = row
    const isOnTrip = before.some((part) => part.id === id)
    const total = rows.reduce((sum, { days }) => sum + days, 0)
    const last = rows[rows.indexOf(row) - 1]?.dates?.end
    return (
      <>
        {city && rows.length === 1 && (
          <div className="chosen-city">
            <CityPhoto key={city.id} city={city} isSmall />
            <p>
              {city.name}, {city.country}
              {!city.town && <small>Perambla guide</small>}
            </p>
            {!isOnTrip && (
              <button className="quiet" onClick={() => change(id, { city: undefined })}>
                Change
              </button>
            )}
          </div>
        )}
        {!city && (
          <CityField
            onChoose={(city) => {
              change(id, { city })
              setChoosing(!dates)
            }}
          />
        )}
        <section aria-label={city && rows.length > 1 ? `When in ${city.name}` : 'When'}>
          <div className="when">
            <h2>When?</h2>
            {!isUndated && (
              <button className="quiet" aria-expanded={isChoosing} onClick={() => setChoosing(!isChoosing)}>
                {dates ? `${formatRange(dates)}, ${inDays(countDays(dates))}` : 'Add dates'}
              </button>
            )}
          </div>
          {isUndated ? (
            <>
              <Stepper label="How many days?" value={days} min={1} max={MAX_DAYS} onChange={(days) => change(id, { days })} />
              {rows.length === 1 && (
                <button
                  className="quiet"
                  onClick={() => {
                    setUndated(false)
                    change(id, { dates: undefined })
                    setChoosing(true)
                  }}
                >
                  Choose dates instead
                </button>
              )}
            </>
          ) : (
            isChoosing && (
              <>
                <Calendar dates={dates} near={last} onChange={(dates) => change(id, { dates, days: countDays(dates) })} />
                <button className="quiet" onClick={forgetDates}>
                  I don’t know the dates yet
                </button>
              </>
            )
          )}
        </section>
        {isUndated && rows.length > 1 && total <= MAX_DAYS && (
          <details className="first-day">
            <summary>Choose the first day of the trip</summary>
            <Calendar
              length={total}
              onChange={({ start }) => {
                setRows(layOut(rows, start))
                setUndated(false)
                setChoosing(false)
              }}
            />
          </details>
        )}
      </>
    )
  }

  return (
    <main className="new-trip" data-city={pictured?.id}>
      <div className="form">
        <a className="back" href={trip ? '#trip' : user ? '#trips' : '#home'}>
          {trip ? titleOfTrip(trip) : user ? 'Trips' : 'Home'}
        </a>
        <h1>{trip ? 'Change the trip' : 'Plan a new trip'}</h1>
        {rows.length === 1 ? (
          cityForm(rows[0])
        ) : (
          <ul className="cities" aria-label="Cities">
            {rows.map((row) => (
              <li key={row.id} data-city={row.city?.id ?? ''} aria-current={row === open || undefined}>
                <div className="city-row">
                  <p>
                    <b>{row.city?.name ?? 'Another city'}</b>
                    {row.city && (isUndated ? inDays(row.days) : row.dates ? formatRange(row.dates) : 'No dates yet')}
                  </p>
                  {row !== open && (
                    <button className="quiet" aria-label={`Change ${row.city?.name ?? 'the new city'}`} onClick={() => show(row)}>
                      Change
                    </button>
                  )}
                  <button className="quiet" aria-label={`Remove ${row.city?.name ?? 'the new city'}`} onClick={() => remove(row)}>
                    Remove
                  </button>
                </div>
                {row === open && cityForm(row)}
              </li>
            ))}
          </ul>
        )}
        {canAdd && (
          <button className="quiet" onClick={add}>
            Add another city
          </button>
        )}

        <fieldset className="pace">
          <legend>Pace</legend>
          {(Object.keys(paces) as Pace[]).map((name) => (
            <label key={name}>
              <input type="radio" name="pace" checked={pace === name} onChange={() => setPace(name)} />
              <span>{name[0].toUpperCase() + name.slice(1)}</span>
            </label>
          ))}
          <p className="note">
            About {stops} stops a day{people.children > 0 && ', with shorter walks for the children'}
          </p>
        </fieldset>

        <Stepper
          label="Adults"
          value={people.adults}
          min={1}
          max={MAX_PEOPLE - people.children}
          onChange={(adults) => setPeople({ ...people, adults })}
        />
        <Stepper
          label="Children"
          value={people.children}
          min={0}
          max={MAX_PEOPLE - people.adults}
          onChange={(children) => setPeople({ ...people, children })}
        />

        <p className="error" role="alert">
          {error}
        </p>
        <button className={rows.length === 1 && rows[0].city ? 'button' : 'button ink'} onClick={save}>
          {trip ? 'Save' : 'Start planning'}
        </button>
        {trip && isMine(trip) && (
          <button className="quiet" onClick={deleteTrip}>
            Delete this trip
          </button>
        )}
      </div>
      <div className="picture">{pictured && <CityPhoto key={pictured.id} city={pictured} />}</div>
    </main>
  )
}

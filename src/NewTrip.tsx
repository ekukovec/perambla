import { Suspense, lazy, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Ask } from './Ask.tsx'
import { activeTrips, addressOf, changeTrip, deleteTrip, describeGroup, isMine, nameOfTrip, newPart, newTrip, readTravellers, titleOfTrip, useAccount, type User } from './account.ts'
import { Calendar, type Taken } from './Calendar.tsx'
import { CityPhoto } from './CityPhoto.tsx'
import { cities, cityOf, learn } from './cities/index.ts'
import { MAX_DAYS, addDays, countDays, daysFrom, formatRange, hasDates, someday, type Dates } from './dates.ts'
import type { City } from './places.ts'
import { takeOutDay } from './way.ts'
import { findTowns, simple, type FoundTown } from './towns.ts'
import { TravellerLink } from './Traveller.tsx'
import { paces, styleOf, travel, usualPace, type Pace } from './travel.ts'
import { MAX_PARTS, MAX_PEOPLE, datesOf, inOrder, overlapping, type Traveller, type Trip } from './trips.ts'

// It brings the street tiles with it
const RouteMap = lazy(() => import('./RouteMap.tsx').then(({ RouteMap }) => ({ default: RouteMap })))

type CityFieldProps = {
  onChoose: (city: City) => void
  isForPeople?: boolean
  label?: string
  placeholder?: string
  /** With nothing typed, the guides are the list */
  hasGuides?: boolean
  /** The town chosen before, shown in the field */
  value?: string
  onFocus?: () => void
}

/** Any town in the world, the ones with a guide first. When it `isForPeople`, travellers too. */
export function CityField({ onChoose, isForPeople, label, placeholder, hasGuides, value = '', onFocus }: CityFieldProps) {
  const [text, setText] = useState(value)
  // Once one is chosen, the list goes until something else is typed
  const [isChosen, setChosen] = useState(!!value)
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
  const choose = (city: City) => {
    if (!isForPeople) {
      setText(city.name)
      setChosen(true)
    }
    onChoose(city)
  }
  const travellers = isForPeople && people.for === wanted ? people.travellers : []
  const guides = isChosen ? [] : wanted ? cities.filter(({ name }) => simple(name).startsWith(wanted)) : hasGuides ? cities : []
  // While the next letter is looked up, the towns that still match stay
  const towns = isChosen ? [] : found.towns.filter(({ town }) => !cities.some(({ name, country }) => name === town.name && country === town.country)).slice(0, isForPeople ? 3 : undefined)
  const isDone = !isChosen && found.for === wanted && wanted.length > 1 && (!isForPeople || people.for === wanted)
  // Down and Up go from the field through the list. ponytail: moves the focus itself, not a full combobox with aria-activedescendant
  const onArrow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('input, ul a, ul button')]
    const next = items[items.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    event.preventDefault()
    next.focus()
  }
  const failed = navigator.onLine ? 'The list of towns didn’t load. Check your connection.' : 'Without a connection, only Perambla guides can be found.'
  return (
    <div className="city-field" onKeyDown={onArrow}>
      <label className="field">
        {label ?? (isForPeople ? 'Search' : 'Where to?')}
        <input
          value={text}
          placeholder={placeholder ?? (isForPeople ? 'Cities and travellers' : 'Choose a town')}
          autoComplete="off"
          onFocus={onFocus}
          onChange={(event) => {
            setText(event.target.value)
            setChosen(false)
          }}
        />
      </label>
      {!wanted && guides.length > 0 && <p className="list-head">Perambla guides</p>}
      <ul aria-label={isForPeople ? 'Found' : 'Towns'}>
        {guides.map((city) => (
          <li key={city.id} data-city={city.id}>
            <button type="button" onClick={() => choose(city)}>
              <span>
                <b>{city.name}</b>
                <small>{city.country}, Perambla guide</small>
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
                  choose(cityOf(id))
                }}
              >
                {[town.name, region, town.country].filter(Boolean).join(', ')}
                {/* Among guides and travellers, a town is for planning a trip to */}
                {isForPeople && <small>Plan a trip</small>}
              </button>
            </li>
          ))}
      </ul>
      <p className="small" role="status">
        {isDone && !guides.length && !towns.length && !travellers.length && (found.failed ? failed : `${isForPeople ? 'Nothing' : 'No town'} found. Check the spelling, or try ${isForPeople ? 'the' : 'its'} English name.`)}
      </p>
    </div>
  )
}

type StepperProps = { label: string; value: number; min: number; max: number; onChange: (value: number) => void }

export const Stepper = ({ label, value, min, max, onChange }: StepperProps) => (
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

/** A city in the form. While there are no dates, only its `days` count. One that `isOut` goes when the form is saved. */
type Row = { id: string; city?: City; dates?: Dates; days: number; isOut?: boolean }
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
  const { trips } = useAccount()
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
  const [refused, setRefused] = useState<Taken>()
  const [isDeleting, setDeleting] = useState(false)
  // Said out loud when a city is taken out, from a live region that's always there
  const [outSaid, setOutSaid] = useState('')
  // Day outs that a shorter stay leaves no room for, asked about before saving
  const [lostOuts, setLostOuts] = useState<string[]>()
  // After Remove, Undo and Delete, the button that takes their place
  const [focus, setFocus] = useState<{ id: string }>()
  useEffect(() => document.getElementById(focus?.id ?? '')?.focus(), [focus])
  // A second tap before the next screen shows would save it twice
  const isSaved = useRef(false)
  // Leaving with changes that aren't saved asks first. The link that was tapped, until the answer
  const [leaving, setLeaving] = useState<HTMLAnchorElement>()
  const isLeaving = useRef(false)
  const shape = () => JSON.stringify([rows.map(({ id, city, dates, days, isOut }) => [id, city?.id, dates, days, !!isOut]), people, pace, isUndated])
  const [first] = useState(shape)
  const isChanged = !!trip && shape() !== first
  useEffect(() => {
    if (!isChanged) return
    // Every link out: the back link, the tabs, the trip's rows. ponytail: not the browser's Back button or a typed address, which only a history trap could stop
    const onClick = (event: globalThis.MouseEvent) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]')
      if (!link || isLeaving.current || link.getAttribute('href') === location.hash || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return
      event.preventDefault()
      event.stopPropagation()
      setLeaving(link)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [isChanged])
  const { stops } = styleOf({ pace, people }, travel)
  const live = rows.filter(({ isOut }) => !isOut)
  const open = rows.length === 1 ? rows[0] : live.find(({ id }) => id === opened)
  const canAdd = live.length < MAX_PARTS && live.every(({ city }) => city)
  const isDraft = !!trip && (!!trip.unsaved || !trip.updated)

  // One trip per date. On a shared trip, these are the trips of whoever is changing it
  const others = activeTrips(trips).filter(({ id }) => id !== trip?.id)
  const taken = others.flatMap((other) => (hasDates(datesOf(other)) ? [{ name: nameOfTrip(other), dates: datesOf(other) }] : []))
  // Made before the rule, or by someone else on a shared trip. It can still be saved, and the dates can be moved away.
  // It's about the dates as saved, so it stays put while dates are being chosen, and goes once new ones are saved
  const saved = before.length ? datesOf({ parts: before }) : undefined
  const [old] = saved && hasDates(saved) ? overlapping(others, saved) : []

  const change = (id: string, changes: Partial<Row>) => {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)))
    setError('')
    setRefused(undefined)
    setLostOuts(undefined)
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
  // Nothing goes before the form is saved, so it can be undone
  const remove = (row: Row, isOut = true) => {
    change(row.id, { isOut })
    setFocus({ id: `${isOut ? 'undo' : 'remove'}-${row.id}` })
    setOutSaid(isOut ? outText(row) : '')
  }
  const forgetDates = () => {
    setRows(rows.map((row) => ({ ...row, days: row.dates ? countDays(row.dates) : row.days })))
    setUndated(true)
    setError('')
  }

  const kept = (row: Row) => trip?.parts.find((part) => part.id === row.id)?.kept.length ?? 0
  const outText = (row: Row) =>
    `${row.city?.name ?? 'The new city'} is out of the trip.${kept(row) > 0 ? ` Its ${kept(row)} kept ${kept(row) === 1 ? 'place goes' : 'places go'} when you save.` : ''}`

  const save = (isSure = false) => {
    // Someone who tapped "Add another city" and then thought better of it
    const filled = live.filter(({ city }, i) => city || (!i && live.length === 1))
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
    if (lost.length && !isSure) return setLostOuts(lost.map(({ city }) => cityOf(city).name))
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
    const changed = trip ?? newTrip(chosen[0].city.id)
    changeTrip(changed, { parts: inOrder([...parts, ...others]), people, pace })
    const isTogether = user && people.adults + people.children > 1
    location.hash = trip ? addressOf(changed) : isTogether ? '#coming' : rows.length > 1 ? addressOf(changed) : addressOf(changed, '#places', chosen[0].city.id)
  }
  const confirmDelete = (isOn: boolean) => {
    setDeleting(isOn)
    if (!isOn) setFocus({ id: 'delete' })
  }
  const deleteNow = () => {
    if (!trip) return
    deleteTrip(trip)
    location.hash = user ? '#trips' : '#home'
  }

  const pictured = open?.city ?? live.find(({ city }) => city)?.city
  const onMap = live.flatMap(({ id, city }) => (city ? [trip?.parts.find((part) => part.id === id) ?? { ...newPart(city.id), id }] : []))
  const cityForm = (row: Row) => {
    const { id, city, dates, days } = row
    const isOnTrip = before.some((part) => part.id === id)
    const total = live.reduce((sum, { days }) => sum + days, 0)
    const last = live[live.indexOf(row) - 1]?.dates?.end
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
        <section
          aria-label={city && rows.length > 1 ? `When in ${city.name}` : 'When'}
          onKeyDown={(event) => {
            // Closes the calendar, back on the button that opened it
            if (event.key !== 'Escape' || !isChoosing) return
            setChoosing(false)
            setFocus({ id: `when-${id}` })
          }}
        >
          <div className="when">
            <h3>When?</h3>
            {!isUndated && (
              <button id={`when-${id}`} className="quiet" aria-expanded={isChoosing} onClick={() => setChoosing(!isChoosing)}>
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
                <Calendar dates={dates} near={last} taken={taken} hasTwo onRefuse={setRefused} onChange={(dates) => change(id, { dates, days: countDays(dates) })} />
                <Refused other={refused} onClear={() => change(id, { dates: undefined })} />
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
              taken={taken}
              onRefuse={setRefused}
              onChange={({ start }) => {
                setRows([...layOut(live, start), ...rows.filter(({ isOut }) => isOut)])
                setUndated(false)
                setChoosing(false)
                setRefused(undefined)
              }}
            />
            <Refused other={refused} onClear={() => setRefused(undefined)} />
          </details>
        )}
      </>
    )
  }

  return (
    <main className="new-trip" data-city={pictured?.id}>
      <div className="form">
        <a className="back" href={trip ? addressOf(trip) : user ? '#trips' : '#home'}>
          {trip ? titleOfTrip(trip) : user ? 'Trips' : 'Home'}
        </a>
        <h1>{trip ? 'Change the trip' : 'Plan a new trip'}</h1>
        {leaving && (
          <Ask
            question="Leave without saving your changes?"
            yes="Leave"
            no="Keep editing"
            onYes={() => {
              isLeaving.current = true
              leaving.click()
            }}
            onNo={() => {
              setLeaving(undefined)
              leaving.focus()
            }}
          />
        )}
        {old && (
          <p className="overlap">
            This trip overlaps with {nameOfTrip(old)}, {formatRange(datesOf(old))}. Change the dates of one.
          </p>
        )}
        <h2>Where and when</h2>
        {rows.length === 1 ? (
          cityForm(rows[0])
        ) : (
          <ul className="cities" aria-label="Cities">
            {rows.map((row) => (
              <li key={row.id} data-city={row.city?.id ?? ''} aria-current={row === open || undefined}>
                {row.isOut ? (
                  <div className="city-row">
                    <p>{outText(row)}</p>
                    <button id={`undo-${row.id}`} className="quiet" onClick={() => remove(row, false)}>
                      Undo
                    </button>
                  </div>
                ) : (
                  <>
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
                      {live.length > 1 && (
                        <button id={`remove-${row.id}`} className="quiet" aria-label={`Remove ${row.city?.name ?? 'the new city'}`} onClick={() => remove(row)}>
                          Remove
                        </button>
                      )}
                    </div>
                    {row === open && cityForm(row)}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="hidden" role="status">
          {outSaid}
        </p>
        {canAdd && (
          <button className="quiet" onClick={add}>
            Add another city
          </button>
        )}

        <h2>Who’s coming</h2>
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
        {trip && describeGroup(trip) && (
          <p className="together">
            {describeGroup(trip)!.replace('With', 'Planning with')}.{' '}
            <a className="quiet" href="#together">
              Plan together
            </a>
          </p>
        )}

        <fieldset className="pace">
          <legend>
            <h2>Pace</h2>
          </legend>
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

        <p className="error" role="alert">
          {error}
        </p>
        {lostOuts ? (
          <Ask
            question={`Take the day ${lostOuts.length > 1 ? 'outs' : 'out'} in ${new Intl.ListFormat('en-GB').format(lostOuts)} off the trip? Its places go too, once you save.`}
            yes={lostOuts.length > 1 ? 'Take them out' : 'Take it out'}
            no="Keep it"
            onYes={() => {
              setLostOuts(undefined)
              save(true)
            }}
            onNo={() => {
              setLostOuts(undefined)
              setFocus({ id: 'save' })
            }}
          />
        ) : (
          <button id="save" className={live.length === 1 && live[0].city ? 'button' : 'button ink'} onClick={() => save()}>
            {!trip ? 'Start planning' : isDraft ? 'Done' : 'Save changes'}
          </button>
        )}
        {isDraft && <p className="small">Trips you don’t save are deleted a day after your last change.</p>}
        {trip && isMine(trip) && (
          <div className="delete">
            {isDeleting ? (
              <Ask
                question={`Delete ${titleOfTrip(trip)}? It’s gone ${describeGroup(trip) ? 'for everyone on it' : 'from all your devices'}.`}
                yes="Delete the trip"
                no="Keep it"
                onYes={deleteNow}
                onNo={() => confirmDelete(false)}
              />
            ) : (
              <button id="delete" className="quiet" onClick={() => confirmDelete(true)}>
                Delete this trip
              </button>
            )}
          </div>
        )}
      </div>
      <div className="picture">
        {onMap.length > 1 ? (
          <Suspense fallback={<div className="map" />}>
            <RouteMap parts={onMap} />
          </Suspense>
        ) : (
          pictured && <CityPhoto key={pictured.id} city={pictured} />
        )}
      </div>
    </main>
  )
}

/** Dates that would share a day with another trip, and the way out */
export function Refused({ other, onClear }: { other?: Taken; onClear: () => void }) {
  // Back to the calendar beside it, on its first day that can be chosen
  const choose = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.closest('.refused')?.parentElement?.querySelector<HTMLElement>('.month-days button:not(:disabled)')?.focus()
    onClear()
  }
  return (
    <div className="refused" role="status">
      {other && (
        <>
          <p>
            You already have a trip on these dates: {other.name}, {formatRange(other.dates)}.
          </p>
          {other.id && (
            <a className="quiet" href={addressOf({ id: other.id })}>
              Open {other.name.replace(' (not saved)', '')}
            </a>
          )}
          <button className="quiet" onClick={choose}>
            Change the dates
          </button>
        </>
      )}
    </div>
  )
}

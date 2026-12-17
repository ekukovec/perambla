import { useState } from 'react'
import { changeTrip, describeGroup, isMine, newTrip, type User } from './account.ts'
import { Calendar } from './Calendar.tsx'
import { cities, cityOf } from './cities/index.ts'
import { MAX_DAYS, countDays, formatRange, hasDates, someday, type Dates } from './dates.ts'
import type { City } from './places.ts'
import { paces, styleOf, travel, type Pace } from './travel.ts'
import { MAX_PEOPLE, moveDates, type Trip } from './trips.ts'

/** Without accents, so that 'kobenhavn' or 'sao' finds its city */
const simple = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** ponytail: only the cities with a guide. Any other city comes with the maps and places that are fetched for it. */
export function CityField({ onChoose }: { onChoose: (city: City) => void }) {
  const [text, setText] = useState('')
  const found = cities.filter(({ name }) => simple(name).startsWith(simple(text)))
  return (
    <div className="city-field">
      <label className="field">
        Where to?
        <input value={text} placeholder="Choose a city" autoComplete="off" onChange={(event) => setText(event.target.value)} />
      </label>
      <ul aria-label="Cities">
        {text.trim() &&
          found.map((city) => (
            <li key={city.id} data-city={city.id}>
              <button type="button" onClick={() => onChoose(city)}>
                <span>
                  {city.name}, {city.country}
                  <small>Perambla guide</small>
                </span>
                <img src={city.photo.src} alt="" />
              </button>
            </li>
          ))}
      </ul>
      <p className="small" role="status">
        {text.trim() && !found.length && `There’s no guide for this city yet. We have ${cities.map(({ name }) => name).join(' and ')}.`}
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

/** Where, when and who. The same form makes a trip and changes one. */
export function NewTrip({ user, trip, start }: { user: User | null; trip?: Trip; start?: City }) {
  const [city, setCity] = useState(trip ? cityOf(trip.city) : start)
  const [dates, setDates] = useState<Dates | undefined>(trip?.dates)
  const [isChoosing, setChoosing] = useState(!!start && !trip)
  const [people, setPeople] = useState(trip?.people ?? { adults: 2, children: 0 })
  const [pace, setPace] = useState<Pace>(trip?.pace ?? usualPace())
  const [error, setError] = useState('')
  const isDated = dates && hasDates(dates)
  const { stops } = styleOf({ pace, people }, travel)

  const save = () => {
    if (!city) return setError('Choose a city first.')
    if (!dates) {
      setChoosing(true)
      return setError('Add your dates, or tap “I don’t know the dates yet”.')
    }
    changeTrip(trip ?? newTrip(city.id), { ...(trip ? moveDates(trip, dates) : { dates }), people, pace })
    const isTogether = user && people.adults + people.children > 1
    location.hash = trip ? '#trip' : isTogether ? '#coming' : '#places'
  }
  const deleteTrip = () => {
    if (!trip || !confirm(`Delete this trip? It will be gone ${describeGroup(trip) ? 'for everyone on it' : 'from all your devices'}.`)) return
    changeTrip(trip, { deleted: true })
    location.hash = user ? '#trips' : '#home'
  }

  return (
    <main className="new-trip" data-city={city?.id}>
      <div className="form">
        <a className="back" href={trip ? '#trip' : user ? '#trips' : '#home'}>
          {trip ? cityOf(trip.city).name : user ? 'Trips' : 'Home'}
        </a>
        <h1>{trip ? 'Change the trip' : 'Plan a new trip'}</h1>
        {city ? (
          <div className="chosen-city">
            <img src={city.photo.src} alt="" />
            <p>
              {city.name}, {city.country}
              <small>Perambla guide</small>
            </p>
            {!trip && (
              <button className="quiet" onClick={() => setCity(undefined)}>
                Change
              </button>
            )}
          </div>
        ) : (
          <CityField
            onChoose={(city) => {
              setCity(city)
              setError('')
              setChoosing(!dates)
            }}
          />
        )}

        <section aria-label="When">
          <div className="when">
            <h2>When?</h2>
            {isDated || !dates ? (
              <button className="quiet" aria-expanded={isChoosing} onClick={() => setChoosing(!isChoosing)}>
                {dates ? `${formatRange(dates)}, ${countDays(dates)} ${countDays(dates) === 1 ? 'day' : 'days'}` : 'Add dates'}
              </button>
            ) : null}
          </div>
          {dates && !isDated ? (
            <>
              <Stepper label="How many days?" value={countDays(dates)} min={1} max={MAX_DAYS} onChange={(days) => setDates(someday(days))} />
              <button
                className="quiet"
                onClick={() => {
                  setDates(undefined)
                  setChoosing(true)
                }}
              >
                Choose dates instead
              </button>
            </>
          ) : (
            isChoosing && (
              <>
                <Calendar
                  dates={dates}
                  onChange={(dates) => {
                    setDates(dates)
                    setError('')
                  }}
                />
                <button
                  className="quiet"
                  onClick={() => {
                    setDates(someday(dates ? countDays(dates) : 3))
                    setError('')
                  }}
                >
                  I don’t know the dates yet
                </button>
              </>
            )
          )}
        </section>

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
        <button className={city ? 'button' : 'button ink'} onClick={save}>
          {trip ? 'Save' : 'Start planning'}
        </button>
        {trip && isMine(trip) && (
          <button className="quiet" onClick={deleteTrip}>
            Delete this trip
          </button>
        )}
      </div>
      <div className="picture">{city && <img src={city.photo.src} alt={city.photo.alt} />}</div>
    </main>
  )
}

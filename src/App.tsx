import { useEffect, useState } from 'react'
import { MAX_DAYS, addDays, countDays, formatRange, isDates, lengthInWords, moveStart, today, weekday, type Dates } from './dates.ts'
import { hero, kinds, places, type Kind, type Photo, type Place } from './places.ts'

// Saved data can be stale or broken, so anything that fails its check is replaced.
function load<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return isValid(value) ? value : fallback
  } catch {
    return fallback
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage is full or blocked: the app still works until the tab closes.
  }
}

const isIds = (value: unknown): value is string[] => Array.isArray(value)

export default function App() {
  const [view, setView] = useState(location.hash)
  const [dates, setDates] = useState(() => load('dates', { start: '2027-05-14', end: '2027-05-16' }, isDates))
  const [kept, setKept] = useState(() =>
    load('kept', [], isIds).filter((id) => places.some((place) => place.id === id)),
  )

  useEffect(() => {
    const onHashChange = () => {
      setView(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHashChange)
    return () => removeEventListener('hashchange', onHashChange)
  }, [])
  useEffect(() => save('dates', dates), [dates])
  useEffect(() => save('kept', kept), [kept])

  const toggle = (id: string) =>
    setKept((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))

  if (view === '#places') return <ChoosePlaces dates={dates} kept={kept} onToggle={toggle} />
  if (view === '#plan') return <Plan dates={dates} kept={kept} />
  return <CityOpening dates={dates} onDates={setDates} />
}

function CityOpening({ dates, onDates }: { dates: Dates; onDates: (dates: Dates) => void }) {
  const first = places[0]
  return (
    <main>
      <header className="hero">
        <Picture photo={hero} eager />
        <h1>Copenhagen</h1>
      </header>
      <section className="intro">
        <p className="prose">{lengthInWords(dates)}, mostly on foot.</p>
        <details className="dates">
          <summary>
            {formatRange(dates)} <span className="edit">Edit</span>
          </summary>
          <div className="date-fields">
            <label>
              From
              <input
                type="date"
                required
                defaultValue={dates.start}
                min={today()}
                onChange={(e) => e.target.validity.valid && onDates(moveStart(dates, e.target.value))}
              />
            </label>
            <label>
              To
              <input
                key={dates.start}
                type="date"
                required
                defaultValue={dates.end}
                min={dates.start}
                max={addDays(dates.start, MAX_DAYS - 1)}
                onChange={(e) => e.target.validity.valid && onDates({ ...dates, end: e.target.value })}
              />
            </label>
          </div>
        </details>
        <a className="button" href="#places">
          Choose places
        </a>
      </section>
      <a className="place right peek" href="#places">
        <PlaceText place={first} />
        {first.photo && <Picture photo={first.photo} />}
      </a>
    </main>
  )
}

function ChoosePlaces({ dates, kept, onToggle }: { dates: Dates; kept: string[]; onToggle: (id: string) => void }) {
  const [filter, setFilter] = useState<Kind | 'All'>('All')
  const shown = places.filter((place) => filter === 'All' || place.kind === filter)
  return (
    <>
      <main>
        <header className="page-head">
          <a className="back" href="#">
            Copenhagen, {formatRange(dates)}
          </a>
          <h1>Choose places</h1>
          <div className="filters" role="group" aria-label="Filter places">
            {(['All', ...kinds] as const).map((kind) => (
              <button key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
                {kind}
              </button>
            ))}
          </div>
        </header>
        {shown.map((place) => (
          <article key={place.id} className={`place ${place.layout}`}>
            {place.photo && <Picture photo={place.photo} />}
            <PlaceText place={place} />
            <button
              className="keep"
              aria-pressed={kept.includes(place.id)}
              aria-label={`Keep ${place.name}`}
              onClick={() => onToggle(place.id)}
            >
              {kept.includes(place.id) ? 'Kept' : 'Keep'}
            </button>
          </article>
        ))}
        <Credits />
      </main>
      <footer className="bar">
        <span aria-live="polite">
          {kept.length === 0 ? 'Keep the places you like' : `${kept.length} ${kept.length === 1 ? 'place' : 'places'} kept`}
        </span>
        {kept.length > 0 && (
          <a className="button" href="#plan">
            Plan my days
          </a>
        )}
      </footer>
    </>
  )
}

// ponytail: lists what was kept, replaced by the real day plan in the next step.
function Plan({ dates, kept }: { dates: Dates; kept: string[] }) {
  return (
    <main>
      <header className="page-head">
        <a className="back" href="#places">
          Choose places
        </a>
        <h1>Your places</h1>
        <p className="note">
          {kept.length} kept for {lengthInWords(dates).toLowerCase()}, {countDays(dates) > 1 && `${weekday(dates.start)} to `}
          {weekday(dates.end)}. The day-by-day plan isn’t built yet.
        </p>
      </header>
      <ul className="kept-list">
        {places
          .filter((place) => kept.includes(place.id))
          .map((place) => (
            <li key={place.id}>
              {place.name} <span>{place.area}</span>
            </li>
          ))}
      </ul>
    </main>
  )
}

function PlaceText({ place }: { place: Place }) {
  return (
    <div className="text">
      <h2>{place.name}</h2>
      <p className="area">{place.area}</p>
      <p className="prose">{place.why}</p>
    </div>
  )
}

function Picture({ photo, eager }: { photo: Photo; eager?: boolean }) {
  return (
    <img
      src={`/photos/${photo.file}`}
      alt={photo.alt}
      loading={eager ? 'eager' : 'lazy'}
      style={{ objectPosition: photo.focus }}
    />
  )
}

function Credits() {
  const photos = [hero, ...places.flatMap((place) => place.photo ?? [])]
  return (
    <details className="credits">
      <summary>Photo and map credits</summary>
      <p>Photos are cropped and resized.</p>
      <ul>
        {photos.map((photo) => (
          <li key={photo.file}>
            <a href={photo.source}>{photo.title}</a> by {photo.author}, <a href={photo.licenceUrl}>{photo.licence}</a>
          </li>
        ))}
        <li>
          Place locations © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
        </li>
      </ul>
    </details>
  )
}

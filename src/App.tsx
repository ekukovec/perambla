import { Suspense, lazy, useEffect, useState } from 'react'
import { MAX_DAYS, addDays, cityNow, formatRange, isDates, lengthInWords, moveStart, today, type Dates } from './dates.ts'
import { hero, kinds, places, type Kind, type Photo, type Place } from './places.ts'
import { load, save } from './storage.ts'

// Loaded on demand, because it brings the whole street map with it
const Plan = lazy(() => import('./Plan.tsx'))
const Today = lazy(() => import('./Today.tsx'))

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
  // During the trip the app opens on today
  const { date } = cityNow()
  const isDuring = kept.length > 0 && dates.start <= date && date <= dates.end
  if (view === '#today' || (isDuring && !['#city', '#plan'].includes(view)))
    return (
      <Suspense fallback={<p className="note">Opening today</p>}>
        <Today dates={dates} kept={kept} />
      </Suspense>
    )
  if (view === '#plan')
    return (
      <Suspense fallback={<p className="note">Planning your days</p>}>
        <Plan dates={dates} kept={kept} onKept={setKept} />
      </Suspense>
    )
  return <CityOpening dates={dates} onDates={setDates} />
}

function CityOpening({ dates, onDates }: { dates: Dates; onDates: (dates: Dates) => void }) {
  const first = places[0]
  return (
    <main className="opening">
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
      <main className="places">
        <header className="page-head">
          <a className="back" href="#city">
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

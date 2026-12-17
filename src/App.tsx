import { Suspense, lazy, useEffect, useState } from 'react'
import { activeTrips, changeTrip, currentTrip, describeGroup, isMine, openCity, startSyncing, useAccount } from './account.ts'
import { cities, cityOf, cityWith, isPlace, places } from './cities/index.ts'
import { MAX_DAYS, addDays, cityNow, formatRange, lengthInWords, moveStart, today, type Dates } from './dates.ts'
import { kinds, type City, type Kind, type Photo, type Place } from './places.ts'
import { Login } from './Login.tsx'
import { AccountForm, NameForm, Profile, TravelForm } from './Profile.tsx'
import { Join, Together } from './Together.tsx'
import type { Trip } from './trips.ts'
import { CityPlans, Review } from './Plans.tsx'
import { ChooseCity, Trips } from './Trips.tsx'

// Loaded on demand, because it brings the whole street map with it
const Plan = lazy(() => import('./Plan.tsx'))
const Today = lazy(() => import('./Today.tsx'))
const Stay = lazy(() => import('./Stay.tsx'))
const PublishedPlan = lazy(() => import('./Published.tsx'))
const Publish = lazy(() => import('./Publish.tsx'))

startSyncing()

export default function App() {
  const account = useAccount()
  const { user, trips } = account
  const [view, setView] = useState(location.hash)
  const { date } = cityNow()
  const during = activeTrips(trips).find(({ kept, dates }) => kept.length > 0 && dates.start <= date && date <= dates.end)
  const trip = currentTrip(account, date)

  useEffect(() => {
    const onHashChange = () => {
      setView(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHashChange)
    return () => removeEventListener('hashchange', onHashChange)
  }, [])

  // '#keep/round-tower' is where a visitor lands after tapping Keep. Once logged in, it does just that.
  // '#places/ljubljana', from the marketing page, opens that city
  const [, page, cityId] = /^#(city|places)\/([a-z-]+)$/.exec(view) ?? []
  const wanted = view.startsWith('#keep/') ? places.find((place) => view === `#keep/${place.id}`) : undefined
  const city = wanted ? cityWith(wanted.id) : cityOf(trip.city)
  useEffect(() => {
    if (page) {
      if (cities.some(({ id }) => id === cityId)) openCity(cityId, date)
      location.replace(`#${page}`)
    } else if (trip.city !== city.id) openCity(city.id, date) // then this runs again, with the right trip
  }, [page, cityId, city.id, trip.city, date])
  useEffect(() => {
    if (!user || trip.city !== city.id) return
    // Logging in with Google leaves the app, so Login.tsx noted which view to come back to
    const back = sessionStorage.getItem('view')
    sessionStorage.removeItem('view')
    if (wanted) {
      if (!trip.kept.includes(wanted.id)) changeTrip(trip, { kept: [...trip.kept, wanted.id] })
      location.replace('#places')
    } else if (view === '#login') location.replace('#trips')
    else if (back) location.replace(back)
  }, [user, wanted, view, trip, city.id])

  // Each city has its own colour
  const isToday = view === '#today' || (user && during && view === '')
  const onScreen = isToday && during ? during.city : city.id
  useEffect(() => void (document.documentElement.dataset.city = onScreen), [onScreen])

  const [, invite] = /^#join\/([0-9a-f]{32})$/.exec(view) ?? []
  if (invite && (!user || user.travel)) return <Join key={invite} invite={invite} user={user} trips={trips} />
  // Anyone can read a published plan. Using it takes an account
  const [, way, planId] = /^#(published|use)\/([0-9a-f-]{36})$/.exec(view) ?? []
  if (planId && (!user || user.travel))
    return (
      <Suspense fallback={<p className="note">Opening the plan</p>}>
        <PublishedPlan key={planId} id={planId} user={user} isUsing={way === 'use'} />
      </Suspense>
    )
  if (!user && (wanted || NEEDS_LOGIN.includes(view))) return <Login city={city} place={wanted} />
  // Asked once, right after registering
  if (user && !user.travel) return <TravelForm user={user} isFirst />

  if (isToday)
    return (
      <Suspense fallback={<p className="note">Opening today</p>}>
        <Today trip={during ?? trip} />
      </Suspense>
    )
  if (view === '#plan')
    return (
      <Suspense fallback={<p className="note">Planning your days</p>}>
        <Plan key={trip.id} trip={trip} />
      </Suspense>
    )
  if (view === '#publish' && isMine(trip))
    return (
      <Suspense fallback={<p className="note">Opening your plan</p>}>
        <Publish key={trip.id} trip={trip} />
      </Suspense>
    )
  if (view === '#stay')
    return (
      <Suspense fallback={<p className="note">Opening your stay</p>}>
        <Stay key={trip.id} trip={trip} />
      </Suspense>
    )
  if (user && view === '#together') return <Together key={trip.id} user={user} trip={trip} />
  if (view === '#places') return <ChoosePlaces trip={trip} isVisitor={!user} />
  if (view === '#city') return <CityOpening trip={trip} isVisitor={!user} />
  if (user && view === '#profile') return <Profile user={user} trips={trips} />
  if (user?.isReviewer && view === '#review') return <Review />
  if (user && view === '#name') return <NameForm user={user} />
  if (user && view === '#travel') return <TravelForm user={user} />
  if (user && view === '#account') return <AccountForm user={user} providers={account.providers} />
  if (user && view !== '#new' && activeTrips(trips).length) return <Trips user={user} trips={activeTrips(trips)} today={date} />
  return <ChooseCity user={user} isFirst={!activeTrips(trips).length} />
}

const NEEDS_LOGIN = ['#login', '#trips', '#plan', '#today', '#stay', '#together', '#publish', '#review', '#profile', '#name', '#travel', '#account']

type TripProps = { trip: Trip; isVisitor: boolean }

function CityOpening({ trip, isVisitor }: TripProps) {
  const { dates } = trip
  const onDates = (dates: Dates) => changeTrip(trip, { dates })
  const { name, hero, places } = cityOf(trip.city)
  const first = places[0]
  return (
    <main className="opening">
      <header className="hero">
        <Picture photo={hero} eager />
        <h1>{name}</h1>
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
        <a className="stay-link" href="#stay">
          {trip.hotel?.name ?? 'Your hotel and arrival times'} <span className="edit">{trip.hotel ? 'Edit' : 'Add'}</span>
        </a>
        <a className="button" href="#places">
          Choose places
        </a>
        <p className="moves">
          <a className="quiet" href={isVisitor ? '#login' : '#trips'}>
            {isVisitor ? 'Log in' : 'Your trips'}
          </a>
          {!isVisitor && (
            <a className="quiet" href="#together">
              {describeGroup(trip) ?? 'Plan together'}
            </a>
          )}
          {trip.updated > 0 && !isVisitor && isMine(trip) && (
            <button
              className="quiet"
              onClick={() => {
                if (!confirm(`Delete this trip? It will be gone ${describeGroup(trip) ? 'for everyone on it' : 'from all your devices'}.`)) return
                changeTrip(trip, { deleted: true })
                location.hash = '#trips'
              }}
            >
              Delete this trip
            </button>
          )}
        </p>
      </section>
      <a className="place right peek" href="#places">
        <PlaceText place={first} />
        {first.photo && <Picture photo={first.photo} />}
      </a>
      <CityPlans key={trip.city} city={trip.city} />
    </main>
  )
}

function ChoosePlaces({ trip, isVisitor }: TripProps) {
  const city = cityOf(trip.city)
  const { dates } = trip
  const kept = trip.kept.filter(isPlace)
  const onToggle = (id: string) => {
    if (isVisitor) location.hash = `#keep/${id}`
    else changeTrip(trip, { kept: kept.includes(id) ? kept.filter((other) => other !== id) : [...kept, id] })
  }
  const [filter, setFilter] = useState<Kind | 'All'>('All')
  const shown = city.places.filter((place) => filter === 'All' || place.kind === filter)
  return (
    <>
      <main className="places">
        <header className="page-head">
          <a className="back" href="#city">
            {city.name}, {formatRange(dates)}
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
        <Credits city={city} />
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

function Credits({ city }: { city: City }) {
  const photos = [city.hero, ...city.places.flatMap((place) => place.photo ?? [])]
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

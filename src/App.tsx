import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { activeTrips, changeTrip, currentTrip, isMine, openCity, startSyncing, useAccount } from './account.ts'
import { cities, cityOf, cityWith, isPlace, places } from './cities/index.ts'
import { cityNow } from './dates.ts'
import { Discover, Home } from './Home.tsx'
import { kinds, type City, type Kind, type Photo, type Place } from './places.ts'
import { Login } from './Login.tsx'
import { AccountForm, NameForm, Profile, TravelForm } from './Profile.tsx'
import { Join, Together } from './Together.tsx'
import type { Trip } from './trips.ts'
import { CityPlans, Review } from './Plans.tsx'
import { NewTrip } from './NewTrip.tsx'
import { Tabs, type Tab } from './Tabs.tsx'
import { Trips } from './Trips.tsx'

// Loaded on demand, because it brings the whole street map with it
const Plan = lazy(() => import('./Plan.tsx'))
const Overview = lazy(() => import('./Overview.tsx'))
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

  // '#places/ljubljana', from the marketing page, opens that city. '#keep/round-tower' is where a visitor lands after
  // tapping Keep. Once logged in, it does just that
  const [page, part = ''] = view.split('/')
  const isCity = cities.some(({ id }) => id === part)
  const wanted = page === '#keep' ? places.find(({ id }) => id === part) : undefined
  const city = wanted ? cityWith(wanted.id) : cityOf(trip.city)
  useEffect(() => {
    if (page === '#places' && part) {
      if (isCity) openCity(part, date)
      location.replace('#places')
    } else if (trip.city !== city.id) openCity(city.id, date) // then this runs again, with the right trip
  }, [page, part, isCity, city.id, trip.city, date])
  useEffect(() => {
    if (!user || trip.city !== city.id) return
    // Logging in with Google leaves the app, so Login.tsx noted which view to come back to
    const back = sessionStorage.getItem('view')
    sessionStorage.removeItem('view')
    if (wanted) {
      if (!trip.kept.includes(wanted.id)) changeTrip(trip, { kept: [...trip.kept, wanted.id] })
      location.replace('#places')
    } else if (page === '#login') location.replace('#home')
    else if (back) location.replace(back)
  }, [user, wanted, page, trip, city.id])

  // Each city has its own colour
  const isHome = ['', '#home'].includes(page)
  const isToday = page === '#today' || (user && during && isHome)
  const onScreen = isToday && during ? during.city : page === '#city' && isCity ? part : city.id
  useEffect(() => void (document.documentElement.dataset.city = onScreen), [onScreen])

  const inTab = (tab: Tab, screen: ReactNode, isInside = false) => (
    <>
      <Tabs tab={tab} user={user} isInside={isInside} />
      <Suspense fallback={<p className="note">One moment</p>}>{screen}</Suspense>
    </>
  )

  if (page === '#join' && /^[0-9a-f]{32}$/.test(part) && (!user || user.travel))
    return <Join key={part} invite={part} user={user} trips={trips} />
  // Anyone can read a published plan. Using it takes an account
  if (['#published', '#use'].includes(page) && /^[0-9a-f-]{36}$/.test(part) && (!user || user.travel))
    return inTab('Discover', <PublishedPlan key={part} id={part} user={user} isUsing={page === '#use'} />, true)
  if (!user && (wanted || NEEDS_LOGIN.includes(page))) return <Login city={city} place={wanted} />
  // Asked once, right after registering
  if (user && !user.travel) return <TravelForm user={user} isFirst />

  if (isToday) return inTab('Home', <Today trip={during ?? trip} />, page === '#today')
  if (page === '#trip') return inTab('Trips', <Overview key={trip.id} trip={trip} />, true)
  if (page === '#plan') return <Suspense fallback={<p className="note">Planning your days</p>}>{planOf(trip, Number(part))}</Suspense>
  if (page === '#stay') return inTab('Trips', <Stay key={trip.id} trip={trip} />, true)
  if (page === '#publish' && isMine(trip)) return inTab('Trips', <Publish key={trip.id} trip={trip} />, true)
  if (page === '#places') return <ChoosePlaces trip={trip} isVisitor={!user} />
  if (page === '#new') return inTab('Trips', <NewTrip key={part} user={user} start={isCity ? cityOf(part) : undefined} />, true)
  if (page === '#change') return inTab('Trips', <NewTrip key={trip.id} user={user} trip={trip} />, true)
  if (page === '#discover') return inTab('Discover', <Discover />)
  if (page === '#city') return inTab('Discover', <Guide city={isCity ? cityOf(part) : city} />, true)
  if (user && ['#together', '#coming'].includes(page))
    return inTab('Trips', <Together key={trip.id} user={user} trip={trip} isNew={page === '#coming'} />, true)
  if (user && page === '#trips') return inTab('Trips', <Trips trips={activeTrips(trips)} today={date} />)
  if (user && page === '#profile') return inTab('Profile', <Profile user={user} trips={trips} />)
  if (user?.isReviewer && page === '#review') return inTab('Profile', <Review />, true)
  if (user && page === '#name') return inTab('Profile', <NameForm user={user} />, true)
  if (user && page === '#travel') return inTab('Profile', <TravelForm user={user} />, true)
  if (user && page === '#account') return inTab('Profile', <AccountForm user={user} providers={account.providers} />, true)
  const next = activeTrips(trips).find(({ dates }) => dates.end >= date)
  return inTab('Home', <Home next={next} today={date} />)
}

const planOf = (trip: Trip, day: number) => <Plan key={`${trip.id} ${day}`} trip={trip} startDay={Math.max(0, (day || 1) - 1)} />

const NEEDS_LOGIN = ['#login', '#trips', '#plan', '#today', '#stay', '#together', '#coming', '#publish', '#review', '#profile', '#name', '#travel', '#account']

type TripProps = { trip: Trip; isVisitor: boolean }

/** The first page of a city's guide */
function Guide({ city }: { city: City }) {
  const { id, name, why, hero, places } = city
  const first = places[0]
  return (
    <main className="opening">
      <header className="hero">
        <Picture photo={hero} eager />
        <h1>{name}</h1>
      </header>
      <section className="intro">
        <p className="prose">{why}</p>
        <a className="button" href={`#new/${id}`}>
          Plan a trip to {name}
        </a>
        <a className="quiet" href={`#places/${id}`}>
          See all {places.length} places
        </a>
      </section>
      <a className="place right peek" href={`#places/${id}`}>
        <PlaceText place={first} />
        {first.photo && <Picture photo={first.photo} />}
      </a>
      <CityPlans key={id} city={id} />
    </main>
  )
}

function ChoosePlaces({ trip, isVisitor }: TripProps) {
  const city = cityOf(trip.city)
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
          <a className="back" href={trip.updated ? '#trip' : `#city/${city.id}`}>
            {city.name}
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

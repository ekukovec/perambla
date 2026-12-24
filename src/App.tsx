import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { activeTrips, addressOf, changePart, clashOf, currentPart, currentTrip, isMine, openCity, openPart, openTrip, saveTrip, startSyncing, titleOfTrip, useAccount } from './account.ts'
import { cities, cityOf, cityWith, placeOf } from './cities/index.ts'
import { cityNow } from './dates.ts'
import { DraftBar } from './Drafts.tsx'
import { Discover } from './Discover.tsx'
import { Home } from './Home.tsx'
import { describeSeason, type Guide, type Photo, type Place } from './places.ts'
import { Login, type Purpose } from './Login.tsx'
import { AccountForm, NameForm, Profile, TravelForm } from './Profile.tsx'
import { Join, Together } from './Together.tsx'
import { datesOf, type Part, type Trip } from './trips.ts'
import { CityPlans, Review } from './Plans.tsx'
import { NewTrip } from './NewTrip.tsx'
import { Following, TravellerPage } from './Traveller.tsx'
import { ProfileRail, TripRail, Tabs, type Tab } from './Tabs.tsx'
import { Trips } from './Trips.tsx'
import { Waiting } from './Waiting.tsx'
import { hop, nearbyGuides, partNow } from './way.ts'

// Loaded on demand, because it brings the whole street map with it
const Plan = lazy(() => import('./Plan.tsx'))
const Overview = lazy(() => import('./Overview.tsx'))
const Places = lazy(() => import('./Places.tsx'))
const AddPlace = lazy(() => import('./Places.tsx').then(({ AddPlace }) => ({ default: AddPlace })))
const Today = lazy(() => import('./Today.tsx'))
const Stay = lazy(() => import('./Stay.tsx'))
const PublishedPlan = lazy(() => import('./Published.tsx'))
const Publish = lazy(() => import('./Publish.tsx'))
const AddStop = lazy(() => import('./AddStop.tsx'))
const Notes = lazy(() => import('./Notes.tsx'))
const Bookings = lazy(() => import('./Bookings.tsx').then(({ Bookings }) => ({ default: Bookings })))
const BookingPage = lazy(() => import('./Bookings.tsx').then(({ BookingPage }) => ({ default: BookingPage })))
const Costs = lazy(() => import('./Costs.tsx').then(({ Costs }) => ({ default: Costs })))
const CostPage = lazy(() => import('./Costs.tsx').then(({ CostPage }) => ({ default: CostPage })))
const Photos = lazy(() => import('./Photos.tsx').then(({ Photos }) => ({ default: Photos })))
const FilmPage = lazy(() => import('./Film.tsx'))
const PhotoPage = lazy(() => import('./Photos.tsx').then(({ PhotoPage }) => ({ default: PhotoPage })))
const WayForm = lazy(() => import('./WayForm.tsx'))

startSyncing()

export default function App() {
  const account = useAccount()
  const { user, trips } = account
  // And the one before it, for Log in's back link
  const [[view, from], setView] = useState([location.hash, ''])
  const { date } = cityNow()
  // '#places/ljubljana', from the marketing page, opens that city. '#keep/round-tower', from there too, keeps a place.
  // A trip's own addresses carry its id, so that Back and Forward show the same trip: '#trip/<id>', '#places/<id>/izola'
  const [page, ...rest] = view.split('/')
  // Longer than the old form, it starts with one, also when that's not a trip id at all
  const tripId = page in OLD_LENGTH && (isTripId(rest[0]) || rest.length > OLD_LENGTH[page]) ? rest.shift() : undefined
  const [part = '', day] = rest
  // Town ids are lower case, also when someone types '#city/Piran'
  const asked = part.toLowerCase()
  // Unsaved trips have their own rows, and Home only turns into Today for a saved one
  const saved = activeTrips(trips).filter((trip) => !trip.unsaved)
  const [during] = saved.flatMap((trip) => {
    const part = partNow(trip)
    return part ? [{ trip, part }] : []
  })
  const opened = currentTrip(account, date)
  // Looking at the places of a city opens a draft. It isn't a trip yet, so the screens of a trip stay with a real one
  const real = activeTrips(trips).find((trip) => datesOf(trip).end >= date) ?? activeTrips(trips)[0]
  const isLooking = opened === account.draft && !!real && TRIP_SCREENS.includes(view.split('/')[0])
  // One that's gone since, or never was on this account, falls back to the trip on screen and says so
  const addressedTrip = activeTrips(trips).find(({ id }) => id === tripId)
  const isGone = tripId !== undefined && !addressedTrip
  const trip = addressedTrip ?? (isLooking ? real : opened)
  const [isAddressed, shownTrip] = [!!addressedTrip, account.current]
  // '#places/izola' and '#plan/izola/2' are about that city of the trip on screen, also when another one was open.
  // ponytail: a trip that comes back to a city gets its first stay there. Put the stay's number in the address if that matters
  const shownPart = account.part
  const addressed = ['#places', '#plan'].includes(page) ? trip.parts.find(({ city }) => city === asked) : undefined
  const here = addressed ?? currentPart(account, trip, date)
  const addressedId = addressed?.id
  useEffect(() => {
    if (isLooking || (isAddressed && shownTrip !== trip.id)) openTrip(trip.id)
  }, [isLooking, isAddressed, shownTrip, trip.id])

  useEffect(() => {
    const onHashChange = (event: HashChangeEvent) => {
      setView([location.hash, new URL(event.oldURL).hash])
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHashChange)
    return () => removeEventListener('hashchange', onHashChange)
  }, [])

  const isCity = cityOf(asked).id === asked
  // A town we have no guide for, and that's in none of their trips. It shouldn't open some other city instead
  const isUnknown = ['#places', '#city'].includes(page) && !!part && !isCity
  const wanted = page === '#keep' ? placeOf(part) : undefined
  const city = wanted ? cityWith(wanted.id) : cityOf(here.city)
  useEffect(() => {
    // The town stays in the address, so that a copied link opens the same town
    if (addressedId) {
      if (shownPart !== addressedId) openPart(addressedId)
    } else if (['#places', '#plan'].includes(page) && isCity) {
      if (here.city !== asked) openCity(asked, date)
    } else if (!isUnknown && here.city !== city.id) openCity(city.id, date) // then this runs again, with the right trip
  }, [page, asked, isCity, isUnknown, city.id, here.city, date, addressedId, shownPart])
  useEffect(() => {
    if (here.city !== city.id) return
    // Keeping makes an unsaved trip, for visitors too. They log in when they save it
    if (wanted) {
      if (!here.kept.includes(wanted.id)) changePart(trip, here, { kept: [...here.kept, wanted.id] })
      return location.replace(addressOf(trip, '#places', here.city))
    }
    if (!user) return
    // Logging in with Google leaves the app, so Login.tsx noted which view to come back to
    const back = sessionStorage.getItem('view')
    sessionStorage.removeItem('view')
    if (page === '#login') location.replace('#home')
    else if (page === '#save' || (page === '#publish' && sessionStorage.getItem('publish') === trip.id)) {
      // Logged in to save it, or to put it online, which saves it too: done, and back on the screen where they tapped
      // "Save trip". The saved trip runs this again before the address changes, and that time it must not send them
      // to #trip. A new account's travel question shows first (below), then that screen
      sessionStorage.removeItem('publish')
      if (!trip.unsaved) return
      // One trip per date: the account's own trip on these days stays, and this one stays unsaved. The bar says why
      if (!clashOf(trips, trip)) {
        saveTrip(trip)
        sessionStorage.setItem('saved', trip.id)
      }
      if (page !== '#save') return
      location.replace(sessionStorage.getItem('after') || addressOf(trip))
      sessionStorage.removeItem('after')
    } else if (back) location.replace(back)
  }, [user, wanted, page, trip, trips, here, city.id])

  const guide = cities.find(({ id }) => id === (isCity ? asked : city.id))

  // Each city has its own colour
  const isHome = ['', '#home'].includes(page)
  const isToday = page === '#today' || (user && during && isHome)
  const onScreen = isToday && during ? during.part.city : page === '#city' && isCity ? asked : city.id
  useEffect(() => void (document.documentElement.dataset.city = onScreen), [onScreen])

  // A task takes the whole screen on a phone. On a computer, a trip's own pages keep its rows beside them
  const inTab = (tab: Tab, screen: ReactNode, kind?: 'task' | 'rail' | 'profile', waiting = <Waiting />) => {
    const shown = <Suspense fallback={waiting}>{screen}</Suspense>
    return (
      <>
        <Tabs tab={tab} user={user} isTask={kind === 'task'} />
        {/* Not on the login page that a visitor gets instead */}
        {(DRAFT_SCREENS.includes(page) || isGone) && (user || !NEEDS_LOGIN.includes(page)) && (
          <DraftBar key={page + trip.id} trip={trip} note={isGone ? `That trip isn’t in your trips. This is ${titleOfTrip(trip)}.` : undefined} />
        )}
        {kind === 'rail' || (kind === 'profile' && user) ? (
          <div className="with-rail">
            {kind === 'rail' ? <TripRail trip={trip} part={here.id} view={view} today={date} /> : <ProfileRail user={user!} view={page} />}
            {shown}
          </div>
        ) : (
          shown
        )}
      </>
    )
  }

  if (page === '#join' && /^[0-9a-f]{32}$/.test(part) && (!user || user.travel))
    return <Join key={part} invite={part} user={user} trips={trips} />
  // Anyone can read a published plan. Using it takes an account
  if (['#published', '#use'].includes(page) && (/^[0-9a-f-]{36}$/.test(part) || part === 'gone') && (!user || user.travel))
    return inTab('Discover', <PublishedPlan key={part} id={part} user={user} isUsing={page === '#use'} />)
  if (['#traveller', '#follow'].includes(page) && /^[\w-]{1,60}$/.test(part) && (!user || user.travel))
    return inTab(part === user?.id ? 'Profile' : 'Discover', <TravellerPage key={part} id={part} user={user} isFollowing={page === '#follow'} />)
  if (!user && NEEDS_LOGIN.includes(page)) {
    // Back to the town, guide or Discover they came from. A guide's page doesn't change which city is open
    const [fromPage, fromPart = ''] = from.split('/')
    const isGuide = ['#city', '#places'].includes(fromPage) && cityOf(fromPart).id === fromPart.toLowerCase()
    const tab = ['#login', '#profile', '#name', '#travel', '#account', '#following', '#review'].includes(page) ? 'Profile' : 'Trips'
    const purpose: Purpose | undefined = page === '#save' ? { kind: 'save', trip } : page === '#publish' ? { kind: 'publish', trip, city: here.city } : undefined
    return inTab(tab, <Login city={isGuide ? cityOf(fromPart.toLowerCase()) : city} purpose={purpose} back={from} />, 'task')
  }
  // Asked once, right after registering
  if (user && !user.travel) return <TravelForm user={user} isFirst />

  if (isToday) return inTab('Home', <Today key={(during?.part ?? here).id} {...(during ?? { trip, part: here })} />)
  if (page === '#trip') return inTab('Trips', <Overview key={trip.id} trip={trip} today={date} />, undefined, <Waiting back={['#trips', 'Trips']} title={titleOfTrip(trip)} isTrip />)
  if (page === '#plan') return inTab('Trips', planOf(trip, here, Number(addressed ? day : part)))
  if (page === '#stay') return inTab('Trips', <Stay key={here.id} trip={trip} part={here} />, 'rail')
  if (page === '#publish' && isMine(trip)) return inTab('Trips', <Publish key={here.id} trip={trip} part={here} />, 'rail')
  // The way into a city: with the first one open, that's the way on to the second
  const into = here === trip.parts[0] ? trip.parts[1] : here
  if (page === '#way' && into) return inTab('Trips', <WayForm key={into.id} trip={trip} part={into} />, 'rail')
  if (isUnknown)
    return inTab(
      'Discover',
      <main className="settings join gone">
        <h1>We don’t have a guide for that town.</h1>
        <a className="button ink" href="#discover">
          Back to Discover
        </a>
      </main>,
    )
  // Looking at a guide belongs with Discover. The places of a real trip belong with that trip
  if (page === '#places') return inTab(trip.updated > 0 ? 'Trips' : 'Discover', <Places key={here.id} trip={trip} part={here} isVisitor={!user} />, 'task')
  if (page === '#add' && part) return inTab('Trips', <AddStop key={here.id} trip={trip} part={here} startDay={Number(part) - 1 || 0} />, 'task')
  if (page === '#add') return inTab('Trips', <AddPlace key={here.id} trip={trip} part={here} />, 'task')
  if (user && page === '#notes') return inTab('Trips', <Notes key={trip.id} trip={trip} atLists={part === 'lists'} />, 'rail')
  if (user && page === '#bookings') return inTab('Trips', <Bookings key={trip.id} trip={trip} />, 'rail')
  if (user && page === '#booking') return inTab('Trips', <BookingPage key={trip.id + part} trip={trip} id={part} />, 'rail')
  if (user && page === '#costs') return inTab('Trips', <Costs key={trip.id} trip={trip} />, 'rail')
  if (user && page === '#cost') return inTab('Trips', <CostPage key={trip.id + part} trip={trip} id={part} />, 'rail')
  if (user && page === '#photos') return inTab('Trips', <Photos key={trip.id} trip={trip} />)
  if (user && page === '#film') return inTab('Trips', <FilmPage key={trip.id} trip={trip} />, 'task')
  if (user && page === '#photo') return inTab('Trips', <PhotoPage key={trip.id} trip={trip} id={part} />)
  if (page === '#new') return inTab('Trips', <NewTrip key={part} user={user} start={isCity ? cityOf(asked) : undefined} />, 'task')
  if (page === '#change') return inTab('Trips', <NewTrip key={trip.id + part} user={user} trip={trip} isAdding={part === 'add'} />, 'task')
  if (page === '#discover') return inTab('Discover', <Discover user={user} />)
  if (page === '#city') return inTab('Discover', <GuidePage city={guide ?? cities[0]} />)
  if (user && ['#together', '#coming'].includes(page))
    return inTab('Trips', <Together key={trip.id} user={user} trip={trip} isNew={page === '#coming'} />, 'rail')
  if (user && page === '#trips') return inTab('Trips', <Trips trips={activeTrips(trips)} today={date} />)
  if (user && page === '#profile') return inTab('Profile', <Profile user={user} trips={trips} />)
  if (user?.isReviewer && page === '#review') return inTab('Profile', <Review />, 'profile')
  if (user && page === '#following') return inTab('Discover', <Following />)
  if (user && page === '#name') return inTab('Profile', <NameForm user={user} />, 'profile')
  if (user && page === '#travel') return inTab('Profile', <TravelForm user={user} />, 'profile')
  if (user && page === '#account') return inTab('Profile', <AccountForm user={user} providers={account.providers} />, 'profile')
  const next = saved.find((trip) => datesOf(trip).end >= date)
  // Where the getaways are from: a trip today, unsaved ones too
  const todayIn = activeTrips(trips).map(partNow).find(Boolean)?.city
  // "Plan another trip" on Today and "Plan a new trip" on Trips come here (#search)
  const isSearch = page === '#search'
  const home = <Home start={isSearch && isCity ? cityOf(asked) : undefined} next={next} drafts={activeTrips(trips).filter((trip) => trip.unsaved)} today={date} user={user} todayIn={todayIn} isSearch={isSearch} isFromToday={isSearch && (!!during || from === '#today')} />
  return inTab('Home', home)
}

const planOf = (trip: Trip, part: Part, day: number) => <Plan key={`${part.id} ${day}`} trip={trip} part={part} startDay={Math.max(0, (day || 1) - 1)} />

/** The pages whose address can hold the trip's id, right after the page, and how long their old addresses without it are */
const OLD_LENGTH: Record<string, number> = { '#trip': 0, '#places': 1, '#plan': 2, '#change': 1 }
const isTripId = (text = '') => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(text)

const TRIP_SCREENS = ['#trip', '#plan', '#stay', '#way', '#together', '#coming', '#publish', '#notes', '#bookings', '#booking', '#costs', '#cost', '#photos', '#photo', '#film']

// The screens that show the bar of an unsaved trip. Change the trip says it in its own way
const DRAFT_SCREENS = [...TRIP_SCREENS, '#places', '#add', '#today']

// Visitors can keep places and plan their days. Saving the trip asks them to log in (#save)
const NEEDS_LOGIN = ['#following', '#login', '#save', '#trips', '#today', '#stay', '#way', '#together', '#coming', '#publish', '#add', '#notes', '#bookings', '#booking', '#costs', '#cost', '#photos', '#photo', '#film', '#review', '#profile', '#name', '#travel', '#account']

/** The first page of a city's guide */
function GuidePage({ city }: { city: Guide }) {
  const { id, name, why, hero, places } = city
  const first = places[0]
  const heading = useRef<HTMLHeadingElement>(null)
  // A link to another town asks for this, so that a screen reader starts at the heading
  useEffect(() => {
    if (sessionStorage.getItem('focus') === 'heading') heading.current?.focus()
    sessionStorage.removeItem('focus')
  }, [id])
  return (
    <main className="opening">
      <a className="back" href="#discover">
        Discover
      </a>
      <header className="hero">
        <Picture photo={hero} eager />
        <h1 ref={heading} tabIndex={-1}>
          {name}
        </h1>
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
      <Towns city={city} />
      <CityPlans key={id} city={id} />
    </main>
  )
}

/** How to get to the guides nearby, with a link to each */
function Towns({ city }: { city: Guide }) {
  const near = nearbyGuides(city.id)
  if (!near.length && !city.between) return null
  return (
    <section className="nearby" aria-labelledby="between">
      <h2 id="between">Getting between the towns</h2>
      {city.between && <p className="prose">{city.between}</p>}
      {near.length > 0 && (
        <ul>
          {near.map((town) => (
            <li key={town.id}>
              <a href={`#city/${town.id}`} onClick={() => sessionStorage.setItem('focus', 'heading')}>
                {town.name}
              </a>
              <span>about {hop(city.id, town.id).minutes} min by bus</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PlaceText({ place }: { place: Place }) {
  return (
    <div className="text">
      <h2>{place.name}</h2>
      <p className="area">{place.area}</p>
      <p className="prose">{place.why}</p>
      {place.months && <p className="season">{describeSeason(place.months)}</p>}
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


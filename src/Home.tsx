import { useState } from 'react'
import { countDown, describeGroup, type User } from './account.ts'
import { Drafts } from './Drafts.tsx'
import { cities } from './cities/index.ts'
import { formatRange, type Dates } from './dates.ts'
import { regionOf } from './getaways.ts'
import { Getaways } from './Getaways.tsx'
import type { City } from './places.ts'
import { NewPlans } from './Plans.tsx'
import { Search } from './Search.tsx'
import { TripList } from './Trips.tsx'
import { datesOf, type Trip } from './trips.ts'

type Props = { /** #search/<town>, from Discover: the search with that town */ start?: City; next?: Trip; drafts: Trip[]; today: string; user: User | null; todayIn?: string; /** #search: the search opens on Where */ isSearch?: boolean; isFromToday?: boolean }

/** The search, your next and unsaved trips, ideas for a trip a day away, then the guides and, for visitors, what others planned. */
export function Home({ start, next, drafts, today, user, todayIn, isSearch, isFromToday }: Props) {
  // A getaway whose dates are taken: the search, with that town, open on When
  const [picked, setPicked] = useState<{ city: City; n: number }>()
  const [when, setWhen] = useState<Dates>()
  return (
    <main className="home" data-city={next?.parts[0].city}>
      {isFromToday && (
        <a className="quiet back" href="#today">
          Back to today
        </a>
      )}
      <Search key={picked?.n ?? start?.id} start={picked?.city ?? start} opens={picked || start ? 'when' : isSearch ? 'where' : undefined} onDates={setWhen} />
      {(next || drafts.length > 0) && (
        <section className="your-trips" aria-labelledby="your-trips">
          <header>
            <h2 id="your-trips">Your trips</h2>
            {user && (
              <a className="quiet" href="#trips">
                All trips
              </a>
            )}
          </header>
          {next && <TripList trips={[next]} describe={(trip) => formatRange(datesOf(trip))} note={(trip) => [countDown(trip, today), describeGroup(trip)?.replace('With', 'with')].filter(Boolean).join(', ')} />}
          <Drafts trips={drafts} />
        </section>
      )}
      <Getaways
        today={today}
        todayIn={todayIn}
        when={when}
        onChangeDates={(city) => {
          setPicked({ city, n: (picked?.n ?? 0) + 1 })
          scrollTo(0, 0)
        }}
      />
      <HomeGuides />
      {/* Logged in, Discover has them, after those of the people you follow */}
      {!user && <NewPlans />}
    </main>
  )
}

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

/** The guides with a photo each, and the coast's three towns as a list */
function HomeGuides() {
  const coast = cities.filter(({ id }) => regionOf(id) === 'coast')
  return (
    <section className="home-guides" aria-labelledby="guides">
      <h2 id="guides">Perambla guides</h2>
      <ul className="photos">
        {cities
          .filter((city) => !coast.includes(city))
          .map(({ id, name, country, photo }) => (
            <li key={id} data-city={id}>
              <a href={`#city/${id}`}>
                {/* The link is named by the town, so the photo is only to look at */}
                <img src={`/photos/${photo.file}`} alt="" />
                <h3>{name}</h3>
                <p>{country}</p>
              </a>
            </li>
          ))}
      </ul>
      <div className="coast">
        <h3>The Slovenian coast</h3>
        <ul>
          {coast.map(({ id, name, places }) => (
            <li key={id} data-city={id}>
              <a href={`#city/${id}`}>
                <b>{name}</b>
                <span>{count(places.length, 'place', 'places')}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

import { useEffect, useState } from 'react'
import { readPlans, readTravellers, useIsOnline, type User } from './account.ts'
import { cities } from './cities/index.ts'
import { regionOf } from './getaways.ts'
import { CityField } from './NewTrip.tsx'
import type { Guide } from './places.ts'
import { PlanRows } from './Plans.tsx'
import { TravellerLink } from './Traveller.tsx'
import type { Published, Traveller } from './trips.ts'

const count = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`

type Found = { for: string; fresh?: Published[]; followed?: Published[]; people?: Traveller[]; failed?: boolean }

/**
 * Reading: Perambla's guides, the plans travellers put online, and the people you follow. Planning a trip starts on
 * Home. For someone who follows people, their plans come first: they're news.
 */
export function Discover({ user }: { user: User | null }) {
  const isOnline = useIsOnline()
  const me = user?.id
  const [tries, setTries] = useState(0)
  const key = `${me} ${tries}`
  const [found, setFound] = useState<Found>()
  useEffect(() => {
    if (!isOnline) return
    let isLatest = true
    const none = Promise.resolve([])
    Promise.all([readPlans({ new: 'yes' }), me ? readPlans({ followed: 'yes' }) : none, me ? readTravellers({ followed: 'yes' }) : none]).then(
      ([fresh, followed, people]) => isLatest && setFound({ for: key, fresh, followed, people }),
      () => isLatest && setFound({ for: key, failed: true }),
    )
    return () => void (isLatest = false)
  }, [key, me, isOnline])
  // Nothing for 400 ms, since most loads are done by then, then grey rows
  const [late, setLate] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setLate(key), 400)
    return () => clearTimeout(timer)
  }, [key])
  const now = found?.for === key ? found : undefined
  const { fresh = [], followed = [], people = [] } = now ?? {}
  // Instead of the plans, while there are none to show
  const instead =
    !isOnline && !now?.fresh ? (
      <p className="note">Plans by travellers need a connection.</p>
    ) : now?.failed ? (
      <p className="note" role="alert">
        That didn’t load. Try again in a moment.{' '}
        <button className="quiet" onClick={() => setTries(tries + 1)}>
          Try again
        </button>
      </p>
    ) : !now && late === key ? (
      <Grey />
    ) : undefined
  const isWaiting = !now?.fresh
  return (
    <main className="discover">
      <h1>Discover</h1>
      <CityField isForPeople label="Search" placeholder="Guides and travellers" onChoose={(city) => (location.hash = city.town ? `#search/${city.id}` : `#city/${city.id}`)} />
      {user && (
        <section className="others followed" aria-labelledby="followed">
          <h2 id="followed">From people you follow</h2>
          <div>
            {instead ??
              (followed.length > 0 ? (
                <PlanRows plans={followed} isBig />
              ) : (
                now && <p className="prose">{people.length ? 'Their new plans show up here.' : 'Follow travellers whose plans you like. Their new plans show up here.'}</p>
              ))}
          </div>
          {people.length > 0 && <People people={people} />}
        </section>
      )}
      <Guides />
      {/* Said once, in the first place plans would be */}
      {(!user || !isWaiting) && (instead || fresh.length > 0) && (
        <section className="others" aria-labelledby="fresh">
          <h2 id="fresh">New plans by travellers</h2>
          {(!user && instead) || <PlanRows plans={fresh} isBig={!followed.length} />}
        </section>
      )}
    </main>
  )
}

/** The first five, and the whole list on a page of its own */
function People({ people }: { people: Traveller[] }) {
  return (
    <aside className="following" aria-labelledby="following">
      <h3 id="following">People you follow</h3>
      <ul>
        {people.slice(0, 5).map((person) => (
          <li key={person.id}>
            <TravellerLink person={person} />
          </li>
        ))}
      </ul>
      {people.length > 5 && (
        <a className="quiet" href="#following">
          All {people.length} people
        </a>
      )}
      <p className="small">Only you can see this list.</p>
    </aside>
  )
}

/** The size of what's coming: one large plan and rows */
const Grey = () => (
  <ul className="bars plans" aria-hidden="true">
    {[1, 2, 3].map((i) => (
      <li key={i}>
        <i />
        <span />
        <span />
      </li>
    ))}
  </ul>
)

/** Larger than on Home, because this is the reading page */
function Guides() {
  const coast = cities.filter(({ id }) => regionOf(id) === 'coast')
  const guide = ({ id, name, country, why, photo, places }: Guide) => (
    <li key={id} data-city={id}>
      <a href={`#city/${id}`}>
        {/* The link is named by the town, so the photo is only to look at */}
        <img src={`/photos/${photo.file}`} alt="" />
        <h3>{name}</h3>
        <p className="country">{country}</p>
        <p className="prose">{why}</p>
        <p className="count">{count(places.length)}</p>
      </a>
    </li>
  )
  return (
    <section className="guides" aria-labelledby="guides">
      <h2 id="guides">Perambla guides</h2>
      <ul className="photos">{cities.filter((city) => !coast.includes(city)).map(guide)}</ul>
      <h3 className="region">The Slovenian coast</h3>
      <ul className="coast">{coast.map(guide)}</ul>
    </section>
  )
}

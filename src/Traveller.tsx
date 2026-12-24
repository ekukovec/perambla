import { useEffect, useRef, useState } from 'react'
import { follow, problem, readPlans, readTravellers, type User } from './account.ts'
import { cityOf } from './cities/index.ts'
import { CityMap } from './CityMap.tsx'
import { Login } from './Login.tsx'
import { PlanList } from './Plans.tsx'
import type { Published, Traveller } from './trips.ts'
import { Waiting } from './Waiting.tsx'

const listOf = (names: string[]) => new Intl.ListFormat('en-GB').format(names)

/** What anyone can see of someone who put a plan online. The map only has the cities of those plans. */
export function TravellerPage({ id, user, isFollowing }: { id: string; user: User | null; isFollowing: boolean }) {
  const [found, setFound] = useState<{ person?: Traveller; plans: Published[] }>()
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)
  // Logged in to follow them: done, and said
  const [isDone, setDone] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const me = user?.id
  useEffect(() => {
    // Nobody follows someone by only opening a link: only a "Follow" tapped on this device counts
    const isAsked = !!me && sessionStorage.getItem('follow') === id
    if (isAsked) sessionStorage.removeItem('follow')
    const followed = isAsked && me !== id ? follow(id, true).then(() => setDone(true), () => {}) : Promise.resolve()
    followed
      .then(() => Promise.all([readTravellers({ id }), readPlans({ by: id })]))
      .then(
        ([[person], plans]) => setFound({ person, plans }),
        (status) => setError(problem(status, 'That didn’t load. Try again in a moment.')),
      )
  }, [id, me])
  useEffect(() => {
    if (isFollowing && user) location.replace(`#traveller/${id}`)
  }, [isFollowing, user, id])
  useEffect(() => void (isDone && found && heading.current?.focus()), [isDone, found])

  const { person, plans = [] } = found ?? {}
  const isMe = id === user?.id
  if (isFollowing && !user) return <Login city={cityOf(person?.cities[0] ?? '')} back={`#traveller/${id}`} purpose={{ kind: 'follow', person }} />
  if (!found && !error) return <Waiting back={isMe ? ['#profile', 'Profile'] : ['#discover', 'Discover']} isNetwork />
  if (!person)
    return (
      <main className="settings">
        <a className="back" href={isMe ? '#profile' : '#discover'}>
          {isMe ? 'Profile' : 'Discover'}
        </a>
        <h1>{!found ? 'This page didn’t open' : isMe ? 'You don’t have a page yet' : 'This page isn’t here any more'}</h1>
        <p className="prose" role="status">
          {error || (found && (isMe ? 'You get one when a plan of yours is online. Open a trip and choose “Put this plan online”. Until then, nobody can find you.' : 'It’s only there while someone has a plan online.'))}
        </p>
        {found && isMe && (
          <a className="quiet" href="#trips">
            Your trips
          </a>
        )}
      </main>
    )
  const { name, photo, cities, isFollowed } = person
  const change = async () => {
    setBusy(true)
    setDone(false)
    setError('')
    await follow(id, !isFollowed).then(
      () => setFound({ person: { ...person, isFollowed: !isFollowed }, plans }),
      (status) => setError(problem(status, 'That didn’t work. Try again in a moment.')),
    )
    setBusy(false)
  }
  return (
    <main className="profile traveller">
      <a className="back" href={isMe ? '#profile' : '#discover'}>
        {isMe ? 'Profile' : 'Discover'}
      </a>
      <header>
        {photo && <img src={photo} alt="" />}
        <h1 ref={heading} tabIndex={-1}>
          {name}
        </h1>
        {!isMe &&
          (user ? (
            <button className={isFollowed ? 'button plain' : 'button ink'} disabled={isBusy} onClick={() => void change()}>
              {isFollowed ? 'Unfollow' : 'Follow'}
            </button>
          ) : (
            <a className="button ink" href={`#follow/${id}`} onClick={() => sessionStorage.setItem('follow', id)}>
              Follow
            </a>
          ))}
      </header>
      <p className="error" role="alert">
        {error}
      </p>
      <p className="note" role="status">
        {isDone && `You follow ${name}.`}
      </p>
      {isMe && <p className="prose">This is what others see. The map only shows cities you have a plan online for.</p>}
      <CityMap cities={cities.map(cityOf)} />
      <PlanList title={isMe ? 'Your plans' : `Plans by ${name}`} plans={plans} isBig isByOne />
      {!isMe && (
        <a className="quiet" href={`mailto:support@perambla.com?subject=Traveller ${id}`}>
          Something wrong with this page?
        </a>
      )}
    </main>
  )
}

export const TravellerLink = ({ person: { id, name, photo, cities } }: { person: Traveller }) => (
  <a className="person" href={`#traveller/${id}`}>
    <span>
      {name}
      <small>{listOf(cities.map((city) => cityOf(city).name))}</small>
    </span>
    {photo && <img src={photo} alt="" />}
  </a>
)

export function Following() {
  const [people, setPeople] = useState<Traveller[]>()
  const [error, setError] = useState('')
  useEffect(() => void readTravellers({ followed: 'yes' }).then(setPeople, (status) => setError(problem(status, 'That didn’t load. Try again in a moment.'))), [])
  return (
    <main className="settings">
      <a className="back" href="#discover">
        Discover
      </a>
      <h1>People you follow</h1>
      <p className="prose" role="status">
        {error || (people && !people.length && 'Nobody yet. Open a plan in Discover and tap the name of whoever made it.')}
      </p>
      <ul className="lines">
        {people?.map((person) => (
          <li key={person.id}>
            <TravellerLink person={person} />
          </li>
        ))}
      </ul>
      <p className="small">Only you can see this list. Their new plans show up in Discover.</p>
    </main>
  )
}

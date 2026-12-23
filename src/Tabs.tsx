import { useSyncExternalStore } from 'react'
import { addressOf, openPart, titleInParts, tripRows, type User } from './account.ts'
import { cityOf } from './cities/index.ts'
import { formatRange } from './dates.ts'
import { datesOf, type Trip } from './trips.ts'

export type Tab = 'Home' | 'Trips' | 'Discover' | 'Profile'

/** At the bottom on a phone, at the top on a computer. Phones hide it for a task that takes the whole screen, such as choosing places. */
export function Tabs({ tab, user, isTask }: { tab: Tab; user: User | null; isTask?: boolean }) {
  const tabs: [Tab, string, string][] = [
    ['Home', '#home', 'Home'],
    ['Trips', '#trips', 'Trips'],
    ['Discover', '#discover', 'Discover'],
    ['Profile', user ? '#profile' : '#login', user ? 'Profile' : 'Log in'],
  ]
  return (
    <nav className={isTask ? 'tabs task' : 'tabs'} aria-label="Main">
      <a className="name" href="#home">
        <img src="/logo.svg" alt="" />
        Perambla
      </a>
      {tabs.map(([id, href, label]) => (
        <a key={id} href={href} aria-current={id === tab ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  )
}

/** The trip's title, each town in its colour */
export const TripTitle = ({ trip }: { trip: Trip }) =>
  titleInParts(trip).map(({ type, value }, i) => {
    const part = type === 'element' && trip.parts.find(({ city }) => cityOf(city).name === value)
    return part ? (
      <span key={i} className="town" data-city={part.city}>
        {value}
      </span>
    ) : (
      value
    )
  })

// Some pages belong to a row of the trip without being its address. Where you stay and how you get there are on the overview
const ROW_OF: Record<string, string> = { '#booking': '#bookings', '#cost': '#costs', '#coming': '#together', '#stay': '#trip', '#way': '#trip' }

/** On a computer, the pages of a trip keep its rows beside them. Phones and narrower windows have the back link instead. */
export function TripRail({ trip, part, view, today }: { trip: Trip; part: string; view: string; today: string }) {
  const at = ROW_OF[view.split('/')[0]] ?? view
  const rows = [{ label: 'Overview', href: addressOf(trip), part: undefined }, ...tripRows(trip, today)]
  return (
    <nav className="trip-rail" aria-label="This trip">
      <a className="back" href="#trips">
        Trips
      </a>
      <p className="title">
        <TripTitle trip={trip} />
      </p>
      <p className="note">{formatRange(datesOf(trip))}</p>
      <ul>
        {rows.map((row) => (
          <li key={row.label + row.part}>
            <a
              href={row.href}
              aria-current={row.href.replace(`/${trip.id}`, '') === at && (!row.part || row.part === part) ? 'page' : undefined}
              onClick={() => row.part && openPart(row.part)}
            >
              {row.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** On a computer, the Profile forms keep its rows beside them, like a trip's pages */
export function ProfileRail({ user, view }: { user: User; view: string }) {
  const rows = [
    ['Profile', '#profile'],
    ['Name and photo', '#name'],
    ['How you like to travel', '#travel'],
    ['Account and privacy', '#account'],
    ...(user.isReviewer ? [['Plans to check', '#review']] : []),
  ]
  return (
    <nav className="trip-rail" aria-label="Profile">
      <p className="title">{user.name || 'You'}</p>
      <ul>
        {rows.map(([label, href]) => (
          <li key={href}>
            <a href={href} aria-current={href === view ? 'page' : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

const onHash = (listener: () => void) => {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}

/** First on every page, for keyboards: past the top bar, and a trip's rail on a computer, straight to the page. */
export function Skip() {
  const view = useSyncExternalStore(onHash, () => location.hash)
  return (
    <a
      className="skip"
      href={view || '#home'}
      onClick={(event) => {
        // The address is the page itself. While a page loads, the one before it is still there, hidden
        event.preventDefault()
        const main = [...document.querySelectorAll('main')].find((main) => main.checkVisibility())
        main?.setAttribute('tabindex', '-1')
        main?.focus()
      }}
    >
      Skip to the page
    </a>
  )
}

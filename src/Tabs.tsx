import type { User } from './account.ts'

export type Tab = 'Home' | 'Trips' | 'Discover' | 'Profile'

/** At the bottom on a phone, at the top on a computer. On a page inside a tab, such as a trip, phones don't show it. */
export function Tabs({ tab, user, isInside }: { tab: Tab; user: User | null; isInside?: boolean }) {
  const tabs: [Tab, string, string][] = [
    ['Home', '#home', 'Home'],
    ['Trips', '#trips', 'Trips'],
    ['Discover', '#discover', 'Discover'],
    ['Profile', user ? '#profile' : '#login', user ? 'Profile' : 'Log in'],
  ]
  return (
    <nav className={isInside ? 'tabs inside' : 'tabs'}>
      <a className="name" href={user ? '#home' : '/'}>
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

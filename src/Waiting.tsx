import { useEffect, useState, type ReactNode } from 'react'

/**
 * While a page loads: nothing for 400 ms, since most loads are done by then, then the page's frame with grey blocks
 * where its rows, photo and map go. What's known already, the back link and the title, is real.
 */
export function Waiting({ back, title, isTrip, isNetwork }: { back?: [href: string, label: string]; title?: ReactNode; isTrip?: boolean; isNetwork?: boolean }) {
  const [waited, setWaited] = useState(0)
  useEffect(() => {
    const timers = [400, 3000].map((ms) => setTimeout(() => setWaited(ms), ms))
    return () => timers.forEach(clearTimeout)
  }, [])
  const isShown = waited > 0
  const link = back && (
    <a className="back" href={back[0]}>
      {back[1]}
    </a>
  )
  // Only pages that wait for the server, not for the app's own code
  const late = (
    <p className="note" role="status">
      {isNetwork && waited >= 3000 && 'Still loading. Check your connection.'}
    </p>
  )
  return (
    <main className={`${isTrip ? 'overview' : 'settings'} waiting${isShown ? ' shown' : ''}`} aria-busy="true">
      <p className="hidden" role="status">
        {isShown && 'Loading'}
      </p>
      {isShown && <span className="line" aria-hidden="true" />}
      {isShown &&
        (isTrip ? (
          <>
            <div className="trip">
              {link}
              <header>
                <div className="drawing" aria-hidden="true" />
                <div>
                  <h1>{title}</h1>
                  <span className="dates" aria-hidden="true" />
                </div>
              </header>
              <Rows />
            </div>
            <div className="map" aria-hidden="true" />
          </>
        ) : (
          <>
            {link}
            {title && <h1>{title}</h1>}
            {late}
            <Rows />
          </>
        ))}
    </main>
  )
}

/** Always five, however many the page will have, so it changes once */
const Rows = () => (
  <ul className="bars" aria-hidden="true">
    {[1, 2, 3, 4, 5].map((i) => (
      <li key={i}>
        <span />
        <span />
      </li>
    ))}
  </ul>
)

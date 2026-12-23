import { useEffect, useRef, useState } from 'react'
import { addressOf, clashOf, deleteTrip, openTrip, saveTrip, titleOfTrip, useAccount } from './account.ts'
import { Ask } from './Ask.tsx'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatRange } from './dates.ts'
import { datesOf, timeLeft, type Trip } from './trips.ts'

// Trips nobody saved yet: the bar at the top of their screens, and their rows on Trips and Home

const WARNING = 'Trips you don’t save are deleted a day after your last change.'
const OFFLINE = 'Saved on this device. It goes to your account when you’re online.'

/** The offline line is true only until the trip has gone to the account */
const isOld = (said: string, trip?: Trip) => said === OFFLINE && trip?.dirty !== true

/** The countdown moves on by itself */
function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** Back from logging in to save it (App.tsx), the screen says so once */
const takeSaved = (id: string) => {
  const isSaved = sessionStorage.getItem('saved') === id
  if (isSaved) sessionStorage.removeItem('saved')
  return isSaved ? 'Saved to your trips.' : ''
}

/** Deleted from the bar of a screen that went with it, Trips (Home for visitors) says so once */
const takeDeleted = () => {
  const isDeleted = sessionStorage.getItem('deleted') === '1'
  sessionStorage.removeItem('deleted')
  return isDeleted ? 'Trip deleted.' : ''
}

/** After Save trip or Delete, the line that says what happened has the focus: the buttons are gone */
function useSaid(initial: () => string) {
  const [said, setSaid] = useState(initial)
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => void (said && status.current?.focus()), [said])
  return [said, setSaid, status] as const
}

/** The time left, delete and "Save trip". `onDone` hears what happened, to say it. */
function Actions({ trip, now, onDone }: { trip: Trip; now: number; onDone: (said: string, isDeleted?: boolean, id?: string) => void }) {
  const { user, trips } = useAccount()
  const save = () => {
    // One trip a day
    const other = user && clashOf(trips, trip)
    if (other) return onDone(`You already have a trip on these dates: ${titleOfTrip(other)}. Change the dates of one first.`)
    if (user) {
      saveTrip(trip)
      return onDone(navigator.onLine ? 'Saved to your trips.' : OFFLINE, false, trip.id)
    }
    if (!navigator.onLine) return onDone('Registering needs a connection. The trip stays on this device until then.')
    // App.tsx saves it once they're logged in, and comes back here
    openTrip(trip.id)
    sessionStorage.setItem('after', location.hash)
    location.hash = '#save'
  }
  // Undefined until asked, so that nothing takes the focus before that
  const [isAsking, setAsking] = useState<boolean>()
  const trash = useRef<HTMLButtonElement>(null)
  useEffect(() => void (isAsking === false && trash.current?.focus()), [isAsking])
  const remove = () => {
    deleteTrip(trip)
    onDone('Trip deleted.', true)
  }
  if (isAsking)
    return <Ask question={`Delete ${titleOfTrip(trip)}? It’s not saved, so it’s gone for good.`} yes="Delete" no="Keep it" onYes={remove} onNo={() => setAsking(false)} />
  return (
    <div className="draft-actions">
      <span className="left">{timeLeft(trip, now)}</span>
      <button ref={trash} className="trash" aria-label={`Delete ${titleOfTrip(trip)} now`} onClick={() => setAsking(true)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 4h12M6 4V2h4v2M3.5 4l.8 10h7.4l.8-10M6.5 7v4.5M9.5 7v4.5" />
        </svg>
      </button>
      <button className="button ink" onClick={save}>
        Save trip
      </button>
    </div>
  )
}

/** First on every screen of an unsaved trip. Pages that fill the window leave room for it (`--draft`). A `note` goes above it, on any trip. */
export function DraftBar({ trip, note }: { trip: Trip; note?: string }) {
  const { user, trips } = useAccount()
  // Such as after logging in to save it into an account that has a trip on those days: it stays unsaved, and says why
  const other = user && trip.unsaved ? clashOf(trips, trip) : undefined
  const now = useNow()
  const [told, setSaid, status] = useSaid(() => takeSaved(trip.id))
  const said = isOld(told, trip) ? '' : told
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = document.documentElement.style
    const observer = new ResizeObserver(([{ contentRect }]) => root.setProperty('--draft', `${contentRect.height}px`))
    observer.observe(box.current!)
    return () => {
      observer.disconnect()
      root.setProperty('--draft', '0px')
    }
  }, [])
  const isShown = trip.unsaved || said
  return (
    <div ref={box}>
      {note && (
        <p className="draft-bar said" role="status">
          {note}
        </p>
      )}
      {isShown && (
        <section className={said ? 'draft-bar said' : 'draft-bar'} aria-label="Unsaved trip">
          {said ? (
            <p ref={status} role="status" tabIndex={-1}>
              {said}
            </p>
          ) : (
            <>
              {other && (
                <p className="clash" role="status">
                  You already have a trip on these dates: {titleOfTrip(other)}, {formatRange(datesOf(other))}.{' '}
                  <a className="quiet" href={addressOf(other)}>
                    Open {titleOfTrip(other)}
                  </a>{' '}
                  <a className="quiet" href={addressOf(trip, '#change')}>
                    Change the dates
                  </a>
                </p>
              )}
              <p className="warning">{WARNING}</p>
              <Actions
                trip={trip}
                now={now}
                onDone={(text, isDeleted) => {
                  setSaid(text)
                  // Browsing goes on without it; any other screen of the trip is gone
                  if (!isDeleted || location.hash.startsWith('#places')) return
                  sessionStorage.setItem('deleted', '1')
                  location.hash = user ? '#trips' : '#home'
                }}
              />
            </>
          )}
        </section>
      )}
    </div>
  )
}

/** The unsaved trips, above the others */
export function Drafts({ trips }: { trips: Trip[] }) {
  const now = useNow()
  const [told, setSaid, status] = useSaid(() => trips.map(({ id }) => takeSaved(id)).find(Boolean) || takeDeleted())
  const [savedId, setSavedId] = useState<string>()
  const said = isOld(told, useAccount().trips.find(({ id }) => id === savedId)) ? '' : told
  return (
    <section className="drafts" aria-labelledby="unsaved">
      {trips.length > 0 && (
        <>
          <h2 id="unsaved" className="hidden">
            Not saved yet
          </h2>
          <p className="warning">{WARNING}</p>
          <ul>
            {trips.map((trip) => (
              <li key={trip.id}>
                <a href={addressOf(trip)}>
                  <span data-city={trip.parts[0].city}>
                    <CityPhoto city={cityOf(trip.parts[0].city)} isSmall />
                  </span>
                  <span>
                    <b>{titleOfTrip(trip)}</b>
                    {formatRange(datesOf(trip))}
                  </span>
                </a>
                <Actions
                  trip={trip}
                  now={now}
                  onDone={(text, _, id) => {
                    setSaid(text)
                    setSavedId(id)
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      <p ref={status} className="note" role="status" tabIndex={-1}>
        {said}
      </p>
    </section>
  )
}

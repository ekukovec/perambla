import { Fragment } from 'react'
import { addressOf, countDown, describeGroup, nameOfTrip, openPart, openTrip, toDo } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatRange, monthOf } from './dates.ts'
import { Drafts } from './Drafts.tsx'
import { TripTitle } from './Tabs.tsx'
import { datesOf, overlapping, type Trip } from './trips.ts'

const withWhom = (trip: Trip) => describeGroup(trip)?.replace('With', 'with')

/** Every trip: the unsaved ones first, then the next one large, the others coming, and the ones you've been on. */
export function Trips({ trips, today }: { trips: Trip[]; today: string }) {
  const saved = trips.filter((trip) => !trip.unsaved)
  const [next, ...coming] = saved.filter((trip) => datesOf(trip).end >= today)
  const past = saved.filter((trip) => datesOf(trip).end < today).reverse()
  const years = [...new Set(past.map((trip) => datesOf(trip).start.slice(0, 4)))]
  const tasks = next ? toDo(next).slice(0, 2) : []
  const isEmpty = !trips.length
  return (
    <main className={isEmpty ? 'trips empty' : 'trips'}>
      <header className="page-head">
        <h1>Your trips</h1>
        {isEmpty && <p className="prose">Nothing planned yet. Pick a town and we’ll help you choose what to see.</p>}
        <a className="button ink" href="#search">
          Plan a new trip
        </a>
      </header>
      {isEmpty && <CityPhoto city={cityOf('piran')} />}
      <Drafts trips={trips.filter((trip) => trip.unsaved)} />
      {next && (
        <section className="next-trip" aria-labelledby="next-trip" data-city={next.parts[0].city}>
          {/* The title is the link. The photo opens it too, for a mouse */}
          <a href={addressOf(next)} tabIndex={-1} aria-hidden="true">
            <CityPhoto city={cityOf(next.parts[0].city)} isSmall />
          </a>
          <div>
            <h2 id="next-trip">
              <a href={addressOf(next)}>
                <TripTitle trip={next} />
              </a>
            </h2>
            <p>{formatRange(datesOf(next))}</p>
            <p className="note">{[countDown(next, today), withWhom(next)].filter(Boolean).join(', ')}</p>
            <Overlap trip={next} all={trips} />
            {tasks.length > 0 && (
              <>
                <h3>Still to do</h3>
                <ToDo tasks={tasks} onOpen={() => openTrip(next.id)} />
              </>
            )}
          </div>
        </section>
      )}
      {coming.length > 0 && (
        <section aria-labelledby="coming">
          <h2 id="coming">Coming</h2>
          <TripList trips={coming} all={trips} describe={(trip) => formatRange(datesOf(trip))} />
        </section>
      )}
      {past.length > 0 && (
        <section className="been-there" aria-labelledby="been-there">
          <h2 id="been-there">Been there</h2>
          {years.map((year) => (
            <Fragment key={year}>
              <h3>{year}</h3>
              <ul>
                {past
                  .filter((trip) => datesOf(trip).start.startsWith(year))
                  .map((trip) => (
                    <li key={trip.id} data-city={trip.parts[0].city}>
                      <a href={addressOf(trip)}>
                        <CityPhoto city={cityOf(trip.parts[0].city)} isSmall />
                        <span>
                          <TripTitle trip={trip} />, <span className="note">{monthOf(datesOf(trip).start)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
              </ul>
            </Fragment>
          ))}
        </section>
      )}
    </main>
  )
}

/** Since there's one trip per date, a trip that shares days with another is an old one */
function Overlap({ trip, all }: { trip: Trip; all: Trip[] }) {
  const [other] = overlapping(all, datesOf(trip), trip.id)
  return (
    other && (
      <p className="overlap">
        This overlaps with {nameOfTrip(other)}. Change the dates of one.{' '}
        <a className="quiet" href={addressOf(trip, '#change')}>
          Change dates
        </a>
      </p>
    )
  )
}

type ListProps = { trips: Trip[]; describe: (trip: Trip) => string; all?: Trip[]; /** In slate, after the dates. Who's coming, without */ note?: (trip: Trip) => string | undefined }

/** One row each: the title is the link, and the whole row opens it. With `all`, a trip that shares days with another says so. */
export const TripList = ({ trips, describe, all = [], note = withWhom }: ListProps) => (
  <ul className="trip-rows">
    {trips.map((trip) => (
      <li key={trip.id}>
        <CityPhoto city={cityOf(trip.parts[0].city)} isSmall />
        <div>
          <a href={addressOf(trip)}>
            <TripTitle trip={trip} />
          </a>
          <Overlap trip={trip} all={all} />
        </div>
        <span className="dates">{describe(trip)}</span>
        <span className="note">{note(trip)}</span>
      </li>
    ))}
  </ul>
)

/** What a trip still needs, as links. Each opens the trip, and its city where it's about one */
export const ToDo = ({ tasks, onOpen }: { tasks: ReturnType<typeof toDo>; onOpen?: () => void }) => (
  <ul className="to-do">
    {tasks.map(({ text, href, part }) => (
      <li key={text}>
        <a
          className="quiet"
          href={href}
          onClick={() => {
            onOpen?.()
            if (part) openPart(part)
          }}
        >
          {text}
        </a>
      </li>
    ))}
  </ul>
)

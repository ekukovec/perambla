import { Fragment, Suspense } from 'react'
import { activeTrips, addressOf, describeGroup, nameOfTrip, openPart, phaseOf, toDo, tripRows, useAccount } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { addDays, clock, countDays, dayName, formatDays, formatRange, gapBetween } from './dates.ts'
import { urlOf } from './files.ts'
import { Map } from './Map.tsx'
import { schedule, walkingMinutes } from './plan.ts'
import { RouteMap } from './RouteMap.tsx'
import { TripTitle } from './Tabs.tsx'
import { ToDo } from './Trips.tsx'
import type { People } from './travel.ts'
import { datesOf, overlapping, type Part, type Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'
import { describeJourney, journeyTo, limitsOf, partNow, tripWord } from './way.ts'

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

const describePeople = ({ adults, children }: People) =>
  count(adults, 'adult', 'adults') + (children ? ` and ${count(children, 'child', 'children')}` : '')

/** The city you're in by the dates, also before anything is kept there, and which of its days today is */
function todayIn(trip: Trip, today: string) {
  const part = partNow(trip) ?? trip.parts.findLast(({ dates }) => dates.start <= today && today <= dates.end)
  return part && { part, day: countDays({ start: part.dates.start, end: today }) - 1 }
}

/**
 * The whole trip on one page. What leads depends on when it is: what's still to do before the trip, today's city during
 * it, the photos and the film after it. Then the cities with their days, and everything else that belongs to the trip.
 */
export default function Overview({ trip, today }: { trip: Trip; today: string }) {
  const { trips } = useAccount()
  const { parts, photos = [] } = trip
  const isOne = parts.length === 1
  const dates = datesOf(trip)
  const group = describeGroup(trip)
  const about = [formatRange(dates), trip.people && describePeople(trip.people), group?.replace('With', 'with')]
  const phase = phaseOf(trip, today)
  const now = phase === 'during' ? todayIn(trip, today) : undefined
  const tasks = phase === 'before' ? toDo(trip).slice(0, 3) : []
  const rows = tripRows(trip, today)
  // After the trip, the photos and putting plans online lead, so the list doesn't repeat them
  const [lead, list] = phase === 'after' ? [rows.filter(({ id }) => id === 'publish'), rows.filter(({ id }) => !['photos', 'publish'].includes(id))] : [[], rows]
  // Since there's one trip per date, that's one made before the rule
  const [other] = overlapping(activeTrips(trips), dates, trip.id)
  const cover = photos.find(({ shape }) => shape > 1) ?? photos[0]
  return (
    <main className="overview" data-city={parts[0].city}>
      <div className="trip">
        <a className="back" href="#trips">
          Trips
        </a>
        <header>
          <CityPhoto city={cityOf(parts[0].city)} />
          <div>
            <h1>
              <TripTitle trip={trip} />
            </h1>
            <p className="note">{about.filter(Boolean).join(', ')}</p>
          </div>
        </header>
        {other && (
          <p className="overlap">
            This overlaps with {nameOfTrip(other)}. Change the dates of one.{' '}
            <a className="quiet" href={addressOf(trip, '#change')}>
              Change dates
            </a>
          </p>
        )}
        {tasks.length > 0 && (
          <section className="lead" aria-labelledby="lead">
            <h2 id="lead">Still to do</h2>
            <ToDo tasks={tasks} />
          </section>
        )}
        {now && (
          <section className="lead" aria-labelledby="lead" data-city={now.part.city}>
            <h2 id="lead">
              Today in <span className="town">{cityOf(now.part.city).name}</span>
            </h2>
            <p>
              {dayName(dates, countDays({ start: dates.start, end: today }) - 1)}, day {countDays({ start: dates.start, end: today })} of {countDays(dates)}
            </p>
            <Suspense fallback={<p className="note">&nbsp;</p>}>
              <p className="note">
                <DayText trip={trip} part={now.part} day={now.day} />
              </p>
            </Suspense>
            <a className="button" href="#today" onClick={() => openPart(now.part.id)}>
              Where to go now
            </a>
          </section>
        )}
        {phase === 'after' && (
          <section className="lead" aria-label="Photos">
            {photos.length >= 3 ? (
              <>
                {/* ponytail: one of the photos, not a still of the film. Draw a frame of the film here if Erik wants it */}
                <img className="still" src={urlOf(cover)} alt="" />
                <a className="button" href="#film">
                  Watch your trip film
                </a>
                <a className="quiet" href="#photos">
                  Add more photos
                </a>
              </>
            ) : (
              <>
                <p className="prose">Add your photos and they fall into place along the route you walked.</p>
                <a className="button" href="#photos">
                  Add photos
                </a>
              </>
            )}
            {lead.length > 0 && <Rows rows={lead} />}
          </section>
        )}
        {parts.map((part, i) => {
          const on = journeyTo(trip, i + 1)
          const { name } = cityOf(part.city)
          // Days that no city covers, before the next one
          const gap = parts[i + 1] && gapBetween(part.dates, parts[i + 1].dates)
          return (
            <Fragment key={part.id}>
              <section className="part" data-city={part.city} aria-labelledby={`city-${part.id}`}>
                <div className="city-head">
                  <h2 id={`city-${part.id}`}>{name}</h2>
                  {/* After the trip, only the hotel it had */}
                  {(phase !== 'after' || part.hotel) && (
                    <a className="quiet" href="#stay" onClick={() => openPart(part.id)}>
                      {part.hotel?.name ?? 'Add a hotel'}
                    </a>
                  )}
                </div>
                <ol className="rows">
                  <Suspense fallback={Array.from({ length: countDays(part.dates) }, (_, i) => <li key={i} className="placeholder" aria-hidden="true" />)}>
                    <Days trip={trip} part={part} today={today} />
                  </Suspense>
                  {on && (
                    <li>
                      <a href="#way" onClick={() => openPart(on.to.id)}>
                        {describeJourney(on)}
                        <span>{[on.way?.arrives !== undefined && `Arrives ${clock(on.way.arrives)}`, on.way?.note].filter(Boolean).join(', ')}</span>
                      </a>
                    </li>
                  )}
                </ol>
              </section>
              {gap && <Rows rows={[{ label: `${formatDays(gap)}: not in any city`, href: addressOf(trip, '#change'), detail: 'Change the trip' }]} />}
            </Fragment>
          )
        })}
        <section aria-labelledby="in-this-trip">
          <h2 id="in-this-trip">In this trip</h2>
          <Rows rows={list} />
        </section>
        <p className="actions">
          <a className="quiet" href={addressOf(trip, '#change', 'add')}>
            Add a city
          </a>
          <a className="quiet" href={addressOf(trip, '#change')}>
            Change the trip
          </a>
        </p>
      </div>
      {now ? (
        <Suspense fallback={<div className="map" />}>
          <DayOnMap trip={trip} part={now.part} day={now.day} />
        </Suspense>
      ) : isOne ? (
        <Suspense fallback={<div className="map" />}>
          <DaysOnMap trip={trip} part={parts[0]} />
        </Suspense>
      ) : (
        <RouteMap parts={parts} />
      )}
    </main>
  )
}

/** Links that open a city of the trip first, where they belong to one */
const Rows = ({ rows }: { rows: { label: string; href: string; detail?: string; part?: string }[] }) => (
  <ul className="rows">
    {rows.map(({ label, href, detail, part }) => (
      <li key={label}>
        <a href={href} onClick={() => part && openPart(part)}>
          {label}
          {detail && (
            <span>
              <span className="hidden">, </span>
              {detail}
            </span>
          )}
        </a>
      </li>
    ))}
  </ul>
)

function usePlans(trip: Trip, part: Part) {
  const { days, calendar } = usePlan(trip, part)
  return { calendar, plans: days.map((ids, i) => schedule(ids, calendar[i])) }
}

/** "3 places, 4 km on foot", "1 place, then the bus", "You arrive at 14:40", "Day out in Koper, 3 places" */
function useDescribe(trip: Trip, part: Part) {
  const { plans, calendar } = usePlans(trip, part)
  const limits = limitsOf(trip, part)
  const index = trip.parts.indexOf(part)
  const [there, on] = [journeyTo(trip, index), journeyTo(trip, index + 1)]
  const describe = (i: number) => {
    if (limits[i].away) return 'On the way'
    const out = calendar[i].city && `Day out in ${cityOf(calendar[i].city!).name}`
    if (out) return plans[i].length ? `${out}, ${count(plans[i].length, 'place', 'places')}` : out
    const arriving = limits[i].start === undefined ? undefined : there
    const leaving = limits[i].end === undefined || !on?.way ? undefined : on
    if (!plans[i].length) {
      if (arriving) return arriving.way?.arrives === undefined ? 'You arrive' : `You arrive at ${clock(arriving.way.arrives)}`
      return leaving ? `You leave for ${cityOf(leaving.to.city).name}` : 'Nothing planned yet'
    }
    const places = count(plans[i].length, 'place', 'places')
    if (leaving) return `${places}, then ${tripWord(leaving.by)}`
    // The planner counts minutes, at 75 metres each
    const km = Math.round((walkingMinutes(plans[i], calendar[i]) * 75) / 1000)
    return `${places}${km ? `, ${km} km on foot` : ''}`
  }
  return { plans, describe }
}

const DayText = ({ trip, part, day }: { trip: Trip; part: Part; day: number }) => useDescribe(trip, part).describe(day)

function Days({ trip, part, today }: { trip: Trip; part: Part; today: string }) {
  const { plans, describe } = useDescribe(trip, part)
  return plans.map((_, i) => {
    const isToday = addDays(part.dates.start, i) === today
    return (
      <li key={i}>
        {/* Each city has its own address, so that two cities' days aren't the same page */}
        <a href={addressOf(trip, '#plan', part.city, i + 1)} aria-current={isToday ? 'date' : undefined} onClick={() => openPart(part.id)}>
          {dayName(part.dates, i)}
          {isToday && ', today'}
          <span>{describe(i)}</span>
        </a>
      </li>
    )
  })
}

function DaysOnMap({ trip, part }: { trip: Trip; part: Part }) {
  const { plans, calendar } = usePlans(trip, part)
  // A day out is on another town's map
  return <Map city={part.city} stops={plans.filter((_, i) => !calendar[i].city).flat()} hotel={part.hotel} />
}

/** During the trip, only today's stops */
function DayOnMap({ trip, part, day }: { trip: Trip; part: Part; day: number }) {
  const { plans, calendar } = usePlans(trip, part)
  return <Map city={calendar[day]?.city ?? part.city} stops={plans[day] ?? []} hotel={calendar[day]?.city ? undefined : part.hotel} />
}

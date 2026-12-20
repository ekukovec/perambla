import { Suspense } from 'react'
import { describeGroup, isMine, openPart, titleOfTrip } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { money, totalOf } from './costs.ts'
import { dayName, formatRange, clock } from './dates.ts'
import { Map } from './Map.tsx'
import { schedule, walkingMinutes } from './plan.ts'
import { RouteMap } from './RouteMap.tsx'
import type { People } from './travel.ts'
import { datesOf, type Part, type Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'
import { describeJourney, journeyTo, limitsOf, partNow, tripWord, waiting } from './way.ts'

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

const describePeople = ({ adults, children }: People) =>
  count(adults, 'adult', 'adults') + (children ? ` and ${count(children, 'child', 'children')}` : '')

/** The whole trip on one page: its cities, their days, and everything that belongs to it. */
export default function Overview({ trip }: { trip: Trip }) {
  const { parts, notes, items, bookings, costs, photos } = trip
  const isOne = parts.length === 1
  const group = describeGroup(trip)
  const about = [formatRange(datesOf(trip)), trip.people && describePeople(trip.people), group?.replace('With', 'with')]
  const now = partNow(trip)
  const inCity = (text: string, other: string, { city }: Part) => (isOne ? text : `${other} ${cityOf(city).name}`)
  return (
    <main className="overview" data-city={parts[0].city}>
      <div className="trip">
        <a className="back" href="#trips">
          Trips
        </a>
        <header>
          <CityPhoto city={cityOf(parts[0].city)} />
          <div>
            <h1>{titleOfTrip(trip)}</h1>
            <p className="note">{about.filter(Boolean).join(', ')}</p>
          </div>
        </header>
        {parts.map((part, i) => {
          const on = journeyTo(trip, i + 1)
          const { name } = cityOf(part.city)
          return (
            <section key={part.id} className="part" data-city={part.city} aria-label={name}>
              <div className="city-head">
                <h2>{name}</h2>
                <a className="quiet" href="#stay" onClick={() => openPart(part.id)}>
                  {part.hotel?.name ?? 'Add a hotel'}
                </a>
              </div>
              <ol className="rows">
                <Suspense fallback={<li className="note">Planning your days</li>}>
                  <Days trip={trip} part={part} />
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
          )
        })}
        <ul className="rows">
          {now && (
            <li>
              <a href="#today" onClick={() => openPart(now.id)}>
                Today<span>Where to go now</span>
              </a>
            </li>
          )}
          {parts.map((part) => {
            // Not those of a day out that doesn't fit now
            const kept = part.kept.length - waiting(trip, part).length
            return (
              <li key={part.id}>
                <a href="#places" onClick={() => openPart(part.id)}>
                  {inCity('Places', 'Places in', part)}
                  <span>{kept ? `${kept} kept` : 'Choose some'}</span>
                </a>
              </li>
            )
          })}
          <li>
            <a href="#photos">
              Photos<span>{photos?.length}</span>
            </a>
          </li>
          <li>
            <a href="#bookings">
              Tickets and bookings<span>{bookings?.length}</span>
            </a>
          </li>
          <li>
            <a href="#costs">
              Costs<span>{costs && money(totalOf(costs), trip.currency)}</span>
            </a>
          </li>
          <li>
            <a href="#notes">
              Notes<span>{notes?.length}</span>
            </a>
          </li>
          <li>
            <a href="#notes/lists">
              Lists<span>{items && `${items.filter(({ done }) => done).length} of ${items.length} done`}</span>
            </a>
          </li>
          <li>
            <a href="#together">
              Plan together<span>{group ?? 'Only you'}</span>
            </a>
          </li>
          {parts.map(
            (part) =>
              isMine(trip) &&
              !part.town &&
              part.kept.length > 0 && (
                <li key={part.id}>
                  <a href="#publish" onClick={() => openPart(part.id)}>
                    {inCity('Put this plan online', 'Put your plan online for', part)}
                  </a>
                </li>
              ),
          )}
        </ul>
        <p className="actions">
          <a className="quiet" href="#change/add">
            Add a city
          </a>
          <a className="quiet" href="#change">
            Change the trip
          </a>
        </p>
      </div>
      {isOne ? (
        <Suspense fallback={<div className="map" />}>
          <DaysOnMap trip={trip} part={parts[0]} />
        </Suspense>
      ) : (
        <RouteMap parts={parts} />
      )}
    </main>
  )
}

function usePlans(trip: Trip, part: Part) {
  const { days, calendar } = usePlan(trip, part)
  return { calendar, plans: days.map((ids, i) => schedule(ids, calendar[i])) }
}

function Days({ trip, part }: { trip: Trip; part: Part }) {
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
  return plans.map((_, i) => (
    <li key={i}>
      <a href={`#plan/${i + 1}`} onClick={() => openPart(part.id)}>
        {dayName(part.dates, i)}
        <span>{describe(i)}</span>
      </a>
    </li>
  ))
}

function DaysOnMap({ trip, part }: { trip: Trip; part: Part }) {
  const { plans, calendar } = usePlans(trip, part)
  // A day out is on another town's map
  return <Map city={part.city} stops={plans.filter((_, i) => !calendar[i].city).flat()} hotel={part.hotel} />
}

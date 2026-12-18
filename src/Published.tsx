import { useEffect, useState } from 'react'
import { copyPlan, problem, readPlans, titleOf, type User } from './account.ts'
import { cityOf } from './cities/index.ts'
import { Calendar } from './Calendar.tsx'
import { formatRange, type Dates } from './dates.ts'
import { Login } from './Login.tsx'
import { Map } from './Map.tsx'
import { describeLeg, schedule, walkingMinutes } from './plan.ts'
import { travel } from './travel.ts'
import type { Published } from './trips.ts'

/** A plan someone put online, to read or to use for a trip of your own. */
export default function PublishedPlan({ id, user, isUsing }: { id: string; user: User | null; isUsing: boolean }) {
  const [plan, setPlan] = useState<Published>()
  const [failed, setFailed] = useState('')
  const [day, setDay] = useState(0)
  useEffect(() => {
    readPlans({ id }).then(
      ([found]) => (found ? setPlan(found) : setFailed('This plan isn’t online any more.')),
      (status) => setFailed(problem(status, 'That didn’t load. Try again in a moment.')),
    )
  }, [id])

  if (!plan)
    return (
      <main className="settings join gone">
        <h1>{failed ? 'Nothing to see here' : 'Opening the plan'}</h1>
        <p className="prose" role="status">
          {failed}
        </p>
        {failed && (
          <a className="button ink" href={user ? '#trips' : '#'}>
            {user ? 'Your trips' : 'Look around'}
          </a>
        )}
      </main>
    )
  const city = cityOf(plan.city)
  if (isUsing && !user) return <Login city={city} back={`#published/${id}`} />
  if (isUsing) return <UsePlan plan={plan} />

  // The times depend on when the reader goes, so only the order and the walks are shown
  const form = { start: 600, stops: plan.days.length, walk: travel.walk }
  const stops = schedule(plan.days[day], form)
  return (
    <main className="plan" data-city={city.id}>
      <Map city={city.id} stops={stops} />
      <div className="day">
        <header className="day-head">
          <a className="back" href={`#city/${city.id}`}>
            {city.name}
          </a>
          <h1>{titleOf(plan)}</h1>
          <p className="note">
            By{' '}
            <a className="quiet" href={`#traveller/${plan.by}`}>
              {plan.name}
            </a>
          </p>
          {plan.status !== 'live' && <p className="note">{plan.isOnline ? 'Your changes aren’t online yet.' : 'This isn’t online yet.'}</p>}
          <p className="prose">{plan.intro}</p>
          <a className="button" href={`#use/${id}`}>
            Use this plan
          </a>
        </header>
        {plan.days.length > 1 && (
          <div className="plan-nav">
            <div className="filters" role="group" aria-label="Choose a day">
              {plan.days.map((_, i) => (
                <button key={i} aria-pressed={i === day} onClick={() => setDay(i)}>
                  Day {i + 1}
                </button>
              ))}
            </div>
          </div>
        )}
        <ol className="timeline">
          {stops.map(({ place, leg }, i) => (
            <li key={place.id}>
              {leg && <p className="leg">{describeLeg(leg)}</p>}
              <div className="stop">
                <span className="time">{i + 1}</span>
                <h2>{place.name}</h2>
                <div className="detail">
                  <p className="prose">{place.why}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <footer className="plan-foot">
          {stops.length > 1 && <p>About {walkingMinutes(stops, form)} minutes of walking this day.</p>}
          <a className="quiet" href={`mailto:support@perambla.com?subject=Plan ${id}`}>
            Something wrong with this plan?
          </a>
        </footer>
      </div>
    </main>
  )
}

function UsePlan({ plan }: { plan: Published }) {
  const [dates, setDates] = useState<Dates>()
  const use = (dates?: Dates) => {
    copyPlan(plan, dates)
    location.hash = '#trip'
  }
  return (
    <main className="settings join">
      <a className="back" href={`#published/${plan.id}`}>
        Back to the plan
      </a>
      <h1>When do you go?</h1>
      <p className="prose">You get your own copy of “{titleOf(plan)}” and can change everything in it.</p>
      <p className="note" role="status">
        {dates ? formatRange(dates) : 'Tap your first day.'}
      </p>
      <Calendar dates={dates} length={plan.days.length} onChange={setDates} />
      <button className="button ink" disabled={!dates} onClick={() => use(dates)}>
        Add it to my trips
      </button>
      <button className="quiet" onClick={() => use()}>
        I don’t know the dates yet
      </button>
    </main>
  )
}

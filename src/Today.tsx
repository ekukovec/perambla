import { useEffect, useState } from 'react'
import { addressOf, changePart } from './account.ts'
import { cityOf, isPlace, placeOf } from './cities/index.ts'
import { cityNow, formatDay, hasDates, weekday, clock } from './dates.ts'
import {
  assumeProgress,
  describeRain,
  lastPlace,
  nearbyFood,
  remainingStops,
  stepBack,
  suggest,
} from './live.ts'
import { DayOuts } from './Getaways.tsx'
import { Map } from './Map.tsx'
import { mapOf, pointOf, roughMinutes, toPoint } from './maps.ts'
import { HOTEL, describeLeg, legBetween, schedule } from './plan.ts'
import { datesOf, type Leg, type Part, type Point, type Progress, type Trip } from './trips.ts'
import { useOffline, usePlan } from './usePlan.ts'
import { journeyTo, notesFor } from './way.ts'
import { refreshForecast, savedForecast } from './weather.ts'

const nameOf = (id: string) => placeOf(id)!.name

/** During the trip: where to go now, readable at a glance outdoors. */
export default function Today({ trip, part }: { trip: Trip; part: Part }) {
  const { dates, dismissed } = part
  const city = cityOf(part.city)
  const { days, dayDates, calendar, setDays } = usePlan(trip, part)
  const offline = useOffline()
  const [{ date, minutes: now }, setNow] = useState(() => cityNow(city.zone))
  const [forecast, setForecast] = useState(() => savedForecast(city))
  const [changed, setChanged] = useState<{ text: string; days: string[][]; progress: Progress | null }>()
  const [position, setPosition] = useState<Point>()
  const [positionNote, setPositionNote] = useState('')

  const today = dayDates.indexOf(date)
  const isTripDay = today >= 0
  const index = trip.parts.indexOf(part)
  useEffect(() => {
    const refresh = () => {
      setNow(cityNow(city.zone))
      if (isTripDay && !document.hidden) void refreshForecast(city).then(setForecast)
    }
    refresh()
    const timer = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [isTripDay, city])

  // Undated trips sit on a placeholder day, far ahead
  if (!hasDates(dates))
    return (
      <main className="today-off">
        <h1>Your trip has no dates yet.</h1>
        <p className="prose">On the day, this page shows where to go next.</p>
        <a className="quiet" href={addressOf(trip, '#change')}>
          Choose your dates
        </a>
      </main>
    )
  if (!isTripDay) {
    const { end } = datesOf(trip)
    return (
      <main className="today-off">
        <h1>{date < dates.start ? `${index ? city.name : 'Your trip'} starts on ${formatDay(dates.start)}` : date <= end ? 'Nothing planned today' : 'Your trip is over'}</h1>
        <p className="prose">
          {date < dates.start ? 'On the day, this page shows where to go next.' : date <= end ? 'You’re between two cities.' : `It ended on ${formatDay(end)}.`}
        </p>
        <a className="quiet" href={addressOf(trip, '#plan', part.city)}>
          See the plan
        </a>
      </main>
    )
  }

  const ids = days[today]
  // On a day out, the town nearby, and where the bus back leaves from instead of the hotel
  const { hotel, city: out } = calendar[today]
  const town = cityOf(out ?? city.id)
  const map = mapOf(town.id)
  const goBack = (leg: Leg, then = '') =>
    out ? `${then ? 'Then the' : 'The'} bus back to ${city.name}: ${describeLeg(leg)} to ${hotel!.name}.` : `${then ? 'Then back' : 'Back'} to ${hotel!.name}${then ? ',' : ':'} ${describeLeg(leg)}.`
  const { progress: last } = part
  const saved = last && [...last.done, last.from ?? ids[0]].every((id) => !id || isPlace(id)) ? last : null
  const setSaved = (progress: Progress | null) => changePart(trip, part, { progress })
  const setDismissed = (dismissed: string[]) => changePart(trip, part, { dismissed })
  const progress = saved?.date === date ? saved : assumeProgress(date, ids, calendar[today], now)
  const wet = (day: string) => new Set(forecast?.wet[day])
  const situation = { days, dates: dayDates, calendar, today, now, progress, wet }
  const stops = remainingStops(situation)
  const [current, following] = stops
  const isThere = !!current && now >= current.arrive
  const suggestion = suggest(situation)
  const question = suggestion && !dismissed.includes(suggestion.key) ? suggestion : undefined
  const rain = describeRain(wet(date), now)

  const done = ids.filter((id) => progress.done.includes(id))
  const onMap = [...schedule(done, calendar[today]), ...stops]
  const walkTo = Math.min(done.length + (isThere ? 1 : 0), onMap.length - 1)
  const before = progress.done.at(-1)
  const standing = isThere ? current.place.id : (lastPlace(progress) ?? (hotel ? HOTEL : current?.place.id))
  const here = position ?? (hotel && standing === HOTEL ? toPoint(map, hotel.at) : standing && pointOf(standing))
  const lastStop = isThere ? current.place.id : (before ?? ids.at(-1))
  const back = hotel && lastStop && !following ? legBetween(lastStop, HOTEL, hotel) : undefined
  const goingHome = current ? undefined : back
  const { end } = calendar[today]
  // How they leave the city, until they have
  const leaves = journeyTo(trip, index + 1)?.way?.leaves ?? end
  const leaving = end !== undefined && now < leaves! ? notesFor(trip, part, date).at(-1)?.text : undefined
  const food = here ? nearbyFood(town, here, calendar[today].weekday!, now, ids, calendar[today].month) : []
  const tomorrow = days[today + 1]?.length ? schedule(days[today + 1], calendar[today + 1])[0] : undefined

  const tickets = (trip.bookings ?? []).filter((booking) => booking.date === date).toSorted((a, b) => (a.time ?? 0) - (b.time ?? 0))

  const locate = () => {
    setPositionNote('Looking for you')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = toPoint(map, [coords.latitude, coords.longitude])
        const isInCity = point.every((value, axis) => value >= 0 && value <= map.size[axis])
        setPosition(isInCity ? point : undefined)
        setPositionNote(isInCity ? '' : 'You’re outside the area of this map.')
      },
      () => setPositionNote('Your phone didn’t share its position.'),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  }

  return (
    <main className="plan today">
      <header className="now">
        <p>
          {weekday(date)} · {clock(now)}
        </p>
        {offline && <p role="status">Saved offline</p>}
      </header>
      <section className="next">
        {current ? (
          <>
            <p className="next-label">
              {isThere ? 'Now' : 'Next stop'}
              <span>
                {isThere
                  ? `until about ${clock(Math.max(now, current.leave))}`
                  : position
                    ? `about ${roughMinutes(position, pointOf(current.place.id))} min walk`
                    : current.leg
                      ? describeLeg(current.leg)
                      : `at ${clock(current.arrive)}`}
              </span>
            </p>
            <h1>{current.place.name}</h1>
            {current.closed && <p className="closed">It’s closed at this time.</p>}
            {part.details?.[current.place.id]?.note && <p className="own-note">{part.details[current.place.id].note}</p>}
            {current.late && !current.closed && <p className="closed">There’s no time for it before you leave.</p>}
            {isThere ? (
              following?.leg ? (
                <p>
                  Then {following.place.name}, {describeLeg(following.leg)}. {describeStreets(following.leg)}
                </p>
              ) : (
                back && (
                  <p>
                    {goBack(back, 'then')} {describeStreets(back)}
                  </p>
                )
              )
            ) : (
              <p>{current.leg && describeStreets(current.leg)}</p>
            )}
            {isThere && (
              <button
                className="button"
                onClick={() => {
                  setSaved({ date, done: [...progress.done, current.place.id], at: now })
                  setChanged(undefined)
                }}
              >
                {following ? 'Done, next stop' : 'Done for today'}
              </button>
            )}
            <p className="moves">
              {!isThere && !current.place.anywhere && (
                <a className="quiet" href={directionsTo(current.place.at)} target="_blank" rel="noreferrer">
                  Open in Google Maps
                </a>
              )}
              {before && (
                <button className="quiet" onClick={() => setSaved(stepBack(progress, ids, calendar[today]))}>
                  Still at {nameOf(before)}
                </button>
              )}
            </p>
          </>
        ) : (
          <>
            <h1 className="off">{ids.length ? 'That’s all for today' : 'Nothing planned today'}</h1>
            {back && (
              <p>
                {goBack(back)} {describeStreets(back)}
              </p>
            )}
            {tomorrow && (
              <p>
                Tomorrow’s first stop is {tomorrow.place.name}, at {clock(tomorrow.arrive)}.
              </p>
            )}
            {before && (
              <button className="quiet" onClick={() => setSaved(stepBack(progress, ids, calendar[today]))}>
                Still at {nameOf(before)}
              </button>
            )}
          </>
        )}
      </section>
      <Map city={town.id} stops={onMap} walkTo={goingHome ? onMap.length : walkTo} here={position} hotel={hotel} back={goingHome} />
      <div className="day">
        {leaving && <p className="rain prose">{leaving}</p>}
        {trip.notes?.filter(({ day }) => day === date).map(({ id, text }) => (
          <p key={id} className="own-note">
            {text}
          </p>
        ))}
        {tickets.length > 0 && (
          <ul className="rows" aria-label="Tickets and bookings for today">
            {tickets.map(({ id, name, time }) => (
              <li key={id}>
                <a href={`#booking/${id}`}>
                  {name}
                  <span>{time === undefined ? 'Open' : clock(time)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <div role="status">
          {changed && (
            <section className="suggestion changed">
              <p className="prose">{changed.text}</p>
              <button
                className="quiet"
                onClick={() => {
                  setDays(changed.days)
                  setSaved(changed.progress)
                  setChanged(undefined)
                }}
              >
                Undo
              </button>
            </section>
          )}
          {question ? (
            <section className="suggestion">
              <p className="prose">{question.text}</p>
              <div>
                <button
                  className="button"
                  onClick={() => {
                    setChanged({ text: question.done, days, progress: saved })
                    setDismissed([...dismissed, question.key])
                    setDays(question.days)
                    if (question.progress) setSaved(question.progress)
                  }}
                >
                  Change the plan
                </button>
                <button className="button plain" onClick={() => setDismissed([...dismissed, question.key])}>
                  Keep it
                </button>
              </div>
            </section>
          ) : (
            rain && !changed && <p className="rain prose">{rain}</p>
          )}
        </div>
        {food.length > 0 && (
          <section className="nearby">
            <h2>Nearby</h2>
            <ul>
              {food.map(({ place, minutes, closes }) => (
                <li key={place.id}>
                  <a href={directionsTo(place.at)} target="_blank" rel="noreferrer">
                    {place.name}
                  </a>
                  <span>about {minutes} min walk</span>
                  <p className="prose">{place.why}</p>
                  <p className="note">{closes < 24 * 60 || !city.town ? `Open until ${clock(closes)}` : place.open ? `Open ${place.open}` : 'Check if it’s open'}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {stops.length > 1 && (
          <section>
            <h2 className="later">Later today</h2>
            <ol className="timeline">
              {stops.slice(1).map((stop) => (
                <li className="stop" key={stop.place.id}>
                  <span className="time">{clock(stop.arrive)}</span>
                  <h3>{stop.place.name}</h3>
                  {stop.closed && <p className="detail closed">Closed at this time.</p>}
                </li>
              ))}
            </ol>
          </section>
        )}
        <DayOuts trip={trip} part={part} today={date} />
        <footer className="plan-foot">
          <a className="quiet" href={addressOf(trip, '#plan', part.city)}>
            See the whole plan
          </a>
          <a className="quiet" href="#trips">
            Your trips
          </a>
          {'geolocation' in navigator && (
            <button className="quiet" onClick={locate}>
              Show where I am
            </button>
          )}
          {positionNote && <p role="status">{positionNote}</p>}
          {forecast && (
            <p>
              Forecast from <a href="https://www.met.no/en">MET Norway</a>, saved at{' '}
              {new Date(forecast.fetched).toLocaleTimeString('en-GB', {
                timeZone: city.zone,
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
        </footer>
      </div>
    </main>
  )
}

const describeStreets = ({ streets }: Leg) => streets.length > 0 && `Via ${new Intl.ListFormat('en-GB').format(streets)}.`

const directionsTo = ([lat, lon]: [number, number]) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`

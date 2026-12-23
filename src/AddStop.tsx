import { useRef, useState, type FormEvent } from 'react'
import { addressOf, problem } from './account.ts'
import { cityOf, learn } from './cities/index.ts'
import { dayName, fromField } from './dates.ts'
import { findHotel, type Found } from './hotel.ts'
import { putIn } from './plan.ts'
import { MAX_KEPT, MAX_NOTE, type Part, type Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'

const LENGTHS = [[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours'], [480, '8 hours']] as const

/** A stop of one's own on one day, such as lunch with a friend. An address is optional. */
export default function AddStop({ trip, part, startDay }: { trip: Trip; part: Part; startDay: number }) {
  const { kept, days, calendar, setDays } = usePlan(trip, part)
  const [day, setDay] = useState(Math.max(0, Math.min(startDay, days.length - 1)))
  // On a day out, it's in that town
  const city = cityOf(calendar[day].city ?? part.city)
  const [text, setText] = useState('')
  const [found, setFound] = useState<Found[]>()
  const [chosen, setChosen] = useState<Found>()
  const [error, setError] = useState('')
  // A second tap before the next screen shows would save it twice
  const isSaved = useRef(false)
  const [isBusy, setBusy] = useState(false)
  const isFull = kept.length >= MAX_KEPT

  const search = async () => {
    if (!text.trim()) return
    setBusy(true)
    setError('')
    await findHotel(city, text.trim()).then(setFound, (status) => setError(problem(status, 'The search didn’t work. Try again in a moment.')))
    setBusy(false)
  }
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const [name, note, time] = [String(data.get('name')).trim(), String(data.get('note')).trim(), fromField(data.get('time'))]
    if (!name) return
    // An address that was typed but never looked up would be lost without a word
    if (text.trim() && !chosen) return setError('Search for the address and choose one, or leave it empty.')
    if (isSaved.current) return
    isSaved.current = true
    const id = `${city.id}-${crypto.randomUUID().slice(0, 13)}`
    learn(city.id, undefined, [{ id, name, kind: 'Do', at: chosen?.at ?? city.at, why: '', stay: Number(data.get('stay')), own: true, ...(!chosen && { anywhere: true }) }])
    const today = { ...calendar[day], ...(time !== undefined && { times: { ...calendar[day].times, [id]: time } }) }
    const detail = { ...(time !== undefined && { time }), ...(note && { note }) }
    setDays(days.with(day, putIn(days[day], id, today)), { kept: [...kept, id], details: { ...part.details, ...((time !== undefined || note) && { [id]: detail }) } })
    location.hash = addressOf(trip, '#plan', city.id, day + 1)
  }

  return (
    <main className="settings add">
      <a className="back" href={addressOf(trip, '#plan', city.id, day + 1)}>
        {dayName(part.dates, day)}
      </a>
      <h1>Add a stop</h1>
      <form onSubmit={add}>
        <label className="field">
          What is it?
          <input name="name" required maxLength={100} autoComplete="off" placeholder="Lunch with Petra" />
        </label>
        <label className="field">
          Day
          <select value={day} onChange={(event) => {
              const next = Number(event.target.value)
              // An address in another town doesn't belong to that day
              if (calendar[next].city !== calendar[day].city) {
                setChosen(undefined)
                setFound(undefined)
              }
              setDay(next)
            }}>
            {days.map((_, i) => (
              <option key={i} value={i} disabled={!calendar[i].stops}>
                {dayName(part.dates, i)}
              </option>
            ))}
          </select>
        </label>
        <div className="date-fields">
          <label>
            Time (optional)
            <input type="time" name="time" />
          </label>
          <label>
            How long
            <select name="stay" defaultValue={60}>
              {LENGTHS.map(([minutes, label]) => (
                <option key={minutes} value={minutes}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {chosen ? (
          <div className="chosen">
            <p>
              {chosen.name}
              {chosen.address && `, ${chosen.address}`}
            </p>
            <button type="button" className="quiet" onClick={() => setChosen(undefined)}>
              Change
            </button>
          </div>
        ) : (
          <>
            <label className="field">
              Where? (optional)
              <input
                type="search"
                value={text}
                maxLength={200}
                autoComplete="off"
                placeholder="Name or address"
                onChange={(event) => {
                  setText(event.target.value)
                  setFound(undefined)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  void search()
                }}
              />
            </label>
            <button type="button" className="quiet" disabled={isBusy} onClick={() => void search()}>
              Search
            </button>
            <div role="status">
              {found?.length === 0 && <p className="note">Nothing found in {city.name}. Try the street and number, without the name.</p>}
            </div>
            <ul className="swaps">
              {found?.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setChosen(place)
                      setError('')
                    }}
                  >
                    {place.name}
                    <span>{place.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <label className="field">
          Note (optional)
          <textarea name="note" rows={2} maxLength={MAX_NOTE} />
        </label>
        <p className="error" role="alert">
          {isFull ? `A city has room for ${MAX_KEPT} places. Take one out first.` : error}
        </p>
        <button className="button ink" disabled={isFull}>
          Add it
        </button>
      </form>
      <p className="small">
        Without an address it isn’t on the map, and the walks go on from the stop before. Search by{' '}
        <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
      </p>
    </main>
  )
}

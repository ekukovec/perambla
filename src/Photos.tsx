import { useEffect, useRef, useState } from 'react'
import { addressOf, nameOf, problem, put, saveTrip, syncNow, takeOut, titleOfTrip, useAccount } from './account.ts'
import { cityOf, placeOf } from './cities/index.ts'
import { clock, dayName, formatDate, formatRange, hasDates, lengthInWords, monthOf } from './dates.ts'
import { prepare, upload, urlOf } from './files.ts'
import { Map } from './Map.tsx'
import { coverOf, isAway, matchShot, readShot, sortPhotos } from './photos.ts'
import { walkingMinutes } from './plan.ts'
import { RouteMap } from './RouteMap.tsx'
import { MAX_THINGS, datesOf, type Part, type Photo, type Trip } from './trips.ts'
import { useAllPlans } from './usePlan.ts'

/** Pixels on the longer side. Enough for a large screen and for a film */
const SIZE = 1920

const nameOfSpot = ({ place }: Photo, { city }: Part) => (place && placeOf(place)?.name) || cityOf(city).name
/** 'Fri 14, 10:15', or with the whole date when it wasn't on the trip */
const taken = (photo: Photo, parts: Part[]) => {
  const { date, time } = photo
  const day = date && (isAway(photo, parts) ? formatDate(date) : dayName({ start: date, end: date }, 0, 'short'))
  return [day, day && time !== undefined && clock(time)].filter(Boolean).join(', ')
}
const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

/** The trip to look back on: its route, and the photos in the order they were taken. */
export function Photos({ trip }: { trip: Trip }) {
  const { parts, photos = [] } = trip
  const { plans, calendars } = useAllPlans(trip)
  const dates = datesOf(trip)
  const sorted = sortPhotos(photos, parts, plans)
  const stops = plans.flat(2)
  const places = new Set(stops.map(({ place }) => place.id)).size
  // The planner counts minutes, at 75 metres each
  const km = Math.round((plans.flatMap((days, p) => days.map((day, i) => walkingMinutes(day, calendars[p][i]))).reduce((a, b) => a + b, 0) * 75) / 1000)
  const about = [formatRange(dates), places > 0 && count(places, 'place', 'places'), km > 0 && `${km} km on foot`]
  const first = photos.length > 3 ? coverOf(sorted, parts) : undefined
  return (
    <main className="story" data-city={parts[0].city}>
      <div className="story-head">
        <a className="back" href={addressOf(trip)}>
          {titleOfTrip(trip)}
        </a>
        {first && <img src={urlOf(first)} alt="" style={{ aspectRatio: Math.max(first.shape, 1.3) }} />}
        <h1>
          {titleOfTrip(trip)}, {lengthInWords(dates).toLowerCase()}
          {hasDates(dates) && ` in ${monthOf(dates.start)}`}
        </h1>
        <p className="note">{about.filter(Boolean).join(', ')}</p>
        {sorted.flat().length >= 3 && (
          <a className="button" href="#film">
            Watch your trip film
          </a>
        )}
        <AddPhotos trip={trip} match={(shot) => matchShot(shot, parts, plans)} />
      </div>
      {parts.length > 1 ? <RouteMap parts={parts} /> : <Map city={parts[0].city} stops={plans[0].filter((_, i) => !calendars[0][i].city).flat()} hotel={parts[0].hotel} />}
      <div className="story-photos">
        {parts.map((part, i) =>
          sorted[i].length ? (
            <section key={part.id} aria-label={cityOf(part.city).name}>
              {parts.length > 1 && <h2>{cityOf(part.city).name}</h2>}
              <ul>
                {sorted[i].map((photo) => (
                  <li key={photo.id}>
                    <a href={`#photo/${photo.id}`}>
                      {/* ponytail: the whole photo, also where it's shown small. Make smaller copies if that's ever too slow */}
                      <img className={photo.shape > 1 ? 'wide' : undefined} src={urlOf(photo)} alt="" loading="lazy" style={{ aspectRatio: photo.shape }} />
                      {nameOfSpot(photo, part)}
                      <span>{taken(photo, parts)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
      </div>
    </main>
  )
}

/** Takes many photos at once and sends them one after the other. */
function AddPhotos({ trip, match }: { trip: Trip; match: (shot: ReturnType<typeof readShot>) => Pick<Photo, 'part' | 'place'> }) {
  const { user } = useAccount()
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const [left, setLeft] = useState<File[]>([])
  const isOpen = useRef(false)
  useEffect(() => {
    isOpen.current = true
    return () => void (isOpen.current = false)
  }, [])
  const room = MAX_THINGS.photos - (trip.photos?.length ?? 0)

  const add = async (chosen: File[]) => {
    const files = chosen.slice(0, room)
    let unread = 0
    let done = 0
    setMessage('')
    setLeft([])
    setProgress(`Adding 1 of ${files.length}. Keep this page open.`)
    try {
      // The trip has to be on the server before its files
      if (!trip.updated || trip.unsaved) saveTrip(trip)
      await syncNow()
      for (; done < files.length; done++) {
        setProgress(`Adding ${done + 1} of ${files.length}. Keep this page open.`)
        try {
          // The picker only offers photos, but a file can also be dragged here or shared from elsewhere
          if (files[done].type && !files[done].type.startsWith('image/')) throw 415
          const { date, time, at } = readShot(await files[done].arrayBuffer())
          const { body, shape } = await prepare(files[done], SIZE)
          const { id } = await upload(trip, body)
          // ponytail: a photo that was on its way when someone left this page stays on the server until the trip is deleted
          if (!isOpen.current) return
          put(trip, 'photos', { id, ...match({ date, time, at }), ...(date && { date, time }), shape, ...(user && { by: user.id }) })
        } catch (status) {
          if (status !== 415 && status !== 413) throw status
          unread++
        }
      }
      const notes = [
        unread > 0 && `We can’t read ${count(unread, 'photo', 'photos')}. Try saving ${unread === 1 ? 'it' : 'them'} as JPEG first.`,
        chosen.length > files.length && `A trip has room for ${MAX_THINGS.photos} photos, so ${chosen.length - files.length} didn’t fit.`,
      ]
      setMessage(notes.filter(Boolean).join(' '))
    } catch (status) {
      setLeft(files.slice(done))
      setMessage(status === 507 ? 'There’s no room for more photos. Delete some old ones first.' : problem(status, 'The photo wasn’t saved. Try again in a moment.'))
    }
    setProgress('')
  }

  return (
    <div className="add-photos">
      {!trip.photos?.length && <p className="prose">Choose the photos from your trip, all at once if you like. Each one goes to the place where you took it.</p>}
      <p role="status">{progress}</p>
      <p className="error" role="alert">
        {message}
      </p>
      {!progress && left.length > 0 && (
        <button className="button ink" onClick={() => void add(left)}>
          Add the {left.length === 1 ? 'last one' : `other ${left.length}`}
        </button>
      )}
      {!progress && !left.length && room > 0 && (
        <label className="button ink">
          Add photos
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              event.target.value = ''
              if (files.length) void add(files)
            }}
          />
        </label>
      )}
      {!progress && room <= 0 && <p className="note">There’s no room for more than {MAX_THINGS.photos} photos. Delete one first.</p>}
      <p className="small">Everyone on the trip can see them. Where you took a photo only helps us find its place. We don’t save it.</p>
    </div>
  )
}

/** One photo, large, to look at or to put somewhere else. */
export function PhotoPage({ trip, id }: { trip: Trip; id: string }) {
  const { parts } = trip
  const { plans } = useAllPlans(trip)
  const photos = sortPhotos(trip.photos ?? [], parts, plans).flat()
  const index = photos.findIndex((photo) => photo.id === id)
  // Someone else may have deleted it. After deleting it here, the next one is already on its way
  useEffect(() => {
    if (index < 0 && location.hash === `#photo/${id}`) location.replace('#photos')
  }, [index, id])
  if (index < 0) return null
  const photo = photos[index]
  const home = parts.find((part) => part.id === photo.part) ?? parts[0]
  const [before, after] = [photos[index - 1], photos[index + 1]]
  const by = photo.by && trip.group && nameOf(trip, photo.by)
  const name = nameOfSpot(photo, home)
  const options = (part: Part) => {
    const ids = part === home && photo.place && !part.kept.includes(photo.place) ? [photo.place, ...part.kept] : part.kept
    return [
      <option key="" value={`${part.id} `}>
        Somewhere in {cityOf(part.city).name}
      </option>,
      ...ids.map((id) => placeOf(id) && (
        <option key={id} value={`${part.id} ${id}`}>
          {placeOf(id)!.name}
        </option>
      )),
    ]
  }
  return (
    <main className="settings one-photo">
      <a className="back" href="#photos">
        Photos
      </a>
      <h1>{name}</h1>
      <p className="note">{[taken(photo, parts), by && `added by ${by === 'You' ? 'you' : by}`].filter(Boolean).join(', ')}</p>
      <img key={id} src={urlOf(photo)} alt={`Photo ${index + 1} of ${photos.length}, ${name}`} style={{ aspectRatio: photo.shape }} />
      <p className="actions">
        {before && (
          <a className="quiet" href={`#photo/${before.id}`}>
            Previous
          </a>
        )}
        {after && (
          <a className="quiet" href={`#photo/${after.id}`}>
            Next
          </a>
        )}
        <button
          className="quiet"
          onClick={() => {
            if (!confirm(trip.group ? 'Delete this photo? It’s gone for everyone on the trip.' : 'Delete this photo?')) return
            takeOut(trip, 'photos', id)
            location.replace(after || before ? `#photo/${(after ?? before).id}` : '#photos')
          }}
        >
          Delete
        </button>
      </p>
      <label className="field">
        Where is it?
        <select
          value={`${home.id} ${photo.place ?? ''}`}
          onChange={(event) => {
            const [part, place] = event.target.value.split(' ')
            const { date, time, shape, by } = photo
            put(trip, 'photos', { id, part, ...(place && { place }), ...(date && { date }), ...(time !== undefined && { time }), shape, ...(by && { by }) })
          }}
        >
          {parts.length === 1 ? options(home) : parts.map((part) => (
            <optgroup key={part.id} label={cityOf(part.city).name}>
              {options(part)}
            </optgroup>
          ))}
        </select>
      </label>
    </main>
  )
}

import { useEffect, useRef, useState } from 'react'
import { addressOf, nameOf, openPart, problem, publishable, publishLabel, put, readOwnPlans, saveTrip, syncNow, takeOut, titleOfTrip, useAccount, useIsOnline } from './account.ts'
import { Ask } from './Ask.tsx'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf, placeOf } from './cities/index.ts'
import { clock, dayName, formatDate, formatRange } from './dates.ts'
import { prepare, upload, urlOf } from './files.ts'
import { Map } from './Map.tsx'
import { coverOf, isAway, matchShot, readShot, sortPhotos } from './photos.ts'
import { walkingMinutes } from './plan.ts'
import { RouteMap } from './RouteMap.tsx'
import { TripTitle } from './Tabs.tsx'
import { MAX_THINGS, datesOf, type Part, type Photo, type Published, type Trip } from './trips.ts'
import { useAllPlans } from './usePlan.ts'
import { useQuestion } from './useQuestion.ts'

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
  // The maker's plan of each city they can put online. Without a connection the links offer to put them online
  const mine = publishable(trip)
  const ids = mine.map(({ id }) => id).join(' ')
  const [own, setOwn] = useState<(Published | undefined)[]>([])
  useEffect(() => void readOwnPlans(trip.id, ids.split(' ').filter(Boolean)).then(setOwn, () => {}), [trip.id, ids])
  return (
    <main className="story" data-city={parts[0].city}>
      <div className="story-head">
        <a className="back" href={addressOf(trip)}>
          {titleOfTrip(trip)}
        </a>
        {/* Until there are enough of their own, the town's photo */}
        {first ? <img src={urlOf(first)} alt="" style={{ aspectRatio: Math.max(first.shape, 1.3) }} /> : <CityPhoto city={cityOf(parts[0].city)} isSmall />}
        <h1>
          <TripTitle trip={trip} />
        </h1>
        <p className="note">{about.filter(Boolean).join(', ')}</p>
        {!photos.length && <p className="prose">Your photos go here, placed where you took them.</p>}
        <AddPhotos trip={trip} hasFilm={sorted.flat().length >= 3} match={(shot) => matchShot(shot, parts, plans)} />
        {mine.length > 0 && (
          <ul className="publish-links">
            {mine.map((part, i) => (
              <li key={part.id}>
                <a className="quiet" href="#publish" onClick={() => openPart(part.id)}>
                  {publishLabel(trip, part, !!own[i]?.isOnline)}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {parts.length > 1 ? <RouteMap parts={parts} /> : <Map city={parts[0].city} stops={plans[0].filter((_, i) => !calendars[0][i].city).flat()} hotel={parts[0].hotel} />}
      <div className="story-photos">
        {parts.map((part, i) =>
          sorted[i].length ? (
            <section key={part.id} aria-label={cityOf(part.city).name} data-city={part.city}>
              {parts.length > 1 && <h2>{cityOf(part.city).name}</h2>}
              <ul>
                {sorted[i].map((photo, n) => (
                  <li key={photo.id}>
                    <a href={`#photo/${photo.id}`}>
                      {/* ponytail: the whole photo, also where it's shown small. Make smaller copies if that's ever too slow */}
                      <img className={photo.shape > 1 ? 'wide' : undefined} src={urlOf(photo)} alt="" loading="lazy" style={{ aspectRatio: photo.shape }} />
                      <b className="hidden">Photo {n + 1}, </b>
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
      <p className="small privacy">Everyone on the trip can see them. Where you took a photo only helps us find its place. We don’t save it.</p>
    </main>
  )
}

/** Takes many photos at once and sends them one after the other. */
function AddPhotos({ trip, hasFilm, match }: { trip: Trip; hasFilm: boolean; match: (shot: ReturnType<typeof readShot>) => Pick<Photo, 'part' | 'place'> }) {
  const { user } = useAccount()
  const isOnline = useIsOnline()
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
      <p className="actions">
        {/* The film is what the photos are for; until there is one, adding them is */}
        {hasFilm && (
          <a className="button" href="#film">
            Watch your trip film
          </a>
        )}
        {!progress && left.length > 0 && (
          <button type="button" className={hasFilm ? 'quiet' : 'button'} disabled={!isOnline} onClick={() => void add(left)}>
            Add the {left.length === 1 ? 'last one' : `other ${left.length}`}
          </button>
        )}
        {!progress && !left.length && room > 0 && (
          <label className={hasFilm ? 'quiet' : 'button'}>
            {hasFilm ? 'Add more photos' : 'Add photos'}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={!isOnline}
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                event.target.value = ''
                if (files.length) void add(files)
              }}
            />
          </label>
        )}
      </p>
      <p role="status">{progress}</p>
      <p className="error" role="alert">
        {message}
      </p>
      {!progress && room > 0 && !isOnline && <p className="note">Adding photos needs a connection.</p>}
      {!progress && room <= 0 && <p className="note">There’s no room for more than {MAX_THINGS.photos} photos. Delete one first.</p>}
    </div>
  )
}

/** One photo, large, to look at or to put somewhere else. */
export function PhotoPage({ trip, id }: { trip: Trip; id: string }) {
  const { parts } = trip
  const { plans } = useAllPlans(trip)
  const photos = sortPhotos(trip.photos ?? [], parts, plans).flat()
  const index = photos.findIndex((photo) => photo.id === id)
  const [asking, ask, close] = useQuestion<'delete'>()
  // The photo is gone before the next one opens, so the focus goes back to Delete once it has
  const isDeleted = useRef(false)
  useEffect(() => {
    if (isDeleted.current) document.getElementById('delete')?.focus()
    isDeleted.current = false
  }, [id])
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
      {asking ? (
        <Ask
          question={trip.group ? 'Delete this photo? It’s gone for everyone on the trip.' : 'Delete this photo?'}
          yes="Delete"
          no="Keep it"
          onYes={() => {
            isDeleted.current = true
            takeOut(trip, 'photos', id)
            close('delete')
            location.replace(after || before ? `#photo/${(after ?? before).id}` : '#photos')
          }}
          onNo={() => close('delete')}
        />
      ) : (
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
          <button id="delete" type="button" className="quiet" onClick={() => ask('delete')}>
            Delete
          </button>
        </p>
      )}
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

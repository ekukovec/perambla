import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { changePart, problem, titleOfTrip } from './account.ts'
import { cityOf, cityWith, guideOf, isPlace, learn, placeOf } from './cities/index.ts'
import { addDays, countDays, dayName, hasDates } from './dates.ts'
import { findHotel, type Found } from './hotel.ts'
import { areaAt, isOnMap, loadStreets, mapOf, namesIn, pointOf, toPoint } from './maps.ts'
import { describeSeason, isInSeason, kinds, type City, type Guide, type Kind, type Place } from './places.ts'
import { findPictures, guessVisit, suggestPlaces, type Picture, type Suggestion } from './suggestions.ts'
import { Checked } from './StopSheet.tsx'
import { simple } from './towns.ts'
import { styleOf, travel } from './travel.ts'
import { MAX_KEPT, type Part, type Point, type Trip } from './trips.ts'
import { addDayOut, daysOut, freeDays, hop, nearbyGuides, takeOutDay, waiting } from './way.ts'

type Props = { trip: Trip; part: Part; isVisitor: boolean }
type Filter = Kind | 'All'

function areaOf(place: Place) {
  if (place.anywhere) return 'Your own stop'
  const area = place.area || areaAt(cityWith(place.id).id, pointOf(place.id))
  // A suggestion called 'Old Town' in the old town
  return simple(area) === simple(place.name) ? '' : area
}
const describe = (place: Place) => [place.kind, areaOf(place)].filter(Boolean).join(' · ')

/** What's in a city, as a list and on the map: our guide if there is one, then what others wrote about and whatever was added. */
export default function Places({ trip, part, isVisitor }: Props) {
  const city = cityOf(part.city)
  const kept = part.kept.filter(isPlace)
  const [filter, setFilter] = useState<Filter>('All')
  const [text, setText] = useState('')
  const [selected, setSelected] = useState<string>()
  const [isMap, setMap] = useState(false)
  // The map takes the list's place on a phone. The list comes back where it was
  const listAt = useRef<number>(undefined)
  const switchView = () => {
    if (!isMap) listAt.current = scrollY
    setMap(!isMap)
  }
  useLayoutEffect(() => {
    if (listAt.current !== undefined) scrollTo(0, isMap ? 0 : listAt.current)
  }, [isMap])
  const [suggestions, setSuggestions] = useState<Suggestion[]>()
  const [pictures, setPictures] = useState<Record<string, Picture>>({})
  const [failed, setFailed] = useState('')
  const [, setStreets] = useState(false)
  const getStreets = () => void loadStreets(city.id).then(() => setStreets(true))
  useEffect(() => {
    let isOpen = true
    suggestPlaces(city.id).then(
      (found) => isOpen && setSuggestions(found),
      () => isOpen && setFailed(navigator.onLine ? 'The suggestions didn’t load. Try again in a moment.' : 'You’re offline, so there are no suggestions now.'),
    )
    findPictures(city.id).then((found) => isOpen && setPictures(found), () => {})
    // Our guides come with their own map
    if (city.town) void loadStreets(city.id).then(() => isOpen && setStreets(true))
    return () => void (isOpen = false)
  }, [city])

  // The first Keep makes an unsaved trip, for visitors too
  const onToggle = (id: string) => changePart(trip, part, { kept: kept.includes(id) ? kept.filter((other) => other !== id) : [...kept, id] })
  const keepButton = (place: Place) => <Keep place={place} isKept={kept.includes(place.id)} isFull={kept.length >= MAX_KEPT} onToggle={onToggle} />

  const wanted = simple(text)
  const isShown = (place: Place) => (filter === 'All' || place.kind === filter) && (!wanted || simple(place.name).includes(wanted))
  const ours = city.town ? [] : city.places
  // Each in its own town: what was added on a day out is listed with it
  const isIn = (id: string, town: string) => isPlace(id) && cityWith(id).id === town
  const added = (part.added ?? []).map(({ id }) => id).filter((id) => !suggestions?.some((other) => other.id === id) && (!isPlace(id) || isIn(id, city.id)))
  const others = [...added, ...(suggestions ?? []).map(({ id }) => id)].flatMap((id) => placeOf(id) ?? [])
  const onMap = wanted.length > 1 ? findNames(city, wanted, [...ours, ...others]) : []
  const guide = ours.filter(isShown)
  const more = [...others, ...onMap].filter(isShown)
  const chosen = selected ? placeOf(selected) : undefined
  const isOurTrip = trip.updated > 0
  // Not those of a day out that doesn't fit now, as they aren't on this screen
  const shown = kept.length - waiting(trip, part).length
  const months = hasDates(part.dates) ? Array.from({ length: countDays(part.dates) }, (_, i) => Number(addDays(part.dates.start, i).slice(5, 7))) : []
  const isShut = (place: Place, on = months) => on.length > 0 && on.every((month) => !isInSeason(place, month))
  /** One of our guide's places. `on` are the months it can be planned in, if the trip has dates */
  const card = (place: Place, on = months) => (
    <article key={place.id} className="card">
      {place.photo && <img src={`/photos/${place.photo.file}`} alt={place.photo.alt} loading="lazy" style={{ objectPosition: place.photo.focus }} />}
      <div>
        <h3>{place.name}</h3>
        <p className="area">{place.area}</p>
        <p className="prose">{place.why}</p>
        {place.months && <p className="season">{isShut(place, on) ? `Closed on your dates. ${describeSeason(place.months)}.` : describeSeason(place.months)}</p>}
        <Checked place={place} />
      </div>
      {keepButton(place)}
    </article>
  )

  /** A place someone else wrote about, or one that was added */
  const row = (place: Place) => (
    <li key={place.id}>
      <Thumb src={pictures[place.id]?.src} />
      <details>
        <summary>
          <b>{place.name}</b>
          <small>{describe(place)}</small>
        </summary>
        {place.why && <p className="prose">{place.why}</p>}
        {place.open && <p className="note">Open {place.open}</p>}
      </details>
      {keepButton(place)}
    </li>
  )
  const ownIn = (town: string) => (part.added ?? []).flatMap(({ id }) => (isIn(id, town) ? [placeOf(id)!] : [])).filter(isShown)

  return (
    <>
      <main className="places" data-city={city.id} data-view={isMap ? 'map' : 'list'}>
        <div className="list">
          <a className="back" href={isOurTrip ? '#trip' : `#city/${city.id}`}>
            {isOurTrip ? titleOfTrip(trip) : city.name}
          </a>
          <h1>
            Places in <span>{city.name}</span>
          </h1>
          <label className="field">
            <span className="hidden">Find a place</span>
            <input type="search" value={text} placeholder="Find a place" autoComplete="off" onFocus={getStreets} onChange={(event) => setText(event.target.value)} />
          </label>
          <div className="filters" role="group" aria-label="Filter places">
            {(['All', ...kinds] as const).map((kind) => (
              <button key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
                {kind}
              </button>
            ))}
          </div>
          {guide.length > 0 && <h2>From our guide</h2>}
          {guide.map((place) => card(place))}
          {nearbyGuides(city.id).length > 0 && <DaysOut trip={trip} part={part} isOffered={isOurTrip && !isVisitor && countDays(part.dates) > 1} />}
          {daysOut(trip, part).map(({ day, city: id }) => {
            const town = cityOf(id)
            return (
              <section key={id} data-city={id}>
                <h2>
                  <span>{town.name}</span>, a day out
                </h2>
                <p className="note">{dayName(part.dates, day)}. What you keep here is planned for that day.</p>
                {town.places.filter(isShown).map((place) => card(place, months.slice(day, day + 1)))}
                {ownIn(id).length > 0 && <ul>{ownIn(id).map(row)}</ul>}
              </section>
            )
          })}
          {guide.length > 0 && more.length > 0 && <h2>More places</h2>}
          <ul>
            {more.map(row)}
          </ul>
          <p className="note" role="status">
            {failed || (!suggestions ? `Looking for ${city.town ? '' : 'more '}places in ${city.name}` : !guide.length && !more.length && 'Nothing found.')}
          </p>
          {!isVisitor && (
            <p className="missing">
              Missing something?{' '}
              <a className="quiet" href="#add">
                Add a place yourself
              </a>
            </p>
          )}
          <Credits city={city} isSuggesting={!!suggestions?.length} pictures={Object.values(pictures)} />
        </div>
        <div className="side">
          <PlaceMap city={city} places={[...guide, ...more]} kept={kept} selected={chosen?.id} onSelect={setSelected} />
          {chosen && (
            <div className="selected">
              <Thumb src={chosen.photo ? `/photos/${chosen.photo.file}` : pictures[chosen.id]?.src} />
              <p>
                <b>{chosen.name}</b>
                <small>{describe(chosen)}</small>
              </p>
              {keepButton(chosen)}
            </div>
          )}
        </div>
        <button className="switch" onClick={switchView}>
          {isMap ? 'List' : 'Map'}
        </button>
      </main>
      <footer className="bar">
        <span aria-live="polite">
          {shown === 0 ? 'Keep the places you like' : `${shown} ${shown === 1 ? 'place' : 'places'} kept`}
          {trip.unsaved && shown === 1 && <span className="hidden">. {city.name} is now an unsaved trip. Save it to keep it.</span>}
        </span>
        {shown > 0 && (
          <a className="button" href="#plan">
            Plan my days
          </a>
        )}
      </footer>
    </>
  )
}

type DaysOutProps = { trip: Trip; part: Part; isOffered: boolean }

/** The towns nearby: a day out in one of them on a real trip, or else a link to its guide */
function DaysOut({ trip, part, isOffered }: DaysOutProps) {
  const city = guideOf(part.city)!
  const [picking, setPicking] = useState<string>()
  const [status, setStatus] = useState('')
  // The day button that was tapped is gone once it's added, so the row's own button takes the focus
  const [focus, setFocus] = useState<{ id: string }>()
  useEffect(() => document.getElementById(`out-${focus?.id}-button`)?.focus(), [focus])
  const outs = daysOut(trip, part)
  const { stops } = styleOf(trip, trip.group?.travel ?? travel)
  const add = (id: string, day: number) => {
    changePart(trip, part, addDayOut(part, { day, city: id }, stops))
    setPicking(undefined)
    setStatus(`${cityOf(id).name} added to ${dayName(part.dates, day)}.`)
    setFocus({ id })
  }
  const takeOut = (id: string, day: number) => {
    const name = dayName(part.dates, day)
    if (!confirm(`Take the day out in ${cityOf(id).name} off ${name}? Its places go too.`)) return
    changePart(trip, part, takeOutDay(part, id))
    setStatus(`${name} is a day in ${city.name} again.`)
  }
  return (
    <section className="nearby" aria-labelledby="between">
      <h2 id="between">Getting between the towns</h2>
      {city.between && <p className="prose">{city.between}</p>}
      <ul>
        {nearbyGuides(city.id).map((town) => {
          const ride = `about ${hop(city.id, town.id).minutes} min by bus`
          if (!isOffered)
            return (
              <li key={town.id}>
                <a href={`#city/${town.id}`} onClick={() => sessionStorage.setItem('focus', 'heading')}>
                  {town.name}
                </a>
                <span>{ride}</span>
              </li>
            )
          const out = outs.find(({ city }) => city === town.id)
          const { free, why } = freeDays(trip, part, town.id)
          const isPicking = picking === town.id
          return (
            <li key={town.id}>
              <div>
                <b>{town.name}</b>
                <span>{ride}</span>
                {out && <p className="out">Day out on {dayName(part.dates, out.day)}</p>}
              </div>
              {(out || free.length > 0) && (
                <button
                  id={`out-${town.id}-button`}
                  className="quiet"
                  aria-label={out ? `Take out the day out in ${town.name}` : `Add a day out in ${town.name}`}
                  {...(!out && free.length > 1 && { 'aria-expanded': isPicking })}
                  onClick={() => (out ? takeOut(town.id, out.day) : free.length === 1 ? add(town.id, free[0]) : setPicking(isPicking ? undefined : town.id))}
                >
                  {out ? 'Take it out' : 'Add a day out'}
                </button>
              )}
              {!out && !free.length && <p className="note">No free day in {city.name} for this.</p>}
              {!out && isPicking && (
                <>
                  <p id={`out-${town.id}`}>Which day?</p>
                  <div className="days" role="group" aria-labelledby={`out-${town.id}`} aria-describedby={why ? `out-${town.id}-why` : undefined}>
                    {Array.from({ length: countDays(part.dates) }, (_, i) => (
                      <button key={i} aria-label={dayName(part.dates, i)} disabled={!free.includes(i)} onClick={() => add(town.id, i)}>
                        {dayName(part.dates, i, 'short')}
                      </button>
                    ))}
                  </div>
                  {why && <p id={`out-${town.id}-why`}>{why}</p>}
                </>
              )}
            </li>
          )
        })}
      </ul>
      <p className="note" role="status">
        {status}
      </p>
    </section>
  )
}

type KeepProps = { place: Place; isKept: boolean; isFull: boolean; onToggle: (id: string) => void }

const Keep = ({ place, isKept, isFull, onToggle }: KeepProps) => (
  <button className="keep" aria-pressed={isKept} aria-label={`Keep ${place.name}`} disabled={!isKept && isFull} onClick={() => onToggle(place.id)}>
    {isKept ? 'Kept' : 'Keep'}
  </button>
)

const Thumb = ({ src }: { src?: string }) => (src ? <img src={src} alt="" loading="lazy" /> : <div className="no-photo" />)

/** Names on the map that start with what was typed, or have a word that does */
function findNames(city: City, wanted: string, shown: Place[]): Place[] {
  const hits = namesIn(city.id).filter(({ name }) => ` ${simple(name)}`.includes(` ${wanted}`))
  return hits
    .sort((a, b) => a.name.length - b.name.length)
    .slice(0, 12)
    .filter(({ name }) => !shown.some((place) => simple(place.name) === simple(name)))
    .map(({ name, kind, type, at }) => {
      const id = `${city.id}-${simple(name).replace(/\s+/g, '-').slice(0, 24)}-${at.map((n) => Math.abs(Math.round(n * 1e4))).join('-')}`
      learn(city.id, undefined, [{ id, name: name.slice(0, 100), kind, at, why: '', ...guessVisit(kind, type, /bar|pub|beer|wine/.test(type)) }])
      return placeOf(id)!
    })
}

const SCALES = [9, 5, 2.5] // metres a pixel
const ROOM = 64 // pixels round the guide's places: room for their markers, and none under the zoom buttons

type MapProps = { city: City; places: Place[]; kept: string[]; selected?: string; onSelect: (id: string) => void }

/** The whole map of the city, to move around in. The browser's own scrolling does the moving. */
function PlaceMap({ city, places, kept, selected, onSelect }: MapProps) {
  const map = mapOf(city.id)
  const [zoom, setZoom] = useState(1)
  // Furthest out, as far as it takes to see all of the guide at once
  const [far, setFar] = useState(SCALES[0])
  // Never so far out that the drawing ends inside its box
  const [most, setMost] = useState(Infinity)
  const scaleAt = (zoom: number) => Math.min(zoom ? SCALES[zoom] : far, most)
  const scale = scaleAt(zoom)
  const box = useRef<HTMLDivElement>(null)
  // Until the map has a size, there's no first view yet
  const centre = useRef<Point>(undefined)
  useLayoutEffect(() => {
    const { current } = box
    if (!current) return
    const show = () => {
      const { clientWidth, clientHeight } = current
      if (!clientWidth) return
      const fills = Math.min(map.size[0] / clientWidth, map.size[1] / clientHeight)
      if (fills !== most) return setMost(fills) // then this runs again
      if (!centre.current) {
        // The first view has every place of the guide on it, as close as they fit
        const points = city.places.filter(({ layout }) => layout).map(({ id }) => pointOf(id))
        if (!points.length) points.push(toPoint(map, city.at))
        const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
        const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        centre.current = [(left + right) / 2, (top + bottom) / 2]
        if (points.length > 1) {
          const needed = Math.max((right - left) / (clientWidth - 2 * ROOM), (bottom - top) / (clientHeight - 2 * ROOM))
          const fits = SCALES.findLastIndex((one) => one >= needed)
          if (fits < 0) setFar(needed)
          // Then this runs again, at that scale
          if (fits !== zoom) return setZoom(Math.max(fits, 0))
        }
      }
      current.scrollTo(centre.current[0] / scale - clientWidth / 2, centre.current[1] / scale - clientHeight / 2)
    }
    show()
    // On a phone it has no size until it's opened
    const observer = new ResizeObserver(show)
    observer.observe(current)
    return () => observer.disconnect()
  }, [scale, zoom, city, map, most])
  const remember = () => {
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = box.current!
    if (clientWidth) centre.current = [(scrollLeft + clientWidth / 2) * scale, (scrollTop + clientHeight / 2) * scale]
  }
  const [width, height] = map.size.map((side) => side / scale)
  return (
    <div className="place-map">
      <div
        className="scroller"
        ref={box}
        onScroll={remember}
        onPointerMove={(event) => {
          // A finger scrolls by itself, a mouse doesn't
          if (event.pointerType === 'mouse' && event.buttons === 1) event.currentTarget.scrollBy(-event.movementX, -event.movementY)
        }}
      >
        <div className="drawing" style={{ width, height }}>
          <svg viewBox={`0 0 ${map.size[0]} ${map.size[1]}`} role="img" aria-label={`Map of ${city.name}`}>
            <path className="water" d={map.water} fillRule={city.town ? 'nonzero' : 'evenodd'} />
            <path className="park" d={map.parks} />
            {zoom > 0 && <path className="minor" d={map.minor} />}
            <path className="main" d={map.main} />
            {map.labels.map(([name, x, y]) => (
              <text key={name} className="label" x={x} y={y} fontSize={11 * scale} strokeWidth={4 * scale}>
                {name}
              </text>
            ))}
          </svg>
          {places.map((place) => {
            const [x, y] = pointOf(place.id)
            if (place.anywhere || !isOnMap(map, [x, y])) return null
            return (
              <button
                key={place.id}
                className={kept.includes(place.id) ? 'spot kept' : 'spot'}
                style={{ left: x / scale, top: y / scale }}
                aria-label={place.name}
                aria-pressed={selected === place.id}
                onClick={() => onSelect(place.id)}
              />
            )
          })}
        </div>
      </div>
      <div className="zoom">
        <button aria-label="Closer" disabled={zoom === SCALES.length - 1 || scaleAt(zoom + 1) === scale} onClick={() => setZoom(zoom + 1)}>
          +
        </button>
        <button aria-label="Further away" disabled={!zoom || scaleAt(zoom - 1) === scale} onClick={() => setZoom(zoom - 1)}>
          −
        </button>
      </div>
      <MapCredit city={city} />
    </div>
  )
}

/** What the licence of the map asks for */
export const MapCredit = ({ city }: { city: City }) => (
  <a className="map-credit" href="https://www.openstreetmap.org/copyright">
    {city.town && 'OpenFreeMap © OpenMapTiles '}© OpenStreetMap
  </a>
)

function Credits({ city, isSuggesting, pictures }: { city: City; isSuggesting: boolean; pictures: Picture[] }) {
  // The guide's large photo on its first page, its photo in the list of guides, then one for each place. Each once
  const all = [...('hero' in city ? [(city as Guide).hero] : []), ...(city.photo ? [city.photo] : []), ...city.places.flatMap(({ photo }) => photo ?? [])]
  const photos = all.filter((photo, i) => all.findIndex(({ source }) => source === photo.source) === i)
  return (
    <details className="credits">
      <summary>Photo and map credits</summary>
      <p>Photos are cropped and resized.</p>
      <ul>
        {photos.map((photo) => (
          <li key={photo.file}>
            <a href={photo.source}>{photo.title}</a> by {photo.author}, <a href={photo.licenceUrl}>{photo.licence}</a>
          </li>
        ))}
        {pictures.map((picture, i) => (
          <li key={i}>
            <a href={picture.source}>{picture.title}</a> by {picture.author}, {picture.licenceUrl ? <a href={picture.licenceUrl}>{picture.licence}</a> : picture.licence}
          </li>
        ))}
        {isSuggesting && (
          <li>
            {city.town ? 'Places' : 'More places'} from <a href={`https://en.wikivoyage.org/w/index.php?search=${encodeURIComponent(city.name)}`}>Wikivoyage</a>, some texts shortened,{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, and from <a href="https://www.wikidata.org">Wikidata</a>
          </li>
        )}
        <li>
          {city.town ? 'Map' : 'Place locations'} © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
          {city.town && (
            <>
              , with <a href="https://openfreemap.org">OpenFreeMap</a> and <a href="https://openmaptiles.org">OpenMapTiles</a>
            </>
          )}
        </li>
      </ul>
    </details>
  )
}

/** A place nobody suggested: found by its address, then named by whoever adds it. */
export function AddPlace({ trip, part }: { trip: Trip; part: Part }) {
  const city = cityOf(part.city)
  const [found, setFound] = useState<Found[]>()
  const [chosen, setChosen] = useState<Found>()
  const [error, setError] = useState('')
  // A second tap before the next screen shows would save it twice
  const isSaved = useRef(false)
  const [isBusy, setBusy] = useState(false)
  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = String(new FormData(event.currentTarget).get('place')).trim()
    if (!text) return
    setBusy(true)
    setError('')
    await findHotel(city, text).then(setFound, (status) => setError(problem(status, 'The search didn’t work. Try again in a moment.')))
    setBusy(false)
  }
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const [name, why, kind] = [String(data.get('name')).trim(), String(data.get('why')).trim(), data.get('kind') as Kind]
    if (!name || isSaved.current) return
    isSaved.current = true
    const id = `${city.id}-${crypto.randomUUID().slice(0, 13)}`
    learn(city.id, undefined, [{ id, name, kind, at: chosen!.at, why, own: true, ...guessVisit(kind, name) }])
    changePart(trip, part, { kept: [...part.kept, id] })
    location.hash = '#places'
  }
  return (
    <main className="settings add">
      <a className="back" href="#places">
        Places in {city.name}
      </a>
      <h1>Add a place</h1>
      {chosen ? (
        <form onSubmit={add}>
          <label className="field">
            Name
            <input name="name" required maxLength={100} defaultValue={chosen.name} />
          </label>
          <fieldset>
            <legend>What is it for?</legend>
            {kinds.map((kind, i) => (
              <label key={kind}>
                <input type="radio" name="kind" value={kind} defaultChecked={!i} />
                <span>{kind}</span>
              </label>
            ))}
          </fieldset>
          <label className="field">
            Why do you want to go? (optional)
            <textarea name="why" rows={2} maxLength={300} />
          </label>
          <button className="button" disabled={part.kept.length >= MAX_KEPT}>
            Keep it
          </button>
          <button type="button" className="quiet" onClick={() => setChosen(undefined)}>
            Choose another address
          </button>
        </form>
      ) : (
        <>
          <form onSubmit={search}>
            <label className="field">
              Name or address
              <input name="place" type="search" required maxLength={200} autoComplete="off" />
            </label>
            <button className="button ink" disabled={isBusy}>
              Search
            </button>
          </form>
          <p className="error" role="alert">
            {error}
          </p>
          <div role="status">
            {found?.length === 0 && <p className="note">Nothing found in {city.name}. Try the street and number, without the name.</p>}
          </div>
          <ul className="swaps">
            {found?.map((place) => (
              <li key={place.id}>
                <button onClick={() => setChosen(place)}>
                  {place.name}
                  <span>{place.address}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="small">
            Search by <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
          </p>
        </>
      )}
    </main>
  )
}

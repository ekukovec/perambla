import { useEffect, useMemo, useRef, useState } from 'react'
import { isMine, openPart, readPlans, titleOfTrip } from './account.ts'
import { cityOf, cityWith, isGuide, isPlace, placeOf } from './cities/index.ts'
import { LENGTH, lengthOf, scenesOf, type Scene } from './film.ts'
import { addDays, clock, dayName, formatDate, formatRange, hasDates, lengthInWords, monthOf } from './dates.ts'
import { urlOf } from './files.ts'
import { mapOf, pointOf } from './maps.ts'
import { coverOf, isAway, sortPhotos } from './photos.ts'
import { legBetween } from './plan.ts'
import { datesOf, type Part, type Photo, type Published, type Trip } from './trips.ts'
import { useAllPlans } from './usePlan.ts'

// Full HD, tall for phones. The photo above, the words below, as on the page of a book
const [W, H, TOP] = [1080, 1920, 1480]
const MARGIN = 72
const SANS = '"Schibsted Grotesk Variable", sans-serif'
const [INK, SECONDARY, WHITE] = ['#15191a', '#5c6466', '#fff']

/** Recordings that Musopen put in the public domain, from Wikimedia Commons. Credit isn't needed, but they ask for it */
const TRACKS = [
  { id: 'gymnopedie', name: 'Calm piano', credit: 'Music: Satie, Gymnopédie No. 1, from Musopen' },
  { id: 'nocturne', name: 'Warm piano', credit: 'Music: Chopin, Nocturne Op. 15 No. 1, from Musopen' },
]

type Film = {
  scenes: Scene[]
  images: Map<string, HTMLImageElement>
  parts: Part[]
  title: string
  about: string
  accents: string[]
  isStill: boolean
  /** ponytail: every film is free for now, so each has the mark. Leave it out for those who paid, once they can */
  isMarked: boolean
  credit?: string
  /** Where watchers find the maker's plans online, for the end card */
  ends: { city: string; address: string; accent: string }[]
}

/** The cities the maker can put online, as on the trip's page */
const publishable = (trip: Trip) => (isMine(trip) ? trip.parts.filter(({ town, kept }) => !town && kept.length > 0) : [])
/**
 * The maker's plans that are online, even with a change waiting, in trip order. Null if they couldn't be read.
 * ponytail: trips with more than 3 cities online show the first 3
 */
const onlineOf = (found: (Published | undefined)[] | null | undefined) => (found ?? []).filter((plan): plan is Published => !!plan?.isOnline).slice(0, 3)
const addressOf = (plan: Published) => `${location.host}/p/${plan.id.slice(0, 8)}`

/** The film of the trip: plays here, and can be saved as a video. */
export default function FilmPage({ trip }: { trip: Trip }) {
  const { parts, photos = [] } = trip
  const { plans, calendars } = useAllPlans(trip)
  const scenes = useMemo(() => {
    // ponytail: a day out stays out of the film, as its map is another town's. Add it once a film can show more than one map in a city
    const shown = photos.filter(({ part: id, date, place }) => {
      const p = parts.findIndex((part) => part.id === id)
      if (p < 0) return true
      const isOut = calendars[p].some((day, i) => day.city && date === addDays(parts[p].dates.start, i))
      return !isOut && !(place && isPlace(place) && cityWith(place).id !== parts[p].city)
    })
    const sorted = sortPhotos(shown, parts, plans)
    return scenesOf(sorted, parts, coverOf(sorted, parts))
  }, [photos, parts, plans, calendars])
  const total = lengthOf(scenes)
  const canvas = useRef<HTMLCanvasElement>(null)
  const film = useRef<Film>(null)
  const [isReady, setReady] = useState(false)
  const [state, setState] = useState<'still' | 'playing' | 'saving'>('still')
  const [status, setStatus] = useState('')
  const at = useRef(0)
  const [track, setTrack] = useState(TRACKS[0].id)
  const credit = TRACKS.find(({ id }) => id === track)?.credit
  // The maker's plan of each city they can put online, once read
  const [found, setFound] = useState<(Published | undefined)[] | null>()
  const [withAddress, setWithAddress] = useState(true)
  const mine = publishable(trip)
  const online = onlineOf(found)
  const audio = useRef<HTMLAudioElement>(null)
  // The music goes through here, to be heard and to be recorded with the film
  const sound = useRef<{ context: AudioContext; gain: GainNode; out: MediaStreamAudioDestinationNode }>(null)
  const connect = () => {
    if (!sound.current) {
      const context = new AudioContext()
      const [gain, out] = [context.createGain(), context.createMediaStreamDestination()]
      context.createMediaElementSource(audio.current!).connect(gain)
      gain.connect(context.destination)
      gain.connect(out)
      sound.current = { context, gain, out }
    }
    return sound.current
  }
  useEffect(() => () => void sound.current?.context.close(), [])
  // Each play has its own number; a new one, a pause or leaving the page stops the one before
  const playing = useRef(0)
  useEffect(() => () => void playing.current++, [])

  useEffect(() => {
    let isOpen = true
    const shown = [...new Set(scenes.flatMap(({ photo }) => (photo ? [photo] : [])))]
    const load = async (photo: Photo) => {
      const image = new Image()
      image.src = urlOf(photo)
      // One that doesn't load stays grey
      await image.decode().catch(() => {})
      return [photo.id, image] as const
    }
    const dates = datesOf(trip)
    const plans = Promise.all(publishable(trip).map((part) => readPlans({ trip: trip.id, part: part.id }).then(([plan]) => plan))).catch(() => null)
    void Promise.all([document.fonts.load(`600 64px ${SANS}`), document.fonts.load(`400 40px ${SANS}`), plans, ...shown.map(load)]).then(([, , found, ...images]) => {
      // Without photos there is no canvas
      if (!isOpen || !canvas.current) return
      film.current = {
        scenes,
        images: new Map(images),
        parts,
        title: `${titleOfTrip(trip)}, ${lengthInWords(dates).toLowerCase()}${hasDates(dates) ? ` in ${monthOf(dates.start)}` : ''}`,
        about: hasDates(dates) ? formatRange(dates) : '',
        accents: parts.map(({ city }) => accentOf(city)),
        isStill: matchMedia('(prefers-reduced-motion: reduce)').matches,
        isMarked: true,
        ends: onlineOf(found).map((plan) => ({ city: cityOf(plan.city).name, address: addressOf(plan), accent: accentOf(plan.city) })),
      }
      draw(canvas.current!.getContext('2d')!, film.current, 0)
      setFound(found)
      setReady(true)
    })
    return () => void (isOpen = false)
  }, [scenes, parts, trip])

  /** Plays from `at`, and records it when `recorder` is given */
  const play = (recorder?: MediaRecorder) => {
    const context = canvas.current!.getContext('2d')!
    const from = performance.now() - at.current * 1000
    const id = ++playing.current
    const music = audio.current!
    if (track) {
      // Fades out over the last two seconds of the film
      const { context, gain } = connect()
      const now = context.currentTime
      void context.resume()
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(1, now)
      gain.gain.setValueAtTime(1, now + Math.max(total - at.current - 2, 0))
      gain.gain.linearRampToValueAtTime(0, now + total - at.current)
      music.currentTime = at.current % (music.duration || Infinity)
      void music.play().catch(() => {})
    }
    const frame = (now: number) => {
      if (!film.current || id !== playing.current) return music.pause()
      at.current = Math.min((now - from) / 1000, total)
      draw(context, { ...film.current, credit, isStill: film.current.isStill && !recorder, ends: withAddress ? film.current.ends : [] }, at.current)
      if (at.current < total) return void requestAnimationFrame(frame)
      at.current = 0
      music.pause()
      setState('still')
      recorder?.stop()
    }
    requestAnimationFrame(frame)
  }

  const save = async () => {
    // ponytail: records while it plays, so it takes as long as the film. Make the frames faster with WebCodecs if people mind
    // H.264 plays everywhere. Not every browser can make AAC sound to go with it, so Opus next
    const types = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
    const type = types.find((type) => MediaRecorder.isTypeSupported(type))
    if (!type) return setStatus('This browser can’t save the film. Try it in Chrome or Safari.')
    const stream = canvas.current!.captureStream(30)
    if (track) stream.addTrack(connect().out.stream.getAudioTracks()[0])
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 })
    const parts: Blob[] = []
    recorder.ondataavailable = ({ data }) => parts.push(data)
    recorder.onstop = async () => {
      const file = new File(parts, `${titleOfTrip(trip)}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`, { type: type.split(';')[0] })
      setStatus('')
      // On a phone, sharing is how a video gets to the photos or to a friend
      if (navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {})
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    }
    at.current = 0
    setState('saving')
    setStatus(`Making your film. It takes ${Math.ceil(total)} seconds. Keep this page open.`)
    recorder.start(1000)
    play(recorder)
  }

  const photoCount = scenes.filter(({ kind }) => kind === 'photo').length
  if (!photoCount)
    return (
      <main className="settings">
        <a className="back" href="#photos">
          Photos
        </a>
        <h1>Your trip film</h1>
        <p className="prose">Add photos from the trip first. The film shows them in the order you took them, with the way between places.</p>
      </main>
    )
  return (
    <main className="settings film" data-city={parts[0].city}>
      <a className="back" href="#photos">
        Photos
      </a>
      <h1>Your trip film</h1>
      <p className="note">
        {Math.round(total)} seconds, {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
      </p>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={`The film of ${titleOfTrip(trip)}: its photos in the order they were taken, and maps of the way between places.${
          !withAddress || !online.length
            ? ''
            : online.length === 1
              ? ` It ends with the address of your plan: ${addressOf(online[0])}.`
              : ` It ends with the addresses of your plans: ${online.map((plan) => `${cityOf(plan.city).name}, ${addressOf(plan)}`).join('; ')}.`
        }`}
      />
      {/* Not in the page's look; it only plays the music */}
      <audio ref={audio} src={track ? `/music/${track}.m4a` : undefined} preload="auto" loop />
      <label className="field">
        Music
        <select value={track} disabled={state !== 'still'} onChange={(event) => setTrack(event.target.value)}>
          {TRACKS.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
          <option value="">No music</option>
        </select>
      </label>
      {online.length > 0 ? (
        <div className="checks">
          <label>
            <input
              type="checkbox"
              checked={withAddress}
              disabled={state !== 'still'}
              onChange={({ target: { checked } }) => {
                setWithAddress(checked)
                // Shows the end card as it now is
                draw(canvas.current!.getContext('2d')!, { ...film.current!, credit, ends: checked ? film.current!.ends : [] }, total)
              }}
            />
            <span>{online.length === 1 ? 'End with the address of your plan' : 'End with the addresses of your plans'}</span>
          </label>
        </div>
      ) : found === null ? (
        <p className="small">We couldn’t check if your plan is online, so the film ends without its address.</p>
      ) : found?.some((plan) => plan?.status === 'waiting') ? (
        <p className="small">We’re checking your plan. Once it’s online, the film can end with its address.</p>
      ) : (
        found &&
        mine.length > 0 && (
          <p className="small">
            Put your plan online and the film can end with its address, so others can walk it too.{' '}
            <a className="quiet" href={mine.length === 1 ? '#publish' : `#trip/${trip.id}`} onClick={() => mine.length === 1 && openPart(mine[0].id)}>
              Put it online
            </a>
          </p>
        )
      )}
      <p className="actions">
        <button
          className="button ink"
          disabled={!isReady || state === 'saving'}
          onClick={() => {
            if (state === 'playing') {
              playing.current++
              return setState('still')
            }
            setState('playing')
            play()
          }}
        >
          {state === 'playing' ? 'Pause' : 'Play'}
        </button>
        <button
          className="quiet"
          disabled={!isReady || state === 'saving'}
          onClick={() => void save()}
        >
          Save the film
        </button>
      </p>
      <p className="note" role="status">
        {isReady ? status : 'Getting the photos ready'}
      </p>
    </main>
  )
}

/** The city's colour, as the style sheet has it */
function accentOf(city: string) {
  const probe = Object.assign(document.createElement('div'), { hidden: true })
  probe.dataset.city = city
  document.body.append(probe)
  const accent = getComputedStyle(probe).getPropertyValue('--accent').trim()
  probe.remove()
  return accent
}

function draw(context: CanvasRenderingContext2D, film: Film, time: number) {
  drawScene(context, film, time)
  if (!film.isMarked) return
  // A small label over everything, where no caption goes
  context.font = `600 32px ${SANS}`
  const width = context.measureText('Perambla').width + 40
  context.fillStyle = INK
  context.fillRect(W - MARGIN - width, MARGIN, width, 60)
  context.fillStyle = WHITE
  context.fillText('Perambla', W - MARGIN - width + 20, MARGIN + 41)
}

function drawScene(context: CanvasRenderingContext2D, film: Film, time: number) {
  const { scenes, parts } = film
  const scene = scenes.findLast(({ start }) => start <= time) ?? scenes[0]
  const progress = Math.min((time - scene.start) / LENGTH[scene.kind], 1)
  const part = parts[scene.part]
  const accent = film.accents[scene.part]
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.fillStyle = WHITE
  context.fillRect(0, 0, W, H)
  if (scene.kind === 'city') {
    context.fillStyle = accent
    context.fillRect(0, 0, W, H)
    write(context, cityOf(part.city).name, 120, 600, WHITE, H / 2)
    if (hasDates(part.dates)) write(context, formatRange(part.dates), 44, 400, WHITE, H / 2 + 90)
    return
  }
  if (scene.kind === 'end') {
    const { ends } = film
    const n = ends.length
    // Higher up with several cities, so a long title still fits above them
    const y = write(context, film.title, 84, 600, INK, n > 1 ? 600 : H / 2 - 120)
    write(context, film.about, 40, 400, SECONDARY, y + 20)
    // The address already says perambla.com
    if (!n) write(context, 'Planned with Perambla', 40, 600, accent, H - 200)
    else write(context, 'Walk this trip', 40, 600, INK, H - 240 - (n - 1) * 180 - (n > 1 ? 76 : 0) - 84)
    ends.forEach(({ city, address, accent }, i) => {
      const at = H - 240 - (n - 1 - i) * 180
      write(context, address, 64, 600, accent, at)
      if (n > 1) write(context, city, 40, 400, SECONDARY, at - 76)
    })
    if (film.credit) write(context, film.credit, 30, 400, SECONDARY, H - 130)
    return
  }
  if (scene.kind === 'map') return drawMap(context, scene, part.city, progress, accent)
  const { photo } = scene
  if (photo) drawPhoto(context, film.images.get(photo.id), film.isStill ? 1 : 1 + 0.06 * progress)
  if (scene.kind === 'title') {
    const y = write(context, film.title, 72, 600, INK, TOP + 130)
    write(context, film.about, 40, 400, SECONDARY, y + 10)
    return
  }
  const { place, date, time: minutes } = photo!
  write(context, (place && placeOf(place)?.name) || cityOf(part.city).name, 64, 600, INK, TOP + 130)
  const day = date && (isAway(photo!, parts) ? formatDate(date) : dayName({ start: date, end: date }, 0))
  write(context, [day, day && minutes !== undefined && clock(minutes)].filter(Boolean).join(', '), 40, 400, SECONDARY, TOP + 200)
}

/** The whole photo area, filled, a little closer each moment */
function drawPhoto(context: CanvasRenderingContext2D, image: HTMLImageElement | undefined, zoom: number) {
  context.fillStyle = '#ecefef'
  context.fillRect(0, 0, W, TOP)
  if (!image?.naturalWidth) return
  const ratio = Math.max(W / image.naturalWidth, TOP / image.naturalHeight) * zoom
  const [w, h] = [image.naturalWidth * ratio, image.naturalHeight * ratio]
  context.save()
  context.beginPath()
  context.rect(0, 0, W, TOP)
  context.clip()
  context.drawImage(image, (W - w) / 2, (TOP - h) / 2, w, h)
  context.restore()
}

const paths = new Map<string, Record<'water' | 'parks' | 'minor' | 'main', Path2D>>()

/** The city plan, with the walk from one place to the next drawn in */
function drawMap(context: CanvasRenderingContext2D, { from, photo }: Scene, id: string, progress: number, accent: string) {
  const to = photo!.place!
  const city = cityOf(id)
  const map = mapOf(city.id)
  const leg = legBetween(from!, to)
  const [a, b] = [pointOf(from!), pointOf(to)]
  const route = leg.path.length > 1 ? leg.path : [a, b]
  const xs = route.map(([x]) => x)
  const ys = route.map(([, y]) => y)
  // Metres per pixel: the walk with room around it, and never closer than about 1.4 km across
  const scale = Math.max((Math.max(...xs) - Math.min(...xs)) / (W - 360), (Math.max(...ys) - Math.min(...ys)) / (TOP - 400), 1400 / W)
  const [x0, y0] = [(Math.min(...xs) + Math.max(...xs)) / 2 - (W / 2) * scale, (Math.min(...ys) + Math.max(...ys)) / 2 - (TOP / 2) * scale]
  if (!paths.has(city.id)) paths.set(city.id, { water: new Path2D(map.water), parks: new Path2D(map.parks), minor: new Path2D(map.minor), main: new Path2D(map.main) })
  const { water, parks, minor, main } = paths.get(city.id)!
  context.save()
  context.beginPath()
  context.rect(0, 0, W, TOP)
  context.clip()
  context.setTransform(1 / scale, 0, 0, 1 / scale, -x0 / scale, -y0 / scale)
  context.fillStyle = '#e6eaea'
  context.fill(water, isGuide(city.id) ? 'evenodd' : 'nonzero')
  const line = (path: Path2D, color: string, width: number, dash: number[] = []) => {
    context.strokeStyle = color
    context.lineWidth = width * scale
    context.setLineDash(dash.map((n) => n * scale))
    context.stroke(path)
  }
  line(parks, '#cfd6d6', 2.5, [2.5, 5])
  if (scale < 5) line(minor, '#dde1e1', 2)
  line(main, '#c3caca', 3)
  // The walk, drawn bit by bit in the first three quarters
  const lengths = route.slice(1).map(([x, y], i) => Math.hypot(x - route[i][0], y - route[i][1]))
  let left = (lengths.reduce((sum, n) => sum + n, 0) * Math.min(progress / 0.75, 1))
  context.beginPath()
  context.moveTo(...route[0])
  for (const [i, [x, y]] of route.slice(1).entries()) {
    if (left <= 0) break
    const part = Math.min(left / lengths[i], 1)
    context.lineTo(route[i][0] + (x - route[i][0]) * part, route[i][1] + (y - route[i][1]) * part)
    left -= lengths[i]
  }
  context.setLineDash([])
  context.strokeStyle = accent
  context.lineWidth = 9 * scale
  context.lineJoin = context.lineCap = 'round'
  context.stroke()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.fillStyle = accent
  for (const [x, y] of progress < 0.75 ? [a] : [a, b]) context.fillRect((x - x0) / scale - 24, (y - y0) / scale - 24, 48, 48)
  context.restore()
  write(context, placeOf(to)?.name ?? '', 64, 600, INK, TOP + 130)
  write(context, `From ${placeOf(from!)?.name}, ${leg.walk + leg.ferry} min${leg.ferry ? '' : ' on foot'}`, 40, 400, SECONDARY, TOP + 200)
}

/** Left-aligned, on as many lines as it needs. Gives the baseline of the last line */
function write(context: CanvasRenderingContext2D, text: string, size: number, weight: number, color: string, y: number) {
  context.font = `${weight} ${size}px ${SANS}`
  context.fillStyle = color
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && context.measureText(`${last} ${word}`).width <= W - 2 * MARGIN) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  lines.forEach((line, i) => context.fillText(line, MARGIN, y + i * size * 1.15))
  return y + (lines.length - 1) * size * 1.15 + size
}

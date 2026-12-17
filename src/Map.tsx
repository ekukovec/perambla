import { useLayoutEffect, useRef, useState } from 'react'
import { isGuide } from './cities/index.ts'
import { isOnMap, mapOf, pointOf, toPoint } from './maps.ts'
import type { Stop } from './plan.ts'
import type { Hotel, Leg, Point } from './trips.ts'

const MARKER = 20 // pixels
// Where a neighbourhood name may sit, best first, so that the route doesn't run through it
const LABEL_SPOTS = [0, 20, -20, 40, -40].flatMap((dy) => [0, 35, -35, 65, -65].map((dx) => [dx, dy]))

type Props = {
  city: string
  stops: Stop[]
  /** Show only the walk to this stop, by its place in the list */
  walkTo?: number
  here?: Point
  hotel?: Hotel
  /** The walk back to the hotel */
  back?: Leg
}

/** A printed city plan of one day: the route is the only colour. */
export function Map({ city: id, stops, walkTo, here, hotel, back }: Props) {
  const city = mapOf(id)
  const isOurs = isGuide(id)
  const box = useRef<HTMLDivElement>(null)
  const [[width, height], setSize] = useState([390, 340])
  useLayoutEffect(() => {
    // It has no size while it's hidden
    const measure = () => box.current!.clientWidth && setSize([box.current!.clientWidth, box.current!.clientHeight])
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const isShown = (i: number) => walkTo === undefined || i === walkTo
  const points = stops.filter((stop, i) => isShown(i) && !stop.place.anywhere).flatMap((stop) => [pointOf(stop.place.id), ...(stop.leg?.path ?? [])])
  if (hotel && walkTo === undefined) points.push(toPoint(city, hotel.at))
  if (back) points.push(...back.path)
  if (!points.length) points.push(Object.values(city.places)[0] ?? [city.size[0] / 2, city.size[1] / 2])
  if (here) points.push(here)
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // The map is drawn in metres. Metres per pixel: fit the route inside a margin, but never closer than about 1km across
  const margin = width > 500 ? 140 : 70
  const scale = Math.max((right - left) / (width - margin), (bottom - top) / (height - margin), 1000 / width, 1.6)
  const [w, h] = [width * scale, height * scale]
  // Centre the route, but don't show beyond the edge of the map data, unless a stop is out there
  const isInside = points.every((point) => isOnMap(city, point))
  const [x0, y0] = [(left + right - w) / 2, (top + bottom - h) / 2].map((value, axis) => (isInside ? clamp(value, city.size[axis] - [w, h][axis]) : value))

  const spots = stops.map((stop) => pointOf(stop.place.id))
  const allMarkers = spread(hotel ? [...spots, toPoint(city, hotel.at)] : spots, (MARKER + 2) * scale)
  const markers = allMarkers.slice(0, stops.length)
  const home = allMarkers[stops.length]
  const route = stops.filter((_, i) => isShown(i)).flatMap((stop) => dots(stop.leg?.path ?? [], 10 * scale))
  if (back) route.push(...dots(back.path, 10 * scale))
  const labels: typeof city.labels = []
  for (const [name, cx, cy] of city.labels) {
    const reach = (name.length * 3 + 6) * scale // half the width of the text
    const spot = LABEL_SPOTS.map(([dx, dy]) => [cx + dx * scale, cy + dy * scale]).find(([x, y]) => {
      const inside = x - reach > x0 && x + reach < x0 + w && y > y0 + 16 * scale && y < y0 + h - 22 * scale
      const hits = (points: number[][], px: number, py: number) =>
        points.some(([ox, oy]) => Math.abs(ox - x) < reach + px * scale && Math.abs(oy - (y - 4 * scale)) < py * scale)
      return inside && !hits(allMarkers, 12, 20) && !hits(route, 2, 10) && !hits(labels.map(([, lx, ly]) => [lx, ly]), 40, 24)
    })
    if (spot) labels.push([name, spot[0], spot[1]])
  }

  return (
    <div className="map" ref={box}>
      <svg
        viewBox={`${x0} ${y0} ${w} ${h}`}
        role="img"
        aria-label={`Map of the ${walkTo === undefined ? 'route' : 'day'}: ${stops.map((stop, i) => `${i + 1} ${stop.place.name}`).join(', ') || 'no stops yet'}${hotel ? `, and ${hotel.name}` : ''}`}
      >
        <path className="water" d={city.water} fillRule={isOurs ? 'evenodd' : 'nonzero'} />
        <path className="park" d={city.parks} />
        {scale < 12 && <path className="minor" d={city.minor} />}
        <path className="main" d={city.main} />
        {labels.map(([name, x, y]) => (
          <text key={name} className="label" x={x} y={y} fontSize={11 * scale} strokeWidth={4 * scale}>
            {name}
          </text>
        ))}
        {stops.map(({ place, leg }, i) => leg && isShown(i) && <polyline key={place.id} className="route" points={leg.path.join(' ')} />)}
        {back && <polyline className="route" points={back.path.join(' ')} />}
        {home && (
          <g transform={`translate(${home[0]} ${home[1]}) scale(${scale})`}>
            <rect className="home" x={-MARKER / 2} y={-MARKER / 2} width={MARKER} height={MARKER} />
            <path className="roof" d="M-6 0 0-6 6 0M-4 0V5H4V0" />
          </g>
        )}
        {markers.map(([x, y], i) => !stops[i].place.anywhere && (
          <g key={stops[i].place.id} className={isShown(i) ? undefined : 'other'} transform={`translate(${x} ${y}) scale(${scale})`}>
            <rect className="marker" x={-MARKER / 2} y={-MARKER / 2} width={MARKER} height={MARKER} />
            <text className="number" y={4}>
              {i + 1}
            </text>
          </g>
        ))}
        {here && <circle className="here" cx={here[0]} cy={here[1]} r={7 * scale} strokeWidth={4 * scale} />}
      </svg>
      <a href="https://www.openstreetmap.org/copyright">{isOurs ? '' : 'OpenFreeMap © OpenMapTiles '}© OpenStreetMap</a>
    </div>
  )
}

// On a screen that shows more than the whole map, `max` is negative and the map stays centred
const clamp = (value: number, max: number) => (max < 0 ? max / 2 : Math.min(Math.max(value, 0), max))

/** Points along a line, at most `gap` apart. */
function dots(path: [number, number][], gap: number) {
  return path.slice(1).flatMap(([x, y], i) => {
    const [px, py] = path[i]
    const steps = Math.ceil(Math.hypot(x - px, y - py) / gap)
    return Array.from({ length: steps }, (_, n) => [x + ((px - x) * n) / steps, y + ((py - y) * n) / steps])
  })
}

/** Nudges markers apart sideways or up and down until none overlap. */
function spread(points: [number, number][], gap: number) {
  const out = points.map(([x, y]): [number, number] => [x, y])
  for (let round = 0; round < 20; round++)
    for (let i = 0; i < out.length; i++)
      for (let j = 0; j < i; j++) {
        const [dx, dy] = [out[i][0] - out[j][0], out[i][1] - out[j][1]]
        const axis = Math.abs(dx) > Math.abs(dy) ? 0 : 1
        const distance = axis ? dy : dx
        const push = (gap - Math.abs(distance)) / 2
        if (push <= 0) continue
        const sign = distance < 0 ? -1 : 1
        out[i][axis] += push * sign
        out[j][axis] -= push * sign
      }
  return out
}

import { cityOf, cityWith, isGuide, placeOf } from './cities/index.ts'
import copenhagen from './maps/copenhagen.json' with { type: 'json' }
import izola from './maps/izola.json' with { type: 'json' }
import koper from './maps/koper.json' with { type: 'json' }
import ljubljana from './maps/ljubljana.json' with { type: 'json' }
import piran from './maps/piran.json' with { type: 'json' }
import type { City } from './places.ts'
import { fetchTiles, readTiles, type Named, type Streets } from './streets.ts'
import type { Leg, Point } from './trips.ts'

/** A city in metres east and south of `origin`. Guides have theirs drawn beforehand, with the walks between all their places. */
export type CityMap = {
  origin: [north: number, west: number, perLat: number, perLon: number]
  size: Point
  water: string
  parks: string
  main: string
  minor: string
  labels: [name: string, x: number, y: number][]
  places: Record<string, Point>
  walks: Record<string, Leg>
}

const maps = new Map(Object.entries({ copenhagen, ljubljana, piran, izola, koper } as unknown as Record<string, CityMap>))
const streets = new Map<string, Streets>()

/** An empty map around the centre, until the streets are there */
function emptyMap({ at: [lat, lon], town }: City): CityMap {
  const reach = town?.big ? 4500 : 3200
  const [perLat, perLon] = [111_320, 111_320 * Math.cos((lat * Math.PI) / 180)]
  return { origin: [lat + reach / perLat, lon - reach / perLon, perLat, perLon], size: [2 * reach, 2 * reach], water: '', parks: '', main: '', minor: '', labels: [], places: {}, walks: {} }
}

export function mapOf(id: string): CityMap {
  const city = cityOf(id)
  if (!maps.has(city.id)) maps.set(city.id, emptyMap(city))
  return maps.get(city.id)!
}

export const toPoint = ({ origin: [north, west, perLat, perLon] }: CityMap, [lat, lon]: City['at']): Point => [(lon - west) * perLon, (north - lat) * perLat]

export function pointOf(id: string): Point {
  const map = mapOf(cityWith(id).id)
  return map.places[id] ?? toPoint(map, placeOf(id)!.at)
}

/** Streets bend, so a walk is about 1.3 times the straight line, at 75 metres a minute. */
export const roughMinutes = (a: Point, b: Point) => Math.max(1, Math.round((Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3) / 75))

/** Over the streets. Without them, or outside the map, it's a straight line. */
export const walkBetween = (id: string, from: Point, to: Point): Leg =>
  streets.get(id)?.walk(from, to) ?? { walk: roughMinutes(from, to), ferry: 0, streets: [], path: [from, to] }

/** Every name on the map, to find a place that isn't suggested */
export const namesIn = (id: string): Named[] => streets.get(id)?.names ?? []
/** How far outside its map something in a city can be, in metres: a castle down the coast, or a hotel in a suburb */
export const AROUND = 9000
export const isOnMap = ({ size }: CityMap, point: Point) => point.every((value, axis) => value >= 0 && value <= size[axis])

/** The area of the nearest place in our guide, the neighbourhood if the map has names for them, or how far out it is */
export function areaAt(id: string, [x, y]: Point) {
  const map = mapOf(id)
  if (!isOnMap(map, [x, y])) {
    const centre = toPoint(map, cityOf(id).at)
    return `${Math.round(Math.hypot(x - centre[0], y - centre[1]) / 1000)} km out`
  }
  // Our guide's own words, such as 'Old Town', read better than the name of a district on the map
  const ours = cityOf(id)
    .places.filter(({ layout, area }) => layout && area)
    .map(({ area, at }) => ({ area, off: Math.hypot(...toPoint(map, at).map((value, axis) => value - [x, y][axis])) }))
    .sort((a, b) => a.off - b.off)[0]
  if (ours?.off < 250) return ours.area
  const near = map.labels
    .map(([name, lx, ly]) => ({ name, off: Math.hypot(lx - x, ly - y) }))
    .sort((a, b) => a.off - b.off)[0]
  return near?.off < 1000 ? near.name : ''
}

const loading = new Map<string, Promise<void>>()
const whenLoaded = new Set<() => void>()
/** For what was worked out from a map before its streets were there */
export const onStreets = (forget: () => void) => void whenLoaded.add(forget)

const openCache = () => globalThis.caches?.open('streets').catch(() => undefined)

/**
 * Brings in the streets of a city. This never fails: without a connection the walks are straight lines, and it tries
 * again the next time.
 */
export function loadStreets(id: string): Promise<void> {
  const load = async () => {
    try {
      const map = mapOf(id)
      const tiles = await fetchTiles(map)
      const found = readTiles(tiles, map)
      streets.set(id, found)
      if (isGuide(id)) return
      const { origin, size } = map
      maps.set(id, { ...map, ...found.drawing })
      const { water, main } = found.drawing
      await (await openCache())?.put(`/drawings/${id}`, Response.json({ origin, size, water, main })).catch(() => {})
    } catch {
      // The same promise for a while, so that a screen that waits for it doesn't start over
      addEventListener('online', () => loading.delete(id), { once: true })
      if (navigator.onLine) setTimeout(() => loading.delete(id), 60_000)
    } finally {
      for (const forget of whenLoaded) forget()
    }
  }
  // On a slow connection, rather a rough plan first
  const patience = new Promise<void>((resolve) => setTimeout(resolve, 25_000))
  if (!loading.has(id)) loading.set(id, Promise.race([load(), patience]))
  return loading.get(id)!
}

/** Resolves once the streets that something else asked for are there */
export const streetsOnTheWay = async (id: string) => {
  await null // whoever asks may only be about to
  await loading.get(id)
}

/** A map to use as a picture. Only one that this device already has, so that a list of trips doesn't download them all. */
export async function savedDrawing(id: string): Promise<CityMap | undefined> {
  if (mapOf(id).main) return mapOf(id)
  const saved = await (await openCache())?.match(`/drawings/${id}`)
  return saved && { ...mapOf(id), ...(await saved.json()) }
}

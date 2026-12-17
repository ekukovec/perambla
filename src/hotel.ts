import type { City } from './places.ts'
import { mapOf, toPoint } from './plan.ts'
import type { Hotel, Leg, Point } from './trips.ts'

// Both are free public services of the OpenStreetMap community. They allow searches someone asks for, but no
// suggestions while typing, at most one request a second for the whole app, and no heavy use.
// ponytail: called straight from the browser. Move to a paid geocoder once many people search at the same time.

export type Found = { id: number; name: string; address: string; at: [lat: number, lon: number] }

type Result = { place_id: number; name: string; lat: string; lon: string; address?: Record<string, string> }
type Step = { name: string; mode: string; distance: number; duration: number; geometry: { coordinates: [number, number][] } }
type Route = { legs: { duration: number; steps: Step[] }[] }

/** Throws 0 without a connection, like send() in account.ts. */
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined)
  if (!response?.ok) throw response?.status ?? 0
  return response.json()
}

/** Hotels and addresses on the city's map. */
export async function findHotel(city: City, text: string): Promise<Found[]> {
  const { origin, size } = mapOf(city.id)
  const [north, west, perLat, perLon] = origin
  const viewbox = [west, north, west + size[0] / perLon, north - size[1] / perLat].join()
  const query = new URLSearchParams({ q: text, format: 'jsonv2', addressdetails: '1', limit: '6', bounded: '1', viewbox })
  const results = await get<Result[]>(`https://nominatim.openstreetmap.org/search?${query}`)
  const found = results.map(({ place_id, name, lat, lon, address = {} }): Found => {
    const street = [address.road, address.house_number].filter(Boolean).join(' ')
    return { id: place_id, name: (name || street || text).slice(0, 200), address: name ? street : '', at: [Number(lat), Number(lon)] }
  })
  // A hotel is often on the map twice, as a building and as a point
  return found.filter((one, i) => found.findIndex((other) => other.name === one.name && other.address === one.address) === i)
}

/** Adds the walk to every place. One request does it: hotel, place, hotel, next place and so on. */
export async function withWalks(city: City, { name, at }: Found): Promise<Hotel> {
  const route = city.places.flatMap((place) => [at, place.at]).map(([lat, lon]) => `${lon},${lat}`)
  const { routes } = await get<{ routes: Route[] }>(
    `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${route.join(';')}?overview=false&geometries=geojson&steps=true`,
  )
  const map = mapOf(city.id)
  const walks = city.places.map(({ id }, i): [string, Leg] => {
    const { duration, steps } = routes[0].legs[i * 2]
    const ferry = steps.filter((step) => step.mode === 'ferry').reduce((sum, step) => sum + step.duration, 0)
    const path = steps.flatMap((step) => step.geometry.coordinates).map(([lon, lat]) => toPoint(map, [lat, lon]))
    return [
      id,
      {
        walk: Math.max(1, Math.round((duration - ferry) / 60)),
        ferry: Math.round(ferry / 60),
        streets: mainStreets(steps),
        path: simplify(path, 3).map(([x, y]): Point => [Math.round(x), Math.round(y)]),
      },
    ]
  })
  return { name, at, walks: Object.fromEntries(walks) }
}

/** The streets that make up most of a walk, in order. The same as main_streets in scripts/build_map.py. */
function mainStreets(steps: Step[]) {
  const streets = new Map<string, number>()
  for (const { name, mode, distance } of steps)
    if (name && mode !== 'ferry') streets.set(name, (streets.get(name) ?? 0) + distance)
  const longest = [...streets].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return [...streets.keys()].filter((name) => longest.some(([other, metres]) => other === name && metres >= 60))
}

/** Leaves out points that are less than `tolerance` metres off the line between their neighbours (Douglas-Peucker). */
function simplify(path: Point[], tolerance: number): Point[] {
  if (path.length < 3) return path
  const [a, b] = [path[0], path.at(-1)!]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const offset = ([x, y]: Point) =>
    length ? Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / length : Math.hypot(x - a[0], y - a[1])
  let far = 1
  for (let i = 2; i < path.length - 1; i++) if (offset(path[i]) > offset(path[far])) far = i
  if (offset(path[far]) < tolerance) return [a, b]
  return [...simplify(path.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(path.slice(far), tolerance)]
}

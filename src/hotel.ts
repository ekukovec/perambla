import type { City } from './places.ts'
import { AROUND, mapOf, toPoint } from './maps.ts'

// A free public service of the OpenStreetMap community. It allows searches someone asks for, but no
// suggestions while typing, at most one request a second for the whole app, and no heavy use.
// ponytail: called straight from the browser. Move to a paid geocoder once many people search at the same time.

export type Found = { id: number; name: string; address: string; at: [lat: number, lon: number] }

type Result = { place_id: number; name: string; lat: string; lon: string; address?: Record<string, string> }

/** Throws 0 without a connection, like send() in account.ts. */
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined)
  if (!response?.ok) throw response?.status ?? 0
  return response.json()
}

/** Hotels and addresses on the city's map. */
export async function findHotel(city: City, text: string): Promise<Found[]> {
  const map = mapOf(city.id)
  const [north, west, perLat, perLon] = map.origin
  const [x, y] = toPoint(map, city.at)
  const viewbox = [west + (x - AROUND) / perLon, north - (y - AROUND) / perLat, west + (x + AROUND) / perLon, north - (y + AROUND) / perLat]
    .map((degrees) => degrees.toFixed(4))
    .join()
  const query = new URLSearchParams({ q: text, format: 'jsonv2', addressdetails: '1', limit: '6', bounded: '1', viewbox })
  const results = await get<Result[]>(`https://nominatim.openstreetmap.org/search?${query}`)
  const found = results.map(({ place_id, name, lat, lon, address = {} }): Found => {
    const street = [address.road, address.house_number].filter(Boolean).join(' ')
    return { id: place_id, name: (name || street || text).slice(0, 200), address: name ? street : '', at: [Number(lat), Number(lon)] }
  })
  // A hotel is often on the map twice, as a building and as a point
  return found.filter((one, i) => found.findIndex((other) => other.name === one.name && other.address === one.address) === i)
}

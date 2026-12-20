import type { Added, City, Guide, Hours, Place, Town } from '../places.ts'
import { copenhagen } from './copenhagen.ts'
import { izola } from './izola.ts'
import { koper } from './koper.ts'
import { ljubljana } from './ljubljana.ts'
import { piran } from './piran.ts'

/** The cities with a guide */
export const cities: Guide[] = [copenhagen, ljubljana, piran, izola, koper]

// Any other city, and the places in it, come from someone's trip or from a search. They're kept here while the app is
// open, so that an id is enough to find one. The ids of places never repeat, also not between cities.
const known = new Map<string, City>(cities.map((city) => [city.id, city]))
const places = new Map(cities.flatMap((city) => city.places.map((place) => [place.id, { place, city }] as [string, { place: Place; city: City }])))

export const cityOf = (id: string) => known.get(id) ?? cities[0]
export const placeOf = (id: string) => places.get(id)?.place
export const isPlace = (id: string) => places.has(id)
export const cityWith = (placeId: string) => places.get(placeId)!.city
export const isGuide = (id: string): boolean => cities.some((city) => city.id === id)

export const ALWAYS: Hours[] = Array(7).fill([0, 24])

/** Makes a city without a guide known to the app, and places that aren't in a guide */
export function learn(id: string, town: Town | undefined, added: Added[] = []) {
  if (town && !known.has(id)) known.set(id, { id, name: town.name, country: town.country, at: town.at, zone: town.zone, places: [], cafes: [], town })
  const city = known.get(id)
  if (!city) return
  for (const one of added) {
    if (places.has(one.id)) continue
    const place: Place = { ...one, area: '', hours: ALWAYS }
    places.set(one.id, { place, city })
    if (city.town) city.places.push(place)
  }
}

export const guideOf = (id: string) => cities.find((city) => city.id === id)

import type { City } from '../places.ts'
import { copenhagen } from './copenhagen.ts'
import { ljubljana } from './ljubljana.ts'

export const cities: City[] = [copenhagen, ljubljana]

export const cityOf = (id: string) => cities.find((city) => city.id === id) ?? cities[0]

/** Every place in every city. Their ids never repeat, so an id is enough to find one. */
export const places = cities.flatMap((city) => city.places)
export const isPlace = (id: string) => places.some((place) => place.id === id)
export const cityWith = (placeId: string) => cities.find((city) => city.places.some((place) => place.id === placeId))!

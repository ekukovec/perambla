import type { City } from '../places.ts'
import { copenhagen } from './copenhagen.ts'
import { ljubljana } from './ljubljana.ts'

export const cities: City[] = [copenhagen, ljubljana]

export const nextCity: Pick<City, 'name' | 'why' | 'photo'> = {
  name: 'Slovenian coast',
  why: 'Koper, Izola and Piran. Salt air, stone alleys and faded shutters.',
  photo: { src: '/site/coast.webp', alt: 'The red roofs of Piran and a sailing ship out at sea, under heavy clouds' },
}

export const cityOf = (id: string) => cities.find((city) => city.id === id) ?? cities[0]

/** Every place in every city. Their ids never repeat, so an id is enough to find one. */
export const places = cities.flatMap((city) => city.places)
export const isPlace = (id: string) => places.some((place) => place.id === id)
export const cityWith = (placeId: string) => cities.find((city) => city.places.some((place) => place.id === placeId))!

import type { Photo } from './places.ts'

type City = { id: string; name: string; at: [lat: number, lon: number]; why: string; photo: Pick<Photo, 'alt'> & { src: string } }

export const cities: City[] = [
  {
    id: 'copenhagen',
    name: 'Copenhagen',
    at: [55.676, 12.568],
    why: 'Bakeries, harbour swims and a tower with no stairs.',
    photo: {
      src: '/photos/islands-brygge.webp',
      alt: 'Swimmers on the harbour bath’s wooden diving tower, one of them mid-dive',
    },
  },
]

export const nextCity: City = {
  id: 'ljubljana',
  name: 'Ljubljana',
  at: [46.051, 14.506],
  why: 'Riverside bridges, morning markets and quiet stone lanes.',
  photo: { src: '/site/ljubljana.webp', alt: 'An empty cobbled street between old town houses in Ljubljana' },
}

export const cityOf = (id: string) => cities.find((city) => city.id === id) ?? cities[0]

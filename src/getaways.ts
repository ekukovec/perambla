import { cityOf, isGuide, learn } from './cities/index.ts'
import { addDays, countDays, weekdayIndex } from './dates.ts'
import type { Guide, Photo, Town } from './places.ts'
import type { Part } from './trips.ts'
import { kmBetween, nearbyGuides } from './way.ts'

// Ideas for a trip that's a day away, from a hand-checked table (.claude/notes/getaways.md, read 21 December 2026).
// Where the user is never leaves the device: today's trip, a region they chose, or their position, compared here.

export type Region = 'coast' | 'ljubljana'

export const REGIONS: Record<Region, { name: string; towns: string[]; at: [lat: number, lon: number] }> = {
  coast: { name: 'Slovenian coast', towns: ['piran', 'izola', 'koper'], at: [45.535, 13.66] },
  ljubljana: { name: 'Ljubljana', towns: ['ljubljana'], at: [46.051, 14.506] },
}

export type Getaway = {
  /** A guide's id, or the town list's for a town without one */
  id: string
  /** For a town without a guide */
  town?: Town
  /** For a town without a guide. Only here: a trip there keeps its street map */
  photo?: Photo
  region: Region
  /** One line of why */
  line: string
  /** How to get there, in words: 'Bus from Koper, 39 min, not on Sundays' */
  fact: string
  kind: 'day' | 'night'
  by: 'bus' | 'boat' | 'train' | 'car'
  /** The weekdays it runs, Monday is 0. Every day without */
  days?: number[]
  /** The dates it runs, as 'YYYY-MM-DD', only as far as a published timetable goes. All year without */
  season?: [from: string, to: string]
  source: string
  /** The month it was checked, as 'YYYY-MM' */
  checked: string
}

const trieste: Town = { name: 'Trieste', country: 'Italy', at: [45.6495, 13.7768], zone: 'Europe/Rome' }
// ponytail: the 2026 boat season only; add 2027 once Liberty Lines publishes it
const SUMMER: [string, string] = ['2026-06-25', '2026-08-31']
const LIBERTY = 'https://www.libertylines.it/aliscafi-trieste-slovenia-croazia/'

// ponytail: a fixed table, checked by hand. Times come later from GTFS, once the feed licences are cleared
// Left out until their times are confirmed: Škocjan Caves (tours) and the Venice boat (2027 dates)
export const GETAWAYS: Getaway[] = [
  {
    id: 'g3165185',
    town: trieste,
    region: 'coast',
    line: 'Coffee standing at the bar, then the long walk out along the Molo Audace.',
    fact: 'Bus from Koper, 39 min, not on Sundays',
    kind: 'day',
    by: 'bus',
    days: [0, 1, 2, 3, 4, 5],
    source: 'https://arriva.si/en/passenger-transport/international-transfers/',
    checked: '2026-12',
  },
  {
    id: 'g3191518',
    town: { name: 'Rovinj', country: 'Croatia', at: [45.0827, 13.6346], zone: 'Europe/Zagreb' },
    photo: {
      file: 'rovinj.webp',
      alt: 'Rovinj’s old town above the harbour, with the tall church tower at the top',
      focus: '50% 50%',
      title: 'View of Rovinj (Rovigno) - Istria',
      author: 'Terragio67',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:View_of_Rovinj_(Rovigno)_-_Istria.jpg',
    },
    region: 'coast',
    line: 'An old town on a round peninsula, with its church tower high over the harbour.',
    fact: 'Boat from Piran, 1 h 10 to 1 h 45, Thursdays and weekends in summer',
    kind: 'day',
    by: 'boat',
    days: [3, 5, 6],
    season: SUMMER,
    source: LIBERTY,
    checked: '2026-12',
  },
  {
    id: 'g3192699',
    town: { name: 'Poreč', country: 'Croatia', at: [45.2257, 13.5951], zone: 'Europe/Zagreb' },
    photo: {
      file: 'porec.webp',
      alt: 'A gold mosaic under the stone arch above the entrance to the Euphrasian Basilica',
      focus: '48% 80%',
      title: 'Mozaics above the entrance to Euphrasius Basilica in Porec',
      author: 'Ekaterina Polischuk',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Mozaics_above_the_entrance_to_Euphrasius_Basilica_in_Porec.jpg',
    },
    region: 'coast',
    line: 'The gold mosaics of the Euphrasian Basilica, a short walk from the boat.',
    fact: 'Boat from Piran, 55 min, weekends in summer',
    kind: 'day',
    by: 'boat',
    days: [5, 6],
    season: SUMMER,
    source: LIBERTY,
    checked: '2026-12',
  },
  {
    id: 'ljubljana',
    region: 'coast',
    line: 'The river, the market under the colonnades, and the castle above it all.',
    fact: 'Bus from Koper, about 1 h 30',
    kind: 'night',
    by: 'bus',
    source: 'https://www.ap-ljubljana.si/en/',
    checked: '2026-12',
  },
  {
    id: 'g3192224',
    town: { name: 'Pula', country: 'Croatia', at: [44.8683, 13.8481], zone: 'Europe/Zagreb' },
    photo: {
      file: 'pula.webp',
      alt: 'The curved stone wall of Pula’s Roman arena, sky showing through its arches',
      focus: '30% 50%',
      title: 'Pula - Arena (1)',
      author: 'Piekneslowa',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Pula_-_Arena_(1).jpg',
    },
    region: 'coast',
    line: 'A Roman arena in the middle of town, with the harbour behind it.',
    fact: 'FlixBus from Koper, about 2 h 30',
    kind: 'night',
    by: 'bus',
    source: 'https://www.flixbus.co.uk/bus-routes/pula-koper',
    checked: '2026-12',
  },
  {
    id: 'g3203925',
    town: { name: 'Bled', country: 'Slovenia', at: [46.3686, 14.1165], zone: 'Europe/Ljubljana' },
    photo: {
      file: 'bled.webp',
      alt: 'The church on Bled’s island, with the castle on its cliff across the lake',
      focus: '55% 60%',
      title: 'SloveeniaBled',
      author: 'Abrget47j',
      licence: 'CC BY-SA 3.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
      source: 'https://commons.wikimedia.org/wiki/File:SloveeniaBled.jpg',
    },
    region: 'ljubljana',
    line: 'Walk around the lake, with the island church on one side and the castle above.',
    fact: 'Bus from Ljubljana, about 1 h, at least every hour most of the day',
    kind: 'day',
    by: 'bus',
    source: 'https://www.ap-ljubljana.si/en/timetable?departure=3622&destination=734',
    checked: '2026-12',
  },
  {
    id: 'g3192673',
    town: { name: 'Postojna', country: 'Slovenia', at: [45.7743, 14.2153], zone: 'Europe/Ljubljana' },
    region: 'ljubljana',
    line: 'A small train runs deep into the cave, then you walk on among the stalactites.',
    fact: 'Bus from Ljubljana, about 1 h, every hour',
    kind: 'day',
    by: 'bus',
    source: 'https://www.postojnska-jama.eu/en/information/how-to-reach-us/',
    checked: '2026-12',
  },
  {
    id: 'g3186886',
    town: { name: 'Zagreb', country: 'Croatia', at: [45.8144, 15.978], zone: 'Europe/Zagreb' },
    photo: {
      file: 'zagreb.webp',
      alt: 'St Mark’s Church in Zagreb’s upper town, two coats of arms in its tiled roof',
      focus: '60% 50%',
      title: 'Zagreb Church of St. Mark (34411766366)',
      author: 'Jorge Franganillo',
      licence: 'CC BY 2.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/2.0',
      source: 'https://commons.wikimedia.org/wiki/File:Zagreb_Church_of_St._Mark_(34411766366).jpg',
    },
    region: 'ljubljana',
    line: 'The lanes of the upper town, then the cafés of Tkalčićeva below them.',
    fact: 'Train from Ljubljana, 2 h 10 to 3 h',
    kind: 'night',
    by: 'train',
    source: 'https://www.seat61.com/international-trains/trains-from-Ljubljana.htm',
    checked: '2026-12',
  },
  {
    id: 'g3165185',
    town: trieste,
    region: 'ljubljana',
    line: 'Coffee standing at the bar, then the long walk out along the Molo Audace.',
    fact: 'Train from Ljubljana, about 3 h, change at Villa Opicina',
    kind: 'night',
    by: 'train',
    source: 'https://www.seat61.com/trains-and-routes/venice-and-trieste-to-ljubljana-by-train.htm',
    checked: '2026-12',
  },
  {
    id: 'koper',
    region: 'ljubljana',
    line: 'The largest town on the coast, with a Venetian square at the top of its hill.',
    fact: 'Bus from Ljubljana, about 1 h 30',
    kind: 'night',
    by: 'bus',
    source: 'https://www.ap-ljubljana.si/en/',
    checked: '2026-12',
  },
]

// So that `cityOf` knows them
for (const { id, town } of GETAWAYS) if (town) learn(id, town)

/** The region a guide town is in */
export const regionOf = (city: string) => (Object.keys(REGIONS) as Region[]).find((region) => REGIONS[region].towns.includes(city))

export const isRegion = (value: unknown): value is Region => typeof value === 'string' && value in REGIONS

/** Where the ideas are from. Undefined: not known yet, so ask. Null: somewhere we have no ideas for. */
export type From = { region: Region; name: string } | null | undefined

/** Today's trip first, then the region chosen on this device. A trip today outside the regions has no ideas. */
export function regionFor(todayIn: string | undefined, chosen: unknown): From {
  if (todayIn) {
    const region = regionOf(todayIn)
    return region ? { region, name: cityOf(todayIn).name } : null
  }
  return isRegion(chosen) ? { region: chosen, name: chosen === 'coast' ? 'the Slovenian coast' : REGIONS[chosen].name } : undefined
}

/** The region a position is in, from its centre. Only the region is kept */
export function regionNear(at: [lat: number, lon: number]): Region | undefined {
  return (Object.keys(REGIONS) as Region[]).find((region) => kmBetween(at, REGIONS[region].at) < 50)
}

/** Whether the connection runs on a date, by its weekdays and season */
export function runsOn({ days, season }: Getaway, date: string) {
  const isInSeason = !season || (season[0] <= date && date <= season[1])
  return isInSeason && (!days || days.includes(weekdayIndex(date)))
}

/** The first date from `from` on, within four weeks, that it runs */
export function nextRun(getaway: Getaway, from: string) {
  for (let i = 0; i < 28; i++) if (runsOn(getaway, addDays(from, i))) return addDays(from, i)
}

/** Home's ideas: those that run in the next four weeks, never by car, day trips first. Three at most */
export const pickGetaways = (region: Region, from: string, rows = GETAWAYS) =>
  rows
    .filter((row) => row.region === region && row.by !== 'car' && !!nextRun(row, from))
    .toSorted((a, b) => Number(a.kind === 'night') - Number(b.kind === 'night'))
    .slice(0, 3)

export type DayOut = { guide: Guide } | { getaway: Getaway }

/**
 * During a stay, at the end of Today: the guides nearby that a day out can go to (by bus, under 30 km), then the
 * table's day trips that run on a day still to come. Never a night away: another trip can't share these dates.
 */
export function dayOutsFrom(part: Part, today: string, rows = GETAWAYS): DayOut[] {
  const region = regionOf(part.city)
  const left = Array.from({ length: Math.max(countDays({ start: today, end: part.dates.end }), 0) }, (_, i) => addDays(today, i))
  const table = rows.filter((row) => row.region === region && row.kind === 'day' && row.by !== 'car' && !isGuide(row.id) && left.some((date) => runsOn(row, date)))
  return [...nearbyGuides(part.city).map((guide) => ({ guide })), ...table.map((getaway) => ({ getaway }))].slice(0, 3)
}

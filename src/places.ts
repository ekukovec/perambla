export const kinds = ['See', 'Eat', 'Do'] as const
export type Kind = (typeof kinds)[number]

export type Hours = [open: number, close: number] | null

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

/** Opening hours from Monday to Sunday. 7.5 means 7:30, null means closed. */
export const week = (usual: Hours, except: Partial<Record<(typeof DAYS)[number], Hours>> = {}): Hours[] =>
  DAYS.map((day) => (day in except ? except[day] ?? null : usual))

/** Whether it is open in a month, 1 to 12. Without a month, as on a trip without dates, it may be */
export function isInSeason({ months }: Pick<Place, 'months'>, month?: number) {
  if (!months || month === undefined) return true
  const [from, to] = months
  return from <= to ? from <= month && month <= to : month >= from || month <= to
}

export const monthName = (month: number) => new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, month - 1))

/** 'April to October', 'in July and August' or 'in August' */
export function monthsIn([from, to]: [number, number]) {
  if (from === to) return `in ${monthName(from)}`
  return (to - from + 12) % 12 === 1 ? `in ${monthName(from)} and ${monthName(to)}` : `${monthName(from)} to ${monthName(to)}`
}
export const describeSeason = (months: [number, number]) => `Open ${monthsIn(months)}`

export type Photo = {
  file: string
  alt: string
  /** CSS object-position: the part to keep when the photo is cropped */
  focus: string
  title: string
  author: string
  licence: string
  licenceUrl: string
  source: string
}

export type Place = {
  id: string
  name: string
  area: string
  kind: Kind
  /** Only for places in our own guides */
  layout?: 'full' | 'left' | 'right' | 'text-only'
  /** Latitude and longitude, from OpenStreetMap */
  at: [number, number]
  /** Wikidata ids of what a guide place covers, so that suggestions too far off for a name match still count as ours */
  wikidata?: string[]
  why: string
  /**
   * The shortest hours of the year, so a plan holds in any season.
   * From OpenStreetMap and official sites, December 2026. Public holidays differ.
   */
  hours: Hours[]
  /** The months it is open, 1 to 12, both included. [11, 3] is November to March. Without it, all year. */
  months?: [from: number, to: number]
  /** Minutes a visit takes */
  stay: number
  /** Not somewhere to be in the rain */
  outdoor?: true
  meal?: 'breakfast' | 'lunch' | 'drinks'
  photo?: Photo
  /** When someone last checked the hours, months and prices against a source, as 'YYYY-MM'. Only if really checked */
  checked?: string
  /** Where they were checked, if one page says it all */
  source?: string
  /** Opening hours as someone else wrote them down. The planner can't read these, so `hours` says always. */
  open?: string
  /** Added by someone on the trip */
  own?: true
  /** A stop of their own without an address: it happens wherever they are then. `at` is the city's centre */
  anywhere?: true
}

/** A place that isn't from a guide: suggested for a city, or added by hand. Trips keep a copy of the ones they use. */
export type Added = Pick<Place, 'id' | 'name' | 'kind' | 'at' | 'why' | 'stay' | 'outdoor' | 'meal' | 'open' | 'own' | 'anywhere'>

/** A city without a guide, as a trip keeps it */
export type Town = {
  name: string
  country: string
  at: [lat: number, lon: number]
  zone: string
  /** More than a million people, so its map is larger */
  big?: true
}

/** Somewhere to eat or sit down during the day. Only suggested nearby, never planned. */
export type Cafe = Pick<Place, 'id' | 'name' | 'at' | 'why' | 'hours' | 'months' | 'checked' | 'source'>

export type City = {
  id: string
  name: string
  country: string
  /** The centre, for its map, the weather and the map of visited cities */
  at: [lat: number, lon: number]
  /** Its time zone, such as 'Europe/Ljubljana' */
  zone: string
  /** Without a guide, the street map takes the place of a photo */
  photo?: Omit<Photo, 'focus'>
  places: Place[]
  cafes: Cafe[]
  town?: Town
}

/** A city we wrote about ourselves */
export type Guide = City & {
  why: string
  photo: Omit<Photo, 'focus'>
  hero: Photo
  /** How to get to the guides nearby, as plain text */
  between?: string
  /** The months the coast boat sails from here at all, for a warning outside them */
  boat?: [from: number, to: number]
  /** Where the bus from a town nearby arrives, and its published minutes to the other guides, by id. Without it, the centre */
  stop?: { name: string; at: [lat: number, lon: number]; bus?: Record<string, number> }
}

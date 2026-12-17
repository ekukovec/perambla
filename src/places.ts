export const kinds = ['See', 'Eat', 'Do'] as const
export type Kind = (typeof kinds)[number]

export type Hours = [open: number, close: number] | null

/** Opening hours from Monday to Sunday. 7.5 means 7:30, null means closed. */
export const week = (usual: Hours, except: Partial<Record<'mon' | 'thu' | 'fri' | 'sat' | 'sun', Hours>> = {}): Hours[] =>
  (['mon', '', '', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => (day && day in except ? except[day] ?? null : usual))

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
  why: string
  /**
   * The shortest hours of the year, so a plan holds in any season.
   * From OpenStreetMap and official sites, December 2026. Public holidays differ.
   */
  hours: Hours[]
  /** Minutes a visit takes */
  stay: number
  /** Not somewhere to be in the rain */
  outdoor?: true
  meal?: 'breakfast' | 'lunch' | 'drinks'
  photo?: Photo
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
export type Cafe = Pick<Place, 'id' | 'name' | 'at' | 'why' | 'hours'>

export type City = {
  id: string
  name: string
  country: string
  /** The centre, for its map, the weather and the map of visited cities */
  at: [lat: number, lon: number]
  /** Its time zone, such as 'Europe/Ljubljana' */
  zone: string
  /** Without a guide, the street map takes the place of a photo */
  photo?: Pick<Photo, 'alt'> & { src: string }
  places: Place[]
  cafes: Cafe[]
  town?: Town
}

/** A city we wrote about ourselves */
export type Guide = City & { why: string; photo: Pick<Photo, 'alt'> & { src: string }; hero: Photo }

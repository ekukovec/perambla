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
  layout: 'full' | 'left' | 'right' | 'text-only'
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
}

/** Somewhere to eat or sit down during the day. Only suggested nearby, never planned. */
export type Cafe = Pick<Place, 'id' | 'name' | 'at' | 'why' | 'hours'>

export type City = {
  id: string
  name: string
  country: string
  /** The centre, for the weather and the map of visited cities */
  at: [lat: number, lon: number]
  why: string
  photo: Pick<Photo, 'alt'> & { src: string }
  hero: Photo
  places: Place[]
  cafes: Cafe[]
}

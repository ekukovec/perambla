import { cities, cityOf, placeOf } from './cities/index.ts'
import { addDays, hasDates } from './dates.ts'
import type { Stop } from './plan.ts'
import { metresApart } from './suggestions.ts'
import { datesOf, type Part, type Photo } from './trips.ts'

// Finds the place each photo belongs to, from what the camera wrote in the file.

/** `time` is in minutes after midnight, on the clock of the camera */
export type Shot = { date?: string; time?: number; at?: [lat: number, lon: number] }

/**
 * Reads when and where a photo was taken. The camera's notes look the same in a JPEG and in a HEIC from an iPhone:
 * 'Exif', two zeros, and then a small TIFF file with lists of numbered fields.
 */
export function readShot(file: ArrayBuffer): Shot {
  const bytes = new Uint8Array(file)
  const isAt = (i: number, text: string) => [...text].every((letter, n) => bytes[i + n] === letter.charCodeAt(0))
  for (let i = bytes.indexOf(0x45); i >= 0; i = bytes.indexOf(0x45, i + 1)) {
    if (!isAt(i, 'Exif\0\0') || !(isAt(i + 6, 'II*\0') || isAt(i + 6, 'MM\0*'))) continue
    try {
      return readTiff(new DataView(file, i + 6), isAt(i + 6, 'II'))
    } catch {
      return {} // it's cut off or broken
    }
  }
  return {}
}

function readTiff(view: DataView, isLittle: boolean): Shot {
  const short = (at: number) => view.getUint16(at, isLittle)
  const long = (at: number) => view.getUint32(at, isLittle)
  /** Where the value of each field is, by its number. What doesn't fit in four bytes is somewhere else */
  const fieldsAt = (start: number) =>
    new Map(Array.from({ length: short(start) }, (_, n) => start + 2 + n * 12).map((at) => [short(at), at + 8]))
  const letters = (at: number, length: number) => String.fromCharCode(...Array.from({ length }, (_, n) => view.getUint8(at + n)))
  const main = fieldsAt(long(4))
  const shot: Shot = {}

  const camera = main.has(0x8769) ? fieldsAt(long(main.get(0x8769)!)) : undefined
  const taken = camera?.get(0x9003) // '2027:05:14 10:15:30'
  const found = taken !== undefined && /^(20\d\d):([01]\d):([0-3]\d) ([01]\d|2[0-3]):([0-5]\d)/.exec(letters(long(taken), 19))
  if (found) {
    const [, year, month, day, hour, minute] = found
    Object.assign(shot, { date: `${year}-${month}-${day}`, time: Number(hour) * 60 + Number(minute) })
  }

  const spot = main.has(0x8825) ? fieldsAt(long(main.get(0x8825)!)) : undefined
  if (spot && [1, 2, 3, 4].every((field) => spot.has(field))) {
    // Degrees, minutes and seconds, each as a fraction
    const degrees = (field: number) =>
      [1, 60, 3600].reduce((sum, part, n) => sum + long(long(spot.get(field)!) + n * 8) / long(long(spot.get(field)!) + n * 8 + 4) / part, 0)
    const lat = degrees(2) * (letters(spot.get(1)!, 1) === 'S' ? -1 : 1)
    const lon = degrees(4) * (letters(spot.get(3)!, 1) === 'W' ? -1 : 1)
    // Android hides the place by writing zeros
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) shot.at = [lat, lon]
  }
  return shot
}

/** Minutes between a photo and a stop in the plan */
const LATE = 60
/** Metres between a photo and a place. Further when the plan says they were there, because a park is large */
const NEAR = { usual: 150, planned: 500 }

/** They may have walked past a place in our guide that they didn't keep */
const guideTo = ({ city }: Part) => cities.find(({ id }) => id === city)

/** The city and, if it's clear, the place of a photo. `plans` has the days of each city, in the same order as `parts`. */
export function matchShot({ date, time, at }: Shot, parts: Part[], plans: Stop[][][]): Pick<Photo, 'part' | 'place'> {
  const then = parts.filter(({ dates }) => date && dates.start <= date && date <= dates.end)
  const options = then.length ? then : parts
  const stops = options.flatMap((part) =>
    plans[parts.indexOf(part)].flatMap((day, i) =>
      addDays(part.dates.start, i) !== date || time === undefined
        ? []
        : day.map(({ place, arrive, leave }) => ({ part, place, off: Math.max(arrive - time, time - leave, 0) })),
    ),
  )
  const planned = stops.filter(({ off }) => off <= LATE).sort((a, b) => a.off - b.off)[0]
  if (!at) return planned ? { part: planned.part.id, place: planned.place.id } : { part: options.at(-1)!.id }
  const near = options
    .flatMap((part) => [...new Set([...part.kept, ...(guideTo(part)?.places.map(({ id }) => id) ?? [])])].flatMap((id) => {
      const place = placeOf(id)
      return place && !place.anywhere ? [{ part: part.id, place: id, metres: metresApart(at, place.at) }] : []
    }))
    .filter(({ place, metres }) => metres <= (place === planned?.place.id ? NEAR.planned : NEAR.usual))
    .sort((a, b) => a.metres - b.metres)[0]
  if (near) return { part: near.part, place: near.place }
  const away = (part: Part) => metresApart(at, cityOf(part.city).at)
  return { part: options.toSorted((a, b) => away(a) - away(b))[0].id }
}

/** Taken before or after the trip, by the camera's clock. A trip without dates can't tell */
export function isAway({ date }: Pick<Photo, 'date'>, parts: Pick<Part, 'dates'>[]) {
  const { start, end } = datesOf({ parts })
  return !!date && hasDates({ start, end }) && (date < start || date > end)
}

/** The photos of each city, in the order they were taken, and those from before or after the trip at the end. One without a time goes where the plan has its place. */
export function sortPhotos(photos: Photo[], parts: Part[], plans: Stop[][][]): Photo[][] {
  const key = ({ date, time, place }: Photo, i: number) => {
    const day = plans[i].findIndex((stops) => stops.some((stop) => stop.place.id === place))
    const planned = plans[i][day]?.find((stop) => stop.place.id === place)
    // By character, so that ~ comes after the digits
    const [on, at] = isAway({ date }, parts) ? [`~${date}`, time ?? 0] : date ? [date, time ?? 0] : planned ? [addDays(parts[i].dates.start, day), planned.arrive] : ['9', 0]
    return `${on} ${String(at).padStart(4, '0')}`
  }
  // When a city is taken out of the trip, its photos stay
  const homeOf = (photo: Photo) => Math.max(0, parts.findIndex(({ id }) => id === photo.part))
  return parts.map((_, i) =>
    photos
      .filter((photo) => homeOf(photo) === i)
      .map((photo) => [key(photo, i), photo] as const)
      .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, photo]) => photo),
  )
}

/** A wide photo from the trip itself, for the top of its page and the start of its film */
export const coverOf = (sorted: Photo[][], parts: Pick<Part, 'dates'>[]) => sorted.flat().find((photo) => photo.shape > 1 && !isAway(photo, parts))

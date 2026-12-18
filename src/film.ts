import { isAway } from './photos.ts'
import type { Part, Photo } from './trips.ts'

/** Seconds on screen */
export const LENGTH = { title: 3, city: 1.5, photo: 2.5, map: 2, end: 3 }
/** ponytail: at most 40 photos, spread evenly over the trip. Let people choose them, if they ever want others */
export const MOST = 40

export type Scene = {
  kind: keyof typeof LENGTH
  start: number
  /** Which city of the trip */
  part: number
  photo?: Photo
  /** For a map: the walk from this place to the photo's */
  from?: string
}

/** The trip as a film: the cover, then the photos in the order they were taken, with the way between two places on a map. */
export function scenesOf(sorted: Photo[][], parts: Part[], cover?: Photo): Scene[] {
  const all = sorted.flatMap((photos, part) => photos.filter((photo) => !isAway(photo, parts)).map((photo) => ({ photo, part })))
  const picked = all.length > MOST ? Array.from({ length: MOST }, (_, i) => all[Math.floor((i * all.length) / MOST)]) : all
  const scenes: Omit<Scene, 'start'>[] = [{ kind: 'title', part: 0, photo: cover ?? picked[0]?.photo }]
  picked.forEach(({ photo, part }, i) => {
    const before = picked[i - 1]
    if (parts.length > 1 && before?.part !== part) scenes.push({ kind: 'city', part })
    else if (before?.photo.place && photo.place && before.photo.place !== photo.place) scenes.push({ kind: 'map', part, from: before.photo.place, photo })
    scenes.push({ kind: 'photo', part, photo })
  })
  scenes.push({ kind: 'end', part: parts.length - 1 })
  let start = 0
  return scenes.map((scene) => {
    const timed = { ...scene, start }
    start += LENGTH[scene.kind]
    return timed
  })
}

export const lengthOf = (scenes: Scene[]) => (scenes.length ? scenes.at(-1)!.start + LENGTH.end : 0)

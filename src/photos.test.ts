import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planDays, schedule } from './plan.ts'
import { isAway, matchShot, readShot, sortPhotos } from './photos.ts'
import type { Part, Photo } from './trips.ts'

/** What a camera writes: the date, and the place in degrees, minutes and seconds */
function photo(isLittle: boolean, taken: string, north: number[], east: number[], refs = 'NE') {
  const view = new DataView(new ArrayBuffer(400))
  const text = (at: number, value: string) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)))
  const T = 40 // after some other bytes, as in a HEIC
  text(20, 'E Exif')
  text(T - 6, 'Exif\0\0')
  text(T, isLittle ? 'II*\0' : 'MM\0*')
  const long = (at: number, value: number) => view.setUint32(T + at, value, isLittle)
  const list = (at: number, fields: [number, number | string][]) => {
    view.setUint16(T + at, fields.length, isLittle)
    fields.forEach(([field, value], i) => {
      view.setUint16(T + at + 2 + i * 12, field, isLittle)
      if (typeof value === 'string') text(T + at + 10 + i * 12, value)
      else long(at + 10 + i * 12, value)
    })
  }
  long(4, 8)
  list(8, [[0x8769, 50], [0x8825, 80]])
  list(50, [[0x9003, 150]])
  list(80, [[1, refs[0]], [2, 200], [3, refs[1]], [4, 230]])
  text(T + 150, taken)
  for (const [at, parts] of [[200, north], [230, east]] as const)
    parts.forEach((part, i) => {
      long(at + i * 8, part * 100)
      long(at + i * 8 + 4, 100)
    })
  return view.buffer
}

test('reads when and where a photo was taken', () => {
  for (const isLittle of [true, false]) {
    const { date, time, at } = readShot(photo(isLittle, '2027:05:14 10:15:30', [46, 2, 56.4], [14, 30, 36]))
    assert.deepEqual([date, time, at?.map((n) => n.toFixed(3))], ['2027-05-14', 615, ['46.049', '14.510']])
  }
  assert.deepEqual(readShot(photo(true, '2027:05:14 10:15:30', [33, 30, 0], [70, 30, 0], 'SW')).at, [-33.5, -70.5])
  // Hidden by the phone, never set, cut off, and no photo at all
  assert.equal(readShot(photo(true, '2027:05:14 10:15:30', [0, 0, 0], [0, 0, 0])).at, undefined)
  assert.deepEqual(readShot(photo(true, '0000:00:00 00:00:00', [0, 0, 0], [0, 0, 0])), {})
  assert.deepEqual(readShot(photo(true, '2027:05:14 10:15:30', [46, 2, 56], [14, 30, 36]).slice(0, 120)), {})
  assert.deepEqual(readShot(new ArrayBuffer(0)), {})
})

const part = (id: string, city: string, start: string, end: string, kept: string[]): Part =>
  ({ id, city, dates: { start, end }, kept, plan: null, progress: null, dismissed: [] })
const parts = [
  part('a', 'copenhagen', '2027-05-14', '2027-05-15', ['round-tower', 'designmuseum']),
  part('b', 'ljubljana', '2027-05-15', '2027-05-16', ['plecnik-house', 'ljubljana-castle']),
]
const plans = parts.map(({ kept }) => {
  const days = [0, 1].map(() => ({ start: 540, stops: 4, walk: 20 }))
  return planDays(kept, days).map((ids, i) => schedule(ids, days[i]))
})
const castle: [number, number] = [46.0489, 14.5085]

test('puts a photo at its place', () => {
  // Near a place, whatever the plan says
  assert.deepEqual(matchShot({ date: '2027-05-16', time: 1300, at: castle }, parts, plans), { part: 'b', place: 'ljubljana-castle' })
  // Or near one that they didn't keep, even though the castle isn't far
  assert.deepEqual(matchShot({ date: '2027-05-16', time: 600, at: [46.0512, 14.509] }, parts, plans), { part: 'b', place: 'central-market' })
  // Without dates on the photo, the spot still tells the city
  assert.deepEqual(matchShot({ at: [46.08, 14.48] }, parts, plans), { part: 'b' })
  // On the day between two cities
  assert.deepEqual(matchShot({ date: '2027-05-15', time: 1200, at: [55.7, 12.56] }, parts, plans), { part: 'a' })
  // Without a spot, the plan tells
  const day = plans[0].findIndex((stops) => stops.length > 0)
  const { place, arrive } = plans[0][day][0]
  const date = ['2027-05-14', '2027-05-15'][day]
  assert.deepEqual(matchShot({ date, time: arrive + 10 }, [parts[0]], [plans[0]]), { part: 'a', place: place.id })
  assert.deepEqual(matchShot({ date, time: 1380 }, [parts[0]], [plans[0]]), { part: 'a' })
  assert.deepEqual(matchShot({}, [parts[0]], [plans[0]]), { part: 'a' })
})

test('sorts photos by time, and keeps those of a city that was taken out', () => {
  const at = (id: string, time?: number, more: Partial<Photo> = {}): Photo => ({ id, part: 'b', shape: 1, ...(time && { date: '2027-05-16', time }), ...more })
  const sorted = sortPhotos([at('late', 1200), at('unknown'), at('early', 65), at('gone', 600, { part: 'x' })], parts, plans)
  assert.deepEqual(sorted.map((photos) => photos.map(({ id }) => id)), [['gone'], ['early', 'late', 'unknown']])
})

test('photos from before or after the trip go last, and a trip without dates keeps them all', () => {
  const at = (id: string, date: string, time = 600): Photo => ({ id, part: 'b', shape: 1, date, time })
  const photos = [at('before', '2025-01-01'), at('on', '2027-05-16'), at('later', '2027-06-01'), at('early', '2027-05-15', 65)]
  assert.deepEqual(sortPhotos(photos, parts, plans)[1].map(({ id }) => id), ['early', 'on', 'before', 'later'])
  assert.ok(isAway(photos[0], parts))
  assert.ok(!isAway(photos[1], parts) && !isAway({}, parts))
  assert.ok(!isAway(photos[0], [part('x', 'ljubljana', '2100-01-01', '2100-01-03', [])]))
})

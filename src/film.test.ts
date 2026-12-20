import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LENGTH, MOST, lengthOf, scenesOf } from './film.ts'
import type { Part, Photo } from './trips.ts'

const part = (id: string, start: string, end: string) => ({ id, city: id, dates: { start, end }, kept: [] }) as unknown as Part
const shot = (id: string, part: string, date: string, place?: string): Photo => ({ id, part, date, place, shape: 1.5 })

test('the film shows the way between two places, a new city, and leaves out photos from before the trip', () => {
  const parts = [part('copenhagen', '2027-05-14', '2027-05-15'), part('ljubljana', '2027-05-16', '2027-05-17')]
  const sorted = [
    [shot('a', 'copenhagen', '2027-05-14', 'tivoli'), shot('b', 'copenhagen', '2027-05-14', 'tivoli'), shot('c', 'copenhagen', '2027-05-15', 'nyhavn'), shot('old', 'copenhagen', '2025-01-01')],
    [shot('d', 'ljubljana', '2027-05-16', 'ljubljana-castle')],
  ]
  const scenes = scenesOf(sorted, parts)
  assert.deepEqual(scenes.map(({ kind, photo, from }) => [kind, photo?.id, from].filter(Boolean).join(' ')), [
    'title a', 'city', 'photo a', 'photo b', 'map c tivoli', 'photo c', 'city', 'photo d', 'end',
  ])
  assert.equal(scenes[2].start, LENGTH.title + LENGTH.city)
  assert.equal(lengthOf(scenes), 3 + 1.5 * 2 + 2.5 * 4 + 2 + 5)
})

test('a long trip keeps the film short, with photos from all of it', () => {
  const parts = [part('ljubljana', '2027-05-01', '2027-05-30')]
  const photos = Array.from({ length: 300 }, (_, i) => shot(String(i), 'ljubljana', '2027-05-10'))
  const shown = scenesOf([photos], parts).filter(({ kind }) => kind === 'photo')
  assert.equal(shown.length, MOST)
  assert.deepEqual([shown[0].photo?.id, shown.at(-1)?.photo?.id], ['0', '292'])
})

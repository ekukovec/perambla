import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copenhagen } from './cities/copenhagen.ts'
import { findHotel, withWalks } from './hotel.ts'

const at: [number, number] = [55.68, 12.57]

test('a search gives each hotel once, and addresses a name', async (t) => {
  const result = (place_id: number, name: string) => ({ place_id, name, lat: '55.68', lon: '12.57', address: { road: 'Gade', house_number: '5' } })
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([result(1, 'Hotel'), result(2, 'Hotel'), result(3, '')]))
  const found = await findHotel(copenhagen, 'Hotel & Gade')
  assert.deepEqual(found.map(({ id, name, address }) => [id, name, address]), [[1, 'Hotel', 'Gade 5'], [3, 'Gade 5', '']])
  assert.match(String(fetch.mock.calls[0].arguments[0]), /q=Hotel\+%26\+Gade&.*viewbox=12\.505%2C55\.73%2C12\.63/)
  fetch.mock.mockImplementation(async () => { throw new Error('offline') })
  await assert.rejects(findHotel(copenhagen, 'x'), (status) => status === 0)
})

test('walks are read for the right place, with the ferry apart', async (t) => {
  const step = (name: string, mode: string, distance: number, duration: number, coordinates: number[][]) => ({ name, mode, distance, duration, geometry: { coordinates } })
  const there = { duration: 900, steps: [step('A', 'walking', 400, 300, [[12.57, 55.68], [12.571, 55.68], [12.572, 55.68]]), step('', 'ferry', 900, 300, [[12.572, 55.68], [12.58, 55.69]]), step('B', 'walking', 30, 300, [[12.58, 55.69]])] }
  const legs = copenhagen.places.flatMap(() => [there, { duration: 1, steps: [] }])
  t.mock.method(globalThis, 'fetch', async () => Response.json({ routes: [{ legs }] }))
  const { walks } = await withWalks(copenhagen, { id: 1, name: 'Hotel', address: '', at })
  assert.equal(Object.keys(walks).length, copenhagen.places.length)
  const { walk, ferry, streets, path } = walks['round-tower']
  assert.deepEqual([walk, ferry, streets, path.length], [10, 5, ['A'], 3]) // the point halfway a straight line is left out
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copenhagen } from './cities/copenhagen.ts'
import { findHotel } from './hotel.ts'

test('a search gives each hotel once, and addresses a name', async (t) => {
  const result = (place_id: number, name: string) => ({ place_id, name, lat: '55.68', lon: '12.57', address: { road: 'Gade', house_number: '5' } })
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([result(1, 'Hotel'), result(2, 'Hotel'), result(3, '')]))
  const found = await findHotel(copenhagen, 'Hotel & Gade')
  assert.deepEqual(found.map(({ id, name, address }) => [id, name, address]), [[1, 'Hotel', 'Gade 5'], [3, 'Gade 5', '']])
  assert.match(String(fetch.mock.calls[0].arguments[0]), /q=Hotel\+%26\+Gade&.*viewbox=12\.4\d+%2C55\.7\d+%2C12\.7/)
  fetch.mock.mockImplementation(async () => { throw new Error('offline') })
  await assert.rejects(findHotel(copenhagen, 'x'), (status) => status === 0)
})

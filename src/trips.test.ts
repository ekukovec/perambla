import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeTrips, readTrip, type Trip } from './trips.ts'

const trip = (id: string, changes: Partial<Trip> = {}): Trip => ({
  id,
  city: 'copenhagen',
  dates: { start: '2027-05-14', end: '2027-05-16' },
  kept: [],
  plan: null,
  progress: null,
  dismissed: [],
  updated: 1,
  ...changes,
})
const dirty = { dirty: true, updated: 2 }

test('a sync takes the server’s version, but keeps what changed in the meantime', () => {
  const [sent, clean, old] = [trip('a', dirty), trip('b'), trip('c', dirty)]
  const changedSince = trip('c', { ...dirty, updated: 3 })
  const server = [trip('a', { updated: 2 }), trip('b', { updated: 5 }), trip('c', { updated: 2 }), trip('d')]
  const merged = mergeTrips([sent, clean, changedSince], [sent, old], server)
  assert.deepEqual(merged.map(({ id, updated }) => [id, updated]), [['a', 2], ['b', 5], ['d', 1], ['c', 3]])
})

test('a change the server didn’t save stays here to be sent again', () => {
  const unsaved = trip('a', dirty)
  assert.deepEqual(mergeTrips([unsaved], [unsaved], []), [unsaved])
  assert.deepEqual(mergeTrips([trip('b')], [], []), [], 'but a trip that was synced before is gone')
})

test('trips are copied clean, and broken ones refused', () => {
  const good = trip('a', { kept: ['hart'], plan: { for: 'x', days: [['hart']] }, progress: { date: '2027-05-14', done: ['hart'], at: 600 } })
  assert.deepEqual(readTrip(JSON.parse(JSON.stringify({ ...good, extra: 1 }))), { ...good, progress: { ...good.progress, from: undefined } })
  for (const bad of [null, {}, { ...good, id: 'A b' }, { ...good, kept: [1] }, { ...good, dates: { start: 'x', end: 'y' } }, { ...good, updated: '1' }, { ...good, plan: {} }])
    assert.equal(readTrip(bad), undefined)
})

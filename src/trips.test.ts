import assert from 'node:assert/strict'
import { test } from 'node:test'
import { madeFor, mergeTrip, mergeTrips, moveDates, plain, readTrip, withoutUnused, type Trip } from './trips.ts'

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

test('two people change the same trip, and nothing gets lost', () => {
  const base = trip('a', { kept: ['hart', 'glyptotek'], arrive: 600 })
  const dates = { start: '2027-05-13', end: '2027-05-16' }
  const mine = { ...base, kept: ['glyptotek', 'round-tower'], depart: 1020, updated: 5 }
  const theirs = { ...base, kept: ['hart', 'glyptotek', 'assistens'], dates, arrive: undefined, updated: 3 }
  const merged = { ...base, kept: ['glyptotek', 'assistens', 'round-tower'], dates, arrive: undefined, depart: 1020, updated: 5 }
  assert.deepEqual(mergeTrip(base, mine, theirs), merged)
  assert.deepEqual(mergeTrip(base, mine, merged), merged, 'sending it twice changes nothing')
  // Both changed the same thing
  assert.deepEqual(mergeTrip(base, { ...base, arrive: 660 }, { ...base, arrive: 720 }).arrive, 660)
  const deleted = trip('a', { deleted: true })
  assert.deepEqual(mergeTrip(base, mine, deleted), deleted)
  assert.deepEqual(mergeTrip(base, deleted, theirs), deleted)
})

test('a sync takes the server’s version, but keeps what changed in the meantime', () => {
  const old = trip('c', { ...dirty, kept: ['hart'], base: trip('c') })
  const [sent, clean, changedSince] = [trip('a', dirty), trip('b'), { ...old, kept: [], updated: 3 }]
  const group = { people: [{ id: 'X', name: 'Anna' }] }
  const server = [trip('a', { updated: 2 }), trip('b', { updated: 5 }), trip('c', { kept: ['hart', 'glyptotek'], updated: 2, group }), trip('d')]
  const merged = mergeTrips([sent, clean, changedSince], [sent, old], server)
  assert.deepEqual(merged.map(({ id, updated, dirty }) => [id, updated, dirty]), [['a', 2, undefined], ['b', 5, undefined], ['c', 3, true], ['d', 1, undefined]])
  assert.deepEqual(merged[2].kept, ['glyptotek'])
  assert.deepEqual(merged[2].base, plain(server[2]))
  assert.equal(merged[2].group, group)
  assert.equal(merged[1].kept, clean.kept, 'unchanged parts stay the same objects')
})

test('a change the server didn’t save stays here to be sent again', () => {
  const unsaved = trip('a', dirty)
  assert.deepEqual(mergeTrips([unsaved], [], []), [unsaved])
  assert.deepEqual(mergeTrips([trip('b')], [], []), [], 'but a trip that was synced before is gone')
  const left = trip('b', { ...dirty, base: trip('b') })
  assert.deepEqual(mergeTrips([left], [], []), [], 'also one that was changed since')
  const refused = { ...left, arrive: 600 }
  const [again] = mergeTrips([refused], [], [trip('b', { depart: 900 })])
  assert.deepEqual([again.arrive, again.depart, again.dirty], [600, 900, true])
})

test('trips are copied clean, and broken ones refused', () => {
  const good = trip('a', { kept: ['hart'], plan: { for: 'x', days: [['hart']] }, progress: { date: '2027-05-14', done: ['hart'], at: 600 } })
  assert.deepEqual(readTrip(JSON.parse(JSON.stringify({ ...good, extra: 1 }))), { ...good, progress: { ...good.progress, from: undefined } })
  const hotel = { name: 'Hotel', at: [55.6, 12.5] as [number, number] }
  const stay = trip('a', { people: { adults: 2, children: 0 }, pace: 'calm', hotel, arrive: 0, depart: 1020 })
  assert.deepEqual(readTrip(JSON.parse(JSON.stringify({ ...stay, hotel: { ...hotel, extra: 1 } }))), stay)
  for (const bad of [{ hotel: {} }, { hotel: { ...hotel, at: ['x', 1] } }, { hotel: { ...hotel, at: [95, 1] } }, { arrive: 1440 }, { depart: '17:00' }, { pace: 'fast' }, { pace: 'toString' }, { people: {} }, { people: { adults: 0, children: 1 } }, { people: { adults: 1, children: 99 } }])
    assert.equal(readTrip({ ...good, ...bad }), undefined)
  const shared = trip('a', { ...dirty, base: trip('a'), group: { people: [{ id: 'X1', name: 'Anna' }], travel: { start: 9, stops: 3, walk: 15 }, invite: 'abc' } })
  assert.deepEqual(readTrip(JSON.parse(JSON.stringify(shared))), shared)
  assert.deepEqual(readTrip({ ...shared, base: { id: 5 }, group: { people: [{ id: 'X1' }] } }), trip('a', dirty))
  for (const bad of [null, {}, { ...good, id: 'A b' }, { ...good, kept: [1] }, { ...good, dates: { start: 'x', end: 'y' } }, { ...good, updated: '1' }, { ...good, plan: {} }])
    assert.equal(readTrip(bad), undefined)
})

test('days arranged by hand survive new dates, but not a different length', () => {
  const dates = { start: '2100-01-01', end: '2100-01-02' }
  const planned = trip('a', { dates, kept: ['hart'], plan: { for: madeFor(dates, ['hart']), days: [[], ['hart']] } })
  const moved = { ...planned, ...moveDates(planned, { start: '2027-05-14', end: '2027-05-15' }) }
  assert.deepEqual(moved.plan, { for: madeFor(moved.dates, ['hart']), days: [[], ['hart']] })
  assert.equal(moveDates(planned, { start: '2027-05-14', end: '2027-05-16' }).plan, undefined)
})

test('a trip keeps its city and the places that aren’t in a guide', () => {
  const town = { name: 'Trieste', country: 'Italy', at: [45.65, 13.777] as [number, number], zone: 'Europe/Rome' }
  const place = (id: string) => ({ id, name: 'Canal Grande', kind: 'See' as const, at: town.at, why: '', stay: 20, outdoor: true as const })
  const base = trip('a', { city: 'g1', town, kept: ['g1-a'], added: [place('g1-a')] })
  assert.deepEqual(readTrip(JSON.parse(JSON.stringify({ ...base, added: [{ ...place('g1-a'), extra: 1 }] }))), base)
  assert.equal(readTrip({ ...base, added: [place('g1-a'), { ...place('g1-b'), stay: 'long' }, null] })!.added!.length, 1)
  for (const bad of [{ ...town, zone: 'Nowhere/At all' }, { ...town, at: [1] }, { ...town, name: '' }, 'Trieste']) assert.equal(readTrip({ ...base, town: bad }), undefined)
  // Both keep something new
  const [mine, theirs] = ['g1-b', 'g1-c'].map((id) => ({ ...base, kept: ['g1-a', id], added: [place('g1-a'), place(id)] }))
  const merged = mergeTrip(base, mine, theirs)
  assert.deepEqual([merged.kept, merged.added!.map(({ id }) => id)], [['g1-a', 'g1-c', 'g1-b'], ['g1-a', 'g1-c', 'g1-b']])
  const many = Array.from({ length: 160 }, (_, i) => place(`g1-${i}`))
  const left = withoutUnused(many, ['g1-3'])
  assert.deepEqual([left.length, left[0].id, left[1].id], [150, 'g1-3', 'g1-11'])
})

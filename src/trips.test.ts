import assert from 'node:assert/strict'
import { test } from 'node:test'
import { someday } from './dates.ts'
import { UNSAVED_FOR, codeOf, isExpired, mergeTrip, mergeTrips, overlapping, plain, readTrip, timeLeft, withoutUnused, type Part, type Trip } from './trips.ts'

const part = (changes: Partial<Part> = {}): Part => ({
  id: 'p',
  city: 'copenhagen',
  dates: { start: '2027-05-14', end: '2027-05-16' },
  kept: [],
  plan: null,
  progress: null,
  dismissed: [],
  ...changes,
})
const trip = (id: string, changes: Partial<Part> = {}, more: Partial<Trip> = {}): Trip => ({ id, parts: [part(changes)], updated: 1, ...more })
/** Something else about its first city */
const change = (trip: Trip, changes: Partial<Part>, updated = trip.updated): Trip => ({ ...trip, updated, parts: trip.parts.with(0, { ...trip.parts[0], ...changes }) })
const copy = (value: unknown) => JSON.parse(JSON.stringify(value))
const dirty = { dirty: true, updated: 2 }

test('two people change the same trip, and nothing gets lost', () => {
  const base = trip('a', { kept: ['hart', 'glyptotek'], arrive: 600 })
  const dates = { start: '2027-05-13', end: '2027-05-16' }
  const mine = change(base, { kept: ['glyptotek', 'round-tower'], depart: 1020 }, 5)
  const theirs = change(base, { kept: ['hart', 'glyptotek', 'assistens'], dates, arrive: undefined }, 3)
  const merged = change(base, { kept: ['glyptotek', 'assistens', 'round-tower'], dates, arrive: undefined, depart: 1020 }, 5)
  assert.deepEqual(mergeTrip(base, mine, theirs), merged)
  assert.deepEqual(mergeTrip(base, mine, merged), merged, 'sending it twice changes nothing')
  // Both changed the same thing
  assert.deepEqual(mergeTrip(base, change(base, { arrive: 660 }), change(base, { arrive: 720 })).parts[0].arrive, 660)
  const deleted = trip('a', {}, { deleted: true })
  assert.deepEqual(mergeTrip(base, mine, deleted), deleted)
  assert.deepEqual(mergeTrip(base, deleted, theirs), deleted)
})

test('a sync takes the server’s version, but keeps what changed in the meantime', () => {
  const old = trip('c', { kept: ['hart'] }, { ...dirty, base: trip('c') })
  const [sent, clean, changedSince] = [trip('a', {}, dirty), trip('b'), change(old, { kept: [] }, 3)]
  const group = { people: [{ id: 'X', name: 'Anna' }] }
  const server = [trip('a', {}, { updated: 2 }), trip('b', { arrive: 600 }, { updated: 5 }), trip('c', { kept: ['hart', 'glyptotek'] }, { updated: 2, group }), trip('d')]
  const merged = mergeTrips([sent, clean, changedSince], [sent, old], server)
  assert.deepEqual(merged.map(({ id, updated, dirty }) => [id, updated, dirty]), [['a', 2, undefined], ['b', 5, undefined], ['c', 3, true], ['d', 1, undefined]])
  assert.deepEqual(merged[2].parts[0].kept, ['glyptotek'])
  assert.deepEqual(merged[2].base, plain(server[2]))
  assert.equal(merged[2].group, group)
  assert.equal(merged[1].parts[0].kept, clean.parts[0].kept, 'unchanged parts stay the same objects')
})

test('a change the server didn’t save stays here to be sent again', () => {
  const unsaved = trip('a', {}, dirty)
  assert.deepEqual(mergeTrips([unsaved], [], []), [unsaved])
  assert.deepEqual(mergeTrips([trip('b')], [], []), [], 'but a trip that was synced before is gone')
  const left = trip('b', {}, { ...dirty, base: trip('b') })
  assert.deepEqual(mergeTrips([left], [], []), [], 'also one that was changed since')
  const refused = change(left, { arrive: 600 })
  const [again] = mergeTrips([refused], [], [trip('b', { depart: 900 })])
  assert.deepEqual([again.parts[0].arrive, again.parts[0].depart, again.dirty], [600, 900, true])
})

test('trips are copied clean, and broken ones refused', () => {
  const good = trip('a', { kept: ['hart'], plan: { for: 'x', days: [['hart']] }, progress: { date: '2027-05-14', done: ['hart'], at: 600 } })
  assert.deepEqual(copy(readTrip(copy({ ...change(good, { extra: 1 } as object), extra: 1 }))), copy(good))
  const hotel = { name: 'Hotel', at: [55.6, 12.5] as [number, number] }
  const way = { from: 'o', by: 'train' as const, leaves: 850, arrives: 965, note: 'IC 311' }
  const stay = trip('a', { hotel, way, arrive: 0, depart: 1020 }, { people: { adults: 2, children: 0 }, pace: 'calm' })
  assert.deepEqual(readTrip(copy(change(stay, { hotel: { ...hotel, extra: 1 } as Part['hotel'] }))), stay)
  for (const bad of [{ hotel: {} }, { hotel: { ...hotel, at: ['x', 1] } }, { hotel: { ...hotel, at: [95, 1] } }, { arrive: 1440 }, { depart: '17:00' }, { kept: [1] }, { dates: { start: 'x', end: 'y' } }, { plan: {} }])
    assert.equal(readTrip(change(good, bad as object)), undefined)
  for (const bad of [{ pace: 'fast' }, { pace: 'toString' }, { people: {} }, { people: { adults: 0, children: 1 } }, { people: { adults: 1, children: 99 } }, { id: 'A b' }, { updated: '1' }, { parts: [] }, { parts: [part(), part()] }, { parts: [part(), null] }])
    assert.equal(readTrip({ ...good, ...bad }), undefined)
  // A way it can't read, such as one a later version knows, is left out, and the rest of the trip stays
  for (const bad of [{ ...way, by: 'balloon' }, { ...way, leaves: -1 }]) assert.deepEqual(readTrip(copy(change(stay, { way: bad as never }))), copy(change(stay, { way: undefined })))
  const shared = trip('a', {}, { ...dirty, base: trip('a'), group: { people: [{ id: 'X1', name: 'Anna' }], travel: { start: 9, stops: 3, walk: 15 }, invite: 'abc' } })
  assert.deepEqual(readTrip(copy(shared)), shared)
  assert.deepEqual(readTrip({ ...shared, base: { id: 5 }, group: { people: [{ id: 'X1' }] } }), trip('a', {}, dirty))
  for (const bad of [null, {}]) assert.equal(readTrip(bad), undefined)
})

test('a trip from before there could be several cities still opens, the same way everywhere', () => {
  const old = { id: 'a', city: 'copenhagen', dates: part().dates, kept: ['hart'], people: { adults: 2, children: 1 }, plan: null, progress: null, dismissed: [], updated: 4 }
  const read = trip('a', { id: 'a', kept: ['hart'] }, { people: { adults: 2, children: 1 }, updated: 4 })
  assert.deepEqual(readTrip({ ...old, dirty: true, base: old }), { ...read, dirty: true, base: read })
})

test('two people change the cities of a trip', () => {
  const [a, b, c, d] = ['2027-05-14', '2027-05-16', '2027-05-18', '2027-05-20'].map((start, i) => part({ id: 'abcd'[i], dates: { start, end: start } }))
  const of = (...parts: Part[]): Trip => ({ id: 't', parts, updated: 1 })
  const ids = (trip: Trip) => trip.parts.map(({ id }) => id).join('')
  assert.equal(ids(mergeTrip(of(a, b), of(a, b, d), of(a, b, c))), 'abcd', 'both added one')
  assert.equal(ids(mergeTrip(of(a, b, c), of(a, c), of(a, b))), 'a', 'each took one out')
  assert.equal(ids(mergeTrip(of(a, b), of(a), of(b))), 'b', 'but never all of them')
  const merged = mergeTrip(of(a, b), of({ ...a, kept: ['hart'] }, b), of(a, { ...b, kept: ['glyptotek'] }))
  assert.deepEqual(merged.parts.map(({ kept }) => kept), [['hart'], ['glyptotek']])
  // New dates can change which one comes first
  assert.equal(ids(mergeTrip(of(a, b), of({ ...a, dates: c.dates }, b), of(a, b))), 'ba')
})

test('times and notes are merged stop by stop, and cleaned', () => {
  const base = trip('a', { kept: ['hart', 'glyptotek'], details: { hart: { time: 600, note: 'Window seat' }, glyptotek: { note: 'Free today' } } })
  const mine = change(base, { details: { hart: { time: 660, note: 'Window seat' }, glyptotek: { note: 'Free today' } } })
  const theirs = change(base, { details: { hart: { time: 600, note: 'Window seat' }, assistens: { time: 900 } } })
  assert.deepEqual(readTrip(mergeTrip(base, mine, theirs))!.parts[0].details, { hart: { time: 660, note: 'Window seat' }, assistens: { time: 900 } })
  assert.deepEqual(readTrip(mergeTrip(base, theirs, mine))!.parts[0].details, { hart: { time: 660, note: 'Window seat' }, assistens: { time: 900 } }, 'a note taken away stays away')
  const read = (details: unknown) => readTrip(change(base, { details: details as Part['details'] }))!.parts[0].details
  assert.deepEqual(read({ hart: { time: 1500 }, 'B d': { time: 5 }, glyptotek: { note: 'x'.repeat(2000), time: 0, extra: 1 }, assistens: {} }), { glyptotek: { time: 0, note: 'x'.repeat(1000) } })
  assert.equal(read([]), undefined)
})

test('a trip keeps its city and the places that aren’t in a guide', () => {
  const town = { name: 'Trieste', country: 'Italy', at: [45.65, 13.777] as [number, number], zone: 'Europe/Rome' }
  const place = (id: string) => ({ id, name: 'Canal Grande', kind: 'See' as const, at: town.at, why: '', stay: 20, outdoor: true as const })
  const base = trip('a', { city: 'g1', town, kept: ['g1-a'], added: [place('g1-a')] })
  assert.deepEqual(readTrip(copy(change(base, { added: [{ ...place('g1-a'), extra: 1 } as never] }))), base)
  assert.equal(readTrip(change(base, { added: [place('g1-a'), { ...place('g1-b'), stay: 'long' }, null] as never }))!.parts[0].added!.length, 1)
  for (const bad of [{ ...town, zone: 'Nowhere/At all' }, { ...town, at: [1] }, { ...town, name: '' }, 'Trieste']) assert.equal(readTrip(change(base, { town: bad as never })), undefined)
  // Both keep something new
  const [mine, theirs] = ['g1-b', 'g1-c'].map((id) => change(base, { kept: ['g1-a', id], added: [place('g1-a'), place(id)] }))
  const [merged] = mergeTrip(base, mine, theirs).parts
  assert.deepEqual([merged.kept, merged.added!.map(({ id }) => id)], [['g1-a', 'g1-c', 'g1-b'], ['g1-a', 'g1-c', 'g1-b']])
  const many = Array.from({ length: 160 }, (_, i) => place(`g1-${i}`))
  const left = withoutUnused(many, ['g1-3'])
  assert.deepEqual([left.length, left[0].id, left[1].id], [150, 'g1-3', 'g1-11'])
})

test('notes, lists, bookings and costs are merged one by one, and cleaned', () => {
  const item = (id: string, text: string, done?: true) => ({ id, list: 'pack' as const, text, ...(done && { done }) })
  const cost = { id: 'c', name: 'Dinner', cents: 8400, by: 'X1', for: ['X1', 'X2'] }
  const base = trip('a', {}, { items: [item('a', 'Shoes'), item('b', 'Camera'), item('c', 'Hat')], costs: [cost] })
  const mine = { ...base, items: [item('a', 'Shoes', true), item('c', 'Hat'), item('d', 'Map')], currency: 'DKK' }
  const theirs = { ...base, items: [item('b', 'Film camera'), item('c', 'Sun hat'), item('e', 'Book')], costs: [] }
  const merged = mergeTrip(base, mine, theirs)
  // Shoes were ticked here and taken out there, the camera the other way round
  assert.deepEqual(merged.items, [item('c', 'Sun hat'), item('e', 'Book'), item('a', 'Shoes', true), item('d', 'Map')])
  assert.deepEqual([merged.costs, merged.currency], [undefined, 'DKK'])
  assert.deepEqual(mergeTrip(base, mine, merged).items, merged.items, 'sending it twice changes nothing')

  const booking = { id: 'h', name: 'Hotel Park', about: 'hotel-p', date: '2027-05-14', end: '2027-05-16', time: 660, note: '48213', file: { id: 'f', type: 'application/pdf' } }
  const full = trip('a', {}, { notes: [{ id: 'n', text: 'Potica', by: 'X1', day: '2027-05-14' }], items: [item('a', 'Shoes', true)], bookings: [booking], costs: [cost], currency: 'DKK' })
  assert.deepEqual(readTrip(copy(full)), full)
  const bad = { notes: [{ id: 'n', text: '' }, null], items: [{ id: 'a', list: 'x', text: 'Shoes' }], costs: [{ ...cost, cents: 1.5 }, { ...cost, cents: -5 }, { ...cost, for: [] }], bookings: [{ ...booking, time: 2000, file: { id: '../x', type: 'a' }, date: 'soon' }], currency: 'euro' }
  assert.deepEqual(readTrip({ ...trip('a'), ...bad }), trip('a', {}, { bookings: [{ id: 'h', name: 'Hotel Park', about: 'hotel-p', end: '2027-05-16', note: '48213' }] }))
})

test('a trip saved before short hops, day outs and seasons reads exactly as it was', () => {
  // As localStorage and the server had it on 18 December 2026
  const saved = {
    id: 'b8f0',
    parts: [
      { id: 'p1', city: 'ljubljana', dates: { start: '2027-06-01', end: '2027-06-03' }, kept: ['preseren-square', 'tivoli'], details: { tivoli: { time: 600, note: 'Picnic' } }, hotel: { name: 'Hotel Cubo', at: [46.05, 14.5] }, arrive: 660, plan: { for: '2027-06-01 3 preseren-square tivoli', days: [['tivoli'], ['preseren-square'], []] }, progress: null, dismissed: [] },
      { id: 'p2', city: 'piran', dates: { start: '2027-06-03', end: '2027-06-06' }, kept: ['punta', 'koper-beach', 'gostilna-bujol'], way: { from: 'p1', by: 'bus', leaves: 900, note: 'Arriva' }, depart: 1020, plan: null, progress: { date: '2027-06-04', done: ['punta'], at: 700 }, dismissed: ['rain-1'] },
    ],
    people: { adults: 2, children: 0 },
    pace: 'calm',
    notes: [{ id: 'n1', text: 'Swim', day: '2027-06-04' }],
    updated: 1765000000000,
  }
  const read = readTrip(copy(saved))!
  assert.deepEqual(copy(read), saved)
  assert.deepEqual(readTrip(copy({ ...saved, dirty: true, base: saved }))!.base, read)
})

test('a day out is read one by one, never at the cost of the trip, and the last change wins', () => {
  const out = [{ day: 2, city: 'izola' }]
  const base = trip('a', { city: 'piran', out })
  assert.deepEqual(readTrip(copy(base)), base)
  const broken = [null, { day: -1, city: 'koper' }, { day: 1.5, city: 'koper' }, { day: 2, city: 'koper' }, { day: 3, city: 'izola' }, { day: 3, city: 'Koper!' }, { day: 4, city: 'koper', extra: 1 }]
  assert.deepEqual(readTrip(change(base, { out: [...out, ...broken] as never }))!.parts[0].out, [...out, { day: 4, city: 'koper' }])
  for (const bad of [[], 'izola', [null]]) assert.deepEqual(readTrip(change(base, { out: bad as never })), trip('a', { city: 'piran' }))
  // Someone on an older version doesn't know about it, and can't take it away
  assert.deepEqual(mergeTrip(trip('a', { city: 'piran' }), trip('a', { city: 'piran', kept: ['punta'] }), base).parts[0].out, out)
  assert.equal(mergeTrip(base, trip('a', { city: 'piran' }), base).parts[0].out, undefined)
})

test('a short address finds a plan by its first 8 characters or its whole id, and nothing else', () => {
  const id = '3f9a1c07-0000-4000-8000-00000000000a'
  for (const path of ['/p/3f9a1c07', '/p/3F9A1C07/', `/p/${id}`, `/p/${id.toUpperCase()}/`]) assert.ok(id.startsWith(codeOf(path)!), path)
  for (const path of ['/p/3f9a1c0', '/p/3f9a1c07a', '/p/3f9a1c07-0000', '/p/3f9a1c07//', '/p/zz9a1c07', '/p/', `/p/${id}x`, '/x/3f9a1c07']) assert.equal(codeOf(path), undefined, path)
})

test('one trip per date', () => {
  // Copenhagen 14 to 16 May
  const mine = trip('mine')
  const at = (start: string, end: string) => overlapping([mine], { start, end }).map(({ id }) => id)
  assert.deepEqual(at('2027-05-10', '2027-05-13'), [], 'ending the day before')
  assert.deepEqual(at('2027-05-17', '2027-05-20'), [], 'starting the day after')
  assert.deepEqual(at('2027-05-16', '2027-05-18'), ['mine'], 'starting on the day it ends')
  assert.deepEqual(at('2027-05-12', '2027-05-14'), ['mine'], 'ending on the day it starts')
  assert.deepEqual(at('2027-05-01', '2027-05-31'), ['mine'], 'all around it')
  const may = { start: '2027-05-15', end: '2027-05-15' }
  assert.deepEqual(overlapping([trip('graz', {}, { unsaved: true })], may).map(({ id }) => id), ['graz'], 'unsaved trips count')
  assert.deepEqual(overlapping([trip('undated', { dates: someday(3) })], may), [], 'undated trips never clash')
  assert.deepEqual(overlapping([mine], someday(3)), [], 'nor do undated dates')
  assert.deepEqual(overlapping([trip('gone', {}, { deleted: true })], may), [], 'deleted ones are gone')
  assert.deepEqual(overlapping([mine], may, 'mine'), [], 'the trip that changes is left out')
  // A trip someone shared with you is one of yours; theirs that you're not on aren't on this device to clash
  const shared = trip('shared', {}, { group: { people: [{ id: 'ana', name: 'Ana' }, { id: 'me', name: 'Me' }] } })
  assert.deepEqual(overlapping([shared], may).map(({ id }) => id), ['shared'])
})

test('unsaved trips go a day after their last change', () => {
  const graz = trip('graz', {}, { unsaved: true, updated: 1_000_000 })
  const later = (ms: number) => 1_000_000 + ms
  assert.equal(isExpired(graz, later(UNSAVED_FOR - 1)), false)
  assert.equal(isExpired(graz, later(UNSAVED_FOR)), true)
  assert.equal(isExpired({ ...graz, unsaved: undefined }, later(2 * UNSAVED_FOR)), false, 'saved trips stay')
  assert.equal(timeLeft(graz, later(0)), 'Deleted in 24 h')
  assert.equal(timeLeft(graz, later(UNSAVED_FOR - 40 * 60_000)), 'Deleted in 40 min')
  assert.equal(timeLeft(graz, later(UNSAVED_FOR - 30_000)), 'Deleted in a minute')
  assert.equal(readTrip(copy(graz))?.unsaved, true, 'kept on the device')
  assert.equal(plain(graz).unsaved, undefined, 'and never on the server')
})

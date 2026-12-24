import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countDown, nameOfTrip, phaseOf, publishLabel, toDo, tripRows, tripsFor, withChanges } from './account.ts'
import { someday } from './dates.ts'
import { UNSAVED_FOR, isExpired, type Part, type Trip } from './trips.ts'

const part = (id: string, city: string, start: string, end: string, kept: string[] = []): Part => ({
  id,
  city,
  dates: { start, end },
  kept,
  plan: null,
  progress: null,
  dismissed: [],
})
const trip: Trip = {
  id: 't',
  parts: [part('a', 'piran', '2027-07-05', '2027-07-07', ['tartini-square']), part('b', 'izola', '2027-07-07', '2027-07-10')],
  updated: 1,
}
const labels = (today: string) => tripRows(trip, today).map(({ label }) => label)

test('phase', () => {
  assert.equal(phaseOf(trip, '2027-07-04'), 'before')
  assert.equal(phaseOf(trip, '2027-07-05'), 'during')
  assert.equal(phaseOf(trip, '2027-07-10'), 'during', 'the last day is still part of it')
  assert.equal(phaseOf(trip, '2027-07-11'), 'after')
  assert.equal(phaseOf({ ...trip, parts: [{ ...trip.parts[0], dates: someday(3) }] }, '2101-01-01'), 'before', 'no dates')
})

test('rows in the order of the phase', () => {
  assert.deepEqual(labels('2027-07-01'), [
    'Places in Piran',
    'Places in Izola',
    'Tickets and bookings',
    'Lists',
    'Notes',
    'Plan together',
    'Costs',
    'Photos',
    'Put your plan online for Piran',
  ])
  assert.deepEqual(labels('2027-07-06').slice(0, 3), ['Tickets and bookings', 'Costs', 'Notes'])
  assert.deepEqual(labels('2027-07-20').slice(0, 3), ['Photos', 'Put your plan online for Piran', 'Costs'])
  assert.equal(labels('2027-07-20').length, 9, 'nothing is left out')
  const [places] = tripRows(trip, '2027-07-01')
  assert.deepEqual(places, { id: 'places', label: 'Places in Piran', href: '#places/t/piran', detail: '1 kept', part: 'a' })
})

test('a plan to put online, and one that is', () => {
  const [piran] = trip.parts
  assert.equal(publishLabel(trip, piran), 'Put your plan online for Piran')
  assert.equal(publishLabel(trip, piran, true), 'Your plan for Piran is online')
  assert.equal(publishLabel({ parts: [piran] }, piran), 'Put this plan online')
  assert.equal(publishLabel({ parts: [piran] }, piran, true), 'Your plan is online')
})

test('a new trip is unsaved until it is saved, and every change restarts its day', () => {
  const draft = { ...trip, updated: 0 }
  const kept = withChanges(draft, {}, 1000, true)
  assert.equal(kept.unsaved, true, 'the first change makes it')
  assert.equal(nameOfTrip(kept), 'Piran and Izola (not saved)')
  const later = withChanges(kept, { people: { adults: 2, children: 0 } }, 1000 + UNSAVED_FOR - 1, false)
  assert.equal(later.unsaved, true)
  assert.equal(isExpired(later, 1000 + UNSAVED_FOR + 60_000), false, 'a day from the last change, not the first')
  const saved = withChanges(later, { unsaved: undefined }, 2000 + UNSAVED_FOR, false)
  assert.equal('unsaved' in saved, false)
  assert.equal(nameOfTrip(saved), 'Piran and Izola')
  assert.equal(withChanges(trip, {}, 5, false).unsaved, undefined, 'trips people already have count as saved')
})

test('after the trip, Costs says who still owes whom', () => {
  const group = { people: [{ id: 'ana', name: 'Ana' }, { id: 'marko', name: 'Marko' }] }
  const shared = { ...trip, group, costs: [{ id: 'c', name: 'Dinner', cents: 4800, by: 'marko', for: ['ana', 'marko'] }] }
  const costs = (today: string) => tripRows(shared, today).find(({ id }) => id === 'costs')?.detail
  assert.match(costs('2027-07-20')!, /^Ana owes Marko /)
  assert.doesNotMatch(costs('2027-07-01')!, /owes/, 'before, the total')
})

test('what a trip still needs, and how soon it starts', () => {
  assert.deepEqual(
    toDo({ ...trip, people: { adults: 2, children: 0 } }).map(({ text, href }) => `${text} ${href}`),
    ['Choose places for Izola #places/t/izola', 'Add your hotel in Piran #stay', 'Add how you get to Izola #way', 'Plan it with the others #together'],
  )
  assert.equal(countDown(trip, '2027-07-03'), 'In 2 days')
  assert.equal(countDown(trip, '2027-07-04'), 'Tomorrow')
  assert.equal(countDown(trip, '2027-07-06'), 'Today')
  assert.equal(countDown({ ...trip, parts: [{ ...trip.parts[0], dates: someday(3) }] }, '2027-07-01'), '', 'no dates')
})

test('logging in keeps the trips made without a login, but not those of whoever logged in before', () => {
  const old = { ...trip, id: 'old' }
  const made = { ...trip, id: 'made', unsaved: true as const }
  const ids = (trips: Trip[]) => trips.map(({ id }) => id)
  assert.deepEqual(ids(tripsFor({ trips: [made] }, 'b')), ['made'], 'nobody before')
  assert.deepEqual(ids(tripsFor({ owner: 'a', trips: [old, made], guest: ['made'] }, 'b')), ['made'], 'after a login ran out')
  assert.deepEqual(ids(tripsFor({ owner: 'a', trips: [old, made], guest: ['made'] }, 'a')), ['old', 'made'], 'the same person again')
})

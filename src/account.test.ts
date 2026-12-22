import assert from 'node:assert/strict'
import { test } from 'node:test'
import { phaseOf, tripRows } from './account.ts'
import { someday } from './dates.ts'
import type { Part, Trip } from './trips.ts'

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
  assert.deepEqual(places, { id: 'places', label: 'Places in Piran', href: '#places', detail: '1 kept', part: 'a' })
})

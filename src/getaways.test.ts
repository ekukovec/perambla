import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GETAWAYS, dayOutsFrom, nextRun, pickGetaways, regionFor, regionNear, type Getaway } from './getaways.ts'
import type { Part } from './trips.ts'

const names = (rows: { id: string; town?: { name: string } }[]) => rows.map(({ id, town }) => town?.name ?? id)

test('the region comes from today’s trip, then from the one chosen here', () => {
  assert.deepEqual(regionFor('izola', 'ljubljana'), { region: 'coast', name: 'Izola' }, 'today’s trip comes first')
  assert.equal(regionFor('copenhagen', 'coast'), null, 'a trip today elsewhere has no ideas')
  assert.deepEqual(regionFor(undefined, 'ljubljana'), { region: 'ljubljana', name: 'Ljubljana' })
  assert.equal(regionFor(undefined, 'somewhere'), undefined, 'nothing known: ask')
  assert.equal(regionFor(undefined, null), undefined)
  // A position only gives a region, and only near one
  assert.equal(regionNear([45.528, 13.568]), 'coast', 'Piran')
  assert.equal(regionNear([46.05, 14.5]), 'ljubljana')
  assert.equal(regionNear([55.68, 12.57]), undefined, 'Copenhagen')
})

test('Home picks ideas that run soon, never by car, day trips first', () => {
  // In December the boats don't sail
  assert.deepEqual(names(pickGetaways('coast', '2026-12-22')), ['Trieste', 'ljubljana', 'Pula'])
  assert.deepEqual(names(pickGetaways('coast', '2026-07-01')), ['Trieste', 'Rovinj', 'Poreč'])
  // Boats only as far as a published timetable goes
  assert.deepEqual(names(pickGetaways('coast', '2027-07-01')), ['Trieste', 'ljubljana', 'Pula'])
  const car: Getaway = { ...GETAWAYS[0], id: 'motovun', by: 'car' }
  assert.deepEqual(names(pickGetaways('coast', '2026-12-22', [car])), [])
  // The bus to Trieste doesn't run on Sundays, so the draft starts on Monday
  assert.equal(nextRun(GETAWAYS[0], '2027-01-03'), '2027-01-04')
  assert.equal(nextRun(GETAWAYS[1], '2027-01-03'), undefined, 'out of season')
})

test('day outs on Today: the guides nearby, then day trips that run while you’re there, never a night', () => {
  const part = (city: string, start: string, end: string): Part => ({ id: 'p', city, dates: { start, end }, kept: [], plan: null, progress: null, dismissed: [] })
  const rows = (part: Part, today: string, table?: Getaway[]) => dayOutsFrom(part, today, table).map((row) => ('guide' in row ? row.guide.name : row.getaway.town!.name))
  assert.deepEqual(rows(part('izola', '2026-07-05', '2026-07-10'), '2026-07-07'), ['Koper', 'Piran', 'Trieste'])
  // Three at most, and never Ljubljana or Pula, which take a night
  assert.deepEqual(rows(part('izola', '2026-07-05', '2026-07-10'), '2026-07-07', GETAWAYS.slice(1)), ['Koper', 'Piran', 'Rovinj'])
  // On a Sunday, the last day, the bus to Trieste doesn't run
  assert.deepEqual(rows(part('izola', '2027-01-01', '2027-01-03'), '2027-01-03'), ['Koper', 'Piran'])
  assert.deepEqual(rows(part('ljubljana', '2027-03-01', '2027-03-03'), '2027-03-02'), ['Bled', 'Postojna'])
  assert.deepEqual(rows(part('copenhagen', '2027-03-01', '2027-03-03'), '2027-03-02'), [], 'no ideas there')
  const car: Getaway = { ...GETAWAYS[0], by: 'car' }
  assert.deepEqual(rows(part('izola', '2027-01-04', '2027-01-06'), '2027-01-04', [car]), ['Koper', 'Piran'])
})

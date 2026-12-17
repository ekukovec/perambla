import assert from 'node:assert/strict'
import { test } from 'node:test'
import { places } from './places.ts'
import { MAX_STOPS, legBetween, planDays, schedule, swapsFor } from './plan.ts'

const all = places.map((place) => place.id)
const [MON, , , THU, FRI, SAT, SUN] = [0, 1, 2, 3, 4, 5, 6]
const isOpen = (days: string[][], weekdays: number[]) =>
  days.every((ids, d) => schedule(ids, weekdays[d]).every((stop) => !stop.closed))

test('every pair of places has a walk, the same both ways', () => {
  for (const a of all)
    for (const b of all) if (a !== b) assert.equal(legBetween(a, b).walk, legBetween(b, a).walk)
})

test('a full long weekend visits every place once, while it is open', () => {
  const weekdays = [FRI, SAT, SUN]
  const days = planDays(all, weekdays)
  assert.deepEqual(days.flat().sort(), [...all].sort())
  assert.ok(days.every((ids) => ids.length <= MAX_STOPS))
  assert.ok(isOpen(days, weekdays))
})

test('closed days are avoided', () => {
  assert.deepEqual(planDays(['designmuseum'], [MON, THU]), [[], ['designmuseum']])
  assert.deepEqual(planDays(['designmuseum'], [MON]), [[]])
  assert.ok(schedule(['designmuseum'], MON)[0].closed)
})

test('one day takes what fits and leaves the rest', () => {
  const [day] = planDays(all, [THU])
  assert.equal(day.length, MAX_STOPS)
})

test('few places are spread out, with the spare day last', () => {
  assert.deepEqual(planDays(['round-tower', 'superkilen'], [THU, FRI, SAT]).map((ids) => ids.length), [1, 1, 0])
  assert.deepEqual(planDays([], [THU, FRI]), [[], []])
})

test('swaps keep every stop open and trade between days', () => {
  const weekdays = [FRI, SAT]
  const days = planDays(['round-tower', 'kings-garden', 'assistens', 'superkilen'], weekdays)
  const swaps = swapsFor(days, 0, 0, weekdays)
  assert.ok(swaps.length > 0)
  for (const swap of swaps) {
    assert.ok(isOpen(swap.days, weekdays))
    assert.equal(new Set(swap.days.flat()).size, 4)
  }
})

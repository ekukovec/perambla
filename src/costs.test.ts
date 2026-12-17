import assert from 'node:assert/strict'
import { test } from 'node:test'
import { debtsOf, money, readAmount, totalOf, unitOf } from './costs.ts'
import type { Cost } from './trips.ts'

const cost = (by: string, cents: number, sharers: string[], settles?: true): Cost => ({ id: `${by}-${cents}`, name: 'Dinner', cents, by, for: sharers, ...(settles && { settles }) })

test('who owes whom', () => {
  const costs = [cost('anna', 8400, ['anna', 'marko']), cost('marko', 3600, ['anna', 'marko'])]
  assert.equal(totalOf(costs), 12000)
  assert.deepEqual(debtsOf(costs), [{ from: 'marko', to: 'anna', cents: 2400 }])
  const settled = [...costs, cost('marko', 2400, ['anna'], true)]
  assert.deepEqual([debtsOf(settled), totalOf(settled)], [[], 12000])
  // Ten euros for three leave a cent over, and paying it all back still ends at zero
  const three = [cost('anna', 1000, ['anna', 'marko', 'petra']), cost('petra', 500, ['marko'])]
  const debts = debtsOf(three)
  assert.equal(debts.reduce((sum, { cents }) => sum + cents, 0), 833)
  assert.deepEqual(debtsOf([...three, ...debts.map(({ from, to, cents }) => cost(from, cents, [to], true))]), [])
  assert.deepEqual([debtsOf([]), debtsOf([cost('anna', 900, ['anna'])])], [[], []])
})

test('amounts the way people write them', () => {
  const read = { '42': 4200, '12,5': 1250, '12.50': 1250, '1.234,50': 123450, '1,234.50': 123450, '1.234': 123400, '1 200': 120000, '12,': 1200, '0,05': 5 }
  for (const [text, cents] of Object.entries(read)) assert.equal(readAmount(text), cents, text)
  for (const text of ['', 'abc', '-5', '1.23.4', '12 euros', ',5']) assert.equal(readAmount(text), undefined, text)
  assert.deepEqual([money(12000), money(1250), money(100), money(120000, 'DKK'), unitOf()], ['120 euros', '12.50 euros', '1 euro', '1,200 Danish kroner', 'euros'])
})

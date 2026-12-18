import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { searchTowns, simple } from './towns.ts'

const first = (text: string, count = 1) => {
  const list = readFileSync(`public/towns/${simple(text).slice(0, 2).replace(' ', '_')}.tsv`, 'utf8')
  return searchTowns(list, text).slice(0, count).map(({ town }) => `${town.name}, ${town.country}`)
}

test('the city people mean comes first', () => {
  assert.deepEqual(first('Porto', 2), ['Porto, Portugal', 'Porto, Brazil'])
  assert.deepEqual(first('Rome', 2), ['Rome, Italy', 'Rome, United States'])
  assert.deepEqual(first('Paris', 2), ['Paris, France', 'Paris, United States'])
  // Called that in another language
  for (const [text, city] of [['Wien', 'Vienna, Austria'], ['Roma', 'Rome, Italy'], ['Praha', 'Prague, Czechia'], ['Kobenhavn', 'Copenhagen, Denmark'], ['Munchen', 'Munich, Germany'], ['Lisboa', 'Lisbon, Portugal']])
    assert.deepEqual(first(text), [city])
  assert.deepEqual(first('New York'), ['New York City, United States'])
  assert.deepEqual(first('Ljublj'), ['Ljubljana, Slovenia'])
})

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Kind } from './places.ts'
import { network } from './streets.ts'
import { combine, guessVisit, readListings, shorten } from './suggestions.ts'
import { searchTowns, simple } from './towns.ts'
import type { Point } from './trips.ts'

test('a city is found by its own name, without accents, and by its name in other languages', () => {
  const find = (text: string) => searchTowns(readFileSync(`public/towns/${simple(text).slice(0, 2)}.tsv`, 'utf8'), text).map(({ town }) => `${town.name}, ${town.country}`)
  assert.equal(find('tries')[0], 'Trieste, Italy')
  assert.equal(find('Dunaj')[0], 'Vienna, Austria')
  assert.equal(find('sao pau')[0], 'São Paulo, Brazil')
  assert.equal(find('København')[0], 'Copenhagen, Denmark')
  assert.equal(find('Piran')[0], 'Piran, Slovenia')
  assert.equal(find('wien')[0], 'Vienna, Austria')
  assert.deepEqual(find('trzqw'), [])
  const [paris, ...others] = searchTowns(readFileSync('public/towns/pa.tsv', 'utf8'), 'paris')
  assert.deepEqual(paris.town, { name: 'Paris', country: 'France', at: [48.8534, 2.3488], zone: 'Europe/Paris', big: true })
  assert.ok(others.some(({ region }) => region === 'Texas'))
})

test('listings are read from a travel guide page', () => {
  const page = `Text {{see
| name=[[Miramare Castle|Castello di Miramare]] | alt= | lat=45.70 | long=13.71 | wikidata=Q123 | image=A_b.jpg
| hours=9:00–19:00{{dead link}} | content=A '''white''' castle by the sea. Built for [http://x.org Maximilian] in 1860.<ref>x</ref>
}} {{eat | name=No position | content=x}} {{Drink|name=Bar|lat=45.6|long=13.7|content=}}`
  assert.deepEqual(readListings(page), [
    { kind: 'See', isDrink: false, name: 'Castello di Miramare', at: [45.7, 13.71], wikidata: 'Q123', image: 'A_b.jpg', hours: '9:00–19:00', text: 'A white castle by the sea. Built for Maximilian in 1860.' },
    { kind: 'Eat', isDrink: true, name: 'Bar', at: [45.6, 13.7], wikidata: '', image: '', hours: '', text: '' },
  ])
  assert.equal(shorten(`${'One long sentence that says something. '.repeat(9)}`).length, 155)
})

test('two sources become one list, the best known first', () => {
  const at: [number, number] = [45.65, 13.77]
  const city = { id: 'g1', name: 'Trieste', country: 'Italy', at, zone: 'Europe/Rome', places: [], cafes: [] }
  const known = (id: string, name: string, types: string, links: number, off = 0) => ({ id, name, types, links, text: 'church in Trieste', image: 'x.jpg', at: [45.65 + off, 13.77] as [number, number] })
  const [listing] = readListings('{{see|name=Cattedrale di San Giusto Martire|lat=45.6501|long=13.77|content=Old mosaics.}}')
  const places = combine(city, [listing], [known('Q1', 'San Giusto Martire', 'cathedral', 20), known('Q2', 'Serbian church', 'church building', 9, 0.01), known('Q3', 'University', 'university', 90), known('Q4', 'Castle', 'castle', 99, 0.02)])
  assert.deepEqual(places.map(({ id, why }) => [id, why]), [['g1-q4', 'Church in Trieste.'], ['g1-q1', 'Old mosaics.'], ['g1-q2', 'Church in Trieste.']])
  // What our guide has already, under another name or one in another language, isn't suggested again. A bar next door is
  const ours = (name: string, kind: Kind, off: number) => ({ id: name, name, area: '', kind, layout: 'left' as const, at: [45.65 + off, 13.77] as [number, number], why: '', hours: [], stay: 30 })
  const guide = { ...city, places: [ours('St George’s Church', 'See', 0), ours('Punta', 'Do', 0.01), ours('Dvorni bar', 'Eat', 0.02)] }
  const listed = readListings(`{{see|name=Church of St. George|lat=45.6502|long=13.77}} {{see|name=Lighthouse|lat=45.6601|long=13.77}}
    {{eat|name=Ljubljanski Dvor|lat=45.6701|long=13.77}} {{see|name=Bell tower|lat=45.6504|long=13.77}}`)
  assert.deepEqual(combine(guide, listed, []).map(({ name }) => name), ['Bell tower', 'Ljubljanski Dvor'])
  // Or one too far off for that, which our guide place names by its Wikidata id
  const zale = { ...ours('Žale Cemetery', 'See', 0), wikidata: ['Q338245'] }
  const cemetery = known('Q338245', 'Žale Central Cemetery', 'cemetery', 50, 0.004)
  assert.equal(combine({ ...city, places: [zale] }, [], [cemetery]).length, 0)
  assert.equal(combine({ ...city, places: [{ ...zale, wikidata: undefined }] }, [], [cemetery]).length, 1)
  assert.deepEqual(guessVisit('Eat', 'Caffè San Marco'), { stay: 30 })
  assert.deepEqual(guessVisit('See', 'Piazza Unità'), { stay: 20, outdoor: true })
})

test('a walk follows the streets, crosses where lines touch, and is the same both ways', () => {
  // Two long streets and one across that ends in the middle of both, and a yard nobody can reach
  const lines: Point[][] = [[[0, 0], [1000, 0]], [[0, 500], [1000, 500]], [[500, 0], [500, 500]], [[700, 200], [720, 200]]]
  const walk = network(lines)
  const there = walk([0, 10], [0, 490])!
  assert.equal(there.walk, Math.round((10 + 500 + 500 + 500 + 10) / 75))
  assert.deepEqual(there.path, [[0, 0], [500, 0], [500, 500], [0, 500]])
  assert.deepEqual(walk([0, 490], [0, 10]), { ...there, path: there.path.toReversed() })
  assert.equal(walk([100, 0], [250, 0])!.walk, 2)
  assert.deepEqual(walk([710, 200], [710, 10])!.path[0], [710, 0], 'not from the closed yard')
  assert.equal(walk([0, 0], [5000, 5000]), undefined)
})

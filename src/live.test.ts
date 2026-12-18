import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assumeProgress, describeRain, nearbyFood, remainingStops, stepBack, suggest, type TripNow } from './live.ts'
import { copenhagen } from './cities/copenhagen.ts'
import { mapOf, toPoint } from './maps.ts'
import { schedule, type Day } from './plan.ts'
import { readForecast } from './weather.ts'

const city = mapOf('copenhagen')
const [THU, FRI] = [3, 4].map((weekday): Day => ({ weekday, start: 600, stops: 4, walk: 30 }))
const rain = (...hours: number[]) => (date: string) => new Set(date === '2027-05-13' ? hours : [])
const ids = ['round-tower', 'torvehallerne', 'kings-garden', 'designmuseum']
const make = (now: number, change: Partial<TripNow> = {}): TripNow => {
  const days = change.days ?? [ids, ['superkilen']]
  return {
    days,
    dates: ['2027-05-13', '2027-05-14'],
    calendar: [THU, FRI],
    today: 0,
    now,
    progress: assumeProgress('2027-05-13', days[0], THU, now),
    wet: rain(),
    ...change,
  }
}
const at = (hours: number, minutes = 0) => hours * 60 + minutes

test('the day follows the plan until told otherwise', () => {
  const stops = schedule(ids, THU)
  assert.deepEqual(remainingStops(make(at(9))), stops)
  assert.equal(remainingStops(make(stops[1].arrive + 5))[0].place.id, 'torvehallerne')
  assert.equal(remainingStops(make(at(23))).length, 0)
})

test('finishing early or late moves the rest of the day', () => {
  const plan = schedule(ids, THU)
  const early = remainingStops(make(at(10, 20), { progress: { date: '', done: ['round-tower'], at: at(10, 20) } }))
  assert.ok(early[0].arrive < plan[1].arrive)
  const late = remainingStops(make(at(13), { progress: { date: '', done: [], at: 0 } }))
  assert.equal(late[0].place.id, 'round-tower')
  assert.ok(late[1].arrive > at(13))
})

test('stepping back returns to the stop before', () => {
  const progress = assumeProgress('2027-05-13', ids, THU, at(12))
  assert.deepEqual(progress.done, ids.slice(0, 2))
  const back = make(at(12), { progress: stepBack(progress, ids, THU) })
  assert.equal(remainingStops(back)[0].place.id, 'torvehallerne')
})

test('rain in the garden moves it to the dry day', () => {
  const now = schedule(ids, THU)[2].arrive + 10
  const suggestion = suggest(make(now, { wet: rain(12, 13, 14, 15) }))!
  assert.equal(suggestion.text, 'Rain until 16:00. Move King’s Garden to Friday and go to Designmuseum Danmark now?')
  assert.deepEqual(suggestion.days[0], ['round-tower', 'torvehallerne', 'designmuseum'])
  assert.deepEqual([...suggestion.days[1]].sort(), ['kings-garden', 'superkilen'])
  assert.deepEqual(suggestion.progress, { date: '2027-05-13', done: ids.slice(0, 2), at: now, from: 'kings-garden' })
  assert.equal(suggest(make(now + 20, { wet: rain(12, 13, 14, 15) })), undefined, 'nearly done there anyway')
})

test('in the rain, every place outdoors moves along, so that nobody walks from one park to the next', () => {
  const noon: Day = { ...THU, start: at(12) }
  const days = [['torvehallerne', 'assistens', 'superkilen'], ['round-tower']]
  const now = at(13, 20)
  const trip = make(now, { days, calendar: [noon, FRI], progress: assumeProgress('2027-05-13', days[0], noon, now), wet: rain(13, 14, 15) })
  const suggestion = suggest(trip)!
  assert.equal(suggestion.text, 'Rain until 16:00. Move Assistens Cemetery and Superkilen to Friday?')
  assert.deepEqual(suggestion.days[0], ['torvehallerne'])
  assert.deepEqual([...suggestion.days[1]].sort(), ['assistens', 'round-tower', 'superkilen'])
  assert.equal(suggestion.done, 'Moved Assistens Cemetery and Superkilen to Friday.')
})

test('short rain on the last day changes only the order', () => {
  const days = [['kings-garden', 'designmuseum']]
  const suggestion = suggest(make(at(9, 50), { days, dates: ['2027-05-13'], calendar: [THU], wet: rain(10) }))!
  assert.deepEqual(suggestion.days, [['designmuseum', 'kings-garden']])
})

test('nothing is suggested when dry, indoors, or without a better option', () => {
  assert.equal(suggest(make(at(11))), undefined)
  assert.equal(suggest(make(at(10, 10), { days: [['designmuseum'], []], wet: rain(10, 11, 12) })), undefined)
  const alone = { days: [['kings-garden']], dates: ['2027-05-13'], calendar: [THU] }
  assert.equal(suggest(make(at(10, 5), { ...alone, wet: rain(10, 11, 12, 13, 14, 15, 16, 17) })), undefined)
})

test('a stop that would be closed is moved or left out', () => {
  const progress = { date: '', done: ['round-tower'], at: at(15, 30) }
  const days = [['round-tower', 'palm-house'], ['superkilen']]
  assert.match(suggest(make(at(15, 30), { days, progress }))!.text, /closes at 15:30\. Move The Palm House to Friday/)
  const last = { days: [days[0]], dates: ['2027-05-13'], calendar: [THU] }
  assert.deepEqual(suggest(make(at(15, 30), { ...last, progress }))!.days, [['round-tower']])
})

test('running late for the train home leaves something out', () => {
  const end = at(14)
  const trip = { days: [['round-tower', 'glyptotek']], dates: ['2027-05-13'], calendar: [{ ...THU, end }] }
  assert.equal(suggest(make(at(10, 5), trip)), undefined)
  const late = suggest(make(at(13), { ...trip, progress: { date: '', done: ['round-tower'], at: at(13) } }))!
  assert.match(late.text, /^You leave the city at 14:00, so there’s no time for Ny Carlsberg Glyptotek\. Leave it out/)
  assert.deepEqual(late.days, [['round-tower']])
})

test('rain is described by the clock', () => {
  assert.equal(describeRain(new Set([13, 14, 15]), at(13, 20)), 'Rain until 16:00.')
  assert.equal(describeRain(new Set([15, 16]), at(13, 20)), 'Rain from 15:00 until 17:00.')
  assert.equal(describeRain(new Set([22, 23]), at(22)), 'Rain for the rest of the day.')
})

test('nearby food is open, close and not already planned', () => {
  const near = city.places['round-tower']
  const found = nearbyFood(copenhagen, near, THU.weekday, at(13), ['schonnemann'])
  assert.equal(found.length, 2)
  assert.ok(found[0].minutes <= found[1].minutes && found.every(({ place }) => place.id !== 'schonnemann'))
  assert.deepEqual(nearbyFood(copenhagen, near, THU.weekday, at(4), []), [])
})

test('positions land where the map script put them', () => {
  const [x, y] = toPoint(city, [55.68136, 12.57579])
  assert.ok(Math.hypot(x - city.places['round-tower'][0], y - city.places['round-tower'][1]) < 2)
})

test('forecast hours are read on the city clock', () => {
  const entry = (time: string, one?: number, six?: number) => ({
    time,
    data: {
      ...(one !== undefined && { next_1_hours: { details: { precipitation_amount: one } } }),
      ...(six !== undefined && { next_6_hours: { details: { precipitation_amount: six } } }),
    },
  })
  const { wet } = readForecast(
    [entry('2027-05-14T11:00:00Z', 1), entry('2027-05-14T12:00:00Z', 0, 9), entry('2027-05-15T18:00:00Z', undefined, 4)],
    0,
  )
  assert.deepEqual(wet, { '2027-05-14': [13], '2027-05-15': [20, 21, 22, 23], '2027-05-16': [0, 1] })
})

test('something with a fixed time isn’t moved for the rain', () => {
  const wet = rain(12, 13, 14, 15)
  const now = schedule(ids, THU)[2].arrive + 10
  const booked = { ...THU, times: { 'kings-garden': schedule(ids, THU)[2].arrive } }
  assert.equal(suggest(make(now, { wet, calendar: [booked, FRI] })), undefined)
})

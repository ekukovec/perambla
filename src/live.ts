import { DAY_START, MAX_STOPS, bestOrder, city, clock, isPlace, schedule, type Origin, type Point, type Stop } from './plan.ts'
import { cafes, places, type Cafe, type Hours } from './places.ts'
import { weekday } from './dates.ts'

/**
 * What has been done today. `at` is when the last stop was finished, in minutes after midnight, and `from` is
 * where that was if it's no longer part of the day.
 */
export type Progress = { date: string; done: string[]; at: number; from?: string }

export const isProgress = (value: unknown): value is Progress => {
  const { date, done, at, from } = (value ?? {}) as Progress
  const isValid = typeof date === 'string' && typeof at === 'number' && Array.isArray(done) && done.every(isPlace)
  return isValid && (from === undefined || isPlace(from))
}

/** Hours of the day (0 to 23) with rain, for one date. */
export type WetHours = Set<number>

export type Trip = {
  days: string[][]
  dates: string[]
  weekdays: number[]
  today: number
  now: number
  progress: Progress
  wet: (date: string) => WetHours
}

/** Until someone taps "Done", assume the day goes as planned. */
export function assumeProgress(date: string, ids: string[], weekday: number, now: number): Progress {
  const done = schedule(ids, weekday).filter((stop) => stop.leave <= now)
  return { date, done: done.map((stop) => stop.place.id), at: done.at(-1)?.leave ?? 0 }
}

/** When the app has moved on too soon: back to the stop before. */
export function stepBack({ date, done }: Progress, ids: string[], weekday: number): Progress {
  const before = done.slice(0, -1)
  const last = schedule(ids, weekday).find((stop) => stop.place.id === before.at(-1))
  return { date, done: before, at: last?.leave ?? 0 }
}

/** Where today's next walk starts, as far as we know. */
export const lastPlace = ({ done, from }: Progress) => from ?? done.at(-1)

/** The stops still to come. If the current one is taking longer than planned, the rest move later. */
export function remainingStops({ days, weekdays, today, now, progress }: Trip): Stop[] {
  const ids = days[today].filter((id) => !progress.done.includes(id))
  const origin = progress.at ? { id: lastPlace(progress), leave: progress.at } : undefined
  const stops = schedule(ids, weekdays[today], origin)
  const [current, ...later] = stops
  if (!later.length || now <= current.leave) return stops
  return [current, ...schedule(later.map((stop) => stop.place.id), weekdays[today], { id: current.place.id, leave: now })]
}

const wetMinutes = (stop: Stop, wet: WetHours) => {
  if (!stop.place.outdoor) return 0
  let minutes = 0
  for (const hour of wet) minutes += Math.max(0, Math.min(stop.leave, hour * 60 + 60) - Math.max(stop.arrive, hour * 60))
  return minutes
}

// A wet minute outdoors weighs as much as four minutes of extra walking
const dayCost = (stops: Stop[], wet: WetHours) =>
  stops.reduce((sum, stop) => sum + stop.cost + (stop.closed ? 500 : 0) + wetMinutes(stop, wet) * 4, 0)

const orders = (ids: string[]): string[][] =>
  ids.length < 2 ? [ids] : ids.flatMap((id) => orders(ids.filter((other) => other !== id)).map((rest) => [id, ...rest]))

export type Suggestion = { key: string; text: string; done: string; days: string[][]; progress?: Progress }

/**
 * One calm suggestion, if rain or a late start spoils something and a change would clearly help:
 * another order today, another day, or leaving it out when it would be closed anyway.
 */
export function suggest(trip: Trip): Suggestion | undefined {
  const { days, dates, weekdays, today, now, progress } = trip
  const stops = remainingStops(trip)
  const current = stops[0]
  if (!current) return
  const wet = trip.wet(dates[today])

  // A place you've already reached is left alone, unless there is still a while to spend there in the rain
  const isThere = now >= current.arrive
  const stays = isThere && !(current.place.outdoor && wet.has(Math.floor(now / 60)) && current.leave - now >= 20)
  const from = isThere ? current.place.id : lastPlace(progress)
  const origin: Origin | undefined = stays
    ? { id: current.place.id, leave: Math.max(now, current.leave) }
    : from || now > DAY_START
      ? { id: from, leave: Math.max(now, progress.at) }
      : undefined
  const ids = stops.slice(stays ? 1 : 0).map((stop) => stop.place.id)
  const asPlanned = schedule(ids, weekdays[today], origin)
  const problem = asPlanned.find((stop) => stop.closed) ?? asPlanned.find((stop) => wetMinutes(stop, wet) >= 20)
  if (!problem) return

  const id = problem.place.id
  const best = (list: string[]) =>
    orders(list)
      .map((order) => ({ order, cost: dayCost(schedule(order, weekdays[today], origin), wet) }))
      .reduce((a, b) => (b.cost < a.cost ? b : a))
  const others = ids.filter((other) => other !== id)
  const without = best(others)
  type Option = { kind: 'order' | 'move' | 'drop'; cost: number; order: string[]; day?: number; dayOrder?: string[] }
  const options: Option[] = [{ kind: 'order', ...best(ids) }]
  for (let day = today + 1; day < days.length; day++) {
    if (days[day].length >= MAX_STOPS) continue
    const there = bestOrder([...days[day], id], weekdays[day])
    if (!there) continue
    const cost = (list: string[]) => dayCost(schedule(list, weekdays[day]), trip.wet(dates[day]))
    options.push({
      kind: 'move',
      cost: without.cost + cost(there.ids) - cost(days[day]) + 25,
      order: without.order,
      day,
      dayOrder: there.ids,
    })
  }
  if (problem.closed) options.push({ kind: 'drop', cost: without.cost + 150, order: without.order })

  const choice = options.reduce((a, b) => (b.cost < a.cost ? b : a))
  if (dayCost(asPlanned, wet) - choice.cost < 30) return

  const name = (other: string) => places.find((place) => place.id === other)!.name
  const x = problem.place.name
  const first = choice.order[0]
  const goNow = !stays && first && first !== ids[0] ? ` and go to ${name(first)} now` : ''
  const hours = problem.place.hours[weekdays[today]]
  const reason = problem.closed
    ? hours
      ? `You’d reach ${x} too late: it closes at ${clock(hours[1] * 60)}.`
      : `${x} is closed today.`
    : describeRain(wet, now)
  const ask = {
    move: `Move ${x} to ${choice.day === undefined ? '' : weekday(dates[choice.day])}${goNow}?`,
    drop: `Leave it out${goNow}?`,
    order:
      choice.order.indexOf(id) < ids.indexOf(id)
        ? `Go to ${x} sooner?`
        : goNow
          ? `Go to ${name(first)} now and keep ${x} for later?`
          : `Keep ${x} for later?`,
  }[choice.kind]
  const finished = {
    move: `Moved ${x} to ${choice.day === undefined ? '' : weekday(dates[choice.day])}.`,
    drop: `Left out ${x} today.`,
    order: 'Changed the order for today.',
  }[choice.kind]

  const before = days[today].filter((other) => !ids.includes(other))
  return {
    key: [dates[today], problem.closed ? 'late' : 'rain', id].join(' '),
    text: `${reason} ${ask}`,
    done: finished,
    // Leaving for somewhere else now, so the times count from here
    ...(!stays && origin && { progress: { date: dates[today], done: progress.done, at: origin.leave, from } }),
    days: days.map((list, day) =>
      day === today ? [...before, ...choice.order] : day === choice.day ? choice.dayOrder! : list,
    ),
  }
}

export function describeRain(wet: WetHours, now: number): string {
  const hour = Math.floor(now / 60)
  const start = [...wet].filter((h) => h >= hour).sort((a, b) => a - b)[0]
  if (start === undefined) return ''
  let end = start
  while (wet.has(end)) end++
  const until = end >= 24 ? 'for the rest of the day' : `until ${clock(end * 60)}`
  return start === hour ? `Rain ${until}.` : `Rain from ${clock(start * 60)}${end >= 24 ? '' : ` ${until}`}.`
}

export const toPoint = ([lat, lon]: [number, number]): Point => {
  const [north, west, perLat, perLon] = city.origin
  return [(lon - west) * perLon, (north - lat) * perLat]
}

/** Streets bend, so a walk is about 1.3 times the straight line, at 75 metres a minute. */
export const roughMinutes = (a: Point, b: Point) =>
  Math.max(1, Math.round((Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3) / 75))

export type Nearby = { place: Cafe; minutes: number; closes: number }

/** The two nearest places to eat that stay open for at least another half hour. */
export function nearbyFood(from: Point, weekday: number, now: number, planned: string[]): Nearby[] {
  const food: Cafe[] = [...places.filter((place) => place.meal && !planned.includes(place.id)), ...cafes]
  const isOpen = (hours: Hours) => !!hours && hours[0] * 60 <= now && now + 30 <= hours[1] * 60
  return food
    .filter((place) => isOpen(place.hours[weekday]))
    .map((place) => ({ place, minutes: roughMinutes(from, toPoint(place.at)), closes: place.hours[weekday]![1] * 60 }))
    .filter(({ minutes }) => minutes <= 20)
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, 2)
}

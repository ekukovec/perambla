import {
  bestOrder,
  costHome,
  hoursOn,
  schedule,
  startOf,
  type Day,
  type Origin,
  type Stop,
} from './plan.ts'
import { placeOf } from './cities/index.ts'
import { mapOf, roughMinutes, toPoint } from './maps.ts'
import type { Cafe, City, Hours, Place } from './places.ts'
import { weekday, clock } from './dates.ts'
import type { Point, Progress } from './trips.ts'

/** Hours of the day (0 to 23) with rain, for one date. */
export type WetHours = Set<number>

export type TripNow = {
  days: string[][]
  dates: string[]
  calendar: Day[]
  today: number
  now: number
  progress: Progress
  wet: (date: string) => WetHours
}

/** Until someone taps "Done", assume the day goes as planned. */
export function assumeProgress(date: string, ids: string[], day: Day, now: number): Progress {
  const done = schedule(ids, day).filter((stop) => stop.leave <= now)
  return { date, done: done.map((stop) => stop.place.id), at: done.at(-1)?.leave ?? 0 }
}

/** When the app has moved on too soon: back to the stop before. */
export function stepBack({ date, done }: Progress, ids: string[], day: Day): Progress {
  const before = done.slice(0, -1)
  const last = schedule(ids, day).find((stop) => stop.place.id === before.at(-1))
  return { date, done: before, at: last?.leave ?? 0 }
}

/** Where today's next walk starts, as far as we know. */
export const lastPlace = ({ done, from }: Progress) => from ?? done.at(-1)

/** The stops still to come. If the current one is taking longer than planned, the rest move later. */
export function remainingStops({ days, calendar, today, now, progress }: TripNow): Stop[] {
  const day = calendar[today]
  const ids = days[today].filter((id) => !progress.done.includes(id))
  const origin = progress.at ? { id: lastPlace(progress) ?? startOf(day).id, leave: progress.at } : undefined
  const stops = schedule(ids, day, origin)
  const [current, ...later] = stops
  if (!later.length || now <= current.leave) return stops
  return [current, ...schedule(later.map((stop) => stop.place.id), day, { id: current.place.id, leave: now })]
}

const wetMinutes = (stop: Stop, wet: WetHours) => {
  if (!stop.place.outdoor) return 0
  let minutes = 0
  for (const hour of wet) minutes += Math.max(0, Math.min(stop.leave, hour * 60 + 60) - Math.max(stop.arrive, hour * 60))
  return minutes
}

// A wet minute outdoors weighs as much as four minutes of extra walking
const dayCost = (stops: Stop[], wet: WetHours, day: Day) =>
  stops.reduce(
    (sum, stop) => sum + stop.cost + (stop.closed || stop.late ? 500 : 0) + wetMinutes(stop, wet) * 4,
    costHome(stops, day),
  )

const orders = (ids: string[]): string[][] =>
  ids.length < 2 ? [ids] : ids.flatMap((id) => orders(ids.filter((other) => other !== id)).map((rest) => [id, ...rest]))

export type Suggestion = { key: string; text: string; done: string; days: string[][]; progress?: Progress }

/**
 * One calm suggestion, if rain or a late start spoils something and a change would clearly help:
 * another order today, another day, or leaving it out when there's no time for it anyway.
 */
export function suggest(trip: TripNow): Suggestion | undefined {
  const { days, dates, calendar, today, now, progress } = trip
  const day = calendar[today]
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
    : from || now > day.start
      ? { id: from ?? startOf(day).id, leave: Math.max(now, progress.at) }
      : undefined
  const ids = stops.slice(stays ? 1 : 0).map((stop) => stop.place.id)
  const asPlanned = schedule(ids, day, origin)
  // Something with a fixed time is booked, so it stays
  const loose = asPlanned.filter((stop) => stop.fixed === undefined)
  const problem = loose.find((stop) => stop.closed || stop.late) ?? loose.find((stop) => wetMinutes(stop, wet) >= 20)
  if (!problem) return

  const id = problem.place.id
  const isRain = !problem.closed && !problem.late
  // In the rain, everything outdoors that would get wet goes along, so that nobody is sent from one park to the next
  const wetIds = isRain ? loose.filter((stop) => wetMinutes(stop, wet) >= 20).map((stop) => stop.place.id) : []
  const groups = wetIds.length > 1 ? [wetIds, [id]] : [[id]]
  const best = (list: string[]) =>
    orders(list)
      .map((order) => ({ order, cost: dayCost(schedule(order, day, origin), wet, day) }))
      .reduce((a, b) => (b.cost < a.cost ? b : a))
  const without = best(ids.filter((other) => other !== id))
  type Option = { kind: 'order' | 'move' | 'drop'; cost: number; order: string[]; to?: number; dayOrder?: string[]; moved?: string[] }
  const all: Option[] = [{ kind: 'order', ...best(ids) }]
  for (const moved of groups) {
    const rest = best(ids.filter((other) => !moved.includes(other)))
    for (let to = today + 1; to < days.length; to++) {
      if (days[to].length + moved.length > calendar[to].stops) continue
      const there = bestOrder([...days[to], ...moved], calendar[to])
      if (!there) continue
      const cost = (list: string[]) => dayCost(schedule(list, calendar[to]), trip.wet(dates[to]), calendar[to])
      all.push({ kind: 'move', cost: rest.cost + cost(there.ids) - cost(days[to]) + 25 * moved.length, order: rest.order, to, dayOrder: there.ids, moved })
    }
  }
  if (!isRain) all.push({ kind: 'drop', cost: without.cost + 150, order: without.order })
  // Never straight out into the rain
  const startsWet = ({ order }: Option) => {
    const first = schedule(order, day, origin)[0]
    return isRain && !!first && wetMinutes(first, wet) >= 20
  }
  const options = all.filter((option) => !startsWet(option))
  if (!options.length) return

  const choice = options.reduce((a, b) => (b.cost < a.cost ? b : a))
  if (dayCost(asPlanned, wet, day) - choice.cost < 30) return

  const name = (other: string) => placeOf(other)!.name
  const x = problem.place.name
  const moved = new Intl.ListFormat('en-GB').format((choice.moved ?? [id]).map(name))
  const first = choice.order[0]
  const goNow = !stays && first && first !== ids[0] ? ` and go to ${name(first)} now` : ''
  const hours = hoursOn(problem.place, day.weekday, day.month)
  const reason = problem.closed
    ? hours
      ? `You’d reach ${x} too late: it closes at ${clock(hours[1] * 60)}.`
      : `${x} is closed today.`
    : problem.late
      ? `You leave the city at ${clock(day.end!)}, so there’s no time for ${x}.`
      : describeRain(wet, now)
  const ask = {
    move: `Move ${moved} to ${choice.to === undefined ? '' : weekday(dates[choice.to])}${goNow}?`,
    drop: `Leave it out${goNow}?`,
    order:
      choice.order.indexOf(id) < ids.indexOf(id)
        ? `Go to ${x} sooner?`
        : goNow
          ? `Go to ${name(first)} now and keep ${x} for later?`
          : `Keep ${x} for later?`,
  }[choice.kind]
  const finished = {
    move: `Moved ${moved} to ${choice.to === undefined ? '' : weekday(dates[choice.to])}.`,
    drop: `Left out ${x} today.`,
    order: 'Changed the order for today.',
  }[choice.kind]

  const before = days[today].filter((other) => !ids.includes(other))
  return {
    key: [dates[today], problem.closed || problem.late ? 'late' : 'rain', id].join(' '),
    text: `${reason} ${ask}`,
    done: finished,
    // Leaving for somewhere else now, so the times count from here
    ...(!stays && origin && { progress: { date: dates[today], done: progress.done, at: origin.leave, from } }),
    days: days.map((list, i) =>
      i === today ? [...before, ...choice.order] : i === choice.to ? choice.dayOrder! : list,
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

export type Nearby = { place: Cafe & Pick<Place, 'open'>; minutes: number; closes: number }

/** The two nearest places to eat that stay open for at least another half hour. */
export function nearbyFood(city: City, from: Point, weekday: number, now: number, planned: string[], month?: number): Nearby[] {
  const food: Nearby['place'][] = [...city.places.filter((place) => place.meal && !planned.includes(place.id)), ...city.cafes]
  const isOpen = (hours: Hours) => !!hours && hours[0] * 60 <= now && now + 30 <= hours[1] * 60
  return food
    .filter((place) => isOpen(hoursOn(place, weekday, month)))
    .map((place) => ({ place, minutes: roughMinutes(from, toPoint(mapOf(city.id), place.at)), closes: place.hours[weekday]![1] * 60 }))
    .filter(({ minutes }) => minutes <= 20)
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, 2)
}

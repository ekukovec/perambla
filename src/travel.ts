/** How someone likes to travel. `start` is an hour of the day, `walk` the longest comfortable walk in minutes. */
export type Travel = { start: number; stops: number; walk: number }

export const choices = { start: [9, 10, 11], stops: [3, 4, 5], walk: [15, 30, 45] }
export const usual: Travel = { start: 10, stops: 4, walk: 30 }

export const isTravel = (value: unknown): value is Travel => {
  const { start, stops, walk } = (value ?? {}) as Travel
  return choices.start.includes(start) && choices.stops.includes(stops) && choices.walk.includes(walk)
}

/** How full the days of a trip are: the number of stops in each */
export const paces = { calm: 3, normal: 4, full: 5 }
export type Pace = keyof typeof paces
export type People = { adults: number; children: number }

/** What the planner goes by: how the maker of a trip likes to travel, its pace, and who comes along. */
export function styleOf({ pace, people }: { pace?: Pace; people?: People }, maker: Travel): Travel {
  const stops = pace ? paces[pace] : maker.stops
  // Children need fewer stops and shorter walks
  return people?.children ? { ...maker, stops: stops - 1, walk: Math.min(maker.walk, 15) } : { ...maker, stops }
}

/** How the person in this tab likes to travel, set by account.ts. On someone else's trip, the plan goes by `group.travel`. */
export const travel: Travel = { ...usual }

/** The pace that matches how they like to travel */
export const usualPace = () => (Object.keys(paces) as Pace[]).find((pace) => paces[pace] === travel.stops)!

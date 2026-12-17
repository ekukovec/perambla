/** How someone likes to travel. `start` is an hour of the day, `walk` the longest comfortable walk in minutes. */
export type Travel = { start: number; stops: number; walk: number }

export const choices = { start: [9, 10, 11], stops: [3, 4, 5], walk: [15, 30, 45] }
export const usual: Travel = { start: 10, stops: 4, walk: 30 }

export const isTravel = (value: unknown): value is Travel => {
  const { start, stops, walk } = (value ?? {}) as Travel
  return choices.start.includes(start) && choices.stops.includes(stops) && choices.walk.includes(walk)
}

/** What the planner goes by. One tab has one traveller, so it is set once by account.ts and read everywhere. */
export const travel: Travel = { ...usual }

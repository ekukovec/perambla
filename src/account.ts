import { useSyncExternalStore } from 'react'
import { cityOf, isPlace, learn, placeOf } from './cities/index.ts'
import { debtsOf, money, totalOf } from './costs.ts'
import { cityNow, countDays, daysInWords, hasDates, preview, someday, type Dates } from './dates.ts'
import { keepFiles } from './files.ts'
import { load, save } from './storage.ts'
import { isTravel, travel, usual, type Travel } from './travel.ts'
import { MAX_SENT, datesOf, isExpired, madeFor, mergeTrips, overlapping, plain, readTrip, withoutUnused, type Part, type Published, type Things, type Traveller, type Trip } from './trips.ts'
import { waiting } from './way.ts'

// Who is logged in and their trips. It all works from this device's copy, and syncs whenever there's a connection.

export type User = { id: string; email: string; name: string; image: string | null; travel: Travel | null; isReviewer: boolean }

type Account = {
  user: User | null
  /** Whose trips these are. It stays after a login runs out, so that nobody else gets them. */
  owner?: string
  trips: Trip[]
  /** The trip on screen */
  current?: string
  /** The city of that trip on screen */
  part?: string
  /** A trip nobody has changed yet, so it isn't one. The first change makes it an unsaved trip */
  draft: Trip
  /** Logged in only until the browser closes */
  brief?: true
  /** Other ways to log in than a code by email */
  providers: string[]
  /** Since when sending changes fails while there is a connection. Not saved */
  unsent?: number
  /** Trips made while nobody was logged in. They go with whoever logs in next, also when `owner` is someone else */
  guest?: string[]
}

/**
 * The trips on this device that go with an account that logs in: all of them when they're its own or nobody's.
 * Otherwise the trips of whoever's login ran out stay theirs, and only the ones made since, without a login, come along.
 */
export const tripsFor = ({ owner, trips, guest = [] }: { owner?: string; trips: Trip[]; guest?: string[] }, id: string) =>
  owner === undefined || owner === id ? trips : trips.filter((trip) => guest.includes(trip.id))

export const newPart = (id: string, dates: Dates = someday(3)): Part => ({
  id: crypto.randomUUID(),
  city: cityOf(id).id,
  ...(cityOf(id).town && { town: cityOf(id).town }),
  dates,
  kept: [],
  plan: null,
  progress: null,
  dismissed: [],
})
export const newTrip = (id: string): Trip => ({ id: crypto.randomUUID(), parts: [newPart(id)], updated: 0 })

const isObject = (value: unknown): value is Partial<Account> & { city?: string } => typeof value === 'object' && value !== null

function readTrips(value: unknown) {
  const trips = Array.isArray(value) ? value.flatMap((trip) => readTrip(trip) ?? []) : []
  for (const { city, town, added = [], out = [] } of trips.flatMap(({ parts }) => parts)) {
    // A stop of their own on a day out has the id of that town
    const townOf = (id: string) => out.find((other) => id.startsWith(`${other.city}-`))?.city ?? city
    learn(city, town, added.filter(({ id }) => townOf(id) === city))
    for (const other of out) learn(other.city, undefined, added.filter(({ id }) => townOf(id) === other.city))
  }
  return trips
}

function readUser(value: unknown): User | null {
  const { id, email, name, image, travel, isReviewer } = (value ?? {}) as User
  if (typeof id !== 'string' || typeof email !== 'string' || typeof name !== 'string') return null
  return { id, email, name, image: typeof image === 'string' ? image : null, travel: isTravel(travel) ? travel : null, isReviewer: isReviewer === true }
}

function read(): Account {
  const { user, owner, trips, current, part, city, brief, guest } = load('account', {}, isObject)
  const all = (trips ? readTrips(trips) : oldTrip()).filter((trip) => !isExpired(trip, Date.now()))
  // The browser was closed since, so the login is over: only what isn't saved on the server yet stays here
  const isOver = brief && !sessionStorage.getItem('brief')
  if (isOver) clearSaved()
  return {
    user: isOver ? null : readUser(user),
    owner,
    trips: isOver ? all.filter((trip) => trip.dirty) : all,
    current,
    part,
    draft: newTrip(cityOf(city ?? '').id),
    ...(brief && { brief }),
    ...(Array.isArray(guest) && { guest: guest.filter((id) => typeof id === 'string') }),
    providers: [],
  }
}

/** Before there were accounts, a device held one trip in a few separate pieces. */
function oldTrip(): Trip[] {
  const any = (value: unknown): value is never => value !== null
  const kept = load('kept', [], Array.isArray)
  const old = { ...newPart('copenhagen'), kept, plan: load('plan', null, any), updated: Date.now(), dirty: true }
  const trip = readTrip({ ...old, dates: load('dates', old.dates, any) }) ?? readTrip(old)
  return trip && kept.length ? [trip] : []
}

let account = read()
Object.assign(travel, account.user?.travel ?? usual)
const listeners = new Set<() => void>()

function set(changes: Partial<Account>) {
  account = { ...account, ...changes }
  Object.assign(travel, account.user?.travel ?? usual)
  const { user, owner, trips, current, part, draft, brief, guest } = account
  save('account', { user, owner, trips, current, part, city: draft.parts[0].city, brief, guest })
  for (const listener of listeners) listener()
}

const onConnection = (listener: () => void) => {
  addEventListener('online', listener)
  addEventListener('offline', listener)
  return () => {
    removeEventListener('online', listener)
    removeEventListener('offline', listener)
  }
}

/** Whether there's a connection now, from the browser. Not the service worker: that may never be ready */
export const useIsOnline = () => useSyncExternalStore(onConnection, () => navigator.onLine)

export const useAccount = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => account,
  )

/** Trips that aren't deleted, the soonest first. */
export const activeTrips = (trips: Trip[]) =>
  trips.filter((trip) => !trip.deleted).sort((a, b) => datesOf(a).start.localeCompare(datesOf(b).start))

/** The trip on screen: the one that was opened, or else the next one. */
export function currentTrip({ trips, current, draft }: Account, today: string): Trip {
  if (current === draft.id) return trips.find((trip) => trip.id === current) ?? draft
  const active = activeTrips(trips)
  return active.find((trip) => trip.id === current) ?? active.find((trip) => datesOf(trip).end >= today) ?? draft
}

/** The city on screen: the one that was opened, or else the one they're in or go to next. */
export const currentPart = ({ part }: Account, { parts }: Trip, today: string) =>
  parts.find(({ id }) => id === part) ?? parts.find(({ dates }) => dates.end >= today) ?? parts[0]

export const openTrip = (id: string) => set({ current: id, part: undefined })
export const openPart = (id: string) => set({ part: id })

export function startTrip(city: string) {
  const draft = newTrip(city)
  set({ draft, current: draft.id, part: undefined })
}

/** Opens the next trip to a city, or a new one. */
export function openCity(city: string, today: string) {
  for (const { id, parts } of activeTrips(account.trips)) {
    const part = parts.find((part) => part.city === city && part.dates.end >= today)
    if (part) return set({ current: id, part: part.id })
  }
  startTrip(city)
}

/** A trip after a change at `at`. A new one isn't saved until "Save trip", and each change restarts its day. */
export function withChanges(now: Trip, changes: Partial<Trip>, at: number, isNew: boolean): Trip {
  // What the server has, to tell our changes from someone else's later on
  const base = now.dirty || !now.updated ? now.base : plain(now)
  const next: Trip = { ...now, ...changes, updated: at, dirty: true, base }
  if (isNew && !('unsaved' in changes)) next.unsaved = true
  if (!next.unsaved) delete next.unsaved
  return next
}

export function changeTrip(trip: Trip, changes: Partial<Trip>) {
  // Several changes can follow each other before the screen is drawn again
  const now = account.trips.find((other) => other.id === trip.id)
  const next = withChanges(now ?? trip, changes, Date.now(), !now)
  const guest = !now && !account.user ? [...(account.guest ?? []), trip.id] : account.guest
  set({ trips: [...account.trips.filter((other) => other.id !== trip.id), next], current: trip.id, guest })
  syncSoon()
}

/** "Save trip": from now on it's sent like any other. */
export const saveTrip = (trip: Trip) => changeTrip(trip, { unsaved: undefined })

/** An unsaved trip was only ever on this device, so it just goes. */
export function deleteTrip(trip: Trip) {
  const now = account.trips.find((other) => other.id === trip.id)
  if (!now || now.unsaved) set({ trips: account.trips.filter((other) => other.id !== trip.id) })
  else changeTrip(trip, { deleted: true })
}

/** An unsaved trip can't be saved into an account that has a trip on those days: that one, while there is one */
export const clashOf = (trips: Trip[], trip: Trip) => overlapping(activeTrips(trips).filter(({ unsaved }) => !unsaved), datesOf(trip), trip.id).at(0)

/** 'Graz (not saved)' */
export const nameOfTrip = (trip: Trip) => `${titleOfTrip(trip)}${trip.unsaved ? ' (not saved)' : ''}`

/** Changes something about one city of a trip. */
export function changePart(trip: Trip, { id }: Part, changes: Partial<Part>) {
  const { parts } = account.trips.find((other) => other.id === trip.id) ?? trip
  changeTrip(trip, { parts: parts.map((part) => (part.id === id ? withCopies({ ...part, ...changes }) : part)) })
}

/** Adds a note, a line of a list, a booking or a cost to a trip, or changes it. */
export function put<K extends keyof Things>(trip: Trip, key: K, thing: Things[K][number]) {
  const list: { id: string }[] = account.trips.find((other) => other.id === trip.id)?.[key] ?? []
  const index = list.findIndex(({ id }) => id === thing.id)
  changeTrip(trip, { [key]: index < 0 ? [...list, thing] : list.with(index, thing) })
}
export function takeOut(trip: Trip, key: keyof Things, id: string) {
  const list: { id: string }[] = account.trips.find((other) => other.id === trip.id)?.[key] ?? []
  changeTrip(trip, { [key]: list.filter((thing) => thing.id !== id) })
}

/** With a copy of every place that isn't in a guide, so that the trip has it on other devices and without a connection */
function withCopies(next: Part, ids = next.kept): Part {
  const missing = ids.flatMap((id) => {
    const place = placeOf(id)
    if (!place || place.layout || next.added?.some((other) => other.id === id)) return []
    const { name, kind, at, why, stay, outdoor, meal, open, own, anywhere } = place
    return [{ id, name, kind, at, why, stay, ...(outdoor && { outdoor }), ...(meal && { meal }), ...(open && { open }), ...(own && { own }), ...(anywhere && { anywhere }) }]
  })
  return missing.length ? { ...next, added: withoutUnused([...(next.added ?? []), ...missing], next.kept) } : next
}

// Server

/** Whether this device keeps someone logged in, or only until the browser closes. */
export function keepLoggedIn(isKept: boolean) {
  if (isKept) sessionStorage.removeItem('brief')
  else sessionStorage.setItem('brief', '1')
  set({ brief: isKept ? undefined : true })
}

/** Sends JSON and returns the answer, or throws the status. 0 means there is no connection. */
export async function send<T>(path: string, body: unknown, method = 'POST'): Promise<T> {
  const headers = { 'content-type': 'application/json' }
  const response = await fetch(path, { method, headers, body: JSON.stringify(body) }).catch(() => undefined)
  if (!response?.ok) throw response?.status ?? 0
  return response.json()
}

/** What to tell someone when send() throws. */
export const problem = (status: unknown, otherwise: string) =>
  status === 0
    ? 'You’re offline. Connect to the internet and try again.'
    : status === 429
      ? 'That’s a lot of tries. Wait a while and try again.'
      : status === 503
        ? 'We can’t send any more codes today. Try again tomorrow.'
        : otherwise

let timer: ReturnType<typeof setTimeout>
const syncSoon = () => {
  clearTimeout(timer)
  timer = setTimeout(sync, 1000)
}

const ABOUT_A_TRIP = ['#trip', '#change', '#way', '#places', '#plan', '#today', '#stay', '#together', '#coming', '#publish', '#add', '#notes', '#bookings', '#booking', '#costs', '#cost', '#photos', '#photo']

let running: Promise<void> | undefined
/** Sends what changed here and brings in what changed elsewhere. Without a connection it waits for the next time. */
export const sync = (): Promise<void> => (running ??= exchange().finally(() => (running = undefined)))

async function exchange() {
  if (preview) return
  const { user, trips } = account
  // Not more at once than the server takes. The rest goes right after
  let size = 0
  const fits = (trip: Trip, i: number) => (size += JSON.stringify(trip).length) < 1_000_000 || !i
  // Unsaved trips stay here
  const sent = user ? trips.filter((trip) => trip.dirty && !trip.unsaved).slice(0, MAX_SENT).filter(fits) : []
  const reply = await send<Pick<Account, 'user' | 'trips' | 'providers'> & { saved?: string[] }>('/api/sync', { user: user?.id, trips: sent }).catch(() => null)
  const { providers } = reply ?? account
  if (!reply) {
    // The changes stay here and go again later. Offline, that's expected; online, it's worth telling after a while
    const unsent = sent.length && navigator.onLine ? (account.unsent ?? Date.now()) : undefined
    if (unsent !== account.unsent) set({ unsent })
    return
  }
  if (account.user?.id !== user?.id) return
  const now = readUser(reply.user)
  if (!now) return set({ user: null, providers })
  // A tab opened later, while the login still holds
  if (account.brief) sessionStorage.setItem('brief', '1')
  // Trips made here before registering come along, but not someone else's
  const local = tripsFor(account, now.id)
  const saved = sent.filter((trip) => reply.saved?.includes(trip.id))
  const open = currentTrip(account, cityNow().date)
  set({ user: now, owner: now.id, trips: mergeTrips(local, saved, readTrips(reply.trips)), providers, unsent: undefined, guest: undefined })
  void keepFiles(activeTrips(account.trips).filter((trip) => datesOf(trip).end >= cityNow().date))
  // Deleted or no longer shared while it was on screen
  const isGone = account.draft.id !== open.id && !activeTrips(account.trips).some((trip) => trip.id === open.id)
  if (isGone && ABOUT_A_TRIP.includes(location.hash.split('/')[0])) location.hash = '#trips'
  if (account.trips.some((trip) => trip.dirty && !trip.unsaved && !sent.includes(trip))) syncSoon()
}

/** A sync that surely starts after what was just done, when an older one may still be on its way. */
export async function syncNow() {
  await running
  await sync()
}

export async function saveMe(changes: Partial<Pick<User, 'name' | 'image' | 'travel'>>) {
  const user = readUser(await send('/api/me', changes, 'PUT'))
  if (user) set({ user })
}

// Planning together

/** Whether someone can delete the trip and choose who is on it */
export const isMine = ({ group }: Trip) => !group || group.people[0].id === account.user?.id

/** 'With Anna and Marko', or undefined for a trip of one's own. */
export function describeGroup({ group }: Trip) {
  const others = group?.people.filter(({ id }) => id !== account.user?.id).map(({ name }) => name || 'someone')
  return others?.length ? `With ${new Intl.ListFormat('en-GB').format(others)}` : undefined
}

/** Someone on the trip: 'You', or a first name */
export const nameOf = ({ group }: Trip, id: string) =>
  id === account.user?.id ? 'You' : group ? ((person) => (person ? person.name || 'Someone' : 'Someone who left'))(group.people.find((person) => person.id === id)) : 'Someone who left'

/** Turns the invite link on or off. A trip has to be on the server first. */
export async function setInvite(trip: Trip, isOn: boolean) {
  // Someone can only join a trip that's saved
  if (!trip.updated || trip.unsaved) saveTrip(trip)
  await syncNow()
  await send('/api/invite', { trip: trip.id }, isOn ? 'POST' : 'DELETE')
  await syncNow()
}

const namesOf = ({ parts }: { parts: Pick<Part, 'city'>[] }) => {
  const names = [...new Set(parts.map(({ city }) => cityOf(city).name))]
  return names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names
}
/** Its cities: 'Ljubljana and Trieste' */
export const titleOfTrip = (trip: { parts: Pick<Part, 'city'>[] }) => new Intl.ListFormat('en-GB').format(namesOf(trip))
/** The same in pieces, to show each town in its colour */
export const titleInParts = (trip: { parts: Pick<Part, 'city'>[] }) => new Intl.ListFormat('en-GB').formatToParts(namesOf(trip))

// The rows of a trip

/** A trip's own address, with its id, so that Back and Forward show the same trip: '#trip/<id>', '#places/<id>/izola' */
export const addressOf = ({ id }: { id: string }, page = '#trip', ...more: (string | number)[]) => [page, id, ...more].join('/')

export type Phase = 'before' | 'during' | 'after'
/** Trips without dates are always ahead. */
export function phaseOf(trip: Trip, today: string): Phase {
  const { start, end } = datesOf(trip)
  return !hasDates({ start, end }) || today < start ? 'before' : today > end ? 'after' : 'during'
}

export type Row = { id: string; label: string; href: string; detail?: string; part?: string }
/** What matters most comes first: getting ready before the trip, what's needed on the way during it, looking back after */
const ORDER: Record<Phase, string[]> = {
  before: ['places', 'bookings', 'lists', 'notes', 'together', 'costs', 'photos', 'publish'],
  during: ['bookings', 'costs', 'notes', 'lists', 'photos', 'places', 'together', 'publish'],
  after: ['photos', 'publish', 'costs', 'notes', 'together', 'places', 'bookings', 'lists'],
}

/** After the trip, what's still to pay back: "Ana owes you 24 euros". Yours first, as on Costs */
function debtOf(trip: Trip) {
  const me = account.user?.id ?? ''
  const [debt] = debtsOf(trip.costs).toSorted((a, b) => Number([b.from, b.to].includes(me)) - Number([a.from, a.to].includes(me)))
  if (!debt) return undefined
  const { from, to, cents } = debt
  return `${nameOf(trip, from)} ${from === me ? 'owe' : 'owes'} ${to === me ? 'you' : nameOf(trip, to)} ${money(cents, trip.currency)}`
}

/** The cities whose plan the maker can put online: those with a guide and kept places */
export const publishable = (trip: Trip) => (isMine(trip) ? trip.parts.filter(({ town, kept }) => !town && kept.length > 0) : [])

/** "Put this plan online", or with several cities "Put your plan online for Piran". Once it is: "Your plan for Piran is online" */
export function publishLabel({ parts }: Pick<Trip, 'parts'>, { city }: Pick<Part, 'city'>, isOnline = false) {
  const name = cityOf(city).name
  if (parts.length === 1) return isOnline ? 'Your plan is online' : 'Put this plan online'
  return isOnline ? `Your plan for ${name} is online` : `Put your plan online for ${name}`
}

/** Everything that belongs to a trip, in the order of its phase. Opening a row with a part opens that city first. */
export function tripRows(trip: Trip, today: string): Row[] {
  const { parts, notes, items, bookings, costs, photos } = trip
  const inCity = (text: string, other: string, { city }: Part) => (parts.length === 1 ? text : `${other} ${cityOf(city).name}`)
  const number = (list?: unknown[]) => (list?.length ? String(list.length) : undefined)
  const phase = phaseOf(trip, today)
  const rows: Row[] = [
    ...parts.map((part) => {
      // Not those of a day out that doesn't fit now
      const kept = part.kept.length - waiting(trip, part).length
      return { id: 'places', label: inCity('Places', 'Places in', part), href: addressOf(trip, '#places', part.city), detail: kept ? `${kept} kept` : 'Choose some', part: part.id }
    }),
    { id: 'photos', label: 'Photos', href: '#photos', detail: number(photos) },
    { id: 'bookings', label: 'Tickets and bookings', href: '#bookings', detail: number(bookings) },
    { id: 'costs', label: 'Costs', href: '#costs', detail: (phase === 'after' && debtOf(trip)) || (costs?.length ? money(totalOf(costs), trip.currency) : undefined) },
    { id: 'notes', label: 'Notes', href: '#notes', detail: number(notes) },
    { id: 'lists', label: 'Lists', href: '#notes/lists', detail: items?.length ? `${items.filter(({ done }) => done).length} of ${items.length} done` : undefined },
    { id: 'together', label: 'Plan together', href: '#together', detail: describeGroup(trip) ?? 'Only you' },
    ...publishable(trip).map((part) => ({ id: 'publish', label: publishLabel(trip, part), href: '#publish', part: part.id })),
  ]
  const order = ORDER[phase]
  return rows.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
}

/** What a trip still needs, the most useful first. Each with the city to open, if any */
export function toDo(trip: Trip) {
  const { parts, people, group } = trip
  const inCities = parts.map(({ id, city, kept, hotel, way }, i) => {
    const { name } = cityOf(city)
    return {
      places: !kept.length && { text: `Choose places for ${name}`, href: addressOf(trip, '#places', city), part: id },
      hotel: !hotel && kept.length > 0 && { text: `Add your hotel in ${name}`, href: '#stay', part: id },
      way: i > 0 && way?.from !== parts[i - 1].id && { text: `Add how you get to ${name}`, href: '#way', part: id },
    }
  })
  return [
    ...inCities.map(({ places }) => places),
    !hasDates(datesOf({ parts })) && { text: 'Choose your dates', href: addressOf(trip, '#change'), part: '' },
    ...inCities.flatMap(({ way, hotel }) => [way, hotel]),
    !group && people && people.adults + people.children > 1 && { text: 'Plan it with the others', href: '#together', part: '' },
  ].filter((item) => !!item)
}

/** "In 196 days", "Tomorrow", "Today" */
export function countDown(trip: Trip, today: string) {
  const dates = datesOf(trip)
  if (!hasDates(dates)) return ''
  const days = countDays({ start: today, end: dates.start }) - 1
  return days < 1 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

export type Invited = { id: string; parts: Pick<Part, 'city' | 'town' | 'dates'>[]; name: string; kept: number }
export const invitation = (invited: Invited) => `Plan ${titleOfTrip(invited)} with ${invited.name || 'a friend'}`
export async function readInvite(invite: string) {
  const invited = await send<Invited>('/api/invited', { invite })
  for (const { city, town } of invited.parts) learn(city, town)
  return invited
}

export async function joinTrip(invite: string) {
  const { id } = await send<{ id: string }>('/api/join', { invite })
  await syncNow()
  if (!account.trips.some((trip) => trip.id === id)) throw 0
  openTrip(id)
}

/** Takes someone off a trip, or yourself. */
export async function leaveTrip(trip: Trip, user?: string) {
  await syncNow()
  await send('/api/leave', { trip: trip.id, user })
  await syncNow()
}

// Published plans. They aren't kept on the device, so all of this needs a connection.

/**
 * The plans online in a city, the newest ones anywhere, one plan, someone's plans, the ones of people you follow,
 * your own plan of a city on a trip, or the ones waiting to be checked.
 */
export const readPlans = (by: { city: string } | { new: string } | { by: string } | { followed: string } | { id: string } | { trip: string; part: string } | { waiting: string }) =>
  send<{ plans: Published[] }>(`/api/plans?${new URLSearchParams(by)}`, undefined, 'GET').then(({ plans }) =>
    // A place can have left our guide since
    plans.map((plan) => ({ ...plan, days: plan.days.map((ids) => ids.filter(isPlace)).filter((ids) => ids.length > 0) })),
  )

/** The maker's own plan of each of these cities of a trip, if there is one (see `publishable`) */
export const readOwnPlans = (trip: string, parts: string[]) => Promise.all(parts.map((part) => readPlans({ trip, part }).then(([plan]): Published | undefined => plan)))

/** The short address of a plan, as the film's end card shows it. It only leads somewhere while the plan is online */
export const shortAddressOf = ({ id }: { id: string }) => `${location.host}/p/${id.slice(0, 8)}`

export const titleOf = ({ city, days }: Published) => `${daysInWords(days.length)} in ${cityOf(city).name}`

export async function publish(trip: Trip, part: Part, intro: string, days: string[][], withPhoto: boolean) {
  // A plan online comes from a saved trip, and one on the days of another can't be saved (the bar says so)
  if (trip.unsaved && clashOf(account.trips, trip)) throw 409
  if (trip.unsaved) saveTrip(trip)
  await syncNow()
  return send<Published>('/api/plans', { trip: trip.id, part: part.id, intro, days, withPhoto })
}
export const unpublish = (trip: Trip, part: Part) => send('/api/plans', { trip: trip.id, part: part.id }, 'DELETE')
export const readTravellers = (by: { id: string } | { name: string } | { followed: string }) =>
  send<{ travellers: Traveller[] }>(`/api/travellers?${new URLSearchParams(by)}`, undefined, 'GET').then(({ travellers }) => travellers)
export const follow = (user: string, isOn: boolean) => send('/api/follow', { user }, isOn ? 'POST' : 'DELETE')
export const review = ({ id, updated }: Published, isLive: boolean) => send('/api/review', { id, updated, isLive })

/** A new trip with the same days as a published plan. */
export function copyPlan({ city, days }: Published, dates = someday(days.length)) {
  const kept = days.flat()
  const trip = newTrip(city)
  openTrip(trip.id)
  changePart(trip, trip.parts[0], { dates, kept, plan: { for: madeFor(dates, kept), days } })
}

/** Leaves nothing behind on this device. */
export function forget() {
  set({ user: null, owner: undefined, trips: [], current: undefined, part: undefined, draft: newTrip(''), brief: undefined, guest: undefined })
  clearSaved()
}

/** Tickets, and the maps and suggestions, which tell which cities someone looked at */
function clearSaved() {
  for (const name of ['streets', 'files']) void globalThis.caches?.delete(name).catch(() => {})
}

export async function logOut() {
  await sync()
  if (account.trips.some((trip) => trip.dirty && !trip.unsaved)) throw 0 // they would be lost
  await send('/api/auth/sign-out', {})
  forget()
}

export function startSyncing() {
  set({})
  if (!preview) for (const key of ['dates', 'kept', 'plan', 'progress', 'dismissed']) localStorage.removeItem(key)
  void sync()
  addEventListener('online', sync)
  // ponytail: others see a change within 20 seconds. Use a Durable Object with websockets if that's ever too slow
  const isShared = (trip: Trip) => trip.group && datesOf(trip).end >= cityNow().date
  // Changes that didn't go through go again at the same pace
  setInterval(() => !document.hidden && (account.unsent !== undefined || account.trips.some(isShared)) && sync(), 20_000)
  // A day after their last change, unsaved trips go
  setInterval(() => {
    const trips = account.trips.filter((trip) => !isExpired(trip, Date.now()))
    if (trips.length < account.trips.length) set({ trips })
  }, 60_000)
  document.addEventListener('visibilitychange', sync)
  // Another tab changed something
  addEventListener('storage', (event) => {
    if (event.key !== 'account') return
    account = { ...read(), draft: account.draft, current: account.current, part: account.part, providers: account.providers }
    Object.assign(travel, account.user?.travel ?? usual)
    for (const listener of listeners) listener()
  })
}

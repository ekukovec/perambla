import type { Env } from './auth.ts'
import { keyOf, removeAll } from './files.ts'
import { isTravel, usual } from '../src/travel.ts'
import { MAX_PEOPLE, MAX_SENT, MAX_TRIPS, mergeTrip, plain, readTrip, same, type Group, type Trip } from '../src/trips.ts'

// Trips belong to the person who made them. Others can join with an invite link, and then change everything but delete it.

type Row = { owner: string; data: string; rev: number }

/** A trip they made or joined */
export const find = (db: D1Database, user: string, trip: string) =>
  db
    .prepare(
      `SELECT user AS owner, data, rev FROM trip
       WHERE id = ?2 AND (user = ?1 OR user = (SELECT owner FROM member WHERE user = ?1 AND trip = ?2))
       ORDER BY user = ?1 DESC LIMIT 1`,
    )
    .bind(user, trip)
    .first<Row>()

/** Merges what someone changed into what others saved in the meantime. Returns the ids of the trips that are done. */
export async function saveTrips(env: Env, user: string, values: unknown[]): Promise<string[]> {
  const saved: string[] = []
  for (const value of values.slice(0, MAX_SENT)) {
    const trip = readTrip(value)
    // When someone else saves at the same moment, the second try merges with theirs
    for (let tries = 0; trip && tries < 3; tries++) {
      if (!(await saveTrip(env, user, trip))) continue
      saved.push(trip.id)
      break
    }
  }
  return saved
}

async function saveTrip({ DB: db, FILES }: Env, user: string, trip: Trip): Promise<boolean> {
  const row = await find(db, user, trip.id)
  if (!row) {
    if (trip.base) return false // it was shared with them, and no longer is
    const { meta } = await db
      .prepare(
        `INSERT INTO trip (user, id, updated, data) SELECT ?1, ?2, ?3, ?4
         WHERE (SELECT count(*) FROM trip WHERE user = ?1) < ${MAX_TRIPS} ON CONFLICT DO NOTHING`,
      )
      .bind(user, trip.id, ...content(plain(trip)))
      .run()
    return meta.changes > 0
  }
  if (trip.deleted && row.owner !== user) return true // only the person who made it can delete it
  const now = readTrip(JSON.parse(row.data))!
  const next = mergeTrip(trip.base, trip, now)
  if (same(next, now)) return true
  // First, so that it's tried again when it fails. Nothing brings a deleted trip back
  if (next.deleted) await removeAll(FILES, keyOf(user, trip.id))
  const { meta } = await db
    .prepare('UPDATE trip SET updated = ?3, data = ?4, rev = rev + 1 WHERE user = ?1 AND id = ?2 AND rev = ?5')
    .bind(row.owner, trip.id, ...content(next), row.rev)
    .run()
  if (!meta.changes) return false
  if (next.deleted) {
    await db.batch([
      db.prepare('UPDATE trip SET invite = NULL WHERE user = ? AND id = ?').bind(user, trip.id),
      db.prepare('DELETE FROM member WHERE owner = ? AND trip = ?').bind(user, trip.id),
      db.prepare('DELETE FROM published WHERE owner = ? AND trip = ?').bind(user, trip.id),
      db.prepare('DELETE FROM file WHERE owner = ? AND trip = ?').bind(user, trip.id),
    ])
    return true
  }
  const files = ({ bookings = [], photos = [] }: Trip) => [...bookings.flatMap(({ file }) => file?.id ?? []), ...photos.map(({ id }) => id)]
  const unused = files(now).filter((id) => !files(next).includes(id))
  if (unused.length) {
    await db.batch(unused.map((id) => db.prepare('DELETE FROM file WHERE id = ? AND owner = ? AND trip = ?').bind(id, row.owner, trip.id)))
    await FILES.delete(unused.map((id) => keyOf(row.owner, trip.id, id)))
  }
  // A plan can't stay online when nobody can get to it any more to take it off
  const gone = now.parts.filter(({ id }) => !next.parts.some((part) => part.id === id))
  if (gone.length)
    await db.batch(gone.map(({ id }) => db.prepare('DELETE FROM published WHERE owner = ? AND trip = ? AND part = ?').bind(row.owner, trip.id, id)))
  return true
}

/** The columns `updated` and `data`. A deleted trip keeps only a marker for the other devices. */
function content(trip: Trip): [number, string] {
  const updated = Math.min(trip.updated, Date.now())
  const { id, parts, deleted } = trip
  const [{ id: part, city, dates }] = parts
  const marker = { id, parts: [{ id: part, city, dates, kept: [], plan: null, progress: null, dismissed: [] }], updated, deleted }
  return [updated, JSON.stringify(deleted ? marker : { ...trip, updated })]
}

/** The trips someone made or joined, with the people on them. */
export async function loadTrips(db: D1Database, user: string): Promise<Trip[]> {
  type Trips = Row & { id: string; invite: string | null; name: string; travel: string | null }
  type People = { owner: string; trip: string; id: string; name: string }
  const [trips, people] = await db.batch<never>([
    db
      .prepare(
        `SELECT trip.user AS owner, trip.id, trip.data, trip.invite, user.name, user.travel FROM trip JOIN user ON user.id = trip.user
         WHERE trip.user = ?1
         UNION ALL
         SELECT trip.user, trip.id, trip.data, NULL, user.name, user.travel FROM member
         JOIN trip ON trip.user = member.owner AND trip.id = member.trip JOIN user ON user.id = trip.user
         WHERE member.user = ?1`,
      )
      .bind(user),
    db
      .prepare(
        `SELECT member.owner, member.trip, user.id, user.name FROM member JOIN user ON user.id = member.user
         WHERE member.owner = ?1 OR (member.owner, member.trip) IN (SELECT owner, trip FROM member WHERE user = ?1)
         ORDER BY member.joined`,
      )
      .bind(user),
  ])
  return (trips.results as Trips[]).map(({ owner, id, data, invite, name, travel }) => {
    const others = (people.results as People[]).filter((person) => person.owner === owner && person.trip === id)
    const trip: Trip = JSON.parse(data)
    if (!others.length && !invite) return trip
    const style: unknown = travel ? JSON.parse(travel) : usual
    const group: Group = {
      people: [{ id: owner, name }, ...others.map((person) => ({ id: person.id, name: person.name }))],
      ...(owner !== user && { travel: isTravel(style) ? style : usual }),
      ...(invite && { invite }),
    }
    return { ...trip, group }
  })
}

// Inviting. Each of these answers with an object, or with the status that says why not.

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 60

/** Makes the secret for the link, or returns the one that's there. */
export async function invite(db: D1Database, user: string, trip: unknown) {
  if (!isText(trip)) return 400
  const secret = crypto.randomUUID().replaceAll('-', '')
  const row = await db
    .prepare(
      `UPDATE trip SET invite = coalesce(invite, ?3)
       WHERE user = ?1 AND id = ?2 AND json_extract(data, '$.deleted') IS NULL RETURNING invite`,
    )
    .bind(user, trip, secret)
    .first<{ invite: string }>()
  return row ?? 404
}

/** The link stops working. Whoever joined stays. */
export async function stopInviting(db: D1Database, user: string, trip: unknown) {
  if (!isText(trip)) return 400
  await db.prepare('UPDATE trip SET invite = NULL WHERE user = ? AND id = ?').bind(user, trip).run()
  return {}
}

type Invited = { owner: string; id: string; data: string; name: string }
const findInvite = async (db: D1Database, secret: unknown) =>
  isText(secret) && secret
    ? db
        .prepare('SELECT trip.user AS owner, trip.id, trip.data, user.name FROM trip JOIN user ON user.id = trip.user WHERE invite = ?')
        .bind(secret)
        .first<Invited>()
    : null

export async function readInvite(db: D1Database, secret: unknown) {
  const row = await findInvite(db, secret)
  if (!row) return 404
  const { parts } = readTrip(JSON.parse(row.data))!
  return {
    id: row.id,
    name: row.name,
    parts: parts.map(({ city, town, dates }) => ({ city, town, dates })),
    kept: parts.reduce((sum, { kept }) => sum + kept.length, 0),
  }
}

export async function join(db: D1Database, user: string, secret: unknown) {
  const trip = await findInvite(db, secret)
  if (!trip) return 404
  if (trip.owner !== user) {
    await db
      .prepare(
        `INSERT INTO member (owner, trip, user, joined) SELECT ?1, ?2, ?3, ?4
         WHERE (SELECT count(*) FROM member WHERE owner = ?1 AND trip = ?2) < ${MAX_PEOPLE - 1}
         AND NOT EXISTS (SELECT 1 FROM trip WHERE user = ?3 AND id = ?2) ON CONFLICT DO NOTHING`,
      )
      .bind(trip.owner, trip.id, user, Date.now())
      .run()
    // It's full, or they have another trip with this id
    if ((await find(db, user, trip.id))?.owner !== trip.owner) return 409
  }
  return { id: trip.id }
}

/** Leaves a trip, or takes someone off one they made. Then the link stops working too, or they could walk right back in. */
export async function leave(db: D1Database, user: string, trip: unknown, who: unknown) {
  if (!isText(trip) || !isText(who)) return 400
  if (who === user) await db.prepare('DELETE FROM member WHERE user = ? AND trip = ?').bind(user, trip).run()
  else
    await db.batch([
      db.prepare('DELETE FROM member WHERE owner = ? AND trip = ? AND user = ?').bind(user, trip, who),
      db.prepare('UPDATE trip SET invite = NULL WHERE user = ? AND id = ?').bind(user, trip),
    ])
  return {}
}

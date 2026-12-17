import { cityOf } from '../src/cities/index.ts'
import { MAX_DAYS } from '../src/dates.ts'
import { simple } from '../src/towns.ts'
import { MAX_INTRO, isIds, readTrip, type Published } from '../src/trips.ts'

// Plans that people put online. A person checks each new text first; the places can only be ones from our own guides.

type Row = Omit<Published, 'days'> & { days: string }
const COLUMNS = 'id, owner AS "by", city, name, intro, days, status, updated'
const ALL = `${COLUMNS}, photo`
const readRow = (row: Row): Published => ({ ...row, days: JSON.parse(row.days) })

/** Only live plans, unless it's your own or you're the one who checks them. */
export async function readPlans(db: D1Database, reader: { id: string; isReviewer: boolean } | null, by: URLSearchParams) {
  const read = (columns: string) => async (where: string, ...values: unknown[]) =>
    (await db.prepare(`SELECT ${columns} FROM published WHERE ${where} LIMIT 20`).bind(...values).all<Row>()).results.map(readRow)
  const [get, getAll] = [read(COLUMNS), read(ALL)]
  const me = reader?.id ?? ''
  const isReviewer = reader?.isReviewer ? 1 : 0
  const [id, city, maker, trip] = ['id', 'city', 'by', 'trip'].map((key) => by.get(key))
  // ponytail: the newest 20. Add pages, or sort by how often a plan is used, once there are more
  if (id) return get(`id = ?1 AND (status = 'live' OR owner = ?2 OR ?3)`, id, me, isReviewer)
  if (city) return get(`status = 'live' AND city = ?1 ORDER BY updated DESC`, city)
  if (maker) return get(`status = 'live' AND owner = ?1 ORDER BY updated DESC`, maker)
  if (by.has('followed')) return get(`status = 'live' AND owner IN (SELECT followed FROM follow WHERE follower = ?1) ORDER BY updated DESC`, me)
  if (by.has('new')) return get(`status = 'live' ORDER BY updated DESC`)
  if (trip) return getAll('owner = ?1 AND trip = ?2 AND part = ?3', me, trip, by.get('part') ?? '')
  return getAll(`status = 'waiting' AND ?1 ORDER BY updated`, isReviewer)
}

/** Everything someone published, for their download. */
export const plansOf = async (db: D1Database, user: string) =>
  (await db.prepare(`SELECT ${ALL} FROM published WHERE owner = ?`).bind(user).all<Row>()).results.map(readRow)

/** Puts a plan up to be checked, or updates it. A live one stays online if only its places changed. */
export async function publish(db: D1Database, user: { id: string; name: string; image?: string | null }, value: unknown): Promise<Published | number> {
  const { trip, part, intro, days, withPhoto } = (value ?? {}) as Record<string, unknown>
  const name = user.name.trim().split(/\s+/)[0]
  if (typeof trip !== 'string' || typeof part !== 'string' || typeof intro !== 'string' || !Array.isArray(days) || days.length > MAX_DAYS) return 400
  const text = intro.trim()
  if (!name || !text || text.length > MAX_INTRO || !days.every((day) => isIds(day) && day.length > 0)) return 400
  const row = await db
    .prepare(`SELECT data FROM trip WHERE user = ? AND id = ? AND json_extract(data, '$.deleted') IS NULL`)
    .bind(user.id, trip)
    .first<{ data: string }>()
  if (!row) return 404
  const city = readTrip(JSON.parse(row.data))?.parts.find(({ id }) => id === part)?.city
  if (!city) return 404
  const ids: string[] = days.flat()
  const inCity = new Set(cityOf(city).places.map((place) => place.id))
  if (!ids.length || new Set(ids).size < ids.length || !ids.every((id) => inCity.has(id))) return 400
  const saved = await db
    .prepare(
      `INSERT INTO published (id, owner, trip, city, name, intro, days, updated, part, photo, key) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT (owner, trip, part) DO UPDATE SET
         status = CASE WHEN status = 'live' AND name = excluded.name AND intro = excluded.intro AND photo IS excluded.photo THEN 'live' ELSE 'waiting' END,
         city = excluded.city, name = excluded.name, intro = excluded.intro, days = excluded.days, updated = excluded.updated,
         photo = excluded.photo, key = excluded.key
       RETURNING ${ALL}`,
    )
    .bind(crypto.randomUUID(), user.id, trip, city, name, text, JSON.stringify(days), Date.now(), part, withPhoto === true && user.image ? user.image : null, simple(name))
    .first<Row>()
  return readRow(saved!)
}

export async function unpublish(db: D1Database, user: string, value: unknown) {
  const { trip, part } = (value ?? {}) as Record<string, unknown>
  if (typeof trip !== 'string' || typeof part !== 'string') return 400
  await db.prepare('DELETE FROM published WHERE owner = ? AND trip = ? AND part = ?').bind(user, trip, part).run()
  return {}
}

/** `updated` makes sure that what goes online is what was read, and not something changed a moment later. */
export async function review(db: D1Database, value: unknown) {
  const { id, updated, isLive } = (value ?? {}) as Record<string, unknown>
  if (typeof id !== 'string' || typeof updated !== 'number' || typeof isLive !== 'boolean') return 400
  const { meta } = await db
    .prepare('UPDATE published SET status = ? WHERE id = ? AND updated = ?')
    .bind(isLive ? 'live' : 'refused', id, updated)
    .run()
  return meta.changes ? {} : 409
}

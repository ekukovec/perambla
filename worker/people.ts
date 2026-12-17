import { simple } from '../src/towns.ts'
import type { Traveller } from '../src/trips.ts'

// People others can look up and follow. Someone is only in here while they have a plan online, with what was checked then.

const MAX_FOLLOWED = 500

/** One person, the ones whose name starts with something, or the ones you follow */
export async function readTravellers(db: D1Database, me: string, by: URLSearchParams): Promise<Traveller[]> {
  const [id, name] = [by.get('id'), simple(by.get('name') ?? '').slice(0, 60)]
  const isFollowed = 'EXISTS (SELECT 1 FROM follow WHERE follower = ?1 AND followed = owner)'
  if (!id && !name && !by.has('followed')) return []
  const [where, value] = id ? ['owner = ?2', id] : name ? [`key LIKE ?2 || '%'`, name] : [`${isFollowed} AND ?2 = ''`, '']
  // With max(), SQLite takes the name and photo from the newest plan
  // ponytail: 100 at most. Add pages once someone follows more or a name is that common
  const { results } = await db
    .prepare(
      `SELECT owner AS id, name, photo, group_concat(DISTINCT city) AS cities, max(updated), ${isFollowed} AS isFollowed
       FROM published WHERE status = 'live' AND ${where} GROUP BY owner ORDER BY name LIMIT ${name ? 10 : 100}`,
    )
    .bind(me, value)
    .all<{ id: string; name: string; photo: string | null; cities: string; isFollowed: number }>()
  return results.map(({ id, name, photo, cities, isFollowed }) => ({ id, name, photo, cities: cities.split(','), isFollowed: isFollowed > 0 }))
}

export async function follow(db: D1Database, me: string, who: unknown) {
  if (typeof who !== 'string' || who === me) return 400
  await db
    .prepare(
      `INSERT INTO follow (follower, followed, since) SELECT ?1, ?2, ?3
       WHERE EXISTS (SELECT 1 FROM published WHERE owner = ?2 AND status = 'live')
       AND (SELECT count(*) FROM follow WHERE follower = ?1) < ${MAX_FOLLOWED} ON CONFLICT DO NOTHING`,
    )
    .bind(me, who, Date.now())
    .run()
  return (await db.prepare('SELECT 1 FROM follow WHERE follower = ? AND followed = ?').bind(me, who).first()) ? {} : 404
}

export async function unfollow(db: D1Database, me: string, who: unknown) {
  if (typeof who !== 'string') return 400
  await db.prepare('DELETE FROM follow WHERE follower = ? AND followed = ?').bind(me, who).run()
  return {}
}

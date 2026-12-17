import type { Trip } from '../src/trips.ts'
import type { Env } from './auth.ts'
import { find } from './trips.ts'

// Photos and tickets that belong to a trip. Everyone on the trip can open them. The files are in R2, and the database
// knows whose they are. Their names start with the owner and the trip, so that all of them can be removed at once.

const MAX_FILE = 4_000_000
/** For all the trips of one person, and for everyone together. R2 is free up to 10 GB. */
const ROOM = { owner: 500_000_000, all: 9_000_000_000 }

export const keyOf = (owner: string, trip: string, id = '') => `${owner}/${trip}/${id}`

/** What it really is, whatever the browser says */
function typeOf(bytes: Uint8Array) {
  const start = (text: string) => [...text].every((letter, i) => bytes[i] === letter.charCodeAt(0))
  if (start('%PDF-')) return 'application/pdf'
  if (start('\xff\xd8\xff')) return 'image/jpeg'
  if (start('\x89PNG')) return 'image/png'
}

/** Returns the file as a booking keeps it, or the status that says why not. */
export async function saveFile({ DB, FILES }: Env, user: string, trip: string, request: Request) {
  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.length > MAX_FILE) return 413
  const type = typeOf(bytes)
  if (!type) return 415
  const row = await find(DB, user, trip)
  if (!row || (JSON.parse(row.data) as Trip).deleted) return 404
  const id = crypto.randomUUID()
  const { meta } = await DB.prepare(
    `INSERT INTO file (id, owner, trip, type, size) SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT coalesce(sum(size), 0) FROM file WHERE owner = ?2) + ?5 <= ${ROOM.owner}
     AND (SELECT coalesce(sum(size), 0) FROM file) + ?5 <= ${ROOM.all}`,
  )
    .bind(id, row.owner, trip, type, bytes.length)
    .run()
  if (!meta.changes) return 507
  try {
    await FILES.put(keyOf(row.owner, trip, id), bytes, { httpMetadata: { contentType: type } })
  } catch (error) {
    await DB.prepare('DELETE FROM file WHERE id = ?').bind(id).run()
    throw error
  }
  return { id, type }
}

export async function readFile({ DB, FILES }: Env, user: string, id: string, request: Request) {
  const file = await DB.prepare('SELECT trip, owner, type FROM file WHERE id = ?').bind(id).first<{ trip: string; owner: string; type: string }>()
  if (!file || (await find(DB, user, file.trip))?.owner !== file.owner) return
  // A file never changes, so a browser that still has it only asks whether it may show it
  const headers = { etag: `"${id}"`, 'cache-control': 'private, no-cache' }
  if (request.headers.get('if-none-match')?.includes(id)) return new Response(null, { status: 304, headers })
  const body = (await FILES.get(keyOf(file.owner, file.trip, id)))?.body ?? (await fromDatabase(DB, id))
  if (!body) return
  return new Response(body, { headers: { ...headers, 'content-type': file.type, 'content-disposition': 'inline', 'x-content-type-options': 'nosniff' } })
}

/** The first tickets were kept in the database. */
async function fromDatabase(db: D1Database, id: string) {
  const { results } = await db.prepare('SELECT data FROM file_part WHERE file = ? ORDER BY n').bind(id).all<{ data: string }>()
  return results.length ? Buffer.concat(results.map(({ data }) => Buffer.from(data, 'base64'))) : undefined
}

/** Everything whose name starts like this: all files of a person, or of one trip */
export async function removeAll(bucket: R2Bucket, start: string) {
  for (;;) {
    const { objects, truncated } = await bucket.list({ prefix: start })
    if (objects.length) await bucket.delete(objects.map(({ key }) => key))
    if (!truncated) return
  }
}

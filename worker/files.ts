import type { Trip } from '../src/trips.ts'
import { find } from './trips.ts'

// Tickets: a PDF or a photo that belongs to a trip. Everyone on the trip can open them.
// ponytail: they're in the database, which holds 500 MB for free. Move them to R2 once ROOM gets tight.

export const MAX_FILE = 4_000_000
/** For all the trips of one person, and for everyone together. A full database would stop trips from saving too. */
const ROOM = { owner: 40_000_000, all: 250_000_000 }
const PART = 1_200_000

/** What it really is, whatever the browser says */
function typeOf(bytes: Uint8Array) {
  const start = (text: string, at = 0) => [...text].every((letter, i) => bytes[at + i] === letter.charCodeAt(0))
  if (start('%PDF-')) return 'application/pdf'
  if (start('\xff\xd8\xff')) return 'image/jpeg'
  if (start('\x89PNG')) return 'image/png'
}

/** Returns the file as a booking keeps it, or the status that says why not. */
export async function saveFile(db: D1Database, user: string, trip: string, request: Request) {
  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.length > MAX_FILE) return 413
  const type = typeOf(bytes)
  if (!type) return 415
  const row = await find(db, user, trip)
  if (!row || (JSON.parse(row.data) as Trip).deleted) return 404
  const id = crypto.randomUUID()
  const { meta } = await db
    .prepare(
      `INSERT INTO file (id, owner, trip, type, size) SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT coalesce(sum(size), 0) FROM file WHERE owner = ?2) + ?5 <= ${ROOM.owner}
       AND (SELECT coalesce(sum(size), 0) FROM file) + ?5 <= ${ROOM.all}`,
    )
    .bind(id, row.owner, trip, type, bytes.length)
    .run()
  if (!meta.changes) return 507
  for (let n = 0; n * PART < bytes.length; n++)
    await db
      .prepare('INSERT INTO file_part (file, n, data) VALUES (?, ?, ?)')
      .bind(id, n, Buffer.from(bytes.subarray(n * PART, (n + 1) * PART)).toString('base64'))
      .run()
  return { id, type }
}

export async function readFile(db: D1Database, user: string, id: string) {
  const file = await db.prepare('SELECT trip, owner, type, size FROM file WHERE id = ?').bind(id).first<{ trip: string; owner: string; type: string; size: number }>()
  if (!file || (await find(db, user, file.trip))?.owner !== file.owner) return
  const { results } = await db.prepare('SELECT data FROM file_part WHERE file = ? ORDER BY n').bind(id).all<{ data: string }>()
  const bytes = Buffer.concat(results.map(({ data }) => Buffer.from(data, 'base64')))
  if (bytes.length !== file.size) return
  return new Response(bytes, {
    headers: { 'content-type': file.type, 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' },
  })
}

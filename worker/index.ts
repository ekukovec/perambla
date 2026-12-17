import { isTravel } from '../src/travel.ts'
import { MAX_TRIPS, readTrip } from '../src/trips.ts'
import { createAuth, hasGoogle, unsent, type Env } from './auth.ts'

// The app and the marketing page are static files. Only /api/* runs this code.

const MAX_BODY = 1_000_000
const MAX_PHOTO = 60_000

type Row = { data: string }
const auths = new Map<string, ReturnType<typeof createAuth>>()

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { origin, pathname } = new URL(request.url)
    if (!auths.has(origin)) auths.set(origin, createAuth(env, origin))
    const auth = auths.get(origin)!
    if (Number(request.headers.get('content-length')) > MAX_BODY) return fail(413)
    if (pathname.startsWith('/api/auth/')) {
      const response = await auth.handler(request)
      return unsent.has(request) ? fail(unsent.get(request)!) : response
    }

    // Only our own pages may change anything. The browser sets this header, so another site can't fake it.
    if (request.method !== 'GET' && request.headers.get('origin') !== origin) return fail(403)
    const session = await auth.api.getSession({ headers: request.headers })
    const route = `${request.method} ${pathname}`

    if (route === 'POST /api/sync') {
      const providers = hasGoogle(env) ? ['google'] : []
      if (!session) return Response.json({ user: null, trips: [], providers })
      const body = (await read(request)) as { user?: unknown; trips?: unknown } | undefined
      if (!body) return fail(400)
      // A tab can be open from before someone else logged in here, and its trips aren't theirs
      if (body.user === session.user.id && Array.isArray(body.trips)) await saveTrips(env.DB, session.user.id, body.trips)
      return Response.json({ user: describe(session.user), trips: await loadTrips(env.DB, session.user.id), providers })
    }
    if (!session) return fail(401)

    if (route === 'PUT /api/me') {
      const changes = readMe(await read(request))
      if (!changes) return fail(400)
      const { name, image, travel } = { ...session.user, ...changes }
      await env.DB.prepare('UPDATE user SET name = ?, image = ?, travel = ? WHERE id = ?')
        .bind(name, image ?? null, travel ?? null, session.user.id)
        .run()
      return Response.json(describe({ ...session.user, name, image, travel }))
    }
    if (route === 'GET /api/export') {
      const { results: logins } = await env.DB.prepare('SELECT providerId, accountId, createdAt FROM account WHERE userId = ?')
        .bind(session.user.id)
        .all()
      const everything = { account: session.user, logins, trips: await loadTrips(env.DB, session.user.id) }
      return new Response(JSON.stringify(everything, null, 2), {
        headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="perambla.json"' },
      })
    }
    return fail(404)
  },
}

const fail = (status: number) => Response.json({ error: status }, { status })

async function read(request: Request): Promise<unknown> {
  try {
    const text = await request.text()
    return text.length > MAX_BODY ? undefined : JSON.parse(text)
  } catch {
    return undefined
  }
}

type User = { id: string; email: string; name: string; image?: string | null; travel?: string | null }
const describe = ({ id, email, name, image, travel }: User) => ({
  id,
  email,
  name,
  image: image ?? null,
  travel: travel ? JSON.parse(travel) : null,
})

/** The name, photo and travel preferences someone may change about themselves. */
function readMe(value: unknown): Partial<User> | undefined {
  const { name, image, travel } = (value ?? {}) as Record<string, unknown>
  const changes: Partial<User> = {}
  if (name !== undefined) {
    if (typeof name !== 'string' || name.length > 60) return
    changes.name = name.trim()
  }
  if (image !== undefined) {
    const isPhoto = typeof image === 'string' && image.length <= MAX_PHOTO && /^data:image\/(webp|jpeg|png);base64,[\w+/=]+$/.test(image)
    if (image !== null && !isPhoto) return
    changes.image = image as string | null
  }
  if (travel !== undefined) {
    if (!isTravel(travel)) return
    changes.travel = JSON.stringify({ start: travel.start, stops: travel.stops, walk: travel.walk })
  }
  return changes
}

async function loadTrips(db: D1Database, user: string) {
  const { results } = await db.prepare('SELECT data FROM trip WHERE user = ? ORDER BY updated').bind(user).all<Row>()
  return results.map((row) => JSON.parse(row.data))
}

/** Saves the trips that are newer than what we have. A deleted trip keeps only a marker for the other devices. */
async function saveTrips(db: D1Database, user: string, values: unknown[]) {
  const statement = db.prepare(
    `INSERT INTO trip (user, id, updated, data)
     SELECT ?1, ?2, ?3, ?4
     WHERE (SELECT count(*) FROM trip WHERE user = ?1) < ${MAX_TRIPS} OR EXISTS (SELECT 1 FROM trip WHERE user = ?1 AND id = ?2)
     ON CONFLICT (user, id) DO UPDATE SET updated = excluded.updated, data = excluded.data
     WHERE excluded.updated > trip.updated`,
  )
  const trips = values.slice(0, MAX_TRIPS).flatMap((value) => readTrip(value) ?? [])
  if (!trips.length) return
  await db.batch(
    trips.map((trip) => {
      // A phone with its clock in the future would otherwise win forever
      const updated = Math.min(trip.updated, Date.now())
      const content = trip.deleted ? { kept: [], plan: null, progress: null, dismissed: [] } : {}
      return statement.bind(user, trip.id, updated, JSON.stringify({ ...trip, ...content, updated, dirty: undefined }))
    }),
  )
}

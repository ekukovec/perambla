import { isTravel } from '../src/travel.ts'
import { createAuth, hasGoogle, unsent, type Env } from './auth.ts'
import { invite, join, leave, loadTrips, readInvite, saveTrips, stopInviting } from './trips.ts'

// The app and the marketing page are static files. Only /api/* runs this code.

const MAX_BODY = 1_000_000
const MAX_PHOTO = 60_000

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
      const isTheirs = body.user === session.user.id && Array.isArray(body.trips)
      const saved = isTheirs ? await saveTrips(env.DB, session.user.id, body.trips as unknown[]) : []
      return Response.json({ user: describe(session.user), trips: await loadTrips(env.DB, session.user.id), saved, providers })
    }
    // Anyone with the link sees what they're invited to, before they register
    if (route === 'POST /api/invited') return answer(await readInvite(env.DB, ((await read(request)) as Ask)?.invite))
    if (!session) return fail(401)

    if (/^(POST|DELETE) \/api\/(invite|join|leave)$/.test(route)) {
      const { trip, invite: token, user } = ((await read(request)) ?? {}) as NonNullable<Ask>
      const me = session.user.id
      if (route === 'POST /api/invite') return answer(await invite(env.DB, me, trip))
      if (route === 'DELETE /api/invite') return answer(await stopInviting(env.DB, me, trip))
      if (route === 'POST /api/join') return answer(await join(env.DB, me, token))
      if (route === 'POST /api/leave') return answer(await leave(env.DB, me, trip, user ?? me))
    }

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

type Ask = { trip?: unknown; invite?: unknown; user?: unknown } | null | undefined

/** What was asked for, or the status that says why not. */
const answer = (result: object | number) => (typeof result === 'number' ? fail(result) : Response.json(result))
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

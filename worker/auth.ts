import { betterAuth } from 'better-auth'
import { emailOTP } from 'better-auth/plugins'

export type Env = {
  DB: D1Database
  EMAIL: SendEmail
  BETTER_AUTH_SECRET: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
}

const DAY = 60 * 60 * 24
const CODE_MINUTES = 10
const CODES_PER_HOUR = 5

export const hasGoogle = (env: Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)

export const createAuth = (env: Env, origin: string) =>
  betterAuth({
    appName: 'Perambla',
    baseURL: origin,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    telemetry: { enabled: false },
    // Long, because a trip is planned months ahead and then used offline. Using the app extends it.
    // Deleting an account asks for confirmation on screen instead of a fresh login.
    session: { expiresIn: 90 * DAY, updateAge: DAY, freshAge: 0 },
    user: {
      additionalFields: { travel: { type: 'string', required: false, input: false } },
      deleteUser: { enabled: true },
    },
    account: { accountLinking: { allowUnlinkingAll: true } }, // an email code always works
    socialProviders: hasGoogle(env)
      ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' } }
      : {},
    // Names, photos and preferences go through /api/me, which checks them
    disabledPaths: ['/update-user', '/get-access-token', '/refresh-token', '/account-info'],
    // Keep only what we use: no Google photo or tokens, and no IP address or browser with each login
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, name: user.name.slice(0, 60), image: null } }) } },
      account: {
        create: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
        update: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
      },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: '', userAgent: '' } }) } },
    },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/email-otp/*': { window: 3600, max: 30 },
        '/sign-in/email-otp': { window: 600, max: 20 },
      },
    },
    plugins: [
      emailOTP({
        expiresIn: CODE_MINUTES * 60,
        storeOTP: 'hashed',
        changeEmail: { enabled: true },
        sendVerificationOTP: async ({ email, otp }, ctx) => {
          // The library only logs an error from here, so note it for index.ts to answer with
          const fail = (status: number) => void (ctx?.request && unsent.set(ctx.request, status))
          if (!(await mayGetCode(env.DB, email))) return fail(429)
          const message = {
            from: { name: 'Perambla', email: 'login@perambla.com' },
            to: email,
            replyTo: 'support@perambla.com',
            subject: `${otp} is your Perambla code`,
            text: `Your code is ${otp}. It works for ${CODE_MINUTES} minutes.\n\nIf you didn’t ask for it, you can ignore this email.`,
          }
          await env.EMAIL.send(message).catch((error: unknown) => {
            console.error('Code not sent:', error)
            fail(502)
          })
        },
      }),
    ],
  })

const NO_TOKENS = { accessToken: null, refreshToken: null, idToken: null }

/** Requests for a code that didn't go out, with the status to answer. */
export const unsent = new WeakMap<Request, number>()

/** Nobody's inbox can be flooded, however many addresses the requests come from. */
async function mayGetCode(db: D1Database, email: string) {
  const now = Date.now()
  const row = await db
    .prepare(
      `INSERT INTO rateLimit (id, key, count, lastRequest) VALUES (?1, ?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN lastRequest < ?3 THEN 1 ELSE count + 1 END,
         lastRequest = CASE WHEN lastRequest < ?3 THEN ?2 ELSE lastRequest END
       RETURNING count`,
    )
    .bind(`code|${email}`, now, now - 3_600_000)
    .first<{ count: number }>()
  return row!.count <= CODES_PER_HOUR
}

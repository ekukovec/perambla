import { betterAuth } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { emailOTP } from 'better-auth/plugins'
import { sendEmail } from './email.ts'
import { removeAll } from './files.ts'
import { confirmEmail, loginCode, welcome, write } from './letters.ts'

export type Env = {
  DB: D1Database
  FILES: R2Bucket
  RESEND_API_KEY?: string
  BETTER_AUTH_SECRET: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** The email address of whoever checks the plans people publish */
  REVIEWER?: string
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
    // Using the app extends it, so that a trip planned months ahead still opens offline. Deleting an account asks for
    // confirmation on screen instead of a fresh login.
    session: { expiresIn: 30 * DAY, updateAge: DAY, freshAge: 0 },
    user: {
      additionalFields: { travel: { type: 'string', required: false, input: false } },
      // The database removes everything else along with the user
      deleteUser: { enabled: true, beforeDelete: ({ id }) => removeAll(env.FILES, `${id}/`) },
    },
    account: { accountLinking: { allowUnlinkingAll: true } }, // an email code always works
    socialProviders: hasGoogle(env)
      ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' } }
      : {},
    // Names, photos and preferences go through /api/me, which checks them
    disabledPaths: ['/update-user', '/get-access-token', '/refresh-token', '/account-info'],
    // Keep only what we use: no Google photo or tokens, and no IP address or browser with each login
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({ data: { ...user, name: user.name.slice(0, 60), image: null } }),
          after: async ({ email }) => void (await sendEmail(env.RESEND_API_KEY, new URL(origin).hostname === 'localhost', { to: email, ...write(welcome()) })),
        },
      },
      account: {
        create: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
        update: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
      },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: '', userAgent: '' } }) } },
    },
    // Someone who didn't tick "Keep me logged in" is logged out when the browser closes
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const session = ctx.context.newSession
        const isBrief = ctx.request && new URL(ctx.request.url).searchParams.get('remember') === 'no'
        if (ctx.path === '/sign-in/email-otp' && session && isBrief) await setSessionCookie(ctx, session, true)
      }),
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
        sendVerificationOTP: async ({ email, otp, type }, ctx) => {
          // The library only logs an error from here, so note it for index.ts to answer with
          const fail = (status: number) => void (ctx?.request && unsent.set(ctx.request, status))
          if (!(await isAllowed(env.DB, `code|${email}`, CODES_PER_HOUR, 3_600_000))) return fail(429)
          const status = await sendEmail(env.RESEND_API_KEY, new URL(origin).hostname === 'localhost', {
            to: email,
            ...write((type === 'change-email' ? confirmEmail : loginCode)(otp, CODE_MINUTES)),
          })
          if (status) fail(status)
        },
      }),
    ],
  })

const NO_TOKENS = { accessToken: null, refreshToken: null, idToken: null }

/** Requests for a code that didn't go out, with the status to answer. */
export const unsent = new WeakMap<Request, number>()

/** Nobody's inbox can be flooded, however many addresses the requests come from. `window` is in milliseconds. */
export async function isAllowed(db: D1Database, key: string, max: number, window: number) {
  const now = Date.now()
  const row = await db
    .prepare(
      `INSERT INTO rateLimit (id, key, count, lastRequest) VALUES (?1, ?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN lastRequest < ?3 THEN 1 ELSE count + 1 END,
         lastRequest = CASE WHEN lastRequest < ?3 THEN ?2 ELSE lastRequest END
       RETURNING count`,
    )
    .bind(key, now, now - window)
    .first<{ count: number }>()
  return row!.count <= max
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendEmail } from '../worker/email.ts'
import { loginCode, tripInvite, write } from '../worker/letters.ts'

const email = { to: 'a@example.com', subject: '123456 is your Perambla code', text: 'Your code is 123456.', html: '<p>123456</p>' }

test('an email that did not go out is never reported as sent', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch')
  const answer = (status: number, body: string) => fetch.mock.mockImplementation(async () => new Response(body, { status }))

  answer(200, '{"id":"1"}')
  assert.equal(await sendEmail('key', false, email), undefined)
  const sent = JSON.parse(fetch.mock.calls[0].arguments[1]!.body as string)
  assert.equal(sent.to, email.to)
  assert.equal(sent.reply_to, 'support@perambla.com')

  answer(429, '{"name":"daily_quota_exceeded"}')
  assert.equal(await sendEmail('key', false, email), 503)
  answer(429, '{"name":"rate_limit_exceeded"}')
  assert.equal(await sendEmail('key', false, email), 502)
  answer(500, 'not json')
  assert.equal(await sendEmail('key', false, email), 502)
  fetch.mock.mockImplementation(async () => { throw new Error('no network') })
  assert.equal(await sendEmail('key', false, email), 502)
  answer(401, '{"name":"missing_api_key"}')
  assert.equal(await sendEmail(undefined, false, email), 502) // live, but the key was forgotten
})

test('an email says the same with and without its layout, and a name can’t add anything to it', () => {
  const code = write(loginCode('123456', 10))
  for (const text of [code.subject, code.text, code.html]) assert.match(text, /123456/)
  const { html, text } = write(tripInvite('<a href="https://evil.example">Anna</a>', 'Ljubljana', '14 May', 'https://perambla.com/app#join/1'))
  assert.ok(!html.includes('<a href="https://evil.example"'))
  for (const version of [html, text]) assert.ok(version.includes('https://perambla.com/app#join/1'))
})

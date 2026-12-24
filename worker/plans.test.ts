import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { newPart, newTrip } from '../src/account.ts'
import { publish, review } from './plans.ts'

/** As much of D1 as plans.ts uses, on a database with our own migrations */
function database() {
  const sqlite = new DatabaseSync(':memory:')
  for (const file of readdirSync('migrations').sort()) sqlite.exec(readFileSync(`migrations/${file}`, 'utf8'))
  const prepare = (sql: string) => ({
    bind: (...values: never[]) => ({
      first: async () => sqlite.prepare(sql).get(...values) ?? null,
      run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
    }),
  })
  return { sqlite, db: { prepare } as never }
}

test('a photo taken off a live plan is gone at once, and only a new text or photo is checked', async () => {
  const { sqlite, db } = database()
  const sara = { id: 'sara', name: 'Sara', image: 'data:portrait' }
  const trip = { ...newTrip('piran'), id: 't1', updated: 1 }
  trip.parts = [{ ...newPart('piran', trip.parts[0].dates), id: 'p1' }]
  sqlite.prepare('INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, 0, 0)').run('sara', 'Sara', 'sara@example.com')
  sqlite.prepare('INSERT INTO trip (user, id, updated, data) VALUES (?, ?, 1, ?)').run('sara', 't1', JSON.stringify(trip))
  const send = async (intro: string, withPhoto: boolean) => {
    const plan = await publish(db, sara, { trip: 't1', part: 'p1', intro, days: [['tartini-square']], withPhoto })
    assert.ok(typeof plan !== 'number', `refused with ${plan}`)
    return plan
  }
  const check = async (plan: { id: string; updated: number }, isLive: boolean) => assert.deepEqual(await review(db, { ...plan, isLive }), {})
  const row = () => ({ ...(sqlite.prepare('SELECT intro, photo, status, next FROM published').get() as Record<string, string | null>) })

  await check(await send('Slow days', true), true)
  assert.deepEqual(row(), { intro: 'Slow days', photo: sara.image, status: 'live', next: null })

  // Only the photo goes: nothing to check
  await send('Slow days', false)
  assert.deepEqual(row(), { intro: 'Slow days', photo: null, status: 'live', next: null })

  // Putting it back waits
  const back = await send('Slow days', true)
  assert.equal(row().photo, null)
  assert.equal(back.status, 'waiting')
  await check(back, true)
  assert.equal(row().photo, sara.image)

  // With a new text, the photo goes at once and stays gone when the text is refused
  const changed = await send('Fast days', false)
  assert.deepEqual([row().intro, row().photo, changed.status], ['Slow days', null, 'waiting'])
  await check(changed, false)
  assert.deepEqual([row().intro, row().photo, row().status], ['Slow days', null, 'live'])
})

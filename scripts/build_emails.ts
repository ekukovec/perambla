import { mkdirSync, writeFileSync } from 'node:fs'
import * as letters from '../worker/letters.ts'

// Writes every email to emails/, with the names that Resend fills in where the words differ: node scripts/build_emails.ts
const all = {
  'login-code': letters.loginCode('{{{CODE}}}', '{{{MINUTES}}}'),
  'confirm-email': letters.confirmEmail('{{{CODE}}}', '{{{MINUTES}}}'),
  'plan-waiting': letters.planWaiting('{{{LINK}}}'),
  'email-changed': letters.emailChanged('{{{NEW_EMAIL}}}'),
  welcome: letters.welcome(),
  'trip-invite': letters.tripInvite('{{{FRIEND}}}', '{{{TRIP}}}', '{{{DATES}}}', '{{{LINK}}}'),
  'trip-soon': letters.tripSoon('{{{TRIP}}}', '{{{DAY}}}', '{{{LINK}}}'),
  'plan-online': letters.planOnline('{{{PLAN}}}', '{{{LINK}}}'),
  'plan-refused': letters.planRefused('{{{PLAN}}}', '{{{REASON}}}', '{{{LINK}}}'),
  'account-deleted': letters.accountDeleted(),
}
mkdirSync('emails', { recursive: true })
for (const [name, letter] of Object.entries(all)) writeFileSync(`emails/${name}.html`, letters.write(letter).html)

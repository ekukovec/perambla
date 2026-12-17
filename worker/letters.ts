import type { Email } from './email.ts'

// What our emails say and how they look. `node scripts/build_emails.ts` writes each one to emails/, to look at or to
// paste into a template at Resend.

type Letter = {
  subject: string
  title: string
  lines: string[]
  code?: string
  button?: [text: string, url: string]
  /** Smaller, at the end */
  small?: string
}

const SITE = 'https://perambla.com'
const SUPPORT = 'support@perambla.com'

// Sent by the app

export const loginCode = (code: string, minutes: number | string): Letter => ({
  subject: `${code} is your Perambla code`,
  title: 'Your code to log in',
  code,
  lines: [`Type it in the app. It works for ${minutes} minutes.`],
  small: 'If you didn’t ask for it, you can ignore this email. Nobody can log in without the code.',
})

export const confirmEmail = (code: string, minutes: number | string): Letter => ({
  subject: `${code} confirms your new email address`,
  title: 'Confirm your new email address',
  code,
  lines: [`Type this code in the app, and from then on you log in with this address. It works for ${minutes} minutes.`],
  small: 'If you didn’t ask for it, you can ignore this email. Nothing changes without the code.',
})

export const planWaiting = (url: string): Letter => ({
  subject: 'A plan is waiting to be checked',
  title: 'A plan is waiting to be checked',
  lines: ['Someone wants to put a plan online. Read the text and look at the photo before it goes live.'],
  button: ['Check the plan', url],
})

// Not sent yet

export const emailChanged = (email: string): Letter => ({
  subject: 'Your email address was changed',
  title: 'Your email address was changed',
  lines: [`From now on you log in to Perambla with ${email}. This address no longer works.`],
  small: `If this wasn’t you, write to ${SUPPORT} straight away.`,
})

export const welcome = (): Letter => ({
  subject: 'Welcome to Perambla',
  title: 'Welcome to Perambla',
  lines: [
    'Choose a city and keep the places you like. Perambla puts them in an order you can walk, day by day, with opening hours in mind.',
    'Open your trip once before you leave. After that the plan, the maps and your tickets work without a connection.',
  ],
  button: ['Plan a trip', `${SITE}/app#new`],
  small: `Something missing or not working? Write to ${SUPPORT}.`,
})

export const tripInvite = (name: string, trip: string, dates: string, url: string): Letter => ({
  subject: `${name} invites you to plan ${trip}`,
  title: `Plan ${trip} with ${name}`,
  lines: [`${dates}. Keep the places you’d like to see, and you both get the same plan, tickets and costs.`],
  button: ['See the trip', url],
  small: `You got this because ${name} typed in your address. If you don’t know them, you can ignore it.`,
})

export const tripSoon = (trip: string, day: string, url: string): Letter => ({
  subject: `${trip} starts on ${day}`,
  title: `${trip} starts on ${day}`,
  lines: ['Open the trip on your phone while you have a connection. Then the plan, the maps and your tickets are with you when you don’t.'],
  button: ['Open the trip', url],
})

export const planOnline = (plan: string, url: string): Letter => ({
  subject: 'Your plan is online',
  title: 'Your plan is online',
  lines: [`Anyone can now read “${plan}” and use it for their own trip. You can take it offline whenever you want.`],
  button: ['See your plan', url],
})

export const planRefused = (plan: string, reason: string, url: string): Letter => ({
  subject: 'Your plan isn’t online yet',
  title: 'Your plan isn’t online yet',
  lines: [`We read “${plan}” and didn’t put it online. ${reason}`, 'Change it and send it again whenever you like. Your trip itself stays as it is.'],
  button: ['Change the plan', url],
  small: `If you disagree, write to ${SUPPORT}, and a person will look at it again.`,
})

export const accountDeleted = (): Letter => ({
  subject: 'Your account is deleted',
  title: 'Your account is deleted',
  lines: ['Your trips, photos and tickets are gone with it. Backups of the database disappear within 30 days.', 'Thank you for travelling with Perambla.'],
  small: `If this wasn’t you, write to ${SUPPORT}.`,
})

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)

/** Both versions: every email also has one without any layout, which some people read and spam filters look for. */
export function write({ subject, title, lines, code, button, small }: Letter): Omit<Email, 'to'> {
  const text = [title, code, ...lines, button?.join(':\n'), small, `Perambla\n${SITE}`].filter(Boolean).join('\n\n')
  // Email programs ignore most of what a web page can do: tables and styles on each element work everywhere
  const sans = "font-family:'Schibsted Grotesk','Helvetica Neue',Helvetica,Arial,sans-serif"
  const serif = "font-family:Newsreader,Georgia,'Times New Roman',serif"
  const link = (url: string, name: string) => `<a href="${url}" style="color:#5c6466;text-decoration:underline">${name}</a>`
  const rows = [
    `<tr><td style="padding:0 0 32px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:0 12px 0 0"><a href="${SITE}"><img src="${SITE}/icon-192.png" width="36" height="36" alt="" style="display:block;border:0"></a></td>
<td style="${sans};font-size:18px;font-weight:500;color:#15191a">Perambla</td>
</tr></table></td></tr>`,
    `<tr><td style="padding:0 0 16px"><h1 style="margin:0;${sans};font-size:30px;line-height:34px;font-weight:500;letter-spacing:-0.6px;color:#15191a">${escape(title)}</h1></td></tr>`,
    code &&
      `<tr><td style="padding:8px 0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#e8f0ee" style="padding:20px 24px;background:#e8f0ee;${sans};font-size:40px;line-height:48px;font-weight:500;letter-spacing:6px;color:#1f6f63">${escape(code)}</td>
</tr></table></td></tr>`,
    ...lines.map((line) => `<tr><td style="padding:0 0 16px;${serif};font-size:18px;line-height:27px;color:#15191a">${escape(line)}</td></tr>`),
    button &&
      `<tr><td style="padding:12px 0 24px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#15191a" style="background:#15191a"><a href="${escape(button[1])}" style="display:inline-block;padding:14px 32px;${sans};font-size:16px;line-height:20px;font-weight:500;color:#ffffff;text-decoration:none">${escape(button[0])}</a></td>
</tr></table></td></tr>`,
    small && `<tr><td style="padding:0 0 16px;${sans};font-size:14px;line-height:21px;color:#5c6466">${escape(small)}</td></tr>`,
    `<tr><td style="padding:20px 0 0;border-top:1px solid #dde1e1;${sans};font-size:13px;line-height:20px;color:#5c6466">${link(SITE, 'perambla.com')} &nbsp; ${link(`mailto:${SUPPORT}`, SUPPORT)} &nbsp; ${link(`${SITE}/privacy`, 'Privacy')}</td></tr>`,
  ]
  // The first line of the list in an inbox, next to the subject
  const preview = escape(lines[0])
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"><tr><td align="center" style="padding:32px 20px 48px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;text-align:left">
${rows.filter(Boolean).join('\n')}
</table>
</td></tr></table>
</body>
</html>
`
  return { subject, text, html }
}

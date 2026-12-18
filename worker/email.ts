export type Email = { to: string; subject: string; text: string; html: string }

/** Sends through Resend. Answers nothing when it went out, or the status to give the app. */
export async function sendEmail(key: string | undefined, isLocal: boolean, email: Email): Promise<502 | 503 | undefined> {
  if (!key && isLocal) {
    console.log(`To: ${email.to}\nSubject: ${email.subject}`)
    return
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      // Resend refuses requests without a user agent, and Workers don't add one
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'user-agent': 'worker' },
      body: JSON.stringify({ from: 'Perambla <login@perambla.com>', reply_to: 'support@perambla.com', ...email }),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return
    const { name } = (await response.json().catch(() => ({}))) as { name?: string }
    console.error('Email not sent:', response.status, name)
    return name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded' ? 503 : 502
  } catch (error) {
    console.error('Email not sent:', error)
    return 502
  }
}

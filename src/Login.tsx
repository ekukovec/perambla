import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { invitation, keepLoggedIn, problem, send, syncNow, titleOfTrip, useAccount, type Invited } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatRange } from './dates.ts'
import type { City } from './places.ts'
import { datesOf, type Trip } from './trips.ts'

type Props = { city: City; invited?: Invited; back?: string; saving?: Trip }

/** Registering and logging in are the same thing: whoever can read the email gets in. `saving` is a trip to save after. */
export function Login({ city, invited, back, saving }: Props) {
  const { providers } = useAccount()
  const [email, setEmail] = useState('')
  // Where they came from, or else Home
  // The trip this is about
  const card = invited ?? saving
  const came = back ?? ''
  const [backPage] = came.split('/')
  const backTo: [string, string] = ['#city', '#places', '#trip', '#plan'].includes(backPage)
    ? [came, `Back to ${city.name}`]
    : backPage === '#published'
      ? [came, 'Back to the plan']
      : backPage === '#traveller'
        ? [came, 'Back']
        : backPage === '#discover'
          ? ['#discover', 'Back to Discover']
          : ['#home', 'Home']
  const [isSent, setSent] = useState(false)

  if (isSent)
    return (
      <Frame>
        <button className="back" onClick={() => setSent(false)}>
          Use another email
        </button>
        <h1>Check your email</h1>
        <p className="prose">We sent a six-digit code to {email}.</p>
        <CodeForm
          onCode={async (otp, form) => {
            const isKept = form.get('remember') === 'on'
            await send(`/api/auth/sign-in/email-otp${isKept ? '' : '?remember=no'}`, { email, otp })
            keepLoggedIn(isKept)
            await syncNow()
          }}
          onAgain={() => sendCode(email)}
        >
          <label className="remember">
            <input type="checkbox" name="remember" defaultChecked />
            Keep me logged in for 30 days
          </label>
          <p className="small">On a computer you share with others, untick this.</p>
        </CodeForm>
      </Frame>
    )
  return (
    <Frame>
      {!invited && (
        <a className="back" href={backTo[0]}>
          {backTo[1]}
        </a>
      )}
      {card && (
        <div className="wanted" data-city={card.parts[0].city}>
          <CityPhoto city={cityOf(card.parts[0].city)} isSmall />
          <p>
            {titleOfTrip(card)} <span>{formatRange(datesOf(card))}</span>
          </p>
        </div>
      )}
      <h1>{invited ? invitation(invited) : saving ? 'Save your trip' : 'Log in or register'}</h1>
      <p className="prose">
        {invited
          ? 'Log in or register to join. Then you can keep places and change the plan too.'
          : saving
            ? `Register or log in, and ${titleOfTrip(saving)} is saved on every device you use.`
            : 'Your places and plans are saved to your account, on every device you use.'}
      </p>
      <EmailForm
        label="Email"
        button="Send me a code"
        onEmail={async (email) => {
          await sendCode(email)
          setEmail(email)
          setSent(true)
        }}
      />
      {providers.includes('google') && (
        <>
          <p className="or">or</p>
          <button className="button plain" onClick={withGoogle}>
            <GoogleLogo />
            Continue with Google
          </button>
        </>
      )}
      <p className="small">
        New here? This creates your account. By continuing you accept the <a href="/terms">terms</a> and{' '}
        <a href="/privacy">privacy policy</a>.
      </p>
    </Frame>
  )
}

const sendCode = (email: string) => send('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })

async function withGoogle() {
  sessionStorage.setItem('view', location.hash)
  const { url } = await send<{ url: string }>('/api/auth/sign-in/social', { provider: 'google', callbackURL: '/app' })
  location.assign(url)
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="login">
      <img src="/site/street.webp" alt="" />
      <div className="form">{children}</div>
    </main>
  )
}

type EmailFormProps = { label: string; button: string; onEmail: (email: string) => Promise<void> }

export function EmailForm({ label, button, onEmail }: EmailFormProps) {
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email')).trim().toLowerCase()
    setBusy(true)
    setError('')
    await onEmail(email).catch((status) => {
      setError(problem(status, 'We couldn’t send the code. Check the address and try again.'))
      setBusy(false)
    })
  }
  return (
    <form onSubmit={submit}>
      <label className="field">
        {label}
        <input name="email" type="email" autoComplete="email" required maxLength={200} aria-invalid={!!error} aria-describedby="email-error" />
      </label>
      <p className="error" id="email-error" role="alert">
        {error}
      </p>
      <button className="button" disabled={isBusy}>
        {button}
      </button>
    </form>
  )
}

type CodeFormProps = { onCode: (code: string, form: FormData) => Promise<void>; onAgain: () => Promise<unknown>; children?: ReactNode }

export function CodeForm({ onCode, onAgain, children }: CodeFormProps) {
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [isBusy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get('code')).replace(/\D/g, '')
    setBusy(true)
    setError('')
    await onCode(code, form).catch((status) => {
      setError(problem(status, 'That code didn’t work. Check it, or ask for a new one.'))
      setBusy(false)
      // Back in the field, ready for the right code
      input.current?.focus()
      input.current?.select()
    })
  }
  return (
    <form onSubmit={submit}>
      <label className="field code">
        Six-digit code
        <input
          ref={input}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\s*(\d\s*){6}"
          title="Six digits"
          required
          autoFocus
          aria-invalid={!!error}
          aria-describedby="code-error"
        />
      </label>
      <p className="error" id="code-error" role="alert">
        {error}
      </p>
      {children}
      <button className="button" disabled={isBusy}>
        Continue
      </button>
      <button
        type="button"
        className="quiet"
        onClick={() => {
          setError('')
          setNote('')
          onAgain().then(
            () => setNote('We sent a new code. The old one no longer works.'),
            (status) => setError(problem(status, 'We couldn’t send a new code. Try again in a moment.')),
          )
        }}
      >
        Send a new code
      </button>
      <p className="small" role="status">
        {note}
      </p>
    </form>
  )
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.54-5.17 3.54-8.97z" />
      <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96h-4.01v3.14C3.515 21.3 7.565 24 12.255 24z" />
      <path fill="#FBBC05" d="M5.535 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62h-4.01a11.74 11.74 0 0 0 0 10.76l4.01-3.14z" />
      <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.73 6.62l4.01 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  )
}

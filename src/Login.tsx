import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { invitation, keepLoggedIn, problem, send, syncNow, titleOfTrip, useAccount, type Invited } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatRange } from './dates.ts'
import type { City } from './places.ts'
import { TripTitle } from './Tabs.tsx'
import { datesOf, type Traveller, type Trip } from './trips.ts'

/** What they log in for, which is finished after the code: a trip to save, a city of a trip to put online, someone to follow */
export type Purpose = { kind: 'save'; trip: Trip } | { kind: 'publish'; trip: Trip; city: string } | { kind: 'follow'; person?: Traveller }

type Props = { city: City; invited?: Invited; back?: string; purpose?: Purpose }

const listOf = (names: string[]) => new Intl.ListFormat('en-GB').format(names)

/** Registering and logging in are the same thing: whoever can read the email gets in. */
export function Login({ city, invited, back, purpose }: Props) {
  const { providers } = useAccount()
  const [email, setEmail] = useState('')
  const trip = purpose && purpose.kind !== 'follow' ? purpose.trip : undefined
  const person = purpose?.kind === 'follow' ? purpose.person : undefined
  const town = purpose?.kind === 'publish' ? cityOf(purpose.city) : undefined
  // Where they came from, or else Home
  const came = back ?? ''
  const [backPage] = came.split('/')
  const backTo: [string, string] =
    backPage === '#trip' && trip
      ? [came, `Back to ${titleOfTrip(trip)}`]
      : ['#city', '#places', '#trip', '#plan'].includes(backPage)
        ? [came, `Back to ${city.name}`]
        : backPage === '#published'
          ? [came, 'Back to the plan']
          : backPage === '#traveller'
            ? [came, person ? `Back to ${person.name}` : 'Back']
            : backPage === '#discover'
              ? ['#discover', 'Back to Discover']
              : ['#home', 'Home']
  // What it's about, the same on both steps, so that "Continue" clearly finishes it
  const card = invited ? (
    <Card city={invited.parts[0].city} name={titleOfTrip(invited)} line={formatRange(datesOf(invited))} />
  ) : purpose?.kind === 'save' ? (
    <Card city={trip!.parts[0].city} name={titleOfTrip(trip!)} line={formatRange(datesOf(trip!))} />
  ) : purpose?.kind === 'publish' ? (
    <Card city={purpose.city} name={<TripTitle trip={trip!} />} line={formatRange(datesOf(trip!))} isSlate />
  ) : (
    person && <Card photo={person.photo} name={person.name} line={listOf(person.cities.map((city) => cityOf(city).name))} isSlate />
  )
  // The town of the trip, or the first one of their plans. Only without a context, the street
  const pictured = town ?? (trip && cityOf(trip.parts[0].city)) ?? (person?.cities[0] ? cityOf(person.cities[0]) : undefined)
  const [isSent, setSent] = useState(false)

  if (isSent)
    return (
      <Frame city={pictured}>
        <button className="back" onClick={() => setSent(false)}>
          Use another email
        </button>
        {card}
        <h1>Check your email</h1>
        <p className="prose">We sent a six-digit code to {email}.</p>
        <CodeForm
          onCode={async (otp, form) => {
            remember(purpose)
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
  const [heading, sentence] = invited
    ? [invitation(invited), 'Log in or register to join. Then you can keep places and change the plan too.']
    : purpose?.kind === 'save'
      ? ['Save your trip', `Register or log in, and ${titleOfTrip(purpose.trip)} is saved on every device you use.`]
      : purpose?.kind === 'publish'
        ? [`Put ${town!.name} online`, 'Register or log in first. Your trip is saved too, then you can say what kind of trip it was.']
        : purpose?.kind === 'follow'
          ? [person ? `Follow ${person.name}` : 'Follow', `Register or log in, and ${person ? `${person.name}’s` : 'their'} new plans show up in Discover.`]
          : ['Log in or register', 'Your places and plans are saved to your account, on every device you use.']
  return (
    <Frame city={pictured}>
      {!invited && (
        <a className="back" href={backTo[0]}>
          {backTo[1]}
        </a>
      )}
      {card}
      <h1>{heading}</h1>
      <p className="prose">{sentence}</p>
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
          <button
            className="button plain"
            onClick={() => {
              remember(purpose)
              void withGoogle()
            }}
          >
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

/** Putting a plan online saves the trip once they're in (App.tsx). A follow was noted when "Follow" was tapped (Traveller.tsx) */
const remember = (purpose?: Purpose) => purpose?.kind === 'publish' && sessionStorage.setItem('publish', purpose.trip.id)

const sendCode = (email: string) => send('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })

async function withGoogle() {
  sessionStorage.setItem('view', location.hash)
  const { url } = await send<{ url: string }>('/api/auth/sign-in/social', { provider: 'google', callbackURL: '/app' })
  location.assign(url)
}

/** The card above the heading. Its photo is only to look at: the name is beside it */
function Card({ city, photo, name, line, isSlate }: { city?: string; photo?: string | null; name: ReactNode; line: string; isSlate?: boolean }) {
  return (
    <div className="wanted" data-city={city}>
      {city ? <CityPhoto city={cityOf(city)} isSmall /> : photo && <img src={photo} alt="" />}
      <p>
        {name}
        <small className={isSlate ? 'note' : undefined}>{line}</small>
      </p>
    </div>
  )
}

/** On a computer, the photo of what it's about beside the form */
function Frame({ city, children }: { city?: City; children: ReactNode }) {
  return (
    <main className="login">
      <img src={city?.photo ? `/photos/${city.photo.file}` : '/site/street.webp'} alt="" />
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

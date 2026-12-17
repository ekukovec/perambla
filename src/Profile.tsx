import { useEffect, useState, type FormEvent } from 'react'
import { activeTrips, forget, logOut, saveMe, send, type User } from './account.ts'
import { cityOf } from './cities/index.ts'
import { cityNow } from './dates.ts'
import { europe, land, onEurope } from './europe.ts'
import { CodeForm, EmailForm } from './Login.tsx'
import { choices, usual, type Travel } from './travel.ts'
import type { Trip } from './trips.ts'

const OFFLINE = 'That needs an internet connection. Try again when you’re online.'

export function Profile({ user, trips }: { user: User; trips: Trip[] }) {
  const [error, setError] = useState('')
  const { start, stops } = user.travel ?? usual
  const past = activeTrips(trips).filter((trip) => trip.kept.length > 0 && trip.dates.end < cityNow().date)
  const visited = [...new Set(past.map((trip) => trip.city))].map(cityOf)
  const names = new Intl.ListFormat('en-GB').format(visited.map((city) => city.name))
  return (
    <main className="profile">
      <a className="back" href="#trips">
        Your trips
      </a>
      <header>
        {user.image && <img src={user.image} alt="" />}
        <h1>{user.name || 'You'}</h1>
      </header>
      <section className="visited">
        <svg viewBox={`0 0 ${europe.width} ${europe.height}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Map of Europe${names && ` with ${names}`}`}>
          <path d={land} />
          {visited.map((city) => {
            const [x, y] = onEurope(city.at)
            return (
              <g key={city.id} data-city={city.id} transform={`translate(${x} ${y})`}>
                <rect x={-10} y={-10} width={20} height={20} />
                <text x={20} y={10}>
                  {city.name}
                </text>
              </g>
            )
          })}
        </svg>
        <p>{names || 'The cities you’ve been to will show up here.'}</p>
      </section>
      <ul className="links">
        <li>
          <a href="#name">Name and photo</a>
        </li>
        <li>
          <a href="#travel">
            How you like to travel
            <span>
              From {start}:00, {stops} stops a day
            </span>
          </a>
        </li>
        <li>
          <a href="#account">Account and privacy</a>
        </li>
        {user.isReviewer && (
          <li>
            <a href="#review">Plans to check</a>
          </li>
        )}
        <li>
          <button
            onClick={() =>
              logOut().then(
                () => (location.hash = ''),
                () => setError('Logging out needs an internet connection, so that your trips are saved first.'),
              )
            }
          >
            Log out
          </button>
        </li>
      </ul>
      <p className="error" role="alert">
        {error}
      </p>
      <p className="small">
        Questions, or something that doesn’t work? Write to <a href="mailto:support@perambla.com">support@perambla.com</a>.
      </p>
    </main>
  )
}

export function NameForm({ user }: { user: User }) {
  const [image, setImage] = useState(user.image)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    await saveMe({ name, image }).then(
      () => (location.hash = '#profile'),
      () => setError(OFFLINE),
    )
  }
  return (
    <main className="settings">
      <a className="back" href="#profile">
        Profile
      </a>
      <h1>Name and photo</h1>
      <form onSubmit={submit}>
        <NameField user={user} />
        <div className="photo">
          {image && <img src={image} alt="Your photo" />}
          <label className="quiet">
            {image ? 'Change photo' : 'Add a photo'}
            <input
              type="file"
              accept="image/*"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                setError('')
                if (file) await shrink(file).then(setImage, () => setError('That file isn’t a photo we can read.'))
              }}
            />
          </label>
          {image && (
            <button type="button" className="quiet" onClick={() => setImage(null)}>
              Remove
            </button>
          )}
        </div>
        <p className="error" role="alert">
          {error}
        </p>
        <button className="button ink">Save</button>
      </form>
    </main>
  )
}

/** A small square copy. Drawing it again also drops what the camera wrote in the file, such as the place. */
async function shrink(file: File): Promise<string> {
  const size = 192
  const photo = await createImageBitmap(file)
  const side = Math.min(photo.width, photo.height)
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  canvas
    .getContext('2d')!
    .drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL('image/jpeg', 0.8)
}

export const NameField = ({ user, required }: { user: User; required?: boolean }) => (
  <label className="field">
    Your name
    <input name="name" defaultValue={user.name} autoComplete="given-name" maxLength={60} required={required} pattern={required ? '.*\\S.*' : undefined} />
  </label>
)

const questions = [
  { key: 'start', label: 'Start the day at', unit: ':00' },
  { key: 'stops', label: 'Stops in a day', unit: '' },
  { key: 'walk', label: 'Longest walk between stops', unit: ' min' },
] as const

export function TravelForm({ user, isFirst }: { user: User; isFirst?: boolean }) {
  const [error, setError] = useState('')
  const now = user.travel ?? usual
  const keep = (changes: { name?: string; travel: Travel }) =>
    saveMe(changes).then(
      () => !isFirst && (location.hash = '#profile'),
      () => setError(OFFLINE),
    )
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const [start, stops, walk] = questions.map(({ key }) => Number(data.get(key)))
    void keep({ travel: { start, stops, walk }, ...(isFirst && { name: String(data.get('name')).trim() }) })
  }
  return (
    <main className="settings">
      {!isFirst && (
        <a className="back" href="#profile">
          Profile
        </a>
      )}
      <h1>How do you like to travel?</h1>
      <p className="prose">We use this to plan your days. You can change it any time.</p>
      <form onSubmit={submit}>
        {isFirst && <NameField user={user} />}
        {questions.map(({ key, label, unit }) => (
          <fieldset key={key}>
            <legend>{label}</legend>
            {choices[key].map((choice) => (
              <label key={choice}>
                <input type="radio" name={key} value={choice} defaultChecked={choice === now[key]} />
                <span>
                  {choice}
                  {unit}
                </span>
              </label>
            ))}
          </fieldset>
        ))}
        <p className="error" role="alert">
          {error}
        </p>
        <button className="button ink">Save</button>
        {isFirst && (
          <button type="button" className="quiet" onClick={() => void keep({ travel: usual })}>
            Skip for now
          </button>
        )}
      </form>
    </main>
  )
}

type Login = { id: string; providerId: string }

export function AccountForm({ user, providers }: { user: User; providers: string[] }) {
  const [logins, setLogins] = useState<Login[]>([])
  const [newEmail, setNewEmail] = useState<string>()
  const [step, setStep] = useState<'email' | 'code' | 'delete'>()
  const [error, setError] = useState('')
  const google = logins.find((login) => login.providerId === 'google')
  useEffect(() => {
    void fetch('/api/auth/list-accounts')
      .then((response) => (response.ok ? response.json() : []))
      .then(setLogins, () => {})
  }, [])
  const askCode = (newEmail: string) => send('/api/auth/email-otp/request-email-change', { newEmail })

  return (
    <main className="settings account">
      <a className="back" href="#profile">
        Profile
      </a>
      <h1>Account and privacy</h1>
      <section>
        <h2>Email</h2>
        <p>{user.email}</p>
        {!step && (
          <button className="quiet" onClick={() => setStep('email')}>
            Change
          </button>
        )}
        {step === 'email' && (
          <EmailForm
            label="New email"
            button="Send a code to it"
            onEmail={async (email) => {
              await askCode(email)
              setNewEmail(email)
              setStep('code')
            }}
          />
        )}
        {step === 'code' && newEmail && (
          <>
            <p className="prose">We sent a six-digit code to {newEmail}.</p>
            <CodeForm
              onCode={async (otp) => {
                await send('/api/auth/email-otp/change-email', { newEmail, otp })
                await saveMe({}) // brings the new address back
                setStep(undefined)
              }}
              onAgain={() => askCode(newEmail)}
            />
          </>
        )}
      </section>
      <section>
        <h2>Log in with</h2>
        <p>Email code{google && ' or Google'}</p>
        {google ? (
          <button
            className="quiet"
            onClick={() =>
              send('/api/auth/unlink-account', { accountId: google.id }).then(
                () => setLogins(logins.filter((login) => login !== google)),
                () => setError(OFFLINE),
              )
            }
          >
            Remove Google
          </button>
        ) : (
          providers.includes('google') && (
            <button
              className="quiet"
              onClick={() =>
                send<{ url: string }>('/api/auth/link-social', { provider: 'google', callbackURL: '/app' }).then(
                  ({ url }) => {
                    sessionStorage.setItem('view', '#account')
                    location.assign(url)
                  },
                  () => setError(OFFLINE),
                )
              }
            >
              Add Google
            </button>
          )
        )}
      </section>
      <section>
        <h2>Your data</h2>
        <p className="prose">Download everything we store about you.</p>
        <a className="quiet" href="/api/export" download>
          Download
        </a>
      </section>
      <section>
        <h2>Delete account</h2>
        <p className="prose">This deletes your account, photo and the trips you made, also for the people you plan them with. It can’t be undone.</p>
        {step === 'delete' ? (
          <div className="confirm">
            <p>Delete your account?</p>
            <button
              className="button ink"
              onClick={() =>
                send('/api/auth/delete-user', {}).then(
                  () => {
                    forget()
                    location.hash = ''
                  },
                  () => setError(OFFLINE),
                )
              }
            >
              Delete everything
            </button>
            <button className="button plain" onClick={() => setStep(undefined)}>
              Keep my account
            </button>
          </div>
        ) : (
          <button className="button plain" onClick={() => setStep('delete')}>
            Delete my account
          </button>
        )}
      </section>
      <p className="error" role="alert">
        {error}
      </p>
    </main>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Ask } from './Ask.tsx'
import { activeTrips, forget, logOut, saveMe, send, type User } from './account.ts'
import { cityOf } from './cities/index.ts'
import { cityNow } from './dates.ts'
import { CityMap } from './CityMap.tsx'
import { CodeForm, EmailForm } from './Login.tsx'
import { choices, usual, type Travel } from './travel.ts'
import type { Trip } from './trips.ts'

const OFFLINE = 'That needs an internet connection. Try again when you’re online.'

export function Profile({ user, trips }: { user: User; trips: Trip[] }) {
  const [error, setError] = useState('')
  // Unsaved trips are only on this device. Logging out asks first, in the page; undefined until then, so nothing takes the focus
  const [isAsking, setAsking] = useState<boolean>()
  const out = useRef<HTMLButtonElement>(null)
  useEffect(() => void (isAsking === false && out.current?.focus()), [isAsking])
  const unsaved = activeTrips(trips).filter((trip) => trip.unsaved).length
  const leave = () =>
    logOut().then(
      () => (location.hash = ''),
      () => setError('Logging out needs an internet connection, so that your trips are saved first.'),
    )
  const { start, stops } = user.travel ?? usual
  const past = activeTrips(trips).flatMap(({ parts }) => parts).filter(({ kept, dates }) => kept.length > 0 && dates.end < cityNow().date)
  const visited = [...new Set(past.map(({ city }) => city))].map(cityOf)
  return (
    <main className="profile">
      <header>
        {user.image && <img src={user.image} alt="" />}
        <h1>{user.name || 'You'}</h1>
      </header>
      <CityMap cities={visited} note="The cities you’ve been to will show up here." />
      <ul className="links">
        <li>
          <a href="#name">Name and photo</a>
        </li>
        <li>
          <a href={`#traveller/${user.id}`}>What others see of you</a>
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
          <a href="#account">
            Account and privacy
            <span>{user.email}</span>
          </a>
        </li>
        {user.isReviewer && (
          <li>
            <a href="#review">Plans to check</a>
          </li>
        )}
        <li>
          <button ref={out} onClick={() => (unsaved ? setAsking(true) : leave())}>
            Log out
          </button>
        </li>
      </ul>
      {isAsking && (
        <Ask
          question={`You have ${unsaved === 1 ? '1 unsaved trip' : `${unsaved} unsaved trips`}. Logging out deletes ${unsaved === 1 ? 'it' : 'them'}.`}
          yes="Log out"
          no="Stay logged in"
          onYes={leave}
          onNo={() => setAsking(false)}
        />
      )}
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
  // The safe answer has the focus, and gives it back to the button that asked
  const [back, setBack] = useState<{ id: string }>()
  useEffect(() => document.getElementById(back?.id ?? '')?.focus(), [back])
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
            {/* The server says the same when the address is taken, so that nobody can find out who has an account */}
            <p className="prose">We sent a six-digit code to {newEmail}. If none arrives, that address may already have a Perambla account.</p>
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
          <Ask
            question="Delete your account?"
            yes="Delete everything"
            no="Keep my account"
            onYes={() =>
              send('/api/auth/delete-user', {}).then(
                () => {
                  forget()
                  location.hash = ''
                },
                () => setError(OFFLINE),
              )
            }
            onNo={() => {
              setStep(undefined)
              setBack({ id: 'delete-account' })
            }}
          />
        ) : (
          <button id="delete-account" className="button plain" onClick={() => setStep('delete')}>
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

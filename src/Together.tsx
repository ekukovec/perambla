import { useEffect, useState, type FormEvent } from 'react'
import { addressOf, describeGroup, invitation, isMine, joinTrip, leaveTrip, openTrip, problem, readInvite, saveMe, setInvite, titleOfTrip, type Invited, type User } from './account.ts'
import { Ask } from './Ask.tsx'
import { useQuestion } from './useQuestion.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatRange } from './dates.ts'
import { Login } from './Login.tsx'
import { NameField } from './Profile.tsx'
import { datesOf, type Trip } from './trips.ts'

/** Runs something that needs the server, one at a time, and keeps what went wrong. */
function useAttempt() {
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)
  const attempt = async (work: () => Promise<unknown>, otherwise = 'That didn’t work. Try again in a moment.') => {
    setBusy(true)
    setError('')
    await work().catch((status) => setError(problem(status, otherwise)))
    setBusy(false)
  }
  return { error, isBusy, attempt }
}

/** The others need to know who they plan with. */
const saveName = async (event: FormEvent<HTMLFormElement>) => {
  const name = new FormData(event.currentTarget).get('name')
  if (name !== null) await saveMe({ name: String(name).trim() })
}

/** Who is on the trip, and the link that lets others join. Right after making a trip for several people, `isNew`. */
export function Together({ user, trip, isNew }: { user: User; trip: Trip; isNew?: boolean }) {
  const { error, isBusy, attempt } = useAttempt()
  const [note, setNote] = useState('')
  const { people = [], invite } = trip.group ?? {}
  const isOwner = isMine(trip)
  const link = `${location.origin}/app#join/${invite}`
  const title = titleOfTrip(trip)
  const [asking, ask, close] = useQuestion<string>()
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setNote('Copied'),
      () => setNote('Your browser didn’t allow that. Select the link and copy it yourself.'),
    )

  return (
    <main className="settings together">
      <a className="back" href={addressOf(trip)}>
        {title}
      </a>
      <h1>{describeGroup(trip) ?? (isNew ? 'Plan it with the others' : 'Plan together')}</h1>
      <p className="prose">
        {isOwner
          ? isNew
            ? 'Send them a link. They can keep places and change the plan too.'
            : 'Everyone who joins can keep places and change the plan, and sees your hotel, times, notes, tickets and costs. Only you can delete the trip.'
          : `Everyone can keep places and change the plan. ${people[0].name || 'Someone else'} made this trip, so the days follow how they like to travel.`}
      </p>

      {people.length > 1 && (
        <ul className="people">
          {people.map(({ id, name }) => (
            <li key={id}>
              {asking === id ? (
                <Ask
                  question={`Remove ${name || 'this person'} from the trip? The invite link will stop working too.`}
                  yes="Remove"
                  no="Keep them"
                  onYes={() => {
                    ask(undefined)
                    void attempt(() => leaveTrip(trip, id))
                  }}
                  onNo={() => close(`remove-${id}`)}
                />
              ) : (
                <>
                  <span>
                    {name || 'No name'}
                    {id === user.id && ' (you)'}
                  </span>
                  {isOwner && id !== user.id && (
                    <button id={`remove-${id}`} className="quiet" aria-label={`Remove ${name}`} disabled={isBusy} onClick={() => ask(id)}>
                      Remove
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOwner && invite && (
        <>
          <label className="field">
            Invite link
            <input readOnly value={link} onFocus={(event) => event.target.select()} />
          </label>
          <p className="small" role="status">
            {note || 'Anyone with this link can join.'}
          </p>
          {'share' in navigator && (
            <button
              className="button ink"
              onClick={() =>
                // Closing the share sheet counts as an error too, and then there's nothing to say
                navigator.share({ title: `Plan ${title} with me`, url: link }).catch(() => {})
              }
            >
              Send the link
            </button>
          )}
          <button className={`button ${'share' in navigator ? 'plain' : 'ink'}`} onClick={copy}>
            Copy the link
          </button>
          <button className="quiet" disabled={isBusy} onClick={() => void attempt(() => setInvite(trip, false))}>
            Turn the link off
          </button>
        </>
      )}
      {isOwner && !invite && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void attempt(async () => {
              await saveName(event)
              await setInvite(trip, true)
            })
          }}
        >
          {!user.name && <NameField user={user} required />}
          <button className="button ink" disabled={isBusy}>
            Make an invite link
          </button>
        </form>
      )}
      {isNew && (
        <a className="quiet" href="#places">
          {invite ? 'Choose places' : 'Not now'}
        </a>
      )}
      {!isOwner &&
        (asking === 'leave' ? (
          <Ask
            question="Leave this trip? You’ll need a new invite to come back."
            yes="Leave the trip"
            no="Stay on it"
            onYes={() => {
              ask(undefined)
              void attempt(() => leaveTrip(trip))
            }}
            onNo={() => close('leave')}
          />
        ) : (
          <button id="leave" className="button plain" disabled={isBusy} onClick={() => ask('leave')}>
            Leave this trip
          </button>
        ))}
      <p className="error" role="alert">
        {error}
      </p>
    </main>
  )
}

/** Where an invite link leads. Visitors log in first, and nobody joins without saying so. */
export function Join({ invite, user, trips }: { invite: string; user: User | null; trips: Trip[] }) {
  const [invited, setInvited] = useState<Invited>()
  const [failed, setFailed] = useState('')
  const { error, isBusy, attempt } = useAttempt()
  useEffect(() => {
    readInvite(invite).then(setInvited, (status) =>
      setFailed(problem(status, 'This link no longer works. Ask for a new one.')),
    )
  }, [invite])

  const joined = trips.find((trip) => trip.id === invited?.id && !trip.deleted)
  useEffect(() => {
    if (!joined || !user) return
    openTrip(joined.id)
    location.replace(addressOf(joined))
  }, [joined, user])

  if (!invited)
    return (
      <main className="settings join">
        <h1>{failed ? 'You can’t join yet' : 'Opening the invite'}</h1>
        <p className="prose" role="status">
          {failed}
        </p>
        {failed && (
          <a className="button ink" href={user ? '#trips' : '#'}>
            {user ? 'Your trips' : 'Look around'}
          </a>
        )}
      </main>
    )
  const city = cityOf(invited.parts[0].city)
  if (!user) return <Login city={city} invited={invited} />
  const { kept } = invited
  const dates = datesOf(invited)
  return (
    <main className="settings join">
      <CityPhoto city={city} />
      <h1>{invitation(invited)}</h1>
      <p>
        {formatRange(dates)}
        {kept > 0 && `. ${kept} ${kept === 1 ? 'place' : 'places'} kept so far`}
      </p>
      <p className="prose">Everyone on the trip sees the same plan, and can change it. They see your name too.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void attempt(async () => {
            await saveName(event)
            await joinTrip(invite)
          }, 'You can’t join this trip. It may be full, or the link no longer works.')
        }}
      >
        {!user.name && <NameField user={user} required />}
        <button className="button ink" disabled={isBusy}>
          Join the trip
        </button>
        <a className="quiet" href="#trips">
          Not now
        </a>
      </form>
      <p className="error" role="alert">
        {error}
      </p>
    </main>
  )
}

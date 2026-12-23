import { useEffect, useState, type FormEvent } from 'react'
import { addressOf, clashOf, problem, publish, readPlans, saveMe, titleOfTrip, unpublish, useAccount } from './account.ts'
import { cityOf, cityWith, placeOf } from './cities/index.ts'
import { NameField } from './Profile.tsx'
import { MAX_INTRO, same, type Part, type Published, type Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'

const STATUS = {
  waiting: 'We’re checking your plan. It goes online after that.',
  live: 'Your plan is online.',
  refused: 'We didn’t put this plan online. You can change it and try again, or ask us why at support@perambla.com.',
}
/** When the plan is online and a change to its text is not */
const CHANGE = {
  waiting: 'We’re checking your changes. Until then, people see your plan as it was.',
  live: STATUS.live,
  refused: 'We didn’t put your changes online. People still see your plan as it was. You can change it and try again, or ask us why at support@perambla.com.',
}

/** Puts a plan online, or takes it off again. */
export default function Publish({ trip, part }: { trip: Trip; part: Part }) {
  const { trips, ...account } = useAccount()
  const user = account.user!
  const other = trip.unsaved ? clashOf(trips, trip) : undefined
  // Only places from our own guide, because anything else would have to be checked first, and only in this city, so a day out stays off
  const all = usePlan(trip, part).days
  const days = all.map((ids) => ids.filter((id) => placeOf(id)?.layout && cityWith(id).id === part.city)).filter((ids) => ids.length > 0)
  const isPart = all.flat().some((id) => !placeOf(id)?.layout)
  const [plan, setPlan] = useState<Published | null>()
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)
  const attempt = async (work: () => Promise<Published | null>) => {
    setBusy(true)
    setError('')
    await work().then(setPlan, (status) => setError(problem(status, 'That didn’t work. Try again in a moment.')))
    setBusy(false)
  }
  useEffect(() => {
    readPlans({ trip: trip.id, part: part.id }).then(
      ([found]) => setPlan(found ?? null),
      (status) => setError(problem(status, 'That didn’t load. Try again in a moment.')),
    )
  }, [trip.id, part.id])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = data.get('name')
    // It would be saved, and an account has one trip a day
    if (other) return setError(`You already have a trip on these dates: ${titleOfTrip(other)}. Change the dates of one first.`)
    void attempt(async () => {
      if (name !== null) await saveMe({ name: String(name).trim() })
      return publish(trip, part, String(data.get('intro')).trim(), days, data.has('photo'))
    })
  }

  return (
    <main className="settings publish">
      <a className="back" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <h1>{trip.parts.length > 1 ? `Put ${cityOf(part.city).name} online` : 'Put this plan online'}</h1>
      <p className="prose">
        Anyone can then read it on the {cityOf(part.city).name} page and use it for their own trip. You also get a page with your plans, that
        people can find by your first name and follow. They see the places, the order of the
        days, your first name and what you write here. Your dates, hotel, times, notes and own stops stay private.
      </p>
      {plan && (
        <div className="chosen">
          <p role="status">
            {(plan.isOnline ? CHANGE : STATUS)[plan.status]}
            {!same(plan.days, days) && ' You’ve changed your days since.'}
          </p>
          <a className="quiet" href={`#published/${plan.id}`}>
            See it
          </a>
        </div>
      )}
      {plan !== undefined && (
        <form onSubmit={submit}>
          {!user.name && <NameField user={user} required />}
          <label className="field">
            What kind of trip is it?
            <textarea
              name="intro"
              required
              maxLength={MAX_INTRO}
              rows={4}
              defaultValue={plan?.intro}
              placeholder="Slow mornings, two museums and a long lunch by the water."
            />
          </label>
          {user.image && (
            <div className="checks">
              <label>
                <input type="checkbox" name="photo" defaultChecked={!!plan?.photo} />
                <span>Show my photo too</span>
                <img src={user.image} alt="" />
              </label>
            </div>
          )}
          {isPart && <p className="small">Places that aren’t in our guide stay out of it.</p>}
          <p className="small">We check every new text and photo before it goes online.</p>
          <button className="button ink" disabled={isBusy || !days.length}>
            {plan ? 'Update it' : 'Put it online'}
          </button>
          {plan && (
            <button
              type="button"
              className="quiet"
              disabled={isBusy}
              onClick={() => void attempt(() => unpublish(trip, part).then(() => null))}
            >
              Take it offline
            </button>
          )}
        </form>
      )}
      <p className="error" role="alert">
        {error}
      </p>
    </main>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { problem, publish, readPlans, saveMe, unpublish, useAccount } from './account.ts'
import { cityOf, placeOf } from './cities/index.ts'
import { NameField } from './Profile.tsx'
import { MAX_INTRO, same, type Published, type Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'

const STATUS = {
  waiting: 'We’re checking your plan. It goes online after that.',
  live: 'Your plan is online.',
  refused: 'We didn’t put this plan online. You can change it and try again, or ask us why at support@perambla.com.',
}

/** Puts a plan online, or takes it off again. */
export default function Publish({ trip }: { trip: Trip }) {
  const user = useAccount().user!
  // Only places from our own guide, because anything else would have to be checked first
  const all = usePlan(trip).days
  const days = all.map((ids) => ids.filter((id) => placeOf(id)?.layout)).filter((ids) => ids.length > 0)
  const isPart = all.flat().length > days.flat().length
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
    readPlans({ trip: trip.id }).then(
      ([found]) => setPlan(found ?? null),
      (status) => setError(problem(status, 'That didn’t load. Try again in a moment.')),
    )
  }, [trip.id])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = data.get('name')
    void attempt(async () => {
      if (name !== null) await saveMe({ name: String(name).trim() })
      return publish(trip, String(data.get('intro')).trim(), days)
    })
  }

  return (
    <main className="settings publish">
      <a className="back" href="#trip">
        {cityOf(trip.city).name}
      </a>
      <h1>Put this plan online</h1>
      <p className="prose">
        Anyone can then read it on the {cityOf(trip.city).name} page and use it for their own trip. They see the places, the order of the
        days, your first name and what you write here. Your dates, hotel and times stay private.
      </p>
      {plan && (
        <div className="chosen">
          <p role="status">
            {STATUS[plan.status]}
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
          {isPart && <p className="small">Places that aren’t in our guide stay out of it.</p>}
          <p className="small">We read every new text before it goes online.</p>
          <button className="button ink" disabled={isBusy || !days.length}>
            {plan ? 'Update it' : 'Put it online'}
          </button>
          {plan && (
            <button
              type="button"
              className="quiet"
              disabled={isBusy}
              onClick={() => void attempt(() => unpublish(trip).then(() => null))}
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

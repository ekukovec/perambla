import { useEffect, useRef, useState } from 'react'
import { problem, readPlans, review } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { daysInWords } from './dates.ts'
import type { Published } from './trips.ts'

const count = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`

const PlanLink = ({ plan, isBig, isByOne }: { plan: Published; isBig?: boolean; isByOne?: boolean }) => (
  <a className={isBig ? 'big' : undefined} href={`#published/${plan.id}`} data-city={plan.city}>
    <CityPhoto city={cityOf(plan.city)} isSmall={!isBig} />
    <div>
      <h3>
        {daysInWords(plan.days.length)} in <span>{cityOf(plan.city).name}</span>
      </h3>
      <p className="area">
        {!isByOne && `By ${plan.name}, `}
        {count(plan.days.flat().length)}
      </p>
      <p className="prose">{plan.intro}</p>
    </div>
  </a>
)

/** Below our own guide. Without a connection, or without plans, there's nothing to show. */
export function CityPlans({ city }: { city: string }) {
  const [plans, setPlans] = useState<Published[]>([])
  useEffect(() => void readPlans({ city }).then(setPlans, () => {}), [city])
  return <PlanList title="Plans by travellers" plans={plans} />
}

export function NewPlans() {
  const [plans, setPlans] = useState<Published[]>([])
  useEffect(() => void readPlans({ new: 'yes' }).then(setPlans, () => {}), [])
  return <PlanList title="New plans by travellers" plans={plans} />
}

/** From the people someone follows, or from everyone until there are any */
export function FollowedPlans() {
  const [plans, setPlans] = useState<Published[]>()
  useEffect(() => void readPlans({ followed: 'yes' }).then(setPlans, () => setPlans([])), [])
  if (!plans) return null
  return plans.length ? <PlanList title="From people you follow" plans={plans} isBig /> : <NewPlans />
}

type RowsProps = { plans: Published[]; isBig?: boolean; isByOne?: boolean }

/** When `isBig`, the first one gets a large photo. Ten at a time. ponytail: the server sends 20 at most, so "More plans" stops there; page on the server when there are more */
export function PlanRows({ plans, isBig, isByOne }: RowsProps) {
  const [shown, setShown] = useState(10)
  // The button can go with the last of them, so the focus moves on to the first new one
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => void (shown > 10 && list.current?.children[shown - 10]?.querySelector('a')?.focus()), [shown])
  return (
    <>
      <ul ref={list}>
        {plans.slice(0, shown).map((plan, i) => (
          <li key={plan.id}>
            <PlanLink plan={plan} isBig={isBig && !i} isByOne={isByOne} />
          </li>
        ))}
      </ul>
      {plans.length > shown && (
        <button className="quiet" onClick={() => setShown(shown + 10)}>
          More plans
        </button>
      )}
    </>
  )
}

export function PlanList({ title, ...rows }: RowsProps & { title: string }) {
  if (!rows.plans.length) return null
  return (
    <section className="others">
      <h2>{title}</h2>
      <PlanRows {...rows} />
    </section>
  )
}

/** Where new plans are checked. Only for whoever the server lets in. */
export function Review() {
  const [plans, setPlans] = useState<Published[]>()
  const [error, setError] = useState('')
  const load = () => readPlans({ waiting: 'yes' }).then(setPlans, (status) => setError(problem(status, 'That didn’t load. Try again.')))
  useEffect(() => void load(), [])
  const decide = (plan: Published, isLive: boolean) => {
    setError('')
    return review(plan, isLive)
      .catch((status) => setError(problem(status, 'This plan was changed in the meantime. Read it again.')))
      .then(load)
  }
  return (
    <main className="settings">
      <a className="back" href="#profile">
        Profile
      </a>
      <h1>Plans to check</h1>
      <p className="error" role="alert">
        {error}
      </p>
      {plans?.length === 0 && <p className="prose">Nothing is waiting.</p>}
      <ul className="others">
        {plans?.map((plan) => (
          <li key={plan.id}>
            <PlanLink plan={plan} />
            {plan.photo && (
              <p className="photo">
                <img src={plan.photo} alt={`The photo of ${plan.name}`} />
              </p>
            )}
            <p className="moves">
              <button className="quiet" onClick={() => void decide(plan, true)}>
                Put it online
              </button>
              <button className="quiet" onClick={() => void decide(plan, false)}>
                Refuse
              </button>
            </p>
          </li>
        ))}
      </ul>
    </main>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Ask } from './Ask.tsx'
import { useQuestion } from './useQuestion.ts'
import { addressOf, changeTrip, nameOf, put, takeOut, titleOfTrip, useAccount } from './account.ts'
import { debtsOf, money, readAmount, totalOf, unitOf } from './costs.ts'
import { MAX_CENTS, MAX_THINGS, type Trip } from './trips.ts'

const unit = new Intl.DisplayNames('en-GB', { type: 'currency' })

/** What the trip has cost so far, and who still owes whom. */
export function Costs({ trip }: { trip: Trip }) {
  const me = useAccount().user!.id
  const { costs = [], currency } = trip
  const name = (id: string) => nameOf(trip, id)
  const debts = debtsOf(costs).toSorted((a, b) => Number([b.from, b.to].includes(me)) - Number([a.from, a.to].includes(me)))
  const isFull = costs.length >= MAX_THINGS.costs
  const isAlone = (trip.group?.people.length ?? 1) < 2
  const [asking, ask, close] = useQuestion<string>()
  return (
    <main className="settings costs">
      <a className="back" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <h1>{costs.length ? `${money(totalOf(costs), currency)} so far` : 'Costs'}</h1>
      {!costs.length && <p className="prose">Write down what you pay for. {isAlone ? 'If you plan the trip with others, you can split it with them.' : 'Perambla works out who owes whom.'}</p>}
      {debts.length > 0 && (
        <ul className="debts">
          {debts.map(({ from, to, cents }) => {
            const text = `${name(from)} ${from === me ? 'owe' : 'owes'} ${to === me ? 'you' : name(to)} ${money(cents, currency)}`
            const key = `settle-${from}-${to}`
            return (
              <li key={from + to}>
                {asking === key ? (
                  <Ask
                    question={`Has this been paid back? ${text}.`}
                    yes="Yes, settle up"
                    no="Not yet"
                    onYes={() => {
                      put(trip, 'costs', { id: crypto.randomUUID(), name: 'Paid back', cents, by: from, for: [to], settles: true })
                      ask(undefined)
                    }}
                    onNo={() => close(key)}
                  />
                ) : (
                  <>
                    {text}
                    <button id={key} className="quiet" aria-label={`Settle up: ${text}`} disabled={isFull} onClick={() => ask(key)}>
                      Settle up
                    </button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <ul className="rows">
        {costs.toReversed().map((cost) => (
          <li key={cost.id}>
            <a href={`#cost/${cost.id}`}>
              <div>
                {cost.name}
                <p className="note">{cost.settles ? `${name(cost.by)} to ${cost.for[0] === me ? 'you' : name(cost.for[0])}` : `${name(cost.by)} paid`}</p>
              </div>
              <b>{money(cost.cents, currency)}</b>
            </a>
          </li>
        ))}
      </ul>
      {isFull ? (
        <p className="note">There’s no room for more costs. Delete one first.</p>
      ) : (
        <a className="button ink" href="#cost/new">
          Add a cost
        </a>
      )}
      {isAlone && costs.length > 0 && (
        <a className="quiet" href="#together">
          Plan together to split costs
        </a>
      )}
      <label className="field">
        Counted in
        <select value={currency ?? 'EUR'} onChange={(event) => changeTrip(trip, { currency: event.target.value })}>
          {Intl.supportedValuesOf('currency').map((code) => (
            <option key={code} value={code}>
              {unit.of(code)}
            </option>
          ))}
        </select>
      </label>
      <p className="small">One currency for the whole trip. Changing it changes the word, not the amounts.</p>
    </main>
  )
}

export function CostPage({ trip, id }: { trip: Trip; id: string }) {
  const me = useAccount().user!.id
  const cost = trip.costs?.find((cost) => cost.id === id)
  // Someone else may have deleted it
  const isGone = !cost && id !== 'new'
  useEffect(() => {
    if (isGone) location.replace('#costs')
  }, [isGone])
  const people = trip.group?.people.map(({ id }) => id) ?? [me]
  // People who left still count for what they shared
  const all = [...new Set([...people, ...(cost ? [cost.by, ...cost.for] : [])])]
  const [by, setBy] = useState(cost?.by ?? me)
  const [error, setError] = useState('')
  // A second tap before the next screen shows would save it twice
  const isSaved = useRef(false)
  const name = (id: string) => nameOf(trip, id)

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const what = String(data.get('name')).trim()
    const cents = readAmount(String(data.get('amount')))
    const sharers = all.length > 1 ? data.getAll('for').map(String) : all
    if (!what) return setError('What was it?')
    if (!cents || cents > MAX_CENTS) return setError('Fill in an amount, such as 12.50.')
    if (!sharers.length) return setError('Choose at least one person who shares it.')
    if (isSaved.current) return
    isSaved.current = true
    put(trip, 'costs', { id: cost?.id ?? crypto.randomUUID(), name: what, cents, by, for: sharers })
    location.hash = '#costs'
  }
  const [asking, ask, close] = useQuestion<'delete'>()
  const removing = cost && asking && (
    <Ask
      question={`Delete ${cost.name}, ${money(cost.cents, trip.currency)}?`}
      yes="Delete"
      no="Keep it"
      onYes={() => {
        takeOut(trip, 'costs', id)
        location.hash = '#costs'
      }}
      onNo={() => close('delete')}
    />
  )
  const back = (
    <a className="back" href="#costs">
      Costs
    </a>
  )
  if (isGone) return null
  if (cost?.settles)
    return (
      <main className="settings">
        {back}
        <h1>{money(cost.cents, trip.currency)} paid back</h1>
        <p className="prose">
          {name(cost.by)} to {cost.for[0] === me ? 'you' : name(cost.for[0])}.
        </p>
        {removing || (
          <button id="delete" className="quiet" onClick={() => ask('delete')}>
            Delete
          </button>
        )}
      </main>
    )
  return (
    <main className="settings add cost">
      {back}
      <h1>{cost ? 'Change the cost' : 'Add a cost'}</h1>
      <form onSubmit={save}>
        <label className="field">
          What was it?
          <input name="name" required maxLength={200} autoComplete="off" placeholder="Dinner, tickets, coffee" defaultValue={cost?.name} />
        </label>
        <label className="field">
          How much?
          <span className="amount">
            <input name="amount" required inputMode="decimal" maxLength={15} autoComplete="off" defaultValue={cost && (cost.cents / 100).toFixed(cost.cents % 100 ? 2 : 0)} />
            {unitOf(trip.currency)}
          </span>
        </label>
        {all.length > 1 && (
          <>
            <p id="paid">Who paid?</p>
            <div className="pace" role="radiogroup" aria-labelledby="paid">
              {all.map((id) => (
                <label key={id}>
                  <input type="radio" name="by" checked={by === id} onChange={() => setBy(id)} />
                  <span>{name(id)}</span>
                </label>
              ))}
            </div>
            <p id="shares">Who shares it?</p>
            <div className="checks" role="group" aria-labelledby="shares">
              {all.map((id) => (
                <label key={id}>
                  <input type="checkbox" name="for" value={id} defaultChecked={cost ? cost.for.includes(id) : true} />
                  <span>{name(id)}</span>
                </label>
              ))}
            </div>
          </>
        )}
        <p className="error" role="alert">
          {error}
        </p>
        <button className="button ink">Save</button>
        {removing ||
          (cost && (
            <button id="delete" type="button" className="quiet" onClick={() => ask('delete')}>
              Delete this cost
            </button>
          ))}
      </form>
    </main>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addressOf, nameOf, put, takeOut, titleOfTrip, useAccount } from './account.ts'
import { placeOf } from './cities/index.ts'
import { addDays, countDays, dayOf, hasDates } from './dates.ts'
import { MAX_NOTE, MAX_THINGS, datesOf, type Item, type Note, type Trip } from './trips.ts'

const LISTS = { pack: 'To pack', todo: 'To do' }
type Kind = 'note' | Item['list']

/** What to remember, what to pack and what to do. Everyone on the trip sees the same. */
export default function Notes({ trip, atLists }: { trip: Trip; atLists: boolean }) {
  const [open, setOpen] = useState<string>()
  const lists = useRef<HTMLElement>(null)
  useEffect(() => void (atLists && lists.current?.scrollIntoView()), [atLists])
  const { notes = [], items = [] } = trip
  const onStops = trip.parts.flatMap((part) =>
    part.kept.flatMap((id) => {
      const note = part.details?.[id]?.note
      return note ? [{ id, note, part, name: placeOf(id)?.name }] : []
    }),
  )
  return (
    <main className="settings notes">
      <a className="back" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <h1>Notes</h1>
      {notes.length + onStops.length === 0 && <p className="prose">Write down what you want to remember. Notes on a stop of your plan show up here too.</p>}
      <ul className="lines">
        {notes.map((note) => (
          <li key={note.id}>
            {open === note.id ? (
              <Form trip={trip} note={note} onDone={() => setOpen(undefined)} />
            ) : (
              <button onClick={() => setOpen(note.id)}>
                <span className="prose">{note.text}</span>
                <span className="note">{[note.by && nameOf(trip, note.by), note.day && dayOf(note.day)].filter(Boolean).join(' · ')}</span>
              </button>
            )}
          </li>
        ))}
        {onStops.map(({ id, note, part, name }) => (
          <li key={id}>
            <a href={addressOf(trip, '#plan', part.city)}>
              <span className="prose">{note}</span>
              <span className="note">{name}</span>
            </a>
          </li>
        ))}
      </ul>
      <section ref={lists} aria-labelledby="lists">
        <h2 id="lists">Lists</h2>
        {(Object.keys(LISTS) as Item['list'][]).map((list) => (
          <div key={list}>
            <h3 id={list}>{LISTS[list]}</h3>
            <ul className="checks" aria-labelledby={list}>
              {items
                .filter((item) => item.list === list)
                .map((item) => (
                  <li key={item.id}>
                    <label>
                      <input type="checkbox" checked={!!item.done} onChange={() => put(trip, 'items', { id: item.id, list, text: item.text, ...(!item.done && { done: true }) })} />
                      <span>{item.text}</span>
                    </label>
                    <button className="close" aria-label={`Take out ${item.text}`} onClick={() => takeOut(trip, 'items', item.id)}>
                      ×
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
      {open === 'new' ? (
        <Form trip={trip} onDone={() => setOpen(undefined)} />
      ) : (
        <button className="quiet" onClick={() => setOpen('new')}>
          Add something
        </button>
      )}
    </main>
  )
}

/** One field for all three. It stays open after adding, because a list is rarely one thing. */
function Form({ trip, note, onDone }: { trip: Trip; note?: Note; onDone: () => void }) {
  const user = useAccount().user!
  const [kind, setKind] = useState<Kind>(note || !trip.items?.length ? 'note' : 'pack')
  const [added, setAdded] = useState('')
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  useEffect(() => field.current?.focus(), [kind])
  const isNote = kind === 'note'
  const dates = datesOf(trip)
  const key = isNote ? 'notes' : 'items'
  const isFull = !note && (trip[key]?.length ?? 0) >= MAX_THINGS[key]

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const [text, day] = [String(data.get('text')).trim(), String(data.get('day') ?? '')]
    if (!text || isFull) return
    if (isNote) put(trip, 'notes', { id: note?.id ?? crypto.randomUUID(), text, by: note ? note.by : user.id, ...(day && { day }) })
    else put(trip, 'items', { id: crypto.randomUUID(), list: kind, text })
    if (note) return onDone()
    setAdded(`Added ${text}`)
    form.reset()
    field.current?.focus()
  }

  return (
    <form onSubmit={save} className="add-thing">
      {!note && (
        <div className="pace" role="radiogroup" aria-label="What do you want to add?">
          {([['note', 'Note'], ...Object.entries(LISTS)] as [Kind, string][]).map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      )}
      <label className="field">
        {isNote ? 'Note' : LISTS[kind]}
        {isNote ? (
          <textarea ref={field} name="text" rows={3} required maxLength={MAX_NOTE} defaultValue={note?.text} />
        ) : (
          <input ref={field} name="text" required maxLength={200} autoComplete="off" />
        )}
      </label>
      {isNote && hasDates(dates) && (
        <label className="field">
          Day (optional)
          <select name="day" defaultValue={note?.day ?? ''}>
            <option value="">Any day</option>
            {/* The dates may have changed since */}
            {[...new Set([...(note?.day ? [note.day] : []), ...Array.from({ length: countDays(dates) }, (_, i) => addDays(dates.start, i))])].sort().map((date) => (
              <option key={date} value={date}>
                {dayOf(date)}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="hidden" role="status">
        {added}
      </p>
      <p className="error" role="alert">
        {isFull && 'There’s no room for more. Take something out first.'}
      </p>
      <button className="button ink" disabled={isFull}>
        {note ? 'Save' : 'Add'}
      </button>
      <p className="actions">
        <button type="button" className="quiet" onClick={onDone}>
          {note ? 'Cancel' : 'Done'}
        </button>
        {note && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              takeOut(trip, 'notes', note.id)
              onDone()
            }}
          >
            Delete this note
          </button>
        )}
      </p>
    </form>
  )
}

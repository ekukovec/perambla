import { useEffect, useState, type FormEvent } from 'react'
import { Ask } from './Ask.tsx'
import { useQuestion } from './useQuestion.ts'
import { addressOf, problem, put, saveTrip, syncNow, takeOut, titleOfTrip } from './account.ts'
import { clock, formatRange, fromField, hasDates, toField, today } from './dates.ts'
import { isSaved, load, prepare, upload } from './files.ts'
import { MAX_THINGS, datesOf, type Attached, type Booking, type Trip } from './trips.ts'
import { describeJourney, isTicketed, journeyTo } from './way.ts'

/** '14 to 16 May', or '16 May, 14:10' */
const when = ({ date, end, time }: Booking) =>
  [date && formatRange({ start: date, end: end && end > date ? end : date }), time !== undefined && clock(time)].filter(Boolean).join(', ')
const kindOf = ({ file }: Booking) => file && (file.type === 'application/pdf' ? 'PDF' : 'Photo')

/** The hotels and journeys of a trip that don't have a booking yet, to start one from. */
function openOnes(trip: Trip): Booking[] {
  const all = trip.parts.flatMap((part, i): Booking[] => {
    const journey = journeyTo(trip, i)
    const { way, leave } = journey ?? {}
    const isSet = hasDates(part.dates)
    return [
      ...(journey && way && isTicketed(way.by)
        ? [{ id: '', about: `way-${part.id}`, name: describeJourney(journey).split(',')[0], ...(isSet && { date: leave?.date ?? part.dates.start }), ...(way.leaves !== undefined && { time: way.leaves }) }]
        : []),
      ...(part.hotel ? [{ id: '', about: `hotel-${part.id}`, name: part.hotel.name, ...(isSet && { date: part.dates.start, end: part.dates.end }) }] : []),
    ]
  })
  return all.filter(({ about }) => !trip.bookings?.some((booking) => booking.about === about))
}

export function Bookings({ trip }: { trip: Trip }) {
  const key = ({ date, time }: Booking) => `${date ?? '9'} ${toField(time) || '24'}`
  const bookings = (trip.bookings ?? []).toSorted((a, b) => key(a).localeCompare(key(b)))
  const suggested = openOnes(trip)
  const [areSaved, setSaved] = useState(true)
  // They may still be on their way
  useEffect(() => {
    const check = () => void isSaved(trip).then(setSaved)
    check()
    const timer = setInterval(check, 3000)
    return () => clearInterval(timer)
  }, [trip])
  const isFull = bookings.length >= MAX_THINGS.bookings
  return (
    <main className="settings bookings">
      <a className="back" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <h1>Tickets and bookings</h1>
      {!bookings.length && <p className="prose">Keep your tickets and booking numbers together. Everyone on the trip can open them.</p>}
      <ul className="lines">
        {bookings.map((booking) => (
          <li key={booking.id}>
            <a href={`#booking/${booking.id}`}>
              {booking.name}
              {when(booking) && <span className="note">{when(booking)}</span>}
              <span className="note">{[booking.note, kindOf(booking)].filter(Boolean).join(', ')}</span>
            </a>
          </li>
        ))}
      </ul>
      {suggested.length > 0 && !isFull && (
        <section>
          <h2>From your trip</h2>
          <ul className="rows">
            {suggested.map(({ about, name }) => (
              <li key={about}>
                <a href={`#booking/${about}`}>
                  {name}
                  <span>{about!.startsWith('way') ? 'Add the ticket' : 'Add the booking'}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isFull ? (
        <p className="note">There’s no room for more. Delete one first.</p>
      ) : (
        <a className="button ink" href="#booking/new">
          Add a booking
        </a>
      )}
      {/* Nothing is kept on the device once a trip is over */}
      {bookings.length > 0 && datesOf(trip).end >= today() && (
        <p className="small" role="status">
          {areSaved ? 'Saved on this device, so they open without a connection.' : 'Not all files are on this device yet. Stay online for a moment.'}
        </p>
      )}
    </main>
  )
}

/** One booking: to show at the door, to change, or a new one. */
export function BookingPage({ trip, id }: { trip: Trip; id: string }) {
  const booking = trip.bookings?.find((booking) => booking.id === id)
  const [isEditing, setEditing] = useState(false)
  const start = openOnes(trip).find(({ about }) => about === id)
  // Someone else may have deleted it
  const isGone = !booking && !start && id !== 'new'
  const [asking, ask, close] = useQuestion<'delete'>()
  useEffect(() => {
    if (isGone) location.replace('#bookings')
  }, [isGone])
  if (isGone) return null
  if (!booking || isEditing) return <Form trip={trip} booking={booking} start={start} onDone={() => (booking ? setEditing(false) : (location.hash = '#bookings'))} />
  const { name, note, file } = booking
  return (
    <main className="settings booking">
      <a className="back" href="#bookings">
        Tickets and bookings
      </a>
      <h1>{name}</h1>
      <p className="note">{when(booking)}</p>
      {note && <p className="number">{note}</p>}
      {file && <Ticket key={file.id} file={file} name={name} />}
      {asking ? (
        <Ask
          question={file ? `Delete ${name} and its file?` : `Delete ${name}?`}
          yes="Delete"
          no="Keep it"
          onYes={() => {
            takeOut(trip, 'bookings', id)
            location.hash = '#bookings'
          }}
          onNo={() => close('delete')}
        />
      ) : (
        <p className="actions">
          <button className="quiet" onClick={() => setEditing(true)}>
            Change
          </button>
          <button id="delete" className="quiet" onClick={() => ask('delete')}>
            Delete
          </button>
        </p>
      )}
    </main>
  )
}

/** The file comes through this page, because one that opens on its own can't be answered from the copy on the device. */
function Ticket({ file, name }: { file: Attached; name: string }) {
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState('')
  useEffect(() => {
    let made = ''
    let isGone = false
    void load(file).then(
      (blob) => {
        if (!isGone) setUrl((made = URL.createObjectURL(blob)))
      },
      (status) => setError(status === 0 ? 'The file isn’t on this device yet. Connect to the internet to see it.' : problem(status, 'The file didn’t load. Try again in a moment.')),
    )
    return () => {
      isGone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [file])
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    )
  if (file.type !== 'application/pdf') return url && <img src={url} alt={`The ticket for ${name}`} />
  return (
    <a className="button ink" href={url} target="_blank" rel="noreferrer">
      Open the PDF
    </a>
  )
}

const why = (status: unknown) =>
  status === 0
    ? 'You’re offline. Connect to add the file, or take it out and save the rest.'
    : status === 413
      ? 'That file is too big. It can be 4 MB at most.'
      : status === 415
        ? 'We can’t read that file. Choose a PDF or a photo.'
        : status === 507
          ? 'There’s no room for more files. Delete some old tickets first.'
          : problem(status, 'The file wasn’t saved. Try again in a moment.')

function Form({ trip, booking, start, onDone }: { trip: Trip; booking?: Booking; start?: Booking; onDone: () => void }) {
  const now = booking ?? start
  const [old, setOld] = useState(booking?.file)
  const [picked, setPicked] = useState<File>()
  const [date, setDate] = useState(now?.date ?? '')
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)
  const dates = datesOf(trip)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (key: string) => String(data.get(key) ?? '').trim()
    if (!text('name')) return setError('Give it a name.')
    const end = text('end')
    if (end && end < date) return setError('It ends before it starts.')
    setBusy(true)
    setError('')
    try {
      if (picked && (!trip.updated || trip.unsaved)) saveTrip(trip)
      // The trip has to be on the server before its files
      if (picked) await syncNow()
      const file = picked ? await upload(trip, (await prepare(picked)).body) : old
      const time = fromField(data.get('time'))
      put(trip, 'bookings', {
        id: booking?.id ?? crypto.randomUUID(),
        name: text('name'),
        ...(now?.about && { about: now.about }),
        ...(date && { date }),
        ...(date && end > date && { end }),
        ...(time !== undefined && { time }),
        ...(text('note') && { note: text('note') }),
        ...(file && { file }),
      })
      onDone()
    } catch (status) {
      setError(why(status))
      setBusy(false)
    }
  }

  return (
    <main className="settings add">
      <a className="back" href="#bookings" onClick={booking && ((event) => (event.preventDefault(), onDone()))}>
        {booking ? booking.name : 'Tickets and bookings'}
      </a>
      <h1>{booking ? 'Change the booking' : 'Add a booking'}</h1>
      <form onSubmit={(event) => void save(event)}>
        <label className="field">
          What is it?
          <input name="name" required maxLength={200} autoComplete="off" placeholder="Hotel, train, museum tour" defaultValue={now?.name} />
        </label>
        <div className="date-fields">
          <label>
            Date (optional)
            <input type="date" name="date" value={date} min={hasDates(dates) && !date ? dates.start : undefined} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Last day (optional)
            <input type="date" name="end" min={date} disabled={!date} defaultValue={now?.end} />
          </label>
          <label>
            Time (optional)
            <input type="time" name="time" defaultValue={toField(now?.time)} />
          </label>
        </div>
        <label className="field">
          Booking number or note (optional)
          <input name="note" maxLength={200} autoComplete="off" defaultValue={now?.note} />
        </label>
        <div className="photo attach">
          <p>{picked ? picked.name : old ? `The ${old.type === 'application/pdf' ? 'PDF' : 'photo'} you added` : 'Ticket as a PDF or photo (optional)'}</p>
          <label className="quiet">
            {picked || old ? 'Choose another' : 'Choose a file'}
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(event) => {
                setPicked(event.target.files?.[0] ?? picked)
                setError('')
              }}
            />
          </label>
          {(picked || old) && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setPicked(undefined)
                if (!picked) setOld(undefined)
                setError('')
              }}
            >
              Take it out
            </button>
          )}
        </div>
        <p className="error" role="alert">
          {error}
        </p>
        <button className="button ink" disabled={isBusy}>
          {isBusy ? 'Saving' : 'Save'}
        </button>
      </form>
      <p className="small">Everyone on the trip can see this. Don’t add passports or bank cards.</p>
    </main>
  )
}

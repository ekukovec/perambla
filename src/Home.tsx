import { describeGroup, openPart, openTrip, titleOfTrip, type User } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { Drafts } from './Drafts.tsx'
import { cities, cityOf } from './cities/index.ts'
import { countDays, formatRange, hasDates } from './dates.ts'
import { CityField } from './NewTrip.tsx'
import { FollowedPlans, NewPlans } from './Plans.tsx'
import { datesOf, type Trip } from './trips.ts'

function countDown(trip: Trip, today: string) {
  const dates = datesOf(trip)
  if (!hasDates(dates)) return formatRange(dates)
  const days = countDays({ start: today, end: dates.start }) - 1
  return days < 1 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

/** What a trip still needs, the most useful first */
function toDo({ parts, people, group }: Trip) {
  const inCities = parts.map(({ id, city, kept, hotel, way }, i) => {
    const { name } = cityOf(city)
    return {
      places: !kept.length && { text: `Choose places for ${name}`, href: '#places', part: id },
      hotel: !hotel && kept.length > 0 && { text: `Add your hotel in ${name}`, href: '#stay', part: id },
      way: i > 0 && way?.from !== parts[i - 1].id && { text: `Add how you get to ${name}`, href: '#way', part: id },
    }
  })
  return [
    ...inCities.map(({ places }) => places),
    !hasDates(datesOf({ parts })) && { text: 'Choose your dates', href: '#change', part: '' },
    ...inCities.flatMap(({ way, hotel }) => [way, hotel]),
    !group && people && people.adults + people.children > 1 && { text: 'Plan it with the others', href: '#together', part: '' },
  ]
    .filter((item) => !!item)
    .slice(0, 2)
}

type Props = { next?: Trip; drafts: Trip[]; today: string; user: User | null }

/** Unsaved trips, the next trip or the start of a first one, and below that what others planned. */
export function Home({ next, drafts, today, user }: Props) {
  const plans = user ? <FollowedPlans /> : <NewPlans />
  if (!next)
    return (
      <main className="home">
        <section className="first">
          <Drafts trips={drafts} />
          <h1>Where to first?</h1>
          <CityField onChoose={(city) => (location.hash = `#new/${city.id}`)} />
          <a className="button ink" href="#new">
            Start planning
          </a>
        </section>
        <aside>
          <Guides />
          {plans}
        </aside>
      </main>
    )
  const city = cityOf(next.parts[0].city)
  const group = describeGroup(next)
  const tasks = toDo(next)
  const open = () => openTrip(next.id)
  return (
    <main className="home" data-city={city.id}>
      <section className="next-trip">
        <Drafts trips={drafts} />
        <a href="#trip" onClick={open}>
          <CityPhoto city={city} />
          <h1>{titleOfTrip(next)}</h1>
          <p className="note">
            {countDown(next, today)}
            {group && `, ${group.replace('With', 'with')}`}
          </p>
        </a>
        {tasks.length > 0 && (
          <ul className="to-do">
            {tasks.map(({ text, href, part }) => (
              <li key={text}>
                <a
                  className="quiet"
                  href={href}
                  onClick={() => {
                    open()
                    if (part) openPart(part)
                  }}
                >
                  {text}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside>
        {plans}
        <Guides />
      </aside>
    </main>
  )
}

export function Discover() {
  return (
    <main className="discover">
      <h1>Discover</h1>
      <CityField isForPeople onChoose={(city) => (location.hash = city.town ? `#new/${city.id}` : `#city/${city.id}`)} />
      <Guides />
      <NewPlans />
    </main>
  )
}

const Guides = () => (
  <section className="guides">
    <h2>Perambla guides</h2>
    <ul>
      {cities.map(({ id, name, country, photo }) => (
        <li key={id} data-city={id}>
          <a href={`#city/${id}`}>
            {/* The link is named by the city, so the photo is only to look at */}
            <img src={`/photos/${photo.file}`} alt="" />
            <h3>{name}</h3>
            <p>{country}</p>
          </a>
        </li>
      ))}
    </ul>
  </section>
)

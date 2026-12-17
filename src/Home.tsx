import { describeGroup, openTrip } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cities, cityOf } from './cities/index.ts'
import { countDays, formatRange, hasDates } from './dates.ts'
import { CityField } from './NewTrip.tsx'
import { NewPlans } from './Plans.tsx'
import type { Trip } from './trips.ts'

function countDown({ dates }: Trip, today: string) {
  if (!hasDates(dates)) return formatRange(dates)
  const days = countDays({ start: today, end: dates.start }) - 1
  return days < 1 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

/** What a trip still needs, the most useful first */
function toDo({ city, dates, kept, hotel, people, group }: Trip) {
  const { name } = cityOf(city)
  return [
    !kept.length && { text: `Choose places for ${name}`, href: '#places' },
    !hasDates(dates) && { text: 'Choose your dates', href: '#change' },
    !hotel && kept.length > 0 && { text: `Add your hotel in ${name}`, href: '#stay' },
    !group && people && people.adults + people.children > 1 && { text: 'Plan it with the others', href: '#together' },
  ]
    .filter((item) => !!item)
    .slice(0, 2)
}

/** The next trip, or the start of a first one, and below that what others planned. */
export function Home({ next, today }: { next?: Trip; today: string }) {
  if (!next)
    return (
      <main className="home">
        <section className="first">
          <h1>Where to first?</h1>
          <CityField onChoose={(city) => (location.hash = `#new/${city.id}`)} />
          <a className="button ink" href="#new">
            Start planning
          </a>
        </section>
        <aside>
          <Guides />
          <NewPlans />
        </aside>
      </main>
    )
  const city = cityOf(next.city)
  const group = describeGroup(next)
  const tasks = toDo(next)
  const open = () => openTrip(next.id)
  return (
    <main className="home" data-city={city.id}>
      <section className="next-trip">
        <a href="#trip" onClick={open}>
          <CityPhoto city={city} />
          <h1>{city.name}</h1>
          <p className="note">
            {countDown(next, today)}
            {group && `, ${group.replace('With', 'with')}`}
          </p>
        </a>
        {tasks.length > 0 && (
          <ul className="to-do">
            {tasks.map(({ text, href }) => (
              <li key={href}>
                <a className="quiet" href={href} onClick={open}>
                  {text}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside>
        <NewPlans />
        <Guides />
      </aside>
    </main>
  )
}

export function Discover() {
  return (
    <main className="discover">
      <h1>Discover</h1>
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
            <img src={photo.src} alt={photo.alt} />
            <h3>{name}</h3>
            <p>{country}</p>
          </a>
        </li>
      ))}
    </ul>
  </section>
)

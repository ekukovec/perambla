import { europe, land, onEurope } from './europe.ts'
import type { City } from './places.ts'

/** Cities on a map of Europe */
export const CityMap = ({ cities, note }: { cities: City[]; note?: string }) => {
  const names = new Intl.ListFormat('en-GB').format(cities.map(({ name }) => name))
  return (
    <section className={cities.length ? 'visited' : 'visited empty'}>
      <svg viewBox={`0 0 ${europe.width} ${europe.height}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Map of Europe${names && ` with ${names}`}`}>
        <path d={land} />
        {cities.map((city) => {
          const [x, y] = onEurope(city.at)
          return (
            <g key={city.id} data-city={city.id} transform={`translate(${x} ${y})`}>
              <rect x={-10} y={-10} width={20} height={20} />
              <text x={20} y={10}>
                {city.name}
              </text>
            </g>
          )
        })}
      </svg>
      <p>{names || note}</p>
    </section>
  )
}

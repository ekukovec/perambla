import { useEffect, useState } from 'react'
import { loadStreets, savedDrawing, streetsOnTheWay, type CityMap } from './maps.ts'
import type { City } from './places.ts'

/** The streets around the centre of a city, as a picture */
export default function Drawing({ city: { id, name }, isSmall }: { city: City; isSmall?: boolean }) {
  const [map, setMap] = useState<CityMap>()
  useEffect(() => {
    let isOpen = true
    void (async () => {
      await (isSmall ? streetsOnTheWay(id) : loadStreets(id))
      const drawing = await savedDrawing(id).catch(() => undefined)
      if (isOpen) setMap(drawing)
    })()
    return () => void (isOpen = false)
  }, [id, isSmall])
  if (!map) return <div className="drawing" />
  const reach = isSmall ? 900 : 1300
  const [x, y] = map.size.map((side) => side / 2 - reach)
  return (
    <div className="drawing">
      <svg viewBox={`${x} ${y} ${2 * reach} ${2 * reach}`} preserveAspectRatio="xMidYMid slice" {...(isSmall ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `The streets of ${name}` })}>
        <path className="water" d={map.water} />
        {!isSmall && <path className="minor" d={map.minor} />}
        <path className="main" d={map.main} />
      </svg>
    </div>
  )
}

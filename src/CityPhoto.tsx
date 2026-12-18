import { Suspense, lazy } from 'react'
import type { City } from './places.ts'

// On demand, because it brings the maps with it
const Drawing = lazy(() => import('./Drawing.tsx'))

/** The picture of a city: a photo from our guide, or else its street map. A small one doesn't download the map for it. */
export const CityPhoto = ({ city, isSmall }: { city: City; isSmall?: boolean }) =>
  city.photo ? (
    <img src={`/photos/${city.photo.file}`} alt={isSmall ? '' : city.photo.alt} />
  ) : (
    <Suspense fallback={<div className="drawing" />}>
      <Drawing key={city.id} city={city} isSmall={isSmall} />
    </Suspense>
  )

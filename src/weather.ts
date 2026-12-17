import { cityTime, preview } from './dates.ts'
import { load, save } from './storage.ts'

const HOUR = 3_600_000

/** `wet` holds the hours with rain for each date, such as { '2027-05-14': [13, 14, 15] }. */
export type Forecast = { fetched: number; wet: Record<string, number[]> }

type Period = { details?: { precipitation_amount?: number } }
type Entry = { time: string; data: { next_1_hours?: Period; next_6_hours?: Period } }

/** The first days come hour by hour, later ones in blocks of six hours. */
export function readForecast(entries: Entry[], fetched: number): Forecast {
  const wet: Record<string, number[]> = {}
  for (const { time, data } of entries) {
    const [period, hours, limit] = data.next_1_hours ? [data.next_1_hours, 1, 0.2] : [data.next_6_hours, 6, 1.5]
    if ((period?.details?.precipitation_amount ?? 0) < limit) continue
    for (let i = 0; i < hours; i++) {
      const { date, minutes } = cityTime(new Date(Date.parse(time) + i * HOUR))
      wet[date] = [...new Set([...(wet[date] ?? []), Math.floor(minutes / 60)])]
    }
  }
  return { fetched, wet }
}

const isForecast = (value: unknown): value is Forecast | null => {
  const { fetched, wet } = (value ?? {}) as Forecast
  return typeof fetched === 'number' && !!wet && Object.values(wet).every(Array.isArray)
}

/** The saved forecast, unless it is more than a day old. */
export function savedForecast(): Forecast | null {
  const saved = load<Forecast | null>('forecast', null, isForecast)
  return saved && Date.now() - saved.fetched < 24 * HOUR ? saved : null
}

/** Fetches at most once an hour, which MET Norway asks for. Offline it keeps the saved forecast. */
export async function refreshForecast(): Promise<Forecast | null> {
  if (preview) return previewForecast(preview)
  const saved = savedForecast()
  if (saved && Date.now() - saved.fetched < HOUR) return saved
  try {
    // The city centre, never the phone's own position
    const response = await fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=55.68&lon=12.57')
    if (!response.ok) return saved
    const body = await response.json()
    const forecast = readForecast(body.properties.timeseries, Date.now())
    save('forecast', forecast)
    return forecast
  } catch {
    return saved
  }
}

/** `rain=13-16` in the address of a preview means rain from 13:00 until 16:00. */
function previewForecast({ date, rain }: NonNullable<typeof preview>): Forecast {
  const [from = 0, to = 0] = (rain ?? '').split('-').map(Number)
  return { fetched: Date.now(), wet: { [date]: Array.from({ length: 24 }, (_, h) => h).filter((h) => h >= from && h < to) } }
}

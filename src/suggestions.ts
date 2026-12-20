import { cityOf, learn } from './cities/index.ts'
import type { Added, City, Kind, Place } from './places.ts'
import { AROUND, isOnMap, mapOf, toPoint } from './maps.ts'
import { simple } from './towns.ts'

// Places in a city, for which nobody at Perambla wrote a guide: from Wikivoyage (written by travellers) and Wikidata.
// ponytail: each device asks them directly and keeps the answer for a month. Put a shared copy on our server once many
// people look at the same cities.

export type Picture = { src: string; title: string; author: string; licence: string; licenceUrl: string; source: string }
/** `image` is the name of a file on Wikimedia Commons */
export type Suggestion = Added & { image?: string }

type Listing = { kind: Kind; isDrink: boolean; name: string; at: City['at']; wikidata: string; image: string; hours: string; text: string }
type Known = { id: string; name: string; text: string; types: string; links: number; image: string; at: City['at'] }

const KIND: Record<string, Kind> = { see: 'See', do: 'Do', eat: 'Eat', drink: 'Eat' }

/** Wiki markup as plain text */
const plainText = (text = '') =>
  text
    .replace(/<!--.*?-->|<ref.*?(<\/ref>|\/>)/gs, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[(?:https?:)?\/\/\S+ ?([^\]]*)\]/g, '$1')
    .replace(/<[^>]+>|'{2,}/g, '')
    .replace(/&nbsp;|&ndash;|&mdash;/g, (entity) => (entity === '&nbsp;' ? ' ' : '–'))
    .replace(/\s+/g, ' ')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .trim()

/** The first sentence or two, so that a list stays quick to read */
export function shorten(text: string, most = 170) {
  if (text.length <= most) return text
  const sentences = text.slice(0, most + 1).match(/^.*[.!?](?=\s)/s)?.[0]
  return sentences && sentences.length > 30 ? sentences : `${text.slice(0, most).replace(/[\s,;:(–-]+\S*$/, '')}…`
}

/** The {{see|name=…|lat=…}} entries of a Wikivoyage page that have a position */
export function readListings(wikitext: string): Listing[] {
  const found: Listing[] = []
  for (const { 1: type, index } of wikitext.matchAll(/\{\{\s*(see|do|eat|drink)\s*\|/gi)) {
    // Up to the }} that belongs to it, and split only where it isn't inside a link or another template
    const fields: string[] = ['']
    let depth = 0
    for (let i = index; i < wikitext.length; i++) {
      const pair = wikitext.slice(i, i + 2)
      if (pair === '{{' || pair === '[[') depth++
      else if (pair === '}}' || pair === ']]') depth--
      if (!depth) break
      if (wikitext[i] === '|' && depth === 1) fields.push('')
      else fields[fields.length - 1] += wikitext[i]
      if (/^(\{\{|\[\[|\}\}|\]\])$/.test(pair)) fields[fields.length - 1] += wikitext[++i]
    }
    const read = (key: string) => plainText(fields.find((field) => new RegExp(`^\\s*${key}\\s*=`).test(field))?.replace(/^[^=]*=/, ''))
    const at: City['at'] = [parseFloat(read('lat')), parseFloat(read('long'))]
    if (!read('name') || !at.every(Number.isFinite)) continue
    const [image, wikidata] = [read('image'), read('wikidata')]
    found.push({ kind: KIND[type.toLowerCase()], isDrink: /drink/i.test(type), name: read('name'), at, wikidata, image, hours: read('hours'), text: read('content') })
  }
  return found
}

const SIGHT =
  /museum|castle|palace|church|cathedral|synagogue|mosque|temple|shrine|basilica|square|park|garden|bridge|theat(re|er)|opera|gallery|tower|lighthouse|monument|memorial|archaeolog|amphi|arch\b|market|library|zoo|aquarium|viewpoint|fort|monaster|convent|abbey|cemetery|canal|pier|beach|lake|waterfall|funicular|sculpture|fountain|observatory|town hall|city hall|building|street|quarter|ruins/i
const NOT_A_SIGHT =
  /municipality|duchy|traditional|historical region|stadium|football|railway|station|university|college|organi[sz]ation|agency|bank\b|parliament|legislature|hotel|academy|court\b|diocese|region|city\b|battle|school|ministry|embassy|company|event|district|hospital|prison|newspaper|bombing|attack/i

/** How long a visit takes and what it depends on, from what kind of place it is */
export function guessVisit(kind: Kind, text: string, isDrink = false): Pick<Added, 'stay' | 'outdoor' | 'meal'> {
  if (isDrink) return { stay: 60, meal: 'drinks' }
  if (kind === 'Eat') return /caf[eéf]|coffee|konditor|baker|pastry|patisserie|ice cream|gelat/i.test(text) ? { stay: 30 } : { stay: 60, meal: 'lunch' }
  if (/museum|gallery|aquarium|science cent/i.test(text)) return { stay: 90 }
  if (/zoo|beach|theme park|botanic/i.test(text)) return { stay: 120, outdoor: true }
  if (/castle|palace|fort|monaster|abbey/i.test(text)) return { stay: 75 }
  if (/park|garden|cemetery|lake|promenade|waterfront/i.test(text)) return { stay: 45, outdoor: true }
  if (/square|piazza|plaza|bridge|street|fountain|statue|sculpture|monument|memorial|viewpoint|\barch\b|canal|pier/i.test(text)) return { stay: 20, outdoor: true }
  if (/church|cathedral|basilica|synagogue|mosque|temple|shrine|tower/i.test(text)) return { stay: 30 }
  return { stay: kind === 'Do' ? 90 : 45 }
}

export const metresApart = ([a, b]: City['at'], [c, d]: City['at']) => Math.hypot((a - c) * 111_320, (b - d) * 111_320 * Math.cos((a * Math.PI) / 180))
const COMMON = /^(the|and|of|museum|park|castle|church|cafe|restaurant|city|st|saint|square|gallery|bridge|di|de|la|le)$/
const words = (name: string) => simple(name).split(/\s+/).filter((word) => word.length > 2 && !COMMON.test(word))
/** Whether two entries are one place under two names */
export const isSame = (a: { name: string; at: City['at'] }, b: { name: string; at: City['at'] }) =>
  metresApart(a.at, b.at) < 250 && (simple(a.name) === simple(b.name) || words(a.name).some((word) => words(b.name).includes(word)))

/**
 * Whether a suggestion is already in our guide: the same place, or a sight right where one of ours is, under a name in
 * another language or of a part of it, such as 'Rundetårn' for Round Tower or 'Lighthouse' for Punta. Places to eat
 * often are next door to each other, so they need a name in common.
 * A guide place can also name the Wikidata ids of what it covers, for one whose points are further apart, like Žale.
 * ponytail: only Žale has them. Da Ponte Fountain on Prešeren Square or the palace the Regional Museum is in get
 * through. Give those their ids too once that matters.
 */
const isOurs = (city: City, ours: Place, place: Pick<Suggestion, 'id' | 'name' | 'at' | 'kind'>) =>
  !!ours.layout &&
  (!!ours.wikidata?.some((qid) => place.id === `${city.id}-${qid.toLowerCase()}`) ||
    // Without the 's, 'St George’s Church' shares 'george' with 'Church of St. George'
    isSame({ name: ours.name.replace(/['’]s\b/g, ''), at: ours.at }, place) || (ours.kind !== 'Eat' && place.kind !== 'Eat' && metresApart(ours.at, place.at) < 15))

/** Wikidata writes 'church in Trieste, Italy' */
const sentence = (text: string) => text && `${text[0].toUpperCase()}${shorten(text.slice(1)).replace(/[.…]$/, '')}.`

/** Puts both sources together, the best known first. What travellers wrote about counts for more. */
export function combine(city: City, listings: Listing[], known: Known[]): Suggestion[] {
  const idOf = ({ name, at }: Pick<Listing, 'name' | 'at'>, wikidata?: string) =>
    `${city.id}-${/^Q\d+$/.test(wikidata ?? '') ? wikidata!.toLowerCase() : simple(name).replace(/\s+/g, '-').slice(0, 30) || at.map((n) => Math.abs(Math.round(n * 1e4))).join('-')}`
  const sights = known.filter(({ types }) => SIGHT.test(types) && !NOT_A_SIGHT.test(types))
  const used = new Set<Known>()
  const scored = listings.map((listing) => {
    const about = known.find(({ id }) => id === listing.wikidata) ?? sights.find((one) => listing.kind !== 'Eat' && isSame(one, listing))
    if (about) used.add(about)
    const { name, kind, at, hours, text, isDrink } = listing
    const image = listing.image || about?.image
    const visit = guessVisit(kind, `${name} ${about?.types ?? ''}${kind === 'Eat' ? '' : ` ${shorten(text, 80)}`}`, isDrink)
    const why = shorten(text) || sentence(about?.text ?? '')
    return { score: 15 + (about?.links ?? 0), id: idOf(listing, listing.wikidata || about?.id), name: name.slice(0, 100), kind, at, why, ...visit, ...(hours && { open: hours.slice(0, 120) }), ...(image && { image }) }
  })
  const others = sights
    .filter((one) => !used.has(one) && !listings.some((listing) => isSame(listing, one)))
    .map(({ id, name, at, text, types, links, image }) => ({ score: links, id: idOf({ name, at }, id), name: name.slice(0, 100), kind: 'See' as Kind, at, why: sentence(text), ...guessVisit('See', `${name} ${types}`), ...(image && { image }) }))
  const all = [...scored, ...others]
    .filter((place, i, list) => list.findIndex(({ id }) => id === place.id) === i && !city.places.some((ours) => isOurs(city, ours, place)))
    .sort((a, b) => b.score - a.score)
  const sightseeing = all.filter(({ kind }) => kind !== 'Eat').slice(0, 60)
  const food = all.filter(({ kind }) => kind === 'Eat').slice(0, 30)
  // Somewhere to eat after every two sights, so that the list shows a bit of everything
  return [...sightseeing.flatMap((place, i) => (i % 2 && food.length ? [place, food.shift()!] : [place])), ...food]
}

const get = async (url: string, wait = 12_000, tries = 2): Promise<any> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(wait) }).catch(() => undefined)
  // Too many questions at once. They all ask to try again a little later
  if (response?.status === 429 && tries > 1) return new Promise((resolve) => setTimeout(resolve, 4000)).then(() => get(url, wait, tries - 1))
  if (!response?.ok) throw response?.status ?? 0
  return response.json()
}

type Pages = { query?: { pages?: { title: string; revisions?: { slots: { main: { content: string } } }[] }[] }; error?: unknown }

/** Every page about the city and its districts, in one request */
async function askWikivoyage([lat, lon]: City['at'], radius: number): Promise<Listing[]> {
  const query = { action: 'query', generator: 'geosearch', ggscoord: `${lat}|${lon}`, ggsradius: `${radius}`, ggslimit: '50', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', formatversion: '2', origin: '*' }
  const url = `https://en.wikivoyage.org/w/api.php?${new URLSearchParams(query)}`
  let answer: Pages = await get(url)
  // Their search is sometimes too busy for a moment
  if (answer.error) answer = await new Promise((resolve) => setTimeout(resolve, 1500)).then(() => get(url))
  if (answer.error) throw 503
  return (answer.query?.pages ?? []).flatMap(({ revisions }) => readListings(revisions?.[0].slots.main.content ?? ''))
}

type Row = Record<'item' | 'name' | 'text' | 'types' | 'links' | 'image' | 'at', { value: string } | undefined>

/** Facts about the places with these ids, or about everything well known around a point */
async function askWikidata(where: { ids: string[] } | { at: City['at']; radius: number }, wait: number): Promise<Known[]> {
  const which =
    'ids' in where
      ? `VALUES ?item { ${where.ids.map((id) => `wd:${id}`).join(' ')} } ?item wikibase:sitelinks ?l; wdt:P625 ?p.`
      : `SERVICE wikibase:around { ?item wdt:P625 ?p. bd:serviceParam wikibase:center "Point(${where.at[1]} ${where.at[0]})"^^geo:wktLiteral; wikibase:radius "${where.radius / 1000}". }
         ?item wikibase:sitelinks ?l. FILTER(?l >= 3)`
  const query = `SELECT ?item ?name ?text ?at ?links ?image (GROUP_CONCAT(DISTINCT ?type; separator="|") AS ?types) WHERE {
    { SELECT ?item (SAMPLE(?p) AS ?at) (SAMPLE(?l) AS ?links) (SAMPLE(?i) AS ?image) WHERE { ${which} OPTIONAL { ?item wdt:P18 ?i } }
      GROUP BY ?item ORDER BY DESC(?links) LIMIT 250 }
    OPTIONAL { ?item rdfs:label ?en. FILTER(LANG(?en) = "en") } OPTIONAL { ?item rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
    BIND(COALESCE(?en, ?mul) AS ?name)
    OPTIONAL { ?item schema:description ?text. FILTER(LANG(?text) = "en") }
    OPTIONAL { ?item wdt:P31/rdfs:label ?type. FILTER(LANG(?type) = "en") }
  } GROUP BY ?item ?name ?text ?at ?links ?image`
  const { results } = await get(`https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`, wait)
  return (results.bindings as Row[]).flatMap(({ item, name, text, types, links, image, at }) => {
    const [lon, lat] = at!.value.match(/-?[\d.]+/g)!.map(Number)
    if (!name) return []
    const file = image && decodeURIComponent(image.value.split('/').at(-1)!)
    return { id: item!.value.split('/').at(-1)!, name: name.value, text: text?.value ?? '', types: types?.value ?? '', links: Number(links!.value), image: file ?? '', at: [lat, lon] as City['at'] }
  })
}

type Info = { thumburl?: string; descriptionurl: string; extmetadata?: Record<string, { value: string } | undefined> }

/** Small photos from Wikimedia Commons, with who made them. One without a licence isn't shown. */
async function askCommons(files: string[]): Promise<Map<string, Picture>> {
  const pictures = new Map<string, Picture>()
  for (let i = 0; i < files.length; i += 50) {
    const query = { action: 'query', titles: files.slice(i, i + 50).map((file) => `File:${file}`).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '250', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', format: 'json', formatversion: '2', origin: '*' }
    const { query: answer } = await get(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams(query)}`)
    for (const { title, imageinfo } of (answer?.pages ?? []) as { title: string; imageinfo?: Info[] }[]) {
      const { thumburl, descriptionurl, extmetadata } = imageinfo?.[0] ?? ({} as Partial<Info>)
      const licence = extmetadata?.LicenseShortName?.value
      if (!thumburl || !descriptionurl || !licence) continue
      const name = title.replace(/^File:/, '')
      pictures.set(name, { src: thumburl, title: name.replace(/\.\w+$/, ''), author: plainText(extmetadata.Artist?.value).slice(0, 100) || 'unknown', licence, licenceUrl: extmetadata.LicenseUrl?.value ?? '', source: descriptionurl })
    }
  }
  return pictures
}

/** Commons writes 'my_photo.jpg' as 'My photo.jpg' */
const fileName = (image: string) => image.replace(/^File:/i, '').replaceAll('_', ' ').replace(/^./, (first) => first.toUpperCase())

async function ask(city: City): Promise<{ places: Suggestion[]; isComplete: boolean }> {
  const map = mapOf(city.id)
  const isHere = ({ at }: { at: City['at'] }) => isOnMap(map, toPoint(map, at))
  const radius = Math.round(Math.min(...map.size) / 2)
  // Further out only what's worth the trip, and not where to eat
  const isWorthIt = ({ kind, at }: Listing) => kind !== 'Eat' && metresApart(at, city.at) < AROUND
  const listings = (await askWikivoyage(city.at, radius)).filter((one) => isHere(one) || isWorthIt(one))
  const ids = [...new Set(listings.map(({ wikidata }) => wikidata).filter((id) => /^Q\d+$/.test(id)))].slice(0, 250)
  // In a large city this would take half a minute, and travellers have written about everything already
  const isThin = listings.filter(({ kind }) => kind !== 'Eat').length < 60
  // Nobody should have to wait long for something extra
  const wait = listings.length < 20 ? 20_000 : 7_000
  const facts = await Promise.allSettled([ids.length ? askWikidata({ ids }, wait) : [], isThin ? askWikidata({ at: city.at, radius }, wait) : []])
  const answers = facts.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []))
  const isComplete = facts.every(({ status }) => status === 'fulfilled')
  if (!listings.length && !isComplete) throw 0
  return { isComplete, places: combine(city, listings, answers.filter((one, i) => answers.findIndex(({ id }) => id === one.id) === i && isHere(one))) }
}

const [DAY, MONTH] = [86_400_000, 30 * 86_400_000]
const asked = new Map<string, Promise<unknown>>()

/** The answer from this device, if it has one that isn't too old. Asks again after a failure. */
function remember<T>(key: string, ask: () => Promise<{ value: T; isComplete: boolean }>): Promise<T> {
  const load = async () => {
    const saved = await globalThis.caches?.open('streets').catch(() => undefined)
    const old: { until: number; value: T } | undefined = await saved?.match(key).then((response) => response?.json())
    if (old && old.until > Date.now()) return old.value
    try {
      const { value, isComplete } = await ask()
      await saved?.put(key, Response.json({ until: Date.now() + (isComplete ? MONTH : DAY), value })).catch(() => {})
      return value
    } catch (error) {
      if (old) return old.value
      throw error
    }
  }
  const forget = (error: unknown) => {
    asked.delete(key)
    throw error
  }
  if (!asked.has(key)) asked.set(key, load().catch(forget))
  return asked.get(key) as Promise<T>
}

/** Suggestions for a city, the best known first. Throws without a connection, or when nothing answers. */
export async function suggestPlaces(id: string): Promise<Suggestion[]> {
  const places = await remember(`/suggestions/${id}`, async () => {
    const { places, isComplete } = await ask(cityOf(id))
    return { value: places, isComplete }
  })
  learn(id, undefined, places)
  return places
}

/** Their photos, by the id of the place. They come a little later, so that nobody has to wait for them. */
export const findPictures = (id: string): Promise<Record<string, Picture>> =>
  remember(`/pictures/${id}`, async () => {
    const places = await suggestPlaces(id)
    const pictures = await askCommons([...new Set(places.flatMap(({ image }) => (image ? fileName(image) : [])))])
    const found = places.flatMap(({ id, image }) => (image && pictures.has(fileName(image)) ? [[id, pictures.get(fileName(image))!]] : []))
    return { value: Object.fromEntries(found), isComplete: true }
  })

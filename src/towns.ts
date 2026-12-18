import type { Town } from './places.ts'

// The list behind the city field: every town with more than 1,000 people, made by scripts/build_towns.py from GeoNames.

export type FoundTown = { id: string; region: string; town: Town }

const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' }

/** Without accents, so that 'kobenhavn' or 'sao' finds its city. The same as `simple` in scripts/build_towns.py. */
export const simple = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[øłđðıßæœþ]/g, (letter) => LETTERS[letter])
    .replaceAll('-', ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .trim()

const countryName = (code: string) => new Intl.DisplayNames('en', { type: 'region', fallback: 'code' }).of(code) ?? code

/**
 * Reads the towns that start with `text` from a list, where the largest come first: the ones called exactly that, then
 * the ones whose name starts like it, then the ones that start like it in another language. A name in another language
 * counts as exact only for a town more than ten times larger than any that has it as its own name: 'Wien' finds Vienna
 * and 'Roma' Rome, but 'Porto' doesn't find Bordeaux first, which is also called that somewhere.
 */
export function searchTowns(list: string, text: string, most = 6): FoundTown[] {
  const wanted = simple(text)
  if (wanted.length < 2) return []
  const [own, theirs, start, other]: string[][][] = [[], [], [], []]
  for (const line of list.split('\n')) {
    const row = line.split('\t')
    const [name, names] = [simple(row[1] ?? ''), row[8]?.split(',') ?? []]
    if (name === wanted) own.push(row)
    else if (names.includes(wanted)) theirs.push(row)
    else if (name.startsWith(wanted)) start.push(row)
    else if (names.some((one) => one.startsWith(wanted))) other.push(row)
  }
  // In thousands of people
  const largest = own.length ? Number(own[0][6]) * 10 : -1
  const isLarger = (row: string[]) => Number(row[6]) > largest
  return [...theirs.filter(isLarger), ...own, ...start, ...theirs.filter((row) => !isLarger(row)), ...other].slice(0, most).map(([id, name, region, code, lat, lon, people, zone]) => ({
    id: `g${id}`,
    region,
    town: { name, country: countryName(code), at: [Number(lat), Number(lon)], zone, ...(Number(people) >= 1000 && { big: true }) },
  }))
}

const lists = new Map<string, Promise<string>>()

/** Throws when the list can't be loaded */
export async function findTowns(text: string): Promise<FoundTown[]> {
  const key = simple(text).slice(0, 2).replace(' ', '_')
  if (key.length < 2) return []
  const load = async () => {
    const response = await fetch(`/towns/${key}.tsv`)
    if (response.status === 404) return '' // nothing starts like this
    if (!response.ok) throw response.status
    return response.text()
  }
  if (!lists.has(key)) lists.set(key, load())
  try {
    return searchTowns(await lists.get(key)!, text)
  } catch (error) {
    lists.delete(key)
    throw error
  }
}

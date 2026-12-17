import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { Kind } from './places.ts'
import type { CityMap } from './maps.ts'
import type { Leg, Point } from './trips.ts'

// The streets of any city, from OpenFreeMap: drawn in our own style, and to work out walks on the device. Their terms
// allow up to 3,000 tiles, 50 MB and 4 requests at a time to keep a map for offline use. A city takes 20 to 60 tiles.

const Z = 14
const SIZE = 2 ** Z
const SOURCE = 'https://tiles.openfreemap.org/planet'
/** Metres a minute, the same as in scripts/build_map.py */
const PACE = 75

/** A name on the map, such as a café, to find places that aren't suggested */
export type Named = { name: string; kind: Kind; type: string; at: [lat: number, lon: number] }
export type Streets = {
  drawing: Pick<CityMap, 'water' | 'parks' | 'main' | 'minor' | 'labels'>
  names: Named[]
  walk: (from: Point, to: Point) => Leg | undefined
}
type Bounds = Pick<CityMap, 'origin' | 'size'>
export type Tile = [x: number, y: number, data: Uint8Array]

const toX = (lon: number) => ((lon + 180) / 360) * SIZE
const toY = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * SIZE
const toLon = (x: number) => (x / SIZE) * 360 - 180
const toLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / SIZE))) * 180) / Math.PI

/** The tiles that cover a map of a city */
export const fetchTiles = ({ origin: [north, west, perLat, perLon], size }: Bounds) =>
  fetchArea(Z, [toX(west), toY(north)], [toX(west + size[0] / perLon), toY(north - size[1] / perLat)])

/** The tiles between two corners, from this device or else from the internet. Throws when one can't be had. */
async function fetchArea(zoom: number, [left, top]: Point, [right, bottom]: Point): Promise<Tile[]> {
  const saved = await globalThis.caches?.open('streets').catch(() => undefined)
  const wanted: Point[] = []
  for (let x = Math.floor(left); x <= right; x++) for (let y = Math.floor(top); y <= bottom; y++) if (Math.min(x, y) >= 0 && Math.max(x, y) < 2 ** zoom) wanted.push([x, y])
  let source: Promise<string> | undefined
  const findSource = async () => {
    const { tiles } = await (await fetch(SOURCE, { signal: AbortSignal.timeout(15_000) })).json()
    return tiles[0] as string
  }
  const tiles: Tile[] = []
  const work = async () => {
    for (let next = wanted.pop(); next; next = wanted.pop()) {
      const [x, y] = next
      const key = `/streets/${zoom}/${x}/${y}`
      let response = await saved?.match(key)
      if (!response) {
        const url = (await (source ??= findSource())).replace('{z}', `${zoom}`).replace('{x}', `${x}`).replace('{y}', `${y}`)
        response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
        if (!response.ok) throw response.status
        // Without room to save it, the map still works until the tab closes
        await saved?.put(key, response.clone()).catch(() => {})
      }
      tiles.push([x, y, new Uint8Array(await response.arrayBuffer())])
    }
  }
  await Promise.all([work(), work(), work(), work()])
  return tiles.sort((a, b) => a[0] - b[0] || a[1] - b[1])
}

/** Where a city is on a map of the world that is 1 wide and 1 high (Mercator) */
export const onWorld = ([lat, lon]: [lat: number, lon: number]): Point => [toX(lon) / SIZE, toY(lat) / SIZE]

/** The tiles of a region are drawn in this many units each */
export const UNITS = 1024

/** The sea, lakes, borders and main roads around a few cities. The corners are in tiles. */
export async function drawRegion(zoom: number, from: Point, to: Point) {
  const [water, lines]: string[][] = [[], []]
  for (const [tx, ty, data] of await fetchArea(zoom, from, to)) {
    const { layers } = new VectorTile(new PbfReader(data))
    for (const name of ['water', 'boundary', 'transportation'])
      for (let i = 0; i < (layers[name]?.length ?? 0); i++) {
        const feature = layers[name].feature(i)
        const { class: type, admin_level: level, maritime } = feature.properties
        const isLine = name === 'boundary' ? level === 2 && !maritime : /^(motorway|trunk)$/.test(`${type}`)
        if (feature.type !== (name === 'water' ? 3 : 2) || (name !== 'water' && !isLine)) continue
        for (const line of feature.loadGeometry()) {
          const path = thin(line.map(({ x, y }): Point => [(tx + x / feature.extent) * UNITS, (ty + y / feature.extent) * UNITS]), 1)
          const drawn = `M${path.map((point) => point.map(Math.round).join(' ')).join('L')}`
          if (name === 'water') water.push(`${drawn}Z`)
          else lines.push(drawn)
        }
      }
  }
  return { water: water.join(''), lines: lines.join('') }
}

const MAIN = /^(motorway|trunk|primary|secondary|tertiary)/
const NO_WALKING = /motorway|trunk|rail|transit|ferry|aerialway|raceway|construction/
const PARKS = /^(park|garden|recreation_ground|village_green)$/
const KINDS: [Kind, RegExp][] = [
  ['Eat', /^(restaurant|cafe|bar|pub|beer|biergarten|fast_food|food_court|ice_cream|bakery|confectionery|deli|chocolate|coffee|wine)$/],
  ['See', /^(museum|castle|attraction|gallery|art_gallery|artwork|place_of_worship|monument|memorial|ruins|viewpoint|archaeological_site|park|garden|library|fountain|zoo|aquarium|town_hall|theme_park|lighthouse)$/],
  ['Do', /^(theatre|cinema|music|nightclub|arts_centre|community_centre|swimming|swimming_area|water_park|sports_centre|stadium|spa|sauna|marina|playground|ice_rink|golf|shop|books|clothing_store|market|marketplace|music_venue|mall|department_store|second_hand|gift|florist)$/],
]

/** Reads the tiles into a drawing, a list of names and a network to walk on. All of it in metres from the corner of the map. */
export function readTiles(tiles: Tile[], { origin, size }: Bounds): Streets {
  const [north, west, perLat, perLon] = origin
  const toPoint = (lat: number, lon: number): Point => [(lon - west) * perLon, (north - lat) * perLat]
  const shapes = { water: [] as string[], parks: [] as string[], main: [] as string[], minor: [] as string[] }
  const lines: Point[][] = []
  const names = new Map<string, Named>()
  const areas: { name: string; rank: number; at: Point }[] = []

  for (const [tx, ty, data] of tiles) {
    const { layers } = new VectorTile(new PbfReader(data))
    const each = (layer: string, read: (feature: VectorTileFeature) => void) => {
      for (let i = 0; i < (layers[layer]?.length ?? 0); i++) read(layers[layer].feature(i))
    }
    const geometry = (feature: VectorTileFeature): Point[][] =>
      feature.loadGeometry().map((line) => line.map(({ x, y }) => toPoint(toLat(ty + y / feature.extent), toLon(tx + x / feature.extent))))

    each('water', (feature) => {
      if (feature.type === 3) shapes.water.push(geometry(feature).map((ring) => `${draw(ring)}Z`).join(''))
    })
    each('landcover', (feature) => {
      if (feature.type === 3 && PARKS.test(`${feature.properties.subclass}`)) shapes.parks.push(...outlines(feature, geometry(feature)))
    })
    each('transportation', (feature) => {
      const { class: type, subclass, brunnel, access, foot } = feature.properties as Record<string, string>
      if (feature.type !== 2) return
      const found = geometry(feature)
      const isMain = MAIN.test(type)
      if (brunnel !== 'tunnel' && (isMain || type === 'minor' || subclass === 'pedestrian' || subclass === 'steps'))
        shapes[isMain ? 'main' : 'minor'].push(...found.map(draw))
      const isOpen = foot === 'yes' || foot === 'designated' || (access !== 'no' && subclass !== 'cycleway')
      if (isOpen && !NO_WALKING.test(type)) lines.push(...found)
    })
    const read = (feature: VectorTileFeature) => {
      const { properties } = feature
      const [{ x, y }] = feature.loadGeometry()[0]
      const at: Named['at'] = [toLat(ty + y / feature.extent), toLon(tx + x / feature.extent)]
      return { properties, at, name: String(properties['name:latin'] ?? properties.name ?? '') }
    }
    each('poi', (feature) => {
      const { properties, at, name } = read(feature)
      const type = String(properties.subclass ?? properties.class)
      const [kind] = KINDS.find(([, test]) => test.test(type) || test.test(String(properties.class))) ?? []
      if (name && kind) names.set(`${name} ${at.map((n) => n.toFixed(3))}`, { name, kind, type: type.replaceAll('_', ' '), at })
    })
    each('place', (feature) => {
      const { properties, at, name } = read(feature)
      const place = toPoint(...at)
      const isArea = /^(suburb|quarter|neighbourhood)$/.test(String(properties.class))
      if (name && isArea && place.every((value, axis) => value > 0 && value < size[axis]))
        areas.push({ name, rank: (properties.class === 'neighbourhood' ? 100 : 0) + Number(properties.rank ?? 50), at: place })
    })
  }

  const labels: CityMap['labels'] = []
  for (const { name, at } of areas.sort((a, b) => a.rank - b.rank))
    if (labels.length < 24 && labels.every(([other, x, y]) => other !== name && metres([x, y], at) > 450)) labels.push([name, Math.round(at[0]), Math.round(at[1])])
  const { water, parks, main, minor } = shapes
  return {
    drawing: { water: water.join(''), parks: parks.join(''), main: main.join(''), minor: minor.join(''), labels },
    names: [...names.values()],
    walk: network(lines),
  }
}

const metres = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const draw = (line: Point[]) =>
  `M${thin(line, 2)
    .map((point) => point.map(Math.round).join(' '))
    .join('L')}`

/** The edges of a park, without the straight cuts where one tile ends and the next begins */
function outlines(feature: VectorTileFeature, rings: Point[][]) {
  const raw = feature.loadGeometry()
  const isInside = (n: number) => n > 0 && n < feature.extent
  return rings.flatMap((ring, r) => {
    const runs: Point[][] = [[]]
    ring.forEach((point, i) => (isInside(raw[r][i].x) && isInside(raw[r][i].y) ? runs.at(-1)!.push(point) : runs.push([])))
    return runs.filter((run) => run.length > 1).map(draw)
  })
}

/** Leaves out points that are less than `tolerance` metres off the line between their neighbours (Douglas-Peucker). */
export function thin(path: Point[], tolerance: number): Point[] {
  if (path.length < 3) return path
  const [a, b] = [path[0], path.at(-1)!]
  const length = metres(a, b)
  const offset = ([x, y]: Point) =>
    length ? Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / length : metres([x, y], a)
  let far = 1
  for (let i = 2; i < path.length - 1; i++) if (offset(path[i]) > offset(path[far])) far = i
  if (offset(path[far]) < tolerance) return [a, b]
  return [...thin(path.slice(0, far + 1), tolerance).slice(0, -1), ...thin(path.slice(far), tolerance)]
}

type Segment = { a: Point; b: Point; cuts: [along: number, point: Point][] }
const CELL = 60
const TOUCH = 3
const FAR = 5 // cells: a place more than 300 metres from any street has no walk

/** The shortest walks over the lines of the map. Two lines that touch are a crossing, though the tiles don't say so. */
export function network(lines: Point[][]): (from: Point, to: Point) => Leg | undefined {
  const grid = new Map<number, Segment[]>()
  const cell = (i: number, j: number) => i * 100_003 + j
  const segments: Segment[] = []
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const segment: Segment = { a, b, cuts: [] }
      segments.push(segment)
      // Every cell it could touch, with a little around it, so that looking in one cell is enough to find what's close by
      const [left, right] = [a[0], b[0]].sort((m, n) => m - n)
      const [top, bottom] = [a[1], b[1]].sort((m, n) => m - n)
      for (let i = Math.floor((left - TOUCH) / CELL); i <= Math.floor((right + TOUCH) / CELL); i++)
        for (let j = Math.floor((top - TOUCH) / CELL); j <= Math.floor((bottom + TOUCH) / CELL); j++) {
          const here = grid.get(cell(i, j))
          if (here) here.push(segment)
          else grid.set(cell(i, j), [segment])
        }
    }
  const near = (point: Point, reach: number) => {
    const [x, y] = point.map((n) => Math.floor(n / CELL))
    const found: Segment[] = []
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) found.push(...(grid.get(cell(x + i, y + j)) ?? []))
    return found
  }
  /** The nearest point of a segment */
  const onto = (point: Point, { a, b }: Segment) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const along = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    const at: Point = [a[0] + dx * along, a[1] + dy * along]
    return { along, at, off: metres(point, at) }
  }
  for (const line of lines)
    for (const end of [line[0], line.at(-1)!])
      for (const segment of near(end, 0)) {
        const { along, off } = onto(end, segment)
        if (off < TOUCH && along > 0.001 && along < 0.999) segment.cuts.push([along, end])
      }

  // Points within 2 to 3 metres of each other are the same crossing
  const ids = new Map<number, number>()
  const points: Point[] = []
  const links: [to: number, metres: number][][] = []
  const pointId = (point: Point) => {
    const [i, j] = point.map((n) => Math.round(n / 2))
    for (const di of [0, -1, 1])
      for (const dj of [0, -1, 1]) {
        const id = ids.get((i + di) * 1e6 + j + dj)
        if (id !== undefined) return id
      }
    ids.set(i * 1e6 + j, points.length)
    links.push([])
    return points.push(point) - 1
  }
  for (const { a, b, cuts } of segments) {
    const chain = [a, ...cuts.sort((x, y) => x[0] - y[0]).map(([, point]) => point), b].map(pointId)
    for (let i = 1; i < chain.length; i++) {
      const [from, to] = [chain[i - 1], chain[i]]
      if (from === to) continue
      const length = metres(points[from], points[to])
      links[from].push([to, length])
      links[to].push([from, length])
    }
  }

  // Only the largest connected part counts, so that nothing hangs on a path in a closed courtyard
  const part = new Int32Array(points.length).fill(-1)
  let [largest, most] = [-1, 0]
  for (let start = 0; start < points.length; start++) {
    if (part[start] >= 0) continue
    const queue = [start]
    part[start] = start
    for (const id of queue) for (const [next] of links[id]) if (part[next] < 0) part[queue[queue.push(next) - 1]] = start
    if (queue.length > most) [largest, most] = [start, queue.length]
  }

  type Entry = { ends: [id: number, metres: number][]; at: Point }
  const entries = new Map<string, Entry | undefined>()
  const entry = (point: Point): Entry | undefined => {
    const key = point.join()
    if (entries.has(key)) return entries.get(key)
    let best: (ReturnType<typeof onto> & { segment: Segment }) | undefined
    for (let reach = 1; reach <= FAR && !best; reach++)
      for (const segment of near(point, reach)) {
        const found = onto(point, segment)
        if (!(best && found.off >= best.off) && part[pointId(segment.a)] === largest) best = { ...found, segment }
      }
    const found = best && {
      at: best.at,
      ends: [best.segment.a, best.segment.b].map((end): [number, number] => [pointId(end), best.off + metres(best.at, end)]),
    }
    entries.set(key, found)
    return found
  }

  type Tree = { length: Float64Array; before: Int32Array }
  const trees = new Map<string, Tree>()
  /** The shortest way from one point to every crossing (Dijkstra) */
  const treeFrom = (point: Point, { ends }: Entry): Tree => {
    const known = trees.get(point.join())
    if (known) return known
    const length = new Float64Array(points.length).fill(Infinity)
    const before = new Int32Array(points.length).fill(-1)
    const heap: [length: number, id: number][] = []
    const push = (item: [number, number]) => {
      let i = heap.push(item) - 1
      for (; i && heap[(i - 1) >> 1][0] > item[0]; i = (i - 1) >> 1) heap[i] = heap[(i - 1) >> 1]
      heap[i] = item
    }
    const pop = () => {
      const top = heap[0]
      const last = heap.pop()!
      if (!heap.length) return top
      let i = 0
      for (let child = 1; child < heap.length; child = 2 * i + 1) {
        if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++
        if (heap[child][0] >= last[0]) break
        heap[i] = heap[child]
        i = child
      }
      heap[i] = last
      return top
    }
    for (const [id, start] of ends)
      if (start < length[id]) {
        length[id] = start
        push([start, id])
      }
    while (heap.length) {
      const [so, id] = pop()
      if (so > length[id]) continue
      for (const [next, more] of links[id])
        if (so + more < length[next]) {
          length[next] = so + more
          before[next] = id
          push([so + more, next])
        }
    }
    const tree = { length, before }
    trees.set(point.join(), tree)
    return tree
  }

  return (from, to) => {
    // A walk is the same both ways, so one that starts where we already looked from is quicker
    const isTurned = trees.has(to.join()) && !trees.has(from.join())
    const [a, b] = isTurned ? [to, from] : [from, to]
    const [start, end] = [entry(a), entry(b)]
    if (!start || !end) return
    const { length, before } = treeFrom(a, start)
    const [last, more] = end.ends.reduce((x, y) => (length[y[0]] + y[1] < length[x[0]] + x[1] ? y : x))
    let total = length[last] + more
    const path: Point[] = [end.at]
    const direct = metres(a, start.at) + metres(start.at, end.at) + metres(end.at, b)
    const isSameStreet = start.ends.every(([id], i) => id === end.ends[i][0])
    if (isSameStreet) total = Math.min(total, direct)
    else for (let id = last; id >= 0; id = before[id]) path.push(points[id])
    path.push(start.at)
    const line = thin(isTurned ? path : path.reverse(), 3).map(([x, y]): Point => [Math.round(x), Math.round(y)])
    return { walk: Math.max(1, Math.round(total / PACE)), ferry: 0, streets: [], path: line }
  }
}

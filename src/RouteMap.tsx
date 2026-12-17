import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { titleOfTrip } from './account.ts'
import { cityOf } from './cities/index.ts'
import { UNITS, drawRegion, onWorld } from './streets.ts'
import type { Part, Point } from './trips.ts'

/** The cities of a trip on one map, with a line from each to the next. Phones don't show it, and don't download it. */
export function RouteMap({ parts }: { parts: Part[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [[width, height], setSize] = useState([0, 0])
  useLayoutEffect(() => {
    const measure = () => setSize([box.current!.clientWidth, box.current!.clientHeight])
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  // ponytail: a trip over the 180th meridian goes the long way round. Shift one side by 1 if that ever bothers someone
  const points = parts.map(({ city }) => onWorld(cityOf(city).at))
  const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]))
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // How much of the world fits in a pixel, with room for the names, and at least about 20 km across
  const scale = Math.max((right - left) / Math.max(width - 260, 100), (bottom - top) / Math.max(height - 200, 100), 0.0005 / Math.max(width, 1))
  const [x0, y0] = [(left + right - width * scale) / 2, (top + bottom - height * scale) / 2]
  const zoom = Math.max(0, Math.min(14, Math.floor(Math.log2(1 / (scale * 512)))))
  const toScreen = ([x, y]: Point): Point => [(x - x0) / scale, (y - y0) / scale]

  const area = width ? [x0, y0, x0 + width * scale, y0 + height * scale].map((edge) => Math.floor(edge * 2 ** zoom)).join() : ''
  const [drawing, setDrawing] = useState<{ zoom: number; water: string; lines: string }>()
  useEffect(() => {
    if (!area) return
    let isOpen = true
    const [x, y, toX, toY] = area.split(',').map(Number)
    // Without a connection there's only the line between the cities
    drawRegion(zoom, [x, y], [toX, toY]).then((found) => isOpen && setDrawing({ zoom, ...found }), () => {})
    return () => void (isOpen = false)
  }, [area, zoom])

  const onMap = points.map(toScreen)
  const isFirst = (i: number) => parts.findIndex(({ city }) => city === parts[i].city) === i
  return (
    <div className="map route-map" ref={box}>
      <svg viewBox={`0 0 ${width || 1} ${height || 1}`} role="img" aria-label={`Map of your route: ${titleOfTrip({ parts })}`}>
        {drawing && (
          <g transform={`translate(${-x0 / scale} ${-y0 / scale}) scale(${1 / (UNITS * 2 ** drawing.zoom * scale)})`}>
            <path className="water" d={drawing.water} />
            <path className="main" d={drawing.lines} />
          </g>
        )}
        {onMap.slice(1).map(([x, y], i) => {
          const [a, b] = onMap[i]
          // Bent a little, so that there and back are two lines
          return <path key={parts[i].id} className="way" d={`M${a} ${b}Q${(a + x) / 2 + (y - b) / 10} ${(b + y) / 2 - (x - a) / 10} ${x} ${y}`} />
        })}
        {onMap.map(
          ([x, y], i) =>
            isFirst(i) && (
              <g key={parts[i].id} data-city={parts[i].city} transform={`translate(${x} ${y})`}>
                <rect x={-12} y={-12} width={24} height={24} />
                <text x={x > width - 160 ? -20 : 20} y={7} style={{ textAnchor: x > width - 160 ? 'end' : 'start' }}>
                  {cityOf(parts[i].city).name}
                </text>
              </g>
            ),
        )}
      </svg>
      <a href="https://www.openstreetmap.org/copyright">OpenFreeMap © OpenMapTiles © OpenStreetMap</a>
    </div>
  )
}

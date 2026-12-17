import type { Attached, Trip } from './trips.ts'

// Tickets and photos. The server has them, and every device keeps a copy of the tickets for trips that aren't over yet.

export const urlOf = ({ id }: { id: string }) => `/api/files/${id}`
const openCache = () => globalThis.caches?.open('files').catch(() => undefined)

/**
 * A photo is drawn again, smaller. That also drops what the camera wrote in the file, such as where it was. `shape` is
 * its width divided by its height. Throws 415 when the browser can't read it.
 */
export async function prepare(file: File, size = 2400): Promise<{ body: Blob; shape: number }> {
  if (file.type === 'application/pdf') return { body: file, shape: 1 }
  const photo = await createImageBitmap(file).catch(() => {
    throw 415
  })
  const scale = Math.min(1, size / Math.max(photo.width, photo.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) })
  canvas.getContext('2d')!.drawImage(photo, 0, 0, canvas.width, canvas.height)
  photo.close()
  const shape = Math.round((canvas.width / canvas.height) * 1000) / 1000
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done({ body: blob, shape: Math.min(Math.max(shape, 0.1), 10) }) : fail(415)), 'image/jpeg', 0.85))
}

/** Puts a file on the server. Throws the status when that doesn't work, like send() does. */
export async function upload(trip: Trip, body: Blob): Promise<Attached> {
  if (body.size > 4_000_000) throw 413
  const response = await fetch(`/api/files?${new URLSearchParams({ trip: trip.id })}`, { method: 'POST', body }).catch(() => undefined)
  if (!response?.ok) throw response?.status ?? 0
  const saved: Attached = await response.json()
  await (await openCache())?.put(urlOf(saved), new Response(body, { headers: { 'content-type': saved.type } })).catch(() => {})
  return saved
}

/** From this device, or else from the server. Throws the status, or 0 without a connection. */
export async function load(file: Attached): Promise<Blob> {
  const response = (await (await openCache())?.match(urlOf(file))) ?? (await fetch(urlOf(file)).catch(() => undefined))
  if (!response?.ok) throw response?.status ?? 0
  return response.blob()
}

const filesOf = (trips: Trip[]) => trips.flatMap(({ bookings }) => bookings?.flatMap(({ file }) => file ?? []) ?? [])

const missing = new Set<string>()
/** Saves the tickets of these trips on the device, and removes all others. */
export async function keepFiles(trips: Trip[]) {
  const cache = await openCache()
  if (!cache) return
  const urls = filesOf(trips).map(urlOf)
  const saved = (await cache.keys()).map(({ url }) => new URL(url).pathname)
  for (const url of saved) if (!urls.includes(url)) await cache.delete(url)
  for (const url of urls) {
    if (saved.includes(url) || missing.has(url)) continue
    const response = await fetch(url).catch(() => undefined)
    if (response?.ok) await cache.put(url, response).catch(() => {})
    else if (response?.status === 404) missing.add(url)
  }
}

/** Whether every ticket of a trip is on this device */
export async function isSaved(trip: Trip) {
  const files = filesOf([trip])
  if (!files.length) return true
  const cache = await openCache()
  const found = await Promise.all(files.map((file) => cache?.match(urlOf(file))))
  return found.every(Boolean)
}

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useAccount } from './account.ts'

/** Changes that don't go through for this long, with a connection, get a word */
const UNSENT = 5 * 60_000

const onConnection = (listener: () => void) => {
  addEventListener('online', listener)
  addEventListener('offline', listener)
  return () => {
    removeEventListener('online', listener)
    removeEventListener('offline', listener)
  }
}

/**
 * The one line at the very top. The offline copy keeps an open page on the old version (src/sw.js), so it offers the new
 * one as soon as it's there. Otherwise it says when changes stay on this device for now.
 */
export default function NewVersion() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  useEffect(() => {
    // Only in the built app: while developing, saved files would hide your changes
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const { serviceWorker } = navigator
    const stop = new AbortController()
    const { signal } = stop
    // On a first visit there is no old version to replace. After the reload the new one is in charge, so it reloads once
    const isOld = !!serviceWorker.controller
    serviceWorker.addEventListener('controllerchange', () => isOld && location.reload(), { signal })
    serviceWorker
      .register('/sw.js', { scope: '/app' })
      .then((registration) => {
        const offer = () => isOld && registration.waiting && setRegistration(registration)
        offer()
        registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', offer, { signal }), { signal })
        // Browsers look for a new version when a page loads, and a phone can keep the app open for days without that
        const check = () => void (document.visibilityState === 'visible' && registration.update().catch(() => {}))
        document.addEventListener('visibilitychange', check, { signal })
      })
      .catch((error) => console.warn('Not saved offline:', error))
    return () => stop.abort()
  }, [])

  const isOnline = useSyncExternalStore(onConnection, () => navigator.onLine)
  const { unsent } = useAccount()
  // Which failing stretch has lasted long enough
  const [late, setLate] = useState<number>()
  useEffect(() => {
    if (unsent === undefined) return
    const timer = setTimeout(() => setLate(unsent), unsent + UNSENT - Date.now())
    return () => clearTimeout(timer)
  }, [unsent])
  const isLate = unsent !== undefined && late === unsent

  // Pages that fill the window leave room for it, also when it wraps
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => document.documentElement.style.setProperty('--strip', `${contentRect.height}px`))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  // A new version can't arrive offline, so only one of these is ever there
  return (
    <div role="status" ref={box}>
      {registration ? (
        <p className="new-version">
          A new version of Perambla is ready.
          <button className="quiet" onClick={() => (registration.waiting ? registration.waiting.postMessage('update') : location.reload())}>
            Reload
          </button>
        </p>
      ) : !isOnline ? (
        <p className="new-version">You’re offline. Changes are saved on this device.</p>
      ) : (
        isLate && <p className="new-version">Your changes aren’t sent yet. They’re safe on this device.</p>
      )}
    </div>
  )
}

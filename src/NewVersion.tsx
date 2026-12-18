import { useEffect, useState } from 'react'

/** The offline copy keeps an open page on the old version (src/sw.js). This offers the new one as soon as it's there. */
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

  if (!registration) return null
  return (
    <p className="new-version" role="status">
      A new version of Perambla is ready.
      <button className="quiet" onClick={() => (registration.waiting ? registration.waiting.postMessage('update') : location.reload())}>
        Reload
      </button>
    </p>
  )
}

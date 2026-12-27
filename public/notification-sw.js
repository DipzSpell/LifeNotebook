/* Imported by the generated service worker (see workbox.importScripts in
   vite.config.js): tapping a reminder focuses the app on the right page. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = event.notification.data?.path || '/dashboard'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find(c => c.url.startsWith(self.registration.scope))
    if (open) {
      open.postMessage({ type: 'open-path', path })
      return open.focus()
    }
    return self.clients.openWindow(`${self.registration.scope}#${path}`)
  })())
})

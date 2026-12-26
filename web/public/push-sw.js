/*
 * Notifications, loaded into the generated service worker (`importScripts` in
 * vite.config.ts). The API sends `{ title, body, url, tag }`: see api/src/push/send.ts.
 */
self.addEventListener('push', (event) => {
  const { title = 'Mano', body, url = '/', tag } = event.data?.json() ?? {}
  // Always show one: browsers withdraw the permission from apps that stay silent
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: '/pwa-192x192.png',
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { url } = event.notification.data
  event.waitUntil(
    (async () => {
      // Uncontrolled: the page that installed this worker, until it's opened again
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (!open) return self.clients.openWindow(url)
      // Already open: App.vue goes to the page, without reloading
      open.postMessage({ type: 'open', url })
      return open.focus()
    })(),
  )
})

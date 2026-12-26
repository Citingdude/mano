import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '@/api/client'

/**
 * Notifications on this device:
 * - on / off
 * - blocked: refused in the browser or phone settings; only the user can change that there
 * - install: an iPhone only allows them for an app on the home screen
 * - unsupported: this browser has none
 */
export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported'

const supported =
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const isAppleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // An iPad says it's a Mac, but no Mac has a touch screen
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

/** Gives up after `ms`: some browser calls just wait when they can't get through */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(reject, ms, new Error(`no answer in ${ms} ms`))),
  ])
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

/** Whether the subscription was made for this server key; for another one it doesn't work */
function isFor(subscription: PushSubscription, publicKey: string): boolean {
  const key = subscription.options.applicationServerKey
  if (!key) return true
  const base64 = btoa(String.fromCharCode(...new Uint8Array(key)))
  return base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') === publicKey
}

/** Tells the server where to send this device's notifications; false when that failed */
async function register(subscription: PushSubscription): Promise<boolean> {
  const { endpoint, keys } = subscription.toJSON()
  if (!endpoint || !keys?.p256dh || !keys.auth) return false
  const { response } = await api.PUT('/api/push/subscription', {
    body: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
  })
  return response.ok
}

export const usePushStore = defineStore('push', () => {
  const state = ref<PushState>(supported ? 'off' : isAppleMobile ? 'install' : 'unsupported')
  /** Turning on or off, which can take a moment */
  const busy = ref(false)

  function update(subscription: PushSubscription | null) {
    if (!supported) return
    if (Notification.permission === 'denied') state.value = 'blocked'
    else state.value = subscription && Notification.permission === 'granted' ? 'on' : 'off'
  }

  async function subscribe(): Promise<boolean> {
    // There is none in development, so this would wait forever
    const registration = await within(5000, navigator.serviceWorker.ready)
    const { data } = await api.GET('/api/push/key')
    if (!data) return false

    const existing = await registration.pushManager.getSubscription()
    if (existing && !isFor(existing, data.publicKey)) await existing.unsubscribe()
    const subscription = await within(
      20_000,
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: data.publicKey,
      }),
    )
    const ok = await register(subscription)
    if (!ok) await subscription.unsubscribe()
    update(ok ? subscription : null)
    return ok
  }

  /** Asks for permission, so call it from a tap. False when something went wrong. */
  async function enable(): Promise<boolean> {
    busy.value = true
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') return await subscribe()
      update(null)
      return true // the user's choice, not a failure
    } catch (error) {
      console.warn('Could not turn on notifications', error)
      return false
    } finally {
      busy.value = false
    }
  }

  async function disable(): Promise<boolean> {
    busy.value = true
    try {
      await (await currentSubscription())?.unsubscribe()
      update(null)
      // Offline: the server finds out when its next notification isn't accepted
      await api.DELETE('/api/push/subscription').catch(() => {})
      return true
    } catch {
      return false
    } finally {
      busy.value = false
    }
  }

  /**
   * When the app opens or someone logs in: tells the server again. The browser may have a
   * new address for this device, and after logging in again the session is a new one.
   */
  async function sync() {
    try {
      const subscription = await currentSubscription()
      update(subscription)
      if (subscription && state.value === 'on') await subscribe()
    } catch {
      // Offline: the server still has the last address
    }
  }

  /** Logging out: no more notifications on this device. The server forgets it by itself. */
  async function forget() {
    try {
      await (await currentSubscription())?.unsubscribe()
      update(null)
    } catch {
      // The server stops sending when the session ends
    }
  }

  return { state, busy, enable, disable, sync, forget }
})

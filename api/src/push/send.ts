/** Sends notifications to devices through their browser's push service (Web Push). */
import { WebPushError, sendNotification } from 'web-push'

import { pushKeys } from './store.ts'

/** Where and how to reach one device: its push subscription */
export type Device = { endpoint: string; p256dh: string; auth: string }

/** What web/public/push-sw.js shows; `url` is the page it opens */
export type Notification = { title: string; body: string; url: string; tag: string }

/**
 * - sent: the push service took it, and delivers it when the device can be reached
 * - gone: the subscription doesn't exist any more (app removed, notifications turned off)
 * - failed: anything else; may work later
 */
export type SendResult = 'sent' | 'gone' | 'failed'

/** How long the push service keeps trying a device that is off */
const TTL_SECONDS = 12 * 60 * 60

export async function sendPush(device: Device, notification: Notification): Promise<SendResult> {
  const { publicKey, privateKey } = pushKeys()
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(notification),
      {
        vapidDetails: {
          // Push services want a way to contact the sender: a mailto: or https: address
          subject: process.env.MANO_PUSH_SUBJECT || 'mailto:mano@example.com',
          publicKey,
          privateKey,
        },
        TTL: TTL_SECONDS,
        urgency: 'high',
        timeout: 10_000,
      },
    )
    return 'sent'
  } catch (error) {
    const status = error instanceof WebPushError ? error.statusCode : undefined
    if (status === 404 || status === 410) return 'gone'
    // Only the host: the rest of the endpoint is what lets someone send to this device
    const reason = error instanceof WebPushError ? error.body : String(error)
    console.error(`push to ${new URL(device.endpoint).host} failed`, status ?? '', reason)
    return 'failed'
  }
}

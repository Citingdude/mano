import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { arrayOf, read } from '@/lib/storage'
import { keyFor, send, type Change, type Persisted, type Queued } from '@/lib/sync'
import { useAuthStore } from './auth'

/** Changes not yet stored on the server */
const OUTBOX_KEY = 'mano:outbox'

/** What a store with data from the server (calendar, tasks, ...) does for the sync */
export interface SyncedStore {
  /** Applies a change to what's on screen; ignores the kinds that belong to other stores */
  apply?: (change: Change) => void
  /** Gets the data from the server; `show` then puts it on screen */
  load: () => Promise<{ response: Response; show?: () => void }>
  /** Forgets the data on this device */
  reset: () => void
  /** Before sending and loading: the place to queue something of its own */
  beforeRefresh?: () => void
  /** A change was stored on the server */
  onStored?: (change: Change) => void
}

/**
 * Keeps every store's data in sync with the server.
 *
 * Changes show at once: they're applied to the stores and queued in an outbox (kept in
 * localStorage), which is sent to the server in order. Offline, the outbox waits for the
 * next sync. A refresh sends what's waiting, then loads everything from the server.
 *
 * A store takes part by calling `register`. App.vue creates all of them at startup.
 */
export const useSyncStore = defineStore('sync', () => {
  const stores: SyncedStore[] = []

  const outbox = ref<Queued[]>(read(OUTBOX_KEY, (d) => arrayOf<Queued>(d)) ?? [])
  /** False after a request couldn't reach the server */
  const online = ref(true)
  const pendingCount = computed(() => outbox.value.length)
  /**
   * How many changes the server refused since the app last said so. RefusedNotice shows it
   * and sets this back to 0; the screen then shows what the server has instead.
   */
  const refusedCount = ref(0)

  watch(outbox, () => localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox.value)), {
    deep: true,
  })

  function register(store: SyncedStore) {
    stores.push(store)
  }

  /** Counts the changes made here, so a refresh can tell that one was made while it loaded */
  let commits = 0

  /** Applies a change here and queues it for the server */
  function commit(change: Change) {
    commits++
    const key = keyFor(change)
    // A newer change to the same item replaces the queued one, at the end of the queue
    outbox.value = [...outbox.value.filter((q) => q.key !== key), { key, change }]
    for (const store of stores) store.apply?.(change)
    void flush()
  }

  /**
   * Makes `work` run once at a time: a call while it runs gets that same run. The slot is
   * cleared in `.finally`, which always runs later. (Clearing it inside an async body is not
   * safe: a body that ends without awaiting, like a flush of an empty outbox, clears it
   * before `??=` stores the finished promise, and every later call then does nothing.)
   */
  function single(work: () => Promise<void>): () => Promise<void> {
    let running: Promise<void> | null = null
    return () => (running ??= work().finally(() => (running = null)))
  }

  /** Sends the outbox in order; stops at the first change that can't be sent now. */
  const flush = single(async () => {
    let refused = false
    while (outbox.value.length) {
      const queued = outbox.value[0]!
      const result = await send(queued.change)

      if (result === 'retry') {
        online.value = false
        return
      }
      if (result === 'unauthorized') {
        // Let the auth store find out; App.vue then shows the login page
        void useAuthStore().check()
        return
      }
      online.value = true
      if (result === 'rejected') {
        // Invalid: sending it again won't help, so drop it and say so
        console.warn('The server refused a change', queued.change)
        refused = true
        refusedCount.value++
      } else {
        for (const store of stores) store.onStored?.(queued.change)
      }
      // Only this one: a newer change to the same item may have been queued meanwhile
      outbox.value = outbox.value.filter((q) => q !== queued)
    }
    // The refused change is still on screen: load what the server has now, rather than at
    // the next refresh. (A refresh waits for this flush to end before it loads.)
    if (refused) void refresh()
  })

  /** Sends what's waiting, then loads everything from the server. */
  const refresh = single(async () => {
    try {
      for (const store of stores) store.beforeRefresh?.()
      let before: number
      let loaded
      do {
        await flush()
        // Still changes waiting: offline (or logged out); the server can't be reached now
        if (outbox.value.length) return

        before = commits
        loaded = await Promise.all(stores.map((store) => store.load()))
        // A change made while loading may be sent (and out of the outbox) by now, yet
        // missing from what was loaded: showing that would undo it on screen. Load again.
      } while (commits !== before)

      for (const { show } of loaded) show?.()
      if (loaded.some(({ show }) => show)) online.value = true
      if (loaded.some(({ response }) => response.status === 401)) void useAuthStore().check()
    } catch {
      online.value = false
    }
  })

  /** Merges an export file into what's here: items by id; nothing is deleted */
  function mergeData(data: Persisted) {
    commit({ kind: 'import', data })
  }

  /** Forgets all data and unsent changes on this device (logging out via the menu) */
  function reset() {
    outbox.value = []
    for (const store of stores) store.reset()
  }

  return {
    outbox,
    online,
    pendingCount,
    refusedCount,
    register,
    commit,
    refresh,
    mergeData,
    reset,
  }
})

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import { exportBackup, readBackup } from '@/lib/backup'
import { polyfillClosedBy } from '@/lib/dialog'
import { useAuthStore } from '@/stores/auth'
import { useCalendarStore, type Persisted } from '@/stores/calendar'

const store = useCalendarStore()
const auth = useAuthStore()
const router = useRouter()
const triggerId = useId()
const menuId = useId()
const dialogTitleId = useId()

const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const dialog = ref<HTMLDialogElement>()

const open = ref(false)

/** Changes are waiting and the server can't be reached */
const unsynced = computed(() => store.pendingCount > 0 && !store.online)
const syncStatus = computed(() => {
  const n = store.pendingCount
  if (n === 0) return 'Alles opgeslagen'
  if (!store.online) return `Offline: ${n} ${n === 1 ? 'wijziging wacht' : 'wijzigingen wachten'}`
  return 'Bezig met opslaan…'
})
/** What the confirm dialog shows: an invalid file, or the data waiting to be merged. */
const pending = ref<Persisted | 'invalid' | null>(null)

// Native focusgroup infers menu roles and arrow keys; elsewhere we add both ourselves.
const hasFocusgroup = 'focusGroup' in HTMLElement.prototype
// Without Invoker Commands, fall back to popovertarget.
const hasInvokers = 'commandForElement' in HTMLButtonElement.prototype

let pointerOpen = false

function menuItems() {
  return [...(menu.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
}

onMounted(() => {
  if (dialog.value) polyfillClosedBy(dialog.value)
})

function onToggle(e: Event) {
  open.value = (e as ToggleEvent).newState === 'open'
  // Keyboard opens move into the menu; pointer opens leave focus on the trigger.
  if (open.value && !pointerOpen) menuItems()[0]?.focus()
  pointerOpen = false
}

function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown') return
  e.preventDefault()
  if (open.value) menuItems()[0]?.focus()
  else trigger.value?.click()
}

function onMenuKeydown(e: KeyboardEvent) {
  if (hasFocusgroup || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const list = menuItems()
  const i = list.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? list.length - 1
        : (i + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length
  list[next]?.focus()
}

// Tabbing out of the menu closes it, so focus never sits in hidden content.
function onMenuFocusout(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  // null: a click (light dismiss handles those; Safari doesn't focus clicked buttons)
  if (!to || menu.value?.contains(to) || to === trigger.value) return
  menu.value?.hidePopover()
}

async function onExport() {
  menu.value?.hidePopover()
  await exportBackup(store.snapshot())
}

function onAccount() {
  menu.value?.hidePopover()
  void router.push({ name: 'account' })
}

// App.vue moves to the login page once the user is gone
async function onLogout() {
  menu.value?.hidePopover()
  await auth.logout()
  store.reset()
}

function onImportClick() {
  menu.value?.hidePopover()
  fileInput.value?.click()
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  pending.value = (await readBackup(file)) ?? 'invalid'
  // Render the dialog's content first, so autofocus lands on its button
  await nextTick()
  dialog.value?.showModal()
}

function onDialogClose() {
  const d = dialog.value
  if (!d) return
  // '' means dismissed (Esc, tap outside) without choosing
  if (d.returnValue === 'merge' && pending.value && pending.value !== 'invalid') {
    store.mergeData(pending.value)
  }
  d.returnValue = ''
  pending.value = null
}
</script>

<template>
  <div>
    <button
      :id="triggerId"
      ref="trigger"
      type="button"
      class="relative grid size-11 place-items-center rounded-full text-2xl leading-none text-gray-600 hover:bg-gray-100 aria-expanded:bg-gray-100"
      :aria-label="unsynced ? 'Menu, niet alles opgeslagen' : 'Menu'"
      aria-haspopup="menu"
      :aria-expanded="open"
      :command="hasInvokers ? 'toggle-popover' : undefined"
      :commandfor="hasInvokers ? menuId : undefined"
      :popovertarget="hasInvokers ? undefined : menuId"
      @pointerdown="pointerOpen = !open"
      @keydown="onTriggerKeydown"
    >
      <span aria-hidden="true">⋯</span>
      <span
        v-if="unsynced"
        class="absolute top-2 right-2 size-2 rounded-full bg-amber-500"
        aria-hidden="true"
      />
    </button>
    <!-- Directly after its trigger, so browsers add no implicit aria-details -->
    <div
      :id="menuId"
      ref="menu"
      popover="auto"
      class="menu w-52 overflow-hidden rounded-xl border border-gray-200 bg-white p-0 shadow-lg"
      @toggle="onToggle"
      @keydown="onMenuKeydown"
      @focusout="onMenuFocusout"
    >
      <p class="border-b border-gray-100 px-4 py-2 text-xs text-gray-500">{{ syncStatus }}</p>
      <div
        focusgroup="menu nomemory"
        :role="hasFocusgroup ? undefined : 'menu'"
        :aria-labelledby="triggerId"
      >
        <button
          type="button"
          :role="hasFocusgroup ? undefined : 'menuitem'"
          class="block w-full px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-50"
          @click="onExport"
        >
          Exporteren
          <span class="block text-xs text-gray-500">Bewaar of deel als bestand</span>
        </button>
        <hr class="border-gray-100" />
        <button
          type="button"
          :role="hasFocusgroup ? undefined : 'menuitem'"
          class="block w-full px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-50"
          @click="onImportClick"
        >
          Importeren
          <span class="block text-xs text-gray-500">Voeg een export samen</span>
        </button>
        <hr class="border-gray-100" />
        <button
          type="button"
          :role="hasFocusgroup ? undefined : 'menuitem'"
          class="block w-full px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-50"
          @click="onAccount"
        >
          Account
          <span v-if="auth.user" class="block text-xs text-gray-500">
            Ingelogd als {{ auth.user.name }}
          </span>
        </button>
        <hr class="border-gray-100" />
        <button
          type="button"
          :role="hasFocusgroup ? undefined : 'menuitem'"
          class="block w-full px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-50"
          @click="onLogout"
        >
          Uitloggen
        </button>
      </div>
    </div>
    <input
      ref="fileInput"
      type="file"
      accept="application/json,.json"
      class="hidden"
      @change="onFile"
    />

    <dialog
      ref="dialog"
      closedby="any"
      :aria-labelledby="dialogTitleId"
      class="confirm m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl bg-white p-5 shadow-xl"
      @close="onDialogClose"
    >
      <template v-if="pending === 'invalid'">
        <h1 :id="dialogTitleId" class="mb-2 text-lg font-semibold">Ongeldig bestand</h1>
        <p class="mb-4 text-gray-600">Dit bestand is geen geldige Mano-export.</p>
        <form method="dialog" class="flex justify-end">
          <button autofocus class="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white">
            OK
          </button>
        </form>
      </template>
      <template v-else-if="pending">
        <h1 :id="dialogTitleId" class="mb-2 text-lg font-semibold">Samenvoegen?</h1>
        <p class="mb-2 text-gray-600">
          {{ Object.keys(pending.shifts).length }} shifts en {{ pending.events.length }} plannen
          samenvoegen met je huidige kalender?
        </p>
        <p class="mb-4 text-sm text-gray-500">
          Bij dezelfde dag wint de shift uit het bestand. Er wordt niets verwijderd.
        </p>
        <form method="dialog" class="flex justify-end gap-2">
          <button value="cancel" autofocus class="rounded-lg px-4 py-2 font-semibold text-gray-700">
            Annuleren
          </button>
          <button value="merge" class="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white">
            Samenvoegen
          </button>
        </form>
      </template>
    </dialog>
  </div>
</template>

<style scoped>
/* Anchored below the trigger (implicit anchor from the invoker), right-aligned, flips if needed */
.menu {
  inset: auto;
  margin: 0.25rem 0 0;
  position-area: block-end span-inline-start;
  position-try-fallbacks: flip-block;
}
@supports not (position-area: block-end) {
  .menu {
    position: fixed;
    top: calc(max(0.75rem, env(safe-area-inset-top)) + 2.75rem);
    right: 0.5rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .menu {
    opacity: 0;
    translate: 0 -0.25rem;
    transition-property: opacity, translate, display, overlay;
    transition-duration: 0.15s;
    transition-behavior: allow-discrete;
  }
  .menu:popover-open {
    opacity: 1;
    translate: 0 0;
    transition-duration: 0.1s;
    @starting-style {
      opacity: 0;
      translate: 0 -0.25rem;
    }
  }
}

.confirm::backdrop {
  background-color: rgb(0 0 0 / 0.3);
}
</style>

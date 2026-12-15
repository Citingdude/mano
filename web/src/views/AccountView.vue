<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { MIN_PASSWORD_CHARS, useAuthStore, type ChangePasswordResult } from '@/stores/auth'

const auth = useAuthStore()

const currentPassword = ref('')
const newPassword = ref('')
const repeatPassword = ref('')
const showPasswords = ref(false)
const pending = ref(false)
const error = ref('')
const success = ref('')

const currentInput = ref<HTMLInputElement>()
const newInput = ref<HTMLInputElement>()
const repeatInput = ref<HTMLInputElement>()

const TOO_SHORT = `Kies een wachtwoord van minstens ${MIN_PASSWORD_CHARS} tekens.`

const MESSAGES: Record<Exclude<ChangePasswordResult, 'ok'>, string> = {
  wrong: 'Je huidige wachtwoord klopt niet.',
  tooShort: TOO_SHORT,
  offline: 'Geen verbinding met de server. Probeer het zo opnieuw.',
  error: 'Er ging iets mis. Probeer het opnieuw.',
}

function fail(message: string, input?: HTMLInputElement) {
  error.value = message
  input?.select()
}

async function onSubmit() {
  if (pending.value) return
  error.value = ''
  success.value = ''

  // Characters, not UTF-16 units, like the server counts them
  if ([...newPassword.value].length < MIN_PASSWORD_CHARS) return fail(TOO_SHORT, newInput.value)
  if (newPassword.value !== repeatPassword.value) {
    return fail('De nieuwe wachtwoorden zijn niet hetzelfde.', repeatInput.value)
  }
  if (newPassword.value === currentPassword.value) {
    return fail('Je nieuwe wachtwoord is hetzelfde als je huidige.', newInput.value)
  }

  pending.value = true
  const result = await auth.changePassword(currentPassword.value, newPassword.value)
  pending.value = false

  if (result === 'ok') {
    currentPassword.value = ''
    newPassword.value = ''
    repeatPassword.value = ''
    showPasswords.value = false
    success.value = 'Wachtwoord gewijzigd. Je andere apparaten zijn uitgelogd.'
    return
  }
  fail(
    MESSAGES[result],
    result === 'wrong' ? currentInput.value : result === 'tooShort' ? newInput.value : undefined,
  )
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10'
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-sm flex-col pb-8">
    <header class="flex items-center gap-1 px-1 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1">
      <RouterLink
        to="/"
        class="grid size-11 place-items-center rounded-full text-3xl leading-none hover:bg-gray-100"
        aria-label="Terug naar de kalender"
      >
        <span aria-hidden="true">‹</span>
      </RouterLink>
      <h1 class="text-lg font-bold">Account</h1>
    </header>

    <main class="flex flex-col gap-8 px-6 pt-4">
      <section v-if="auth.user" aria-labelledby="profile-title">
        <h2 id="profile-title" class="sr-only">Profiel</h2>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-sm text-gray-500">Naam</dt>
          <dd class="font-semibold">{{ auth.user.name }}</dd>
          <dt class="text-sm text-gray-500">Gebruikersnaam</dt>
          <dd class="font-semibold">{{ auth.user.id }}</dd>
        </dl>
      </section>

      <section aria-labelledby="password-title">
        <h2 id="password-title" class="mb-1 text-lg font-semibold">Wachtwoord wijzigen</h2>
        <p class="mb-4 text-sm text-gray-600">
          Je blijft hier ingelogd. Op je andere apparaten moet je opnieuw inloggen.
        </p>

        <form class="flex flex-col gap-4" @submit.prevent="onSubmit">
          <!-- Tells password managers which account the new password is for -->
          <input
            type="text"
            name="username"
            autocomplete="username"
            :value="auth.user?.id"
            readonly
            hidden
          />

          <div class="flex flex-col gap-1.5">
            <label for="current-password" class="text-sm font-semibold text-gray-700">
              Huidig wachtwoord
            </label>
            <input
              id="current-password"
              ref="currentInput"
              v-model="currentPassword"
              name="current-password"
              :type="showPasswords ? 'text' : 'password'"
              autocomplete="current-password"
              enterkeyhint="next"
              required
              :class="inputClass"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="new-password" class="text-sm font-semibold text-gray-700">
              Nieuw wachtwoord
            </label>
            <input
              id="new-password"
              ref="newInput"
              v-model="newPassword"
              name="new-password"
              :type="showPasswords ? 'text' : 'password'"
              autocomplete="new-password"
              enterkeyhint="next"
              required
              aria-describedby="new-password-hint"
              :class="inputClass"
            />
            <p id="new-password-hint" class="text-xs text-gray-500">
              Minstens {{ MIN_PASSWORD_CHARS }} tekens.
            </p>
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="repeat-password" class="text-sm font-semibold text-gray-700">
              Herhaal nieuw wachtwoord
            </label>
            <input
              id="repeat-password"
              ref="repeatInput"
              v-model="repeatPassword"
              name="repeat-password"
              :type="showPasswords ? 'text' : 'password'"
              autocomplete="new-password"
              enterkeyhint="done"
              required
              :class="inputClass"
            />
          </div>

          <label class="flex items-center gap-2 text-sm text-gray-700">
            <input v-model="showPasswords" type="checkbox" class="size-4 accent-gray-900" />
            Wachtwoorden tonen
          </label>

          <!-- Always in the page, so screen readers announce the messages when they appear -->
          <div class="min-h-6 text-sm font-medium">
            <p role="alert" class="text-red-700">{{ error }}</p>
            <p role="status" class="text-green-700">{{ success }}</p>
          </div>

          <button
            type="submit"
            :disabled="pending"
            class="rounded-lg bg-gray-900 px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            {{ pending ? 'Bezig met opslaan…' : 'Wachtwoord wijzigen' }}
          </button>
        </form>
      </section>
    </main>
  </div>
</template>

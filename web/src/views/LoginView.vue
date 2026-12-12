<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { redirectTarget } from '@/router'
import { useAuthStore, type LoginResult } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const pending = ref(false)
const error = ref('')
const passwordInput = ref<HTMLInputElement>()

const MESSAGES: Record<Exclude<LoginResult, 'ok'>, string> = {
  invalid: 'Verkeerde gebruikersnaam of wachtwoord.',
  offline: 'Geen verbinding met de server. Probeer het zo opnieuw.',
  error: 'Er ging iets mis. Probeer het opnieuw.',
}

async function onSubmit() {
  if (pending.value) return
  pending.value = true
  error.value = ''

  const result = await auth.login(username.value, password.value)
  pending.value = false

  if (result === 'ok') {
    await router.replace(redirectTarget(route.query.redirect))
    return
  }
  error.value = MESSAGES[result]
  // A wrong password is the likely mistake: ready to type it again
  if (result === 'invalid') passwordInput.value?.select()
}
</script>

<template>
  <!-- Near the top, not centered, so the phone keyboard doesn't cover the button -->
  <main
    class="mx-auto flex min-h-dvh max-w-sm flex-col px-6 pt-[max(12dvh,env(safe-area-inset-top))] pb-8"
  >
    <div class="mb-8 flex flex-col items-center gap-3 text-center">
      <img src="/icon.svg" alt="" class="size-16" />
      <h1 class="text-2xl font-bold">Mano</h1>
      <p class="text-gray-600">Log in om jullie kalender te zien.</p>
    </div>

    <form class="flex flex-col gap-4" @submit.prevent="onSubmit">
      <div class="flex flex-col gap-1.5">
        <label for="username" class="text-sm font-semibold text-gray-700">Gebruikersnaam</label>
        <!-- Stable id/name and autocomplete let password managers save and fill it.
             text-base (16px): smaller text makes iOS zoom in on focus. -->
        <input
          id="username"
          v-model="username"
          name="username"
          type="text"
          autocomplete="username"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="next"
          required
          class="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="current-password" class="text-sm font-semibold text-gray-700">
          Wachtwoord
        </label>
        <div class="relative">
          <input
            id="current-password"
            ref="passwordInput"
            v-model="password"
            name="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            enterkeyhint="go"
            required
            class="w-full pr-12 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
          />
          <button
            type="button"
            class="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg text-gray-500 hover:text-gray-900"
            aria-label="Wachtwoord tonen"
            :aria-pressed="showPassword"
            @click="showPassword = !showPassword"
          >
            <svg
              viewBox="0 0 24 24"
              class="size-5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              <path v-if="showPassword" d="m3 3 18 18" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Always in the page, so screen readers announce the message when it appears -->
      <p role="alert" class="min-h-6 text-sm font-medium text-red-700">{{ error }}</p>

      <button
        type="submit"
        :disabled="pending"
        class="rounded-lg bg-gray-900 px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {{ pending ? 'Bezig met inloggen…' : 'Inloggen' }}
      </button>
    </form>
  </main>
</template>

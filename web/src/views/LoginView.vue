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
/** The last failed outcome: 'invalid' marks both fields, since either could be wrong */
const result = ref<LoginResult | null>(null)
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

  const outcome = await auth.login(username.value, password.value)
  pending.value = false
  result.value = outcome

  if (outcome === 'ok') {
    await router.replace(redirectTarget(route.query.redirect))
    return
  }
  error.value = MESSAGES[outcome]
  // A wrong password is the likely mistake: ready to type it again
  if (outcome === 'invalid') passwordInput.value?.select()
}
</script>

<template>
  <!-- Near the top, not centered, so the phone keyboard doesn't cover the button -->
  <div class="min-h-dvh bg-canvas">
    <main class="mx-auto flex max-w-sm flex-col px-4 pt-[max(12dvh,env(safe-area-inset-top))] pb-8">
      <div class="mb-8 flex flex-col items-center gap-3 text-center">
        <img src="/icon.svg" alt="" class="size-20 rounded-[22%] shadow-lg" />
        <h1 class="mt-2 text-[2.125rem] leading-tight font-bold tracking-tight">Mano</h1>
        <p class="text-secondary">Log in om jullie kalender te zien.</p>
      </div>

      <form class="flex flex-col" @submit.prevent="onSubmit">
        <div class="overflow-hidden rounded-xl bg-white">
          <!-- Each row is the label: tapping anywhere in it focuses the field -->
          <label for="username" class="row block cursor-text px-4 pt-2 pb-1">
            <span class="block text-[13px] text-secondary">Gebruikersnaam</span>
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
              placeholder="Vereist"
              required
              :aria-invalid="!!error && result === 'invalid' ? true : undefined"
              :aria-describedby="error ? 'login-error' : undefined"
              class="block w-full bg-transparent py-1 text-base outline-none placeholder:text-gray-400"
            />
          </label>

          <div class="ml-4 flex items-end border-t border-separator">
            <label for="current-password" class="row block min-w-0 flex-1 cursor-text pt-2 pb-1">
              <span class="block text-[13px] text-secondary">Wachtwoord</span>
              <input
                id="current-password"
                ref="passwordInput"
                v-model="password"
                name="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                enterkeyhint="go"
                placeholder="Vereist"
                required
                :aria-invalid="!!error && result === 'invalid' ? true : undefined"
                :aria-describedby="error ? 'login-error' : undefined"
                class="block w-full bg-transparent py-1 text-base outline-none placeholder:text-gray-400"
              />
            </label>
            <button
              type="button"
              class="grid size-12 shrink-0 place-items-center self-center text-secondary hover:text-black"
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
        <p id="login-error" role="alert" class="min-h-6 px-4 pt-3 text-sm font-medium text-danger">
          {{ error }}
        </p>

        <button
          type="submit"
          :disabled="pending"
          class="mt-2 min-h-12 rounded-full bg-black px-4 font-semibold text-white disabled:opacity-60"
        >
          {{ pending ? 'Bezig met inloggen…' : 'Inloggen' }}
        </button>
      </form>
    </main>
  </div>
</template>

<style scoped>
/* Fields marked by a failed login: their labels turn red */
.row:has(input[aria-invalid='true']) > span {
  color: var(--color-danger);
}
</style>

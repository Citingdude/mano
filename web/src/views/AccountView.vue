<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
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

type Field = 'current' | 'new' | 'repeat'
/** The field the last error is about: marked invalid and pointed at the message */
const invalid = ref<Field | null>(null)
const inputs = { current: currentInput, new: newInput, repeat: repeatInput }

const TOO_SHORT = `Kies een wachtwoord van minstens ${MIN_PASSWORD_CHARS} tekens.`

const MESSAGES: Record<Exclude<ChangePasswordResult, 'ok'>, string> = {
  wrong: 'Je huidige wachtwoord klopt niet.',
  tooShort: TOO_SHORT,
  offline: 'Geen verbinding met de server. Probeer het zo opnieuw.',
  error: 'Er ging iets mis. Probeer het opnieuw.',
}

function fail(message: string, field?: Field) {
  error.value = message
  invalid.value = field ?? null
  if (field) inputs[field].value?.select()
}

/**
 * Fields left with an invalid value (empty, too short), like :user-invalid: set when the
 * user leaves the field, then kept up to date while they type. Done here, not in CSS,
 * because :has(:user-invalid) freezes Safari on iOS.
 */
const userInvalid = reactive<Record<Field, boolean>>({ current: false, new: false, repeat: false })

function left(field: Field) {
  userInvalid[field] = !inputs[field].value?.validity.valid
}

/** Typing in the field an error was about clears its invalid state */
function edited(field: Field) {
  if (invalid.value === field) invalid.value = null
  if (userInvalid[field]) left(field)
}

const isInvalid = (field: Field) => invalid.value === field || userInvalid[field] || undefined

async function onSubmit() {
  if (pending.value) return
  error.value = ''
  success.value = ''
  invalid.value = null

  // Characters, not UTF-16 units, like the server counts them
  if ([...newPassword.value].length < MIN_PASSWORD_CHARS) return fail(TOO_SHORT, 'new')
  if (newPassword.value !== repeatPassword.value) {
    return fail('De nieuwe wachtwoorden zijn niet hetzelfde.', 'repeat')
  }
  if (newPassword.value === currentPassword.value) {
    return fail('Je nieuwe wachtwoord is hetzelfde als je huidige.', 'new')
  }

  pending.value = true
  const result = await auth.changePassword(currentPassword.value, newPassword.value)
  pending.value = false

  if (result === 'ok') {
    currentPassword.value = ''
    newPassword.value = ''
    repeatPassword.value = ''
    showPasswords.value = false
    Object.assign(userInvalid, { current: false, new: false, repeat: false })
    success.value = 'Wachtwoord gewijzigd. Je andere apparaten zijn uitgelogd.'
    return
  }
  fail(MESSAGES[result], result === 'wrong' ? 'current' : result === 'tooShort' ? 'new' : undefined)
}

const inputClass =
  'block w-full bg-transparent py-1 text-base outline-none placeholder:text-gray-400'
/** The error message's id, for the field it is about */
const describedBy = (field: Field, hint?: string) =>
  [hint, invalid.value === field && error.value ? 'password-error' : undefined]
    .filter(Boolean)
    .join(' ') || undefined
</script>

<template>
  <div class="min-h-dvh bg-canvas">
    <div class="mx-auto flex max-w-md flex-col px-4 pb-10">
      <header class="pt-[max(0.5rem,env(safe-area-inset-top))]">
        <RouterLink
          to="/"
          class="glass inline-flex min-h-11 items-center gap-0.5 rounded-full pr-4 pl-2 font-semibold"
          aria-label="Terug naar de kalender"
        >
          <AppIcon name="chevron-left" class="size-5" />
          <span aria-hidden="true">Kalender</span>
        </RouterLink>
        <h1 class="mt-3 mb-5 px-1 text-[2.125rem] leading-tight font-bold tracking-tight">
          Account
        </h1>
      </header>

      <main class="flex flex-col gap-7">
        <section v-if="auth.user" aria-labelledby="profile-title">
          <h2 id="profile-title" class="mb-1.5 px-4 text-[13px] text-secondary uppercase">
            Profiel
          </h2>
          <dl class="overflow-hidden rounded-xl bg-white">
            <div class="flex min-h-11 items-center justify-between gap-4 px-4">
              <dt>Naam</dt>
              <dd class="truncate text-secondary">{{ auth.user.name }}</dd>
            </div>
            <div
              class="ml-4 flex min-h-11 items-center justify-between gap-4 border-t border-separator pr-4"
            >
              <dt>Gebruikersnaam</dt>
              <dd class="truncate text-secondary">{{ auth.user.id }}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="password-title">
          <h2 id="password-title" class="mb-1.5 px-4 text-[13px] text-secondary uppercase">
            Wachtwoord wijzigen
          </h2>

          <form class="flex flex-col" @submit.prevent="onSubmit">
            <!-- Tells password managers which account the new password is for -->
            <input
              type="text"
              name="username"
              autocomplete="username"
              :value="auth.user?.id"
              readonly
              hidden
            />

            <div class="overflow-hidden rounded-xl bg-white">
              <!-- Each row is the label: tapping anywhere in it focuses the field -->
              <label for="current-password" class="row block cursor-text px-4 pt-2 pb-1">
                <span class="block text-[13px] text-secondary">Huidig wachtwoord</span>
                <input
                  id="current-password"
                  ref="currentInput"
                  v-model="currentPassword"
                  name="current-password"
                  :type="showPasswords ? 'text' : 'password'"
                  autocomplete="current-password"
                  enterkeyhint="next"
                  placeholder="Vereist"
                  required
                  :aria-invalid="isInvalid('current')"
                  :aria-describedby="describedBy('current')"
                  :class="inputClass"
                  @input="edited('current')"
                  @blur="left('current')"
                />
              </label>

              <label
                for="new-password"
                class="row ml-4 block cursor-text border-t border-separator pt-2 pr-4 pb-1"
              >
                <span class="block text-[13px] text-secondary">Nieuw wachtwoord</span>
                <input
                  id="new-password"
                  ref="newInput"
                  v-model="newPassword"
                  name="new-password"
                  :type="showPasswords ? 'text' : 'password'"
                  autocomplete="new-password"
                  enterkeyhint="next"
                  :placeholder="`Minstens ${MIN_PASSWORD_CHARS} tekens`"
                  :minlength="MIN_PASSWORD_CHARS"
                  required
                  :aria-invalid="isInvalid('new')"
                  :aria-describedby="describedBy('new', 'new-password-hint')"
                  :class="inputClass"
                  @input="edited('new')"
                  @blur="left('new')"
                />
              </label>

              <label
                for="repeat-password"
                class="row ml-4 block cursor-text border-t border-separator pt-2 pr-4 pb-1"
              >
                <span class="block text-[13px] text-secondary">Herhaal nieuw wachtwoord</span>
                <input
                  id="repeat-password"
                  ref="repeatInput"
                  v-model="repeatPassword"
                  name="repeat-password"
                  :type="showPasswords ? 'text' : 'password'"
                  autocomplete="new-password"
                  enterkeyhint="done"
                  placeholder="Nog een keer"
                  required
                  :aria-invalid="isInvalid('repeat')"
                  :aria-describedby="describedBy('repeat')"
                  :class="inputClass"
                  @input="edited('repeat')"
                  @blur="left('repeat')"
                />
              </label>

              <label
                class="ml-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 border-t border-separator pr-4"
              >
                Wachtwoorden tonen
                <input v-model="showPasswords" type="checkbox" class="switch" />
              </label>
            </div>
            <!-- The rule stays visible below the fields, not only as a placeholder -->
            <p id="new-password-hint" class="mt-1.5 px-4 text-[13px] text-secondary">
              Je nieuwe wachtwoord heeft minstens {{ MIN_PASSWORD_CHARS }} tekens.
            </p>
            <p class="mt-1 px-4 text-[13px] text-secondary">
              Je blijft hier ingelogd; op je andere apparaten moet je opnieuw inloggen.
            </p>

            <!-- Always in the page, so screen readers announce the messages when they appear -->
            <div class="min-h-6 px-4 pt-3 text-sm font-medium">
              <p id="password-error" role="alert" class="text-danger">{{ error }}</p>
              <p role="status" class="text-green-700">{{ success }}</p>
            </div>

            <button
              type="submit"
              :disabled="pending"
              class="mt-2 min-h-12 rounded-full bg-black px-4 font-semibold text-white disabled:opacity-60"
            >
              {{ pending ? 'Bezig met opslaan…' : 'Wachtwoord wijzigen' }}
            </button>
          </form>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
/* A field with a problem: its label turns red. After the user leaves it with an invalid
   value (not while still typing), or when an error names it. */
.row:has(input[aria-invalid='true']) > span {
  color: var(--color-danger);
}

/* An iOS switch, on a native checkbox */
.switch {
  appearance: none;
  position: relative;
  flex-shrink: 0;
  width: 3.1rem;
  height: 1.9rem;
  border-radius: 999px;
  background-color: rgb(120 120 128 / 0.16);
  cursor: pointer;
  transition: background-color 0.2s ease-out;
}
.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(1.9rem - 4px);
  aspect-ratio: 1;
  border-radius: 999px;
  background-color: white;
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.15);
  transition: translate 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.switch:checked {
  background-color: #34c759;
}
.switch:checked::after {
  translate: 1.2rem 0;
}
.switch:focus-visible {
  outline: 2px solid black;
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .switch,
  .switch::after {
    transition: none;
  }
}
</style>

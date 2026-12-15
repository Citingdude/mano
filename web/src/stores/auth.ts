import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, type Schema } from '@/api/client'

export type User = Schema<'User'>

export type LoginResult = 'ok' | 'invalid' | 'offline' | 'error'

/** `wrong`: the current password; `tooShort`: the new one */
export type ChangePasswordResult = 'ok' | 'wrong' | 'tooShort' | 'offline' | 'error'

/** The shortest password the server accepts (MIN_PASSWORD_CHARS in api/src/users/users.ts) */
export const MIN_PASSWORD_CHARS = 8

/** The last known user, so the installed app still opens offline */
const STORAGE_KEY = 'mano:user'

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function saveUser(user: User | null) {
  if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  else localStorage.removeItem(STORAGE_KEY)
}

export const useAuthStore = defineStore('auth', () => {
  /** Who is logged in; null when nobody is (or the session ran out) */
  const user = ref<User | null>(loadUser())

  function setUser(next: User | null) {
    user.value = next
    saveUser(next)
  }

  let checking: Promise<void> | null = null

  /**
   * Asks the server who is logged in, which also extends the session. Without a
   * connection the last known user stays, so the app works offline.
   */
  function check(): Promise<void> {
    checking ??= (async () => {
      try {
        const { data, response } = await api.GET('/api/auth/me')
        if (data) setUser(data)
        else if (response.status === 401) setUser(null)
      } catch {
        // Offline or server unreachable: keep what we had
      } finally {
        checking = null
      }
    })()
    return checking
  }

  let checked = false

  /**
   * For the router guard, before the first page. With a remembered user it doesn't wait:
   * the app opens right away and the check runs in the background (App.vue sends you to
   * the login page if the session turns out to be gone).
   */
  async function ready() {
    if (checked) return
    checked = true
    if (user.value) void check()
    else await check()
  }

  async function login(username: string, password: string): Promise<LoginResult> {
    try {
      const { data, response } = await api.POST('/api/auth/login', {
        body: { username, password },
      })
      if (data) {
        setUser(data)
        return 'ok'
      }
      return response.status === 401 ? 'invalid' : 'error'
    } catch {
      return 'offline'
    }
  }

  /** Changes the password. Other devices are logged out; this one stays logged in. */
  async function changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<ChangePasswordResult> {
    try {
      const { response } = await api.PUT('/api/auth/password', {
        body: { currentPassword, newPassword },
      })
      if (response.ok) return 'ok'
      if (response.status === 403) return 'wrong'
      if (response.status === 400) return 'tooShort'
      // The session ran out meanwhile: App.vue sends you to the login page
      if (response.status === 401) setUser(null)
      return 'error'
    } catch {
      return 'offline'
    }
  }

  async function logout() {
    try {
      await api.POST('/api/auth/logout')
    } catch {
      // Offline: forget the user here anyway. The session runs out on its own.
    }
    setUser(null)
  }

  return { user, check, ready, login, changePassword, logout }
})

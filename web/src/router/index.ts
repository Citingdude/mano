import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Reachable without logging in. Every other route needs a login. */
    public?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/account', name: 'account', component: () => import('../views/AccountView.vue') },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { public: true },
    },
  ],
})

/** Where to go after logging in: the page that sent you to the login, if it's ours */
export function redirectTarget(query: unknown): string {
  return typeof query === 'string' && query.startsWith('/') && !query.startsWith('//') ? query : '/'
}

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.ready()

  if (to.name === 'login' && auth.user) return redirectTarget(to.query.redirect)
  if (!to.meta.public && !auth.user) {
    return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
  }
})

export default router

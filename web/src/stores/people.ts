import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api, type Schema } from '@/api/client'
import { toPerson, type Person } from '@/lib/people'
import { arrayOf, read } from '@/lib/storage'
import { useSyncStore } from './sync'

/** The people as last loaded, so the app opens offline */
const PEOPLE_KEY = 'mano:people'

/** Who plans and tasks can be for */
export const usePeopleStore = defineStore('people', () => {
  const loaded = ref(read(PEOPLE_KEY, (d) => arrayOf<Schema<'Person'>>(d)) ?? [])
  const people = computed<Person[]>(() => loaded.value.map(toPerson))
  watch(loaded, () => localStorage.setItem(PEOPLE_KEY, JSON.stringify(loaded.value)))

  useSyncStore().register({
    async load() {
      const { data, response } = await api.GET('/api/people')
      return { response, show: data && (() => (loaded.value = data)) }
    },
    reset: () => (loaded.value = []),
  })

  /** The person something is for; undefined when it's shared (or for someone not loaded yet) */
  function personById(id: string | undefined): Person | undefined {
    return id ? people.value.find((p) => p.id === id) : undefined
  }

  return { people, personById }
})

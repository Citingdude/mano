<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import DataMenu from '@/components/DataMenu.vue'
import TaskRow from '@/components/TaskRow.vue'
import TaskSheet from '@/components/TaskSheet.vue'
import ToastArea from '@/components/ToastArea.vue'
import UndoToast from '@/components/UndoToast.vue'
import { doneTasks, groupTasks } from '@/lib/tasks'
import { today } from '@/lib/today'
import type { Task } from '@/lib/types'
import { useTasksStore } from '@/stores/tasks'

const store = useTasksStore()
const groups = computed(() => groupTasks(store.tasks, today.value))
const done = computed(() => doneTasks(store.tasks))

/** The open sheet, if any: a new task, or one to edit */
const sheet = ref<{ task?: Task } | null>(null)

/** The banner at the top, for a few seconds: a task just finished or deleted, to undo */
const notice = ref<{ kind: 'done' | 'removed'; task: Task; key: number } | null>(null)
let noticeRun = 0

function show(kind: 'done' | 'removed', task: Task) {
  notice.value = { kind, task, key: ++noticeRun }
}

function toggle(task: Task) {
  const finish = task.doneAt === undefined
  store.setDone(task.id, finish)
  if (finish) show('done', task)
  else if (notice.value?.task.id === task.id) notice.value = null
}

function undo() {
  const n = notice.value
  if (n?.kind === 'done') store.setDone(n.task.id, false)
  else if (n) store.restoreTask(n.task)
  notice.value = null
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col bg-canvas">
    <header
      class="mx-auto w-full max-w-3xl px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4"
    >
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <h1 class="col-start-2 text-center text-lg leading-tight font-bold tracking-tight">
          Taken
        </h1>
        <div class="glass flex items-center justify-self-end rounded-full p-0.5">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            aria-label="Taak toevoegen"
            @click="sheet = {}"
          >
            <AppIcon name="plus" class="size-5" />
          </button>
          <DataMenu />
        </div>
      </div>
    </header>

    <main class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div
        class="mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-2 pb-[calc(var(--tab-bar-space)+1.5rem)]"
      >
        <section v-for="group in groups" :key="group.id" :aria-labelledby="`tasks-${group.id}`">
          <h2
            :id="`tasks-${group.id}`"
            class="mb-1.5 px-4 text-[13px] uppercase"
            :class="group.id === 'late' ? 'font-semibold text-red-700' : 'text-secondary'"
          >
            {{ group.label }}
          </h2>
          <ul class="overflow-hidden rounded-xl bg-white" role="list">
            <TaskRow
              v-for="task in group.tasks"
              :key="task.id"
              :task="task"
              @toggle="toggle(task)"
              @edit="sheet = { task }"
            />
          </ul>
        </section>

        <div v-if="!groups.length" class="px-4 pt-16 pb-6 text-center text-balance">
          <p class="text-lg font-semibold">
            {{ done.length ? 'Alles is gedaan' : 'Nog geen taken' }}
          </p>
          <p class="mt-1 mb-5 text-secondary">
            Voeg iets toe om te doen, voor jezelf of voor jullie samen.
          </p>
          <button
            type="button"
            class="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-black pr-5 pl-4 font-semibold text-white active:bg-gray-800"
            @click="sheet = {}"
          >
            <AppIcon name="plus" class="size-5" />
            Taak toevoegen
          </button>
        </div>

        <details v-if="done.length" class="done">
          <summary
            class="flex min-h-11 cursor-pointer items-center gap-1.5 px-4 text-[13px] text-secondary uppercase"
          >
            <AppIcon name="chevron-right" class="chevron size-3.5" />
            Afgewerkt ({{ done.length }})
          </summary>
          <ul class="overflow-hidden rounded-xl bg-white" role="list">
            <TaskRow
              v-for="task in done"
              :key="task.id"
              :task="task"
              @toggle="toggle(task)"
              @edit="sheet = { task }"
            />
          </ul>
        </details>
      </div>
    </main>

    <ToastArea>
      <UndoToast
        v-if="notice"
        :key="notice.key"
        :title="notice.kind === 'done' ? 'Taak afgewerkt' : 'Taak verwijderd'"
        :detail="notice.task.title"
        :tone="notice.kind === 'done' ? 'done' : 'delete'"
        @undo="undo"
        @dismiss="notice = null"
      />
    </ToastArea>

    <TaskSheet
      v-if="sheet"
      :key="sheet.task?.id ?? 'new'"
      :task="sheet.task"
      @removed="(task) => show('removed', task)"
      @close="sheet = null"
    />
  </div>
</template>

<style scoped>
summary {
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
.done[open] .chevron {
  rotate: 90deg;
}
</style>

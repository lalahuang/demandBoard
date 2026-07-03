<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../../stores/workbench'
import { demandStatusLabel, demandTone, nextStatus, statusClass } from '../workbenchHelpers'

const store = useWorkbenchStore()
const { roadmapColumns } = storeToRefs(store)
</script>

<template>
  <div class="kanban-board">
    <section v-for="column in roadmapColumns" :key="column.status" class="kanban-column">
      <header>
        <strong>{{ column.title }}</strong>
        <span>{{ column.demands.length }}</span>
      </header>
      <article v-for="demand in column.demands" :key="demand.id" class="kanban-card">
        <strong>{{ demand.title }}</strong>
        <span>{{ demand.priority }} / {{ demand.roadmapVersion ?? '未排期' }}</span>
        <div>
          <small :class="statusClass(demandTone(demand.status))">{{ demandStatusLabel(demand.status) }}</small>
          <button class="mini-button" type="button" @click="store.moveDemand(demand, nextStatus(demand))">推进</button>
        </div>
      </article>
    </section>
  </div>
</template>

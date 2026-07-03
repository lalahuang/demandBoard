<script setup lang="ts">
import { IconBell, IconSearch } from '@tabler/icons-vue'
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import { statusClass } from './workbenchHelpers'

const store = useWorkbenchStore()
const { searchQuery, topStats } = storeToRefs(store)
</script>

<template>
  <header class="topbar">
    <div class="topbar-title">
      <button class="icon-button" type="button" aria-label="搜索">
        <IconSearch :size="18" stroke-width="1.7" />
      </button>
      <div>
        <span>全文检索</span>
        <input
          v-model="searchQuery"
          class="search-input"
          placeholder="搜索证据、需求、日志"
          @keyup.enter="store.runSearch()"
        />
      </div>
    </div>

    <div class="top-stats">
      <div v-for="stat in topStats" :key="stat.label" class="top-stat">
        <span>{{ stat.label }}</span>
        <strong :class="statusClass(stat.tone)">{{ stat.value }}</strong>
      </div>
    </div>

    <button class="icon-button" type="button" aria-label="通知">
      <IconBell :size="18" stroke-width="1.7" />
    </button>
  </header>
</template>

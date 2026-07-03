<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../stores/workbench'
import { demandStatusLabel } from './workbenchHelpers'

const store = useWorkbenchStore()
const { searchResults } = storeToRefs(store)
</script>

<template>
  <section v-if="searchResults" class="search-results">
    <div class="section-title">
      <h2>全文检索结果</h2>
      <button class="text-button" type="button" @click="searchResults = null">关闭</button>
    </div>
    <div class="result-grid">
      <article v-for="demand in searchResults.demands" :key="demand.id" class="analysis-card">
        <strong>{{ demand.title }}</strong>
        <span>{{ demandStatusLabel(demand.status) }} / {{ demand.priority }}</span>
        <p>{{ demand.problem }}</p>
      </article>
      <article v-for="item in searchResults.rawItems" :key="item.id" class="analysis-card">
        <strong>{{ item.title }}</strong>
        <span>{{ item.platform }} / {{ item.author }}</span>
        <p>{{ item.body }}</p>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useWorkbenchStore } from '../../stores/workbench'

const store = useWorkbenchStore()
const { rawItems } = storeToRefs(store)
</script>

<template>
  <div class="section-title">
    <h2>原始证据入池</h2>
    <div>
      <button class="text-button" type="button" @click="store.createClusterFromTopDemands()">合并相似</button>
      <button class="text-button" type="button" @click="store.splitFirstCluster()">拆分聚类</button>
    </div>
  </div>
  <div class="evidence-list">
    <article v-for="item in rawItems" :key="item.id" class="evidence-item">
      <div>
        <strong>{{ item.title }}</strong>
        <span>{{ item.platform }} / {{ item.author }} / 热度 {{ item.heatScore }}</span>
      </div>
      <button v-if="!item.linkedDemandId" class="mini-button" type="button" @click="store.createDemandFromRaw(item)">转需求</button>
      <small v-else class="tone-ok">已入池</small>
    </article>
  </div>
</template>

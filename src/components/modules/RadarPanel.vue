<script setup lang="ts">
import { storeToRefs } from 'pinia'
import type { Platform } from '../../shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { listValue, parseList, platformOptions, sourceStatusLabel, sourceStatusText } from '../workbenchHelpers'

type ListField = 'keywords' | 'excludeKeywords' | 'repositories' | 'creators' | 'topics' | 'rssUrls' | 'webQueries'

const store = useWorkbenchStore()
const { sourceDraft, sources } = storeToRefs(store)

const updateDraftList = (field: ListField, event: Event) => {
  sourceDraft.value[field] = parseList((event.target as HTMLInputElement).value)
}

const togglePlatform = (platform: Platform) => {
  const current = new Set(sourceDraft.value.platforms)
  if (current.has(platform)) current.delete(platform)
  else current.add(platform)
  sourceDraft.value.platforms = [...current]
}
</script>

<template>
  <div class="section-title">
    <h2>规则编辑器</h2>
    <button class="text-button" type="button" @click="store.createSource()">保存规则</button>
  </div>
  <div class="field-grid">
    <label class="field-block">
      <span>名称</span>
      <input v-model="sourceDraft.name" />
    </label>
    <label class="field-block">
      <span>关键词</span>
      <input :value="listValue(sourceDraft.keywords)" @change="updateDraftList('keywords', $event)" />
    </label>
    <label class="field-block">
      <span>排除词</span>
      <input :value="listValue(sourceDraft.excludeKeywords)" @change="updateDraftList('excludeKeywords', $event)" />
    </label>
    <label class="field-block">
      <span>仓库地址</span>
      <input :value="listValue(sourceDraft.repositories)" @change="updateDraftList('repositories', $event)" />
    </label>
    <label class="field-block">
      <span>话题</span>
      <input :value="listValue(sourceDraft.topics)" @change="updateDraftList('topics', $event)" />
    </label>
    <label class="field-block">
      <span>RSS 源</span>
      <input :value="listValue(sourceDraft.rssUrls)" @change="updateDraftList('rssUrls', $event)" />
    </label>
    <label class="field-block">
      <span>网页搜索</span>
      <input :value="listValue(sourceDraft.webQueries)" @change="updateDraftList('webQueries', $event)" />
    </label>
    <label class="field-block">
      <span>频率(分钟)</span>
      <input v-model.number="sourceDraft.frequencyMinutes" type="number" min="5" />
    </label>
  </div>
  <div class="platform-picker">
    <button
      v-for="platform in platformOptions"
      :key="platform.value"
      class="mini-button"
      :class="{ active: sourceDraft.platforms.includes(platform.value) }"
      type="button"
      @click="togglePlatform(platform.value)"
    >
      {{ platform.label }}
    </button>
  </div>
  <div class="data-table stacked-table">
    <div v-for="source in sources" :key="source.id" class="table-row source-row">
      <strong>{{ source.name }}</strong>
      <span>{{ source.platforms.join('、') }}</span>
      <span :class="source.status === 'enabled' ? 'tone-ok' : 'tone-warn'">{{ sourceStatusText(source.status) }}</span>
      <span>{{ source.frequencyMinutes }}m</span>
      <button class="mini-button" type="button" @click="store.updateSourceStatus(source)">{{ sourceStatusLabel(source) }}</button>
    </div>
  </div>
</template>

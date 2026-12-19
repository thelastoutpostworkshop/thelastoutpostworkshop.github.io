<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { LayoutGrid, Search, SearchX, X } from '@lucide/vue'
import ToolCard from './ToolCard.vue'
import { categories, tools, type Category } from '../tools'

const props = defineProps<{ active: boolean }>()
const search = ref<HTMLInputElement>()
const query = ref('')
const filter = ref<Category | 'all'>('all')

const results = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/)
  return tools.filter(tool => {
    if (filter.value !== 'all' && filter.value !== tool.category) return false
    const text = [tool.title, tool.description, tool.label, categories[tool.category].label].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })
})

function clearSearch() {
  query.value = ''
  search.value?.focus()
}

function focusSearch(event: KeyboardEvent) {
  if (!props.active || event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
      event.target === search.value) return
  event.preventDefault()
  search.value?.focus()
}

onMounted(() => window.addEventListener('keydown', focusSearch))
onUnmounted(() => window.removeEventListener('keydown', focusSearch))
</script>

<template>
  <section aria-labelledby="tools-heading">
    <header class="page-heading">
      <h1 id="tools-heading">Maker Tools</h1>
      <p>Tools and tutorials for ESP32, Arduino, and embedded projects.</p>
    </header>
    <div class="tools-toolbar">
      <div class="categories flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <button type="button" :aria-pressed="filter === 'all'" @click="filter = 'all'">
          <LayoutGrid :size="16" aria-hidden="true" />All tools
        </button>
        <button v-for="(category, key) in categories" :key="key" type="button"
          :aria-pressed="filter === key" @click="filter = key">
          <component :is="category.icon" :size="16" aria-hidden="true" />{{ category.name }}
        </button>
      </div>
      <div class="search-box">
        <Search :size="18" aria-hidden="true" />
        <input ref="search" v-model="query" type="search" placeholder="Search tools…" aria-label="Search tools"
          aria-keyshortcuts="/" @keydown.esc="clearSearch" />
        <button v-if="query" class="icon-button" type="button" aria-label="Clear search" @click="clearSearch">
          <X :size="17" aria-hidden="true" />
        </button>
        <kbd v-else aria-hidden="true">/</kbd>
      </div>
    </div>

    <p class="sr-only" role="status">{{ results.length }} {{ results.length === 1 ? 'result' : 'results' }}</p>
    <div v-if="results.length" class="tool-grid grid gap-5">
      <ToolCard v-for="tool in results" :key="tool.image" :tool="tool" />
    </div>
    <div v-else class="panel flex flex-col items-center gap-3 px-4 py-14 text-center">
      <SearchX class="accent" :size="32" aria-hidden="true" />
      <h2>No matching tools</h2>
      <p>Try another search or choose a different category.</p>
      <button class="button primary mt-2" type="button" @click="filter = 'all'; clearSearch()">Show all tools</button>
    </div>
  </section>
</template>

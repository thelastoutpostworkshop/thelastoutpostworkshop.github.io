<script setup lang="ts">
import { ArrowUpRight, CirclePlay } from '@lucide/vue'
import BrandIcon from './BrandIcon.vue'
import { categories, github, type Tool } from '../tools'

defineProps<{ tool: Tool }>()
</script>

<template>
  <article class="tool-card panel flex min-w-0 flex-col overflow-hidden">
    <a class="tool-preview" :href="tool.tutorial" target="_blank" rel="noopener noreferrer"
      :aria-label="`Watch ${tool.title} tutorial`">
      <img :src="`/tools/${tool.image}.webp`" width="588" height="294" alt="" loading="lazy" decoding="async" />
      <span class="tool-type">
        <component :is="categories[tool.category].icon" :size="14" aria-hidden="true" />
        {{ tool.label ?? categories[tool.category].label }}
      </span>
      <CirclePlay class="preview-play" :size="46" aria-hidden="true" />
    </a>
    <div class="tool-copy flex grow flex-col">
      <h2>{{ tool.title }}</h2>
      <p class="mt-1.5 grow">{{ tool.description }}</p>
      <div class="tool-actions mt-5 flex flex-wrap items-center gap-2">
        <a v-if="tool.url" class="button primary" :href="tool.url" target="_blank" rel="noopener noreferrer"
          :aria-label="`${tool.action ?? 'Open tool'} – ${tool.title}`">
          {{ tool.action ?? 'Open tool' }} <ArrowUpRight :size="16" aria-hidden="true" />
        </a>
        <a class="button" :class="{ primary: !tool.url }" :href="tool.tutorial" target="_blank" rel="noopener noreferrer"
          :aria-label="`Watch tutorial for ${tool.title}`">
          <CirclePlay :size="16" aria-hidden="true" />
          <span class="tutorial-label">Watch tutorial</span><span class="short-label">Tutorial</span>
        </a>
        <a v-if="tool.repository" class="icon-button ml-auto" :href="`${github}/${tool.repository}`"
          :aria-label="`${tool.title} source on GitHub`" title="Source on GitHub" target="_blank" rel="noopener noreferrer">
          <BrandIcon brand="github" />
        </a>
      </div>
    </div>
  </article>
</template>

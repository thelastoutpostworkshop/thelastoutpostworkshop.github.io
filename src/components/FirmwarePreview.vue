<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { ImageOff, Play, Square } from '@lucide/vue'
import type { CatalogProject } from '../firmwareCatalog'

defineProps<{ project: CatalogProject; detail?: boolean }>()
const playing = ref(false)
const noImage = ref(false)
const gifFailed = ref(false)
let timer: number | undefined

function stop() {
  window.clearTimeout(timer)
  playing.value = false
}

function started() {
  if (playing.value) timer = window.setTimeout(stop, 10_000)
}

onUnmounted(stop)
</script>

<template>
  <div class="preview" :class="{ detail }">
    <div class="screen">
      <img v-if="!noImage" :src="project.preview" :alt="project.name + ' screenshot'" loading="lazy"
        decoding="async" @error="noImage = true" />
      <span v-else class="flex items-center gap-2"><ImageOff :size="20" aria-hidden="true" /> Preview unavailable</span>
      <img v-if="playing && project.previewGif" :src="project.previewGif" alt="" @load="started"
        @error="stop(); gifFailed = true" />
    </div>
    <div class="caption">
      <slot />
      <button v-if="project.previewGif && !gifFailed" type="button" class="button"
        :aria-label="(playing ? 'Stop preview of ' : 'Play 10-second preview of ') + project.name"
        @click="playing ? stop() : playing = true">
        <component :is="playing ? Square : Play" :size="13" fill="currentColor" aria-hidden="true" />
        {{ playing ? 'Stop preview' : '10s preview' }}
      </button>
      <span v-if="gifFailed" class="text-sm" role="status">Animation unavailable</span>
    </div>
  </div>
</template>

<style scoped>
.screen {
  display: grid;
  position: relative;
  place-items: center;
  aspect-ratio: 480 / 272;
  background: #070e16;
  color: #c8d3df;
  overflow: hidden;
}
img { position: absolute; width: 100%; height: 100%; object-fit: contain; background: #070e16; }
.detail .screen { border-radius: 12px; }
.caption {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  padding: 14px var(--card-pad, 0px) 0;
  gap: 6px;
}
.caption .button { padding: 7px 10px; min-height: 34px; font-size: .82rem; color: var(--accent); }
.caption .button:hover { border-color: var(--accent); }
@media (pointer: coarse) {
  .caption .button { min-height: 44px; }
}
</style>

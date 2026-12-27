<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { ArrowUpRight, ImageOff, Play, Square } from '@lucide/vue'
import type { CatalogProject } from '../firmwareCatalog'
import BrandIcon from './BrandIcon.vue'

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
    <div class="stage">
      <div class="device">
        <div class="screen">
          <img v-if="!noImage" :src="project.preview" :alt="project.name + ' screenshot from the board display'"
            loading="lazy" decoding="async" @error="noImage = true" />
          <span v-else class="flex items-center gap-2"><ImageOff :size="20" aria-hidden="true" /> Screenshot unavailable</span>
          <img v-if="playing && project.previewGif" :src="project.previewGif" alt="" @load="started"
            @error="stop(); gifFailed = true" />
        </div>
        <div class="strip">
          <span class="label">{{ project.previewGif ? 'Board display' : 'Board screenshot' }}</span>
          <button v-if="project.previewGif && !gifFailed" type="button" class="playback"
            :aria-label="(playing ? 'Stop preview of ' : 'Play 10-second preview of ') + project.name"
            @click="playing ? stop() : playing = true">
            <span v-if="!playing" class="overlay" aria-hidden="true">
              <span class="play-icon"><Play :size="24" fill="currentColor" /></span>
            </span>
            <Square v-else :size="11" fill="currentColor" aria-hidden="true" />
            {{ playing ? 'Stop preview' : 'Play 10s preview' }}
          </button>
          <span v-if="gifFailed" role="status">Animation unavailable</span>
        </div>
      </div>
    </div>
    <div class="caption">
      <slot />
      <a v-if="project.youtubeUrl" class="demo" :href="project.youtubeUrl" target="_blank" rel="noopener noreferrer"
        :aria-label="'YouTube demo for ' + project.name + ' (opens in a new tab)'">
        <BrandIcon brand="youtube" /> YouTube demo <ArrowUpRight :size="14" aria-hidden="true" />
      </a>
    </div>
  </div>
</template>

<style scoped>
.preview { container-type: inline-size; }
.stage {
  display: grid;
  place-items: center;
  padding: clamp(12px, 3.6cqi, 24px) clamp(12px, 6cqi, 38px);
  background:
    radial-gradient(ellipse at center, rgb(66 185 177 / .12), transparent 78%),
    radial-gradient(var(--line) 1px, transparent 1px) center / 16px 16px,
    var(--control);
  border-bottom: 1px solid var(--line);
}
.detail .stage { border: 1px solid var(--line); border-radius: 12px; }
.device {
  --edge: clamp(12px, 3.5cqi, 20px);
  --top: clamp(7px, 1.8cqi, 11px);
  --strip: 34px;
  position: relative;
  width: min(100%, 522px);
  padding: var(--top) var(--edge) 0;
  color: #c8d3df;
  background: linear-gradient(155deg, #26323e, #111821 43%, #19232d);
  border: 1px solid #45525e;
  border-radius: 12px;
  box-shadow: inset 0 1px rgb(255 255 255 / .1), 0 3px 0 #060b10, 0 8px 16px rgb(0 0 0 / .24);
}
/* Recessed mounting holes on either side of the display. */
.device::before, .device::after {
  content: '';
  position: absolute;
  width: var(--edge);
  inset-block: 0;
  --hole: radial-gradient(circle, #05090c 2px, #4d5a65 2.5px, transparent 3.5px);
  background: var(--hole) center top no-repeat, var(--hole) center bottom no-repeat;
  background-size: 100% 24px;
  pointer-events: none;
}
.device::before { left: 0; }
.device::after { right: 0; }
.screen {
  display: grid;
  position: relative;
  place-items: center;
  aspect-ratio: 480 / 272;
  background: #070e16;
  border-radius: 4px;
  box-shadow: 0 0 0 2px #05090e, 0 1px 0 2px #374450;
  overflow: hidden;
  font-size: .85rem;
}
img { position: absolute; width: 100%; height: 100%; object-fit: contain; background: #070e16; }
.strip, .label, .playback { display: flex; align-items: center; gap: 7px; }
.strip { justify-content: space-between; min-height: var(--strip); font-size: .8rem; }
.label { font-size: .68rem; font-weight: 600; text-transform: uppercase; letter-spacing: .1em; }
.label::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: #52e2cc; }
.playback { color: #70e9d6; font-weight: 600; }
.playback::after { content: ''; position: absolute; inset: 0; border-radius: 12px; }
.playback:focus-visible { outline: none; }
.playback:focus-visible::after { outline: 3px solid var(--accent); outline-offset: 4px; }
.overlay {
  position: absolute;
  inset: var(--top) var(--edge) var(--strip);
  display: grid;
  place-items: center;
  border-radius: 4px;
  background: rgb(3 11 20 / .28);
}
.play-icon {
  display: grid;
  place-items: center;
  width: clamp(44px, 10cqi, 58px);
  aspect-ratio: 1;
  padding-left: 3px;
  border-radius: 50%;
  background: rgb(6 18 28 / .91);
  color: #fff;
  border: 2px solid rgb(255 255 255 / .9);
  box-shadow: 0 2px 16px rgb(0 0 0 / .4);
  transition: color 150ms, background 150ms, border-color 150ms;
}
.playback:is(:hover, :focus-visible) .play-icon {
  background: #52e2cc;
  color: #091416;
  border-color: #52e2cc;
}
.caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  flex-wrap: wrap;
  padding: 16px var(--card-pad, 0px) 0;
}
.demo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-block: 6px;
  margin-block: -6px;
  color: var(--secondary);
  font-size: .875rem;
  font-weight: 600;
}
.demo svg:first-child { color: #ff4040; }
.demo:hover { color: var(--text); text-decoration: underline; text-underline-offset: 3px; }
@media (pointer: coarse) {
  .demo { min-height: 44px; }
}
@container (max-width: 355px) {
  .stage { padding-inline: 10px; }
  .label { font-size: .62rem; letter-spacing: .06em; }
  .strip { font-size: .75rem; }
}
</style>

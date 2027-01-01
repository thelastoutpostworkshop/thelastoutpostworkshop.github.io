<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Expand, X } from '@lucide/vue'
import type { BoardImages } from '../boardImages'

defineProps<{ images: BoardImages; shared?: boolean }>()
const sides = { front: 'Front', back: 'Back' } as const
const side = ref<keyof typeof sides>('front')
const dialog = ref<HTMLDialogElement>()

function enlarge(view: keyof typeof sides) {
  side.value = view
  dialog.value?.showModal()
}

onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <figure class="gallery">
    <figcaption>
      {{ images.name }}<span v-if="shared"> · Shared board layout</span>
    </figcaption>
    <div class="grid grid-cols-2 gap-3">
      <button v-for="(label, view) in sides" :key="view" type="button" class="thumbnail"
        :aria-label="'Enlarge ' + label.toLowerCase() + ' view of ' + images.name" aria-haspopup="dialog"
        @click="enlarge(view)">
        <img :src="images[view]" alt="" loading="lazy" decoding="async" />
        <span>{{ label }} <Expand :size="14" aria-hidden="true" /></span>
      </button>
    </div>
  </figure>
  <dialog ref="dialog" class="board-view" :aria-label="images.name + ' board views'"
    @click.self="dialog?.close()" @keydown.left.prevent="side = 'front'" @keydown.right.prevent="side = 'back'">
    <div class="viewer">
      <header>
        <h2>{{ images.name }}</h2>
        <button type="button" class="icon-button" aria-label="Close board views" autofocus @click="dialog?.close()">
          <X :size="20" aria-hidden="true" />
        </button>
      </header>
      <img :src="images[side]" :alt="images.name + ' board, ' + sides[side].toLowerCase() + ' view'" />
      <div class="flex justify-center gap-2">
        <button v-for="(label, view) in sides" :key="view" type="button" class="button"
          :aria-pressed="side === view" @click="side = view">{{ label }}</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.gallery { margin-bottom: 16px; }
figcaption { margin-bottom: 8px; font-size: .86rem; font-weight: 600; color: var(--secondary); }
figcaption span { color: var(--muted); font-weight: 400; }
.thumbnail {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: radial-gradient(ellipse at 50% 42%, var(--line), transparent 80%);
  color: var(--secondary);
  cursor: zoom-in;
}
.thumbnail:is(:hover, :focus-visible) { color: var(--accent); border-color: var(--accent); }
.thumbnail img { width: 100%; aspect-ratio: auto 1.8; max-height: 114px; object-fit: contain; }
.thumbnail span, header { display: flex; align-items: center; justify-content: space-between; }
.thumbnail span { font-size: .85rem; font-weight: 600; }
:global(html:has(dialog.board-view[open])) { overflow: hidden; }
.board-view {
  width: min(48rem, 100% - 2rem);
  max-height: calc(100dvh - 2rem);
  margin: auto;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--line-hover);
  border-radius: 14px;
  overscroll-behavior: contain;
}
.board-view::backdrop { background: rgb(4 9 15 / .76); }
.viewer { padding: clamp(14px, 3vw, 24px); }
.viewer img {
  margin: 16px auto 24px;
  width: 100%;
  aspect-ratio: auto 1.6;
  max-height: clamp(10rem, 100dvh - 13rem, 32rem);
  object-fit: contain;
}
.viewer .button { min-width: 6rem; min-height: 44px; }
.viewer [aria-pressed="true"] { color: var(--accent); background: var(--accent-bg); border-color: var(--accent); }
</style>

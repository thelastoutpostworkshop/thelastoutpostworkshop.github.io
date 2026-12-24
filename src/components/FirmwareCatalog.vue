<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { ArrowLeft, ArrowRight, CircleAlert, Cpu, RefreshCw, Search, SearchX, X } from '@lucide/vue'
import { loadCatalog, type CatalogProject } from '../firmwareCatalog'
import FirmwarePreview from './FirmwarePreview.vue'
import FirmwareUploader from './FirmwareUploader.vue'

defineProps<{ active: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const projects = shallowRef<CatalogProject[]>([])
const project = shallowRef<CatalogProject>()
const loading = ref(true)
const failed = ref(false)
const busy = ref(false)
const prereleases = ref(false)
const query = ref('')
const backButton = ref<HTMLButtonElement>()
const search = ref<HTMLInputElement>()
let previousButton: HTMLElement | null = null

const hasPreviews = computed(() => projects.value.some(item => item.channel !== 'stable'))
const results = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/)
  return projects.value.filter(item => {
    if (!prereleases.value && item.channel !== 'stable') return false
    const terms = [item.name, item.category, item.summary, item.description, item.version]
    for (const { board, hardware } of item.choices) {
      terms.push(board.name, board.chip, hardware.name, hardware.model, hardware.display, hardware.touch, hardware.touchType)
    }
    const haystack = terms.join(' ').toLowerCase()
    return words.every(word => haystack.includes(word))
  })
})

async function refresh() {
  loading.value = true
  failed.value = false
  try {
    projects.value = await loadCatalog()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(refresh)

function boardSummary(item: CatalogProject) {
  const first = item.choices[0]
  if (item.choices.length !== 1 || !first) return item.choices.length + ' board variants'
  return [first.hardware.model ?? first.hardware.name, first.board.chip].join(' · ')
}

async function select(item: CatalogProject, event: MouseEvent) {
  previousButton = event.currentTarget as HTMLElement
  project.value = item
  await nextTick()
  backButton.value?.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

async function back() {
  if (busy.value) return
  project.value = undefined
  await nextTick()
  previousButton?.focus()
}

function setBusy(value: boolean) {
  busy.value = value
  emit('busy', value)
}
</script>

<template>
  <section :aria-labelledby="project ? 'project-heading' : 'firmware-heading'">
    <div v-show="!project">
      <header class="page-heading">
        <h1 id="firmware-heading">Firmware catalog</h1>
        <p>Preview a project, choose your board and install over USB.</p>
      </header>
      <p v-if="loading" class="panel p-6" role="status">Loading Workshop firmware…</p>
      <div v-else-if="failed" class="panel empty-state" role="alert">
        <CircleAlert :size="30" class="accent" aria-hidden="true" />
        <h2>Couldn’t load the catalog</h2>
        <p>Check your connection and try again.</p>
        <button class="button primary" @click="refresh"><RefreshCw :size="16" aria-hidden="true" /> Try again</button>
      </div>
      <p v-else-if="!projects.length" class="panel p-6" role="status">No Workshop firmware is available yet.</p>
      <template v-else>
        <div class="filters">
          <span role="status">{{ results.length }} {{ results.length === 1 ? 'release' : 'releases' }}</span>
          <label v-if="hasPreviews" class="inline-flex items-center gap-2">
            <input v-model="prereleases" type="checkbox" /> Show prereleases
          </label>
          <div class="search-box">
            <Search :size="18" aria-hidden="true" />
            <input ref="search" v-model="query" type="search" aria-label="Search firmware or boards"
              placeholder="Search firmware or boards…" @keydown.esc="query = ''" />
            <button v-if="query" class="icon-button" type="button" aria-label="Clear search" @click="query = ''; search?.focus()">
              <X :size="17" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div v-if="results.length" class="catalog-grid">
          <article v-for="item in results" :key="item.id + '/' + item.version" class="panel catalog-card">
            <FirmwarePreview v-if="!project" :project="item">
              <div class="meta">
                <span class="accent">{{ item.category }}</span>
                <span>v{{ item.version }}</span>
                <span class="channel" :class="{ prerelease: item.channel !== 'stable' }">
                  {{ item.channel === 'stable' ? 'Stable' : item.channel === 'rc' ? 'Release candidate' : 'Beta' }}
                </span>
              </div>
            </FirmwarePreview>
            <div class="copy">
              <h2>{{ item.name }}</h2>
              <p>{{ item.summary || item.description }}</p>
              <div class="actions">
                <span><Cpu :size="17" aria-hidden="true" />{{ boardSummary(item) }}</span>
                <button type="button" class="button primary" :aria-label="'View firmware for ' + item.name"
                  @click="select(item, $event)">View firmware <ArrowRight :size="16" aria-hidden="true" /></button>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="panel empty-state">
          <SearchX :size="30" class="accent" aria-hidden="true" />
          <h2>{{ query ? 'No matching firmware' : 'No stable releases yet' }}</h2>
          <button v-if="query" class="button primary" @click="query = ''; search?.focus()">Clear search</button>
          <p v-else>Turn on “Show prereleases” to see upcoming versions.</p>
        </div>
      </template>
    </div>
    <template v-if="project">
      <button ref="backButton" type="button" class="back" :disabled="busy" @click="back">
        <ArrowLeft :size="17" aria-hidden="true" /> All firmware
      </button>
      <FirmwareUploader :project="project" :active="active" @busy="setBusy" />
    </template>
  </section>
</template>

<style scoped>
.catalog-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.catalog-card { --card-pad: 22px; overflow: hidden; display: flex; flex-direction: column; overflow-wrap: anywhere; }
.catalog-card:hover { border-color: var(--line-hover); }
.copy { flex: 1; display: flex; flex-direction: column; padding: 0 var(--card-pad) var(--card-pad); }
.copy h2 { margin: 6px 0; font-size: 1.6rem; }
.copy p { font-size: .94rem; flex-grow: 1; }
.meta, .actions, .filters, .back, .channel, .actions span {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--muted);
  font-size: .87rem;
}
.filters { gap: 18px; margin-bottom: 18px; font-weight: 500; }
.filters .search-box { margin-left: auto; }
.filters input { accent-color: var(--accent); }
.meta { font-weight: 600; font-size: .81rem; }
.channel { gap: 7px; font-size: inherit; }
.channel::before { content: ''; border-radius: 50%; width: 6px; height: 6px; background: var(--accent); }
.channel.prerelease, .prerelease::before { color: var(--warning); }
.prerelease::before { background: currentColor; }
.actions { justify-content: space-between; margin-top: 18px; border-top: 1px solid var(--line); padding-top: 16px; }
.actions span { color: var(--secondary); gap: 8px; }
.actions svg { flex: none; }
.back { margin-bottom: 20px; color: var(--accent); font-weight: 600; }
.back:enabled:hover { text-decoration: underline; }
.empty-state { display: grid; justify-items: center; padding: 56px 16px; gap: 12px; text-align: center; }
@media (max-width: 1050px) {
  .filters { gap: 12px; }
  .filters .search-box { width: min(100%, 300px); }
  .catalog-grid { gap: 16px; }
  .catalog-card { --card-pad: 16px; }
}
@media (max-width: 900px) {
  .actions .button { width: 100%; }
}
@media (max-width: 735px) {
  .filters .search-box { order: -1; width: 100%; }
  .filters { justify-content: space-between; }
  .catalog-grid { grid-template-columns: minmax(0, 1fr); }
  .actions .button { min-height: 44px; }
}
</style>

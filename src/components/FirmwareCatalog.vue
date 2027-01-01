<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { ArrowLeft, ArrowRight, ChevronDown, CircleAlert, Cpu, RefreshCw, Search, SearchX, X } from '@lucide/vue'
import { loadCatalog, type CatalogProject } from '../firmwareCatalog'
import { boardOptions, filterFirmware, matchingBoards } from '../firmwareFilters'
import { firmware, firmwarePath } from '../pages'
import FirmwarePreview from './FirmwarePreview.vue'
import FirmwareUploader from './FirmwareUploader.vue'

const props = defineProps<{ active: boolean; path: string }>()
const emit = defineEmits<{ busy: [value: boolean]; navigate: [event: MouseEvent]; title: [name: string] }>()
const projects = shallowRef<CatalogProject[]>([])
const loading = ref(true)
const failed = ref(false)
const busy = ref(false)
const prereleases = ref(false)
const selectedBoard = ref('')
const query = ref('')
const backLink = ref<HTMLAnchorElement>()
const search = ref<HTMLInputElement>()
let previousLink: HTMLAnchorElement | undefined

const project = computed(() => projects.value.find(item => firmwarePath(item) === props.path))
const hasPreviews = computed(() => projects.value.some(item => item.channel !== 'stable'))
const visible = computed(() => projects.value.filter(item => prereleases.value || item.channel === 'stable'))
const boards = computed(() => boardOptions(visible.value))
const results = computed(() => filterFirmware(visible.value, selectedBoard.value, query.value))

watch(boards, options => {
  if (!options.some(([key]) => key === selectedBoard.value)) selectedBoard.value = ''
})

watch(project, async (current, previous) => {
  emit('title', current?.name ?? '')
  if (current && current.channel !== 'stable') prereleases.value = true
  // Wait for v-show to reveal the catalog before restoring keyboard focus.
  await nextTick()
  if (current) {
    backLink.value?.focus({ preventScroll: true })
  } else if (previous) {
    previousLink?.focus()
    previousLink = undefined
  }
}, { immediate: true })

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
  const choices = matchingBoards(item, selectedBoard.value)
  const first = choices[0]
  if (choices.length !== 1 || !first) return choices.length + ' board variants'
  return [first.hardware.model ?? first.hardware.name, first.board.chip].join(' · ')
}

function openProject(event: MouseEvent) {
  emit('navigate', event)
  if (event.defaultPrevented) previousLink = event.currentTarget as HTMLAnchorElement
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
      <div v-else-if="path !== firmware.path && !project" class="panel empty-state" role="status">
        <SearchX :size="30" class="accent" aria-hidden="true" />
        <h2>This firmware is no longer in the catalog</h2>
        <a :href="firmware.path" class="button primary" @click="emit('navigate', $event)">All firmware</a>
      </div>
      <p v-else-if="!projects.length" class="panel p-6" role="status">No Workshop firmware is available yet.</p>
      <template v-else>
        <div class="filters">
          <span role="status">{{ results.length }} {{ results.length === 1 ? 'release' : 'releases' }}</span>
          <label v-if="hasPreviews" class="inline-flex items-center gap-2">
            <input v-model="prereleases" type="checkbox" /> Show prereleases
          </label>
          <div class="board-filter">
            <Cpu :size="18" aria-hidden="true" />
            <select v-model="selectedBoard" aria-label="Filter by board">
              <option value="">All boards</option>
              <option v-for="[key, label] in boards" :key="key" :value="key">{{ label }}</option>
            </select>
            <ChevronDown :size="16" aria-hidden="true" />
          </div>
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
              <h2><a :href="firmwarePath(item)" @click="openProject">{{ item.name }}</a></h2>
              <p>{{ item.summary || item.description }}</p>
              <div class="actions">
                <span><Cpu :size="17" aria-hidden="true" />{{ boardSummary(item) }}</span>
                <a :href="firmwarePath(item)" class="button primary" :aria-label="'View firmware for ' + item.name"
                  @click="openProject">View firmware <ArrowRight :size="16" aria-hidden="true" /></a>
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
      <a ref="backLink" :href="busy ? undefined : firmware.path" class="back" @click="!busy && emit('navigate', $event)">
        <ArrowLeft :size="17" aria-hidden="true" /> All firmware
      </a>
      <FirmwareUploader :key="path" :project="project" :active="active" @busy="setBusy" />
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
.copy h2 a:hover { color: var(--accent); }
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
.filters input { accent-color: var(--accent); }
.board-filter {
  position: relative;
  margin-left: auto;
  width: clamp(286px, 26vw, 310px);
  min-width: 0;
}
.board-filter svg {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
  color: var(--muted);
}
.board-filter svg:first-child { left: 13px; }
.board-filter svg:last-child { right: 12px; }
.board-filter select {
  appearance: none;
  width: 100%;
  min-height: 42px;
  padding-inline: 41px 36px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--control);
  color: var(--text);
  font-size: .9rem;
  text-overflow: ellipsis;
}
.board-filter select:hover { border-color: var(--line-hover); }
.meta { font-weight: 600; font-size: .81rem; }
.channel { gap: 7px; font-size: inherit; }
.channel::before { content: ''; border-radius: 50%; width: 6px; height: 6px; background: var(--accent); }
.channel.prerelease, .prerelease::before { color: var(--warning); }
.prerelease::before { background: currentColor; }
.actions { justify-content: space-between; margin-top: 18px; border-top: 1px solid var(--line); padding-top: 16px; }
.actions span { color: var(--secondary); gap: 8px; }
.actions svg { flex: none; }
.back { width: fit-content; margin-bottom: 20px; color: var(--accent); font-weight: 600; }
.back[href]:hover { text-decoration: underline; }
.empty-state { display: grid; justify-items: center; padding: 56px 16px; gap: 12px; text-align: center; }
@media (max-width: 1050px) {
  .filters { gap: 12px; }
  .filters .search-box { width: 260px; }
  .catalog-grid { gap: 16px; }
  .catalog-card { --card-pad: 16px; }
}
@media (max-width: 900px) {
  .filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters label { justify-self: end; }
  .board-filter, .filters .search-box { grid-row: 1; width: 100%; }
  .actions .button { width: 100%; }
}
@media (max-width: 735px) {
  .board-filter, .filters .search-box { order: -1; }
  .board-filter select { min-height: 44px; font-size: 1rem; }
  .filters { display: flex; justify-content: space-between; }
  .catalog-grid { grid-template-columns: minmax(0, 1fr); }
  .actions .button { min-height: 44px; }
}
@media (max-width: 365px) {
  .board-filter svg:first-child { display: none; }
  .board-filter select { padding-left: 12px; }
}
</style>

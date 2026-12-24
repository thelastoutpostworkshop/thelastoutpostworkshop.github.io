<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowUpRight, CheckCircle2, CircleAlert, Code2, Copy, Cpu, FileText, Info, Star, Upload } from '@lucide/vue'
import type { CatalogChoice, CatalogProject } from '../firmwareCatalog'
import { uploadFailure, type UploadContext } from '../uploadReport'
import FirmwarePreview from './FirmwarePreview.vue'

const props = defineProps<{ project: CatalogProject; active: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const compatible = window.isSecureContext && 'serial' in navigator
const boardIndex = ref(-1)
const choice = computed(() => props.project.choices[boardIndex.value])
const confirmed = ref(false)
const busy = ref(false)
const status = ref('')
const failure = ref<ReturnType<typeof uploadFailure>>()
const restartHelp = ref<ReturnType<typeof uploadFailure>>()
const reportBox = ref<HTMLTextAreaElement>()
const errorHeading = ref<HTMLElement>()
const copyStatus = ref('')
const progress = ref(0)

watch(boardIndex, () => {
  confirmed.value = false
  status.value = ''
  progress.value = 0
  failure.value = undefined
  restartHelp.value = undefined
  copyStatus.value = ''
}, { flush: 'sync' })

function specs({ hardware: hw }: CatalogChoice) {
  const memory = hw.psramBytes ? hw.psramBytes / 2 ** 20 + ' MiB ' : ''
  return [
    ['Chip', hw.chip], ['Flash', hw.flashBytes / 2 ** 20 + ' MiB'], ['PSRAM', memory + hw.psram],
    ['Display', hw.display], ['Touch', [hw.touch, hw.touchType].filter(Boolean).join(' · ')],
    ...(hw.revision ? [['Revision', hw.revision]] : []),
    ...Object.entries(hw.details ?? {})
  ]
}

const important = /^(?:\*\*)?(?:Important|Warning|Upgrading):/i
const warnings = computed(() => props.project.releaseNotes.filter(note => important.test(note)))
const notes = computed(() => props.project.releaseNotes.filter(note => !important.test(note)))

// Render simple bold emphasis as text, without interpreting markup from a release as HTML.
function fragments(note: string) {
  return note.split(/\*\*([^*]+)\*\*/g)
}

function warnOnLeave(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

async function copyReport() {
  const current = failure.value
  if (!current) return
  try {
    await navigator.clipboard.writeText(current.report)
    if (failure.value === current) copyStatus.value = 'Copied. Paste these details into your help request.'
  } catch {
    if (failure.value !== current) return
    reportBox.value?.focus()
    reportBox.value?.select()
    copyStatus.value = 'Use Ctrl+C or ⌘C to copy the selected details.'
  }
}

async function showFailure(details: ReturnType<typeof uploadFailure>) {
  status.value = ''
  failure.value = details
  restartHelp.value = undefined
  await nextTick()
  if (props.active) errorHeading.value?.focus()
}

async function upload() {
  const target = choice.value?.board
  const build = choice.value?.release
  if (busy.value || !target || !build || !confirmed.value || !compatible) return

  busy.value = true
  emit('busy', true)
  failure.value = undefined
  restartHelp.value = undefined
  copyStatus.value = ''
  progress.value = 0
  status.value = 'Select the USB serial port for your board.'
  const context: UploadContext = { stage: 'select' }
  let port: SerialPort | undefined
  window.addEventListener('beforeunload', warnOnLeave)
  try {
    port = await navigator.serial.requestPort()
    context.stage = 'prepare'
    status.value = 'Preparing the uploader…'
    const { uploadFirmware } = await import('../firmware')
    await uploadFirmware(port, target, build, (message, percent) => {
      status.value = message
      progress.value = percent
    }, context)
    // A successful reset request cannot tell us what the user sees on the display.
    restartHelp.value = uploadFailure('User reports that the firmware did not start after upload.',
      { ...context, stage: 'restart' }, target, build, progress.value, port)
  } catch (error) {
    if (context.stage === 'select' && error instanceof DOMException && error.name === 'NotFoundError') {
      status.value = 'No port selected. Upload canceled.'
    } else {
      await showFailure(uploadFailure(error, context, target, build, progress.value, port))
    }
  } finally {
    window.removeEventListener('beforeunload', warnOnLeave)
    confirmed.value = false
    busy.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <div class="layout">
    <article class="min-w-0">
      <FirmwarePreview v-if="active" :project="project" detail>
        <div class="flex flex-wrap items-center gap-3">
          <h1 id="project-heading" class="title">{{ project.name }}</h1>
          <span class="version">v{{ project.version }}</span>
        </div>
      </FirmwarePreview>
      <p class="mt-2">{{ project.description }}</p>
      <div class="links">
        <a v-if="project.sourceUrl" :href="project.sourceUrl" target="_blank" rel="noopener noreferrer">
          <Code2 :size="17" aria-hidden="true" /> Source code and help <ArrowUpRight :size="14" aria-hidden="true" />
        </a>
        <a v-if="project.releaseUrl" :href="project.releaseUrl" target="_blank" rel="noopener noreferrer">
          <FileText :size="16" aria-hidden="true" /> GitHub release <ArrowUpRight :size="14" aria-hidden="true" />
        </a>
      </div>
      <details v-if="notes.length" class="mt-5">
        <summary>What’s new in v{{ project.version }}</summary>
        <ul class="mt-3 list-disc space-y-2 pl-5">
          <li v-for="(note, i) in notes" :key="i">
            <template v-for="(part, index) in fragments(note)" :key="index">
              <strong v-if="index % 2">{{ part }}</strong><template v-else>{{ part }}</template>
            </template>
          </li>
        </ul>
      </details>
    </article>

    <form class="panel grid min-w-0 gap-5 p-5 sm:p-6" @submit.prevent="upload">
      <fieldset :disabled="busy" class="min-w-0">
        <legend class="mb-4">
          <span class="flex items-center gap-2.5"><Cpu class="accent" :size="22" aria-hidden="true" />Choose your board</span>
        </legend>
        <div class="grid gap-3">
          <div v-for="(option, index) in project.choices" :key="option.board.id" class="board-option"
            :class="{ selected: boardIndex === index }">
            <label>
              <input v-model="boardIndex" type="radio" name="board" :value="index" />
              <span class="min-w-0">
                <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <strong>{{ option.board.name }}</strong>
                  <span v-if="option.board.id === project.preferredVariantId" class="preferred">
                    <Star :size="13" aria-hidden="true" /> Preferred board
                  </span>
                </span>
                <span class="board-clue">{{ option.release.identifyBy }}</span>
              </span>
            </label>
            <div class="board-info">
              <a v-if="option.photo" :href="option.photo" target="_blank" rel="noopener noreferrer">
                <img :src="option.photo" loading="lazy" :alt="'Identification photo of ' + option.board.name" />
              </a>
              <dl>
                <div v-for="([key, value], i) in specs(option)" :key="i">
                  <dt>{{ key }}</dt><dd>{{ value }}</dd>
                </div>
              </dl>
              <div v-if="option.shops.length" class="shops">
                <a v-for="shop in option.shops" :key="shop.label" :href="shop.url" class="button"
                  :aria-label="'Buy ' + option.board.name + ' on ' + shop.label" target="_blank" rel="noopener noreferrer sponsored">
                  Buy on {{ shop.label }} <ArrowUpRight :size="14" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </fieldset>

      <div v-if="project.channel !== 'stable' || warnings.length || project.upgradeNotes" class="notice warning">
        <CircleAlert :size="18" aria-hidden="true" />
        <div class="space-y-2">
          <p v-if="project.channel !== 'stable'">This is a prerelease. Some features may change or be unstable.</p>
          <p v-if="project.upgradeNotes">{{ project.upgradeNotes }}</p>
          <p v-for="(note, i) in warnings" :key="i">
            <template v-for="(part, index) in fragments(note)" :key="index">
              <strong v-if="index % 2">{{ part }}</strong><template v-else>{{ part }}</template>
            </template>
          </p>
        </div>
      </div>

      <details v-if="choice" :key="choice.board.id">
        <summary>Firmware files · {{ (choice.release.parts.reduce((sum, part) => sum + (part.size ?? 0), 0) / 2 ** 20).toFixed(2) }} MiB</summary>
        <ul class="mt-3 grid gap-2">
          <li v-for="part in choice.release.parts" :key="part.path" class="file">
            <span>{{ part.path.split('/').pop() }}</span>
            <code>0x{{ part.offset.toString(16).toUpperCase().padStart(4, '0') }}</code>
          </li>
        </ul>
      </details>
      <div class="install">
        <h2>Install over USB</h2>
        <p v-if="compatible" class="mt-2">Back up your data and close any serial monitors. Use a USB data cable and keep the board plugged in until the upload finishes.</p>
        <div v-else class="notice warning mt-3">
          <CircleAlert :size="18" aria-hidden="true" />
          <p>This browser can’t access USB serial ports. Open this page in Chrome or Edge on a computer over HTTPS.</p>
        </div>
      </div>

      <label v-if="choice && compatible" class="confirmation flex items-start gap-3">
        <input v-model="confirmed" :disabled="busy" type="checkbox" class="mt-1 size-4 shrink-0" />
        <span>My board matches {{ choice.board.name }}. I understand that uploading {{ project.name }} v{{ project.version }}
          replaces the current firmware and may overwrite stored data.</span>
      </label>
      <button class="button primary w-full" type="submit" :disabled="!compatible || !confirmed || !choice || busy">
        <Upload :size="17" aria-hidden="true" /> {{ busy ? 'Uploading…' : 'Upload firmware' }}
      </button>
      <div role="status" aria-live="polite" class="empty:hidden">
        <div v-if="status" class="notice">
          <CheckCircle2 v-if="progress === 100" :size="18" aria-hidden="true" />
          <Info v-else :size="18" aria-hidden="true" />
          <div>
            <p>{{ status }}</p>
            <button v-if="restartHelp" type="button" class="accent mt-2 text-sm font-semibold underline underline-offset-4"
              @click="showFailure(restartHelp)">Board didn’t start?</button>
          </div>
        </div>
      </div>
      <section v-if="failure" class="problem" aria-labelledby="upload-problem">
        <div class="notice warning">
          <CircleAlert :size="18" aria-hidden="true" />
          <div class="grid min-w-0 gap-2">
            <h3 id="upload-problem" ref="errorHeading" tabindex="-1" class="font-semibold">{{ failure.title }}</h3>
            <p>{{ failure.message }}</p>
            <p>{{ failure.hint }}</p>
          </div>
        </div>
        <label for="upload-report" class="font-semibold">Details for support</label>
        <textarea id="upload-report" ref="reportBox" :value="failure.report" readonly rows="8" spellcheck="false" />
        <p>Review these details before sharing. Nothing is sent automatically.</p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="button" @click="copyReport">
            <Copy :size="16" aria-hidden="true" /> Copy error details
          </button>
          <a v-if="project.sourceUrl" :href="project.sourceUrl" target="_blank" rel="noopener noreferrer" class="button">
            Project help on GitHub <ArrowUpRight :size="14" aria-hidden="true" />
          </a>
        </div>
        <p role="status" class="accent empty:hidden">{{ copyStatus }}</p>
      </section>
      <div v-if="busy" class="flex items-center gap-3">
        <progress class="grow" aria-label="Upload progress" :value="progress" max="100" />
        <span class="font-mono text-sm">{{ progress }}%</span>
      </div>
    </form>
  </div>
</template>

<style scoped>
.layout {
  display: grid;
  align-items: start;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
  gap: clamp(24px, 3vw, 44px);
  overflow-wrap: anywhere;
}
.title { font-size: clamp(1.8rem, 3vw, 2.4rem); }
.version, .preferred {
  color: var(--accent);
  background: var(--accent-bg);
  font-size: .83rem;
  padding: 4px 8px;
  border-radius: 5px;
  font-weight: 600;
}
.links { display: flex; flex-wrap: wrap; gap: 12px 20px; margin-top: 18px; }
.links a, .preferred { display: inline-flex; align-items: center; gap: 6px; }
.links a { color: var(--accent); font-size: .9rem; font-weight: 600; }
.links a:hover { text-decoration: underline; text-underline-offset: 3px; }
legend { font: 700 1.33rem/1.18 var(--display); letter-spacing: -.025em; }
progress, input { accent-color: var(--accent); }
progress { min-width: 0; }
form button.primary { min-height: 44px; }
.confirmation, .install p, details { font-size: .92rem; }
details { color: var(--secondary); }
summary { cursor: pointer; font-weight: 600; color: var(--text); }
.file { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; }
.install, article details { border-top: 1px solid var(--line); padding-top: 18px; }
.board-option {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--control);
}
.board-option:hover { border-color: var(--line-hover); }
.board-option.selected { border-color: var(--accent); }
.board-option label { display: flex; align-items: flex-start; gap: 12px; padding: 15px; }
fieldset:enabled .board-option label { cursor: pointer; }
.board-option input { flex: none; margin-top: 4px; width: 17px; height: 17px; }
.board-clue { display: block; margin-top: 8px; color: var(--secondary); font-size: .9rem; }
.board-info { padding: 0 15px 15px 44px; }
.board-info img { max-height: 180px; border-radius: 6px; margin-bottom: 14px; }
dl, .shops { display: flex; flex-wrap: wrap; gap: 10px 18px; }
dt { font-size: .78rem; color: var(--muted); }
dd { font-size: .88rem; font-weight: 550; }
.shops { margin-top: 15px; gap: 8px; }
.shops .button { background: var(--surface); }
.shops .button:hover { color: var(--accent); border-color: var(--accent); }
.notice { display: flex; align-items: flex-start; gap: 12px; background: var(--accent-bg); padding: 14px; border-radius: 8px; }
.notice svg { color: var(--accent); flex-shrink: 0; margin-top: 2px; }
.notice p { font-size: .9rem; color: var(--secondary); }
.notice.warning { background: var(--warning-bg); }
.warning p, .warning svg, .warning h3 { color: var(--warning); }
.problem { display: grid; gap: 10px; min-width: 0; font-size: .9rem; }
.problem textarea {
  width: 100%;
  min-width: 0;
  background: var(--control);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 12px;
  color: var(--secondary);
  font: .82rem/1.55 ui-monospace, monospace;
  resize: vertical;
}
.problem textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 860px) {
  .layout { grid-template-columns: 1fr; }
}
@media (max-width: 500px) {
  .board-info { padding-left: 15px; }
  .shops .button { flex: 1 1 auto; min-height: 44px; }
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Cable, CheckCircle2, CircleAlert, Cpu, Info, Monitor, Unplug, Upload } from '@lucide/vue'
import { boards } from '../boards'

const emit = defineEmits<{ busy: [value: boolean] }>()
const available = boards.filter(board => board.releases.some(release => release.parts.length))
const compatible = window.isSecureContext && 'serial' in navigator

const boardId = ref('')
const releaseIndex = ref(-1)
const board = computed(() => available.find(item => item.id === boardId.value))
const releases = computed(() => board.value?.releases.filter(item => item.parts.length) ?? [])
const release = computed(() => releases.value[releaseIndex.value])
const confirmed = ref(false)
const busy = ref(false)
const status = ref('')
const failed = ref(false)
const progress = ref(0)

watch(boardId, () => { releaseIndex.value = -1 })
watch([boardId, releaseIndex], () => {
  confirmed.value = false
  status.value = ''
  progress.value = 0
  failed.value = false
})

function warnOnLeave(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

async function upload() {
  const target = board.value
  const build = release.value
  if (busy.value || !target || !build || !confirmed.value || !compatible) return

  busy.value = true
  emit('busy', true)
  failed.value = false
  progress.value = 0
  status.value = 'Select the USB serial port for your board.'
  window.addEventListener('beforeunload', warnOnLeave)
  try {
    const port = await navigator.serial.requestPort()
    status.value = 'Preparing the uploader…'
    const { uploadFirmware } = await import('../firmware')
    await uploadFirmware(port, target, build, (message, percent) => {
      status.value = message
      progress.value = percent
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError' && !progress.value) {
      status.value = 'No port selected. Upload canceled.'
    } else {
      failed.value = true
      status.value = error instanceof Error ? error.message : 'Upload failed. Check your USB connection and try again.'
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
  <section aria-labelledby="firmware-heading">
    <header class="page-heading">
      <h1 id="firmware-heading">Firmware Uploader</h1>
      <p>Install a Workshop release on your board over USB.</p>
    </header>
    <div class="grid items-start gap-5 md:grid-cols-[1.4fr_1fr]">
      <form class="panel grid min-w-0 gap-5 p-5 sm:p-7" @submit.prevent="upload">
        <h2 class="flex items-center gap-2.5"><Cpu class="accent" :size="22" aria-hidden="true" /> Select firmware</h2>

        <div v-if="!available.length" class="notice">
          <Info :size="18" aria-hidden="true" />
          <p><strong>No Workshop releases yet.</strong> Boards will appear here when their firmware is available.</p>
        </div>
        <div v-else-if="!compatible" class="notice warning" role="alert">
          <CircleAlert :size="18" aria-hidden="true" />
          <p>This browser can’t access USB serial ports. Use Chrome or Edge on a computer over HTTPS.</p>
        </div>

        <label class="field">
          Board
          <select v-model="boardId" :disabled="busy || !available.length">
            <option value="" disabled>{{ available.length ? 'Choose your board' : 'No boards available' }}</option>
            <option v-for="item in available" :key="item.id" :value="item.id">{{ item.name }} ({{ item.chip }})</option>
          </select>
        </label>
        <label class="field">
          Workshop release
          <select v-model="releaseIndex" :disabled="busy || !board">
            <option :value="-1" disabled>{{ board ? 'Choose a release' : 'Select a board first' }}</option>
            <option v-for="(item, index) in releases" :key="index" :value="index">
              {{ item.name }} · {{ item.version }}
            </option>
          </select>
        </label>
        <p v-if="release?.description">{{ release.description }}</p>

        <label v-if="release && board && compatible" class="confirmation flex items-start gap-3">
          <input v-model="confirmed" :disabled="busy" type="checkbox" class="mt-1 size-4 shrink-0" />
          <span>My board is a {{ board.name }}. I understand that this upload replaces the current firmware
            and may overwrite stored data.</span>
        </label>

        <button class="button primary w-full" type="submit" :disabled="!compatible || !confirmed || !release || busy">
          <Upload :size="17" aria-hidden="true" /> {{ busy ? 'Uploading…' : 'Upload firmware' }}
        </button>
        <div role="status" aria-live="polite" class="empty:hidden">
          <div v-if="status" class="notice" :class="{ warning: failed }">
            <CircleAlert v-if="failed" :size="18" aria-hidden="true" />
            <CheckCircle2 v-else-if="progress === 100" :size="18" aria-hidden="true" />
            <Info v-else :size="18" aria-hidden="true" />
            <p>{{ status }}</p>
          </div>
        </div>
        <div v-if="busy" class="flex items-center gap-3">
          <progress class="grow" aria-label="Upload progress" :value="progress" max="100" />
          <span class="font-mono text-sm">{{ progress }}%</span>
        </div>
      </form>
      <aside class="panel p-5 sm:p-7">
        <h2>Before you connect</h2>
        <ul class="setup-tips mt-5 space-y-5">
          <li><Monitor :size="20" aria-hidden="true" /><p>Open this page in Chrome or Edge on a computer with Web Serial support.</p></li>
          <li><Cable :size="20" aria-hidden="true" /><p>Connect the board with a USB data cable and close any serial monitors using its port.</p></li>
          <li><Unplug :size="20" aria-hidden="true" /><p>Back up any data you need. Keep the board plugged in and this tab open until the upload finishes.</p></li>
        </ul>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  font-size: 0.92rem;
  font-weight: 600;
}

select {
  width: 100%;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  font-weight: 400;
}

select:disabled { color: var(--muted); }
progress, input { accent-color: var(--accent); }
progress { min-width: 0; }
form button.primary { min-height: 44px; }
.confirmation { font-size: 0.92rem; }

.notice,
.setup-tips li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.notice {
  background: var(--accent-bg);
  padding: 15px;
  border-radius: 8px;
}

.notice svg,
.setup-tips svg {
  color: var(--accent);
  flex-shrink: 0;
  margin-top: 2px;
}

.notice p, .setup-tips p {
  font-size: 0.94rem;
  overflow-wrap: anywhere;
}

.notice strong { color: var(--text); }
.notice.warning { background: var(--warning-bg); }
.warning p, .warning svg { color: var(--warning); }
</style>

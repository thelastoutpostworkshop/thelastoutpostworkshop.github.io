<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowUpRight, Check, CheckCircle2, CircleAlert, Copy, Upload } from '@lucide/vue'
import type { Board } from '../firmware'
import type { CatalogProject } from '../firmwareCatalog'
import type { uploadFailure } from '../uploadReport'

const props = defineProps<{
  project: CatalogProject
  board: Board
  busy: boolean
  progress: number
  status: string
  failure?: ReturnType<typeof uploadFailure>
}>()
const emit = defineEmits<{ dismiss: []; restartHelp: [] }>()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLHeadingElement>()
const reportBox = ref<HTMLTextAreaElement>()
const copyState = ref<'copied' | 'manual'>()
const title = computed(() => props.busy ? 'Uploading firmware' : props.failure?.title ?? 'Firmware uploaded')

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
watch(title, () => {
  if (dialog.value?.open) {
    dialog.value.scrollTop = 0
    heading.value?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

async function copyReport() {
  const current = props.failure
  if (!current) return
  try {
    await navigator.clipboard.writeText(current.report)
    if (props.failure === current) copyState.value = 'copied'
  } catch {
    if (props.failure !== current || !dialog.value?.open) return
    reportBox.value?.focus()
    reportBox.value?.select()
    copyState.value = 'manual'
  }
}
</script>

<template>
  <dialog ref="dialog" class="upload-dialog" aria-labelledby="upload-title" aria-describedby="upload-target"
    @cancel.prevent="!busy && emit('dismiss')">
    <header>
      <span class="symbol" :class="{ warning: failure }">
        <Upload v-if="busy" :size="22" aria-hidden="true" />
        <CircleAlert v-else-if="failure" :size="22" aria-hidden="true" />
        <CheckCircle2 v-else :size="22" aria-hidden="true" />
      </span>
      <div>
        <h2 id="upload-title" ref="heading" tabindex="-1" autofocus>{{ title }}</h2>
        <p id="upload-target">{{ project.name }} v{{ project.version }} · {{ board.name }}</p>
      </div>
    </header>
    <div v-if="busy" class="transfer">
      <div class="row">
        <span role="status">{{ status }}</span>
        <strong class="accent font-mono">{{ progress }}%</strong>
      </div>
      <progress aria-label="Upload progress" :value="progress" max="100" />
      <p>Keep the board connected and this tab open until the upload finishes.</p>
    </div>
    <template v-else>
      <section v-if="failure">
        <div class="advice">
          <p v-if="!failure.written" class="mb-2 font-semibold">{{ failure.message }}</p>
          <p>{{ failure.hint }}</p>
        </div>
        <div class="row">
          <label for="upload-report" class="font-semibold">Details for support</label>
          <button type="button" class="button primary" aria-label="Copy details for support" @click="copyReport">
            <Check v-if="copyState === 'copied'" :size="16" aria-hidden="true" />
            <Copy v-else :size="16" aria-hidden="true" />
            {{ copyState === 'copied' ? 'Copied' : 'Copy' }}
          </button>
        </div>
        <p role="status" class="accent empty:hidden">{{ copyState === 'manual' ? 'Use Ctrl+C or ⌘C to copy the selected details.'
          : copyState === 'copied' ? 'Copied. Paste these details into your help request.' : '' }}</p>
        <textarea id="upload-report" ref="reportBox" :value="failure.report" readonly rows="7" spellcheck="false" />
        <p>Review before sharing. Nothing is sent automatically.</p>
      </section>
      <p v-else class="success">Automatic restart requested. Check that the firmware has started on your board.</p>
      <footer class="row">
        <button v-if="!failure" type="button" class="accent font-semibold underline underline-offset-4"
          @click="emit('restartHelp')">Board didn’t start?</button>
        <a v-else-if="project.sourceUrl" :href="project.sourceUrl" target="_blank" rel="noopener noreferrer"
          class="accent inline-flex items-center gap-1.5 font-semibold">
          Project help on GitHub <ArrowUpRight :size="15" aria-hidden="true" />
        </a>
        <button type="button" class="button ml-auto" @click="emit('dismiss')">Close</button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
:global(html:has(dialog.upload-dialog[open])) { overflow: hidden; }
.upload-dialog {
  width: min(34rem, 100% - 2rem);
  max-height: calc(100dvh - 2rem);
  margin: auto;
  padding: clamp(16px, 4vw, 26px);
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--line-hover);
  border-radius: 14px;
  box-shadow: 0 18px 72px rgb(0 0 0 / .32);
  font-size: .91rem;
}
.upload-dialog::backdrop { background: rgb(4 9 15 / .72); }
header { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 20px; }
h2 { margin-bottom: 5px; outline: none; }
.symbol {
  flex: none;
  padding: 11px;
  border-radius: 10px;
  color: var(--accent);
  background: var(--accent-bg);
}
.symbol.warning, .advice { color: var(--warning); background: var(--warning-bg); }
.advice { padding: 12px 14px; border-radius: 8px; margin-bottom: 6px; }
.advice p { color: inherit; }
section { display: grid; gap: 9px; }
.row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
.transfer .row { flex-wrap: nowrap; font-weight: 600; }
progress {
  display: block;
  width: 100%;
  height: 10px;
  margin: 10px 0 16px;
  appearance: none;
  border: none;
  border-radius: 6px;
  overflow: hidden;
  background: var(--line);
  accent-color: var(--accent);
}
progress::-webkit-progress-bar { background: var(--line); }
progress::-webkit-progress-value { background: var(--accent); border-radius: 6px; }
progress::-moz-progress-bar { background: var(--accent); border-radius: 6px; }
@media (forced-colors: active) {
  progress { appearance: auto; }
}
textarea {
  width: 100%;
  min-width: 0;
  max-height: 27dvh;
  background: var(--control);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 12px;
  color: var(--secondary);
  font: .82rem/1.55 ui-monospace, monospace;
  resize: vertical;
}
.success { color: var(--secondary); }
footer { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
footer .button { min-width: 84px; }
</style>

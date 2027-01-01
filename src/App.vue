<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref, shallowRef, watchEffect } from 'vue'
import { ArrowUpRight, CircleUserRound, Cpu, Moon, Sun, Wrench } from '@lucide/vue'
import BrandIcon from './components/BrandIcon.vue'
import MakerTools from './components/MakerTools.vue'
import SupportButtons from './components/SupportButtons.vue'
import { firmware, home, pageAt, pages } from './pages'
import { coffee, github, paypal, youtube } from './tools'

const icons = { tools: Wrench, firmware: Cpu, about: CircleUserRound }
const FirmwareCatalog = defineAsyncComponent(() => import('./components/FirmwareCatalog.vue'))
const page = shallowRef(readPage())
const main = ref<HTMLElement>()
const uploading = ref(false)
const uploadPath = ref('')
const firmwareTitle = ref('')
const year = new Date().getFullYear()

function uploadState(busy: boolean) {
  uploading.value = busy
  // Keep the result (including copyable errors) if the user switched sections.
  if (busy) uploadPath.value = page.value.path
  else if (page.value.id === 'firmware') uploadPath.value = ''
}

function readPage() {
  const legacy = location.hash === '#home' ? home : pages.find(item => location.hash === '#' + item.id)
  if (legacy) {
    history.replaceState(history.state, '', legacy.path + location.search)
    return legacy
  }
  return pageAt(location.pathname)
}

function changePage() {
  page.value = readPage()
  if (page.value.id === 'firmware' && uploadPath.value) {
    // Restore the installer without overwriting the catalog history entry.
    if (page.value.path !== uploadPath.value) {
      history.pushState(null, '', uploadPath.value + location.search)
      page.value = pageAt(uploadPath.value)
    }
    if (!uploading.value) uploadPath.value = ''
  }
  main.value?.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

function navigate(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const { pathname } = event.currentTarget as HTMLAnchorElement
  const path = pathname === firmware.path && uploadPath.value ? uploadPath.value : pathname
  // Keep the Vue app mounted so switching views doesn't interrupt a firmware upload.
  if (location.pathname !== path || location.hash) {
    history.pushState(null, '', path + location.search)
  }
  changePage()
}

onMounted(() => {
  window.addEventListener('popstate', changePage)
  window.addEventListener('hashchange', changePage)
  window.addEventListener('storage', syncTheme)
})
onUnmounted(() => {
  window.removeEventListener('popstate', changePage)
  window.removeEventListener('hashchange', changePage)
  window.removeEventListener('storage', syncTheme)
})

const themeKey = 'workshop-theme'
const light = ref(document.documentElement.dataset['theme'] === 'light')

function syncTheme(event: StorageEvent) {
  if (event.key === themeKey || event.key === null) light.value = event.newValue === 'light'
}

function switchTheme() {
  light.value = !light.value
  try {
    localStorage.setItem(themeKey, light.value ? 'light' : 'dark')
  } catch { /* The theme can still change for this visit. */ }
}

watchEffect(() => {
  document.documentElement.dataset['theme'] = light.value ? 'light' : 'dark'
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (color) color.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
})

watchEffect(() => {
  const title = page.value.id === 'firmware' && firmwareTitle.value ? firmwareTitle.value : page.value.title
  document.title = title + ' · The Last Outpost Workshop'
})
</script>

<template>
  <a href="#main" class="skip-link" @click.prevent="main?.focus()">Skip to content</a>
  <header class="site-header">
    <div class="container-pad header-inner">
      <a :href="home.path" class="brand" aria-label="The Last Outpost Workshop home" @click="navigate">
        <img src="/favicon.svg" width="42" height="46" alt="" />
        <span>The Last Outpost<span class="brand-subtitle">Workshop</span></span>
      </a>

      <nav class="primary-nav" aria-label="Main">
        <a v-for="item in pages" :key="item.id" :href="item.path" @click="navigate"
          :aria-current="item.id === page.id ? 'page' : undefined">
          <component :is="icons[item.id]" :size="18" aria-hidden="true" />
          {{ item.title }}
          <span v-if="item.id === 'firmware' && uploading" class="activity-dot" aria-label="Uploading" />
        </a>
      </nav>

      <div class="header-actions flex items-center">
        <a :href="github" class="icon-button social" target="_blank" rel="noopener noreferrer"
          title="GitHub" aria-label="Workshop on GitHub"><BrandIcon brand="github" /></a>
        <a :href="youtube" class="icon-button social" target="_blank" rel="noopener noreferrer"
          title="YouTube" aria-label="Workshop on YouTube"><BrandIcon brand="youtube" /></a>
        <button class="icon-button" type="button" :aria-label="light ? 'Switch to dark mode' : 'Switch to light mode'"
          :title="light ? 'Switch to dark mode' : 'Switch to light mode'" @click="switchTheme">
          <Moon v-if="light" :size="20" aria-hidden="true" />
          <Sun v-else :size="20" aria-hidden="true" />
        </button>
        <SupportButtons />
      </div>
    </div>
  </header>

  <main id="main" ref="main" class="container-pad grow" tabindex="-1">
    <MakerTools v-show="page.id === 'tools'" :active="page.id === 'tools'" />
    <FirmwareCatalog v-if="page.id === 'firmware' || uploadPath" v-show="page.id === 'firmware'"
      :active="page.id === 'firmware'" :path="uploadPath || page.path"
      @busy="uploadState" @navigate="navigate" @title="firmwareTitle = $event" />

    <section v-if="page.id === 'missing'" class="space-y-5">
      <h1>Page not found</h1>
      <a :href="home.path" class="button primary" @click="navigate">Workshop home</a>
    </section>

    <section v-if="page.id === 'about'" aria-labelledby="about-heading">
      <header class="page-heading">
        <h1 id="about-heading">About the Workshop</h1>
      </header>
      <div class="panel about-panel grid items-center gap-8 p-6 sm:p-9 md:grid-cols-[15rem_1fr]">
        <img src="/portrait.webp" alt="The Last Outpost Workshop creator" width="384" height="384"
          class="mx-auto w-44 rounded-xl md:w-full" />
        <div>
          <h2>From prop building to programming</h2>
          <p class="mt-3">I started building Star Wars props and soon found myself programming microcontrollers
            to bring them to life. That’s how The Last Outpost Workshop began.</p>
          <p class="mt-3">Here I share the tools and tutorials I make while working on Arduino and ESP32 projects.
            You can watch the builds on YouTube, explore the code on GitHub, or support the next project.</p>
          <div class="mt-6 flex flex-wrap gap-3">
            <a class="button primary" :href="youtube" target="_blank" rel="noopener noreferrer">
              <BrandIcon brand="youtube" /> YouTube
            </a>
            <a class="button" :href="github" target="_blank" rel="noopener noreferrer">
              <BrandIcon brand="github" /> GitHub
            </a>
            <SupportButtons />
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container-pad flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-6">
      <p>© {{ year }} The Last Outpost Workshop</p>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
        <a :href="github" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight :size="14" /></a>
        <a :href="youtube" target="_blank" rel="noopener noreferrer">YouTube <ArrowUpRight :size="14" /></a>
        <a :href="coffee" target="_blank" rel="noopener noreferrer">Buy me a coffee <ArrowUpRight :size="14" /></a>
        <a :href="paypal" target="_blank" rel="noopener noreferrer">Donate via PayPal <ArrowUpRight :size="14" /></a>
      </div>
    </div>
  </footer>
</template>

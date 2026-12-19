<script setup lang="ts">
import { Coffee } from '@lucide/vue'
import { coffee, paypal } from '../tools'
</script>

<template>
  <a :href="coffee" class="button coffee" target="_blank" rel="noopener noreferrer"
    aria-label="Buy me a coffee" title="Buy me a coffee">
    <Coffee :size="17" aria-hidden="true" /> <span>Buy me a coffee</span>
  </a>
  <a :href="paypal" class="button paypal" target="_blank" rel="noopener noreferrer"
    aria-label="Donate via PayPal" title="Donate via PayPal">
    <svg width="17" height="18" viewBox="0 0 24 26" aria-hidden="true">
      <path fill="#0070e0" d="M8.7 6h8.1c4.4 0 6.4 2.4 5.6 6.4-.8 4.3-3.6 6.7-8.1 6.7h-1.6l-.9 5.2a.9.9 0 0 1-.9.7H6.6a.6.6 0 0 1-.6-.7Z" />
      <path fill="#003087" d="M5.3 1h8.2c4.3 0 6.4 2.4 5.6 6.5-.8 4.3-3.7 6.6-8.2 6.6H9.2l-.9 5.2a.9.9 0 0 1-.9.7H3a.6.6 0 0 1-.6-.7L4.4 1.8a.9.9 0 0 1 .9-.8Z" />
    </svg>
    <span>PayPal</span>
  </a>
</template>

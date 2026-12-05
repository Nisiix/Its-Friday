<script setup lang="ts">
import {t} from '../i18n.ts';import {theme,effectiveTheme} from '../state.ts';
// The browser cross-fades the two themes where it can; elsewhere the change is immediate.
function flip(){const next=effectiveTheme.value==='dark'?'light':'dark',set=()=>{theme.value=next;},doc=document as Document&{startViewTransition?:(f:()=>void)=>unknown};if(doc.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)doc.startViewTransition(set);else set();}
</script>
<template>
 <button type="button" class="theme-toggle" role="switch" :aria-checked="effectiveTheme==='dark'" :aria-label="t('darkMode')" :title="t('darkMode')" @click="flip">
  <span class="theme-thumb"><svg v-if="effectiveTheme==='dark'" class="theme-glyph" data-icon="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg><svg v-else class="theme-glyph" data-icon="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg></span>
 </button>
</template>

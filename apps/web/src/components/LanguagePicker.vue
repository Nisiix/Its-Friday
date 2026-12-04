<script setup lang="ts">
import {onMounted,onUnmounted,ref} from 'vue';
import {language,locales,t} from '../i18n.ts';
import type {Locale} from '../../../../packages/contracts/src/index.ts';
const open=ref(false),picker=ref<HTMLElement>(),trigger=ref<HTMLButtonElement>();
function close(focus=false){open.value=false;if(focus)trigger.value?.focus();}
function select(code:Locale){language.value=code;close(true);}
function outside(event:PointerEvent){if(!picker.value?.contains(event.target as Node))close();}
function focusOut(event:FocusEvent){if(!picker.value?.contains(event.relatedTarget as Node|null))close();}
onMounted(()=>document.addEventListener('pointerdown',outside));
onUnmounted(()=>document.removeEventListener('pointerdown',outside));
</script>
<template>
 <div ref="picker" class="language-picker" @keydown.esc.prevent.stop="close(true)" @focusout="focusOut">
  <button ref="trigger" type="button" class="language-trigger" :aria-label="t('language')" :title="locales[language]" :aria-expanded="open" aria-controls="language-options" @click="open=!open">
   <img class="language-flag" :src="`/flags/${language}.svg`" alt="" aria-hidden="true"><span>{{language.toUpperCase()}}</span>
   <svg class="language-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m3 4.5 3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>
  <ul v-show="open" id="language-options" class="language-options" :aria-label="t('language')">
   <li v-for="(name,code) in locales" :key="code"><button type="button" :aria-label="name" :aria-current="language===code?'true':undefined" @click="select(code)"><img class="language-flag" :src="`/flags/${code}.svg`" alt="" aria-hidden="true"><span>{{code.toUpperCase()}}</span><span class="language-name">{{name}}</span></button></li>
  </ul>
 </div>
</template>

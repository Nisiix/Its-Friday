<script setup lang="ts">
import{computed,watch}from'vue';import{t,language}from'../i18n.ts';import{effectiveTheme}from'../state.ts';
declare const __BUILD_REVISION__:string;// v-model: the parent hides its heading while there is no video for this language and theme.
const exists=defineModel<boolean>({default:false});const base=computed(()=>`/tutorial/${__BUILD_REVISION__}/${language.value}/${effectiveTheme.value}`);let sequence=0;
watch(base,async value=>{const n=++sequence;exists.value=false;try{const r=await fetch(`${value}/manifest.json`);const m=await r.json();if(n===sequence)exists.value=r.ok&&m.revision===__BUILD_REVISION__;}catch{}},{immediate:true});
</script>
<template><div v-if="exists" class="video"><video :key="base" controls preload="none" :poster="`${base}/poster.png`" :aria-label="t('tutorial')"><source :src="`${base}/tutorial.mp4`" type="video/mp4"><track kind="captions" :src="`${base}/captions.vtt`" :srclang="language" :label="language" default></video><a :href="`${base}/transcript.txt`">{{t('transcript')}}</a></div></template>

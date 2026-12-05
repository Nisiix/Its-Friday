<script setup lang="ts">
import{t,language}from'../i18n.ts';import{useTutorial}from'../landing.ts';
const{tutorialBase:base,hasTutorial}=useTutorial();
</script>
<template><div v-if="hasTutorial" class="video"><video :key="base" controls preload="none" :poster="`${base}/poster.png`" :aria-label="t('tutorial')"><source :src="`${base}/tutorial.mp4`" type="video/mp4"><track kind="captions" :src="`${base}/captions.vtt`" :srclang="language" :label="language" default></video><a :href="`${base}/transcript.txt`">{{t('transcript')}}</a></div></template>

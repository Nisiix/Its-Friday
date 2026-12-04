<script setup lang="ts">
import {t} from '../i18n.ts';import {installed,installPrompt,install} from '../pwa.ts';import{run,busy}from'../state.ts';
</script>
<template><section v-if="!installed" class="panel"><h2>{{t('installApp')}}</h2><p>{{t('installHelp')}}</p><button v-if="installPrompt" class="primary" :disabled="busy" @click="run(install)">{{t('installApp')}}</button><p v-else>{{t('installManual')}}</p></section></template>

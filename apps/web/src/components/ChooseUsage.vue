<script setup lang="ts">
import {useRouter} from 'vue-router';import {t} from '../i18n.ts';import {api,run,busy,profile} from '../state.ts';
const router=useRouter();
async function choose(usage:'individual'|'collective'){await run(async()=>{profile.value=await api('/me/profile','PATCH',{usage});if(usage==='collective')await router.push('/app/gruppo');});}
</script>
<template><section class="panel usage-choice"><h2>{{t('usageTitle')}}</h2><div class="usage-options"><button type="button" :disabled="busy" @click="choose('individual')"><strong>{{t('usageIndividual')}}</strong><span>{{t('usageIndividualHelp')}}</span></button><button type="button" :disabled="busy" @click="choose('collective')"><strong>{{t('usageCollective')}}</strong><span>{{t('usageCollectiveHelp')}}</span></button></div><p class="muted">{{t('usageHelp')}}</p></section></template>

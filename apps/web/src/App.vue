<script setup lang="ts">
import {onMounted,onUnmounted,watch,nextTick} from 'vue';import {online} from './pwa.ts';
import {t} from './i18n.ts';
import LanguagePicker from './components/LanguagePicker.vue';
import {activeId,profile,token,theme,effectiveTheme,bootstrap,error,notice,loadGroup} from './state.ts';
let timer:ReturnType<typeof setInterval>;
onMounted(()=>{bootstrap().catch(()=>{});timer=setInterval(()=>{if(token.value&&activeId.value)loadGroup().catch(()=>{});},30000);document.addEventListener('visibilitychange',visible);});
onUnmounted(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible);});
// A long form hides the message at the top: bring it into view.
watch(error,v=>{if(v)nextTick(()=>document.querySelector('.message.error')?.scrollIntoView({block:'nearest'}));});
function visible(){if(!document.hidden&&token.value)loadGroup().catch(()=>{});}
</script>
<template>
 <a class="skip" href="#content">{{t('skipToContent')}}</a>
 <header class="topbar">
  <RouterLink class="brand" :to="token?'/app':'/'">It's Friday<span class="brand-dot" aria-hidden="true">●</span></RouterLink>
  <div class="account">
   <div class="header-preferences">
    <LanguagePicker/>
    <div v-if="!token" class="theme-picker" :title="`${t('theme')}: ${t(theme)}`">
     <svg v-if="effectiveTheme==='dark'" class="theme-glyph" data-icon="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg>
     <svg v-else class="theme-glyph" data-icon="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
     <select v-model="theme" class="theme-select" :aria-label="t('theme')"><option value="system">{{t('system')}}</option><option value="light">{{t('light')}}</option><option value="dark">{{t('dark')}}</option></select>
    </div>
   </div>
   <RouterLink v-if="!token" class="button primary login-link" to="/accedi">{{t('login')}}</RouterLink>
   <RouterLink v-else to="/app/impostazioni" class="avatar-link" :aria-label="t('profile')"><img :src="profile?.avatarUrl||'/avatar.svg'" alt="" referrerpolicy="no-referrer" @error="profile!.avatarUrl=''"/></RouterLink>
  </div>
 </header>
 <div :class="{'workspace-layout':token}">
  <aside v-if="token" class="workspace-sidebar"><nav class="side-nav" :aria-label="t('mainNav')"><RouterLink to="/app">{{t('dashboard')}}</RouterLink><RouterLink to="/app/miei-ordini">{{t('mine')}}</RouterLink><RouterLink to="/app/gruppo">{{t('group')}}</RouterLink><RouterLink to="/app/impostazioni">{{t('settings')}}</RouterLink><RouterLink to="/app/guida">{{t('guide')}}</RouterLink><label class="side-theme">{{t('theme')}}<select v-model="theme"><option value="system">{{t('system')}}</option><option value="light">{{t('light')}}</option><option value="dark">{{t('dark')}}</option></select></label></nav></aside>
  <main id="content" tabindex="-1"><p v-if="error" class="message error" role="alert">{{error}}<button class="text-button" @click="error=''">{{t('close')}}</button></p><p v-if="notice" class="message success" role="status">{{notice}}</p><p v-if="!online" class="message" role="status">{{t('offlineHelp')}}</p><RouterView/></main>
 </div>
 <footer><RouterLink class="brand small" to="/">It's Friday</RouterLink><span>{{t('forwhom')}}</span><RouterLink to="/privacy">{{t('privacy')}}</RouterLink><RouterLink to="/elimina-account">{{t('deleteAccount')}}</RouterLink></footer>
</template>

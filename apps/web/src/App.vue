<script setup lang="ts">
import {onMounted,onUnmounted,watch,nextTick} from 'vue';import {online} from './pwa.ts';
import {t} from './i18n.ts';
import LanguagePicker from './components/LanguagePicker.vue';import ThemeToggle from './components/ThemeToggle.vue';import TownPicker from './components/TownPicker.vue';import PublicMenu from './components/PublicMenu.vue';
import {activeId,profile,token,bootstrap,error,notice,loadGroup} from './state.ts';import {useLandingSections,goToSection} from './landing.ts';
let timer:ReturnType<typeof setInterval>;
onMounted(()=>{bootstrap().catch(()=>{});timer=setInterval(()=>{if(token.value&&activeId.value)loadGroup().catch(()=>{});},30000);document.addEventListener('visibilitychange',visible);});
onUnmounted(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible);});
// A long form hides the message at the top: bring it into view.
watch(error,v=>{if(v)nextTick(()=>document.querySelector('.message.error')?.scrollIntoView({block:'nearest'}));});
// The menu, one entry per page: `icon` is the inside of a 24x24 outline drawing.
const pages=[
 {to:'/app',label:'dashboard',icon:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'},
 {to:'/app/miei-ordini',label:'mine',icon:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'},
 {to:'/app/gruppo',label:'group',icon:'<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5 5.5"/>'},
 {to:'/app/impostazioni',label:'settings',icon:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'},
 {to:'/app/guida',label:'guide',icon:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7"/><path d="M12 17h.01"/>'},
];
const landingSections=useLandingSections();
function visible(){if(!document.hidden&&token.value)loadGroup().catch(()=>{});}
</script>
<template>
 <a class="skip" href="#content">{{t('skipToContent')}}</a>
 <header class="topbar">
  <TownPicker v-if="token" class="topbar-side"/>
  <!-- On a phone the town takes the place of the brand once signed in. -->
  <RouterLink class="brand" :class="{'wide-only':token}" :to="token?'/app':'/'">It's Friday<span class="brand-dot" aria-hidden="true">●</span></RouterLink>
  <!-- Signed out, the landing sections: here on a wide screen, in the side menu of PublicMenu up to 1150px. -->
  <nav v-if="!token" class="public-links header-wide" :aria-label="t('publicNav')"><RouterLink v-for="s in landingSections" :key="s.id" :to="{path:'/',hash:`#${s.id}`}" @click="goToSection(s.id)">{{t(s.label)}}</RouterLink></nav>
  <div class="topbar-side topbar-tools">
   <!-- Signed in, the theme is chosen in Settings: here it is offered only before the login. -->
   <ThemeToggle v-if="!token" class="header-wide"/>
   <LanguagePicker :class="{'header-wide':!token}"/>
   <RouterLink v-if="!token" class="button primary login-link" to="/accedi">{{t('loginShort')}}</RouterLink>
   <PublicMenu v-if="!token"/>
   <RouterLink v-else to="/app/impostazioni" class="avatar-link" :aria-label="t('profile')"><img :src="profile?.avatarUrl||'/avatar.svg'" alt="" referrerpolicy="no-referrer" @error="profile!.avatarUrl=''"/></RouterLink>
  </div>
 </header>
 <nav v-if="token" class="dock" :aria-label="t('mainNav')">
  <!-- A group order belongs to «Oggi». -->
  <RouterLink v-for="p in pages" :key="p.to" :to="p.to" :class="{'router-link-exact-active':p.to==='/app'&&$route.path.startsWith('/gruppi/')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="p.icon"></svg>{{t(p.label)}}</RouterLink>
 </nav>
 <main id="content" tabindex="-1">
  <p v-if="error" class="message error" role="alert">{{error}}<button class="text-button" @click="error=''">{{t('close')}}</button></p>
  <p v-if="notice" class="message success" role="status">{{notice}}</p>
  <p v-if="!online" class="message" role="status">{{t('offlineHelp')}}</p>
  <RouterView/>
 </main>
 <footer :class="{'above-dock':token}"><RouterLink class="brand small" to="/">It's Friday</RouterLink><span>{{t('forwhom')}}</span><RouterLink to="/privacy">{{t('privacy')}}</RouterLink><RouterLink to="/elimina-account">{{t('deleteAccount')}}</RouterLink></footer>
</template>

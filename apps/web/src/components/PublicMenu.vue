<script setup lang="ts">
import {onMounted,onUnmounted,ref} from 'vue';import {t,language,locales} from '../i18n.ts';import {useLandingSections,goToSection} from '../landing.ts';import ThemeToggle from './ThemeToggle.vue';
// Signed out, up to 1150px: the header keeps the brand and the login, and the rest of the header moves into this panel.
const landingSections=useLandingSections(),drawer=ref<HTMLDialogElement>(),wide=matchMedia('(min-width: 1151px)');
function close(){drawer.value?.close();}
// A tap on the dimmed page lands on the dialog itself, outside its content.
function closeOutside(event:MouseEvent){if(event.target===drawer.value)close();}
// Wider than the panel's breakpoint, the header shows the same things again.
onMounted(()=>wide.addEventListener('change',close));
onUnmounted(()=>wide.removeEventListener('change',close));
</script>
<template>
 <button type="button" class="menu-button header-narrow" :aria-label="t('openMenu')" aria-haspopup="dialog" @click="drawer?.showModal()"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
 <dialog ref="drawer" class="drawer" :aria-label="t('mainNav')" @click="closeOutside">
  <div class="drawer-body">
   <div class="drawer-head"><RouterLink class="brand" to="/" @click="close">It's Friday<span class="brand-dot" aria-hidden="true">●</span></RouterLink><button type="button" class="menu-button" :aria-label="t('close')" @click="close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
   <nav class="drawer-nav" :aria-label="t('publicNav')"><RouterLink v-for="s in landingSections" :key="s.id" class="drawer-link" :to="{path:'/',hash:`#${s.id}`}" @click="close();goToSection(s.id)"><svg class="drawer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="s.icon"></svg>{{t(s.label)}}</RouterLink></nav>
   <div class="drawer-settings">
    <div class="setting-row"><span>{{t('darkMode')}}</span><ThemeToggle/></div>
    <div class="setting-row"><label for="drawer-language">{{t('language')}}</label><select id="drawer-language" class="drawer-select" v-model="language"><option v-for="(name,code) in locales" :key="code" :value="code">{{name}}</option></select></div>
   </div>
   <RouterLink class="button primary drawer-login" to="/accedi" @click="close">{{t('login')}}</RouterLink>
   <p class="drawer-legal"><RouterLink class="drawer-legal-link" to="/privacy" @click="close">{{t('privacy')}}</RouterLink><RouterLink class="drawer-legal-link" to="/elimina-account" @click="close">{{t('deleteAccount')}}</RouterLink></p>
  </div>
 </dialog>
</template>

<script setup lang="ts">
import {onMounted,onUnmounted,ref,nextTick} from 'vue';import {t} from '../i18n.ts';import {profile,api,notice,run} from '../state.ts';import {searchTowns,nearestTown,type Town} from '../towns.ts';
const open=ref(false),picker=ref<HTMLElement>(),trigger=ref<HTMLButtonElement>(),input=ref<HTMLInputElement>(),search=ref(''),results=ref<Town[]>([]),index=ref(-1),status=ref(''),found=ref<Town>();
function close(focus=false){open.value=false;results.value=[];status.value='';found.value=undefined;if(focus)trigger.value?.focus();}
async function toggle(){if(open.value)return close();open.value=true;search.value='';await nextTick();input.value?.focus();}
async function find(){found.value=undefined;results.value=await searchTowns(search.value);index.value=-1;}
async function save(code:string){await run(async()=>{profile.value=await api('/me/profile','PATCH',{municipalityCode:code});});const name=profile.value?.municipalityName;close(true);if(code&&profile.value?.municipalityCode===code&&name)notice.value=t('townSaved',{name});}
function keyboard(e:KeyboardEvent){if(e.key==='ArrowDown'){e.preventDefault();index.value=Math.min(index.value+1,results.value.length-1);}if(e.key==='ArrowUp'){e.preventDefault();index.value=Math.max(0,index.value-1);}if(e.key==='Enter'&&results.value[index.value]){e.preventDefault();save(results.value[index.value].code);}}
function locate(){
 if(!navigator.geolocation){status.value=t('locationFailed');return;}
 status.value=t('locating');found.value=undefined;results.value=[];
 navigator.geolocation.getCurrentPosition(async p=>{try{const town=await nearestTown(p.coords.latitude,p.coords.longitude);if(!open.value)return;if(town){found.value=town;status.value=t('locationFound',{name:town.name});}else status.value=t('locationFailed');}catch{status.value=t('locationFailed');}},
  e=>{status.value=t(e.code===e.PERMISSION_DENIED?'locationDenied':'locationFailed');},{enableHighAccuracy:false,timeout:10000,maximumAge:600000});
}
function outside(event:PointerEvent){if(!picker.value?.contains(event.target as Node))close();}
onMounted(()=>document.addEventListener('pointerdown',outside));onUnmounted(()=>document.removeEventListener('pointerdown',outside));
</script>
<template>
 <div ref="picker" class="town-picker" @keydown.esc.prevent.stop="close(true)">
  <button ref="trigger" type="button" class="town-trigger" :aria-label="`${t('townPref')}: ${profile?.municipalityName||t('townPrefNone')}`" :aria-expanded="open" aria-controls="town-panel" @click="toggle">
   <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg><span class="town-name">{{profile?.municipalityName||t('townPrefNone')}}</span>
  </button>
  <div v-if="open" id="town-panel" class="town-panel" role="dialog" :aria-label="t('townPref')">
   <p class="town-title"><strong>{{t('townPref')}}</strong></p>
   <button type="button" class="town-locate" @click="locate"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>{{t('useLocation')}}</button>
   <p v-if="status" class="town-status" role="status">{{status}}</p>
   <button v-if="found" type="button" class="primary" @click="save(found.code)">{{t('save')}} {{found.name}} ({{found.province}})</button>
   <div class="field"><label for="town-pref-search">{{t('town')}}</label><div class="combobox"><input id="town-pref-search" ref="input" v-model="search" role="combobox" :aria-expanded="results.length>0" aria-controls="town-pref-options" :aria-activedescendant="index>=0?`town-pref-${index}`:undefined" aria-describedby="town-pref-help" autocomplete="off" @input="find" @keydown="keyboard"><ul v-if="results.length" id="town-pref-options" role="listbox"><li v-for="(c,i) in results" :id="`town-pref-${i}`" role="option" :aria-selected="i===index" @mousedown.prevent="save(c.code)">{{c.name}} ({{c.province}}), {{c.region}}</li></ul></div><p id="town-pref-help" class="muted field-help">{{t('townPrefHelp')}}</p></div>
   <button v-if="profile?.municipalityCode" type="button" class="text-button" @click="save('')">{{t('townPrefRemove')}}</button>
  </div>
 </div>
</template>

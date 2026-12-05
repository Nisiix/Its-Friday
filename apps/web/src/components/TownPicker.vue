<script setup lang="ts">
import {onMounted,onUnmounted,ref,nextTick,watch} from 'vue';import {t} from '../i18n.ts';import {profile,api,notice,run,busy} from '../state.ts';import {useTownSearch,nearbyTowns,townPickerRequests,type Town} from '../towns.ts';
const open=ref(false),picker=ref<HTMLElement>(),trigger=ref<HTMLButtonElement>(),input=ref<HTMLInputElement>(),status=ref(''),nearby=ref<Town[]>([]);
// A position can answer after the panel was closed or asked again: only the latest request may write.
let locateSequence=0;
const {search,results,index,find,keyboard}=useTownSearch(()=>'town-pref',town=>save(town.code));
// Opened from a form, focus goes back to the button that asked for it instead of the header.
let returnTo:HTMLElement|undefined;
function close(focus=false){locateSequence++;open.value=false;results.value=[];status.value='';nearby.value=[];const back=returnTo?.isConnected?returnTo:trigger.value;returnTo=undefined;if(focus)back?.focus();}
async function toggle(){if(open.value)return close();open.value=true;search.value='';await nextTick();input.value?.focus();}
watch(townPickerRequests,()=>{if(open.value)return;const from=document.activeElement;returnTo=from instanceof HTMLElement&&from!==document.body?from:undefined;toggle();});
async function save(code:string){if(busy.value)return;await run(async()=>{profile.value=await api('/me/profile','PATCH',{municipalityCode:code});});const name=profile.value?.municipalityName;close(true);if(code&&profile.value?.municipalityCode===code&&name)notice.value=t('townSaved',{name});}
function locate(){
 const sequence=++locateSequence,current=()=>sequence===locateSequence,fail=(key:string)=>{if(current()){nearby.value=[];status.value=t(key);}};
 if(!navigator.geolocation)return fail('locationFailed');
 status.value=t('locating');nearby.value=[];results.value=[];
 navigator.geolocation.getCurrentPosition(async p=>{
  // A failed download of the town centres is reported like a position that cannot be read.
  try{const towns=await nearbyTowns(p.coords.latitude,p.coords.longitude);if(!current())return;if(!towns.length)return fail('locationOutside');nearby.value=towns;status.value=t('locationFound',{name:towns[0].name});}catch{fail('locationFailed');}
 },e=>fail(e.code===e.PERMISSION_DENIED?'locationDenied':'locationFailed'),{enableHighAccuracy:false,timeout:10000,maximumAge:600000});
}
function focusOut(event:FocusEvent){if(event.relatedTarget&&!picker.value?.contains(event.relatedTarget as Node))close();}
function outside(event:PointerEvent){if(!picker.value?.contains(event.target as Node))close();}
onMounted(()=>document.addEventListener('pointerdown',outside));onUnmounted(()=>document.removeEventListener('pointerdown',outside));
</script>
<template>
 <div ref="picker" class="town-picker" @keydown.esc.prevent.stop="close(true)" @focusout="focusOut">
  <button ref="trigger" type="button" class="town-trigger" :aria-label="`${t('townPref')}: ${profile?.municipalityName||t('townPrefNone')}`" :aria-expanded="open" aria-controls="town-panel" @click="toggle">
   <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg><span class="town-name">{{profile?.municipalityName||t('townPrefNone')}}</span>
  </button>
  <div v-if="open" id="town-panel" class="town-panel" role="dialog" :aria-label="t('townPref')">
   <p><strong>{{t('townPref')}}</strong><template v-if="profile?.municipalityName">: {{profile.municipalityName}}</template></p>
   <button type="button" @click="locate"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>{{t('useLocation')}}</button>
   <p v-if="status" class="muted" role="status">{{status}}</p>
   <div v-if="nearby.length" class="town-nearby"><button v-for="(c,i) in nearby" :key="c.code" type="button" :class="{primary:!i}" @click="save(c.code)">{{t('save')}} {{c.name}} ({{c.province}})</button></div>
   <div class="field"><label for="town-pref-search">{{t('town')}}</label><div class="combobox"><input id="town-pref-search" ref="input" v-model="search" role="combobox" :aria-expanded="results.length>0" aria-controls="town-pref-options" :aria-activedescendant="index>=0?`town-pref-${index}`:undefined" aria-describedby="town-pref-help" autocomplete="off" @input="nearby=[];find()" @keydown="keyboard"><ul v-if="results.length" id="town-pref-options" role="listbox"><li v-for="(c,i) in results" :key="c.code" :id="`town-pref-${i}`" role="option" :aria-selected="i===index" @mousedown.prevent="save(c.code)">{{c.name}} ({{c.province}}), {{c.region}}</li></ul></div><p id="town-pref-help" class="muted field-help">{{t('townPrefHelp')}}</p></div>
   <button v-if="profile?.municipalityCode" type="button" class="text-button" @click="save('')">{{t('townPrefRemove')}}</button>
  </div>
 </div>
</template>

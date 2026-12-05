<script setup lang="ts">
import {ref,computed,watch} from 'vue';import {t} from '../i18n.ts';import {activeId,api,profile} from '../state.ts';import {normalizeSearch,venueNameFromLink} from '../../../../packages/contracts/src/index.ts';import {searchTowns,type Town} from '../towns.ts';
const model=defineModel<Record<string,any>>({required:true});const search=ref(model.value.municipalityName??''),results=ref<Town[]>([]),index=ref(-1);
async function find(){results.value=await searchTowns(search.value);index.value=-1;}
// The town saved as a preference fills an empty form; it can still be changed for a single venue.
function prefill(fresh:boolean){const p=profile.value;if(p?.municipalityCode&&!model.value.municipalityCode&&(fresh||!search.value)){model.value.municipalityCode=p.municipalityCode;model.value.municipalityName=p.municipalityName;search.value=p.municipalityName??'';}}
watch(model,()=>prefill(true),{immediate:true});watch(()=>profile.value?.municipalityCode,()=>prefill(false));
// Venues the group already used with a similar name in the same town: picking one reuses it instead of creating a double.
const suggestions=ref<any[]>([]);let suggestionSequence=0;
watch(()=>[activeId.value,model.value.name,model.value.municipalityCode],(_value,_old,cleanup)=>{
 const seq=++suggestionSequence,gid=activeId.value;suggestions.value=[];
 if(!gid||model.value.reuseVenueId||normalizeSearch(model.value.name??'').length<2||!model.value.municipalityCode)return;
 const controller=new AbortController(),timer=setTimeout(async()=>{
  try{const params=new URLSearchParams({q:model.value.name,municipalityCode:model.value.municipalityCode});const found=await api('/groups/'+gid+'/venue-suggestions?'+params,'GET',undefined,controller.signal);if(seq===suggestionSequence&&gid===activeId.value)suggestions.value=found;}catch{}
 },200);
 cleanup(()=>{clearTimeout(timer);controller.abort();});
});
function reuse(v:any){model.value={...v,reuseVenueId:v.id};suggestions.value=[];}
// A different name or menu link is a different venue for the server: drop the explicit reuse.
function identityChanged(){delete model.value.reuseVenueId;}
function choose(c:Town){delete model.value.reuseVenueId;model.value.municipalityCode=c.code;model.value.municipalityName=c.name;search.value=c.name;results.value=[];}
function keyboard(e:KeyboardEvent){if(e.key==='ArrowDown'){e.preventDefault();index.value=Math.min(index.value+1,results.value.length-1);}if(e.key==='ArrowUp'){e.preventDefault();index.value=Math.max(0,index.value-1);}if(e.key==='Enter'&&results.value[index.value]){e.preventDefault();choose(results.value[index.value]);}if(e.key==='Escape')results.value=[];}
watch(()=>model.value.municipalityName,v=>{if(v)search.value=v;});
// The link of a delivery platform names the venue: follow it until the person types a name of their own.
let filled='';const linkName=computed(()=>venueNameFromLink(model.value.menuUrl??''));
watch(linkName,n=>{if(!model.value.name||model.value.name===filled)model.value.name=filled=n;});
</script>
<template><div class="field"><label :for="`town-${$.uid}`">{{t('town')}}</label><div class="combobox"><input :id="`town-${$.uid}`" v-model="search" role="combobox" :aria-expanded="results.length>0" :aria-controls="`town-options-${$.uid}`" :aria-activedescendant="index>=0?`town-${$.uid}-${index}`:undefined" :aria-describedby="`town-help-${$.uid}`" autocomplete="off" required @input="model.municipalityCode='';delete model.reuseVenueId;find()" @keydown="keyboard"><ul v-if="results.length" :id="`town-options-${$.uid}`" role="listbox"><li v-for="(c,i) in results" :id="`town-${$.uid}-${i}`" role="option" :aria-selected="i===index" @mousedown.prevent="choose(c)">{{c.name}} ({{c.province}}), {{c.region}}</li></ul></div><p :id="`town-help-${$.uid}`" class="muted field-help">{{t('townHelp')}}</p></div><div class="field"><label :for="`menu-${$.uid}`">{{t('menu')}}</label><input :id="`menu-${$.uid}`" v-model="model.menuUrl" type="url" required placeholder="https://…" @input="identityChanged" :aria-describedby="`menu-help-${$.uid}`"><p :id="`menu-help-${$.uid}`" class="muted field-help">{{t('menuHelp')}}</p></div><div class="field"><label :for="`name-${$.uid}`">{{t('venueName')}}</label><input :id="`name-${$.uid}`" v-model="model.name" :required="!linkName" maxlength="160" :aria-describedby="`name-help-${$.uid}`" @input="identityChanged"><p :id="`name-help-${$.uid}`" class="muted field-help">{{t('venueNameHelp')}}</p></div><section v-if="suggestions.length" class="venue-suggestions" :aria-label="t('existingVenues')"><p><strong>{{t('existingVenues')}}</strong></p><p class="muted">{{t('existingVenuesHelp')}}</p><ul><li v-for="v in suggestions" :key="v.id"><button type="button" @click="reuse(v)">{{v.name}} · {{v.municipalityName}}<span v-if="v.menuUrl"> · {{v.menuUrl}}</span></button></li></ul></section></template>

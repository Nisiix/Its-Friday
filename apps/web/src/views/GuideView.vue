<script setup lang="ts">
import {computed,ref,watch,onUnmounted} from 'vue';import TutorialPlayer from '../components/TutorialPlayer.vue';import {useTutorial} from '../landing.ts';import {t} from '../i18n.ts';import {group,api,activeId,profile} from '../state.ts';
const linked=ref(false),{hasTutorial}=useTutorial();let sequence=0;
watch(()=>[group.value?.group.id,group.value?.isCreator],async()=>{
 const request=++sequence,gid=activeId.value;linked.value=false;
 if(!group.value?.isCreator||group.value.group.id!==gid)return;
 try{const result=await api(`/groups/${gid}/workspace`);if(request===sequence&&gid===activeId.value)linked.value=!!result.connection;}catch{}
},{immediate:true});
onUnmounted(()=>sequence++);
const matches=(title:string,body:string)=>!search.value||`${t(title)} ${t(body)}`.toLocaleLowerCase().includes(search.value.toLocaleLowerCase());
const questions=computed(()=>[
 {title:'faqPurchase',body:'purchase',link:'/app',action:'dashboard'},
 {title:'faqLogin',body:'faqLoginBody',link:'/app',action:'dashboard'},
 {title:'faqInvite',body:'faqInviteBody',link:'/app/gruppo',action:'group'},
 {title:'faqSheet',body:'faqSheetBody',link:group.value?.isCreator?'/app/impostazioni':'/app',action:group.value?.isCreator?'settings':'dashboard'},
 {title:'faqDeadline',body:'faqDeadlineBody',link:'/app',action:'dashboard'},
 {title:'faqAccepted',body:'faqAcceptedBody',link:'/app',action:'dashboard'},
 {title:'faqTurn',body:'faqTurnBody',link:'/app/gruppo',action:'group'},
 {title:'faqPoll',body:'faqPollBody',link:'/app',action:'dashboard'},
 {title:'faqNav',body:'faqNavBody'},
 {title:'faqTheme',body:'faqThemeBody'}
].filter(q=>matches(q.title,q.body)));
const pages:Record<string,string>={'/app':'dashboard','/app/miei-ordini':'mine','/app/gruppo':'group','/app/impostazioni':'settings'};
const search=ref('');const steps=computed(()=>[{id:'town',title:t('townPref'),body:t('guideTown'),done:!!profile.value?.municipalityCode},{id:'personal',title:t('personalOrder'),body:t('guidePersonal'),link:'/app/miei-ordini'},{id:'group',title:t('createGroup'),body:t('guideGroup'),link:'/app/gruppo',done:!!group.value},{id:'rotation',title:t('rotation'),body:t('guideRotation'),link:'/app/gruppo',done:!!group.value?.group.started},{id:'invite',title:t('invitation'),body:t('guideInvite'),link:'/app/gruppo',done:(group.value?.members.length??0)>1},{id:'choose',title:t('choose'),body:t('guideChoose'),link:'/app',done:!!group.value?.progress.orders},{id:'meal',title:t('yourMeal'),body:t('guideRequest'),link:'/app',done:!!group.value?.progress.mealRequest},{id:'review',title:t('mine'),body:t('guideMine'),link:'/app/miei-ordini',done:!!group.value?.progress.review},{id:'sheet',title:t('sheet'),body:t('sheetOptional'),link:'/app/impostazioni',done:linked.value}].filter(s=>!['group','rotation','invite'].includes(s.id)||!group.value||group.value.isAdmin).filter(s=>s.id!=='sheet'||group.value?.isCreator).map((s,i)=>({...s,number:i+1})).filter(s=>!search.value||`${s.title} ${s.body}`.toLowerCase().includes(search.value.toLowerCase())));
</script>
<template><article class="reading"><h1>{{t('guide')}}</h1><p class="lead">{{t('guideIntro')}}</p><input v-model="search" type="search" :placeholder="t('guideSearch')" :aria-label="t('guideSearch')"><section v-for="s in steps" :id="s.id" class="guide-step"><div><span class="checkmark" :class="{done:s.done}" aria-hidden="true">{{s.done?'✓':s.number}}</span><h2>{{s.title}}<span class="sr-only">: {{t(s.done?'stepComplete':'stepPending')}}</span></h2></div><p>{{s.body}}</p><RouterLink v-if="s.link" :to="s.link">{{t('openPage',{page:t(pages[s.link])})}}</RouterLink></section><section v-show="hasTutorial"><h2>{{t('tutorial')}}</h2><TutorialPlayer/></section><section><h2>{{t('faq')}}</h2><p v-if="!questions.length" class="muted">{{t('emptySearch')}}</p><details v-for="q in questions" :key="q.title"><summary>{{t(q.title)}}</summary><p>{{t(q.body)}}</p><RouterLink v-if="q.link" :to="q.link">{{t('openPage',{page:t(q.action)})}}</RouterLink></details></section></article></template>

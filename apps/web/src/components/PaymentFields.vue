<script setup lang="ts">
import {getCurrentInstance,watch} from 'vue';import {t} from '../i18n.ts';import {profile} from '../state.ts';import type {Member,Payment} from '../../../../packages/contracts/src/models.ts';
// Who pays a group order: each their own, or one member for everyone. The app only records it.
const model=defineModel<Payment>({required:true}),props=defineProps<{members:Member[];changing?:boolean}>(),uid=getCurrentInstance()!.uid;
// Switching to "one pays" proposes the person filling the form, if they are in the list.
watch(()=>model.value.mode,mode=>{if(mode==='one'&&!props.members.some(m=>m.id===model.value.payerId))model.value.payerId=props.members.find(m=>m.id===profile.value?.id)?.id;},{immediate:true});
</script>
<template><fieldset :aria-describedby="`payment-help-${uid}`"><legend>{{t('payment')}}</legend><label class="check"><input v-model="model.mode" type="radio" :name="`payment-${uid}`" value="each">{{t('paymentEach')}}</label><label class="check"><input v-model="model.mode" type="radio" :name="`payment-${uid}`" value="one">{{t('paymentOne')}}</label><label v-if="model.mode==='one'" class="field">{{t('payer')}}<select v-model="model.payerId" required><option v-for="m in members" :key="m.id" :value="m.id">{{m.name}}</option></select></label><p :id="`payment-help-${uid}`" class="muted">{{t('paymentHelp')}}<template v-if="changing"> {{t('paymentChangeHelp')}}</template></p></fieldset></template>

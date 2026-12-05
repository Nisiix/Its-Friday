<script setup lang="ts">
import {computed} from 'vue';import {t} from '../i18n.ts';import {profile} from '../state.ts';import type {Payment} from '../../../../packages/contracts/src/models.ts';
// Orders saved before the choice existed have no payment: each person paid their own.
const props=defineProps<{payment?:Payment}>();
const label=computed(()=>props.payment?.mode!=='one'?t('paymentEach'):props.payment.payerId===profile.value?.id?t('paidByYou'):t('paidByName',{name:props.payment.payerName??''}));
</script>
<template><p class="payment-line">{{t('payment')}}: <strong>{{label}}</strong></p></template>

<script setup lang="ts">
import{computed}from'vue';import{t}from'../i18n.ts';import{config}from'../state.ts';
const email=computed(()=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.value.privacyContact)?config.value.privacyContact:'');
const mail=computed(()=>`mailto:${encodeURIComponent(email.value)}?subject=${encodeURIComponent("It's Friday — "+t('deleteAccount'))}`);
</script>
<template><article class="reading"><p class="eyebrow">It's Friday</p><h1>{{t('deleteAccount')}}</h1><p>{{t('deleteAccountHelp')}}</p><p v-if="config.privacyController"><strong>{{config.privacyController}}</strong></p><a v-if="email" class="button primary" :href="mail">{{t('requestDeletion')}}</a><p v-else class="message">{{t('errorSetup')}}</p><p v-if="email" class="break-all">{{email}}</p><p>{{t('deleteAccountDetails')}}</p><RouterLink to="/privacy">{{t('privacy')}}</RouterLink></article></template>

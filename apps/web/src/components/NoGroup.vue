<script setup lang="ts">
import {t} from '../i18n.ts';
</script>
<template><section class="panel empty-group"><h2>{{t('noGroups')}}</h2><p>{{t('noGroupHelp')}}</p><RouterLink class="button primary" to="/app/gruppo">{{t('createGroup')}}</RouterLink></section></template>

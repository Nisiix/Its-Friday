<script setup lang="ts">
import {getCurrentInstance} from 'vue';import {t,weekdayName} from '../i18n.ts';import {WORKING_DAYS} from '../../../../packages/contracts/src/index.ts';
/** Days of the week the group lunches together (1 = Monday … 7 = Sunday); empty is the free frequency. */
const days=defineModel<number[]>({required:true});const help=`meal-days-${getCurrentInstance()!.uid}`;
const toggle=(day:number,on:boolean)=>{days.value=on?[...days.value,day].sort((a,b)=>a-b):days.value.filter(d=>d!==day);};
</script>
<template><fieldset class="meal-days" :aria-describedby="help"><legend>{{t('mealDays')}}</legend><div class="day-options"><label v-for="d in 7" :key="d" class="day-option"><input type="checkbox" :checked="days.includes(d)" :aria-label="weekdayName(d,'long')" @change="toggle(d,($event.target as HTMLInputElement).checked)"><span aria-hidden="true">{{weekdayName(d)}}</span></label></div><div class="day-presets"><button type="button" class="text-button" @click="days=[...WORKING_DAYS]">{{t('mealDaysWorkdays')}}</button><button type="button" class="text-button" @click="days=[]">{{t('mealDaysFree')}}</button></div><p :id="help" class="muted">{{t(days.length?'mealDaysHelp':'mealDaysFreeHelp')}}</p></fieldset></template>

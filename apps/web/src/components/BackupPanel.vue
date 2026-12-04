<script setup lang="ts">
import {ref} from 'vue';
import {useRouter} from 'vue-router';
import {t} from '../i18n.ts';
import {activeId,group,api,run,busy,notice,refresh,ApiError} from '../state.ts';
const router=useRouter(),backup=ref<any>(null),name=ref(''),filename=ref('');
async function download(){await run(async()=>{
  const data=await api(`/groups/${activeId.value}/backup`),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`its-friday-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});}
async function select(event:Event){backup.value=null;filename.value='';await run(async()=>{
  const file=(event.target as HTMLInputElement).files?.[0];if(!file)return;
  if(file.size>1_000_000)throw new ApiError('BACKUP_TOO_LARGE',413);
  let data;try{data=JSON.parse(await file.text());}catch{throw new ApiError('INVALID_BACKUP',422);}
  if(data?.format!=='its-friday-group'||data.version!==1||typeof data.data?.group?.name!=='string')throw new ApiError('INVALID_BACKUP',422);
  backup.value=data;filename.value=file.name;name.value=t('copyGroupName',{name:data.data.group.name.slice(0,90)});
});}
async function restore(){if(!confirm(t('importConfirm',{name:name.value})))return;await run(async()=>{
  const result=await api('/groups/import','POST',{name:name.value,backup:backup.value});
  activeId.value=result.id;backup.value=null;await refresh();notice.value=t('importedGroup');await router.push('/app/gruppo');
});}
</script>
<template>
  <section class="panel backup-settings">
    <h2>{{t('backup')}}</h2><p>{{t('backupHelp')}}</p>
    <div v-if="group?.isCreator"><h3>{{group.group.name}}</h3><button :disabled="busy" @click="download">{{t('exportBackup')}}</button><p class="muted">{{t('backupPrivate')}}</p></div>
    <h3>{{t('importBackup')}}</h3><p>{{t('importHelp')}}</p>
    <div class="field"><span>{{t('backupFile')}}</span><label class="file-picker"><input class="sr-only" type="file" accept=".json,application/json" :aria-label="t('backupFile')" :disabled="busy" @change="select"><span class="button" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>{{t('chooseFile')}}</span><span class="file-name">{{filename||t('noFile')}}</span></label></div>
    <form v-if="backup" @submit.prevent="restore"><p class="break-all">{{filename}}</p><label class="field">{{t('newGroupName')}}<input v-model="name" required maxlength="120"></label><button class="primary" :disabled="busy">{{t('importBackup')}}</button></form>
  </section>
</template>

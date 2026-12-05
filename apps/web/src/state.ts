import { ref,computed,watch } from 'vue';
import type { Group,GroupView,Profile } from '../../../packages/contracts/src/models.ts';
import { language,t } from './i18n.ts';
export const token=ref(''),profile=ref<Profile|null>(null),groups=ref<Group[]>([]),activeId=ref(localStorage.getItem('friday-group')??''),group=ref<GroupView|null>(null),notice=ref(''),error=ref(''),busy=ref(false);
// A confirmation leaves by itself; errors stay until closed.
let noticeTimer=0;watch(notice,v=>{clearTimeout(noticeTimer);if(v)noticeTimer=window.setTimeout(()=>notice.value='',Math.max(5000,v.length*70));});
export const drafts=new Map<string,Record<string,unknown>>();let lastSignedInId='';
export const config=ref({googleClientId:'',privacyController:'',privacyContact:'',privacyPolicy:''});
let serverReadPerformance=performance.now();watch(()=>group.value?.serverTime,()=>serverReadPerformance=performance.now(),{flush:'sync'});
export const serverNow=()=>group.value?Date.parse(group.value.serverTime)+performance.now()-serverReadPerformance:Date.now();
export const theme=ref(localStorage.getItem('friday-theme')??'system'),effectiveTheme=ref('light');
const pending=new Map<string,string>();
export class ApiError extends Error{constructor(public code:string,public status:number){super(code);}}
export async function api<T=any>(path:string,method='GET',data?:unknown,signal?:AbortSignal):Promise<T>{
  const usedToken=token.value;
  const signature=`${method}:${path}:${JSON.stringify(data)}`,key=pending.get(signature)??crypto.randomUUID();if(method!=='GET')pending.set(signature,key);
  const response=await fetch(`/v1${path}`,{method,signal,headers:{...(usedToken?{Authorization:`Bearer ${usedToken}`} : {}),...(method!=='GET'?{'Content-Type':'application/json','Idempotency-Key':key}:{})},body:data===undefined?undefined:JSON.stringify(data)});
  const result=await response.json();if(!response.ok){if(response.status===401&&usedToken===token.value){token.value='';profile.value=null;group.value=null;groups.value=[];window.dispatchEvent(new Event('friday-auth-expired'));}throw new ApiError(result.error?.code??'SERVICE_UNAVAILABLE',response.status);}
  pending.delete(signature);return result as T;
}
const errors:Record<string,string>={MENU_LINK_REQUIRED:'menuLinkRequired',INVALID_URL:'menuLinkRequired',INVALID_CUTOFF:'errorCutoff',INVALID_MEAL_DATE:'errorCutoff',INVALID_MEAL_DAYS:'errorMealDays',MEAL_DATE_NOT_SCHEDULED:'errorScheduledDate',INVALID_MUNICIPALITY:'errorMunicipality',POLL_CLOSED:'errorConflict',VOTE_ALREADY_EXISTS:'voted',NO_ELIGIBLE:'errorNoEligible',ORDER_WITHDRAWN:'withdrawn',REVIEW_TOO_EARLY:'earlyReview',EMAIL_VERIFICATION_REQUIRED:'inviteEmailLimit',POLL_OPTIONS_REQUIRED:'pollOptionsHelp',IMPORTED_ARCHIVE:'importedArchive',INVALID_BACKUP:'invalidBackup',BACKUP_TOO_LARGE:'backupTooLarge',OWNERSHIP_TRANSFER_REQUIRED:'ownerProtected',DISTINCT_OPTIONS_REQUIRED:'distinctOptions',SHEETS_FILE_IN_USE:'sheetFileInUse',COLLECTION_CLOSED:'closed',REVIEW_ALREADY_EXISTS:'reviewSent',MEAL_REQUEST_ALREADY_EXISTS:'mealSent',UNAUTHENTICATED:'signin',NOT_FOUND:'errorPermission',FORBIDDEN:'errorPermission',CONCURRENT_CHANGE:'errorConflict',CHOICE_TAKEN:'errorConflict',STALE_TURN:'errorConflict',LAST_ADMIN:'errorAdmin',RATE_LIMITED:'errorWait',PREVIEW_NOT_CONFIGURED:'errorSetup',SHEETS_NOT_CONFIGURED:'errorSetup',SHEETS_UNCERTAIN:'sheetUncertain',SHEETS_ACCESS:'errorSheet',DESTINATION_NOT_ALLOWED:'errorSheet',WORKSPACE_NOT_VERIFIED:'errorSheet',PROOF_REQUIRED:'proof',INVALID_PAYER:'errorPayer'};
export function errorText(e:unknown){if(e instanceof Error&&e.message==='town')return t('townPick');if(e instanceof ApiError){if(errors[e.code])return t(errors[e.code]);if(e.code.startsWith('INVITE_'))return t('faqInviteBody');if(e.status===422)return t('errorFields');}return t('errorSave');}
export async function run(fn:()=>Promise<unknown>){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn();}catch(e){error.value=errorText(e);}finally{busy.value=false;}}
type Session={profile:Profile;groups:Group[]};let signedIn:Promise<void>|undefined,refreshing:string|undefined;
// Sign-in already answers with profile and groups: the view that opens right after it takes that result (once, within a second) instead of asking /me again.
export function refresh(data?:Session):Promise<void>{if(data){signedIn=apply(data);setTimeout(()=>signedIn=undefined,1000);return signedIn;}const shared=signedIn;signedIn=undefined;return shared??apply();}
async function apply(data?:Session){if(!token.value)return;const requestedToken=token.value;refreshing=activeId.value;try{data??=await api<Session>('/me');if(requestedToken!==token.value)return;if(lastSignedInId&&lastSignedInId!==data.profile.id){drafts.clear();pending.clear();}lastSignedInId=data.profile.id;profile.value=data.profile;if(!localStorage.getItem('friday-language'))language.value=data.profile.locale;if(!localStorage.getItem('friday-theme'))theme.value=data.profile.theme;groups.value=data.groups;if(!groups.value.some(g=>g.id===activeId.value))activeId.value=groups.value[0]?.id??'';refreshing=activeId.value;if(activeId.value)await loadGroup(true);else group.value=null;}finally{refreshing=undefined;}}
let loading:{id:string;request:Promise<GroupView>}|undefined;
// Callers that only want the current state share the request in flight; after a change (fresh) the answer must be newer than the change.
export async function loadGroup(fresh=false){const selected=activeId.value,requestedToken=token.value,requestedUser=profile.value?.id;if(!selected||!token.value){group.value=null;return;}
  if(fresh||loading?.id!==selected){const request=api<GroupView>(`/groups/${selected}`),mine=loading={id:selected,request};request.catch(()=>{}).finally(()=>{if(loading===mine)loading=undefined;});}
  const next=await loading!.request;if(selected===activeId.value&&requestedToken===token.value&&requestedUser===profile.value?.id)group.value=next;}
export async function mutate(path:string,data?:unknown,method='POST'){const result=await api(`/groups/${activeId.value}${path}`,method,data);await loadGroup(true);return result;}
export function logout(){token.value='';profile.value=null;groups.value=[];group.value=null;activeId.value='';pending.clear();drafts.clear();lastSignedInId='';loading=signedIn=undefined;localStorage.removeItem('friday-group');}
watch(activeId,()=>{group.value=null;if(activeId.value)localStorage.setItem('friday-group',activeId.value);if(token.value&&activeId.value!==refreshing)loadGroup().catch(e=>error.value=errorText(e));});
watch(language,l=>{localStorage.setItem('friday-language',l);document.documentElement.lang=l;});
function applyTheme(){effectiveTheme.value=theme.value==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme.value;document.documentElement.dataset.theme=effectiveTheme.value;document.documentElement.style.colorScheme=effectiveTheme.value;}
watch(theme,()=>{localStorage.setItem('friday-theme',theme.value);applyTheme();});matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);applyTheme();document.documentElement.lang=language.value;
let configRequest:Promise<void>|undefined;
export function bootstrap(){return configRequest??=api('/public-config').then(c=>{config.value=c;},e=>{configRequest=undefined;throw e;});}
export function romeToUtc(value:string):string{
  const raw=Date.parse(`${value}:00Z`),format=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const candidates=[60,120].map(offset=>raw-offset*60000).filter(n=>format.format(n).replace(' ','T')===value);
  if(candidates.length!==1)throw new ApiError('INVALID_CUTOFF',422);return new Date(candidates[0]).toISOString();
}

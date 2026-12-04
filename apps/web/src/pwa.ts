import {ref,shallowRef} from 'vue';
interface InstallEvent extends Event {prompt():Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>}
export const online=ref(navigator.onLine),installPrompt=shallowRef<InstallEvent|null>(null);
export const installed=ref(matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true);
window.addEventListener('online',()=>online.value=true);
window.addEventListener('offline',()=>online.value=false);
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt.value=event as InstallEvent;});
window.addEventListener('appinstalled',()=>{installed.value=true;installPrompt.value=null;});
export async function install(){const event=installPrompt.value;if(!event)return;installPrompt.value=null;await event.prompt();if((await event.userChoice).outcome==='accepted')installed.value=true;}
export function registerServiceWorker(){if(import.meta.env.PROD&&'serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});}

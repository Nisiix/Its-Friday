import {computed,effectScope,ref,watch} from 'vue';import {language} from './i18n.ts';import {effectiveTheme} from './state.ts';
declare const __BUILD_REVISION__:string;
// The video is built for each language and theme, and a build may not have it at all.
export const tutorialBase=computed(()=>`/tutorial/${__BUILD_REVISION__}/${language.value}/${effectiveTheme.value}`);
export const hasTutorial=ref(false);
let sequence=0,isWatching=false;
// Checked once for the whole app, from the first screen that needs it, and again when language or theme change.
export function useTutorial(){
 if(!isWatching){isWatching=true;effectScope(true).run(()=>watch(tutorialBase,async base=>{const n=++sequence;hasTutorial.value=false;try{const r=await fetch(`${base}/manifest.json`);const m=await r.json();if(n===sequence)hasTutorial.value=r.ok&&m.revision===__BUILD_REVISION__;}catch{/* no video in this build: the sections that show it stay hidden */}},{immediate:true}));}
 return {tutorialBase,hasTutorial};
}
// The anchors of the landing sections, in one place for the page and for the links that reach them.
export const sectionIds={how:'come-funziona',modes:'da-solo-o-in-gruppo',faq:'domande',video:'video'};
// The landing sections in page order: the header links and the side menu list the same ones.
// `icon` is the inside of a 24x24 outline drawing, as in the menu of the app.
const landingSections=computed(()=>[
 {id:sectionIds.how,label:'how',icon:'<path d="M5 6h.01M5 12h.01M5 18h.01M10 6h9M10 12h9M10 18h9"/>'},
 {id:sectionIds.modes,label:'modes',icon:'<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5 5.5"/>'},
 {id:sectionIds.faq,label:'faq',icon:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7"/><path d="M12 17h.01"/>'},
 ...(hasTutorial.value?[{id:sectionIds.video,label:'tutorialNav',icon:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>'}]:[]),
]);
// The list depends on the video, so asking for it starts the video check.
export function useLandingSections(){useTutorial();return landingSections;}
// The router ignores a link to the address already open, so a second tap on the same section scrolls here.
export function goToSection(id:string){if(location.hash.endsWith(`#${id}`))document.getElementById(id)?.scrollIntoView();}

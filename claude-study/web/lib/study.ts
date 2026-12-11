export const CERTS = [
  { id: 'CCAO-F', name: 'Associate', level: 'Foundations', description: 'Ứng dụng Claude vào công việc hằng ngày.', items: 70, color: '#0b8575' },
  { id: 'CCDV-F', name: 'Developer', level: 'Foundations', description: 'Xây ứng dụng, công cụ và workflows với Claude.', items: 70, color: '#6154cf' },
  { id: 'CCDV-P', name: 'Developer', level: 'Professional', description: 'Vận hành hệ thống AI ổn định ở quy mô thực tế.', items: 70, color: '#ac5c25' },
  { id: 'CCAR-F', name: 'Architect', level: 'Foundations', description: 'Thiết kế agents, context và tích hợp công cụ.', items: 60, color: '#3274ab' },
  { id: 'CCAR-P', name: 'Architect', level: 'Professional', description: 'Kiến trúc giải pháp, đánh giá và quản trị.', items: 70, color: '#ac4872' },
];
export type Question = { id:string; cert:string; domain:string; stem:string; options:{id:string;text:string}[]; answerIds:string[]; explanation:string; source:{id:string;name:string;url:string;revision?:string}; examVersion:string; status:'current-source'|'legacy'|'unverified'; sourceSet?:string; referenceUrls?:string[]; answerCorrection?:unknown;alternateSources?:{id:string;name:string;url:string;questionId:string;sourceSet:string}[] };
export type Stat = {attempts:number;correct:number;lastCorrect:boolean;lastSeen:number;nextReviewAt:number;interval:number};
export type Session = {id:string;mode:'practice'|'exam'|'review';cert:string;ids:string[];cursor:number;answers:Record<string,string[]>;checked:Record<string,boolean>;flagged:string[];startedAt:number;expiresAt:number|null;assisted:boolean};
export type Attempt = {id:string;cert:string;mode:Session['mode'];date:number;total:number;correct:number;seconds:number;assisted:boolean;ids:string[];answers:Record<string,string[]>};
export type Word = {id:string;text:string;translation:string;context:string;createdAt:number;dueAt:number};
export type Lesson = {id:string;title:string;certs:string[];topic:string;summary:string;bullets:string[];sourceUrl:string;sourceLabel:string};
export type Learning = {glossary:{term:string;vi:string;explanation:string}[];lessons:Lesson[]};
export type QuestionAlias={id:string;optionMap:Record<string,string>};
export type Catalog = {totalQuestions:number; importedAt:string; sources:{id:string;name:string;repository:string;revision:string;importedQuestionCount:number;description?:string;attribution?:string;license?:string;licenseUrl?:string;noticePath?:string}[]; certificates:{code:string;domains:{name:string;weight:number}[];guideUrl:string;examVersion:string}[];sourceSets:{id:string;cert:string;sourceId:string;title:string;questionIds:string[];kind:string;durationMinutes?:number|null}[];questionAliases?:Record<string,QuestionAlias>;retiredQuestions?:Question[];deduplication?:{duplicatesRemoved:number;quarantinedCount:number;reviewedPairs:number;pendingPairs:number;conflictCount:number};externalResources?:{id:string;name:string;url:string;certs:string[];description:string;access:string}[]};
export type StudyState = {version:1;cert:string;stats:Record<string,Stat>;history:Attempt[];bookmarks:string[];words:Word[];session:Session|null;autoTranslate:boolean;completedLessons:string[];reports:{questionId:string;note:string;date:number}[]};
export const STORAGE_KEY='claude-study-team-v1';
export const initialState:StudyState={version:1,cert:'CCDV-F',stats:{},history:[],bookmarks:[],words:[],session:null,autoTranslate:true,completedLessons:[],reports:[]};
// Historical attempts keep their original IDs and options. Catalog.retiredQuestions
// supplies the original text when reviewing those attempts. Active sessions and
// statistics move to the canonical question with an explicitly reviewed option map.
export function reconcileQuestionAliases(state:StudyState,aliases:Record<string,QuestionAlias>={}):StudyState{
  if(!Object.keys(aliases).length)return state;
  const canonical=(id:string)=>aliases[id]?.id||id,stats={...state.stats};
  for(const [oldId,alias] of Object.entries(aliases)){
    const previous=stats[oldId];if(!previous)continue;
    const kept=stats[alias.id],latest=kept&&kept.lastSeen>=previous.lastSeen?kept:previous;
    stats[alias.id]={...latest,attempts:previous.attempts+(kept?.attempts||0),correct:previous.correct+(kept?.correct||0)};
    delete stats[oldId];
  }
  let session=state.session;
  if(session){
    const original=session,ids=[...new Set(original.ids.map(canonical))],answers:Record<string,string[]>={},checked:Record<string,boolean>={};
    // Prefer the canonical answer if both variants were already in one session.
    for(const id of [...original.ids].sort((a,b)=>Number(Boolean(aliases[a]))-Number(Boolean(aliases[b])))){
      const mapped=canonical(id),answer=original.answers[id]?.map(option=>aliases[id]?.optionMap[option]||option);
      if(!answers[mapped]?.length&&answer?.length){answers[mapped]=answer;checked[mapped]=Boolean(original.checked[id]);}
    }
    session={...original,ids,answers,checked,flagged:[...new Set(original.flagged.map(canonical))],cursor:Math.max(0,ids.indexOf(canonical(original.ids[original.cursor])))};
  }
  return {...state,stats,session,bookmarks:[...new Set(state.bookmarks.map(canonical))],reports:state.reports.map(r=>({...r,questionId:canonical(r.questionId)}))};
}
export function isCorrect(q:Question,selection:string[]=[]){return selection.length===q.answerIds.length&&q.answerIds.every(id=>selection.includes(id));}
export function shuffled<T>(items:T[]):T[]{const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
export function recordAnswer(stats:Record<string,Stat>,q:Question,answer:string[],now=Date.now()):Record<string,Stat>{
  const prev=stats[q.id],correct=isCorrect(q,answer);const interval=correct?Math.min(prev?.lastCorrect?Math.max(prev.interval*2,3):1,30):0;
  return {...stats,[q.id]:{attempts:(prev?.attempts||0)+1,correct:(prev?.correct||0)+Number(correct),lastCorrect:correct,lastSeen:now,interval,nextReviewAt:now+(correct?interval*86400000:600000)}};
}
export function createSession(questions:Question[],mode:Session['mode'],cert:string,minutes=120):Session{return {id:crypto.randomUUID(),mode,cert,ids:questions.map(q=>q.id),cursor:0,answers:{},checked:{},flagged:[],startedAt:Date.now(),expiresAt:mode==='exam'?Date.now()+minutes*60000:null,assisted:false};}
export function finishSession(state:StudyState,map:Map<string,Question>,now=Date.now()):{state:StudyState;attempt:Attempt|null}{
  const s=state.session;if(!s||state.history.some(h=>h.id===s.id))return {state,attempt:null};
  let stats={...state.stats},correct=0;const ids=s.ids.filter(id=>map.has(id));
  for(const id of ids){const q=map.get(id)!;if(isCorrect(q,s.answers[id]))correct++;if(!s.checked[id])stats=recordAnswer(stats,q,s.answers[id]||[],now);}
  const end=s.expiresAt?Math.min(now,s.expiresAt):now;
  const attempt:Attempt={id:s.id,cert:s.cert,mode:s.mode,date:now,total:ids.length,correct,seconds:Math.max(0,Math.round((end-s.startedAt)/1000)),assisted:s.assisted,ids,answers:s.answers};
  return {state:{...state,stats,session:null,history:[attempt,...state.history].slice(0,150)},attempt};
}
export function validateState(value:unknown):StudyState|null{
  if(!value||typeof value!=='object')return null;const v=value as StudyState;
  if(v.version!==1||!CERTS.some(c=>c.id===v.cert)||!v.stats||typeof v.stats!=='object'||Array.isArray(v.stats)||!Array.isArray(v.history)||!Array.isArray(v.words)||!Array.isArray(v.bookmarks))return null;
  if(v.history.length>150||v.words.length>1000||v.bookmarks.some(x=>typeof x!=='string')||v.words.some(w=>!w||typeof w.text!=='string'||typeof w.translation!=='string'||typeof w.id!=='string'||!Number.isFinite(w.dueAt)))return null;
  if(Object.values(v.stats).some(s=>!s||!Number.isFinite(s.attempts)||!Number.isFinite(s.correct)||typeof s.lastCorrect!=='boolean'||!Number.isFinite(s.nextReviewAt)))return null;
  if(v.history.some(a=>!a||typeof a.id!=='string'||!Number.isFinite(a.total)||!Number.isFinite(a.correct)||!Array.isArray(a.ids)||!a.answers||typeof a.answers!=='object'))return null;
  if(v.session&&(!Array.isArray(v.session.ids)||!v.session.ids.length||!['practice','exam','review'].includes(v.session.mode)||!Number.isInteger(v.session.cursor)||v.session.cursor<0||v.session.cursor>=v.session.ids.length||!v.session.answers||!v.session.checked||!Array.isArray(v.session.flagged)||!Number.isFinite(v.session.startedAt)||(v.session.expiresAt!==null&&!Number.isFinite(v.session.expiresAt))))return null;
  if(v.session&&Object.values(v.session.answers).some(a=>!Array.isArray(a)||a.some(x=>typeof x!=='string')))return null;
  return {...initialState,...v,autoTranslate:v.autoTranslate!==false,completedLessons:Array.isArray(v.completedLessons)?v.completedLessons.filter(x=>typeof x==='string'):[],reports:Array.isArray(v.reports)?v.reports.filter(x=>x&&typeof x.questionId==='string'&&typeof x.note==='string'):[]};
}
export function formatTime(seconds:number){const s=Math.max(0,Math.floor(seconds));return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,'0')).join(':');}
export function safeUrl(url:string){try{const v=new URL(url);return ['https:','http:'].includes(v.protocol)?v.href:'#';}catch{return '#';}}
export function weightedSample(questions:Question[],count:number,domains:{name:string;weight:number}[]=[]):Question[]{
  const available=shuffled(questions);if(!domains.length)return available.slice(0,count);const selected:Question[]=[];
  for(const d of domains){const n=Math.floor(count*d.weight/100);selected.push(...available.filter(q=>q.domain===d.name).slice(0,n));}
  const taken=new Set(selected.map(q=>q.id));selected.push(...available.filter(q=>!taken.has(q.id)).slice(0,Math.max(0,count-selected.length)));
  return shuffled(selected).slice(0,count);
}

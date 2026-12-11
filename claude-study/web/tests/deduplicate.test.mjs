import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalText,contentFingerprint,deduplicateQuestions} from '../scripts/deduplicate.mjs';
import {initialState,reconcileQuestionAliases,createSession,isCorrect} from '../lib/study.ts';
const q={id:'a',cert:'CCAR-F',stem:'Which control should enforce authorization before a tool executes?',options:[{id:'A',text:'Application code checks permission.'},{id:'B',text:'The model promises to check permission.'}],answerIds:['A'],explanation:'Application enforcement.',source:{id:'first',name:'First',url:'https://example.test/first'},sourceSet:'first-bank'};
test('exact duplicates ignore formatting and option order, preserving source and answer mapping',()=>{
 const duplicate={...q,id:'b',stem:'Which **control** should enforce authorization before a tool executes? ',options:[{id:'A',text:q.options[1].text},{id:'B',text:q.options[0].text}],answerIds:['B'],source:{id:'second',name:'Second',url:'https://example.test/second'},sourceSet:'second-bank'};
 const result=deduplicateQuestions([q,duplicate]);assert.equal(result.questions.length,1);assert.deepEqual(result.report.aliases.b,{id:'a',optionMap:{A:'B',B:'A'}});assert.equal(result.questions[0].alternateSources[0].sourceSet,'second-bank');
});
test('operators, code case, numbers and negation are not normalized away',()=>{
 for(const [left,right] of [['Use `x < 3`.','Use `x > 3`.'],['Call `Read`.','Call `read`.'],['Wait 10 minutes.','Wait 20 minutes.'],['Allow requests.','Do not allow requests.']])assert.notEqual(contentFingerprint({...q,stem:left}),contentFingerprint({...q,stem:right}));
 assert.equal(canonicalText(' **Control**\n  checks &amp; validates '),'control checks & validates');
});
test('conflicting answer keys never silently merge or replace the established answer',()=>{
 const result=deduplicateQuestions([q,{...q,id:'b',answerIds:['B']}]);assert.deepEqual(result.questions[0].answerIds,['A']);assert.equal(result.report.conflicts.length,1);assert.equal(result.report.quarantined[0].reason,'answer-conflict');assert.equal(result.report.aliases.b,undefined);
});
test('near matches are withheld until reviewed and changed content invalidates a decision',()=>{
 const variant={...q,id:'b',stem:'Which control should enforce authorization before a tool is executed?'};
 const first=deduplicateQuestions([q,variant]);assert.equal(first.report.quarantined.length,1);
 const pair=first.report.candidates[0],decision={left:pair.left,right:pair.right,hashes:pair.hashes,action:'distinct',reason:'Different constraint confirmed by review.'};
 assert.equal(deduplicateQuestions([q,variant],[decision]).questions.length,2);
 assert.equal(deduplicateQuestions([q,{...variant,answerIds:['B']}],[decision]).report.quarantined.length,1);
});
test('reviewed paraphrases need a valid one-to-one option map and matching correct choices',()=>{
 const variant={...q,id:'b',stem:'Which control should enforce authorization before a tool is executed?',options:[q.options[1],q.options[0]].map((o,i)=>({...o,id:i?'B':'A'})),answerIds:['B']};
 const pair=deduplicateQuestions([q,variant]).report.candidates[0];
 const decision={left:pair.left,right:pair.right,hashes:pair.hashes,action:'duplicate',kept:'a',optionMap:{A:'B',B:'A'},reason:'Same question, reworded.'};
 assert.equal(deduplicateQuestions([q,variant],[decision]).report.duplicates.length,1);
 assert.equal(deduplicateQuestions([q,variant],[{...decision,optionMap:{A:'A',B:'B'}}]).report.duplicates.length,0);
});
test('different questions sharing a case are retained after review',()=>{
 const setup='A support team operates a multi-tenant assistant that reads orders and refunds customers. Each tenant has a separate policy and the logs are audited every week. ';
 const left={...q,stem:setup+'Which control prevents cross-tenant access?'},right={...q,id:'b',stem:setup+'Which control makes a duplicate refund safe?'};
 const pair=deduplicateQuestions([left,right]).report.candidates[0];assert.ok(pair);
 const decision={...pair,action:'distinct',reason:'Tenant authorization and idempotency are different requirements.'};
 assert.equal(deduplicateQuestions([left,right],[decision]).questions.length,2);
});
test('imported bank contains no unresolved pairs or duplicate content and counts reconcile',()=>{
 const questions=JSON.parse(readFileSync(new URL('../public/data/questions.json',import.meta.url))),catalog=JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url))),report=JSON.parse(readFileSync(new URL('../content/deduplication-report.json',import.meta.url)));
 assert.equal(new Set(questions.map(contentFingerprint)).size,questions.length);
 assert.equal(report.rawCount,questions.length+report.duplicates.length+report.quarantined.length);
 assert.equal(report.quarantined.length,0);assert.equal(report.candidates.filter(p=>p.decision==='pending').length,0);
 assert.equal(Object.values(catalog.perSourceCounts).reduce((a,b)=>a+b,0),questions.length);
 const map=new Map(questions.map(q=>[q.id,q])),all=new Map([...questions,...catalog.retiredQuestions].map(q=>[q.id,q]));
 for(const set of catalog.sourceSets){assert.equal(set.questionCount,set.questionIds.length);assert.equal(new Set(set.questionIds).size,set.questionCount);assert.ok(set.questionIds.every(id=>map.get(id)?.cert===set.cert));}
 for(const [oldId,alias] of Object.entries(catalog.questionAliases)){const old=all.get(oldId),kept=map.get(alias.id);assert.ok(old&&kept);assert.ok(isCorrect(kept,old.answerIds.map(id=>alias.optionMap[id])));}
 for(const item of questions.filter(q=>['zero-to-hero','alexio-cassani'].includes(q.source.id))){assert.equal(item.status,'legacy');assert.ok(item.source.revision);assert.ok(item.referenceUrls.length);}
});
test('deduplication migration keeps progress, remaps answer labels, preserves history and is idempotent',()=>{
 const session=createSession([q,{...q,id:'b'}],'exam','CCAR-F');session.answers={a:['A'],b:['B']};session.checked={a:true,b:true};session.cursor=1;
 const stat={attempts:2,correct:1,lastCorrect:true,lastSeen:100,nextReviewAt:200,interval:1};
 const history=[{id:'past',ids:['b'],answers:{b:['B']},total:1,correct:1,date:1,seconds:20,cert:'CCAR-F',mode:'practice',assisted:false}];
 const state={...initialState,stats:{a:stat,b:{...stat,attempts:3,correct:2,lastSeen:300}},bookmarks:['a','b'],session,history};
 const aliases={b:{id:'a',optionMap:{A:'B',B:'A'}}},result=reconcileQuestionAliases(state,aliases);
 assert.equal(result.stats.a.attempts,5);assert.equal(result.stats.a.correct,3);assert.equal(result.stats.a.lastSeen,300);assert.equal(result.stats.b,undefined);
 assert.deepEqual(result.bookmarks,['a']);assert.deepEqual(result.session.ids,['a']);assert.deepEqual(result.session.answers,{a:['A']});assert.equal(result.session.expiresAt,session.expiresAt);assert.equal(result.session.cursor,0);assert.deepEqual(result.history,history);
 assert.deepEqual(reconcileQuestionAliases(result,aliases),result);
 const single=reconcileQuestionAliases({...state,session:{...session,ids:['b'],cursor:0,answers:{b:['B']},checked:{b:true}}},aliases);assert.deepEqual(single.session.answers,{a:['A']});
});

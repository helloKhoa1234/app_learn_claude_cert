import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {normalizeUserQuestions,USER_SOURCE_ID} from '../scripts/user-question-source.mjs';
import {isCorrect,createSession,initialState,finishSession} from '../lib/study.ts';

const raw=readFileSync(new URL('../content/source-data/'+USER_SOURCE_ID+'/question-bank.json',import.meta.url),'utf8');
const input=JSON.parse(raw);
const snapshot=JSON.parse(readFileSync(new URL('../content/source-data/'+USER_SOURCE_ID+'/snapshot.json',import.meta.url)));
const catalog=JSON.parse(readFileSync(new URL('../content/catalog.json',import.meta.url)));
const published=JSON.parse(readFileSync(new URL('../public/data/questions.json',import.meta.url)));
const certBanks=new Map(catalog.certificates.map(c=>[c.code,{domains:c.domains}]));
const options={revision:createHash('sha256').update(raw).digest('hex'),fileName:snapshot.inputFileName,certBanks};

test('all supplied questions retain scenarios, exact answer sets and every explanation in published data',()=>{
  const imported=published.filter(q=>q.source.id===USER_SOURCE_ID);
  assert.equal(imported.length,input.question_count);
  const byId=new Map(imported.map(q=>[q.source.originalQuestionId,q]));
  for(const cert of input.certifications){
    const set=catalog.sourceSets.find(s=>s.sourceId===USER_SOURCE_ID&&s.cert===cert.code);
    assert.equal(set.kind,'full-mock');assert.equal(set.durationMinutes,120);
    assert.deepEqual(set.questionIds,cert.questions.map(q=>'team-json-'+q.id));
    for(const original of cert.questions){
      const q=byId.get(original.id);assert.ok(q);assert.equal(q.cert,cert.code);
      assert.equal(q.stem,[original.scenario,original.question].filter(Boolean).join('\n\n'));
      assert.deepEqual(q.answerIds,original.correct_answers);assert.ok(q.explanation.includes(original.explanation));
      for(const option of original.options){assert.ok(q.explanation.includes(option.explanation));assert.equal(q.options.find(o=>o.id===option.id).explanation,option.explanation);}
      assert.equal(q.status,'unverified');assert.equal(q.source.revision,options.revision);
      assert.equal(q.source.url,cert.source_url);
      assert.ok(isCorrect(q,[...q.answerIds].reverse()));
      if(q.answerIds.length>1)assert.equal(isCorrect(q,q.answerIds.slice(1)),false);
    }
  }
});

test('capture date does not assert blueprint freshness; repeated normalization keeps stable IDs and data',()=>{
  const first=normalizeUserQuestions(input,options),second=normalizeUserQuestions(input,options);
  assert.deepEqual(first,second);assert.equal(first.report.optionExplanationCount,1406);
  assert.equal(first.report.multipleAnswerCount,46);assert.equal(first.report.scenarioCount,70);
  assert.ok(first.questions.every(q=>q.status==='unverified'&&q.reviewStatus==='structure-validated'));
});

test('invalid user answer keys, missing explanations and duplicate IDs are rejected before import',()=>{
  const invalidAnswer=structuredClone(input);invalidAnswer.certifications[0].questions[0].correct_answers=['Z'];
  assert.throws(()=>normalizeUserQuestions(invalidAnswer,options),/Invalid answer reference/);
  const wrongText=structuredClone(input);wrongText.certifications[0].questions[0].correct_answer_texts=['Wrong text'];
  assert.throws(()=>normalizeUserQuestions(wrongText,options),/Answer IDs and answer texts disagree/);
  const missingExplanation=structuredClone(input);missingExplanation.certifications[0].questions[0].options[0].explanation='';
  assert.throws(()=>normalizeUserQuestions(missingExplanation,options),/Missing option text or explanation/);
  const duplicate=structuredClone(input);duplicate.certifications[0].questions[1].id=duplicate.certifications[0].questions[0].id;
  assert.throws(()=>normalizeUserQuestions(duplicate,options),/duplicate ID/);
  const missingTrack=structuredClone(input);missingTrack.certifications.pop();
  assert.throws(()=>normalizeUserQuestions(missingTrack,options),/five supported certifications/);
});

test('each supplied full form can be graded as a complete timed session without lost or repeated items',()=>{
  const map=new Map(published.map(q=>[q.id,q]));
  for(const set of catalog.sourceSets.filter(s=>s.sourceId===USER_SOURCE_ID)){
    const qs=set.questionIds.map(id=>map.get(id));
    const session=createSession(qs,'exam',set.cert,set.durationMinutes);
    assert.equal(session.ids.length,set.cert==='CCAR-F'?60:70);
    assert.equal(session.expiresAt-session.startedAt,120*60000);
    session.answers=Object.fromEntries(qs.map(q=>[q.id,[...q.answerIds].reverse()]));
    const result=finishSession({...initialState,cert:set.cert,session},map);
    assert.equal(result.attempt.correct,qs.length);assert.equal(result.attempt.total,qs.length);
    assert.equal(new Set(result.attempt.ids).size,qs.length);
  }
});

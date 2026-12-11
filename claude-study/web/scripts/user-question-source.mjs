import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const USER_SOURCE_ID='team-json-ai-certificates';
const codes=['CCAO-F','CCDV-F','CCDV-P','CCAR-F','CCAR-P'];
const normalized=value=>value.normalize('NFKC').toLowerCase().replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const text=value=>typeof value==='string'&&value.trim().length>0;
const hash=value=>createHash('sha256').update(value).digest('hex');

// Treat supplied JSON as data only. Preserve its answers and explanations; a
// successful structural check is not an independent technical review.
export function normalizeUserQuestions(document,{revision,fileName,certBanks}){
  const errors=[];
  const require=(condition,message)=>{if(!condition)errors.push(message);};
  require(document&&typeof document==='object','Expected a JSON document.');
  if(!document||typeof document!=='object')throw new Error(errors.join('\n'));
  require(document.language==='en','Expected English question content.');
  require(text(document.captured_on)&&/^\d{4}-\d{2}-\d{2}$/.test(document.captured_on),'Missing capture date (YYYY-MM-DD).');
  require(Array.isArray(document.certifications),'Missing certifications array.');
  if(!Array.isArray(document.certifications))throw new Error(errors.join('\n'));
  const certificateCodes=document.certifications.map(c=>c.code);
  require(certificateCodes.length===codes.length&&codes.every(code=>certificateCodes.includes(code)),'Expected exactly the five supported certifications.');
  const source={id:USER_SOURCE_ID,name:'AI Certificates · JSON nội bộ',repository:'https://aicertificates.study/',revision,
    capturedAt:document.captured_on,inputFileName:fileName,ingestion:'user-provided-file',license:'Tệp người dùng cung cấp',
    description:'Các bộ Form 1 từ tệp JSON do người dùng cung cấp, gồm lời giải chung và giải thích từng lựa chọn.',
    attribution:'Nguồn được ghi trong tệp: AI Certificates. Tệp do người dùng cung cấp; không tự gán giấy phép nguồn mở.'};
  const questions=[],sets=[],seenIds=new Set(),countsByCert={};
  let optionExplanationCount=0,multipleAnswerCount=0,scenarioCount=0;
  for(const cert of document.certifications){
    const bank=certBanks.get(cert.code);
    require(Boolean(bank),'Unknown certification: '+cert.code);
    require(Number.isInteger(cert.form)&&cert.form>0,'Invalid form: '+cert.code);
    let sourceUrl;
    try{sourceUrl=new URL(cert.source_url);}catch{}
    require(sourceUrl?.protocol==='https:'&&sourceUrl?.hostname==='aicertificates.study'&&sourceUrl?.pathname===`/${cert.code?.toLowerCase()}/form/${cert.form}`,'Invalid source URL: '+cert.code);
    require(Array.isArray(cert.questions),'Missing question array: '+cert.code);
    if(!bank||!Array.isArray(cert.questions))continue;
    require(cert.question_count===cert.questions.length,'Question count mismatch: '+cert.code);
    countsByCert[cert.code]=cert.questions.length;
    const setId=`${USER_SOURCE_ID}-${cert.code.toLowerCase()}-form-${cert.form}`;
    const seenNumbers=new Set();
    for(const original of cert.questions){
      const errorsBefore=errors.length;
      const label=original.id||cert.code+' question';
      require(text(original.id)&&original.id.startsWith(cert.code+'-')&&!seenIds.has(original.id),'Missing, mismatched or duplicate ID: '+label);
      seenIds.add(original.id);
      require(Number.isInteger(original.number)&&original.number>=1&&original.number<=cert.questions.length&&!seenNumbers.has(original.number),'Invalid or duplicate question number: '+label);
      seenNumbers.add(original.number);
      require(text(original.question)&&text(original.explanation),'Missing question or explanation: '+label);
      require(original.scenario===null||original.scenario===undefined||typeof original.scenario==='string','Invalid scenario: '+label);
      const domainLabel=typeof original.domain==='string'?original.domain.replace(/^D\d+\s+/i,''):'';
      const domain=bank.domains.find(d=>normalized(d.name)===normalized(domainLabel));
      require(Boolean(domain),'Unknown domain: '+label+' / '+original.domain);
      const domainId=typeof original.domain==='string'?original.domain.match(/^D(\d+)\s+/i)?.[1]:undefined;
      if(domainId&&domain)require(domain.id==='d'+domainId,'Domain number disagrees with its name: '+label);
      require(Array.isArray(original.options)&&original.options.length>=2,'Missing options: '+label);
      require(Array.isArray(original.correct_answers)&&original.correct_answers.length>0,'Missing answer key: '+label);
      if(!Array.isArray(original.options)||!Array.isArray(original.correct_answers))continue;
      const optionIds=original.options.map(o=>o.id);
      require(optionIds.every(id=>typeof id==='string'&&/^[A-Z]$/.test(id))&&new Set(optionIds).size===optionIds.length,'Invalid or duplicate option ID: '+label);
      require(original.options.every(o=>text(o.text)&&text(o.explanation)),'Missing option text or explanation: '+label);
      require(new Set(original.correct_answers).size===original.correct_answers.length&&original.correct_answers.every(a=>optionIds.includes(a)),'Invalid answer reference: '+label);
      const answerTexts=original.correct_answers.map(id=>original.options.find(o=>o.id===id)?.text);
      require(JSON.stringify(answerTexts)===JSON.stringify(original.correct_answer_texts),'Answer IDs and answer texts disagree: '+label);
      for(const option of original.options){
        if(/^Correct\b/i.test(option.explanation))require(original.correct_answers.includes(option.id),'Option explanation disagrees with answer key: '+label+' / '+option.id);
      }
      const instruction=typeof original.question==='string'?original.question.match(/(?:choose|select)\s+(two|three|four|2|3|4)\b/i):null;
      if(instruction){const count=({two:2,three:3,four:4})[instruction[1].toLowerCase()]||Number(instruction[1]);require(count===original.correct_answers.length,'Selection count disagrees with answer key: '+label);}
      if(errors.length>errorsBefore)continue;
      const scenario=original.scenario?.trim();
      const explanation=[original.explanation.trim(),...original.options.map(o=>`**Option ${o.id}${original.correct_answers.includes(o.id)?' (correct)':''}**\n\n${o.explanation?.trim()||''}`)].join('\n\n');
      questions.push({
        id:'team-json-'+original.id,cert:cert.code,domain:domain.name,
        stem:[scenario,original.question.trim()].filter(Boolean).join('\n\n'),
        options:original.options.map(o=>({id:o.id,text:o.text.trim(),explanation:o.explanation.trim()})),
        answerIds:[...original.correct_answers],explanation,
        source:{id:source.id,name:source.name,url:cert.source_url,revision,license:source.license,ingestion:source.ingestion,originalQuestionId:original.id,inputFileName:fileName,capturedAt:document.captured_on},
        sourceSet:setId,sourceNumber:original.number,examVersion:'Chưa khai báo · Form '+cert.form,
        status:'unverified',reviewStatus:'structure-validated',referenceUrls:[],
        ...(scenario?{scenario:{id:original.id+'-scenario',title:'Scenario',text:scenario}}:{}),
      });
      optionExplanationCount+=original.options.length;
      if(original.correct_answers.length>1)multipleAnswerCount++;
      if(scenario)scenarioCount++;
    }
    sets.push({id:setId,cert:cert.code,sourceId:source.id,title:'AI Certificates · Form '+cert.form+' (JSON nội bộ)',kind:'full-mock',questionCount:cert.questions.length,durationMinutes:120});
  }
  require(document.question_count===questions.length,'Document question count mismatch.');
  if(errors.length)throw new Error('Invalid user question file:\n'+errors.join('\n'));
  return {questions,sets,source,report:{sourceId:source.id,inputFileName:fileName,inputSHA256:revision,capturedAt:document.captured_on,
    validationStatus:'passed',questionCount:questions.length,countsByCert,optionExplanationCount,multipleAnswerCount,scenarioCount,
    technicalReview:'not-independently-reviewed',examVersion:'not-declared-in-input',issues:[]}};
}

export async function loadUserQuestions(sourceData,certBanks){
  const directory=join(sourceData,USER_SOURCE_ID);
  let raw;
  try{raw=await readFile(join(directory,'question-bank.json'),'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}
  const snapshot=JSON.parse(await readFile(join(directory,'snapshot.json'),'utf8'));
  const revision=hash(raw);
  if(revision!==snapshot.sha256)throw new Error('User snapshot hash mismatch; import the supplied file again with --user-file.');
  return normalizeUserQuestions(JSON.parse(raw),{revision,fileName:snapshot.inputFileName,certBanks});
}

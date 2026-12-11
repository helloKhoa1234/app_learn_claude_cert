import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {parse as yaml} from 'yaml';

const tracks=['ccao-f','ccar-f','ccar-p'];
const alexioFiles=['d1-agentic-architecture','d2-tool-design-mcp','d3-claude-code-config','d4-prompt-engineering','d5-context-reliability'];
export const additionalSources=[
  {id:'zero-to-hero',name:'Zero to Hero · codedevloper',repository:'https://github.com/codedevloper/claude-certification-zero-to-hero',license:'CC-BY-4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',noticeFile:'LICENSE-CONTENT.md',attribution:'claude-certification-zero-to-hero by codedevloper and contributors',description:'410 câu gốc, giải thích từng lựa chọn và có tài liệu tham chiếu. Bộ nguồn bám Exam Guide v1.0 tháng 7/2026.',files:['README.md','LICENSE-CONTENT.md','16-certification-tracks/registry.yaml',...tracks.flatMap(track=>Array.from({length:track==='ccar-f'?5:7},(_,i)=>`17-practice-questions/${track}/d${i+1}.json`))]},
  {id:'alexio-cassani',name:'Alexio Cassani · Study Kit',repository:'https://github.com/alexiocassanifm/anthropic-certifications',license:'CC-BY-SA-4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',noticeFile:'LICENSE',attribution:'Alexio Cassani and CCAR-F Study Kit contributors',description:'90 câu CCAR-F có lý do đúng/sai cho từng lựa chọn và ghi chép thay đổi tài liệu. Bộ nguồn bám Exam Guide v1.0 tháng 7/2026.',files:['README.md','LICENSE','certifications/ccar-f/wiki/exam/blueprint.md','certifications/ccar-f/wiki/exam/drift-log.md',...alexioFiles.map(file=>`certifications/ccar-f/questions/bank/${file}.yaml`)]},
];

export async function loadAdditionalQuestions(sourceData,sources,certBanks){
  const questions=[],sets=[];
  const sourceInfo=(s,file)=>({id:s.id,name:s.name,url:`${s.repository}/blob/${s.revision}/${file}`,revision:s.revision,license:s.license,licenseUrl:s.licenseUrl,attribution:s.attribution,adaptations:'Converted to the team question schema; scenario and prompt combined; option explanations combined. Original answers retained.'});
  const zero=sources.find(s=>s.id==='zero-to-hero');
  const registry=yaml(await readFile(join(sourceData,zero.id,'16-certification-tracks/registry.yaml'),'utf8'));
  for(const slug of tracks){
    const code=slug.toUpperCase(),track=registry.certifications.find(c=>c.code===code),sourceSet=`${zero.id}-${slug}-practice`;
    for(const domain of track.domains){
      const file=`17-practice-questions/${slug}/d${domain.id}.json`;
      const bank=JSON.parse(await readFile(join(sourceData,zero.id,file),'utf8'));
      if(bank.track!==code||bank.domain!==domain.id)throw new Error('Wrong track/domain in '+file);
      // Preserve old domain names instead of guessing a mapping into a new blueprint.
      const currentDomain=certBanks.get(code).domains.find(d=>d.name.toLowerCase().replaceAll('&','and')===domain.name.toLowerCase().replaceAll('&','and'))?.name;
      for(const q of bank.questions){
        if(q.select&&q.select!==q.answer.length)throw new Error('Select count mismatch: '+q.id);
        questions.push({id:`${zero.id}-${q.id.toLowerCase()}`,cert:code,domain:currentDomain||domain.name,sourceDomain:domain.name,objective:q.objective,
          stem:[q.scenario,q.question].filter(Boolean).join('\n\n'),options:Object.entries(q.options).map(([id,text])=>({id,text:text.trim()})),answerIds:q.answer,
          explanation:[q.explanation,...Object.entries(q.why_incorrect||{}).map(([id,why])=>`${id}: ${why}`)].join('\n\n'),
          source:sourceInfo(zero,file),sourceSet,examVersion:`v${track.guide_version}`,status:'legacy',reviewStatus:'source-only',referenceUrls:q.references||[]});
      }
    }
    sets.push({id:sourceSet,cert:code,sourceId:zero.id,title:'Zero to Hero · Bộ luyện v1.0 (07/2026)',kind:'practice',durationMinutes:null});
  }
  const alexio=sources.find(s=>s.id==='alexio-cassani'),sourceSet=alexio.id+'-ccar-f-practice';
  for(const filename of alexioFiles){
    const file=`certifications/ccar-f/questions/bank/${filename}.yaml`;
    const bank=yaml(await readFile(join(sourceData,alexio.id,file),'utf8'));
    for(const q of bank){
      if(q.select_count!==q.correct.length||q.options.some(o=>(o.verdict==='correct')!==q.correct.includes(o.id)))throw new Error('Inconsistent answer: '+q.id);
      questions.push({id:`${alexio.id}-${q.id}`,cert:'CCAR-F',domain:certBanks.get('CCAR-F').domains[q.domain-1].name,objective:q.task_statement,
        stem:q.stem.trim(),options:q.options.map(o=>({id:o.id,text:o.text.trim()})),answerIds:q.correct,
        explanation:q.options.map(o=>`${o.id} (${o.verdict}): ${o.why.trim()}`).join('\n\n'),source:sourceInfo(alexio,file),sourceSet,
        examVersion:'v1.0 · 2026-07',status:'legacy',reviewStatus:'source-only',referenceUrls:[`${alexio.repository}/blob/${alexio.revision}/certifications/ccar-f/wiki/exam/drift-log.md`]});
    }
  }
  sets.push({id:sourceSet,cert:'CCAR-F',sourceId:alexio.id,title:'Alexio Cassani · Bộ luyện v1.0 (07/2026)',kind:'practice',durationMinutes:null});
  return {questions,sets};
}

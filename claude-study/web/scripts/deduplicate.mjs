import {createHash} from 'node:crypto';

const hash=value=>createHash('sha256').update(value).digest('hex');
// Preserve operators, numbers, negation and case inside code. Punctuation-only
// tokenization must never make `x < 3` equivalent to `x > 3`.
export function canonicalText(value){
  return value.normalize('NFKC').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;/g,"'")
    .replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\r\n/g,'\n')
    .split(/(```[\s\S]*?```|`[^`]+`)/g).map((part,i)=>i%2?part:part.toLowerCase().replace(/\*\*([^*]+)\*\*/g,'$1')).join('')
    .replace(/\s+/g,' ').trim();
}
export const contentFingerprint=q=>hash(JSON.stringify([q.cert,canonicalText(q.stem),q.options.map(o=>canonicalText(o.text)).sort()]));
const correctText=q=>q.options.filter(o=>q.answerIds.includes(o.id)).map(o=>canonicalText(o.text)).sort().join('\n');
const reviewHash=q=>hash(contentFingerprint(q)+'\n'+correctText(q));
const tokens=text=>canonicalText(text).match(/[\p{L}\p{N}_]+|[<>=!+*/%-]+/gu)||[];
const grams=text=>{const words=tokens(text);return new Set(words.slice(1).map((w,i)=>words[i]+' '+w));};
const dice=(a,b)=>{if(!a.size||!b.size)return 0;let shared=0;for(const x of a)if(b.has(x))shared++;return 2*shared/(a.size+b.size);};
const pairKey=(a,b)=>[a,b].sort().join('|');
const choicesScore=(a,b)=>{
  if(a.length!==b.length)return 0;
  // Small answer sets: solve the assignment exactly, not greedy A->A matching.
  function best(i,used){if(i===a.length)return 0;let result=0;for(let j=0;j<b.length;j++)if(!(used&(1<<j)))result=Math.max(result,dice(a[i],b[j])+best(i+1,used|(1<<j)));return result;}
  return best(0,0)/a.length;
};

export function deduplicateQuestions(input,decisions=[]){
  const ids=new Set();
  for(const q of input){if(ids.has(q.id))throw new Error('Duplicate source ID: '+q.id);ids.add(q.id);}
  const questions=[],duplicates=[],conflicts=[],candidates=[],quarantined=[],aliases={};
  const seen=new Map(),features=new Map(),decisionsByKey=new Map(decisions.map(d=>[pairKey(d.left,d.right),d]));
  function merge(original,duplicate,reason,reviewedMap){
    const optionMap=reviewedMap||Object.fromEntries(duplicate.options.map(o=>[o.id,original.options.find(other=>canonicalText(other.text)===canonicalText(o.text))?.id]));
    original.alternateSources||=[];
    original.alternateSources.push({...duplicate.source,questionId:duplicate.id,sourceSet:duplicate.sourceSet,examVersion:duplicate.examVersion,optionMap});
    duplicates.push({kept:original.id,removed:duplicate.id,reason});
    aliases[duplicate.id]={id:original.id,optionMap};
  }
  for(const original of input){
    const q=structuredClone(original),fingerprint=contentFingerprint(q),exact=seen.get(fingerprint);
    q.contentHash=fingerprint;
    if(exact){
      if(correctText(exact)!==correctText(q)){
        conflicts.push({kept:exact.id,withheld:q.id,reason:'identical-content-different-answer',answers:[{id:exact.id,correctText:correctText(exact)},{id:q.id,correctText:correctText(q)}]});
        quarantined.push({id:q.id,reason:'answer-conflict',related:exact.id});
        continue;
      }
      merge(exact,q,'normalized-stem-and-unordered-options');continue;
    }
    const f={stem:grams(q.stem),words:new Set(tokens(q.stem)),options:q.options.map(o=>grams(o.text)),optionWords:q.options.map(o=>new Set(tokens(o.text)))};
    let withheld=false;
    for(const existing of questions){
      if(existing.cert!==q.cert)continue;
      const ef=features.get(existing.id),stemScore=Math.max(dice(ef.stem,f.stem),0.85*dice(ef.words,f.words));
      if(stemScore<0.33)continue;
      const optionScore=Math.max(choicesScore(ef.options,f.options),0.85*choicesScore(ef.optionWords,f.optionWords));
      if(!(stemScore>=0.82||(stemScore>=0.45&&optionScore>=0.45)||(stemScore>=0.33&&optionScore>=0.75)))continue;
      const decision=decisionsByKey.get(pairKey(existing.id,q.id));
      const hashes={[existing.id]:reviewHash(existing),[q.id]:reviewHash(q)};
      const reviewed=decision&&decision.hashes?.[existing.id]===hashes[existing.id]&&decision.hashes?.[q.id]===hashes[q.id];
      const record={left:existing.id,right:q.id,stemSimilarity:+stemScore.toFixed(3),optionSimilarity:+optionScore.toFixed(3),hashes,decision:reviewed?decision.action:'pending',reason:reviewed?decision.reason:undefined};
      candidates.push(record);
      if(reviewed&&decision.action==='distinct')continue;
      // Fuzzy matches never auto-merge. Manual duplicate decisions must also
      // preserve an exact option mapping, so old learner answers remain valid.
      const mapping=decision?.optionMap;
      const validMapping=mapping&&decision.kept===existing.id&&q.options.length===existing.options.length&&q.options.every(o=>existing.options.some(x=>x.id===mapping[o.id]))&&new Set(Object.values(mapping)).size===existing.options.length&&q.answerIds.map(id=>mapping[id]).sort().join('|')===[...existing.answerIds].sort().join('|');
      if(reviewed&&decision.action==='duplicate'&&validMapping)merge(existing,q,'reviewed-near-duplicate',mapping);
      else quarantined.push({id:q.id,reason:reviewed&&decision.action==='duplicate'?'reviewed-duplicate-with-different-options':'needs-duplicate-review',related:existing.id});
      withheld=true;break;
    }
    if(!withheld){questions.push(q);seen.set(fingerprint,q);features.set(q.id,f);}
  }
  return {questions,report:{algorithm:'conservative-v2',rawCount:input.length,retainedCount:questions.length,duplicates,conflicts,candidates,quarantined,aliases}};
}

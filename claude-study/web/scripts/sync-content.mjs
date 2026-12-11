import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
await mkdir(new URL('public/data/',root),{recursive:true});
for(const name of ['questions.json','catalog.json','learning.json','deduplication-report.json'])await cp(new URL('content/'+name,root),new URL('public/data/'+name,root));
await cp(new URL('content/source-notices/',root),new URL('public/source-notices/',root),{recursive:true});
console.log('Updated question bank, catalog and learning notes in '+fileURLToPath(new URL('public/data/',root)));

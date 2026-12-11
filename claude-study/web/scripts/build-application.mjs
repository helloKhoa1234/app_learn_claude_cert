import {spawnSync} from 'node:child_process';
import {readdir,writeFile} from 'node:fs/promises';
const build=spawnSync(process.execPath,['scripts/run-framework.mjs','build'],{stdio:'inherit'});
if(build.status!==0)process.exit(build.status||1);
const assets=[];
async function collect(path='dist/client',prefix=''){
  for(const entry of await readdir(path,{withFileTypes:true})){
    const rel=prefix+'/'+entry.name;
    if(entry.isDirectory())await collect(path+'/'+entry.name,rel);
    else if(/\.(js|css|woff2|svg)$/.test(entry.name)&&entry.name!=='sw.js')assets.push(rel);
  }
}
await collect();
await writeFile('dist/client/offline-assets.json',JSON.stringify(assets));
console.log('Offline asset index: '+assets.length+' files.');

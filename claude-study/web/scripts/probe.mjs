const base=process.env.STUDY_URL||'http://127.0.0.1:4173';
for(const path of ['/','/data/questions.json','/manifest.webmanifest']){const r=await fetch(base+path);console.log(path,r.status);if(!r.ok)process.exitCode=1;}
const r=await fetch(base+'/api/translate',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({text:'Select the best answer.'})});
console.log('Live translation',r.status,await r.text());

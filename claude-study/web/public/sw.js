const CACHE='claude-study-v2';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 const response=await fetch('/offline-assets.json');
 const assets=response.ok?await response.json():[];
 const urls=['/','/favicon.svg','/manifest.webmanifest','/data/questions.json','/data/catalog.json','/data/learning.json',...assets];
 await cache.addAll([...new Set(urls)]);
})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('claude-study-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||request.headers.has('RSC'))return;
 if(request.mode==='navigate'||url.pathname.startsWith('/data/'))event.respondWith(fetch(request).then(response=>{if(response.ok){const clone=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,clone)));}return response;}).catch(async()=>await caches.match(request)||new Response('Hãy kết nối mạng để mở ứng dụng lần đầu.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
 else if(/\.(js|css|svg|woff2)$/.test(url.pathname))event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const clone=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,clone)));}return response;})));
});

'use strict';
// The authenticated launcher populates this cache with versioned UI assets only.
// Never cache API responses, login callbacks, messages or planner records.
const scope=self.registration.scope;
const shell='vt-launch-v4';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(shell);
  await cache.addAll(['./','launch.css','boot.js','icon-192.png','icon-180.png','icon-512.png','app.webmanifest'].map(path=>new Request(new URL(path,scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith('vt-launch-') && key!==shell)await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=e.request.url;
  if (!url.startsWith(scope)||e.request.method!=='GET') return;
  const path=url.slice(scope.length);
  if (path.startsWith('app/')) {
    if (e.request.mode==='navigate' && e.request.destination==='document') {
      e.respondWith(Response.redirect(scope)); return;
    }
    const hash=path.split('/')[1];
    e.respondWith((async()=>{
      if (/^[0-9a-f]{64}$/.test(hash)) {
        const res=await caches.match(e.request,{cacheName:'vt-app-'+hash});
        if(res)return res;
      }
      return new Response('Reopen Vojtable from the Home Screen.',{status:404});
    })());
  } else if (['','index.html','launch.css','boot.js','icon-192.png','icon-180.png','icon-512.png','app.webmanifest'].includes(path)){
    e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.match(path==='index.html'?scope:e.request,{cacheName:shell})));
  }
});

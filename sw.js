const CACHE='aura-demo-v1',FILES=['./','./index.html','./style.css','./app.js','./knowledge.js','./engine.js','./tools.js','./brand.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const base=new URL(self.registration.scope);
const path=f=>new URL(f,base);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(path(f),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('aura-demo-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==base.origin||!u.href.startsWith(base.href))return;const f=req.mode==='navigate'?'./index.html':FILES.find(s=>path(s).pathname===u.pathname);if(!f)return;
 e.respondWith((async()=>{try{const r=await fetch(req);if(!r.ok)throw Error('unavailable');const c=await caches.open(CACHE);await c.put(path(f),r.clone());return r}catch(_){return await caches.match(path(f))||Response.error()}})());});

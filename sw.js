const C='nido-v1',F=['./','index.html','app.js','worker.js','manifest.json','icon.png'];
oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>skipWaiting()));
onactivate=e=>e.waitUntil(clients.claim());
onfetch=e=>{const u=new URL(e.request.url),own=u.origin===location.origin,cdn=/(^|\.)esm\.run$|^cdn\.jsdelivr\.net$/.test(u.hostname);
if(e.request.method!=='GET'||!(own||cdn))return;
const net=()=>fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return r});
e.respondWith(cdn?caches.match(e.request).then(h=>h||net()):net().catch(()=>caches.match(e.request,{ignoreSearch:true})))};

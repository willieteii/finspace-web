const CACHE='finspace-shell-v9';
const shell=['./','./index.html','./style.css','./validation.js','./app.js','./brokers.js','./holdings.js','./cards.js','./allocation.js','./install.js','./push.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(shell)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('finspace-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}
    return r;
  }).catch(async()=>await caches.match(e.request)|| (e.request.mode==='navigate'?await caches.match('./'):Response.error())));
});
self.addEventListener('push',e=>{
  let data={};try{data=e.data?.json()||{}}catch{}
  const title=typeof data.title==='string'?data.title.slice(0,80):'Finspace 美元提醒';
  const body=typeof data.body==='string'?data.body.slice(0,240):'請開啟 Finspace 查看匯率。';
  e.waitUntil(self.registration.showNotification(title,{body,icon:'./icon-192.png',tag:'finspace-fx'}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    const page=list.find(c=>c.url.startsWith(self.registration.scope));
    return page?page.focus():clients.openWindow(self.registration.scope);
  }));
});

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0}).format(n);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
let assets=read('fin-assets',[]), watches=read('fin-watch',[{market:'TW',ticker:'2330'},{market:'US',ticker:'AAPL'}]);
let manual=read('fin-fx',null), fx=null, days=30, editing=-1, quotes=new Map();
const save=()=>{localStorage.setItem('fin-assets',JSON.stringify(assets));localStorage.setItem('fin-watch',JSON.stringify(watches));localStorage.setItem('fin-fx',JSON.stringify(manual))};
const rate=()=>fx?.price||manual;
const converted=(a,n)=>a.currency==='USD'?(rate()?n*rate():null):n;
const colors=['#a8d8b6','#e4bd79','#84b9c5','#c0a9da','#e79b88','#77ad91'];
function renderAssets(){
 let total=0,reserved=0,unknown=false, groups=new Map();
 for(const a of assets){let v=converted(a,a.amount),r=converted(a,a.reserved);if(v===null){unknown=true;continue}total+=v;reserved+=r;groups.set(a.purpose,(groups.get(a.purpose)||0)+v)}
 if(typeof holdingsTotal==='function'){const h=holdingsTotal();total+=h.total;unknown=unknown||h.unknown;if(h.total-h.brokerage)groups.set('證券持倉',(groups.get('證券持倉')||0)+h.total-h.brokerage);if(h.brokerage)groups.set('美股複委託',(groups.get('美股複委託')||0)+h.brokerage)}
 if(typeof cardsTotal==='function')reserved+=cardsTotal();
 $('net').textContent=unknown?'NT$ '+money(total)+' + 未換算': 'NT$ '+money(total);
 $('summary').textContent='已預留 NT$ '+money(reserved)+'　·　可運用 NT$ '+money(total-reserved)+(unknown?'（不含未換算項目）':'');
 $('allocationBar').innerHTML=[...groups].map(([k,v],i)=>'<div style="width:'+(total?v/total*100:0)+'%;background:'+colors[i%colors.length]+'"></div>').join('');
 $('legend').innerHTML=[...groups].map(([k,v],i)=>'<span><i class="swatch" style="background:'+colors[i%colors.length]+'"></i>'+esc(k)+' '+(total?(v/total*100).toFixed(1):0)+'%</span>').join('');
 $('accountList').innerHTML=assets.length?assets.map((a,i)=>'<div class="row"><div><strong>'+esc(a.bank)+'</strong><span class="muted">'+esc(a.purpose)+' · '+esc(a.currency)+'</span></div><div class="right"><strong>'+money(a.amount)+'</strong><span class="muted">預留 '+money(a.reserved)+(a.due?' · '+esc(a.due):'')+'</span><div><button class="link" data-edit="'+i+'">編輯</button><button class="link" data-del="'+i+'">刪除</button></div></div></div>').join(''):'<div class="empty">尚無帳戶。新增資產以建立銀行與用途配置。</div>';
 if(typeof renderAllocation==='function')renderAllocation();
}
const dialog=$('assetDialog'), form=$('assetForm');
function openAsset(i=-1){editing=i;form.reset();$('dialogTitle').textContent=i<0?'新增資產':'編輯資產';if(i>=0)for(const k of ['bank','purpose','currency','amount','reserved','due','assetClass'])form.elements[k].value=assets[i][k]??(k==='assetClass'?'cash':'');dialog.showModal()}
$('add').onclick=$('add2').onclick=()=>openAsset();
$('cancel').onclick=()=>dialog.close();
form.onsubmit=e=>{e.preventDefault();let a=Object.fromEntries(new FormData(form));a.bank=a.bank.trim();a.purpose=a.purpose.trim();a.amount=Number(a.amount);a.reserved=Number(a.reserved);if(!safeText(a.bank)||!safeText(a.purpose)||!safeNumber(a.amount)||!safeNumber(a.reserved)||!safeDate(a.due)||!['TWD','USD'].includes(a.currency)||!['cash','other'].includes(a.assetClass)||a.reserved>a.amount){alert('請檢查文字、日期與金額。文字不可含角括號或控制字元，預留金額不可超過餘額。');return}if(editing<0)assets.push(a);else assets[editing]=a;save();renderAssets();dialog.close();if(typeof renderAllocation==='function')renderAllocation()};
$('accountList').onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.edit!==undefined)openAsset(Number(b.dataset.edit));if(b.dataset.del!==undefined&&confirm('確定刪除此帳戶項目？')){assets.splice(Number(b.dataset.del),1);save();renderAssets()}};
let staticMode=null, snapshotPromise=null, snapshotTime=0;
const dailyRequests=new Map();
let activeDaily=0;
const dailyWaiters=[];
async function withDailySlot(task){
  if(activeDaily>=4)await new Promise(resolve=>dailyWaiters.push(resolve));else activeDaily++;
  try{return await task()}finally{const next=dailyWaiters.shift();if(next)next();else activeDaily--}
}
function closeTime(date,tw){
  if(tw)return Date.parse(date+'T13:30:00+08:00')/1000;
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(new Date(date+'T21:00:00Z'));
  const offset=Number(parts.find(p=>p.type==='timeZoneName')?.value.replace('GMT',''));
  return Date.parse(date+'T16:00:00Z')/1000-offset*3600;
}
function dailyQuote(symbol){
  const old=dailyRequests.get(symbol);
  if(old&&Date.now()-old.time<300000)return old.promise;
  const promise=withDailySlot(async()=>{
    const tw=/^\d{4,6}\.(TW|TWO)$/.test(symbol);
    if(!tw&&!/^[A-Z][A-Z0-9.-]{0,11}$/.test(symbol))return null;
    const ticker=tw?symbol.split('.')[0]:symbol;
    const start=new Date(Date.now()-14*86400000).toISOString().slice(0,10);
    const params=new URLSearchParams({dataset:tw?'TaiwanStockPrice':'USStockPrice',data_id:ticker,start_date:start});
    const r=await fetch('https://api.finmindtrade.com/api/v4/data?'+params,{signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw Error('行情來源暫時無法使用');
    const j=await r.json();
    const rows=(Array.isArray(j.data)?j.data:[]).filter(x=>x.stock_id===ticker&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(tw?x.close:x.Close))
      .map(x=>({time:closeTime(x.date,tw),price:tw?x.close:x.Close,date:x.date}))
      .filter(x=>Number.isFinite(x.time)&&x.time<=Date.now()/1000&&x.price>0).sort((a,b)=>a.time-b.time);
    if(!rows.length)return null;
    const last=rows.at(-1);
    return {symbol,price:last.price,previous:rows.at(-2)?.price,currency:tw?'TWD':'USD',time:last.time,source:'FinMind 日收盤',date:last.date};
  }).catch(()=>null);
  dailyRequests.set(symbol,{time:Date.now(),promise});return promise;
}
function quoteTime(q){return q.source?q.source+' · '+q.date:new Date(q.time*1000).toLocaleString('zh-TW')}
async function snapshot(){
  if(!snapshotPromise||Date.now()-snapshotTime>60000){
    snapshotTime=Date.now();snapshotPromise=fetch('./quotes.json?t='+Math.floor(Date.now()/60000)).then(r=>r.ok?r.json():null).catch(()=>null);
  }
  return snapshotPromise;
}
async function quote(symbol,allowDaily=true){
  if(staticMode===null)staticMode=fetch('./deployment.json',{cache:'no-store'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('json')).catch(()=>false);
  if(await staticMode){
    $('pagesNotice').hidden=false;
    $('pagesNotice').textContent='網站預設行情定期更新。其他股票可由 FinMind 查詢日收盤價，僅傳送股票代碼。報價時間以各筆資料為準。';
    const data=await snapshot(),base=data?.quotes?.[symbol]||null;
    if(symbol==='TWD=X'){if(!base)throw Error('匯率暫時無法取得');return base}
    const daily=allowDaily?await dailyQuote(symbol):null;
    const q=daily&&(!base||daily.time>base.time)?daily:base;
    if(!q)throw Error('行情暫時無法取得');
    return q;
  }
  let r=await fetch('./api/quote?symbol='+encodeURIComponent(symbol));let j=await r.json();if(!r.ok)throw Error(j.error);return j
}
const symbol=w=>w.ticker+(['US','US_RE'].includes(w.market)?'':'.'+w.market);
function renderWatch(){
 $('watchList').innerHTML=watches.map((w,i)=>{let q=quotes.get(symbol(w)),change=q?.previous?(q.price/q.previous-1)*100:null;return '<div class="row"><div><strong>'+esc(w.ticker)+'</strong><span class="muted">'+(w.market==='US'?'美股':w.market==='TW'?'台股上市':'台股上櫃')+'</span></div><div class="right"><strong>'+(q?esc(q.currency)+' '+q.price.toLocaleString('en-US',{maximumFractionDigits:2}):'—')+'</strong><span class="muted">'+(q?(change===null?'':(change>=0?'+':'')+change.toFixed(2)+'% · ')+esc(quoteTime(q)):'尚無報價')+'</span><div><button class="link" data-remove="'+i+'">移除</button></div></div></div>'}).join('')||'<div class="empty">加入想追蹤的股票。</div>';
}
let watchRun=0;
async function refreshWatch(){let run=++watchRun;$('refresh').disabled=true;await Promise.all(watches.map(async w=>{try{let q=await quote(symbol(w));if(run===watchRun)quotes.set(symbol(w),q)}catch{if(run===watchRun)quotes.delete(symbol(w))}}));if(run===watchRun){renderWatch();$('refresh').disabled=false;if(typeof refreshHoldings==='function')await refreshHoldings()}}
$('watchForm').onsubmit=e=>{e.preventDefault();let ticker=$('ticker').value.trim().toUpperCase(),market=$('market').value;if(!(market==='US'?/^[A-Z][A-Z0-9.-]{0,11}$/:/^[0-9]{4,6}$/).test(ticker)){alert('請輸入有效的股票代碼。');return}if(!watches.some(w=>w.ticker===ticker&&w.market===market))watches.push({ticker,market});$('ticker').value='';save();renderWatch();refreshWatch()};
$('watchList').onclick=e=>{let b=e.target.closest('[data-remove]');if(b){watches.splice(Number(b.dataset.remove),1);save();renderWatch();refreshWatch()}};
$('refresh').onclick=refreshWatch;
function drawFx(){
 $('fxPrice').textContent=fx?fx.price.toFixed(4):'—';
 $('fxTime').textContent=fx?'行情時間 '+new Date(fx.time*1000).toLocaleString('zh-TW'):'行情無法取得；可輸入手動匯率換算資產';
 let cutoff=Date.now()/1000-days*86400, h=(fx?.history||[]).filter(x=>x.time>=cutoff);
 if(h.length<2){$('chart').innerHTML='';$('signal').textContent='歷史資料不足，無法比較區間低點。';return}
 let vals=h.map(x=>x.price),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
 let points=vals.map((v,i)=>(5+i/(vals.length-1)*490).toFixed(1)+','+(90-(v-lo)/span*80).toFixed(1)).join(' ');
 $('chart').innerHTML='<svg viewBox="0 0 500 100" role="img" aria-label="美元匯率走勢"><polyline points="'+points+'" fill="none" stroke="#258165" stroke-width="3" stroke-linejoin="round"/></svg>';
 let diff=(fx.price/lo-1)*100;
 $('signal').textContent=days+' 天收盤區間低點 '+lo.toFixed(4)+' · 目前與低點差距 '+diff.toFixed(2)+'%。'+(diff<=0.5?'接近低點，可考慮依需求分批換匯。':'距離低點仍有差距，可持續觀察。')+'請確認銀行即期賣出價與費用。';
}
async function refreshFx(){$('fxRefresh').disabled=true;try{fx=await quote('TWD=X')}catch{fx=null}finally{$('fxRefresh').disabled=false;drawFx();renderAssets();if(typeof renderHoldings==='function')renderHoldings()}}
$('fxRefresh').onclick=refreshFx;
$('ranges').onclick=e=>{let b=e.target.closest('[data-days]');if(!b)return;days=Number(b.dataset.days);document.querySelectorAll('#ranges button').forEach(x=>x.classList.toggle('selected',x===b));drawFx()};
$('manualFx').value=manual||'';$('manualFx').oninput=()=>{let n=Number($('manualFx').value);manual=safeNumber(n,1e6)&&n>0?n:null;save();renderAssets()};
document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{document.querySelectorAll('nav a').forEach(x=>x.classList.toggle('active',x===a))});
renderAssets();renderWatch();drawFx();refreshWatch();refreshFx();

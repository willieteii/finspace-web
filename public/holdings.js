let holdings=read('fin-holdings',[]), holdingQuotes=new Map(), holdingEdit=-1;
const saveHoldings=()=>localStorage.setItem('fin-holdings',JSON.stringify(holdings));
const holdingSymbol=h=>symbol(h);
function holdingValue(h){
  const q=holdingQuotes.get(holdingSymbol(h));
  const price=q?.price??h.manual;
  const currency=['US','US_RE'].includes(h.market)?'USD':'TWD';
  return {price,currency,value:price?converted({currency},price*h.qty):null,live:!!q};
}
function holdingsTotal(){
  let total=0,brokerage=0,unknown=false;
  for(const h of holdings){const v=holdingValue(h).value;if(v===null)unknown=true;else {total+=v;if(h.market==='US_RE')brokerage+=v}}
  return {total,brokerage,unknown};
}
function renderHoldings(){
  const row=(h,i)=>{
    const v=holdingValue(h),q=holdingQuotes.get(holdingSymbol(h));
    return '<div class="row"><div><strong>'+esc(h.ticker)+' · '+esc(h.market==='US_RE'?'美股複委託':h.market==='US'?'美股':h.market==='TW'?'台股上市':'台股上櫃')+'</strong><span class="muted">'+esc(h.qty)+' 股 · '+(v.price?esc(v.currency)+' '+v.price.toLocaleString('en-US',{maximumFractionDigits:4}):'尚無價格')+(v.live?'':' · 手動／未取得行情')+'</span></div><div class="right"><strong>'+(v.value===null?'未換算':'NT$ '+money(v.value))+'</strong><span class="muted">'+(q?esc(quoteTime(q)):'')+'</span><div><button class="link" data-he="'+i+'">編輯</button><button class="link" data-hd="'+i+'">刪除</button></div></div></div>';
  };
  $('holdingList').innerHTML=['TW','US','US_RE'].map(type=>{
    const group=holdings.map((h,i)=>({h,i})).filter(x=>brokerType(x.h.market)===type);
    const boxes=brokers.filter(b=>b.type===type).map(b=>({name:b.name,items:group.filter(x=>x.h.account===b.id)}));
    const unassigned=group.filter(x=>!boxes.some(b=>b.items.includes(x)));
    if(unassigned.length)boxes.push({name:'未分類',items:unassigned});
    return '<div class="broker-group"><h3>'+esc(brokerTypes[type])+'</h3><div class="broker-grid">'+
      (boxes.map(b=>{
        const values=b.items.map(x=>holdingValue(x.h).value),sum=values.reduce((n,v)=>n+(v??0),0);
        return '<div class="broker-box"><strong>'+esc(b.name)+'</strong><div class="muted">NT$ '+money(sum)+(values.includes(null)?' · 部分未換算':'')+'</div>'+
          (b.items.map(x=>row(x.h,x.i)).join('')||'<div class="empty">尚無持倉</div>')+'</div>';
      }).join('')||'<div class="empty">尚無證券戶，請至管理證券戶新增。</div>')+'</div></div>';
  }).join('');
}
async function refreshHoldings(){
  $('holdingRefresh').disabled=true;
  await Promise.all([...new Set(holdings.map(holdingSymbol))].map(async s=>{
    try{holdingQuotes.set(s,await quote(s,watches.some(w=>symbol(w)===s)))}catch{holdingQuotes.delete(s)}
  }));
  $('holdingRefresh').disabled=false;renderHoldings();renderAssets();
}
$('holdingRefresh').onclick=refreshHoldings;
$('syncWatch').onclick=async()=>{
  let added=0;
  for(const h of holdings){
    const market=h.market==='US_RE'?'US':h.market;
    if(!watches.some(w=>w.market===market&&w.ticker===h.ticker)){watches.push({market,ticker:h.ticker});added++}
  }
  save();renderWatch();$('syncStatus').textContent='已加入 '+added+' 檔新代碼，正在更新行情與持倉市值。';
  $('syncWatch').disabled=true;
  try{
    await refreshWatch();
    const missing=[...new Set(holdings.map(holdingSymbol))].filter(s=>!holdingQuotes.has(s));
    $('syncStatus').textContent='已加入 '+added+' 檔新代碼。'+(missing.length?'尚無行情：'+missing.join('、')+'。請稍後重試。':'持倉市值已重新計算。');
  }finally{$('syncWatch').disabled=false}
};
const hf=$('holdingForm');
hf.onsubmit=e=>{
  e.preventDefault();const f=new FormData(hf);
  const h={market:f.get('market'),ticker:String(f.get('ticker')).trim().toUpperCase(),qty:Number(f.get('qty')),manual:f.get('manual')?Number(f.get('manual')):null,account:String(f.get('account')||'')};
  if(h.account&&!brokers.some(b=>b.id===h.account&&b.type===brokerType(h.market))){alert('請選擇對應的證券戶。');return}
  if(!safeTicker(h.market,h.ticker)||!safeNumber(h.qty,1e12)||h.qty<=0||h.manual!==null&&(!safeNumber(h.manual,1e9)||h.manual<=0)){alert('請確認股票代碼、股數與價格。');return}
  if(holdingEdit<0)holdings.push(h);else holdings[holdingEdit]=h;
  holdingEdit=-1;hf.reset();fillBrokerSelect();hf.querySelector('button').textContent='加入持倉';saveHoldings();renderHoldings();renderAssets();refreshHoldings();
};
$('holdingList').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.he!==undefined){holdingEdit=Number(b.dataset.he);const h=holdings[holdingEdit];for(const k of ['market','ticker','qty','manual'])hf.elements[k].value=h[k]??'';fillBrokerSelect(h.account||'');hf.querySelector('button').textContent='儲存持倉';hf.scrollIntoView({behavior:'smooth'})}
  if(b.dataset.hd!==undefined&&confirm('確定刪除此持倉？')){holdings.splice(Number(b.dataset.hd),1);holdingEdit=-1;hf.reset();fillBrokerSelect();hf.querySelector('button').textContent='加入持倉';saveHoldings();renderHoldings();renderAssets()}
};
$('analyze').onclick=()=>{
  const groups=new Map();let total=0,reserved=0,missing=false;
  for(const a of assets){const v=converted(a,a.amount),r=converted(a,a.reserved);if(v===null){missing=true;continue}total+=v;reserved+=r;groups.set(a.purpose,(groups.get(a.purpose)||0)+v)}
  const h=holdingsTotal();total+=h.total;missing=missing||h.unknown;
  if(h.total-h.brokerage)groups.set('證券持倉',(groups.get('證券持倉')||0)+h.total-h.brokerage);
  if(h.brokerage)groups.set('美股複委託',(groups.get('美股複委託')||0)+h.brokerage);
  if(typeof cardsTotal==='function')reserved+=cardsTotal();
  const lines=[...groups].map(([k,v])=>'- '+k+'：NT$ '+money(v)+'（'+(total?v/total*100:0).toFixed(1)+'%）');
  $('analysisText').value=['請協助檢視我的資產配置，說明集中風險、現金與預留支出是否充足，提出需要我進一步確認的問題及可考慮的調整方向。請說明假設與風險。','資產總額（已換算部分）：NT$ '+money(total),'預留支出：NT$ '+money(reserved),'可運用資產：NT$ '+money(total-reserved),...lines,...(typeof cardAnalysis==='function'?cardAnalysis():[]),missing?'部分資產缺少價格或匯率，未計入。':'', '此摘要不含銀行帳號。'].filter(Boolean).join('\n');
  $('copyStatus').textContent='';$('analysisDialog').showModal();
};
$('analysisClose').onclick=()=>$('analysisDialog').close();
$('copyAnalysis').onclick=async()=>{try{await navigator.clipboard.writeText($('analysisText').value);$('copyStatus').textContent='已複製，可貼到 ChatGPT。'}catch{$('analysisText').select();$('copyStatus').textContent='請長按或使用複製功能複製文字。'}};
$('export').onclick=()=>{
  const blob=new Blob([JSON.stringify({version:1,assets,holdings,watches,manual,brokers,cards:typeof getCards==='function'?getCards():[]},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='finspace-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>2*1024*1024)throw Error('File too large');
    const b=JSON.parse(await file.text());
    const num=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
    const validMarket=h=>safeTicker(h.market,h.ticker);
    if(b.version!==1||!Array.isArray(b.assets)||b.assets.length>1000||!b.assets.every(a=>a&&safeText(a.bank)&&safeText(a.purpose)&&['TWD','USD'].includes(a.currency)&&safeNumber(a.amount)&&safeNumber(a.reserved)&&safeDate(a.due)&&a.reserved<=a.amount)||!Array.isArray(b.holdings)||b.holdings.length>1000||!b.holdings.every(h=>h&&validMarket(h)&&safeNumber(h.qty,1e12)&&h.qty>0&&(h.manual==null||safeNumber(h.manual,1e9)&&h.manual>0))||!Array.isArray(b.watches)||b.watches.length>1000||!b.watches.every(w=>w&&validMarket(w))||!(b.manual==null||safeNumber(b.manual,1e6)&&b.manual>0))throw Error();
    if(!validCards(b.cards??[]))throw Error();
    if(!b.assets.every(a=>a.assetClass==null||['cash','other'].includes(a.assetClass)))throw Error();
    const importedBrokers=b.brokers??defaultBrokers();
    if(!validBrokers(importedBrokers)||!b.holdings.every(h=>!h.account||importedBrokers.some(x=>x.id===h.account&&x.type===brokerType(h.market))))throw Error();
    if(confirm('匯入會取代此瀏覽器的資料，確定繼續？')){assets=b.assets;holdings=b.holdings;watches=b.watches;manual=b.manual;save();saveHoldings();setBrokers(importedBrokers);setCards(b.cards??[]);location.reload()}
  }catch{alert('備份格式無效，請選擇 Finspace 匯出的 JSON。')}
  finally{e.target.value=''}
};
initBrokers();renderHoldings();renderAssets();refreshHoldings();

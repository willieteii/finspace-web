const allocationColors=['#287c63','#5e9bb0','#d3a353','#9c87bf','#dc8875','#78a895'];
let allocationView='class',previewSnapshot=null,aiBusy=false;
const kindNames={emergency:'緊急預備',travel:'旅遊',insurance:'保險',other:'其他'};
function purposeKind(s){
  if(/緊急|預備金|急用/.test(s||''))return 'emergency';
  if(/旅遊|旅行|旅費/.test(s||''))return 'travel';
  if(/保險|保費|壽險|醫療險/.test(s||''))return 'insurance';
  return 'other';
}
const etfExamples=new Set(['TW:0050','TW:009802','US:VOO']);
function allocationSnapshot(asOf=new Date().toISOString()){
  const accounts=[],holdingsOut=[],bills=[],upcoming=[];
  const quality={unconvertedAccounts:0,unpricedHoldings:0,manualPrices:0,stalePrices:0,unconvertedBills:0,
    fx:fx?.price?'live':manual?'manual':'missing'};
  const accountMap=new Map(),holdingMap=new Map(),billMap=new Map();
  for(const a of assets){
    const value=converted(a,a.amount),reserved=converted(a,a.reserved);
    if(value===null||reserved===null){quality.unconvertedAccounts++;continue}
    const type=a.assetClass==='other'?'other':'cash',kind=purposeKind(a.purpose),key=type+':'+kind;
    const g=accountMap.get(key)||{type,kind,value:0,reserved:0};
    g.value+=value;g.reserved+=reserved;accountMap.set(key,g);
    if(reserved>0&&a.due&&safeDate(a.due))upcoming.push({kind,amount:reserved,due:a.due});
  }
  for(const h of holdings){
    const v=holdingValue(h),q=holdingQuotes.get(holdingSymbol(h));
    if(v.value===null||!Number.isFinite(v.value)){quality.unpricedHoldings++;continue}
    const market=['US','US_RE'].includes(h.market)?'US':'TW',key=market+':'+h.ticker;
    const source=q?(q.source?'daily':'market'):'manual';
    if(source==='manual')quality.manualPrices++;
    if(q&&Date.now()-q.time*1000>4*86400000)quality.stalePrices++;
    const g=holdingMap.get(key)||{ticker:h.ticker,market,value:0,source,instrument:etfExamples.has(key)?'etf':'unknown'};
    g.value+=v.value;
    if(source==='manual'||g.source==='manual')g.source='manual';
    else if(source==='daily')g.source='daily';
    holdingMap.set(key,g);
  }
  for(const b of getCards()){
    const kind=purposeKind(b.purpose),g=billMap.get(kind)||{kind,paid:0,unpaid:0};
    g[b.paid?'paid':'unpaid']+=b.amount;billMap.set(kind,g);
    if(!b.paid&&b.due&&safeDate(b.due))upcoming.push({kind:'card',amount:b.amount,due:b.due});
  }
  accounts.push(...accountMap.values());holdingsOut.push(...holdingMap.values());bills.push(...billMap.values());
  if(fx?.time&&Date.now()-fx.time*1000>4*86400000)quality.stalePrices++;
  return {asOf,currency:'TWD',accounts,holdings:holdingsOut,bills,upcoming,quality};
}
function allocationTotals(s){
  const cash=s.accounts.filter(a=>a.type==='cash').reduce((n,a)=>n+a.value,0);
  const other=s.accounts.filter(a=>a.type==='other').reduce((n,a)=>n+a.value,0);
  const tw=s.holdings.filter(h=>h.market==='TW').reduce((n,h)=>n+h.value,0);
  const us=s.holdings.filter(h=>h.market==='US').reduce((n,h)=>n+h.value,0);
  return {cash,other,tw,us,total:cash+other+tw+us};
}
function renderAllocation(){
  const s=allocationSnapshot(),t=allocationTotals(s),pct=v=>t.total?(100*v/t.total).toFixed(1)+'%':'—';
  const metrics=[['總資產',t.total,false],['投資資產',t.tw+t.us,true],['現金及其他',t.cash+t.other,true],
    ['台股市值',t.tw,true],['美股市值',t.us,true],['現金及其他金額',t.cash+t.other,false]];
  $('allocationMetrics').innerHTML=metrics.map(([name,v,ratio])=>'<div class="allocation-metric"><span class="muted">'+name+'</span><strong>NT$ '+money(v)+'</strong>'+(ratio?'<span class="muted">'+pct(v)+'</span>':'')+'</div>').join('');
  const rows=allocationView==='class'?[['現金',t.cash],['台股',t.tw],['美股',t.us],['其他',t.other]]:
    [...s.holdings].sort((a,b)=>b.value-a.value).map(h=>[h.ticker+' · '+(h.market==='TW'?'台股':'美股'),h.value]);
  $('allocationChart').innerHTML=rows.length?rows.map(([name,v],i)=>'<div class="allocation-line"><span>'+esc(name)+'</span><strong>NT$ '+money(v)+' · '+pct(v)+'</strong></div><div class="allocation-track"><i style="width:'+(t.total?100*v/t.total:0)+'%;background:'+allocationColors[i%allocationColors.length]+'"></i></div>').join(''):'<p class="muted">尚無可計價的投資持倉。</p>';
  const q=s.quality,notes=[];
  if(q.unconvertedAccounts)notes.push(q.unconvertedAccounts+' 筆帳戶未換算');
  if(q.unpricedHoldings)notes.push(q.unpricedHoldings+' 筆持倉未計價');
  if(q.manualPrices)notes.push(q.manualPrices+' 筆手動價格');
  if(q.stalePrices)notes.push(q.stalePrices+' 筆行情可能過時');
  if(q.fx==='manual')notes.push('使用手動匯率');
  $('allocationQuality').textContent='比例以已計價總資產為分母。'+(notes.length?' '+notes.join('、')+'。':'')+' 投資標的檢視僅列證券市值。';
}
$('allocation').querySelector('.allocation-tabs').onclick=e=>{
  const b=e.target.closest('[data-view]');if(!b)return;
  allocationView=b.dataset.view;
  $('allocation').querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('selected',x===b));renderAllocation();
};
function validEndpoint(value){
  try{
    const u=new URL(value);
    if(u.username||u.password||u.search||u.hash||u.pathname!=='/api/analysis')return null;
    if(u.origin===location.origin||u.protocol==='https:'&&u.hostname.endsWith('.workers.dev'))return u.href;
  }catch{}return null;
}
const localAnalysis=location.hostname==='localhost'||location.hostname==='127.0.0.1';
function showPreview(){
  previewSnapshot=allocationSnapshot();$('aiPreview').textContent=JSON.stringify(previewSnapshot,null,2);
}
function drawAnalysis(result,date){
  const root=$('aiResults');root.replaceChildren();
  if(!result)return;
  const labels={allocation:'整體配置評價',concentration:'投資集中風險',cash:'現金及預留支出',adjustments:'調整方向'};
  for(const [k,label] of Object.entries(labels)){
    if(typeof result[k]?.summary!=='string'||!Array.isArray(result[k].points))continue;
    const d=document.createElement('details'),title=document.createElement('summary'),p=document.createElement('p'),list=document.createElement('ul');
    title.textContent=label;p.textContent=result[k].summary;
    for(const point of result[k].points){const li=document.createElement('li');li.textContent=point;list.append(li)}
    d.append(title,p,list);root.append(d);
  }
  const stamp=document.createElement('p');stamp.className='muted';stamp.textContent='分析時間 '+new Date(date).toLocaleString('zh-TW')+' · 僅供規劃參考。';root.prepend(stamp);
}
$('aiOpen').onclick=()=>{
  $('aiEndpoint').value=read('fin-ai-endpoint',localAnalysis?location.origin+'/api/analysis':'');
  $('aiStatus').textContent='';showPreview();$('aiDialog').showModal();
};
$('aiClose').onclick=()=>$('aiDialog').close();
$('aiSubmit').onclick=async()=>{
  if(aiBusy)return;
  const endpoint=validEndpoint($('aiEndpoint').value.trim()),token=$('aiToken').value;
  if(!endpoint||token.length<24){$('aiStatus').textContent='請填寫有效的 Workers API 網址與至少 24 字元的分析通行碼。';return}
  const latest=allocationSnapshot(previewSnapshot.asOf);
  if(JSON.stringify(latest)!==JSON.stringify(previewSnapshot)){
    showPreview();$('aiStatus').textContent='資產資料已更新，請檢查摘要後再次確認。';return;
  }
  if(latest.holdings.length>250||latest.upcoming.length>250){$('aiStatus').textContent='資料筆數超過分析上限。';return}
  aiBusy=true;$('aiSubmit').disabled=true;$('aiClose').disabled=true;$('aiStatus').textContent='正在分析，請稍候…';
  try{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify(latest),signal:AbortSignal.timeout(65000)});
    let data;try{data=await r.json()}catch{throw Error('後端回應格式錯誤。')}
    if(!r.ok)throw Error(typeof data.error==='string'?data.error:'分析失敗。');
    if(!data.analysis||!data.date)throw Error('分析回應不完整。');
    localStorage.setItem('fin-ai-endpoint',JSON.stringify(endpoint));
    if($('aiSave').checked)localStorage.setItem('fin-ai-result',JSON.stringify({analysis:data.analysis,date:data.date}));
    drawAnalysis(data.analysis,data.date);$('aiSavedDate').textContent=$('aiSave').checked?'最近分析已儲存在此瀏覽器。':'本次分析未儲存。';
    $('aiDeleteSaved').hidden=!read('fin-ai-result',null);
    $('aiDialog').close();
  }catch(e){$('aiStatus').textContent=e.name==='TimeoutError'?'分析逾時，請稍後重試。':e.message||'分析失敗。'}
  finally{aiBusy=false;$('aiSubmit').disabled=false;$('aiClose').disabled=false}
};
$('aiDialog').addEventListener('cancel',e=>{if(aiBusy)e.preventDefault()});
const savedAnalysis=read('fin-ai-result',null);
if(savedAnalysis?.analysis&&savedAnalysis.date){drawAnalysis(savedAnalysis.analysis,savedAnalysis.date);$('aiSavedDate').textContent='顯示上次儲存的分析。';$('aiDeleteSaved').hidden=false}
$('aiDeleteSaved').onclick=()=>{if(confirm('刪除此瀏覽器儲存的分析？')){localStorage.removeItem('fin-ai-result');$('aiDeleteSaved').hidden=true;$('aiSavedDate').textContent='已刪除儲存的分析。';$('aiResults').replaceChildren()}};
renderAllocation();

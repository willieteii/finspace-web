let pushRegistration=null,pushSubscription=null,pushPublicKey=null;
const pushStatus=text=>{$('pushStatus').textContent=text};
function keyBytes(s){const b=atob(s.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))}
function updatePushButtons(){
  $('pushEnable').disabled=!pushPublicKey||!!pushSubscription;
  $('pushCopy').disabled=!pushSubscription;
  $('pushDisable').disabled=!pushSubscription;
}
async function initPush(){
  try{
    const saved=JSON.parse(localStorage.getItem('fin-push-preference')||'null');
    if(saved&&['price','p20','p60'].includes(saved.mode)&&Number.isFinite(saved.threshold)&&saved.threshold>=1&&saved.threshold<=100){
      $('pushMode').value=saved.mode;$('pushMode').onchange();
      $('pushThreshold').value=saved.threshold;
    }
  }catch{}
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
    pushStatus('此瀏覽器不支援 Web Push。iPhone 請使用支援版本並從主畫面開啟。');return;
  }
  try{
    const r=await fetch('./push-config.json',{cache:'no-store'});if(!r.ok)throw Error();
    pushPublicKey=(await r.json()).publicKey;if(!pushPublicKey)throw Error();
    pushRegistration=await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    pushSubscription=await pushRegistration.pushManager.getSubscription();
    updatePushButtons();pushStatus(pushSubscription?'此裝置已訂閱。請確認 GitHub Secret 已設定。':'尚未啟用。iPhone 請從主畫面開啟後點擊啟用。');
  }catch{pushPublicKey=null;updatePushButtons();pushStatus('無法初始化推播，請確認網站使用 HTTPS 並重新整理。')}
}
$('pushEnable').onclick=async()=>{
  try{
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){pushStatus('通知權限未授予，請檢查手機通知設定。');return}
    pushSubscription=await pushRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(pushPublicKey)});
    updatePushButtons();pushStatus('已取得此裝置訂閱。請複製私人設定並存入 GitHub Secret。');
  }catch{pushStatus('訂閱失敗。iPhone 請先加入主畫面，並檢查通知權限。')}
};
$('pushMode').onchange=()=>{
  const mode=$('pushMode').value,field=$('pushThreshold');
  $('pushThresholdLabel').textContent=mode==='price'?'到價門檻（TWD / USD）':'百分位上限（%）';
  field.value=mode==='price'?'32.00':mode==='p20'?'20':'30';
};
$('pushCopy').onclick=async()=>{
  const threshold=Number($('pushThreshold').value);
  if(!pushSubscription||!Number.isFinite(threshold)||threshold<1||threshold>100){pushStatus('請輸入 1 到 100 之間的匯率門檻。');return}
  const value=JSON.stringify({mode:$('pushMode').value,threshold,subscription:pushSubscription.toJSON()});
  try{localStorage.setItem('fin-push-preference',JSON.stringify({mode:$('pushMode').value,threshold}))}catch{}
  try{await navigator.clipboard.writeText(value);$('pushConfigText').value='';$('pushConfigText').hidden=true;pushStatus('已複製。請貼到 FINSPACE_PUSH_CONFIG 的 GitHub Secret。')}
  catch{$('pushConfigText').hidden=false;$('pushConfigText').value=value;$('pushConfigText').select();pushStatus('請手動複製私人設定到 GitHub Secret。')}
};
$('pushDisable').onclick=async()=>{
  if(!pushSubscription||!confirm('取消此裝置訂閱？請同時刪除 GitHub 中的 FINSPACE_PUSH_CONFIG。'))return;
  try{await pushSubscription.unsubscribe();pushSubscription=null;$('pushConfigText').value='';$('pushConfigText').hidden=true;updatePushButtons();pushStatus('已取消訂閱，請刪除 GitHub Secret。')}
  catch{pushStatus('取消失敗，請稍後重試。')}
};
initPush();

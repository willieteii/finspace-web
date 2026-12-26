const fs=require('node:fs'),webpush=require('web-push');
async function price(){
  for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
    try{
      const r=await fetch('https://'+host+'/v8/finance/chart/TWD%3DX?range=6mo&interval=1d',{
        headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(12000)});
      if(!r.ok)continue;
      const v=(await r.json()).chart?.result?.[0],m=v?.meta;
      if(Number.isFinite(m?.regularMarketPrice)&&m.regularMarketPrice>0&&Date.now()-m.regularMarketTime*1000<96*3600000)
        return {value:m.regularMarketPrice,time:m.regularMarketTime,closes:(v.indicators?.quote?.[0]?.close||[]).filter(n=>Number.isFinite(n)&&n>0)};
    }catch{}
  }
  throw Error('Market quote unavailable or stale');
}
async function main(){
  const output=sent=>{if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'sent='+sent+'\n')};
  output(false);
  if(!process.env.FINSPACE_PUSH_CONFIG||!process.env.FINSPACE_VAPID_PRIVATE_KEY){console.log('Push subscription not configured');return}
  let c;
  try{c=JSON.parse(process.env.FINSPACE_PUSH_CONFIG)}catch{throw Error('Invalid push configuration')}
  const s=c.subscription;
  let u;try{u=new URL(s.endpoint)}catch{throw Error('Invalid subscription endpoint')}
  if(u.protocol!=='https:'||u.username||u.password||
    !(/(^|\.)(googleapis\.com|mozilla\.com|mozilla\.org|apple\.com|windows\.com)$/.test(u.hostname))||
    typeof s.keys?.p256dh!=='string'||typeof s.keys?.auth!=='string'||
    !['price','p20','p60'].includes(c.mode||'price')||!Number.isFinite(c.threshold)||c.threshold<1||c.threshold>100)throw Error('Invalid push configuration');
  const publicConfig=JSON.parse(fs.readFileSync('public/push-config.json','utf8'));
  webpush.setVapidDetails(publicConfig.subject,publicConfig.publicKey,process.env.FINSPACE_VAPID_PRIVATE_KEY);
  const test=process.argv.includes('--test'),q=test?null:await price();
  let metric=q?.value,unit='TWD / USD';
  if(!test&&c.mode&&c.mode!=='price'){
    const n=c.mode==='p20'?20:60;
    if(q.closes.length<n)throw Error('Insufficient historical prices');
    metric=100*q.closes.slice(-n).filter(x=>x<=q.value).length/n;unit='百分位';
  }
  if(!test&&metric>c.threshold){console.log('Threshold not reached');return}
  const payload={title:test?'Finspace 推播測試':'Finspace 美元到價提醒',
    body:test?'手機推播已成功連線。':'USD/TWD '+q.value.toFixed(4)+'，'+unit+' '+metric.toFixed(2)+' 已達設定門檻 '+c.threshold+'。請確認銀行即期賣出價。'};
  try{await webpush.sendNotification(s,JSON.stringify(payload),{TTL:3600,timeout:15000})}
  catch(e){throw Error('Push delivery failed'+(e.statusCode?' (HTTP '+e.statusCode+')':''))}
  if(!test)output(true);
  console.log(test?'Test sent':'Threshold notification sent');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

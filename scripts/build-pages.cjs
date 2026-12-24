const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, '_site');
const symbols = JSON.parse(fs.readFileSync(path.join(root, 'pages/symbols.json'), 'utf8'));
async function getQuote(symbol) {
  if (!/^[A-Z0-9^=.-]{1,24}$/.test(symbol)) throw Error('Invalid symbol');
  for (const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']) {
    try {
      const r = await fetch('https://'+host+'/v8/finance/chart/'+encodeURIComponent(symbol)+'?range=3mo&interval=1d', {
        headers: {'User-Agent':'Mozilla/5.0'}, signal:AbortSignal.timeout(12000)
      });
      if (!r.ok) throw Error('HTTP '+r.status);
      const v = (await r.json()).chart?.result?.[0];
      if (!Number.isFinite(v?.meta?.regularMarketPrice)) throw Error('No price');
      const closes = v.indicators?.quote?.[0]?.close || [];
      const history = (v.timestamp||[]).map((t,i)=>({time:t,price:closes[i]})).filter(x=>Number.isFinite(x.price));
      return {symbol,price:v.meta.regularMarketPrice,previous:history.at(-2)?.price||v.meta.chartPreviousClose,
        currency:v.meta.currency,time:v.meta.regularMarketTime,history};
    } catch (e) { console.warn(symbol, host, e.message); }
  }
  return null;
}
async function main() {
  fs.mkdirSync(out,{recursive:true});
  fs.cpSync(path.join(root,'public'),out,{recursive:true});
  const quotes = {};
  await Promise.all(symbols.map(async s=>{const q=await getQuote(s);if(q)quotes[s]=q}));
  if (!Object.keys(quotes).length) throw Error('No market data available; keeping previous deployment');
  fs.writeFileSync(path.join(out,'quotes.json'),JSON.stringify({generatedAt:new Date().toISOString(),quotes}));
  fs.writeFileSync(path.join(out,'deployment.json'),JSON.stringify({mode:'pages'}));
  fs.writeFileSync(path.join(out,'.nojekyll'),'');
  console.log('Published data for',Object.keys(quotes).length,'symbols');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

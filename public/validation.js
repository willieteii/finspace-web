const safeText=value=>typeof value==='string'&&value.trim().length>0&&value.length<=60&&!/[<>\u0000-\u001f\u007f-\u009f]/u.test(value);
const safeNumber=(value,max=1e15)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max;
const safeTicker=(market,ticker)=>['TW','TWO','US','US_RE'].includes(market)&&typeof ticker==='string'&&
  (['US','US_RE'].includes(market)?/^[A-Z][A-Z0-9.-]{0,11}$/:/^[0-9]{4,6}$/).test(ticker);
const safeDate=value=>value==null||value===''||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  !Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;

let cardBills=read('fin-card-bills',[]),cardEdit=-1,paying=-1;
function validCards(list){
  return Array.isArray(list)&&list.length<=1000&&list.every(b=>b&&safeText(b.name)&&(b.purpose==null||b.purpose===''||safeText(b.purpose))&&
    safeNumber(b.amount)&&b.amount>0&&typeof b.due==='string'&&b.due!==''&&safeDate(b.due)&&typeof b.paid==='boolean');
}
if(!validCards(cardBills))cardBills=[];
function getCards(){return cardBills}
function setCards(list){cardBills=list;localStorage.setItem('fin-card-bills',JSON.stringify(cardBills))}
function cardsTotal(){return cardBills.reduce((n,b)=>n+(b.paid?0:b.amount),0)}
function renderCards(){
  const today=new Date(),key=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  $('cardList').innerHTML=cardBills.length?cardBills.map((b,i)=>{
    const state=b.paid?'已繳款':b.due<key?'已逾期':b.due===key?'今天到期':'待繳款';
    return '<div class="row"><div><strong>'+esc(b.name)+'</strong><span class="muted">'+esc(b.purpose||'未分類')+' · 繳款日 '+esc(b.due)+' · '+state+'</span></div><div class="right"><strong>NT$ '+money(b.amount)+'</strong><label class="paid-check"><input type="checkbox" data-paid="'+i+'" '+(b.paid?'checked':'')+'> 已繳款</label><div>'+
      '<button class="link" data-ce="'+i+'">編輯</button>'+
      '<button class="link" data-cd="'+i+'">刪除</button></div></div></div>';
  }).join(''):'<div class="empty">尚無信用卡帳單。</div>';
}
function openCard(i=-1){
  cardEdit=i;const f=$('cardForm');f.reset();$('cardTitle').textContent=i<0?'新增信用卡帳單':'編輯信用卡帳單';
  if(i>=0)for(const k of ['name','purpose','amount','due'])f.elements[k].value=cardBills[i][k]??'';
  $('cardDialog').showModal();
}
$('cardAdd').onclick=()=>openCard();
$('cardCancel').onclick=()=>$('cardDialog').close();
$('cardForm').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target);
  const b={name:String(f.get('name')).trim(),purpose:String(f.get('purpose')||'').trim(),amount:Number(f.get('amount')),due:String(f.get('due')),paid:cardEdit>=0?cardBills[cardEdit].paid:false};
  if(!validCards([b])){alert('請檢查卡片名稱、金額與日期。');return}
  if(cardEdit<0)cardBills.push(b);else cardBills[cardEdit]=b;
  setCards(cardBills);$('cardDialog').close();renderCards();renderAssets();
};
$('cardList').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.ce!==undefined)openCard(Number(b.dataset.ce));
  if(b.dataset.cd!==undefined&&confirm('確定刪除此帳單紀錄？')){cardBills.splice(Number(b.dataset.cd),1);setCards(cardBills);renderCards();renderAssets()}
};
$('cardList').onchange=e=>{
  const input=e.target.closest('[data-paid]');if(!input)return;
  const i=Number(input.dataset.paid),bill=cardBills[i];if(!bill)return;
  if(input.checked&&!bill.paid){
    paying=i;const select=$('payAccount');select.replaceChildren(new Option('僅標記已繳，不扣帳戶',''));
    assets.forEach((a,i)=>{if(a.currency==='TWD')select.add(new Option(a.bank+' · '+a.purpose+' · NT$ '+money(a.amount),String(i)))});
    $('payDialog').showModal();
  }else if(!input.checked&&bill.paid){
    if(confirm('改為未繳款？若先前已扣除記帳餘額，請自行確認並調整帳戶。')){bill.paid=false;setCards(cardBills);renderAssets()}
    renderCards();
  }
};
$('payCancel').onclick=()=>$('payDialog').close();
$('payDialog').addEventListener('close',renderCards);
$('payForm').onsubmit=e=>{
  e.preventDefault();const b=cardBills[paying],sel=$('payAccount').value;if(!b||b.paid)return;
  if(sel!==''){
    const a=assets[Number(sel)];if(!a||a.currency!=='TWD'||a.amount-a.reserved<b.amount){alert('帳戶可用餘額不足，請確認帳戶或先更新餘額。');return}
    a.amount=Number((a.amount-b.amount).toFixed(2));save();
  }
  b.paid=true;setCards(cardBills);$('payDialog').close();renderCards();renderAssets();
};
function cardAnalysis(){
  const groups=new Map();
  for(const b of cardBills){
    const name=b.purpose||'未分類',g=groups.get(name)||{paid:0,unpaid:0};
    g[b.paid?'paid':'unpaid']+=b.amount;groups.set(name,g);
  }
  return [...groups].map(([name,g])=>'信用卡用途 '+name+'：已繳 NT$ '+money(g.paid)+'，待繳 NT$ '+money(g.unpaid));
}
renderCards();renderAssets();

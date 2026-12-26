const brokerTypes={TW:'台股',US:'美股',US_RE:'美股複委託'};
const brokerType=market=>market==='TWO'?'TW':market;
const defaultBrokers=()=>[
  {id:'tw-1',type:'TW',name:'台股證券戶 1'},
  {id:'tw-2',type:'TW',name:'台股證券戶 2'},
  {id:'us-1',type:'US',name:'美股證券戶'},
  {id:'re-1',type:'US_RE',name:'美股複委託戶'}
];
function validBrokers(list){
  return Array.isArray(list)&&list.length<=100&&list.every(b=>b&&typeof b.id==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(b.id)&&
    Object.hasOwn(brokerTypes,b.type)&&safeText(b.name))&&new Set(list.map(b=>b.id)).size===list.length;
}
let brokers=read('fin-brokers',defaultBrokers()),brokerEdit='';
if(!validBrokers(brokers))brokers=defaultBrokers();
function saveBrokers(){localStorage.setItem('fin-brokers',JSON.stringify(brokers))}
function setBrokers(list){brokers=list;saveBrokers()}
function fillBrokerSelect(selected=''){
  const type=brokerType($('holdingForm').elements.market.value),select=$('holdingAccount');
  select.replaceChildren(new Option('未分類',''));
  brokers.filter(b=>b.type===type).forEach(b=>select.add(new Option(b.name,b.id)));
  select.value=[...select.options].some(o=>o.value===selected)?selected:'';
}
function resetBrokerForm(){brokerEdit='';$('brokerForm').reset();$('brokerForm').querySelector('button').textContent='儲存帳戶'}
function renderBrokerList(){
  $('brokerList').innerHTML=brokers.map(b=>'<div class="row"><div><strong>'+esc(b.name)+'</strong><span class="muted">'+esc(brokerTypes[b.type])+'</span></div><div><button class="link" data-be="'+esc(b.id)+'">重新命名</button><button class="link" data-bd="'+esc(b.id)+'">刪除分類</button></div></div>').join('')||'<p class="muted">尚無證券戶分類。</p>';
}
$('brokerManage').onclick=()=>{resetBrokerForm();renderBrokerList();$('brokerDialog').showModal()};
$('brokerClose').onclick=()=>$('brokerDialog').close();
$('brokerReset').onclick=resetBrokerForm;
$('brokerForm').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target),name=String(f.get('name')).trim(),type=brokerEdit?brokers.find(b=>b.id===brokerEdit)?.type:f.get('type');
  if(!safeText(name)||!Object.hasOwn(brokerTypes,type)){alert('請確認帳戶名稱與類型。');return}
  if(brokerEdit){const b=brokers.find(x=>x.id===brokerEdit);if(b)b.name=name}
  else{if(brokers.length>=100){alert('帳戶分類已達上限。');return}brokers.push({id:crypto.randomUUID(),type,name})}
  saveBrokers();resetBrokerForm();renderBrokerList();fillBrokerSelect();renderHoldings();
};
$('brokerList').onclick=e=>{
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.be){const b=brokers.find(x=>x.id===el.dataset.be);if(!b)return;brokerEdit=b.id;const f=$('brokerForm');f.elements.name.value=b.name;f.elements.type.value=b.type;f.elements.type.disabled=true;f.querySelector('button').textContent='儲存名稱'}
  if(el.dataset.bd){
    const id=el.dataset.bd;if(!confirm('刪除此分類？相關持倉會保留並移至未分類。'))return;
    brokers=brokers.filter(b=>b.id!==id);holdings.forEach(h=>{if(h.account===id)h.account=''});saveBrokers();saveHoldings();resetBrokerForm();$('brokerForm').elements.type.disabled=false;renderBrokerList();fillBrokerSelect();renderHoldings();
  }
};
function initBrokers(){
  $('holdingForm').elements.market.onchange=()=>fillBrokerSelect();
  $('brokerForm').addEventListener('reset',()=>{$('brokerForm').elements.type.disabled=false});
  fillBrokerSelect();
}

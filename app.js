const STORAGE_KEY='mein_haushaltsbuch_v2';
const LEGACY_KEY='mein_haushaltsbuch_v1';
function readSaved(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'null')}catch(e){return null}}
function mergeById(defaults,saved){const merged=new Map();(defaults||[]).forEach(item=>{if(item&&item.id)merged.set(item.id,{...item})});(saved||[]).forEach(item=>{if(item&&item.id)merged.set(item.id,{...item})});return [...merged.values()]}
function loadCategories(){const x=readSaved();const saved=x&&Array.isArray(x.categories)?x.categories:[];return mergeCategories(DEFAULT_CATEGORIES,saved)}
function loadEntries(){
  const x=readSaved();if(x&&Array.isArray(x.entries))return x.entries;
  try{const old=JSON.parse(localStorage.getItem(LEGACY_KEY)||'[]');if(Array.isArray(old))return old.map((e,i)=>({id:e.id||Date.now()+i,type:e.type||'expense',amount:Number(e.amount)||0,categoryId:e.categoryId||'other-exp',title:e.title||e.place||'Einkauf',date:e.date||toISO(new Date()),notes:e.notes||'',storeId:e.storeId||''}))}catch(e){}
  return [];
}
function callScan(fn,...a){try{if(typeof window[fn]==='function')return window[fn](...a)}catch(e){console.error(e)}}
function loadLearn(){const x=readSaved(),l=x&&x.learn;return {storeCat:(l&&l.storeCat)||{},alias:(l&&l.alias)||{},word:(l&&l.word)||{},name:(l&&l.name)||{}}}
function mergeStores(defaults,saved){const map=new Map();(defaults||[]).forEach(d=>{if(d&&d.id)map.set(d.id,{...d})});(saved||[]).forEach(x=>{if(!x||!x.id)return;const d=map.get(x.id);if(d&&!d.custom){if(x.logo)d.logo=x.logo}else map.set(x.id,{...(d||{}),...x})});return [...map.values()]}
function loadStores(){const x=readSaved();const saved=x&&Array.isArray(x.stores)?x.stores:[];return mergeStores(DEFAULT_STORES,saved)}
function loadRepeats(){const x=readSaved();return x&&Array.isArray(x.repeats)?x.repeats:[]}
function loadSettings(){const x=readSaved(),st=x&&x.settings;return {webLogos:st&&typeof st.webLogos==='boolean'?st.webLogos:true}}
let scanMeta=null;
let categories=loadCategories(),entries=loadEntries(),stores=loadStores(),learn=loadLearn(),settings=loadSettings(),repeats=loadRepeats();
let viewMonth=new Date(),selectedDate=toISO(new Date()),formType='expense',editingId=null,chartType='pie';
/* A bis Z, "Rest" und "Sonstiges" ans Ende (Gruppen behalten ihre Reihenfolge) */
function byName(a,b){const last=x=>/\(Rest\)|\(Sonstiges\)|^Sonstig/.test(x.name)?1:0;return last(a)-last(b)||a.name.localeCompare(b.name,'de')}
function persist(){categories.sort(byName);stores.sort(byName);localStorage.setItem(STORAGE_KEY,JSON.stringify({version:5,catVersion:2,entries,categories,stores,learn,settings,repeats}));updateUndoBtns()}
/* Den zuletzt gescannten Bon komplett zurücknehmen */
function rememberBon(batch){try{localStorage.setItem('lastBon',String(batch))}catch(e){}}
function lastBonEntries(){let b='';try{b=localStorage.getItem('lastBon')||''}catch(e){}return b?entries.filter(e=>String(e.batch)===b):[]}
function updateUndoBtns(){
  const has=lastBonEntries().length>0;
  document.getElementById('undoBonCalendar').classList.toggle('hidden',!lastBonEntries().some(e=>e.date===selectedDate));
  document.getElementById('undoBonSettings').classList.toggle('hidden',!has);
}
function undoLastBon(){
  const list=lastBonEntries();if(!list.length)return;
  const sum=list.reduce((a,e)=>a+(e.type==='income'?-1:1)*e.amount,0),shop=storeById(list[0].storeId);
  if(!confirm(list.length+(list.length===1?' Buchung':' Buchungen')+(shop?' von '+shop.name:'')+', '+money(Math.round(sum*100)/100)+' löschen?'))return;
  entries=entries.filter(e=>!list.includes(e));
  try{localStorage.removeItem('lastBon')}catch(e){}
  persist();renderAll();
}
function toISO(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function money(n){return Number(n||0).toLocaleString('de-DE',{style:'currency',currency:'EUR'}).replace(/\s€/,'€')}
function monthKey(d){return (d||'').slice(0,7)}
const WEEKDAYS=['So','Mo','Di','Mi','Do','Fr','Sa'];
function fmtDate(iso){const d=parseDate(iso);return WEEKDAYS[d.getDay()]+', '+String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear()}
function parseDate(s){const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)}
function cat(id){return categories.find(c=>c.id===id)||categories.find(c=>c.id==='other-exp')||{name:'Sonstiges',icon:'📦',color:'#999'}}
function storeById(id){return stores.find(s=>s.id===id)}
function sum(list,type){return list.filter(e=>e.type===type).reduce((a,e)=>a+Number(e.amount||0),0)}
function init(){
  document.getElementById('todayLabel').textContent=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
  document.getElementById('date').value=selectedDate;document.getElementById('statsMonth').value=monthKey(selectedDate);const added=runRecurring();persist();renderAll();if(added.length)showBooked(added);
}
function showView(name){
  closeEntryMenus();document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById(name+'View').classList.add('active');
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.view===name));
  if(name==='stats')renderStats();if(name==='search')renderSearch();if(name==='settings'){renderCategories();renderStores();renderRepeats();callScan('renderLearnInfo')}
  if(name==='add'){populateCategorySelect();populateStoreSelect()}document.querySelector('.app').scrollTop=0;
}
function openPicker(i){try{i.showPicker()}catch(e){}}
function monthTitle(key){return new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(parseDate(key+'-01'))}
function pickCalendarMonth(v){if(v){viewMonth=parseDate(v+'-01');selectedDate=null}renderCalendar()}
function changeStatsMonth(delta){if(statsPeriod==='year'){statsYear+=delta;renderStats();return}const el=document.getElementById('statsMonth'),d=parseDate((el.value||monthKey(toISO(new Date())))+'-01');el.value=monthKey(toISO(new Date(d.getFullYear(),d.getMonth()+delta,1)));renderStats()}
function changeMonth(delta){viewMonth=new Date(viewMonth.getFullYear(),viewMonth.getMonth()+delta,1);selectedDate=null;renderCalendar()}
function goToday(){const now=new Date();selectedDate=toISO(now);viewMonth=new Date(now.getFullYear(),now.getMonth(),1);renderCalendar()}
function renderAll(){renderCalendar();populateCategorySelect();populateStoreSelect();renderCategories();renderStats();renderRepeats();callScan('renderLearnInfo');updateUndoBtns()}
function renderCalendar(){
  const y=viewMonth.getFullYear(),m=viewMonth.getMonth(),first=new Date(y,m,1),start=(first.getDay()+6)%7,days=new Date(y,m+1,0).getDate(),prevDays=new Date(y,m,0).getDate();
  document.getElementById('calendarMonth').textContent=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(viewMonth);
  document.getElementById('calMonth').value=monthKey(toISO(viewMonth));
  const prefix=`${y}-${String(m+1).padStart(2,'0')}`,monthEntries=entries.filter(e=>monthKey(e.date)===prefix);
  const monthExpense=sum(monthEntries,'expense'),monthIncome=sum(monthEntries,'income'),monthBalance=monthIncome-monthExpense;
  document.getElementById('monthExpense').textContent=money(monthExpense);document.getElementById('monthIncome').textContent=money(monthIncome);document.getElementById('monthBalance').textContent=money(monthBalance);
  const balanceBox=document.getElementById('monthBalanceBox');balanceBox.classList.toggle('positive',monthBalance>=0);balanceBox.classList.toggle('negative',monthBalance<0);
  const cal=document.getElementById('calendar');cal.innerHTML='';
  ['Mo','Di','Mi','Do','Fr','Sa','So'].forEach(w=>{const el=document.createElement('div');el.className='weekday';el.textContent=w;cal.appendChild(el)});
  for(let i=0;i<42;i++){
    let date,num,other=false;
    if(i<start){num=prevDays-start+i+1;date=toISO(new Date(y,m-1,num));other=true}
    else if(i>=start+days){num=i-start-days+1;date=toISO(new Date(y,m+1,num));other=true}
    else{num=i-start+1;date=toISO(new Date(y,m,num))}
    const dayEntries=entries.filter(e=>e.date===date),exp=sum(dayEntries,'expense'),unique=[...new Set(dayEntries.map(e=>e.categoryId))].slice(0,4);
    const el=document.createElement('button');el.className='day'+(other?' out':'')+(date===toISO(new Date())?' today':'')+(date===selectedDate?' selected':'');
    const number=document.createElement('div');number.className='daynum';number.textContent=num;
    const total=document.createElement('div');total.className='daytotal';total.textContent=dayEntries.length?money(exp).replace(/\s/g,''):'';
    const dots=document.createElement('div');dots.className='dots';
    unique.forEach(id=>{const dot=document.createElement('i');dot.className='dot';dot.style.background=cat(id).color;dots.append(dot)});
    el.append(number,total,dots);el.onclick=()=>{selectedDate=date;if(other)viewMonth=parseDate(date);renderCalendar()};cal.append(el);
  }
  renderDayEntries();
}
function renderDayEntries(){
  const box=document.getElementById('dayEntries'),tag=document.getElementById('todayTag');box.innerHTML='';
  if(!selectedDate){
    document.getElementById('selectedDateTitle').textContent='Buchungen';
    document.getElementById('focusDate').textContent='Kein Tag ausgewählt';tag.classList.add('hidden');
    document.getElementById('dayExpense').textContent=money(0);document.getElementById('dayIncome').textContent=money(0);
    box.innerHTML='<div class="empty"><div class="emoji">👆</div>Tippe im Kalender auf einen Tag, um seine Buchungen zu sehen.</div>';return;
  }
  const list=entries.filter(e=>e.date===selectedDate).sort((a,b)=>Number(b.id)-Number(a.id));
  document.getElementById('selectedDateTitle').innerHTML='Buchungen am <span class="nowrap">'+new Intl.DateTimeFormat('de-DE',{weekday:'long'}).format(parseDate(selectedDate))+fmtDate(selectedDate).slice(2)+'</span>';
    updateUndoBtns();
  document.getElementById('focusDate').textContent=fmtDate(selectedDate);
  tag.classList.toggle('hidden',selectedDate!==toISO(new Date()));
  document.getElementById('dayExpense').textContent=money(sum(list,'expense'));document.getElementById('dayIncome').textContent=money(sum(list,'income'));
  if(!list.length){box.innerHTML='<div class="empty"><div class="emoji">🗓️</div>Für diesen Tag gibt es noch keine Buchungen.</div>';return}
  list.forEach(e=>box.append(entryElement(e)));
}
function closeEntryMenus(){document.querySelectorAll('.entrymenu').forEach(menu=>menu.classList.add('hidden'));document.querySelectorAll('.entrymenubtn').forEach(btn=>btn.setAttribute('aria-expanded','false'))}
function toggleEntryMenu(button){const menu=button.parentElement.querySelector('.entrymenu'),wasOpen=!menu.classList.contains('hidden');closeEntryMenus();if(!wasOpen){menu.classList.remove('hidden');button.setAttribute('aria-expanded','true')}}
function entryElement(e){
  const c=cat(e.categoryId),div=document.createElement('div');div.className='entry';
  const icon=document.createElement('div');icon.className='caticon entryicon';icon.style.background=c.color+'22';icon.textContent=c.icon;
  const main=document.createElement('div');main.className='entrymain';
  const category=document.createElement('div');category.className='entrycategory';category.textContent=c.name;
  const meta=document.createElement('div');meta.className='entrymeta';const shop=storeById(e.storeId);if(shop)meta.append(storeLogo(shop,20));const mtext=document.createElement('span');mtext.textContent=shop?shop.name:'Kein Einkaufsort';meta.append(mtext);main.append(category,meta);
  const right=document.createElement('div');right.className='entryright';
  const amount=document.createElement('div');amount.className='amount '+e.type;amount.textContent=(e.type==='income'?'+':'−')+money(e.amount);
  const menuWrap=document.createElement('div');menuWrap.className='entrymenuwrap';
  const menuButton=document.createElement('button');menuButton.className='entrymenubtn';menuButton.type='button';menuButton.textContent='⋯';menuButton.setAttribute('aria-label','Buchungsoptionen');menuButton.setAttribute('aria-expanded','false');menuButton.onclick=()=>toggleEntryMenu(menuButton);
  const menu=document.createElement('div');menu.className='entrymenu hidden';
  const edit=document.createElement('button');edit.type='button';edit.textContent='✎  Bearbeiten';edit.onclick=()=>{closeEntryMenus();editEntry(e.id)};
  const del=document.createElement('button');del.type='button';del.className='deleteoption';del.textContent='⌫  Löschen';del.onclick=()=>{closeEntryMenus();deleteEntry(e.id)};
  menu.append(edit,del);menuWrap.append(menuButton,menu);right.append(amount,menuWrap);
  const title=document.createElement('div');title.className='entrytitle';title.textContent=e.title||c.name;div.append(icon,main,right,title);
  if(e.notes){const note=document.createElement('div');note.className='entrynote';note.textContent=keepCalc(e.notes);div.append(note)}
  return div;
}
document.addEventListener('click',event=>{if(!event.target.closest('.entrymenuwrap'))closeEntryMenus()});
function setType(type){formType=type;document.getElementById('expenseType').classList.toggle('active',type==='expense');document.getElementById('incomeType').classList.toggle('active',type==='income');populateCategorySelect()}
function fillStoreSelect(sel){
  const old=sel.value;sel.innerHTML='';
  const none=document.createElement('option');none.value='';none.textContent='Kein Einkaufsort';sel.append(none);
  [...STORE_GROUPS,'Eigene'].forEach(g=>{
    const list=stores.filter(x=>(x.custom?'Eigene':(x.group||'Sonstiges'))===g);if(!list.length)return;
    const og=document.createElement('optgroup');og.label=g;
    list.forEach(shop=>{const o=document.createElement('option');o.value=shop.id;o.textContent=shop.name;og.append(o)});sel.append(og);
  });
  if([...sel.options].some(o=>o.value===old))sel.value=old;
}
function populateStoreSelect(){const sel=document.getElementById('store');if(sel)fillStoreSelect(sel)}
function openAddForSelected(){resetForm();document.getElementById('date').value=selectedDate||toISO(new Date());showView('add')}
function saveEntry(){
  const amount=Number(document.getElementById('amount').value),categoryId=document.getElementById('category').value,storeId=document.getElementById('store').value,title=document.getElementById('title').value.trim(),date=document.getElementById('date').value,notes=document.getElementById('notes').value;
  if(!Number.isFinite(amount)||amount<=0){alert('Bitte gib einen gültigen Betrag ein.');return}
  if(!categoryId){alert('Bitte wähle eine Kategorie.');return}if(!date){alert('Bitte wähle ein Datum.');return}
  const record={type:formType,amount,categoryId,storeId,title:title||cat(categoryId).name,date,notes};
  const every=editingId===null?document.getElementById('repeat').value:'';
  const rule=REPEAT_KINDS[every]?{id:'rep-'+Date.now(),every,start:date,next:1,type:formType,amount,categoryId,storeId,title:record.title,notes}:null;
  if(rule&&dueCount(rule)>24&&!confirm('Seit dem Startdatum werden '+dueCount(rule)+' Buchungen nachgetragen. Stimmt das Datum?'))return;
  if(editingId===null||scanMeta)callScan('learnFrom',record);
  if(editingId!==null){const e=entries.find(x=>String(x.id)===String(editingId));if(e)Object.assign(e,record)}
  else{const id=Date.now();entries.unshift(scanMeta?{id,batch:id,...record}:{id,...record});if(scanMeta)rememberBon(id)}
  let added=[];if(rule){repeats.push(rule);added=runRecurring()}
  selectedDate=date;viewMonth=parseDate(date);persist();resetForm();showView('calendar');renderCalendar();if(added.length)showBooked(added);
}
function editEntry(id){
  const e=entries.find(x=>String(x.id)===String(id));if(!e)return;editingId=id;scanMeta=null;callScan('clearScanResult');callScan('hidePositions');formType=e.type;setType(e.type);
  document.getElementById('amount').value=e.amount;document.getElementById('category').value=e.categoryId;document.getElementById('store').value=e.storeId||'';
  document.getElementById('title').value=e.title||'';document.getElementById('date').value=e.date;document.getElementById('notes').value=e.notes||'';
  document.getElementById('repeatBox').classList.add('hidden');document.getElementById('formTitle').textContent='Buchung bearbeiten';document.getElementById('cancelEdit').classList.remove('hidden');showView('add');
}
function resetForm(){
  editingId=null;scanMeta=null;callScan('clearScanResult');callScan('hidePositions');formType='expense';document.getElementById('amount').value='';document.getElementById('title').value='';document.getElementById('notes').value='';
  document.getElementById('date').value=selectedDate||toISO(new Date());document.getElementById('store').value='';document.getElementById('formTitle').textContent='Neue Buchung';document.getElementById('repeat').value='';document.getElementById('repeatBox').classList.remove('hidden');
  document.getElementById('cancelEdit').classList.add('hidden');document.getElementById('category').value='';setType('expense');
}
function deleteEntry(id){if(!confirm('Diese Buchung wirklich löschen?'))return;entries=entries.filter(e=>String(e.id)!==String(id));persist();renderAll()}
function removeCategory(id){
  if(entries.concat(repeats).some(e=>e.categoryId===id)){alert('Diese Kategorie wird noch bei Buchungen verwendet. Ändere zuerst die betroffenen Buchungen.');return}
  if(confirm('Kategorie wirklich löschen?')){categories=categories.filter(c=>c.id!==id);persist();renderCategories();populateCategorySelect()}
}
function addStore(){
  const name=document.getElementById('newStoreName').value.trim(),icon=document.getElementById('newStoreIcon').value.trim()||'🏪',color=document.getElementById('newStoreColor').value;
  if(!name){alert('Bitte gib einen Namen ein.');return}if(stores.some(s=>s.name.toLowerCase()===name.toLowerCase())){alert('Diesen Einkaufsort gibt es bereits.');return}
  stores.push({id:'store-'+Date.now(),name,icon,color,custom:true});document.getElementById('newStoreName').value='';document.getElementById('newStoreIcon').value='';
  persist();renderStores();populateStoreSelect();
}
const LOGO_CACHE_KEY='haushaltsbuch_logocache_v1';
let logoCache=(()=>{try{return JSON.parse(localStorage.getItem(LOGO_CACHE_KEY)||'{}')||{}}catch(e){return {}}})();
function saveLogoCache(){try{localStorage.setItem(LOGO_CACHE_KEY,JSON.stringify(logoCache))}catch(e){}}
function logoCandidates(sh){const out=[];[sh.domain].concat(sh.alt||[]).filter(Boolean).forEach(d=>{out.push(d);if(!/^www/.test(d))out.push('www.'+d)});return [...new Set(out)]}
let logoTimer=null;
function resetLogoCache(){
  const btn=document.querySelector('[onclick="resetLogoCache()"]');
  let box=document.getElementById('logoProgress');
  if(!box){box=document.createElement('div');box.id='logoProgress';box.className='scanstatus';btn.after(box)}
  logoCache={};saveLogoCache();renderStores();renderCalendar();
  const list=settings.webLogos?stores.filter(s=>s.domain&&!s.logo):[];
  if(!list.length){box.textContent='Nichts zu prüfen.';return}
  box.innerHTML='<div></div><div class="progress"><i></i></div>';btn.disabled=true;
  const start=Date.now();clearInterval(logoTimer);
  logoTimer=setInterval(()=>{
    const done=list.filter(s=>logoCache[s.id]),n=done.length,found=done.filter(s=>logoCache[s.id].d).length;
    box.firstChild.textContent='Symbole werden geprüft: '+n+' von '+list.length;
    box.querySelector('i').style.width=Math.round(n/list.length*100)+'%';
    const late=Date.now()-start>60000;
    if(n===list.length||late){clearInterval(logoTimer);btn.disabled=false;
      box.firstChild.textContent=(late&&n<list.length?'Abgebrochen. ':'Fertig: ')+found+' Original-Symbole gefunden, '+(n-found)+' ohne scharfes Symbol.';setTimeout(()=>{if(!btn.disabled)box.remove()},2500)}
  },200);
}
function lumaOf(hex){const h=String(hex||'#888888').replace('#',''),f=h.length===3?h.split('').map(c=>c+c).join(''):h,n=parseInt(f,16);return (((n>>16)&255)*299+((n>>8)&255)*587+(n&255)*114)/255000}
function storeLogo(sh,size){
  const box=document.createElement('div');box.className='storelogo';
  box.style.width=box.style.height=size+'px';box.style.borderRadius=Math.round(size*0.26)+'px';box.style.boxShadow='inset 0 0 0 1px rgba(0,0,0,.07)';
  const badge=()=>{
    box.innerHTML='';box.style.padding='0';box.style.background=sh.color||'#7c8798';box.style.color=sh.fg||(lumaOf(sh.color)>0.62?'#222':'#fff');
    const big=size>=30;let txt;
    if(sh.emoji)txt=sh.emoji;
    else if(big){txt=sh.word||sh.icon||(sh.name||'?').slice(0,3);if([...txt].length>6)txt=[...txt].slice(0,4).join('')}
    else txt=(sh.word&&[...sh.word].length<=2)?sh.word:((sh.icon&&[...sh.icon].length<=2)?sh.icon:(sh.name||'?').charAt(0).toUpperCase());
    const t=document.createElement('span'),len=Math.max(1,[...txt].length);
    t.textContent=txt;t.style.lineHeight='1';t.style.fontSize=(sh.emoji?size*0.56:Math.max(5,Math.min(size*0.46,(size*0.9)/(len*0.8))))+'px';box.append(t);
  };
  const img=url=>{const im=new Image();im.alt='';im.referrerPolicy='no-referrer';im.style.cssText='width:100%;height:100%;object-fit:contain;display:block';box.style.background='#fff';box.style.padding=Math.round(size*0.08)+'px';return im};
  if(sh.logo){const im=img();im.src=sh.logo;box.append(im);return box}
  if(settings.webLogos&&sh.domain){
    const c=logoCache[sh.id];
    if(c&&!c.d&&Date.now()-c.t<7*864e5){badge();return box}
    const cands=(c&&c.d)?[c.d]:logoCandidates(sh),im=img();im.style.visibility='hidden';box.append(im);
    let n=0;
    const next=()=>{
      if(n>=cands.length){logoCache[sh.id]={d:null,t:Date.now()};saveLogoCache();badge();return}
      const d=cands[n++];
      im.onload=()=>{if(im.naturalWidth>=96){logoCache[sh.id]={d,t:Date.now()};saveLogoCache();im.style.visibility='visible'}else next()};
      im.onerror=()=>next();
      im.src='https://www.google.com/s2/favicons?domain='+encodeURIComponent(d)+'&sz=256';
    };
    next();return box;
  }
  badge();return box;
}
function storeItem(sh){
  const item=document.createElement('div');item.className='storeitem';
  const wrap=document.createElement('div');wrap.className='logowrap';
  const logo=storeLogo(sh,40);logo.style.cursor='pointer';logo.title='Eigenes Logo wählen';logo.onclick=()=>pickLogo(sh.id);wrap.append(logo);
  if(sh.logo){const r=document.createElement('button');r.type='button';r.className='logoreset';r.textContent='×';r.setAttribute('aria-label','Eigenes Logo entfernen');r.onclick=ev=>{ev.stopPropagation();resetLogo(sh.id)};wrap.append(r)}
  const name=document.createElement('strong');name.textContent=sh.name;const text=document.createElement('div');text.style.flex='1';text.style.minWidth='0';text.append(name);
  item.append(wrap,text);
  if(sh.custom){const del=document.createElement('button');del.className='tiny';del.textContent='×';del.onclick=()=>removeStore(sh.id);item.append(del)}
  return item;
}
function renderStores(){
  const box=document.getElementById('storeList');if(!box)return;box.innerHTML='';
  [...STORE_GROUPS,'Eigene'].forEach(g=>{
    const list=stores.filter(x=>(x.custom?'Eigene':(x.group||'Sonstiges'))===g);if(!list.length)return;
    const h=document.createElement('div');h.className='storegroup';h.textContent=g;box.append(h);
    list.forEach(sh=>box.append(storeItem(sh)));
  });
  updateWebLogoBtn();
}
function updateWebLogoBtn(){const b=document.getElementById('webLogoBtn');if(b)b.textContent='Original-Logos aus dem Internet: '+(settings.webLogos?'EIN':'AUS')}
function toggleWebLogos(){settings.webLogos=!settings.webLogos;persist();renderStores();renderCalendar()}
let logoTarget=null;
function pickLogo(id){logoTarget=id;document.getElementById('logoFile').click()}
function resetLogo(id){const sh=stores.find(x=>x.id===id);if(sh){delete sh.logo;persist();renderStores();renderCalendar()}}
function onLogoFile(ev){
  const f=ev.target.files[0];ev.target.value='';if(!f||!logoTarget)return;
  const url=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{
    const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,96,96);
    const sc=Math.min(88/im.naturalWidth,88/im.naturalHeight),w=im.naturalWidth*sc,h=im.naturalHeight*sc;x.drawImage(im,(96-w)/2,(96-h)/2,w,h);
    const sh=stores.find(t=>t.id===logoTarget);if(sh)sh.logo=c.toDataURL('image/png');
    URL.revokeObjectURL(url);persist();renderStores();renderCalendar();
  };
  im.onerror=()=>{URL.revokeObjectURL(url);alert('Das Bild konnte nicht geöffnet werden.')};
  im.src=url;
}
function removeStore(id){
  if(entries.concat(repeats).some(e=>e.storeId===id)){alert('Dieser Einkaufsort wird noch bei Buchungen verwendet. Ändere zuerst diese Buchungen.');return}
  if(confirm('Einkaufsort wirklich löschen?')){stores=stores.filter(s=>s.id!==id);persist();renderStores();populateStoreSelect()}
}

function exportData(){
  const blob=new Blob([JSON.stringify({version:5,catVersion:2,entries,categories,stores,learn,settings,repeats},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='haushaltsbuch_backup_'+toISO(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function importData(event){
  const file=event.target.files[0];if(!file)return;const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(Array.isArray(data)){entries=data.map(e=>({...e,type:e.type||'expense',categoryId:e.categoryId||'other-exp'}))}
      else if(Array.isArray(data.entries)){
        entries=data.entries;
        if(Array.isArray(data.categories))categories=mergeCategories(mergeCategories(DEFAULT_CATEGORIES,data.categories),categories);
        if(Array.isArray(data.stores))stores=mergeStores(mergeStores(DEFAULT_STORES,stores),data.stores);
        if(data.settings&&typeof data.settings==='object')settings={webLogos:data.settings.webLogos!==false};
        if(data.learn&&typeof data.learn==='object')learn={storeCat:data.learn.storeCat||{},alias:data.learn.alias||{},word:data.learn.word||{},name:data.learn.name||{}};
        if(Array.isArray(data.repeats))repeats=data.repeats;
      }else throw Error('Ungültiges Backup');
      if(!(data.catVersion>=2))migrateCatsData(entries,learn);
      const added=runRecurring();persist();renderAll();alert('Backup erfolgreich geladen.');if(added.length)showBooked(added);
    }catch(e){alert('Die Datei ist kein gültiges Haushaltsbuch-Backup.')}
    event.target.value='';
  };
  reader.readAsText(file);
}

document.addEventListener('focusout',()=>setTimeout(()=>{const a=document.activeElement;if(!a||!/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName))window.scrollTo(0,0)},100));
function fillCategorySelect(sel,type){
  const old=sel.value;sel.innerHTML='';
  const names=type==='expense'?CAT_GROUPS.map(g=>g.name).concat(['Eigene']):['Einnahmen','Eigene'];
  names.forEach(gn=>{
    const list=categories.filter(c=>c.type===type&&((names.includes(c.group)?c.group:'Eigene')===gn));if(!list.length)return;
    const og=document.createElement('optgroup');og.label=gn;
    list.forEach(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.icon+' '+c.name;og.append(o)});sel.append(og);
  });
  if(sel.id==='category'&&type==='expense'){const o=document.createElement('option');o.value='';o.textContent='Bitte wählen';sel.prepend(o)}
  const all=[...sel.options].map(o=>o.value);
  if(all.includes(old))sel.value=old;else{const dflt=type==='expense'?(sel.id==='category'?'':'food'):'salary';if(all.includes(dflt))sel.value=dflt}
}
function populateCategorySelect(){const s=document.getElementById('category');if(s)fillCategorySelect(s,formType)}
function groupOf(c){return CAT_GROUPS.find(g=>g.name===c.group)||{name:(c.group&&c.group!=='Einnahmen')?c.group:'Eigene',icon:'🏷️',color:'#8a8f9c'}}
function mergeCategories(defaults,saved){
  const map=new Map();(defaults||[]).forEach(d=>{if(d&&d.id)map.set(d.id,{...d})});
  (saved||[]).forEach(x=>{if(!x||!x.id||map.has(x.id))return;map.set(x.id,{...x,group:x.group||'Eigene'})});
  return [...map.values()];
}
function migrateCatsData(ents,lrn){
  (ents||[]).forEach(e=>{
    if(e&&e.categoryId==='car'&&e.type!=='income'){
      const sh=storeById(e.storeId);
      if((sh&&sh.cat==='fuel')||/\dl à|\bl à|benzin|diesel|tanken|super e|kraftstoff|kwh/i.test((e.notes||'')+' '+(e.title||'')))e.categoryId='fuel';
    }
  });
  if(lrn){
    Object.keys(lrn.storeCat||{}).forEach(id=>{const sh=storeById(id),m=lrn.storeCat[id];if(sh&&sh.cat==='fuel'&&m&&m.car){m.fuel=(m.fuel||0)+m.car;delete m.car}});
    Object.keys(lrn.word||{}).forEach(w=>{const m=lrn.word[w];if(m&&m.car&&/^(SUPER|DIESEL|BENZIN|ADBLUE|KRAFTSTOFF|ULTIMATE|POWER)/.test(w)){m.fuel=(m.fuel||0)+m.car;delete m.car}});
  }
}
function addCategory(){
  const name=document.getElementById('newCatName').value.trim(),type=document.getElementById('newCatType').value,icon=document.getElementById('newCatIcon').value.trim()||'🏷️',color=document.getElementById('newCatColor').value;
  const group=type==='income'?'Einnahmen':(document.getElementById('newCatGroup').value||'Eigene');
  if(!name){alert('Bitte gib einen Kategorienamen ein.');return}
  if(categories.some(c=>c.name.toLowerCase()===name.toLowerCase()&&c.type===type)){alert('Diese Kategorie gibt es bereits.');return}
  categories.push({id:'custom-'+Date.now(),name,type,icon,color,group});document.getElementById('newCatName').value='';document.getElementById('newCatIcon').value='';
  persist();renderCategories();populateCategorySelect();
}
function renderCategories(){
  const sg=document.getElementById('newCatGroup');
  if(sg){const old=sg.value;sg.innerHTML='';CAT_GROUPS.map(g=>g.name).concat(['Eigene']).forEach(n=>{const o=document.createElement('option');o.value=n;o.textContent=n;sg.append(o)});if([...sg.options].some(o=>o.value===old))sg.value=old}
  [['expense','expenseCategories'],['income','incomeCategories']].forEach(([type,boxId])=>{
    const box=document.getElementById(boxId);if(!box)return;box.innerHTML='';
    const names=type==='expense'?CAT_GROUPS.map(g=>g.name).concat(['Eigene']):['Einnahmen','Eigene'];
    names.forEach(gn=>{
      const list=categories.filter(c=>c.type===type&&((names.includes(c.group)?c.group:'Eigene')===gn));if(!list.length)return;
      if(type==='expense'){const h=document.createElement('div');h.className='storegroup';h.textContent=gn;box.append(h)}
      list.forEach(c=>{
        const item=document.createElement('div');item.className='catitem';
        const ico=document.createElement('div');ico.className='caticon';ico.style.background=c.color+'22';ico.textContent=c.icon;
        const txt=document.createElement('div');txt.style.flex='1';txt.style.minWidth='0';const name=document.createElement('strong');name.textContent=c.name;txt.append(name);item.append(ico,txt);
        if(c.id.startsWith('custom-')){const del=document.createElement('button');del.className='tiny';del.textContent='×';del.onclick=()=>removeCategory(c.id);item.append(del)}
        box.append(item);
      });
    });
  });
}
if(!((readSaved()||{}).catVersion>=2))migrateCatsData(entries,learn);
/* Nur trennen, wenn ein Wort allein nicht in eine Zeile passt */
const HY_SEL='.catitem strong,.storeitem strong,.stats-category-name,.legenditem span,.entrycategory,.entrytitle,.sum small';
const measureCtx=document.createElement('canvas').getContext('2d');let hyQueued=false;
function fixHyphens(){
  hyQueued=false;
  document.querySelectorAll(HY_SEL).forEach(el=>{
    const width=el.clientWidth||el.parentElement.clientWidth;if(!width)return;
    const st=getComputedStyle(el);measureCtx.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily;
    el.classList.toggle('hy',el.textContent.split(/[\s\/\-]+/).some(w=>measureCtx.measureText(w).width>width+0.5));
  });
}
function queueHyphens(){if(!hyQueued){hyQueued=true;requestAnimationFrame(fixHyphens)}}
new MutationObserver(queueHyphens).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',queueHyphens);window.addEventListener('resize',queueHyphens);
init();

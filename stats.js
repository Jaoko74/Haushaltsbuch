/* Monatsauswertung: Gruppen, Kategorien, Einkaufsorte */
let statsType='expense',statsMode='group',statsPeriod='month',statsYear=new Date().getFullYear();
function setStatsPeriod(p){
  if(p==='year'&&statsPeriod!=='year')statsYear=Number(document.getElementById('statsMonth').value.slice(0,4))||new Date().getFullYear();
  statsPeriod=p;['month','year'].forEach(k=>document.getElementById('period_'+k).classList.toggle('active',k===p));renderStats();
}
/* Monats- und Jahresfenster im gleichen Aussehen */
function dropList(anchor,rows,current,pick){
  const ov=document.createElement('div');ov.className='dropover';
  const box=document.createElement('div');box.className='drop';
  let cur=null;
  rows.forEach(([value,text])=>{const b=document.createElement('button');b.type='button';b.className='droprow';b.textContent=text;
    if(value===current){b.classList.add('on');cur=b}
    b.onclick=()=>{ov.remove();pick(value)};box.append(b)});
  ov.append(box);ov.onclick=e=>{if(e.target===ov)ov.remove()};document.body.append(ov);
  const top=Math.max(8,anchor.getBoundingClientRect().bottom+4);
  box.style.top=top+'px';box.style.maxHeight=Math.max(160,Math.min(320,window.innerHeight-top-90))+'px';
  if(cur)box.scrollTop=cur.offsetTop-(box.clientHeight-cur.offsetHeight)/2;
}
function pickYears(extra){
  const now=new Date().getFullYear(),years=[extra,now,now-5,...entries.map(e=>Number(String(e.date).slice(0,4))).filter(Boolean)];
  return {from:Math.min(...years),to:Math.max(...years)};
}
function openYearSheet(){
  const {from,to}=pickYears(statsYear),rows=[];
  for(let y=from;y<=to;y++)rows.push([y,String(y)]);
  dropList(document.getElementById('statsMonth').closest('.monthpick'),rows,statsYear,y=>{statsYear=y;renderStats()});
}
function openMonthSheet(id){
  const el=document.getElementById(id),cur=el.value||monthKey(toISO(new Date()));
  const {from,to}=pickYears(Number(cur.slice(0,4))),rows=[],fmt=new Intl.DateTimeFormat('de-DE',{month:'long'});
  for(let y=from;y<=Math.max(to,new Date().getFullYear()+1);y++)for(let m=0;m<12;m++)rows.push([y+'-'+String(m+1).padStart(2,'0'),fmt.format(new Date(2000,m,1))+' '+y]);
  dropList(el.closest('.monthpick'),rows,cur,key=>{el.value=key;el.dispatchEvent(new Event('change'))});
}
function tapStatsTitle(){if(statsPeriod==='year')openYearSheet();else openMonthSheet('statsMonth')}
function setStatsMode(m){statsMode=m;['group','category','store'].forEach(k=>{const b=document.getElementById('mode_'+k);if(b)b.classList.toggle('active',k===m)});renderStats()}
/* Einnahmen haben keine Gruppen: dort nur Kategorien und Einkaufsorte */
let modeBeforeIncome=null;
function setStatsType(t){
  statsType=t;['expense','income'].forEach(k=>document.getElementById('type_'+k).classList.toggle('active',k===t));
  document.getElementById('mode_group').classList.toggle('hidden',t==='income');
  if(t==='income'&&statsMode==='group'){modeBeforeIncome='group';setStatsMode('category')}
  else if(t==='expense'&&modeBeforeIncome){const m=modeBeforeIncome;modeBeforeIncome=null;setStatsMode(m)}
  else renderStats();
}
const typeWord=()=>statsType==='income'?'Einnahmen':'Ausgaben';
function chartColorForShop(sh){if(!sh)return '#b0b3bd';const c=sh.color||'#7c8798';return lumaOf(c)>0.85?((sh.fg&&lumaOf(sh.fg)<0.8)?sh.fg:'#9aa0ad'):c}
function buildStats(exp){
  const map=new Map();
  exp.forEach(e=>{
    const c=cat(e.categoryId),sh=storeById(e.storeId),amount=Number(e.amount)||0;
    let id,mk;
    if(statsMode==='category'){id=c.id||e.categoryId;mk=()=>({name:c.name,icon:c.icon,color:c.color})}
    else if(statsMode==='store'){id=e.storeId||'-';mk=()=>sh?{name:sh.name,logoShop:sh,color:chartColorForShop(sh)}:{name:'Kein Einkaufsort',icon:'🧾',color:'#b0b3bd'}}
    else{const g=groupOf(c);id='g:'+g.name;mk=()=>({name:g.name,icon:g.icon,color:g.color})}
    let d=map.get(id);if(!d){d=mk();d.value=0;d.entries=[];d.kids=new Map();map.set(id,d)}
    d.value+=amount;d.entries.push(e);
    if(statsMode==='group'){const kid=c.id||e.categoryId;let k=d.kids.get(kid);if(!k){k={name:c.name,icon:c.icon,color:c.color,value:0,entries:[]};d.kids.set(kid,k)}k.value+=amount;k.entries.push(e)}
  });
  const arr=[...map.values()].sort((a,b)=>b.value-a.value);
  arr.forEach(d=>{d.children=[...d.kids.values()].sort((a,b)=>b.value-a.value)});
  return arr;
}
function chartData(data){return data}
function statsEntryRow(e){
  const item=document.createElement('div');item.className='stats-item';
  const main=document.createElement('div');main.className='stats-item-main';
  const c=cat(e.categoryId),sh=storeById(e.storeId);
  const title=document.createElement('div');title.className='stats-item-title';title.textContent=e.title||c.name;
  const meta=document.createElement('div');meta.className='stats-item-meta';
  if(statsMode==='store'){
    const mt=document.createElement('span');mt.textContent=[c.icon+' '+c.name,e.date?fmtDate(e.date):''].filter(Boolean).join(' · ');meta.append(mt);
  }else{
    if(sh)meta.append(storeLogo(sh,16));
    const mt=document.createElement('span');mt.textContent=[sh?sh.name:'Kein Einkaufsort',e.date?fmtDate(e.date):''].filter(Boolean).join(' · ');meta.append(mt);
  }
  main.append(title,meta);
  if(e.notes){const note=document.createElement('div');note.className='stats-item-note';note.textContent=keepCalc(e.notes);item.append(note)}
  const amount=document.createElement('div');amount.className='stats-item-amount';amount.textContent=(e.type==='income'?'+':'−')+money(e.amount);if(e.type==='income')amount.classList.add('inc');
  item.prepend(main,amount);return item;
}
function statsAccordion(d,expenses,sub){
  const group=document.createElement('div');group.className='stats-category'+(sub?' sub':'');
  const button=document.createElement('button');button.type='button';button.className='stats-category-button';button.setAttribute('aria-expanded','false');
  let icon;
  if(d.logoShop)icon=storeLogo(d.logoShop,sub?34:42);
  else{icon=document.createElement('div');icon.className='caticon';icon.style.background=d.color+'22';icon.textContent=d.icon||'•'}
  const nameWrap=document.createElement('div');
  const name=document.createElement('div');name.className='stats-category-name';name.textContent=d.name;
  const percent=document.createElement('div');percent.className='stats-category-percent';
  percent.textContent=expenses?(d.value/expenses*100).toLocaleString('de-DE',{maximumFractionDigits:1})+'% der '+typeWord()+' · '+d.entries.length+(d.entries.length===1?'\u00a0Buchung':'\u00a0Buchungen'):'';
  nameWrap.append(name,percent);
  const total=document.createElement('div');total.className='stats-category-total';total.textContent=money(d.value);
  const arrow=document.createElement('div');arrow.className='stats-category-arrow';arrow.textContent='⌄';
  button.append(icon,nameWrap,total,arrow);
  const items=document.createElement('div');items.className='stats-category-items hidden';
  if(!sub&&statsMode==='group'&&d.children&&d.children.length){d.children.forEach(k=>items.append(statsAccordion(k,expenses,true)))}
  else{
    d.entries.slice().sort((a,b)=>{const dc=(b.date||'').localeCompare(a.date||'');return dc||Number(b.id)-Number(a.id)}).forEach(e=>items.append(statsEntryRow(e)));
  }
  button.onclick=()=>{const isOpen=button.getAttribute('aria-expanded')==='true';button.setAttribute('aria-expanded',String(!isOpen));items.classList.toggle('hidden',isOpen)};
  group.append(button,items);return group;
}
function renderStats(){
  const key=document.getElementById('statsMonth').value||monthKey(toISO(new Date()));
  const yr=statsPeriod==='year';
  document.getElementById('statsMonth').value=key;document.getElementById('statsMonthName').textContent=yr?String(statsYear):monthTitle(key);
  document.getElementById('statsMonth').classList.toggle('hidden',yr);
  document.getElementById('statsBalanceLabel').textContent=yr?'Jahressaldo':'Monatssaldo';
  const list=entries.filter(e=>yr?String(e.date).startsWith(statsYear+'-'):monthKey(e.date)===key),exp=list.filter(e=>e.type===statsType);
  const expenses=sum(list,'expense'),income=sum(list,'income');
  document.getElementById('statsExpense').textContent=money(expenses);
  document.getElementById('statsIncome').textContent=money(income);
  document.getElementById('statsBalance').textContent=money(income-expenses);
  const titles={group:typeWord()+' nach Gruppe',category:typeWord()+' nach Kategorie',store:typeWord()+' nach Einkaufsort'};
  const t1=document.getElementById('statsTitle'),t2=document.getElementById('statsDetailTitle');
  if(t1)t1.textContent=titles[statsMode];if(t2)t2.textContent=statsMode==='group'?'Gruppen im Detail':(statsMode==='store'?'Einkaufsorte im Detail':'Kategorien im Detail');
  const data=buildStats(exp);
  const total=statsType==='income'?income:expenses;
  drawChart(chartData(data),total);
  const details=document.getElementById('statsDetails');details.innerHTML='';
  if(!data.length){details.innerHTML='<div class="empty">'+(yr?'In diesem Jahr':'In diesem Monat')+' sind noch keine '+typeWord()+' vorhanden.</div>';return}
  data.forEach(d=>details.append(statsAccordion(d,total,false)));
}
function setChart(type){chartType=type;document.getElementById('pieBtn').classList.toggle('active',type==='pie');document.getElementById('barBtn').classList.toggle('active',type==='bar');renderStats()}
function drawChart(data,total){
  const canvas=document.getElementById('chart'),ctx=canvas.getContext('2d'),w=600,legend=document.getElementById('legend');legend.innerHTML='';
  data.forEach(d=>{
    const item=document.createElement('div');item.className='legenditem';const sw=document.createElement('i');sw.className='swatch';sw.style.background=d.color;
    const label=document.createElement('span');label.className='legendlabel';
    let lead=null;if(d.logoShop)lead=storeLogo(d.logoShop,16);else if(d.icon){lead=document.createElement('span');lead.textContent=d.icon}
    const text=document.createElement('span');text.textContent=d.name;if(lead)label.append(lead);label.append(text);
    const val=document.createElement('b');val.textContent=money(d.value);
    item.append(sw,label,val);legend.append(item);
  });
  let bars=document.getElementById('bars');
  if(!bars){bars=document.createElement('div');bars.id='bars';canvas.after(bars)}
  bars.innerHTML='';canvas.classList.toggle('hidden',chartType==='bar');legend.classList.toggle('hidden',chartType==='bar');bars.classList.toggle('hidden',chartType!=='bar');
  if(chartType==='bar'){
    const max=Math.max(...data.map(d=>d.value),1);
    if(!data.length)bars.innerHTML='<div class="empty">Noch keine '+typeWord()+'</div>';
    data.forEach(d=>{
      const row=document.createElement('div');row.className='barrow';
      const head=document.createElement('div');head.className='barhead';
      let tile;if(d.logoShop)tile=storeLogo(d.logoShop,34);else{tile=document.createElement('div');tile.className='bartile';tile.style.background=d.color+'22';tile.textContent=d.icon||'•'}
      const label=document.createElement('span');label.className='barlabel';
      const text=document.createElement('span');text.textContent=d.name;label.append(text);
      const val=document.createElement('b');val.textContent=money(d.value);
      const track=document.createElement('div');track.className='bartrack';
      const fill=document.createElement('i');fill.style.width=Math.max(0.5,d.value/max*100)+'%';fill.style.background=d.color;
      const pc=document.createElement('small');pc.textContent=total?Math.round(d.value/total*100)+'%':'';
      const body=document.createElement('div');body.className='barbody';const line=document.createElement('div');line.className='barline';
      track.append(fill);head.append(label,val);line.append(track,pc);body.append(head,line);row.append(tile,body);bars.append(row);
    });return;
  }
  canvas.width=600;canvas.height=470;ctx.clearRect(0,0,600,470);
  if(!data.length){ctx.fillStyle='#858895';ctx.font='22px sans-serif';ctx.textAlign='center';ctx.fillText('Noch keine '+typeWord(),300,235);return}
  const cx=300,cy=225,r=155;let angle=-Math.PI/2;
  data.forEach(d=>{const next=angle+(d.value/total)*Math.PI*2;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,angle,next);ctx.closePath();ctx.fillStyle=d.color;ctx.fill();angle=next});
  ctx.beginPath();ctx.arc(cx,cy,88,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
  ctx.fillStyle='#777b89';ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillText(typeWord(),cx,cy-7);
  ctx.fillStyle='#20212a';ctx.font='bold 25px sans-serif';ctx.fillText(money(total),cx,cy+25);
}

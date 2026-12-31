/* Monatsauswertung: Gruppen, Kategorien, Einkaufsorte */
let statsMode='group',statsPeriod='month',statsYear=new Date().getFullYear();
function setStatsPeriod(p){
  if(p==='year'&&statsPeriod!=='year')statsYear=Number(document.getElementById('statsMonth').value.slice(0,4))||new Date().getFullYear();
  statsPeriod=p;['month','year'].forEach(k=>document.getElementById('period_'+k).classList.toggle('active',k===p));renderStats();
}
/* Monats- und Jahresfenster im gleichen Aussehen */
function tileSheet(fill){
  const ov=document.createElement('div');ov.className='sheetover';
  const sheet=document.createElement('div');sheet.className='sheet';
  const head=document.createElement('div');head.className='tilehead';
  const grid=document.createElement('div');grid.className='tilegrid sheetlist';
  const close=document.createElement('button');close.type='button';close.className='secondary full';close.textContent='Schließen';close.onclick=()=>ov.remove();
  const tile=(text,on,pick)=>{const r=document.createElement('button');r.type='button';r.className='tile'+(on?' on':'');r.textContent=text;r.onclick=()=>{ov.remove();pick()};grid.append(r)};
  fill(head,grid,tile);
  sheet.append(head,grid,close);ov.append(sheet);ov.onclick=e=>{if(e.target===ov)ov.remove()};document.body.append(ov);
}
function openYearSheet(){
  const now=new Date().getFullYear(),years=new Set([statsYear,...entries.map(e=>Number(String(e.date).slice(0,4))).filter(Boolean)]);
  for(let y=now;y>=now-5;y--)years.add(y);
  tileSheet((head,grid,tile)=>{
    head.textContent='Jahr wählen';
    [...years].sort((a,b)=>a-b).forEach(y=>tile(String(y),y===statsYear,()=>{statsYear=y;renderStats()}));
  });
}
function openMonthSheet(id){
  const el=document.getElementById(id),cur=el.value||monthKey(toISO(new Date()));
  let year=Number(cur.slice(0,4));
  tileSheet((head,grid,tile)=>{
    const draw=()=>{
      head.innerHTML='';grid.innerHTML='';
      const nav=(text,d)=>{const b=document.createElement('button');b.type='button';b.className='navbtn';b.textContent=text;b.onclick=e=>{e.stopPropagation();year+=d;draw()};return b};
      const label=document.createElement('span');label.textContent=String(year);head.append(nav('‹',-1),label,nav('›',1));
      for(let m=0;m<12;m++){const key=year+'-'+String(m+1).padStart(2,'0');
        tile(new Intl.DateTimeFormat('de-DE',{month:'short'}).format(new Date(2000,m,1)),key===cur,()=>{el.value=key;el.dispatchEvent(new Event('change'))})}
    };
    draw();
  });
}
function tapStatsTitle(){if(statsPeriod==='year')openYearSheet();else openMonthSheet('statsMonth')}
function setStatsMode(m){statsMode=m;['group','category','store'].forEach(k=>{const b=document.getElementById('mode_'+k);if(b)b.classList.toggle('active',k===m)});renderStats()}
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
function chartData(data){
  if(data.length<=10)return data;
  const top=data.slice(0,9),rest=data.slice(9).reduce((a,d)=>a+d.value,0);
  return top.concat([{name:'Weitere ('+(data.length-9)+')',icon:'…',color:'#c4c8d2',value:rest}]);
}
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
  if(e.notes){const note=document.createElement('div');note.className='stats-item-note';note.textContent=e.notes;main.append(note)}
  const amount=document.createElement('div');amount.className='stats-item-amount';amount.textContent='−'+money(e.amount);
  item.append(main,amount);return item;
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
  percent.textContent=expenses?(d.value/expenses*100).toLocaleString('de-DE',{maximumFractionDigits:1})+'% der Ausgaben · '+d.entries.length+(d.entries.length===1?'\u00a0Buchung':'\u00a0Buchungen'):'';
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
  const list=entries.filter(e=>yr?String(e.date).startsWith(statsYear+'-'):monthKey(e.date)===key),exp=list.filter(e=>e.type==='expense');
  const expenses=sum(list,'expense'),income=sum(list,'income');
  document.getElementById('statsExpense').textContent=money(expenses);
  document.getElementById('statsIncome').textContent=money(income);
  document.getElementById('statsBalance').textContent=money(income-expenses);
  const titles={group:'Ausgaben nach Gruppe',category:'Ausgaben nach Kategorie',store:'Ausgaben nach Einkaufsort'};
  const t1=document.getElementById('statsTitle'),t2=document.getElementById('statsDetailTitle');
  if(t1)t1.textContent=titles[statsMode];if(t2)t2.textContent=statsMode==='group'?'Gruppen im Detail':(statsMode==='store'?'Einkaufsorte im Detail':'Kategorien im Detail');
  const data=buildStats(exp);
  drawChart(chartData(data),expenses);
  const details=document.getElementById('statsDetails');details.innerHTML='';
  if(!data.length){details.innerHTML='<div class="empty">'+(yr?'In diesem Jahr':'In diesem Monat')+' sind noch keine Ausgaben vorhanden.</div>';return}
  data.forEach(d=>details.append(statsAccordion(d,expenses,false)));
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
  if(chartType==='bar'){
    const rowH=66,h=Math.max(150,data.length*rowH+20);canvas.width=w;canvas.height=h;ctx.clearRect(0,0,w,h);
    const left=12,right=12,barW=w-left-right,max=Math.max(...data.map(d=>d.value),1);
    data.forEach((d,i)=>{
      const y=12+i*rowH;ctx.fillStyle='#444956';ctx.font='bold 15px sans-serif';ctx.textAlign='left';ctx.fillText(((d.icon&&!d.logoShop?d.icon+' ':'')+d.name).slice(0,35),left,y+17);
      ctx.fillStyle='#30323a';ctx.font='bold 14px sans-serif';ctx.textAlign='right';ctx.fillText(money(d.value),w-right,y+17);
      ctx.fillStyle='#edf0f5';ctx.fillRect(left,y+26,barW,17);ctx.fillStyle=d.color;ctx.fillRect(left,y+26,Math.max(2,barW*d.value/max),17);
    });return;
  }
  canvas.width=600;canvas.height=470;ctx.clearRect(0,0,600,470);
  if(!data.length){ctx.fillStyle='#858895';ctx.font='22px sans-serif';ctx.textAlign='center';ctx.fillText('Noch keine Ausgaben',300,235);return}
  const cx=300,cy=225,r=155;let angle=-Math.PI/2;
  data.forEach(d=>{const next=angle+(d.value/total)*Math.PI*2;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,angle,next);ctx.closePath();ctx.fillStyle=d.color;ctx.fill();angle=next});
  ctx.beginPath();ctx.arc(cx,cy,88,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
  ctx.fillStyle='#777b89';ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillText('Ausgaben',cx,cy-7);
  ctx.fillStyle='#20212a';ctx.font='bold 25px sans-serif';ctx.fillText(money(total),cx,cy+25);
}

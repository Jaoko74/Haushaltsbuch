/* Monatsauswertung mit aufklappbaren Kategorien und Einzelbuchungen */
function renderStats(){
  const key=document.getElementById('statsMonth').value||monthKey(toISO(new Date()));
  const list=entries.filter(e=>monthKey(e.date)===key);
  const expenses=sum(list,'expense'),income=sum(list,'income');
  document.getElementById('statsExpense').textContent=money(expenses);
  document.getElementById('statsIncome').textContent=money(income);
  document.getElementById('statsBalance').textContent=money(income-expenses);
  const totals={};
  list.filter(e=>e.type==='expense').forEach(e=>{totals[e.categoryId]=(totals[e.categoryId]||0)+Number(e.amount)});
  const data=Object.entries(totals).map(([id,value])=>({id,c:cat(id),value})).sort((a,b)=>b.value-a.value);
  drawChart(data,expenses);
  const details=document.getElementById('statsDetails');details.innerHTML='';
  if(!data.length){details.innerHTML='<div class="empty">In diesem Monat sind noch keine Ausgaben vorhanden.</div>';return}
  data.forEach(d=>{
    const group=document.createElement('div');group.className='stats-category';
    const button=document.createElement('button');button.type='button';button.className='stats-category-button';button.setAttribute('aria-expanded','false');
    const icon=document.createElement('div');icon.className='caticon';icon.style.background=d.c.color+'22';icon.textContent=d.c.icon;
    const nameWrap=document.createElement('div');
    const name=document.createElement('div');name.className='stats-category-name';name.textContent=d.c.name;
    const percent=document.createElement('div');percent.className='stats-category-percent';
    percent.textContent=expenses?(d.value/expenses*100).toLocaleString('de-DE',{maximumFractionDigits:1})+' % der Ausgaben':'';
    nameWrap.append(name,percent);
    const total=document.createElement('div');total.className='stats-category-total';total.textContent=money(d.value);
    const arrow=document.createElement('div');arrow.className='stats-category-arrow';arrow.textContent='⌄';
    button.append(icon,nameWrap,total,arrow);
    const items=document.createElement('div');items.className='stats-category-items hidden';
    const categoryEntries=list.filter(e=>e.type==='expense'&&e.categoryId===d.id).sort((a,b)=>{
      const dateCompare=(b.date||'').localeCompare(a.date||'');return dateCompare||Number(b.id)-Number(a.id);
    });
    categoryEntries.forEach(e=>{
      const item=document.createElement('div');item.className='stats-item';
      const main=document.createElement('div');main.className='stats-item-main';
      const title=document.createElement('div');title.className='stats-item-title';title.textContent=e.title||d.c.name;
      const meta=document.createElement('div');meta.className='stats-item-meta';
      const shop=storeById(e.storeId);
      if(shop)meta.append(storeLogo(shop,16));
      const mt=document.createElement('span');mt.textContent=[shop?shop.name:'Kein Einkaufsort',e.date?fmtDate(e.date):''].filter(Boolean).join(' · ');meta.append(mt);
      main.append(title,meta);
      if(e.notes){const note=document.createElement('div');note.className='stats-item-note';note.textContent=e.notes;main.append(note)}
      const amount=document.createElement('div');amount.className='stats-item-amount';amount.textContent='−'+money(e.amount);
      item.append(main,amount);items.append(item);
    });
    button.onclick=()=>{const isOpen=button.getAttribute('aria-expanded')==='true';button.setAttribute('aria-expanded',String(!isOpen));items.classList.toggle('hidden',isOpen)};
    group.append(button,items);details.append(group);
  });
}
function setChart(type){chartType=type;document.getElementById('pieBtn').classList.toggle('active',type==='pie');document.getElementById('barBtn').classList.toggle('active',type==='bar');renderStats()}
function drawChart(data,total){
  const canvas=document.getElementById('chart'),ctx=canvas.getContext('2d'),w=600,legend=document.getElementById('legend');legend.innerHTML='';
  data.forEach(d=>{
    const item=document.createElement('div');item.className='legenditem';const sw=document.createElement('i');sw.className='swatch';sw.style.background=d.c.color;
    const label=document.createElement('span');label.textContent=d.c.icon+' '+d.c.name;const val=document.createElement('b');val.textContent=money(d.value);
    item.append(sw,label,val);legend.append(item);
  });
  if(chartType==='bar'){
    const rowH=66,h=Math.max(150,data.length*rowH+20);canvas.width=w;canvas.height=h;ctx.clearRect(0,0,w,h);
    const left=12,right=12,barW=w-left-right,max=Math.max(...data.map(d=>d.value),1);
    data.forEach((d,i)=>{
      const y=12+i*rowH;ctx.fillStyle='#444956';ctx.font='bold 15px sans-serif';ctx.textAlign='left';ctx.fillText((d.c.icon+' '+d.c.name).slice(0,35),left,y+17);
      ctx.fillStyle='#30323a';ctx.font='bold 14px sans-serif';ctx.textAlign='right';ctx.fillText(money(d.value),w-right,y+17);
      ctx.fillStyle='#edf0f5';ctx.fillRect(left,y+26,barW,17);ctx.fillStyle=d.c.color;ctx.fillRect(left,y+26,Math.max(2,barW*d.value/max),17);
    });return;
  }
  canvas.width=600;canvas.height=470;ctx.clearRect(0,0,600,470);
  if(!data.length){ctx.fillStyle='#858895';ctx.font='22px sans-serif';ctx.textAlign='center';ctx.fillText('Noch keine Ausgaben',300,235);return}
  const cx=300,cy=225,r=155;let angle=-Math.PI/2;
  data.forEach(d=>{const next=angle+(d.value/total)*Math.PI*2;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,angle,next);ctx.closePath();ctx.fillStyle=d.c.color;ctx.fill();angle=next});
  ctx.beginPath();ctx.arc(cx,cy,88,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
  ctx.fillStyle='#777b89';ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillText('Ausgaben',cx,cy-7);
  ctx.fillStyle='#20212a';ctx.font='bold 25px sans-serif';ctx.fillText(money(total),cx,cy+25);
}

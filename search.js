/* Suche in Bezeichnung und Anmerkungen (nur Ausgaben) */
function renderSearch(){
  const val=id=>document.getElementById(id).value,out=document.getElementById('searchResult');out.innerHTML='';
  const words=val('searchText').toLowerCase().split(/\s+/).filter(Boolean),from=val('searchFrom'),to=val('searchTo');
  const card=()=>{const c=document.createElement('div');c.className='card';out.append(c);return c};
  const note=(box,t,cls)=>{const d=document.createElement('div');d.className=cls||'hint';d.textContent=t;box.append(d)};
  if(!words.length&&!from&&!to){note(card(),'Gib einen Suchbegriff ein oder wähle einen Zeitraum.','empty');return}
  if(from&&to&&from>to){note(card(),'„Von“ liegt nach „Bis“.','empty');return}
  const period=entries.filter(e=>e.type==='expense'&&(!from||e.date>=from)&&(!to||e.date<=to));
  const hits=period.filter(e=>{const t=((e.title||'')+' '+(e.notes||'')).toLowerCase();return words.every(w=>t.includes(w))});
  if(!hits.length){note(card(),'Keine Buchungen gefunden.','empty');return}
  const total=sum(hits,'expense'),all=sum(period,'expense');
  const pct=(a,b)=>(b?a/b*100:0).toLocaleString('de-DE',{maximumFractionDigits:1})+'%';
  const count=n=>n+(n===1?'\u00a0Buchung':'\u00a0Buchungen');
  // Zeitraum in Kalendermonaten, auch Monate ohne Treffer zählen mit
  const today=toISO(new Date()),first=from||entries.map(e=>e.date).sort()[0];
  let last=to||hits.map(e=>e.date).concat(today).sort().pop();if(last<first)last=first;
  const months=(+last.slice(0,4)-first.slice(0,4))*12+(last.slice(5,7)-first.slice(5,7))+1;
  const top=card(),grid=document.createElement('div');grid.className='summarygrid';top.append(grid);
  [['Buchungen',String(hits.length)],['Gesamtpreis',money(total)],['Ø pro Monat',money(total/months)],['Ø pro Jahr (hochgerechnet)',money(total/months*12)]].forEach(([k,v])=>{
    const d=document.createElement('div');d.className='sum';const s=document.createElement('small');s.textContent=k;const b=document.createElement('strong');b.textContent=v;d.append(s,b);grid.append(d)});
  note(top,'Anteil an allen Ausgaben im Zeitraum: '+pct(total,all)+'. Durchschnitt über '+months+(months===1?' Monat':' Monate')+' ('+fmtDate(first).slice(4)+' bis '+fmtDate(last).slice(4)+').');
  const group=len=>{const m=new Map();hits.forEach(e=>{const k=e.date.slice(0,len);if(!m.has(k))m.set(k,[]);m.get(k).push(e)});return [...m].sort((a,b)=>b[0].localeCompare(a[0]))};
  const years=group(4);
  if(years.length>1){const y=card();note(y,'Pro Jahr','stats-category-name');years.forEach(([k,l])=>{const v=sum(l,'expense');note(y,k+': '+money(v)+' · '+pct(v,total)+' · '+count(l.length),'scanfacts')})}
  const box=card();note(box,'Pro Monat','stats-category-name');
  group(7).forEach(([k,list])=>{
    const v=sum(list,'expense'),el=statsAccordion({name:monthTitle(k),icon:'🗓️',color:'#3478f6',value:v,entries:list},total,false);
    el.querySelector('.stats-category-percent').textContent=count(list.length)+' · '+pct(v,total)+' der Treffer · '+pct(v,sum(period.filter(e=>monthKey(e.date)===k),'expense'))+' der Monatsausgaben';
    if(hits.length<=30)el.querySelector('button').click();
    box.append(el);
  });
}

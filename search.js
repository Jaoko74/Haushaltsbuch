/* Suche in Bezeichnung und Anmerkungen (nur Ausgaben) */
const storeGroup=s=>s?(s.custom?'Eigene':(s.group||'Sonstiges')):'';
function fillSearchFilter(id,allText,groups){
  const sel=document.getElementById(id),old=sel.value;sel.innerHTML='';sel.append(new Option(allText,''));
  groups.forEach(([name,list])=>{if(!list.length)return;const og=document.createElement('optgroup');og.label=name;
    og.append(new Option('Alle: '+name,'g:'+name));list.forEach(x=>og.append(new Option(x.name,x.id)));sel.append(og)});
  sel.value=old;if(sel.selectedIndex<0)sel.value='';
}
function renderSearch(){
  const exp=categories.filter(c=>c.type==='expense');
  fillSearchFilter('searchCat','Alle Kategorien',[...new Set(CAT_GROUPS.map(g=>g.name).concat(exp.map(c=>groupOf(c).name)))].map(n=>[n,exp.filter(c=>groupOf(c).name===n)]));
  fillSearchFilter('searchStore','Alle Einkaufsorte',[...STORE_GROUPS,'Eigene'].map(n=>[n,stores.filter(s=>storeGroup(s)===n)]));
  const val=id=>document.getElementById(id).value,out=document.getElementById('searchResult');out.innerHTML='';
  const words=val('searchText').toLowerCase().split(/\s+/).filter(Boolean),from=val('searchFrom'),to=val('searchTo'),fc=val('searchCat'),fs=val('searchStore');
  const card=()=>{const c=document.createElement('div');c.className='card';out.append(c);return c};
  const note=(box,t,cls)=>{const d=document.createElement('div');d.className=cls||'hint';d.textContent=t;box.append(d)};
  if(!words.length&&!from&&!to&&!fc&&!fs){note(card(),'Gib einen Suchbegriff ein oder wähle einen Filter.','empty');return}
  if(from&&to&&from>to){note(card(),'„Von“ liegt nach „Bis“.','empty');return}
  const period=entries.filter(e=>e.type==='expense'&&(!from||e.date>=from)&&(!to||e.date<=to));
  const hits=period.filter(e=>{const t=((e.title||'')+' '+(e.notes||'')).toLowerCase();return words.every(w=>t.includes(w))
    &&(!fc||(fc.startsWith('g:')?groupOf(cat(e.categoryId)).name===fc.slice(2):e.categoryId===fc))
    &&(!fs||(fs.startsWith('g:')?storeGroup(storeById(e.storeId))===fs.slice(2):e.storeId===fs))});
  if(!hits.length){note(card(),'Keine Buchungen gefunden.','empty');return}
  const total=sum(hits,'expense'),all=sum(period,'expense');
  const pct=(a,b)=>(b?a/b*100:0).toLocaleString('de-DE',{maximumFractionDigits:1})+'%';
  const count=n=>n+(n===1?'\u00a0Buchung':'\u00a0Buchungen');
  // Zeitraum in Kalendermonaten, auch Monate ohne Treffer zählen mit
  const today=toISO(new Date()),first=from||entries.map(e=>e.date).sort()[0];
  let last=to||hits.map(e=>e.date).concat(today).sort().pop();if(last<first)last=first;
  const months=(+last.slice(0,4)-first.slice(0,4))*12+(last.slice(5,7)-first.slice(5,7))+1;
  const top=card(),grid=document.createElement('div');grid.className='summarygrid';top.append(grid);
  [['Buchungen',String(hits.length)],['Gesamtpreis',money(total)],['Ø pro Monat',money(total/months)+' ('+pct(total,all)+')'],['Ø pro Jahr (hochgerechnet)',money(total/months*12)]].forEach(([k,v])=>{
    const d=document.createElement('div');d.className='sum';const s=document.createElement('small');s.textContent=k;const b=document.createElement('strong');b.textContent=v;d.append(s,b);grid.append(d)});
  note(top,'Anteil an allen Ausgaben im Zeitraum: '+pct(total,all)+'. Durchschnitt über '+months+(months===1?' Monat':' Monate')+' ('+fmtDate(first).slice(4)+' bis '+fmtDate(last).slice(4)+').');
  const group=len=>{const m=new Map();hits.forEach(e=>{const k=e.date.slice(0,len);if(!m.has(k))m.set(k,[]);m.get(k).push(e)});return [...m].sort((a,b)=>b[0].localeCompare(a[0]))};
  const years=group(4);
  if(years.length>1){const y=card();note(y,'Pro Jahr','stats-category-name');years.forEach(([k,l])=>{const v=sum(l,'expense');note(y,k+': '+money(v)+' · '+pct(v,total)+' · '+count(l.length),'scanfacts')})}
  const box=card();note(box,'Pro Monat','stats-category-name');
  const all2=document.createElement('button');all2.type='button';all2.className='secondary full';all2.style.marginTop='10px';all2.textContent='Alle aufklappen';
  all2.onclick=()=>{const open=all2.textContent==='Alle aufklappen';box.querySelectorAll('.stats-category-button').forEach(x=>{if((x.getAttribute('aria-expanded')==='true')!==open)x.click()});all2.textContent=open?'Alle zuklappen':'Alle aufklappen'};
  box.append(all2);
  group(7).forEach(([k,list])=>{
    const v=sum(list,'expense'),el=statsAccordion({name:monthTitle(k),icon:'🗓️',color:'#3478f6',value:v,entries:list},total,false);
    el.querySelector('.stats-category-percent').textContent=count(list.length)+' · '+pct(v,total)+' der Treffer · '+pct(v,sum(period.filter(e=>monthKey(e.date)===k),'expense'))+' der Monatsausgaben';
    box.append(el);
  });
}

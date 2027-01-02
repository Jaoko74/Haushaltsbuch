/* Wiederkehrende Buchungen: fällige Termine werden beim Öffnen der App eingetragen */
const REPEAT_KINDS={w1:['Wöchentlich','w',1],w2:['Alle 2 Wochen','w',2],w3:['Alle 3 Wochen','w',3],m1:['Monatlich','m',1],m3:['Vierteljährlich','m',3],m6:['Halbjährlich','m',6],m12:['Jährlich','m',12]};
/* n-ter Termin, immer vom Start aus gerechnet (31. wird in kurzen Monaten zum Monatsletzten) */
function repeatDate(r,n){
  const [,unit,step]=REPEAT_KINDS[r.every],[y,m,d]=r.start.split('-').map(Number);
  if(unit==='w')return toISO(new Date(y,m-1,d+7*step*n));
  const first=new Date(y,m-1+step*n,1),last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  return toISO(new Date(first.getFullYear(),first.getMonth(),Math.min(d,last)));
}
function dueCount(r){const today=toISO(new Date());let n=r.next;while(REPEAT_KINDS[r.every]&&repeatDate(r,n)<=today&&n-r.next<1000)n++;return n-r.next}
function runRecurring(){
  const added=[];let id=Date.now();
  repeats.forEach(r=>{
    for(let left=dueCount(r);left>0;left--){
      while(entries.some(e=>e.id===id))id++;
      const e={id:id++,repeatId:r.id,type:r.type,amount:r.amount,categoryId:r.categoryId,storeId:r.storeId,title:r.title,date:repeatDate(r,r.next++),notes:r.notes};
      entries.unshift(e);added.push(e);
    }
  });
  return added;
}
let bookedIds=[];
function closeBooked(){bookedIds=[];const el=document.getElementById('bookedOver');if(el)el.remove()}
function undoBooked(){entries=entries.filter(e=>!bookedIds.includes(e.id));closeBooked();persist();renderAll()}
function showBooked(added){
  const ids=bookedIds.concat(added.map(e=>e.id));closeBooked();bookedIds=ids;
  const list=entries.filter(e=>ids.includes(e.id)).sort((a,b)=>a.date.localeCompare(b.date));
  if(!list.length)return;
  const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
  const over=el('div','bookedover');over.id='bookedOver';
  const box=el('div','bookedbox'),rows=el('div','bookedlist');
  box.append(el('h2','',list.length+(list.length===1?' Buchung':' Buchungen')+' automatisch eingetragen'));
  list.forEach(e=>{const row=el('div','bookedrow');row.append(el('small','',fmtDate(e.date).slice(4)),el('span','',e.title),el('strong','amount '+e.type,(e.type==='income'?'+':'−')+money(e.amount)));rows.append(row)});
  const ok=el('button','primary full','OK'),undo=el('button','secondary full','Rückgängig');
  ok.type=undo.type='button';ok.onclick=closeBooked;undo.onclick=undoBooked;
  box.append(rows,ok,undo);over.append(box);document.body.append(over);
}
function renderRepeats(){
  const box=document.getElementById('repeatList');if(!box)return;box.innerHTML='';
  if(!repeats.length){const p=document.createElement('p');p.className='hint';p.textContent='Noch keine. Beim Buchen unter „Wiederholen“ anlegen.';box.append(p);return}
  repeats.forEach(r=>{
    const c=cat(r.categoryId),item=document.createElement('div');item.className='catitem';
    const ico=document.createElement('div');ico.className='caticon';ico.style.background=c.color+'22';ico.textContent=c.icon;
    const txt=document.createElement('div');txt.style.flex='1';txt.style.minWidth='0';
    const name=document.createElement('strong');name.textContent=r.title;
    const info=document.createElement('div');info.className='repeatinfo';info.textContent=REPEAT_KINDS[r.every][0]+' · '+(r.type==='income'?'+':'−')+money(r.amount)+' · nächste: '+fmtDate(repeatDate(r,r.next));
    txt.append(name,info);
    const del=document.createElement('button');del.type='button';del.className='tiny';del.textContent='×';del.setAttribute('aria-label','Wiederholung beenden');
    del.onclick=()=>{if(confirm('Wiederholung „'+r.title+'“ beenden? Schon Gebuchtes bleibt.')){repeats=repeats.filter(x=>x!==r);persist();renderRepeats()}};
    item.append(ico,txt,del);box.append(item);
  });
}
/* Die App bleibt auf dem iPhone oft offen im Hintergrund: beim Zurückkehren erneut prüfen */
function checkRecurring(){const added=runRecurring();if(added.length){persist();renderAll();showBooked(added)}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkRecurring()});

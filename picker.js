/* Eigenes Auswahlfenster: Symbol links, Bezeichnung daneben (auch in der zweiten Zeile) */
const PICK_SEL='#category,#store,#posStore,#searchCat,#searchStore,#newCatGroup,#repeat,.posrow select';
const STORE_GROUP_ICONS={'Lebensmittel & Drogerie':'🛒','Mode, Haushalt & Tier':'👕','Bau, Möbel & Garten':'🔨','Elektronik & Online':'💻','Tankstellen':'⛽','Essen, Café & Bäcker':'🍽️','Sonstiges':'📦','Eigene':'🏷️'};
const isStoreSel=s=>/store/i.test(s.id);
function pickParts(sel,value,text){
  const icon=(t,color)=>{const d=document.createElement('span');d.className='pickico';d.textContent=t;if(color)d.style.background=color+'22';return d};
  const group=sel.id==='newCatGroup'?value:(value.startsWith('g:')?value.slice(2):null);
  if(group!==null){const g=CAT_GROUPS.find(x=>x.name===group);return [isStoreSel(sel)?icon(STORE_GROUP_ICONS[group]||'🏷️'):icon(g?g.icon:'🏷️',g&&g.color),text]}
  if(!value)return [icon('▫️'),text];
  if(sel.id==='repeat')return [icon('🔁'),text];
  if(isStoreSel(sel)){const s=storeById(value);if(s){const l=storeLogo(s,30);l.classList.add('pickico');return [l,s.name]}return [icon('🏪'),text]}
  const c=cat(value);return [icon(c.icon,c.color),c.name];
}
function fillPickRow(el,sel,value,text){
  const [ico,label]=pickParts(sel,value,text),t=document.createElement('span');t.className='picktext';t.textContent=label;el.innerHTML='';el.append(ico,t);
}
function syncPickers(){
  document.querySelectorAll(PICK_SEL).forEach(sel=>{
    let btn=sel.nextElementSibling;
    if(!btn||!btn.classList.contains('pickbtn')){
      btn=document.createElement('button');btn.type='button';btn.className='pickbtn';btn.onclick=()=>openSheet(sel);
      sel.classList.add('hidden');sel.after(btn);
    }
    const o=sel.options[sel.selectedIndex];if(!o)return;
    const key=o.value+'|'+o.text;if(btn.dataset.key===key)return;btn.dataset.key=key;
    fillPickRow(btn,sel,o.value,o.text);
  });
}
function openSheet(sel){
  const ov=document.createElement('div');ov.className='sheetover';
  const sheet=document.createElement('div');sheet.className='sheet';
  const close=document.createElement('button');close.type='button';close.className='secondary full';close.textContent='Schließen';close.onclick=()=>ov.remove();
  const list=document.createElement('div');list.className='sheetlist';
  let current=null;
  const add=o=>{const r=document.createElement('button');r.type='button';r.className='pickrow';fillPickRow(r,sel,o.value,o.text);
    if(o.selected){r.classList.add('on');current=r}
    r.onclick=()=>{sel.value=o.value;ov.remove();sel.dispatchEvent(new Event('change',{bubbles:true}));queuePickers()};list.append(r)};
  [...sel.children].forEach(c=>{if(c.tagName==='OPTGROUP'){const h=document.createElement('div');h.className='storegroup';h.textContent=c.label;list.append(h);[...c.children].forEach(add)}else add(c)});
  sheet.append(list,close);ov.append(sheet);ov.onclick=e=>{if(e.target===ov)ov.remove()};document.body.append(ov);
  if(current)list.scrollTop=current.offsetTop-list.offsetTop-80;
}
let pickQueued=false;
function queuePickers(){if(!pickQueued){pickQueued=true;requestAnimationFrame(()=>{pickQueued=false;syncPickers()})}}
new MutationObserver(queuePickers).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',queuePickers);document.addEventListener('change',queuePickers);

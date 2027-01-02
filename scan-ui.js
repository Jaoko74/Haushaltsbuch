
/* ===== Kassenzettel-Scan: Oberfläche und Lernen ===== */
let tesseractPromise=null,scanItems=[],scanParsed=null,scanRaw='';
function scanBox(){return document.getElementById('scanStatus')}
function setScanStatus(text,progress){
  const box=scanBox();box.classList.remove('hidden');box.innerHTML='';
  const t=document.createElement('div');t.textContent=text;box.append(t);
  if(typeof progress==='number'){const bar=document.createElement('div');bar.className='progress';const i=document.createElement('i');i.style.width=Math.round(progress*100)+'%';bar.append(i);box.append(bar)}
}
function setScanError(text){const box=scanBox();box.classList.remove('hidden');box.innerHTML='';const t=document.createElement('div');t.className='scanerr';t.textContent=text;box.append(t)}
function clearScanResult(){const box=scanBox();if(box){box.classList.add('hidden');box.innerHTML=''}}
let scanBackup=null;
function hidePositions(){const sb=document.getElementById('singleBack');if(sb)sb.classList.add('hidden');scanItems=[];const p=document.getElementById('posCard'),f=document.getElementById('formCard');if(p)p.classList.add('hidden');if(f)f.classList.remove('hidden')}
function loadTesseract(){
  if(window.Tesseract)return Promise.resolve();
  if(!tesseractPromise)tesseractPromise=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    s.onload=res;s.onerror=()=>{tesseractPromise=null;rej(new Error('offline'))};document.head.append(s);
  });
  return tesseractPromise;
}
const SCAN_VERSION='Version 56 · Kassenzettel-Scan aktiv';
let scanDebug='';
function splitStrips(src,target){
  const w=src.width,h=src.height;target=target||450;if(h<=target*1.3)return [src];
  const d=src.getContext('2d').getImageData(0,0,w,h).data,dark=new Uint32Array(h);
  for(let y=0;y<h;y++){let c=0;const o=y*w*4;for(let x=0;x<w;x+=2)if(d[o+x*4]<140)c++;dark[y]=c}
  const cuts=[0];let pos=target;
  while(pos<h-target*0.4){
    let best=pos,bv=Infinity;
    for(let y=Math.max(cuts[cuts.length-1]+250,pos-120);y<Math.min(h-1,pos+120);y++)if(dark[y]<bv){bv=dark[y];best=y}
    cuts.push(best);pos=best+target;
  }
  cuts.push(h);const out=[];
  for(let i=0;i<cuts.length-1;i++){const y0=cuts[i],y1=cuts[i+1],c=document.createElement('canvas'),cc=null;c.width=w;c.height=y1-y0+40;const cx=c.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,c.width,c.height);cx.drawImage(src,0,y0,w,y1-y0,0,20,w,y1-y0);out.push(c)}
  return out;
}
function erodedCopy(src){
  const w=Math.round(src.width*0.8),h=Math.round(src.height*0.8),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
  const id=x.getImageData(0,0,w,h),d=id.data,out=new Uint8ClampedArray(d.length);
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){
    const i=(y*w+xx)*4,r=d[i],r2=xx+1<w?d[i+4]:r,r3=y+1<h?d[i+w*4]:r,r4=(xx+1<w&&y+1<h)?d[i+w*4+4]:r,v=Math.min(r,r2,r3,r4);
    out[i]=out[i+1]=out[i+2]=v;out[i+3]=255;
  }
  id.data.set(out);x.putImageData(id,0,0);return c;
}
async function scanReceipt(event){
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
    setScanStatus('Foto wird vorbereitet …',0.02);
    const canvas=await (async()=>{const src=isPdf(file)?await pdfToImage(file):await cropImage(file);return src?prepareImage(src,src.noCut):null})();
    if(!canvas){clearScanResult();return}
    setScanStatus('Texterkennung wird geladen …',0.04);
    await loadTesseract();
    const worker=await Tesseract.createWorker('deu',1,{logger:m=>{
      const st=m.status||'';
      if(st==='recognizing text')setScanStatus('Text wird gelesen …',.15+.85*(m.progress||0));
      else if(st.includes('language'))setScanStatus('Sprachdaten werden geladen (nur beim ersten Mal) …',.05+.1*(m.progress||0));
    }});
    const good=p=>p.items.length>0&&p.totalFound&&Math.abs(p.itemsSum-p.total)<=0.02;
    const quality=p=>p.items.length?(p.totalFound?-Math.abs(p.itemsSum-p.total):-50)+p.items.length*0.001:-1000;
    let bestText='',bestParsed=null,bestQ=-Infinity,bestLabel='',variant=null;
    const attempts=[['S','6'],['A','6'],['B','6'],['A','4']];
    for(let i=0;i<attempts.length;i++){
      if(bestParsed&&good(bestParsed))break;
      const which=attempts[i][0],psm=attempts[i][1];
      if(i>0)setScanStatus('Kontrolldurchlauf '+i+' von '+(attempts.length-1)+' …',.9);
      await worker.setParameters({tessedit_pageseg_mode:psm,preserve_interword_spaces:'1'});
      let t='';
      if(which==='S'){
        const parts=[];for(const st of splitStrips(canvas)){const r=await worker.recognize(st);parts.push((r&&r.data&&r.data.text)||'')}
        t=parts.join('\n');
      }else{
        let src=canvas;if(which==='B'){variant=variant||erodedCopy(canvas);src=variant}
        const r=await worker.recognize(src);t=(r&&r.data&&r.data.text)||'';
      }
      const pp=parseReceipt(t),qq=quality(pp);
      if(qq>bestQ){bestQ=qq;bestText=t;bestParsed=pp;bestLabel=which+'/PSM '+psm}
    }
    await worker.terminate();
    scanDebug='Durchlauf '+bestLabel+' · Bild '+canvas.width+'×'+canvas.height+' · Beleg ausgeschnitten: '+(canvas.paperCut?'ja':'nein')+' · Schräglage '+(Math.round((canvas.skew||0)*10)/10)+'°'+' · '+SCAN_VERSION;
    const text=bestText;
    if(text.replace(/\s/g,'').length<15){setScanError('Es konnte kaum Text erkannt werden. Bitte fotografiere den Kassenzettel bei gutem Licht, flach und möglichst formatfüllend.');return}
    applyReceipt(text);
  }catch(err){
    if(err&&err.message==='offline')setScanError('Die Texterkennung konnte nicht geladen werden. Bitte prüfe deine Internetverbindung. Das ist nur beim ersten Mal nötig.');
    else if(err&&err.message==='image')setScanError('Das Foto konnte nicht geöffnet werden. Bitte versuche ein anderes Bild.');
    else setScanError('Das Auslesen hat nicht geklappt. Du kannst die Buchung auch von Hand eintragen.');
  }
}
function populatePosStore(){const sel=document.getElementById('posStore');if(sel)fillStoreSelect(sel)}
function applyReceipt(text){
  resetForm();scanParsed=parseReceipt(text);scanRaw=text;
  const p=scanParsed;
  let fallback=false;
  if(!p.items.length){fallback=true;const sh0=p.storeId?storeById(p.storeId):null;p.items=[{name:sh0?sh0.name:(p.unknownStore||'Einkauf'),value:p.total!==null?p.total:'',note:'',categoryId:p.categoryId,raw:''}]}
  scanItems=p.items.map(i=>({name:i.name,raw:i.raw||i.name,amount:i.value,categoryId:i.categoryId,note:i.note||'',cans:i.cans,guessCat:i.categoryId}));
  populatePosStore();document.getElementById('posStore').value=p.storeId||'';
  document.getElementById('posDate').value=p.date||(selectedDate||toISO(new Date()));
  renderPositions();
  document.getElementById('posCard').classList.remove('hidden');document.getElementById('formCard').classList.add('hidden');
  const w=p.warnings.slice();if(!p.date)w.push('Das Datum wurde nicht erkannt. Es wurde das ausgewählte Datum verwendet.');
  if(fallback)w.unshift('Die einzelnen Positionen konnten nicht gelesen werden. Unten steht eine Position mit der Endsumme. Du kannst sie ändern und weitere Positionen hinzufügen.');
  showScanResult(p,text,w,true,fallback?'Der Kassenzettel wurde nur teilweise gelesen.':null);
}
function renderPositions(){
  const list=document.getElementById('posList');list.innerHTML='';
  scanItems.forEach(it=>list.append(posRow(it)));updatePosSum();
  // Bei genau einer Position bringt "eine Buchung" nichts
  document.getElementById('posSingleBtn').classList.toggle('hidden',scanItems.length===1);
  updatePfandBtn();updateSameBtn();
}
/* Aus dem Pfand auf die Stückzahl schließen: Kasten oder Dosen, bei bekannten Preisen auch die Flaschengröße */
const CRATES={330:12,310:20,342:24,450:20};
function packSizes(){
  const known={'förstina gold':{'0,5':689},'förstina cola mix':{'0,75':839}};
  try{const own=JSON.parse(localStorage.getItem('packSizes')||'{}');for(const k in own)known[k]=own[k]}catch(e){}
  return known;
}
function guessSize(key,price){
  const sizes=Object.entries(packSizes()[key]||{}),tol=sizes.length>1?50:10;
  const hit=sizes.filter(([,p])=>Math.abs(p-price)<=tol);
  return hit.length===1?hit[0][0]:'';
}
function learnSize(it){
  const m=String(it.note||'').split('\n')[0].match(/(\d,\d{1,2})\s?l(?![a-zäöü])/i);if(!it.crate||!m)return;
  const all=packSizes(),sizes={...all[it.crate.key]};
  for(const s in sizes)if(sizes[s]===it.crate.price)delete sizes[s];
  sizes[m[1]]=it.crate.price;all[it.crate.key]=sizes;
  try{localStorage.setItem('packSizes',JSON.stringify(all))}catch(e){}
}
function decoratePack(it,qty,pfandCents,unitCents){
  const each=pfandCents/qty,name=(it.name||'').trim(),lines=it.note.split('\n');
  let label='',pfand='';
  if(CRATES[each]){
    const count=CRATES[each],size=count===12?guessSize(name.toLowerCase(),unitCents):'';
    label='Kasten '+count+(size?'×'+size+'l':'');
    if(count===12)it.crate={key:name.toLowerCase(),price:unitCents};
    if(qty===1)pfand='Pfand '+count+' × '+money(each===450||count===12?0.15:0.08)+' + '+money(1.5)+' = '+money(each/100);
  }else if(it.cans&&each%25===0&&each>25){
    label=/\d+x\d/.test(name)?'':(each/25)+' Dosen';
    pfand='Pfand × '+(pfandCents/25)+' à '+money(0.25)+' = '+money(pfandCents/100);
  }
  if(label&&lines[0].startsWith(name+' '))lines[0]=name+' '+label+lines[0].slice(name.length);
  if(pfand)lines[1]=pfand;
  it.note=lines.join('\n');
}
/* Gleiche Artikel, die untereinander stehen (samt Pfand), zu einer Zeile machen */
function sameGroups(){
  const cent=v=>Math.round(Number(v)*100),units=[];
  const read=(name,amount,note)=>{const m=(note||'').startsWith(name+' × ')&&note.match(/ × (\d+) à /);const n=m?Number(m[1]):1;return {n,one:Math.round(cent(amount)/n),plain:!note||!!m}};
  for(let k=0;k<scanItems.length;k++){
    const it=scanItems[k],name=(it.name||'').trim(),items=[it];
    let p=it.pfand?it.pfand.part:null;
    if(!p&&it.categoryId==='drinks'&&!isPfand(it)&&scanItems[k+1]&&isPfand(scanItems[k+1])){p=scanItems[++k];items.push(p)}
    const d=read(name,Number(it.amount)-(it.pfand?Number(p.amount):0),it.pfand?it.pfand.note:it.note);
    const f=p?read('Pfand',p.amount,p.note):null;
    const key=!it.merged&&!isPfand(it)&&name&&d.one>0&&d.plain?[name.toLowerCase(),it.categoryId,d.one,f?f.one:''].join('|'):null;
    units.push({key,name,items,d,f});
  }
  const groups=[];
  units.forEach(u=>{const g=groups[groups.length-1];if(g&&u.key&&g[0].key===u.key)g.push(u);else groups.push([u])});
  return groups;
}
function updateSameBtn(){
  const b=document.getElementById('sameBtn'),joined=scanItems.some(i=>i.merged),found=sameGroups().some(g=>g.length>1);
  b.classList.toggle('hidden',!joined&&!found);
  b.textContent=found?'Gleiche Artikel zusammenfassen':'Zusammengefasste wieder einzeln zeigen';
}
function toggleSame(){
  const groups=sameGroups();
  if(!groups.some(g=>g.length>1))scanItems=scanItems.flatMap(i=>i.merged||[i]);
  else scanItems=groups.flatMap(g=>{
    const items=g.flatMap(u=>u.items);
    if(g.length<2)return items;
    const line=(name,key)=>{const n=g.reduce((s,u)=>s+u[key].n,0),one=g[0][key].one;return {sum:n*one,text:name+' × '+n+' à '+money(one/100)+' = '+money(n*one/100)}};
    const d=line(g[0].name,'d'),f=g[0].f?line('Pfand','f'):null;
    const one={...items[0],amount:(d.sum+(f?f.sum:0))/100,note:d.text+(f?'\n'+f.text:''),merged:items};
    delete one.pfand;delete one.crate;
    if(f)decoratePack(one,g.reduce((s,u)=>s+u.d.n,0),f.sum,g[0].d.one);
    return [one];
  });
  renderPositions();
}
/* Pfand zum Getränk davor rechnen (und wieder trennen) */
const isPfand=i=>/^pfand\b/i.test((i.name||'').trim())&&Number(i.amount)>0;
function pfandPairs(){return scanItems.filter((it,k)=>k>0&&isPfand(it)&&!isPfand(scanItems[k-1])&&scanItems[k-1].categoryId==='drinks')}
function updatePfandBtn(){
  const b=document.getElementById('pfandBtn'),joined=scanItems.some(i=>i.pfand),n=pfandPairs().length;
  b.classList.toggle('hidden',!joined&&!n);
  b.textContent=joined?'Pfand wieder einzeln zeigen':'Pfand zum Getränk rechnen ('+(scanItems.length-n)+(scanItems.length-n===1?'\u00a0Buchung)':'\u00a0Buchungen)');
}
function togglePfand(){
  const cent=v=>Math.round(v*100)/100;
  if(scanItems.some(i=>i.pfand)){
    scanItems=scanItems.flatMap(i=>{if(!i.pfand)return [i];const {part,note}=i.pfand;delete i.pfand;i.amount=cent(Number(i.amount)-Number(part.amount));i.note=note;return [i,part]});
  }else{
    const pairs=new Set(pfandPairs()),out=[];
    scanItems.forEach(it=>{
      if(!pairs.has(it)){out.push(it);return}
      const d=out[out.length-1];d.pfand={part:it,note:d.note};d.amount=cent(Number(d.amount)+Number(it.amount));
      const line=(i,name)=>{const n=i.note||'';return n.startsWith(name+' ×')?n:name+' '+money(Number(i.amount)-(i===d?Number(it.amount):0))+(n?' ('+n+')':'')};
      d.note=line(d,(d.name||'').trim())+'\n'+line(it,'Pfand');
      const q=(d.pfand.note||'').match(/ × (\d+) à /),n=q?Number(q[1]):1;
      decoratePack(d,n,Math.round(Number(it.amount)*100),Math.round((Number(d.amount)-Number(it.amount))*100/n));
    });
    scanItems=out;
  }
  renderPositions();
}
/* Rechnung "× 2 à 6,89€ = 13,78€" beim Anzeigen zusammenhalten: Umbruch nur davor */
function keepCalc(text){return String(text).replace(/× \d+ à [^ \n]+ = [^ \n]+/g,m=>m.replace(/ /g,'\u00a0'))}
function growNote(t){t.style.height='auto';if(t.scrollHeight)t.style.height=(t.scrollHeight+2)+'px'}
function posRow(it){
  const row=document.createElement('div'),topRow=document.createElement('div'),bottomRow=document.createElement('div');
  row.className='posrow';topRow.className='postop';bottomRow.className='posbottom';
  const name=document.createElement('input');name.value=it.name;name.placeholder='Bezeichnung';name.setAttribute('aria-label','Bezeichnung');name.oninput=()=>{const old=it.name;it.name=name.value;if((it.pfand||it.merged)&&old&&it.note.startsWith(old+' ')){it.note=it.name+it.note.slice(old.length);const t=row.querySelector('textarea');t.value=it.note;growNote(t)}};
  const amt=document.createElement('input');amt.type='number';amt.step='0.01';amt.setAttribute('inputmode','decimal');amt.placeholder='Betrag';amt.setAttribute('aria-label','Betrag');
  amt.value=Number.isFinite(Number(it.amount))&&it.amount!==''?Number(it.amount).toFixed(2):'';amt.oninput=()=>{it.amount=amt.value===''?NaN:Number(amt.value);updatePosSum()};
  const del=document.createElement('button');del.type='button';del.className='posdel';del.textContent='×';del.setAttribute('aria-label','Position entfernen');
  del.onclick=()=>{scanItems.splice(scanItems.indexOf(it),1);renderPositions()};
  const sel=document.createElement('select');sel.setAttribute('aria-label','Kategorie');
  fillCategorySelect(sel,'expense');
  sel.value=it.categoryId;sel.onchange=()=>{it.categoryId=sel.value};
  const note=document.createElement('textarea');note.rows=1;note.value=keepCalc(it.note||'');note.placeholder='Anmerkung, z. B. 2kg';note.setAttribute('aria-label','Anmerkung');note.oninput=()=>{it.note=note.value.replace(/\u00a0/g,' ');growNote(note)};requestAnimationFrame(()=>growNote(note));
  topRow.append(name,amt,del);bottomRow.append(sel,note);row.append(topRow,bottomRow);return row;
}
function updatePosSum(){
  const el=document.getElementById('posSum'),btn=document.getElementById('posSaveBtn');if(!el)return;
  const sum=Math.round(scanItems.reduce((a,i)=>a+(Number.isFinite(Number(i.amount))?Number(i.amount):0),0)*100)/100;
  el.innerHTML='';const a=document.createElement('span');a.textContent='Summe der Positionen: '+money(sum);el.append(a);
  const t=scanParsed&&scanParsed.total;
  if(t!==null&&t!==undefined){const b=document.createElement('span');b.textContent='Kassenzettel: '+money(t);if(Math.abs(sum-t)>0.02)b.className='diff';el.append(b)}
  if(btn)btn.textContent=scanItems.length===1?'Position speichern':'Alle '+scanItems.length+' Positionen speichern';
}
function addPosition(){
  scanItems.push({name:'',raw:'',amount:'',categoryId:'food',note:'',guessCat:null});renderPositions();
  const inputs=document.querySelectorAll('#posList .posrow .postop input');if(inputs.length){const el=inputs[inputs.length-2];if(el&&el.focus)el.focus()}
}
function saveScan(){
  const date=document.getElementById('posDate').value,storeId=document.getElementById('posStore').value;
  if(!date){alert('Bitte wähle ein Datum.');return}
  if(!scanItems.length){alert('Es sind keine Positionen vorhanden.');return}
  for(let i=0;i<scanItems.length;i++){const a=Number(scanItems[i].amount);if(scanItems[i].amount===''||!Number.isFinite(a)||a===0||(a<0&&!/leergut/i.test(scanItems[i].name))){alert('Bitte gib bei Position '+(i+1)+' einen gültigen Betrag ein.');return}}
  const base=Date.now(),n=scanItems.length;
  if(scanReport){scanReport.saved=scanItems.map(i=>reportRow((i.name||'').trim(),Number(i.amount),i.categoryId,i.note));scanReport.date+=' (gespeichert: '+date+')';storeReport()}
  scanItems.forEach((it,i)=>{
    const rec={id:base+(n-i),batch:base,type:'expense',amount:Math.round(Number(it.amount)*100)/100,categoryId:it.categoryId,storeId,title:(it.name||'').trim()||cat(it.categoryId).name,date,notes:(it.note||'').trim()};
    if(rec.amount<0){rec.type='income';rec.categoryId='other-inc';rec.amount=-rec.amount;entries.unshift(rec);return}
    learnSize(it);
    entries.unshift(rec);
    const wrong=it.guessCat&&it.guessCat!==rec.categoryId;
    wordsOf(rec.title).forEach(w=>bump(learn.word,w,rec.categoryId,wrong?2:1));
    if(it.raw&&normTok(it.raw)&&it.raw.trim()!==rec.title){learn.name[normTok(it.raw)]=rec.title}
  });
  if(storeId&&scanParsed)scanParsed.header.forEach(t=>bump(learn.alias,t,storeId,1));
  rememberBon(base);selectedDate=date;viewMonth=parseDate(date);persist();resetForm();showView('calendar');renderCalendar();renderLearnInfo();
}
// Formular leeren wie beim Start der App (auch die Kategorie)
function cancelScan(){resetForm();const c=document.getElementById('category');const d=[...c.options].findIndex(o=>o.defaultSelected);c.selectedIndex=d<0?0:d;scanParsed=null;scanBackup=null}
// Von "eine Buchung" zurück zu den Positionen
function backToPositions(){
  const store=document.getElementById('store').value,date=document.getElementById('date').value;
  const items=scanBackup||[];hidePositions();scanItems=items;scanMeta=null;
  populatePosStore();document.getElementById('posStore').value=store;
  if(date)document.getElementById('posDate').value=date;
  renderPositions();
  document.getElementById('posCard').classList.remove('hidden');document.getElementById('formCard').classList.add('hidden');
}
function cancelSingle(){cancelScan()}
function scanAsSingle(){
  const rows=scanItems.map(i=>({name:i.name,amount:Number(i.amount),note:i.note,categoryId:i.categoryId}));
  applySingle(scanParsed,rows,document.getElementById('posStore').value,document.getElementById('posDate').value||(selectedDate||toISO(new Date())));
}
// Eine Zeile je Position, ohne doppelten Namen und ohne Strich
function noteLine(i){
  const n=i.note||'',price=money(i.amount);
  if(n.startsWith(i.name+' ')&&n.includes('\nPfand '))return n;
  if(n.includes(price))return n.startsWith(i.name+' ×')?n:i.name+': '+n;
  return i.name+': '+price+(n?' ('+n+')':'');
}
function applySingle(p,rows,storeId,date){
  const items=rows||p.items.map(i=>({name:i.name,amount:i.value,note:i.note||'',categoryId:i.categoryId}));
  scanBackup=scanItems.slice();
  hidePositions();
  document.getElementById('singleBack').classList.remove('hidden');
  const ids=[...new Set(items.map(i=>i.categoryId))],same=ids.length===1?ids[0]:null;
  scanMeta={auto:same,header:p.header,guessCat:same||p.categoryId,items:items.map(i=>i.name)};
  const sum=Math.round(items.reduce((a,i)=>a+(Number.isFinite(i.amount)?i.amount:0),0)*100)/100;
  const total=rows?(sum>0?sum:p.total):(p.total!==null?p.total:(sum>0?sum:null));
  populateStoreSelect();
  document.getElementById('amount').value=total!==null&&total!==undefined?Number(total).toFixed(2):'';
  document.getElementById('store').value=storeId||'';
  document.getElementById('category').value=same||p.categoryId;
  const shop=storeId?storeById(storeId):null;
  document.getElementById('title').value=shop?shop.name:(p.unknownStore||'Kassenzettel');
  document.getElementById('date').value=date||(selectedDate||toISO(new Date()));
  document.getElementById('notes').value=items.map(noteLine).join('\n');
}
const REPORT_KEY='haushaltsbuch_scanbericht_v1';
let scanReport=null;
function storeReport(){try{localStorage.setItem(REPORT_KEY,JSON.stringify(scanReport))}catch(e){}}
function reportRow(name,amount,categoryId,note){return (name||'(ohne Name)')+' | '+(amount===''||amount===null?'?':money(amount))+' | '+cat(categoryId).name+(note?' | '+note.replace(/\n/g,'; '):'')}
function cleanReportRaw(raw){
  let skip=0;
  return raw.split('\n').map(l=>{
    if(/name des unternehmens|adresse des unternehmens/i.test(l)){skip=6;return '[Firmendaten entfernt]'}
    if(skip){if(/weitere info|betrag|karte akz/i.test(l))skip=0;else{skip--;return null}}
    // Technische Angaben (TSE, Signatur, Karte, Terminal, Codes)
    if(/signatur|sig?znaturz|seriennr|serienn|sti gırunner|prüfwert|pr[uü]fwert|trace|terminal|terninal|transaktion|ransakt|ta-nr|vu-?nr|vwu|as-proc|capt\.|pos-?in[ft]o|fos-into|kartennr|wc-code|gib.{0,6}code|host\/|hostess|gastrono|pestaur|etefon|telefon/i.test(l))return '[entfernt]';
    if(/^\W*(?=\S*\d)(?=\S*[a-z])(?=\S*[A-Z])\S{16,}/.test(l)&&!/\d,\d{2}\b/.test(l)||/\b[A-Z0-9]{5}(-[A-Z0-9]{5}){3,}/.test(l)||/\d{2,}-\d{5}-\d{3}/.test(l))return '[entfernt]';
    if((/\b\d{5}\s+[A-ZÄÖÜ][a-zäöü]{2,}/.test(l)||/sigalle|all?ee \d|allee\b/i.test(l))&&!/\d[.,]\d{2}\b/.test(l))return '[Firmendaten entfernt]';
    l=l.replace(/\b(tel|telefon|fax)\b\.?:?\s*\+?\d[\d \/-]{5,}\d/gi,'$1 [entfernt]').replace(/\b(vertragsnummer|transaktions-?n(?:umme)?r\.?|genehmigungs-?nr\.?|beleg-?nr\.?|obj\.?-?nr\.?)([ .:]*)\d[\d\/]*/gi,'$1$2[entfernt]');
    if(/^(am|an der|im|in der|auf dem|zum|zur) [a-zäöüß-]{3,} \d{1,4}[a-z]?\b/i.test(l)&&!/\d[.,]\d{2}\b/.test(l))return '[Firmendaten entfernt]';
    if(/^nr\.? .*\d{4}\s*$/i.test(l))return 'Nr. [entfernt]';
    if(/kennzeichen/i.test(l))return 'Kennzeichen [entfernt]';
    if(/^\W*rewe\s+[a-zäöü][a-zäöü .&-]*\W*$/i.test(l)&&!/bonus|\bapp\b|markt|sagt|dank/i.test(l))return 'REWE';
    if(/guthaben.*\d/i.test(l))return 'Bonus-Guthaben [entfernt]';
    if(/\bgmbh\b|\bohg\b|\be\.\s?k\.|^\s*\d{5}\s+[a-zäöü]{3}|(stra(ß|ss)e|str\.|gasse|weg|platz)\s*\d|^\s*(tel\.?:?\s*)?0\d{2,5}\s?[\/-]\s?\d{4}|\buid\b|markt\s*:\s*\d/i.test(l)&&!/\d[.,]\d{2}\b/.test(l))return '[Firmendaten entfernt]';
    return l;
  }).filter(l=>l!==null).join('\n');
}
function reportText(r){
  const open=!r.saved&&scanItems.length?scanItems.map(i=>reportRow(i.name,i.amount,i.categoryId,i.note)):null;
  return ['SCAN-BERICHT · '+SCAN_VERSION,r.info,'','ERKANNT:','Geschäft: '+r.shop+' · Datum: '+r.date+' · Summe: '+r.total,...r.detected,'',
    r.saved?'GESPEICHERT (nach Korrektur):':'NOCH NICHT GESPEICHERT, aktueller Stand:',...(r.saved||open||['-']),'','ERKANNTER TEXT:',cleanReportRaw(r.raw)]
    .join('\n').replace(/\d{8,}|[Xx*#]{4,}[ -]?\d{2,4}/g,'[entfernt]');
}
function shareScanReport(){
  let r=scanReport;if(!r){try{r=JSON.parse(localStorage.getItem(REPORT_KEY))}catch(e){}}
  if(!r){alert('Es gibt noch keinen Scan-Bericht. Scanne zuerst einen Bon.');return}
  const file=new File([reportText(r)],'scan-bericht_'+toISO(new Date())+'.txt',{type:'text/plain'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file]}).catch(()=>{});return}
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function showScanResult(p,raw,warnings,multi,headText){
  if(!scanReport||scanReport.raw!==raw){
    const s=p.storeId?storeById(p.storeId):null;
    scanReport={raw,info:scanDebug,shop:s?s.name:(p.unknownStore||'nicht erkannt'),date:p.date||'nicht erkannt',total:p.total!==null?money(p.total):'nicht erkannt',
      detected:p.items.map(i=>reportRow(i.name,i.value,i.categoryId,i.note)),saved:null};
    storeReport();
  }
  const box=scanBox();box.classList.remove('hidden');box.innerHTML='';
  const head=document.createElement('div');head.className='scanok';
  head.textContent=headText||(multi?'✓ '+p.items.length+(p.items.length===1?' Position':' Positionen')+' erkannt. Bitte unten prüfen und anpassen.':'✓ Kassenzettel gelesen. Einzelne Positionen konnten nicht getrennt werden, die Daten stehen im Formular unten.');box.append(head);
  const shop=p.storeId?storeById(p.storeId):null,facts=document.createElement('div');facts.className='scanfacts';
  facts.textContent=['Geschäft: '+(shop?shop.name:'nicht in deiner Liste'),'Endsumme: '+(p.total!==null?money(p.total):'nicht erkannt')].join(' · ');box.append(facts);
  (warnings||[]).forEach(w=>{const el=document.createElement('div');el.className='scanwarn';el.textContent=w;box.append(el)});
  if(!p.storeId&&p.unknownStore){
    const btn=document.createElement('button');btn.type='button';btn.className='secondary';btn.textContent='Einkaufsort „'+p.unknownStore+'" anlegen';
    btn.onclick=()=>addStoreFromScan(p.unknownStore,btn);box.append(btn);
  }
  const hint=document.createElement('div');hint.className='hint';hint.textContent='Die App lernt aus deinen Korrekturen, sobald du speicherst.';box.append(hint);
  const det=document.createElement('details'),sum=document.createElement('summary'),pre=document.createElement('pre');
  sum.textContent='Erkannten Text anzeigen';pre.textContent=(scanDebug?'['+scanDebug+']\n\n':'')+raw;det.append(sum,pre);box.append(det);
  const share=document.createElement('button');share.type='button';share.className='secondary';share.textContent='Scan-Bericht teilen';share.onclick=shareScanReport;box.append(share);
}
function addStoreFromScan(name,btn){
  let shop=stores.find(s=>s.name.toLowerCase()===name.toLowerCase());
  if(!shop){shop={id:'store-'+Date.now(),name,icon:'🏪',color:'#7c8798',custom:true};stores.push(shop);persist();renderStores()}
  populateStoreSelect();populatePosStore();
  document.getElementById('store').value=shop.id;document.getElementById('posStore').value=shop.id;
  btn.textContent='✓ Einkaufsort angelegt';btn.disabled=true;
}
function learnFrom(record){
  if(record.type!=='expense')return;
  const guessed=scanMeta&&scanMeta.guessCat;
  if(record.storeId&&!(scanMeta&&scanMeta.auto===record.categoryId))bump(learn.storeCat,record.storeId,record.categoryId,guessed&&guessed!==record.categoryId?2:1);
  if(scanMeta&&scanReport){scanReport.saved=[reportRow(record.title,record.amount,record.categoryId,record.notes)];storeReport()}
  if(scanMeta){
    if(record.storeId)scanMeta.header.forEach(t=>bump(learn.alias,t,record.storeId,1));
    const words=new Set();scanMeta.items.forEach(n=>wordsOf(n).forEach(w=>words.add(w)));
    words.forEach(w=>bump(learn.word,w,record.categoryId,1));
  }
}
function renderLearnInfo(){
  const vi=document.getElementById('versionInfo');if(vi)vi.textContent=SCAN_VERSION;
  const el=document.getElementById('learnInfo');if(!el)return;
  const a=Object.keys(learn.storeCat).length,b=Object.keys(learn.word).length,c=Object.keys(learn.alias).length,d=Object.keys(learn.name).length;
  el.textContent=(a||b||c||d)?`Gelernt: Kategorien für ${a} Einkaufsort(e), ${b} Artikelwörter, ${d} korrigierte Artikelnamen und ${c} Schreibweisen von Geschäften. Das bleibt auf diesem Gerät.`:'Noch nichts gelernt. Die App lernt bei jeder gespeicherten Ausgabe und bei jedem gescannten Kassenzettel dazu.';
}
function resetLearning(){if(!confirm('Alles Gelernte wirklich zurücksetzen? Deine Buchungen bleiben erhalten.'))return;learn={storeCat:{},alias:{},word:{},name:{}};persist();renderLearnInfo()}

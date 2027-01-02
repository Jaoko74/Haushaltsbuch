/* RECEIPT-START */
const STOP_TOKENS=new Set(['STRASSE','MARKT','GMBH','FILIALE','TELEFON','DEUTSCHLAND','KASSE','BELEG','DANKE','WILLKOMMEN','EINKAUF','KUNDENBELEG','RECHNUNG','DATUM','UHRZEIT','STEUER','NUMMER','GESCHAEFT','HANDEL','BON']);
const STORE_DEFAULT_CAT={aldi:'food',lidl:'food',rewe:'food',edeka:'food',dm:'shopping',rossmann:'shopping'};
const CAT_RULES=[
[/tankstelle|\bshell\b|\baral\b|\besso\b|\bjet\b|\bagip\b|totalenergies|diesel|super e10|kraftstoff|zapfs/i,'fuel'],
[/apotheke|apotheker/i,'health'],
[/restaurant|gasthaus|gastst[äa]tte|pizzeria|trattoria|imbiss|mcdonald|burger king|\bkfc\b|\bcaf[eé]\b|bistro|d[öo]ner/i,'restaurant'],
[/b[äa]ckerei|backhaus/i,'bread'],
[/metzger|fleischerei/i,'meat'],
[/supermarkt|kaufland|\bpenny\b|\bnorma\b|globus|tegut|nahkauf/i,'food'],
[/drogerie|m[üu]ller/i,'shopping'],
[/h&m|\bzara\b|c&a|\bkik\b|takko|deichmann|bekleidung|schuhe/i,'clothes']
];
const SUMLIKE=/EUR\s*-?\d{1,3}(?:\.\d{3})*\s?[.,]\s?\d{2}\s*$/i;
const NOT_ITEM=/\bsumm\b|\bcard\b|komfort|bet\s?rag|gesa|summe|gesamt|total|zu zahlen|zahlbetrag|endbetrag|betrag|\bbar\b|bargeld|\bec\b|ec-?karte|girocard|\bkarte\b|visa|mastercard|mwst|mw\.?st|\bust\b|steuer|netto|brutto|r[üu]ckgeld|gegeben|kundenbeleg|\btse\b|\bbeleg\b|\bbon\b|datum|uhrzeit|terminal|trace|payback|punkte|ersparnis|bonus|\btel\b|telefon|\bkasse\b|bediener|filiale|ust-?id|www\.|vielen dank/i;
function normTok(s){return String(s||'').toUpperCase().replace(/Ä/g,'AE').replace(/Ö/g,'OE').replace(/Ü/g,'UE').replace(/ß/g,'SS').replace(/[^A-Z0-9]/g,'')}
function tokensOf(s){return String(s||'').toUpperCase().match(/[A-ZÄÖÜ0-9]+/g)||[]}
function lev(a,b){const m=a.length,n=b.length;if(!m)return n;if(!n)return m;let prev=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const cur=[i];for(let j=1;j<=n;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur}return prev[n]}
function wordsOf(s){const out=new Set();tokensOf(s).forEach(t=>{if(/^[A-ZÄÖÜ]{4,}$/.test(t)&&!STOP_TOKENS.has(t))out.add(t)});return [...out]}
function bump(map,key,cat,w){map[key]=map[key]||{};map[key][cat]=(map[key][cat]||0)+w}
function topEntry(obj){let best=null,total=0;for(const k in obj){total+=obj[k];if(!best||obj[k]>best[1])best=[k,obj[k]]}return best?{key:best[0],count:best[1],total}:null}
function parseAmounts(line){
  const clean=line.replace(/\d{1,2}[.,\/-]\s?\d{1,2}[.,\/-]\s?\d{2,4}(?!\d)/g,' ').replace(/\d{1,2}:\d{2}(:\d{2})?/g,' ');
  const out=[],re=/(-?)\s?(\d{1,3}(?:\.\d{3})+|\d+)\s?[,.]\s?(\d{2})(?!\d)(\s?-)?/g;let m;
  while((m=re.exec(clean))){
    const neg=m[1]==='-'||!!m[4];
    out.push({value:parseFloat(m[2].replace(/\./g,'')+'.'+m[3])*(neg?-1:1),index:m.index,clean});
  }
  return out;
}
function findDate(lines){
  const now=new Date(),limit=new Date(now.getFullYear(),now.getMonth(),now.getDate()+2);
  // Häufigstes Datum gewinnt (auch aus der TSE-Zeile), dann vierstelliges Jahr, dann die Angabe weiter unten
  const found=new Map();
  const add=(y,mo,d,full,pos)=>{
    if(d<1||d>31||mo<1||mo>12||y<2000)return;
    const dt=new Date(y,mo-1,d);if(dt.getMonth()!==mo-1||dt>limit)return;
    const key=toISO(dt),e=found.get(key)||{key,count:0,full:0,pos:0};
    e.count++;if(full)e.full=1;e.pos=pos;found.set(key,e);
  };
  const re=/(?:^|[^\d])(\d{1,2})\s?[.,\/-]\s?(\d{1,2})\s?[.,\/-]\s?(\d{4}|\d{2})(?!\d)/g,iso=/(?:^|[^\d])(20\d\d)-(\d\d)-(\d\d)/g;
  lines.forEach((l,pos)=>{let m;re.lastIndex=0;iso.lastIndex=0;
    while((m=re.exec(l)))add(+m[3]<100?+m[3]+2000:+m[3],+m[2],+m[1],m[3].length===4,pos);
    while((m=iso.exec(l)))add(+m[1],+m[2],+m[3],true,pos);
  });
  const best=[...found.values()].sort((a,b)=>b.count-a.count||b.full-a.full||b.pos-a.pos)[0];
  return best?best.key:null;
}
function headerTokens(lines){
  const seen=new Set(),head=[];
  for(const l of lines.slice(0,2)){if(parseAmounts(l).length||/summe|gesamt|zu zahlen/i.test(l))break;head.push(l)}
  tokensOf(head.join(' ')).forEach(t=>{if(/^[A-ZÄÖÜ]{4,}$/.test(t)&&!STOP_TOKENS.has(t))seen.add(t)});
  return [...seen].slice(0,6);
}
function findStore(lines){
  const head=lines.slice(0,10),headTok=tokensOf(head.join(' ')).map(normTok),allTok=tokensOf(lines.join(' ')).map(normTok),headJoin=normTok(head.join(' ')),first2=tokensOf(lines.slice(0,2).join(' ')).map(normTok);
  let best=null,bestScore=0;
  const consider=(id,sc)=>{if(sc>bestScore){best=id;bestScore=sc}};
  for(const s of stores){
    const keys=[...new Set([s.name].concat(s.alias||[]).filter(Boolean).map(normTok).filter(k=>k.length>=2))];
    const multi=/[\s&\-]/.test(s.name||'');
    for(const k of keys){
      for(const t of headTok){
        if(t===k)consider(s.id,k.length<=3?(first2.includes(t)?30+k.length:5):100+k.length);
        else if(k.length>=5&&((k.length>=6&&t.includes(k))||(Math.abs(t.length-k.length)<=1&&lev(t,k)<=(k.length>=7?2:1))))consider(s.id,99+k.length);
      }
      if(k.length>=5&&(multi||k.length>=6)&&headJoin.includes(k))consider(s.id,100+k.length);
      if(!s.headOnly&&!s.generic){let c=0;for(const t of allTok)if(t===k)c++;if(c)consider(s.id,20+k.length*Math.min(c,4))}
    }
  }
  if(best)return best;
  for(const t of headerTokens(lines)){
    const e=learn.alias[t];if(!e)continue;const top=topEntry(e);
    if(top&&top.count>=2&&top.count/top.total>=0.8&&stores.some(s=>s.id===top.key))return top.key;
  }
  return null;
}
const BRANDS=['Aral','Shell','Esso','Agip','Kaufland','Penny','Norma','Globus','Tegut','Dehner','Hornbach','Ikea','Action','Tedi','Deichmann','McDonald','Burger King','Subway','Starbucks','TotalEnergies'];
function looksLikeName(t){
  const w=t.split(/\s+/).filter(Boolean);if(!w.length)return false;
  if(!w.some(x=>(x.match(/[A-Za-zÄÖÜäöüß]/g)||[]).length>=4&&/[aeiouäöüAEIOUÄÖÜ]/.test(x)))return false;
  return w.filter(x=>x.length<=2).length/w.length<=0.4;
}
function unknownStoreName(lines){
  const all=lines.join(' ');
  for(const b of BRANDS){if(new RegExp('(^|[^A-Za-zÄÖÜäöüß])'+b+'([^A-Za-zÄÖÜäöüß]|$)','i').test(all))return b}
  return unknownStoreName2(lines);
}
function unknownStoreName2(lines){
  for(const l of lines.slice(0,5)){
    if(parseAmounts(l).length)break;
    const t=l.replace(/[^A-Za-zÄÖÜäöüß&.\- ]/g,' ').replace(/\s+/g,' ').trim();
    if((t.match(/[A-Za-zÄÖÜäöüß]/g)||[]).length>=3&&!NOT_ITEM.test(t)&&!/stra(ß|ss)e|str\./i.test(t)&&looksLikeName(t))return t.slice(0,30);
  }
  return '';
}
function guessCategory(storeId,fullText,itemsText){
  const expIds=new Set(categories.filter(c=>c.type==='expense').map(c=>c.id));let id=null;
  if(storeId&&learn.storeCat[storeId]){const t=topEntry(learn.storeCat[storeId]);if(t)id=t.key}
  if(!id&&storeId){const sd=storeById(storeId);id=(sd&&sd.cat)||STORE_DEFAULT_CAT[storeId]||null}
  if(!id){for(const [re,c] of CAT_RULES){if(re.test(fullText)){id=c;break}}}
  if(!id){
    const sc={};
    wordsOf(itemsText).forEach(w=>{const e=learn.word[w];if(!e)return;const tot=Object.values(e).reduce((a,b)=>a+b,0);for(const k in e)sc[k]=(sc[k]||0)+e[k]/tot});
    const best=Object.entries(sc).sort((a,b)=>b[1]-a[1])[0];if(best&&best[1]>=0.7)id=best[0];
  }
  return expIds.has(id)?id:'other-exp';
}
/* Essen von der warmen Theke */
const REWE_COUNTER=/kartoffel\s*-?auflauf/i;
const HOT_COUNTER=/(fleisch|leber)\s*-?k(ä|ae)se?\s*-?(br(ö|oe|\.|\b)|semmel|weck)/i;
/* Wörterliste: Umlaute, Abkürzungen, Umgangssprache. Wächst mit den Scan-Berichten. */
const WORD_FIXES=[
[/^dr\.?\s?[o0]etk(er|\.)?\s?ri(st)?\.\s?pep\.?\s?sa(l)?\.?$/gi,'Dr. Oetker Ristorante Pepperoni Salame'],
[/^dr\.?\s?[o0]etk(er|\.)?\s?rist\.\s?sal\.?\s?moz\.?$/gi,'Dr. Oetker Ristorante Salame Mozzarella Pesto'],
[/\bfr\.\s?bay\.\s?(?=bauern)/gi,'Frische Bayerische '],
[/\bspeisek(art)?(?![a-zäöü])\.?/gi,'Speisekartoffeln'],
[/\bsalats(?![a-zäöü])\.?/gi,'Salatsauce'],
[/\bromarispentom(aten)?(?![a-zäöü])\.?/gi,'Roma-Rispentomaten'],
[/^red\s?[bz]u[l1i]{1,2}\s+dragonb\w*\s+g$/gi,'Red Bull Dragonberry (groß)'],
[/^(\d\s+)?shake vanille r$/gi,'Vanille-Shake (normal)'],
[/kart\.?\s?sal(at)?\.?(?![a-zäöü])/gi,'Kartoffelsalat'],
[/\bess\.?\/\s?(oel|öl)\b/gi,'Essig/Öl'],
[/gew(ue|ü)rz\s?spekulat(iu?s?)?(?![a-zäöü])(\s?\.)?/gi,'Gewürzspekulatius'],
[/butter\s?spekulat(iu?s?)?(?![a-zäöü])(\s?\.)?/gi,'Butterspekulatius'],
[/\bspekulat(iu)?(?![a-zäöü])(\s?\.)?/gi,'Spekulatius'],
[/fleischk(ae|ä)s(e)?br(oe|ö)t(ch(en)?)?(?![a-zäöü])\.?/gi,'Fleischkäsebrötchen'],
[/leberk(ae|ä)s(e)?br(oe|ö)t(ch(en)?)?(?![a-zäöü])\.?/gi,'Leberkäsebrötchen'],
[/br(oe|ö)t(ch(en)?)?(?![a-zäöü])\.?/gi,'Brötchen'],
[/pepp\.\s?-?\s?sal(ami)?(?![a-zäöü])\.?/gi,'Pepperoni-Salami'],
[/\bsalame mo(?![a-zäöü])\.?/gi,'Salame Mozzarella'],
[/^oriental$/gi,'Chipsfrisch Oriental'],
[/\bf(oe|ö)rst(er|ina)?\s*\.?\s*gold\b/gi,'Förstina Gold'],[/\bf(oe|ö)rst(er|ina)?\s*\.?\s*cola\s*mix\b/gi,'Förstina Cola Mix'],[/gl(ue|ü)hwein/gi,'Glühwein'],[/^rb sea blue( edition)?$/gi,'Red Bull Sea Blue Edition'],[/^(red bull |rb )?white edition$/gi,'Red Bull White Edition'],[/^(red bull|rb) winter( edition)?$/gi,'Red Bull Winter Edition'],[/^(red bull |rb )?kirsch sakura( sf| sugarfree)?$/gi,'Red Bull Kirsch Sakura Sugarfree'],[/griess/gi,'Grieß'],[/kaese/gi,'Käse'],[/oel(?![a-zäöü])/gi,'Öl'],[/gewuerz/gi,'Gewürz'],[/wuerst/gi,'Würst'],[/haehnchen/gi,'Hähnchen'],[/huehn/gi,'Hühn'],[/gemuese/gi,'Gemüse'],[/muesli/gi,'Müsli'],[/kraeuter/gi,'Kräuter'],[/nuess/gi,'Nüss'],[/fruecht/gi,'Frücht'],[/suess/gi,'Süß'],[/moehre/gi,'Möhre'],[/aepfel/gi,'Äpfel'],[/kuerbis/gi,'Kürbis'],[/gefluegel/gi,'Geflügel'],[/roest/gi,'Röst']
];
function fixWords(name){
  return WORD_FIXES.reduce((t,[re,full])=>t.replace(re,m=>m[0]===m[0].toLowerCase()&&m[0]!==m[0].toUpperCase()?full.toLowerCase():full),String(name||''));
}
/* Fertiggerichte bleiben Lebensmittel (Rest), egal was drauf oder drin ist */
const ALWAYS_FOOD=/pizza(?![a-zäöü])|ristorante|salat[ -]?(so[sß]|sauce|dressing|s(?![a-zäöü]))|dressing|kartoffel\s*-?salat/i;
const ITEM_RULES=[
[HOT_COUNTER,'restaurant'],
[/gl(ü|ue)hwein/i,'alcohol'],
[/punsch|förstina|\brb\b|sea blue|white edition|sakura|red ?bull/i,'drinks'],
[/yogurette/i,'sweets'],
[/gesch(enk|\.)\s*-?\s*(papier|band|tasche|t[üu]te)/i,'gift'],
[/american\s*sandw/i,'bread'],
[/jogh\w*\.?\s*grie/i,'dairy'],
[/erdn(ü|ue)sse/i,'sweets'],
[/messmer/i,'drinks'],
[/salat[ -]?(fr|so[sß]|sauce|dressing|creme)|dressing/i,'food'],
[/lotto|toto\b|eurojackpot|rubbellos|gl[üu]cksspirale/i,'lotto'],
[/benzin|diesel|super\s*e\s*\d+|super\s*plus|v-?power|ultimate|adblue|kraftstoff|zapfs/i,'fuel'],
[/scheibenw|motor[öo]l|waschanlage|autow[äa]sche|t[üu]v\b|reifen|werkstatt/i,'car'],
[/fischfutter|aquarium|wasseraufbereit/i,'aquarium'],
[/hund|leckerli|dentastix|pedigree|kauknochen|kauartikel/i,'dog'],
[/katze|katzen|whiskas|sheba|vogelfutter|tierfutter|nager/i,'pets'],
[/\bbier\b|pils\b|weizen\b|radler|helles\b|\bwein\b|rotwein|wei(ß|ss)wein|\bsekt\b|prosecco|champagner|vodka|whisk(e)?y|\bgin\b|\brum\b|lik[öo]r|schnaps|spirituos|aperol|cider/i,'alcohol'],
[/pfand|leergut|wasser|sprudel|mineral|cola|fanta|sprite|limo|schorle|saft\b|nektar|eistee|ice tea|energy|red bull|tonic|getr[äa]nk|kaffee|\btee\b|kakao|malz|multivitamin/i,'drinks'],
[/\beis\b|eiscreme|speiseeis|magnum|cornetto|langnese|ben ?& ?jerry|h[äa]agen|sorbet|eis am stiel/i,'icecream'],
[/kuchen|torte|croissant|plunder|teilchen|berliner|krapfen|donut|muffin|brezel|brezn|laugenstange|laugenbrezel|knabberstange|apfeltasche|h[öo]rnchen|schnecke|geb[äa]ck/i,'pastry'],
[/brot\b|br[öo]tchen|baguette|toast|ciabatta|vollkorn|laugen|semmel|kn[äa]cke|zwieback|fladenbrot|weck\b/i,'bread'],
[/schoko|praline|bonbon|gummi|haribo|lakritz|chips|erdnuss|erdn[üu]sse|n[üu]sse|nuss|snack|cracker|popcorn|riegel|snickers|twix|mars\b|milka|ritter|keks|waffel|kaugummi|marzipan|nutella|lebkuchen|spekulatius|stollen|studentenfutter|s[üu][ßs]igkeit/i,'sweets'],
[/fisch|lachs|forelle|thunfisch|hering|garnele|shrimp|scampi|matjes|makrele|kabeljau|seelachs|sardine|krabbe|muschel|tintenfisch|surimi|rollmops/i,'fish'],
[/fleisch|hack|schnitzel|steak|wurst|schinken|salami|h[äa]hnchen|h[üu]hnchen|huhn|\bpute\b|puten|rind|schwein|lamm|speck|gulasch|kotelett|bacon|aufschnitt|mett\b|nuggets|frikadelle|braten|filet|gefl[üu]gel|w[üu]rstchen|lyoner|leberk[äa]se|fleischk[äa]se/i,'meat'],
[/milch|k[äa]se|feta|\bschaf|gouda|edamer|emmentaler|mozzarella|camembert|brie\b|parmesan|frischk[äa]se|quark|joghurt|jogurt|sahne|butter|margarine|\beier\b|\bei\b|skyr|kefir|schmand|cr[èe]me fra[iî]che|mascarpone|ricotta|halloumi|gorgonzola|pudding/i,'dairy'],
[/apfel|[äa]pfel|banane|birne|orange|mandarin|clementin|zitrone|limette|traube|erdbeer|himbeer|heidelbeer|blaubeer|kirsch|pfirsich|nektarin|pflaume|zwetschge|melone|ananas|mango|kiwi|avocado|granatapfel|beeren|obst|papaya|feige|dattel/i,'fruit'],
[/salat|tomate|gurke|paprika|zucchini|m[öo]hre|karotte|kartoffel|zwiebel|knoblauch|lauch|porree|brokkoli|blumenkohl|kohl\b|spinat|pilz|champignon|aubergine|radieschen|rettich|sellerie|spargel|\bmais\b|bohne|erbse|rucola|kopfsalat|gem[üu]se|k[üu]rbis|fenchel|rote bete|ingwer|kr[äa]uter|petersilie|basilikum|schnittlauch|dill\b/i,'veg'],
[/sp[üu]lmittel|geschirrsp|putz|reiniger|waschmittel|weichsp|m[üu]llbeutel|m[üu]llsack|k[üu]chenrolle|k[üu]chent[üu]ch|reinigungsm|toilettenpapier|klopapier|taschent[üu]cher|alufolie|frischhaltefolie|backpapier|gefrierbeutel|schwamm|batterie|gl[üu]hbirne|kerze|entkalker|rohrfrei|papiert[üu]cher|servietten/i,'household'],
[/vitamin|tabletten|ibuprofen|paracetamol|pflaster|hustensaft|nasenspray|aspirin|salbe|medikament/i,'health'],
[/shampoo|zahnp|zahnb|dusch|seife|\bdeo\b|deodorant|rasier|handcreme|k[öo]rperlotion|lotion|haarsp|haarfarbe|tampon|binden|windel|wattepad|mundsp|zahnseide|sonnencreme|parfum|nagel|lippenpflege|abschmink|feuchtt[üu]cher/i,'shopping'],
[/socken|str[üu]mpf|unterhose|t-?shirt|jacke|pullover|schuhe/i,'clothes']
];
function fuelName(n){const m=String(n).match(/(super\s*e\s*\d+|super\s*plus|v-?power(?:\s*diesel)?|ultimate\s*\d*|diesel|adblue)/i);return m?m[1].toLowerCase().replace(/\s+/g,' ').trim().replace(/(^|\s|-)([a-z])/g,(x,a,b)=>a+b.toUpperCase()):n}
const GARBLED=/^(.*?[A-Za-zÄÖÜäöü]{2,}.*?)\s+([0-9gGiIlLoOsS|]{1,3})\s?[.,]\s?([0-9gGiIlLoOsS|)\]]{1,2})\s*(?:EUR|€)?[\s#*A-Z"”'’.,;:)(\]\[|+\-]*$/;
function letterCount(s){return (String(s).match(/[A-Za-zÄÖÜäöüß]/g)||[]).length}
function toTitle(n){if(letterCount(n)>3&&n===n.toUpperCase())return n.toLowerCase().replace(/(^|[\s\-\/])([a-zäöüß])/g,(m,a,b)=>a+b.toUpperCase());return n}
function cleanName(s){return toTitle(String(s).replace(/^\W*(pfand|leergut)\s+\d+[.,]\d{2}.*$/i,'$1').replace(/^[^A-Za-zÄÖÜäöü0-9]+/,'').replace(/^[A-Za-z]?\d{4,}\s+/,'').replace(/\d+\s*[xX*×]\s*$/,'').replace(/^\d{3,}\s+/,'').replace(/\bEUR\b/gi,'').replace(/[\s.:*\-_]+$/,'').replace(/\s+/g,' ').trim())}
function moneyP(p){const r=Math.round(p*100)/100;return Math.abs(r-p)<0.0005?money(p):p.toLocaleString('de-DE',{minimumFractionDigits:3,maximumFractionDigits:3})+'€'}
function num(s){return parseFloat(String(s).replace(/\./g,'').replace(',','.'))}
function qtyInfo(str){
  let m=str.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml)\b\.?\s*[xX*×]\s*(\d{1,3}(?:\.\d{3})*[.,]\d{2,3})\s*(?:€|eur)?\s*(?:\/\s*(kg|g|l|ml))?/i);
  if(m){
    const q=parseFloat(m[1].replace(',','.')),p=num(m[3]),unit=m[2].toLowerCase(),per=(m[4]||'').toLowerCase();
    let total=null;
    if(!per||per===unit)total=(unit==='kg'||unit==='l'||per===unit)?q*p:null;
    else if((unit==='g'&&per==='kg')||(unit==='ml'&&per==='l'))total=q/1000*p;
    const u=per||unit;
    return {index:m.index,length:m[0].length,total,kind:'weight',note:(nm,val)=>m[1]+unit+' à '+moneyP(p)+'/'+u+(val!=null?' = '+money(val):(total!==null?' = '+money(Math.round(total*100)/100):''))};
  }
  const fmtL=v=>(Math.round(v*100)/100).toFixed(2).replace('.',',');
  m=str.match(/(\d{1,3}[.,]\d{2,3})\s*[lL1I|!]?\s+(\d[.,]\d{3})\s*(?:€|EUR|eur)\s*\/(?!\s*[kKmMgG])/);
  if(m){const lit=parseFloat(m[1].replace(',','.')),pr=num(m[2]),prs=m[2].replace('.',',');
    return {index:m.index,length:m[0].length,total:null,kind:'fuel',attach:true,note:(name,val)=>{let l=lit;if(val&&pr>0)l=val/pr;return fmtL(l)+'l à '+prs+'€/l'+(val?' = '+money(val):'')}};}
  m=str.match(/(\d[.,]\d{3})\s*(?:€|EUR|eur)\s*\/(?!\s*[kKmMgG])/);
  if(m){const pr=num(m[1]),prs=m[1].replace('.',',');
    return {index:m.index,length:m[0].length,total:null,kind:'fuel',attach:true,note:(name,val)=>(val&&pr>0?fmtL(val/pr)+'l ':'')+'à '+prs+'€/l'+(val?' = '+money(val):'')};}
  m=str.match(/(\d{1,2})\s*(?:stk\.?|st\.?)?\s*[xX*×]\s*(\d{1,3}(?:\.\d{3})*[.,]\d{2})\s*(?:€|eur)?/i);
  if(m){const n=parseInt(m[1],10),p=num(m[2]);return {index:m.index,length:m[0].length,total:n*p,kind:'count',note:(name,val)=>n===1?'':name+' × '+n+' à '+money(p)+' = '+money(val!=null?val:Math.round(n*p*100)/100)}}
  return null;
}
function guessItemCategory(storeId,name,fullText){
  const shop=storeId?storeById(storeId):null;
  if(storeId==='nordsee'||storeId==='mcdonalds')return 'restaurant';
  if(ALWAYS_FOOD.test(name)&&!(shop&&shop.cat==='restaurant'))return 'food';
  const expIds=new Set(categories.filter(c=>c.type==='expense').map(c=>c.id));
  const sc={};
  wordsOf(name).forEach(w=>{const e=learn.word[w];if(!e)return;const tot=Object.values(e).reduce((a,b)=>a+b,0);for(const k in e)sc[k]=(sc[k]||0)+e[k]/tot});
  const best=Object.entries(sc).sort((a,b)=>b[1]-a[1])[0];
  const rule=ITEM_RULES.find(([re,c])=>re.test(name)&&expIds.has(c));
  if(best&&best[1]>=0.7&&expIds.has(best[0])&&!(best[0]==='food'&&rule)&&!(HOT_COUNTER.test(name)&&['meat','bread','food'].includes(best[0])))return best[0];
  if(storeId==='rewe'&&REWE_COUNTER.test(name))return 'restaurant';
  for(const [re,c] of ITEM_RULES){if(re.test(name)&&expIds.has(c))return c}
  return guessCategory(storeId,fullText,'');
}
/* Tankrabatt als Rechnung: Liter à Rabatt je Liter, nur wenn es zum Rabattbetrag passt */
function fuelDiscount(items,text){
  const m=String(text||'').match(/(\d[.,]\d{2,3})\s*(?:€|EUR)\s*\/\s*Lit/i);if(!m)return;
  const per=num(m[1]);
  items.forEach(it=>{
    const l=(it.note||'').match(/^(\d+,\d{2})l à /),r=(it.note||'').match(/\n([^\n]*Rabatt) (-\d+,\d{2}€)/i);
    if(l&&r&&Math.abs(num(l[1])*per+num(r[2]))<=0.015)it.note=it.note.replace(r[0],'\n'+r[1]+' '+l[1]+'l à '+m[1].replace('.',',')+'€/l = '+r[2]);
  });
}
/* Kleiner Lesefehler: passt ein korrigierter Preis zur Summe UND steht er woanders auf dem Bon? */
function fixDigits(items,total,lines){
  if(total===null||items.length<2)return;
  const diff=Math.round((total-items.reduce((a,i)=>a+i.value,0))*100)/100;
  if(!diff||Math.abs(diff)>0.09)return;
  const all=lines.flatMap(l=>parseAmounts(l).map(a=>a.value));
  const hit=items.filter(i=>all.some(v=>Math.abs(v-i.value-diff)<0.005));
  if(hit.length===1)hit[0].value=Math.round((hit[0].value+diff)*100)/100;
}
/* Nordsee: Pfand 0,25 und das Snack-Menü ohne lesbaren Preis (Rest zur Summe) */
function nordseeMenu(items,total,lines){
  items.forEach(i=>{if(/pfand.*0[,.]25/i.test(i.name)&&Math.abs(i.value-0.25)<=0.03)i.value=0.25});
  const k=lines.findIndex(l=>/^snack\s*me/i.test(l));
  if(k<0||total===null||items.some(i=>/^snack/i.test(i.name)))return;
  const rest=Math.round((total-items.reduce((a,i)=>a+i.value,0))*100)/100;if(rest<=0)return;
  const block=lines.slice(k+1,k+5).join(' '),parts=[[/pommes/i,'Pommes'],[/remoulade/i,'Remoulade'],[/cola/i,'Cola 0,5l']].filter(p=>p[0].test(block)).map(p=>p[1]);
  const at=items.findIndex(i=>/pfand/i.test(i.name));
  items.splice(at<0?items.length:at,0,{name:'Snack-Menü',value:rest,note:parts.join(', ')});
}
function parseReceipt(text){
  const lines=String(text||'').split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim().replace(/^[|!\/\\'‘’`´:;.,\s]+/,'').replace(/[|!\\'‘’`´{};\s]+$/,'').replace(/^[a-z]\s+(?=\S)/,'')).filter(Boolean);
  const STRONG=/\bsumm\b|summe|gesamtbetrag|gesamt|total|zu zahlen|zahlbetrag|endbetrag|bet\s?rag/i,WEAK=/zwischen|mwst|mw\.?st|\bust\b|steuer|netto|brutto|gegeben|r[üu]ckgeld|\bbar\b|\bec\b|karte/i;
  let total=null,totalIdx=-1,totalFound=false;
  for(let i=0;i<lines.length;i++){
    const l=lines[i];if(!(STRONG.test(l)||SUMLIKE.test(l))||WEAK.test(l))continue;
    let a=parseAmounts(l);if(!a.length&&lines[i+1]&&!/\d\s?[.,]\s?\d/.test(l))a=parseAmounts(lines[i+1]);
    if(a.length&&a[a.length-1].value>0){total=a[a.length-1].value;totalIdx=i;totalFound=true;break}
  }
  const items=[];let pending=null,prevPlain=null;
  const addNote=(it,t)=>{it.note=it.note?it.note+'\n'+t:t};
  const empties={sum:0,notes:[]};let emptyOpen=false;
  lines.slice(0,totalIdx>=0?totalIdx:lines.length).forEach(l=>{
    if(/^leerg/i.test(l)){const x=parseAmounts(l).filter(v=>v.value<0).pop();if(x){empties.sum+=Math.round(x.value*100);empties.notes.push({value:x.value,text:'Leergut '+money(x.value)});emptyOpen=true;prevPlain=null;pending=null;return}}
    if(emptyOpen){emptyOpen=false;const m=l.match(/^(\d+)\s*st\w*\.?\s*x\s*(\d+,\d{2})/i),last=empties.notes[empties.notes.length-1];if(m&&Math.abs(Number(m[1])*num(m[2])+last.value)<0.005){last.text='Leergut × '+m[1]+' à '+money(num(m[2]))+' = '+money(last.value);return}}
    if(NOT_ITEM.test(l)||SUMLIKE.test(l)){prevPlain=null;return}
    const a=parseAmounts(l);
    if(!a.length){
      const fq=qtyInfo(l);
      if(fq&&fq.attach){const pv=items[items.length-1];if(pv&&!pv.note){if(pv.value===null)pv.qnote=fq.note;else pv.note=fq.note(pv.name,pv.value)}prevPlain=null;return}
      const gm=l.match(GARBLED);
      if(gm&&totalFound&&letterCount(gm[1])>=2&&!prevPlain){items.push({name:fuelName(cleanName(gm[1])),value:null,note:'',garbled:{i:gm[2],d:gm[3]}});prevPlain=null;return}
      prevPlain=letterCount(l)>=3?cleanName(l):null;return}
    const last=a[a.length-1],clean=last.clean;
    const um=clean.match(/^\s*(\d{1,3}(?:\.\d{3})*[.,]\s?\d{2})\s*(?:€|eur)?\s*\/\s*(stk\.?|st\.?|kg|l)\b/i);
    if(um&&prevPlain){
      const pm=prevPlain.match(/^(\d+(?:[.,]\d+)?)\s*(stk\.?|st\.?|x|kg|g|l)\s+(.+)$/i),unit=num(um[1]);
      let nm=prevPlain,n=null,u='stk';
      if(pm){n=parseFloat(pm[1].replace(',','.'));u=pm[2].toLowerCase();nm=cleanName(pm[3])}
      const val=a.length>=2?Math.round(last.value*100)/100:Math.round((n?n*unit:unit)*100)/100;
      let note='';
      if(n)note=(u.startsWith('st')||u==='x')?n===1?'':nm+' × '+n+' à '+money(unit)+' = '+money(val):pm[1]+u+' à '+money(unit)+'/'+um[2].toLowerCase()+' = '+money(val);
      items.push({name:nm,value:val,note});prevPlain=null;pending=null;return;
    }
    const q=qtyInfo(clean);
    const nameSrc=q?clean.slice(0,q.index):clean.slice(0,last.index),name=cleanName(nameSrc);
    let value=last.value;
    if(q&&last.index>=q.index&&last.index<q.index+q.length&&q.total!==null)value=Math.round(q.total*100)/100;
    if(letterCount(name)<2||(q&&q.attach)){
      if(q){
        if(q.attach&&prevPlain&&prevPlain.length){if(totalFound)items.push({name:fuelName(prevPlain),value:null,note:'',garbled:{i:'',d:''},qnote:q.note})}
        else if(prevPlain&&prevPlain.length){items.push({name:prevPlain,value:a.length>1&&!(last.index>=q.index&&last.index<q.index+q.length)?last.value:Math.round((q.total||last.value)*100)/100,note:q.note(prevPlain)})}
        else{
          const prev=items[items.length-1];
          if(prev&&!prev.note&&(prev.value===null||q.total===null||Math.abs(prev.value-q.total)<=0.06)){if(prev.value===null)prev.qnote=q.note;else prev.note=q.note(prev.name,prev.value)}
          else pending=q;
        }
      }
      prevPlain=null;return;
    }
    const it={name:fuelName(name),value:Math.round(value*100)/100,note:''};
    if(q)it.note=q.note(name,it.value);
    else if(pending&&(pending.total===null||Math.abs(it.value-pending.total)<=0.06)){it.note=pending.note(name,it.value)}
    pending=null;
    if(it.value<0&&items.length&&items[items.length-1].value!==null){const prev=items[items.length-1];prev.value=Math.round((prev.value+it.value)*100)/100;addNote(prev,name+' '+money(it.value));prevPlain=null;return}
    items.push(it);prevPlain=null;
  });
  if(empties.notes.length)items.push({name:'Leergut',value:empties.sum/100,note:empties.notes.map(n=>n.text).join('\n')});
  const gar=items.filter(x=>x.garbled);
  if(gar.length){
    if(total!==null&&gar.length===1){
      const g=gar[0],others=items.filter(x=>x!==g).reduce((a,x)=>a+x.value,0),need=Math.round((total-others)*100)/100,ns=need.toFixed(2),ip=ns.split('.')[0],dp=ns.split('.')[1];
      let ok=need>0&&(g.garbled.i===''||g.garbled.i.length===ip.length);
      if(ok&&g.garbled.i!=='')for(let k=0;k<ip.length;k++){const c=g.garbled.i[k];if(/\d/.test(c)&&c!==ip[k])ok=false}
      if(ok&&g.garbled.d!==''){const dg=g.garbled.d;for(let k=0;k<dg.length&&k<2;k++){const c=dg[k];if(/\d/.test(c)&&c!==dp[k])ok=false}}
      if(ok){g.value=need;delete g.garbled;if(g.qnote){g.note=g.qnote(g.name,g.value);delete g.qnote}}
    }
    for(let k=items.length-1;k>=0;k--)if(items[k].garbled)items.splice(k,1);
  }
  if(total!==null&&items.length>1){
    const sm=Math.round(items.reduce((x,i)=>x+i.value,0)*100)/100;
    if(Math.abs(sm-total)>0.02){for(let k=items.length-1;k>=0;k--){if(Math.abs(items[k].value-total)<0.005&&Math.abs(sm-items[k].value-total)<0.02){items.splice(k,1);break}}}
  }
  fixDigits(items,total,lines);
  if(findStore(lines)==='nordsee')nordseeMenu(items,total,lines);
  const itemsSum=Math.round(items.reduce((s,i)=>s+i.value,0)*100)/100;
  const warnings=[];
  if(total===null){
    if(items.length&&itemsSum>0){total=itemsSum;warnings.push('Die Endsumme wurde nicht erkannt. Der Betrag ist die Summe der erkannten Positionen.')}
    else{const all=lines.filter(l=>!/gegeben|r[üu]ckgeld|\bbar\b|\bec\b|karte/i.test(l)).flatMap(l=>parseAmounts(l).map(x=>x.value));if(all.length){total=Math.max(...all);warnings.push('Die Endsumme wurde nicht eindeutig erkannt. Bitte den Betrag prüfen.')}}
  }else if(items.length&&Math.abs(itemsSum-total)>0.02){
    warnings.push('Die erkannten Positionen ergeben '+money(itemsSum)+', die Endsumme ist '+money(total)+'. Es fehlen oder stimmen evtl. einzelne Positionen.');
  }
  const storeId=findStore(lines);
  const ABBR=[[/\bbanane(?= banderole)/i,'Bananen'],[/\bschb\b\.?/i,'Scheiben'],[/american sandwi\b\.?/i,'American Sandwich'],[/\bjogh\.? grie\.? art\b/i,'Joghurt griechischer Art'],[/erdn(ue|ü)sse 0\.\s?salz/i,'Erdnüsse ohne Salz'],[/messmer himmel\b/i,'Messmer Himmelzauber Tee'],[/butterspekulatiu\b/i,'Butterspekulatius']];
  items.forEach(it=>ABBR.forEach(([re,full])=>{const old=it.name;it.name=old.replace(re,full);if(it.note&&it.name!==old)it.note=it.note.split(old).join(it.name)}));
  items.forEach(it=>{if(/\sfp$/i.test(it.name)){const old=it.name;it.cans=true;it.name=old.replace(/\sfp$/i,'');if(it.note)it.note=it.note.split(old).join(it.name)}});
  items.forEach((it,k)=>{
    it.raw=it.cans?it.name+' Fp':it.name;const n=learn.name&&learn.name[normTok(it.raw)];
    if(n&&(it.cans||!/friendspack/i.test(n))){if(it.note)it.note=it.note.split(it.name).join(n);it.name=n}
    else if(it.cans&&/^coca[ -]?cola$/i.test(it.name)){const p=items[k+1],old=it.name;it.name='Coca Cola Friendspack'+(p&&/^pfand/i.test(p.name)&&p.value===2.5?' 10x0,33l':'');if(it.note)it.note=it.note.split(old).join(it.name)}
  });
  items.forEach(it=>{const old=it.name;it.name=fixWords(old);if(it.note&&it.name!==old)it.note=it.note.split(old).join(it.name)});
  items.forEach(it=>{it.categoryId=guessItemCategory(storeId,it.name,lines.join(' '));if(it.categoryId==='restaurant'&&(HOT_COUNTER.test(it.name)||(storeId==='rewe'&&REWE_COUNTER.test(it.name))))it.note=it.note?it.note+'\nWarme Theke':'Warme Theke'});
  fuelDiscount(items,text);
  const itemsText=items.map(i=>i.name).join(' '),categoryId=guessCategory(storeId,lines.join(' '),itemsText);
  return {itemsSum,totalFound,lines,storeId,unknownStore:storeId?'':unknownStoreName(lines),total,date:findDate(lines),items,categoryId,header:headerTokens(lines),warnings};
}
/* RECEIPT-END */

const CAT_GROUPS=[
{name:'Lebensmittel',icon:'🛒',color:'#e6a817'},
{name:'Freizeit & Genuss',icon:'🎉',color:'#9b69cf'},
{name:'Auto & Mobilität',icon:'🚗',color:'#4a5568'},
{name:'Wohnen & Haushalt',icon:'🏠',color:'#4386d9'},
{name:'Gesundheit & Pflege',icon:'💊',color:'#3fa06a'},
{name:'Familie',icon:'👨‍👩‍👧',color:'#e58a42'},
{name:'Tiere',icon:'🐾',color:'#9a7b5b'},
{name:'Kleidung & Technik',icon:'👕',color:'#e0709f'},
{name:'Verträge & Finanzen',icon:'🧾',color:'#7c8798'},
{name:'Sonstiges',icon:'📦',color:'#a0a0a0'}
];
const CAT_TABLE=[
['fruit','Obst','🍎','Lebensmittel'],
['veg','Gemüse & Salat','🥬','Lebensmittel'],
['meat','Fleisch & Wurst','🥩','Lebensmittel'],
['fish','Fisch','🐟','Lebensmittel'],
['dairy','Milch, Käse & Eier','🧀','Lebensmittel'],
['bread','Brot & Brötchen','🍞','Lebensmittel'],
['pastry','Gebäck & Kuchen','🥐','Lebensmittel'],
['icecream','Eis','🍦','Lebensmittel'],
['sweets','Süßes & Snacks','🍫','Lebensmittel'],
['drinks','Getränke','🥤','Lebensmittel'],
['alcohol','Alkohol','🍺','Lebensmittel'],
['food','Lebensmittel (Rest)','🛒','Lebensmittel'],
['restaurant','Auswärts essen & Trinken','🍽️','Freizeit & Genuss'],
['leisure','Unterhaltung','🎬','Freizeit & Genuss'],
['events','Ausflug & Veranstaltung','🎟️','Freizeit & Genuss'],
['sport','Sport & Hobby','⚽','Freizeit & Genuss'],
['travel','Urlaub & Reisen','✈️','Freizeit & Genuss'],
['lotto','Lotto','🍀','Freizeit & Genuss'],
['fuel','Kraftstoff & Laden','⛽','Auto & Mobilität'],
['car','Auto (Werkstatt, Wäsche, TÜV)','🚗','Auto & Mobilität'],
['transit','Bus, Bahn & Parken','🚆','Auto & Mobilität'],
['home','Wohnen (Miete, Kredit)','🏠','Wohnen & Haushalt'],
['utilities','Nebenkosten & Energie','💡','Wohnen & Haushalt'],
['house','Haus & Garten','🛠️','Wohnen & Haushalt'],
['household','Haushaltsbedarf','🧽','Wohnen & Haushalt'],
['health','Gesundheit','💊','Gesundheit & Pflege'],
['shopping','Körperpflege & Drogerie','🧴','Gesundheit & Pflege'],
['hair','Friseur & Kosmetik','💇','Gesundheit & Pflege'],
['kids','Kinder','🧒','Familie'],
['pocket','Taschengeld','🪙','Familie'],
['school','Ausbildung & Schule','🎓','Familie'],
['gift','Geschenk','🎁','Familie'],
['donation','Spenden','❤️','Familie'],
['dog','Hund','🐕','Tiere'],
['aquarium','Aquarium','🐠','Tiere'],
['pets','Tiere (Sonstiges)','🐾','Tiere'],
['clothes','Bekleidung','👕','Kleidung & Technik'],
['electronics','Elektronik & Technik','📱','Kleidung & Technik'],
['phone','Telefon & Internet','📞','Verträge & Finanzen'],
['insurance','Versicherungen','🛡️','Verträge & Finanzen'],
['fees','Gebühren & Steuern','🏛️','Verträge & Finanzen'],
['bills','Verträge & Rechnungen','🧾','Verträge & Finanzen'],
['other-exp','Sonstiges','📦','Sonstiges']
];
function hexToHsl(hex){const h=hex.replace('#',''),n=parseInt(h,16),r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let hh=0,s=0;if(mx!==mn){const d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);hh=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;hh*=60}return [hh,s,l]}
function hslToHex(h,s,l){const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;let r=0,g=0,b=0;if(h<60){r=c;g=x}else if(h<120){r=x;g=c}else if(h<180){g=c;b=x}else if(h<240){g=x;b=c}else if(h<300){r=x;b=c}else{r=c;b=x}const f=v=>Math.round((v+m)*255).toString(16).padStart(2,'0');return '#'+f(r)+f(g)+f(b)}
function shadeColor(hex,i,n){const t=hexToHsl(hex),dh=(i-(n-1)/2)*3.5,dl=((i%3)-1)*0.09;return hslToHex((t[0]+dh+360)%360,t[1],Math.max(0.3,Math.min(0.72,t[2]+dl)))}
const DEFAULT_CATEGORIES=(()=>{
  const out=[];
  CAT_GROUPS.forEach(g=>{const m=CAT_TABLE.filter(t=>t[3]===g.name);m.forEach((t,i)=>out.push({id:t[0],name:t[1],type:'expense',icon:t[2],color:shadeColor(g.color,i,m.length),group:g.name}))});
  [['salary','Gehalt','💶','#16865b'],['benefit','Kindergeld / Zuschuss','👨‍👩‍👧','#55a879'],['side','Nebenverdienst','💼','#398fbd'],['other-inc','Sonstige Einnahmen','💰','#36a7a0']].forEach(t=>out.push({id:t[0],name:t[1],type:'income',icon:t[2],color:t[3],group:'Einnahmen'}));
  return out;
})();

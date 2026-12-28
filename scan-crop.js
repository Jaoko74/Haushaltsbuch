/* Zuschnitt: vier Ecken auf den Zettel ziehen, dann gerade rücken. null = abgebrochen */
function solveLinear(A,b){const n=b.length;for(let i=0;i<n;i++){let m=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;[A[i],A[m]]=[A[m],A[i]];[b[i],b[m]]=[b[m],b[i]];for(let r=0;r<n;r++){if(r===i)continue;const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}return b.map((v,i)=>v/A[i][i])}
function warpImage(img,pts){ // pts: oben links, oben rechts, unten rechts, unten links (0..1)
  const sc=Math.min(1,2800/Math.max(img.naturalWidth,img.naturalHeight)),sw=Math.round(img.naturalWidth*sc),sh=Math.round(img.naturalHeight*sc);
  const s=document.createElement('canvas');s.width=sw;s.height=sh;s.getContext('2d').drawImage(img,0,0,sw,sh);
  const sd=s.getContext('2d').getImageData(0,0,sw,sh).data,p=pts.map(q=>[q[0]*(sw-1),q[1]*(sh-1)]),len=(a,b)=>Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1]);
  let w=Math.max(len(0,1),len(3,2)),h=Math.max(len(0,3),len(1,2));const f=Math.min(1,1800/w,4500/h);w=Math.max(20,Math.round(w*f));h=Math.max(20,Math.round(h*f));
  const A=[],b=[];[[0,0],[w,0],[w,h],[0,h]].forEach(([x,y],i)=>{const [u,v]=p[i];A.push([x,y,1,0,0,0,-x*u,-y*u],[0,0,0,x,y,1,-x*v,-y*v]);b.push(u,v)});
  const m=solveLinear(A,b),o=document.createElement('canvas');o.width=w;o.height=h;const cx=o.getContext('2d'),id=cx.createImageData(w,h),d=id.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const z=m[6]*x+m[7]*y+1,u=Math.max(0,Math.min(sw-1.001,(m[0]*x+m[1]*y+m[2])/z)),v=Math.max(0,Math.min(sh-1.001,(m[3]*x+m[4]*y+m[5])/z));
    const x0=u|0,y0=v|0,dx=u-x0,dy=v-y0,i=(y0*sw+x0)*4,j=i+sw*4,k=(y*w+x)*4;
    for(let c=0;c<3;c++)d[k+c]=(sd[i+c]*(1-dx)+sd[i+4+c]*dx)*(1-dy)+(sd[j+c]*(1-dx)+sd[j+4+c]*dx)*dy;
    d[k+3]=255;
  }
  cx.putImageData(id,0,0);return o;
}
function cropImage(file){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('image'))};
    img.onload=()=>{
      const ov=document.createElement('div');ov.className='cropover';
      ov.innerHTML='<div class="crophint">Ziehe die vier Punkte auf die Ecken des Zettels.</div><div class="cropstage"><div class="cropbox"><svg viewBox="0 0 1 1" preserveAspectRatio="none"><polygon/></svg></div></div><div class="cropbtns"><button class="primary" data-a="ok">Zuschneiden</button><button class="secondary" data-a="full">Ganzes Foto</button><button class="secondary" data-a="no">Abbrechen</button></div>';
      document.body.append(ov);
      const stage=ov.querySelector('.cropstage'),box=ov.querySelector('.cropbox'),poly=ov.querySelector('polygon');box.prepend(img);
      const k=Math.min((stage.clientWidth-40)/img.naturalWidth,(stage.clientHeight-40)/img.naturalHeight);
      box.style.width=img.naturalWidth*k+'px';box.style.height=img.naturalHeight*k+'px';
      let x0=.08,y0=.08,x1=.92,y1=.92;
      try{const q=findPaper(img);if(q){x0=q.x0/q.gw;y0=q.y0/q.gh;x1=q.x1/q.gw;y1=q.y1/q.gh}}catch(e){}
      const pts=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],clamp=v=>Math.max(0,Math.min(1,v));
      const handles=pts.map((_,i)=>{const h=document.createElement('div');h.className='crophandle';box.append(h);
        h.onpointerdown=e=>{e.preventDefault();h.setPointerCapture(e.pointerId)};
        h.onpointermove=e=>{if(!h.hasPointerCapture(e.pointerId))return;const r=box.getBoundingClientRect();pts[i]=[clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)];draw()};
        return h});
      function draw(){poly.setAttribute('points',pts.map(p=>p.join(',')).join(' '));handles.forEach((h,i)=>{h.style.left=pts[i][0]*100+'%';h.style.top=pts[i][1]*100+'%'})}
      draw();
      const done=v=>{ov.remove();URL.revokeObjectURL(url);res(v)};
      ov.querySelector('[data-a=no]').onclick=()=>done(null);
      ov.querySelector('[data-a=full]').onclick=()=>done(file);
      ov.querySelector('[data-a=ok]').onclick=()=>{ov.querySelector('.crophint').textContent='Bild wird gerade gerückt …';
        setTimeout(()=>{try{warpImage(img,pts).toBlob(b=>{if(!b){done(file);return}b.noCut=true;done(b)},'image/png')}catch(e){done(file)}},50)};
    };
    img.src=url;
  });
}

function otsuThreshold(hist,total){
  let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
  let sumB=0,wB=0,max=-1,thr=127;
  for(let t=0;t<256;t++){wB+=hist[t];if(!wB)continue;const wF=total-wB;if(!wF)break;sumB+=t*hist[t];const mB=sumB/wB,mF=(sum-sumB)/wF,v=wB*wF*(mB-mF)*(mB-mF);if(v>max){max=v;thr=t}}
  return thr;
}
function findPaper(img){
  const long=Math.max(img.naturalWidth,img.naturalHeight),sc=400/long,gw=Math.max(8,Math.round(img.naturalWidth*sc)),gh=Math.max(8,Math.round(img.naturalHeight*sc));
  const c=document.createElement('canvas');c.width=gw;c.height=gh;const cx=c.getContext('2d');cx.drawImage(img,0,0,gw,gh);
  const d=cx.getImageData(0,0,gw,gh).data,n=gw*gh,g=new Float32Array(n),b=new Uint8Array(n);
  for(let i=0;i<n;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let a=0,k=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<gw&&Y<gh){a+=g[Y*gw+X];k++}}b[y*gw+x]=Math.round(a/k)}
  const hist=new Uint32Array(256);for(let i=0;i<n;i++)hist[b[i]]++;
  const t1=otsuThreshold(hist,n),h2=new Uint32Array(256);let n2=0;for(let i=0;i<n;i++)if(b[i]>t1){h2[b[i]]++;n2++}
  const t2=n2>50?otsuThreshold(h2,n2):t1;
  const lab=new Int32Array(n),stack=[];let best=0,bestId=0,id=0;
  for(let i=0;i<n;i++){
    if(b[i]<=t2||lab[i])continue;id++;let cnt=0;stack.push(i);lab[i]=id;
    while(stack.length){const p=stack.pop();cnt++;const px=p%gw,py=(p/gw)|0;
      if(px>0&&b[p-1]>t2&&!lab[p-1]){lab[p-1]=id;stack.push(p-1)}
      if(px<gw-1&&b[p+1]>t2&&!lab[p+1]){lab[p+1]=id;stack.push(p+1)}
      if(py>0&&b[p-gw]>t2&&!lab[p-gw]){lab[p-gw]=id;stack.push(p-gw)}
      if(py<gh-1&&b[p+gw]>t2&&!lab[p+gw]){lab[p+gw]=id;stack.push(p+gw)}}
    if(cnt>best){best=cnt;bestId=id}
  }
  if(!bestId)return null;
  let mask=new Uint8Array(n);for(let i=0;i<n;i++)mask[i]=lab[i]===bestId?1:0;
  // Löcher (dunkler Text im Beleg) füllen: alles, was vom Rand aus nicht erreichbar ist
  const out=new Uint8Array(n);
  for(let x=0;x<gw;x++){[x,(gh-1)*gw+x].forEach(p=>{if(!mask[p]&&!out[p]){out[p]=1;stack.push(p)}})}
  for(let y=0;y<gh;y++){[y*gw,y*gw+gw-1].forEach(p=>{if(!mask[p]&&!out[p]){out[p]=1;stack.push(p)}})}
  while(stack.length){const p=stack.pop(),px=p%gw,py=(p/gw)|0;
    [[px-1,py],[px+1,py],[px,py-1],[px,py+1]].forEach(([X,Y])=>{if(X<0||Y<0||X>=gw||Y>=gh)return;const q=Y*gw+X;if(!mask[q]&&!out[q]){out[q]=1;stack.push(q)}})}
  for(let i=0;i<n;i++)if(!out[i])mask[i]=1;
  // leicht vergrößern, damit der Rand des Belegs nicht angeschnitten wird
  const dil=new Uint8Array(n);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){if(!mask[y*gw+x])continue;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<gw&&Y<gh)dil[Y*gw+X]=1}}
  let x0=gw,y0=gh,x1=0,y1=0,area=0;
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(dil[y*gw+x]){area++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const frac=area/n;if(frac<0.04||frac>0.9)return null;
  return {mask:dil,gw,gh,x0,y0,x1:x1+1,y1:y1+1};
}
function estimateSkew(c){
  const sc=Math.min(1,600/c.width),w=Math.max(1,Math.round(c.width*sc)),h=Math.max(1,Math.round(c.height*sc));
  const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d');x.imageSmoothingEnabled=true;x.drawImage(c,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,xs=[],ys=[];
  for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++)if(d[(y*w+xx)*4]<110){xs.push(xx);ys.push(y)}
  if(xs.length<500)return 0;
  const off=Math.ceil(w*0.1)+2,size=h+2*off;
  const score=a=>{const tn=Math.tan(a*Math.PI/180),cnt=new Float64Array(size);
    for(let i=0;i<xs.length;i++){const k=Math.round(ys[i]-xs[i]*tn)+off;if(k>=0&&k<size)cnt[k]++}
    let sum=0;for(let i=0;i<size;i++)sum+=cnt[i]*cnt[i];return sum};
  let best=0,bs=-1;
  for(let a=-5;a<=5.001;a+=0.5){const v=score(a);if(v>bs){bs=v;best=a}}
  const c0=best;for(let a=c0-0.5;a<=c0+0.501;a+=0.1){const v=score(a);if(v>bs){bs=v;best=a}}
  return best;
}
function prepareImage(file,noCut){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      try{
        const W0=img.naturalWidth,H0=img.naturalHeight,paper=noCut?null:findPaper(img);
        let sx=0,sy=0,sw=W0,sh=H0;
        if(paper){sx=Math.floor(paper.x0/paper.gw*W0);sy=Math.floor(paper.y0/paper.gh*H0);sw=Math.min(W0-sx,Math.ceil((paper.x1-paper.x0)/paper.gw*W0));sh=Math.min(H0-sy,Math.ceil((paper.y1-paper.y0)/paper.gh*H0))}
        let scale=Math.min(3,Math.max(0.4,1500/sw));while(sw*sh*scale*scale>12e6)scale*=.9;
        const ow=Math.max(1,Math.round(sw*scale)),oh=Math.max(1,Math.round(sh*scale));
        const c=document.createElement('canvas');c.width=ow;c.height=oh;const ctx=c.getContext('2d');
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,sx,sy,sw,sh,0,0,ow,oh);
        const id=ctx.getImageData(0,0,ow,oh),d=id.data,hist=new Uint32Array(256),forced=new Uint8Array(ow*oh);
        let gxs=null,gys=null;
        if(paper){gxs=new Int32Array(ow);gys=new Int32Array(oh);
          for(let x=0;x<ow;x++)gxs[x]=Math.min(paper.gw-1,Math.floor((sx+x/scale)/W0*paper.gw));
          for(let y=0;y<oh;y++)gys[y]=Math.min(paper.gh-1,Math.floor((sy+y/scale)/H0*paper.gh))}
        let count=0;
        for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
          const i=y*ow+x,o=i*4;
          if(paper&&!paper.mask[gys[y]*paper.gw+gxs[x]]){forced[i]=1;d[o]=d[o+1]=d[o+2]=255;continue}
          const g=Math.round(.299*d[o]+.587*d[o+1]+.114*d[o+2]);d[o]=d[o+1]=d[o+2]=g;hist[g]++;count++;
        }
        let acc=0,lo=0,hi=255;
        for(let v=0;v<256;v++){acc+=hist[v];if(acc>=count*.02){lo=v;break}}
        acc=0;for(let v=255;v>=0;v--){acc+=hist[v];if(acc>=count*.15){hi=v;break}}
        if(hi-lo<20){lo=0;hi=255}
        const k=255/(hi-lo);
        for(let i=0;i<ow*oh;i++){if(forced[i])continue;const o=i*4,v=Math.max(0,Math.min(255,(d[o]-lo)*k));d[o]=d[o+1]=d[o+2]=v}
        ctx.putImageData(id,0,0);
        let outC=c,skew=0;
        try{skew=estimateSkew(c)}catch(e){skew=0}
        if(Math.abs(skew)>=0.3){
          const r=document.createElement('canvas');r.width=ow;r.height=oh;const rc=r.getContext('2d');
          rc.fillStyle='#fff';rc.fillRect(0,0,ow,oh);rc.imageSmoothingEnabled=true;rc.imageSmoothingQuality='high';
          rc.translate(ow/2,oh/2);rc.rotate(-skew*Math.PI/180);rc.drawImage(c,-ow/2,-oh/2);outC=r;
        }
        outC.paperCut=!!paper;outC.skew=skew;URL.revokeObjectURL(url);res(outC);
      }catch(e){URL.revokeObjectURL(url);rej(e)}
    };
    img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('image'))};
    img.src=url;
  });
}

/* PDF-Scans (z. B. aus Notizen oder Dateien): Seiten untereinander zu einem Bild machen */
const PDFJS_BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
function isPdf(file){return file.type==='application/pdf'||/\.pdf$/i.test(file.name||'')}
function loadPdfJs(){
  if(window.pdfjsLib)return Promise.resolve();
  return new Promise((res,rej)=>{const s=document.createElement('script');s.src=PDFJS_BASE+'pdf.min.js';s.onload=res;s.onerror=()=>rej(new Error('offline'));document.head.append(s)});
}
async function pdfToImage(file){
  await loadPdfJs();
  pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_BASE+'pdf.worker.min.js';
  let pdf;try{pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise}catch(e){throw new Error('image')}
  const pages=[];
  for(let n=1;n<=Math.min(pdf.numPages,3);n++){
    const page=await pdf.getPage(n),base=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(1600/base.width,6000/base.height)});
    const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
    await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;pages.push(c);
  }
  const out=document.createElement('canvas');out.width=Math.max(...pages.map(c=>c.width));out.height=pages.reduce((a,c)=>a+c.height,0);
  const x=out.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,out.width,out.height);
  let y=0;pages.forEach(c=>{x.drawImage(c,0,y);y+=c.height});
  return new Promise((res,rej)=>out.toBlob(b=>{if(!b)return rej(new Error('image'));b.noCut=true;res(b)},'image/png'));
}

'use strict';
const HERE=typeof LOCAL!=='undefined'?LOCAL:null; // set when map data ships with the page
/* ---------- Helpers ---------- */
const $=s=>document.querySelector(s);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k.filter(x=>x!=null));return e};
const svg=(box,inner,cls)=>{const t=document.createElement('template');t.innerHTML=`<svg class="${cls}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg>`;return t.content.firstChild}; // only ever our own art
const icon=n=>svg('0 0 24 24',ART.icons[n]||ART.icons.pin,'i');
const art=n=>svg('0 0 160 100',ART.scenes[n]||ART.curses[n]||'','art');
const btn=(t,f,c='',i)=>el('button',{type:'button',onclick:f,className:c},i?icon(i):null,t);
const ibtn=(i,label,f)=>{const b=el('button',{type:'button',onclick:f,title:label},icon(i));b.setAttribute('aria-label',label);return b};
const P=(t,c='')=>el('p',{textContent:t,className:c});
document.querySelectorAll('[data-i]').forEach(e=>e.prepend(icon(e.dataset.i)));
$('#mark').append(svg('0 0 48 48',ART.logo,''));
let tap={t:0},swap=0;const hush=()=>swap=performance.now();addEventListener('click',e=>{const again=e.detail>0&&e.timeStamp-tap.t<400&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<30&&swap>=tap.t;tap={t:e.timeStamp,x:e.clientX,y:e.clientY};if(again){e.stopPropagation();e.preventDefault()}},true);
let tt;function toast(m,label,f){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,Math.max(3200,m.length*70))}
function modal(...k){const d=$('#dlg');d.className='';d.replaceChildren(...k);if(!d.open)d.showModal();return d}
$('#dlg').onclick=e=>{if(e.target===$('#dlg'))$('#dlg').close()};
function ask(title,text,yes,input){return new Promise(res=>{let v=null;const d=$('#dlg');
  const i=input&&el('input',{type:input.type||'text',inputMode:input.mode||'text',step:'any',placeholder:input.hint||''});if(i)i.setAttribute('aria-label',title);
  const f=el('form',{className:'box',onsubmit:e=>{e.preventDefault();v=i?i.value.trim():true;d.close()}},el('h2',{textContent:title}),text?P(text,'mut'):null,i,el('div',{className:'row'},btn('Cancel',()=>d.close()),el('button',{className:'pri',textContent:yes})));
  d.onclose=()=>{d.onclose=null;res(v)};modal(f);if(i)i.focus()})}

/* ---------- Geometry on unit vectors: a bigger dot product means closer ---------- */
const KM=1.609344,R=6371.0088/KM,rad=Math.PI/180;
const vec=([la,ln])=>{const c=Math.cos(la*rad);return[c*Math.cos(ln*rad),c*Math.sin(ln*rad),Math.sin(la*rad)]};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
const ang=(a,b)=>Math.atan2(Math.hypot(...cross(a,b)),dot(a,b));
const miles=(p,q)=>R*ang(vec(p),vec(q));
const best=(p,vs)=>{let m=-2;for(let i=0;i<vs.length;i++){const v=vs[i],d=p[0]*v[0]+p[1]*v[1]+p[2]*v[2];if(d>m)m=d}return m};
const nearest=(p,vs)=>{let m=-2,k=-1;vs.forEach((v,i)=>{const d=dot(p,v);if(d>m){m=d;k=i}});return k};
function segs(lines){const o=[];for(const pts of lines){const v=pts.map(vec);for(let i=1;i<v.length;i++){const a=v[i-1],b=v[i],n=cross(a,b),l=Math.hypot(...n);if(l<1e-12)continue;const u=n.map(x=>x/l);o.push([a,b,u,cross(u,a),cross(b,u)])}}return o}
function bestSeg(p,ss){let m=-2;for(const[a,b,u,x,y]of ss){let d;if(dot(p,x)>=0&&dot(p,y)>=0){const s=dot(p,u);d=Math.sqrt(1-s*s)}else d=Math.max(dot(p,a),dot(p,b));if(d>m)m=d}return m}
function inside(la,ln,rings){let r=false;const f=rings.find(x=>x.length);if(f)ln+=360*Math.round((f[0][1]-ln)/360);for(const pts of rings)for(let i=0,j=pts.length-1;i<pts.length;j=i++){const[a,b]=pts[i],[c,d]=pts[j];if((a>la)!==(c>la)&&ln<(d-b)*(la-a)/(c-a)+b)r=!r}return r}
// The places that actually share an edge with place k. Bisectors are straight lines in a gnomonic projection centred on k.
function neighbours(k,vs){
  const me=vs[k],e=unit(Math.abs(me[2])<.9?cross([0,0,1],me):cross([1,0,0],me)),n=cross(me,e),L=20;
  let poly=[[-L,-L,-1],[L,-L,-1],[L,L,-1],[-L,L,-1]]; // x,y,index of the edge that starts here
  const order=vs.map((_,i)=>i).filter(i=>i!==k&&dot(vs[i],me)<1-1e-15).sort((i,j)=>dot(vs[j],me)-dot(vs[i],me));
  for(const i of order){
    const w=[me[0]-vs[i][0],me[1]-vs[i][1],me[2]-vs[i][2]],A=dot(w,e),B=dot(w,n),C=dot(w,me),f=p=>A*p[0]+B*p[1]+C;
    if(poly.every(p=>f(p)>=0))continue;
    const out=[];
    poly.forEach((p,x)=>{const q=poly[(x+1)%poly.length],a=f(p),b=f(q),t=a/(a-b),at=()=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
      if(a>=0){out.push(p);if(b<0)out.push([...at(),i])}else if(b>=0)out.push([...at(),p[2]])});
    poly=out;if(!poly.length)break;
  }
  return[...new Set(poly.map(p=>p[2]))].filter(i=>i>=0);
}
function simplify(pts,tol){ // Douglas-Peucker, tolerance in degrees of latitude
  if(pts.length<3)return pts;const cx=Math.cos(pts[0][0]*rad),keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){const[a,b]=st.pop(),[y1,x1]=pts[a],[y2,x2]=pts[b],dx=(x2-x1)*cx,dy=y2-y1,l=dx*dx+dy*dy;let m=0,k=0;
    for(let i=a+1;i<b;i++){const px=(pts[i][1]-x1)*cx,py=pts[i][0]-y1,t=l?Math.max(0,Math.min(1,(px*dx+py*dy)/l)):0,d=Math.hypot(px-t*dx,py-t*dy);if(d>m){m=d;k=i}}
    if(m>tol){keep[k]=1;st.push([a,k],[k,b])}}
  return pts.filter((_,i)=>keep[i]);
}

/* ---------- State ---------- */
const KEY='hideseek-map';
let S={size:'M',unit:'mi',clues:[],asked:[],style:'auto'},tab='ask',cat=null,act=null,query='',deck='all',stations=null;
const isPt=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=540;
const flat=c=>[...(c.pts||[]),...(c.rings||[]).flat(),...(c.lines||[]).flat()];
function pack(pts){let o='',a=0,b=0;const w=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){o+=String.fromCharCode((32|v&31)+63);v>>=5}o+=String.fromCharCode(v+63)};for(const p of pts){const x=Math.round(p[0]*1e5),y=Math.round(p[1]*1e5);w(x-a);w(y-b);a=x;b=y}return o}
function unpack(s){if(typeof s!=='string')return s;const o=[];let i=0,a=0,b=0;const r=()=>{let v=0,h=0,c;do{c=s.charCodeAt(i++)-63;if(!(c>=0))throw Error('bad');v|=(c&31)<<h;h+=5}while(c>=32);return v&1?~(v>>1):v>>1};while(i<s.length){a+=r();b+=r();o.push([a/1e5,b/1e5])}return o}
function clean(o){ // saved maps and shared links are untrusted input
  const need={radar:c=>isPt(c.a)&&c.r>0,thermo:c=>isPt(c.a)&&isPt(c.b),match:c=>isPt(c.a)&&c.pts.length>0,measure:c=>isPt(c.a)&&c.pts.length>0,
    line:c=>isPt(c.a)&&c.lines.some(l=>l.length>1),area:c=>c.rings.some(l=>l.length>2),tent:c=>isPt(c.a)&&c.r>0&&(c.pick===-1||!!(c.pts&&c.pts[c.pick])),pin:c=>isPt(c.a)&&c.r>=0,stations:c=>c.pts.length>0&&c.r>0};
  const clues=[];
  for(const x of Array.isArray(o.clues)?o.clues:[])try{
    const c={t:x.t,yes:!!x.yes,off:!!x.off,label:String(x.label||'').slice(0,120),cat:String(x.cat||'').slice(0,20),name:String(x.name||'').slice(0,120),key:String(x.key||'').slice(0,80)};
    for(const k of['a','b'])if(x[k])c[k]=x[k];if(Number.isFinite(x.r))c.r=x.r;if(Number.isInteger(x.pick))c.pick=x.pick;
    if(x.pts&&!['area','line'].includes(x.t))c.pts=unpack(x.pts);
    if(x.t==='area')c.rings=(x.rings||[x.pts]).map(unpack);if(x.t==='line')c.lines=(x.lines||[x.pts]).map(unpack);
    if(Object.hasOwn(need,c.t)&&flat(c).every(isPt)&&need[c.t](c))clues.push(c);
  }catch{}
  return{size:['S','M','L'].includes(o.size)?o.size:'M',unit:o.unit==='km'?'km':'mi',clues,asked:(Array.isArray(o.asked)?o.asked:[]).map(String).slice(0,300),
    style:Object.hasOwn(STYLES,o.style)?o.style:'auto',view:Array.isArray(o.view)&&isPt(o.view.slice(0,2))&&Number.isFinite(o.view[2])?o.view.slice(0,3):null};
}
const STYLES=HERE?{auto:'Automatic',bright:'Colourful',dark:'Dark'}:{auto:'Automatic',bright:'Colourful',positron:'Light',dark:'Dark',raster:'Classic'};
try{const o=JSON.parse(localStorage.getItem(KEY));if(o)S=clean(o)}catch{}
const hist=[];const snapS=()=>JSON.stringify([S.clues,S.asked]);let last=snapS();
let prefs='';function save(){const now=snapS(),pf=S.size+S.unit+S.style;if(now!==last||(prefs&&pf!==prefs))HERE&&HERE.touch&&HERE.touch();prefs=pf;if(now!==last){hist.push(last);if(hist.length>40)hist.shift();last=now}try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}}
const FR={.25:'¼',.5:'½'},num=x=>FR[x]||+x.toFixed(x<10?1:0);
const dist=mi=>S.unit==='mi'?num(mi)+' mi':mi*KM<1?Math.round(mi*KM*100)*10+' m':num(mi*KM)+' km';
const near=mi=>S.unit==='mi'&&mi<.1?Math.round(mi*528)*10+' ft':S.unit==='mi'?+mi.toFixed(mi<10?2:0)+' mi':dist(mi);
const playArea=()=>S.clues.find(c=>c.label==='Play area'&&c.yes&&!c.off);

/* ---------- What each clue rules out ---------- */
// Exact test: f(vector,lat,lng) is true when the hider can NOT be there
function ruleOut(c){
  const y=c.yes,a=c.a&&vec(c.a),vs=c.pts&&c.pts.map(vec),cr=c.r&&Math.cos(c.r/R);
  switch(c.t){
    case'radar':return p=>(dot(p,a)>=cr)!==y;
    case'thermo':{const b=vec(c.b),n=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];return p=>(dot(p,n)>0)!==y}
    case'match':{const k=nearest(a,vs),me=vs[k],rest=neighbours(k,vs).map(i=>vs[i]);return p=>{const d=dot(p,me);return(d>0&&d>=best(p,rest))!==y||(!rest.length&&!y)}}
    case'measure':{const s=best(a,vs);return p=>(best(p,vs)>s)!==y}
    case'line':{const ss=segs(c.lines),s=bestSeg(a,ss);return p=>(bestSeg(p,ss)>s)!==y}
    case'area':return(p,la,ln)=>inside(la,ln,c.rings)!==y;
    case'stations':return y?p=>best(p,vs)<cr:null;
    case'tent':{if(c.pick<0)return p=>dot(p,a)>=cr;const inn=vs.filter((v,i)=>i===c.pick||dot(v,a)>=cr),me=vs[c.pick],k=inn.indexOf(me),rest=neighbours(k,inn).map(i=>inn[i]);
      return p=>{const d=dot(p,me);return dot(p,a)<cr||d<best(p,rest)}}
  }
  return null;
}

/* ---------- Map ---------- */
const map=L.map('map',{zoomControl:false,worldCopyJump:true,minZoom:HERE?9:3,maxZoom:19,attributionControl:false,...(HERE?{maxBounds:L.latLngBounds(HERE.BOX).pad(.12),maxBoundsViscosity:.8}:{})}).setView(S.view?S.view.slice(0,2):HERE?[37.76,-122.36]:[40.73,-73.97],S.view?S.view[2]:11);
let credit=null;
const OSM='© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
let base=null,baseKind='',watch;
const darkMode=matchMedia('(prefers-color-scheme:dark)');const themeAttr=()=>document.documentElement.dataset.theme,isDark=()=>themeAttr()?themeAttr()==='dark':darkMode.matches;
function setBase(kind=S.style){
  if(kind==='auto')kind=isDark()?'dark':'bright';
  if(kind===baseKind)return;
  if(base)base.remove();if(credit)credit.remove();credit=L.control.attribution({prefix:false,position:'bottomright'}).addTo(map);clearTimeout(watch);baseKind=kind;$('#offline').hidden=true;$('#map').classList.toggle('dk',kind==='dark');
  if(kind!=='raster'){
    try{
      const glc=document.createElement('canvas');if(!(window.maplibregl&&(glc.getContext('webgl2')||glc.getContext('webgl'))))throw 0;
      let ok=false;const b=L.maplibreGL({style:HERE?HERE.style(kind):'https://tiles.openfreemap.org/styles/'+kind,attribution:'<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> '+OSM});
      base=b.addTo(map);const gl=b.getMaplibreMap(),fall=()=>{if(!ok&&base===b){ok=true;setBase('raster')}};
      gl.on('sourcedata',e=>{if(e.tile&&!ok){ok=true;clearTimeout(watch)}});
      gl.on('error',()=>{if(!gl.isStyleLoaded())fall()});
      gl.on('webglcontextlost',()=>{if(base===b){ok=true;setBase('raster')}});
      gl.on('styleimagemissing',e=>{if(!gl.hasImage(e.id))gl.addImage(e.id,{width:1,height:1,data:new Uint8Array(4)})});
      watch=setTimeout(fall,HERE?25000:9000);return;
    }catch{if(base)try{base.remove()}catch{}baseKind='raster'}
  }
  if(HERE){base=null;$('#offline').hidden=false;return}
  let good=0,bad=0;const b=base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:OSM}).addTo(map);
  b.on('tileload',()=>{good++;if(base===b)$('#offline').hidden=true});b.on('tileerror',()=>{if(++bad>3&&!good&&base===b)$('#offline').hidden=false});
}
setBase();{let was=isDark();const f=()=>{if(isDark()===was)return;was=!was;if(S.style==='auto'){setBase();redraw()}};darkMode.addEventListener('change',f);new MutationObserver(f).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})}
const marks=L.layerGroup().addTo(map),stLayer=L.layerGroup().addTo(map),draft=L.layerGroup().addTo(map),meLayer=L.layerGroup().addTo(map);
const wide=()=>innerWidth>=820;
function fit(b){const H=map.getSize().y;map.fitBounds(b,{paddingTopLeft:[20,Math.min(90,H*.15)],paddingBottomRight:[66,Math.min(H*.35,wide()||act?act?220:20:Math.min($('#sheet').offsetHeight,innerHeight*.5)+16)],maxZoom:16})}

// Slide the map up if the panel would cover the points just used
function reveal(ps){if(wide()||!ps.length)return;const low=Math.max(...ps.map(p=>map.latLngToContainerPoint(p).y)),top=innerHeight-Math.min(sheet.offsetHeight,innerHeight*.5)-50;if(low>top)map.panBy([0,low-top])}

const Mask=L.ImageOverlay.extend({_initImage(){const c=this._image=document.createElement('canvas');c.className='leaflet-image-layer mask leaflet-zoom-animated'}});
let mask=null;
function drawMask(){
  const cs=S.clues.filter(c=>!c.off&&c.t!=='pin'&&!(c.t==='stations'&&!c.yes));
  if(!cs.length){if(mask){mask.remove();mask=null}return}
  const z=map.getZoom(),sz=map.getSize(),pb=map.getPixelBounds(),pad=sz.multiplyBy(.3);
  const x0=pb.min.x-pad.x,y0=pb.min.y-pad.y,W=sz.x+2*pad.x,H=sz.y+2*pad.y;if(!sz.x||!sz.y)return;
  // Long shapes are painted with canvas fills and strokes; everything else is tested exactly per cell
  const heavy=c=>c.t==='area'||(c.t==='line'&&flat(c).length>150)||(['measure','stations'].includes(c.t)&&c.pts.length>80);
  const exact=cs.filter(c=>!heavy(c)),cost=exact.reduce((n,c)=>n+4+(['match','tent'].includes(c.t)?8:flat(c).length),4) /* match and tent only test neighbours */;
  const step=Math.max(1,Math.sqrt(W*H/Math.min(900000,3e7/cost))),w=Math.ceil(W/step),h=Math.ceil(H/step),out=new Uint8Array(w*h);
  const world=256*2**z,mid=map.getCenter().lng;
  const X=ln=>{ln-=360*Math.round((ln-mid)/360);return((ln+180)/360*world-x0)/step},Y=la=>{const s=Math.sin(Math.max(-85.05,Math.min(85.05,la))*rad);return((.5-Math.log((1+s)/(1-s))/(4*Math.PI))*world-y0)/step};
  const px=(mi,la)=>mi/(Math.cos(la*rad)*2*Math.PI*R/world)/step;
  for(const c of cs.filter(heavy)){
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d',{willReadFrequently:true});g.lineCap=g.lineJoin='round';
    const path=pts=>pts.forEach((p,i)=>i?g.lineTo(X(p[1]),Y(p[0])):g.moveTo(X(p[1]),Y(p[0])));
    if(c.t==='area'){g.beginPath();for(const r of c.rings){path(r);g.closePath()}g.fill('evenodd')}
    else if(c.t==='line'){const s=R*Math.acos(Math.min(1,bestSeg(vec(c.a),segs(c.lines))));for(const l of c.lines)for(let i=0;i<l.length-1;i+=20){const part=l.slice(i,i+21);g.beginPath();path(part);g.lineWidth=2*px(s,part[part.length>>1][0]);g.stroke()}}
    else{const s=c.t==='stations'?c.r:miles(c.a,c.pts[nearest(vec(c.a),c.pts.map(vec))]);for(const p of c.pts){g.beginPath();g.arc(X(p[1]),Y(p[0]),px(s,p[0]),0,7);g.fill()}}
    const d=g.getImageData(0,0,w,h).data;for(let k=0;k<out.length;k++)if((d[k*4+3]>127)!==c.yes)out[k]=1;
  }
  const fs=exact.map(ruleOut).filter(Boolean);
  if(fs.length){
    const cosL=new Float64Array(w),sinL=new Float64Array(w),lng=new Float64Array(w),p=[0,0,0];
    for(let i=0;i<w;i++){let l=(x0+(i+.5)*step)/world*360-180;l=((l+180)%360+360)%360-180;lng[i]=l;cosL[i]=Math.cos(l*rad);sinL[i]=Math.sin(l*rad)}
    for(let j=0;j<h;j++){const la=Math.atan(Math.sinh(Math.PI*(1-2*(y0+(j+.5)*step)/world)))/rad,c=Math.cos(la*rad);p[2]=Math.sin(la*rad);
      for(let i=0;i<w;i++){const q=j*w+i;if(out[q])continue;p[0]=c*cosL[i];p[1]=c*sinL[i];for(let k=0;k<fs.length;k++)if(fs[k](p,la,lng[i])){out[q]=1;break}}}
  }
  const b=L.latLngBounds(map.unproject([x0,y0+h*step],z),map.unproject([x0+w*step,y0],z));
  if(!mask)mask=new Mask('',b).addTo(map);
  const cv=mask.getElement();cv.width=w;cv.height=h;
  const g=cv.getContext('2d'),im=g.createImageData(w,h),d=im.data,dark=baseKind==='dark',t=Math.max(1,Math.round(1.6/step));
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=j*w+i;if(!out[k])continue;
    const edge=(i>=t&&!out[k-t])||(i<w-t&&!out[k+t])||(j>=t&&!out[k-t*w])||(j<h-t&&!out[k+t*w]);
    d[k*4]=edge?255:dark?150:52;d[k*4+1]=edge?90:dark?150:52;d[k*4+2]=edge?78:dark?170:74;d[k*4+3]=edge?255:dark?120:158}
  g.putImageData(im,0,0);mask.setBounds(b);
}
let raf;const redraw=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(drawMask)};
map.on('moveend resize',()=>{const c=map.getCenter().wrap();S.view=[+c.lat.toFixed(5),+c.lng.toFixed(5),map.getZoom()];save();redraw()});
const colour=c=>(QUESTIONS.find(q=>q.id===(c.cat||c.t))||{c:'#ffc53d'}).c;
const pin=(p,t,c)=>L.marker(p,{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:`<div class="pin" style="--c:${c}"><b>${t}</b></div>`,iconSize:[30,30],iconAnchor:[15,36]})});
const dotAt=(p,o)=>L.circleMarker(p,{radius:6,color:'#fff',weight:2,fillColor:'#1b1b2f',fillOpacity:1,interactive:false,...o});
const ring=(p,r,c,o)=>L.circle(p,{radius:r*KM*1000,color:c,fill:false,weight:3,interactive:false,...o});
function drawMarks(){
  marks.clearLayers();
  for(const c of S.clues){if(c.off)continue;const k=colour(c);
    if(['match','measure','tent'].includes(c.t)&&c.pts)c.pts.forEach((p,i)=>dotAt(p,{radius:i===c.pick?8:3.5,weight:1,fillColor:k}).addTo(marks));
    if(c.t==='stations')c.pts.forEach(p=>dotAt(p,{radius:5,weight:c.yes?1.5:3,color:c.yes?'#fff':'#ff5a4e',fillColor:c.yes?k:'#fff'}).addTo(marks));
    if(c.t==='line')L.polyline(c.lines,{color:k,weight:3,interactive:false}).addTo(marks);
    if(c.t==='thermo'){L.polyline([c.a,c.b],{color:'#1b1b2f',weight:3,dashArray:'2 7',interactive:false}).addTo(marks);pin(c.a,'A',k).addTo(marks);pin(c.b,'B',k).addTo(marks)}
    else if(c.t==='pin'){if(c.r)ring(c.a,c.r,'#1b1b2f',{fill:true,fillColor:k,fillOpacity:.35,weight:2}).addTo(marks);pin(c.a,'',k).addTo(marks)}
    else if(c.a)dotAt(c.a,{radius:7,weight:3}).addTo(marks);
  }
  drawStations();
}

/* ---------- Online lookups. Several servers, because free ones go down ---------- */
const SERVERS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
let goodServer=null;const cache=new Map();
function overpass(q,signal){ // starts the next server when one fails or is slow; first real answer wins
  const once=goodServer?[goodServer,...SERVERS.filter(s=>s!==goodServer)]:SERVERS,list=[...once,...once],body='[out:json][timeout:25];'+q,all=new AbortController();
  if(cache.has(q))return Promise.resolve(cache.get(q));
  signal&&signal.addEventListener('abort',()=>all.abort());
  return new Promise((res,rej)=>{let n=0,left=list.length,timer;
    const next=()=>{clearTimeout(timer);if(n>=list.length)return;const u=list[n++];timer=setTimeout(next,5000);
      fetch(u,{method:'POST',body:new URLSearchParams({data:body}),signal:all.signal}).then(r=>{if(!r.ok)throw 0;return r.json()})
        .then(j=>{if(!Array.isArray(j.elements)||/error|timed out/i.test(j.remark||''))throw 0;goodServer=u;cache.set(q,j.elements);clearTimeout(timer);clearTimeout(end);res(j.elements);all.abort()})
        .catch(()=>{if(!--left){clearTimeout(end);rej(Error('down'))}else if(n<once.length)next();else{clearTimeout(timer);timer=setTimeout(next,1500)}})};
    const end=setTimeout(()=>{all.abort();rej(Error('slow'))},45000);next()});
}
async function photon(f,b,signal){if(/\[iata\]/.test(f))throw Error('none'); // backup for places: only returns the closest 50 or so
  const t=[...f.matchAll(/\[(\w+)="?(\w+)"?\]/g)].find(m=>['tourism','leisure','amenity','natural','aeroway'].includes(m[1]));if(!t)throw Error('none');
  const c=b.getCenter(),r=await fetch(`https://photon.komoot.io/reverse?lat=${c.lat}&lon=${c.lng}&radius=${Math.ceil(b.getNorthEast().distanceTo(c)/1000)}&limit=50&osm_tag=${t[1]}:${t[2]}`,{signal});
  if(!r.ok)throw Error('down');return(await r.json()).features.map(x=>({lat:x.geometry.coordinates[1],lon:x.geometry.coordinates[0],tags:{name:x.properties.name}}));
}
const nominatim=async(path,signal)=>{const r=await fetch('https://nominatim.openstreetmap.org/'+path,{signal});if(!r.ok)throw Error('down');return r.json()};
const rings=g=>{const f=r=>r.map(([x,y])=>[+y.toFixed(5),+x.toFixed(5)]);return!g?[]:g.type==='Polygon'?g.coordinates.map(f):g.type==='MultiPolygon'?g.coordinates.flat().map(f):[]};
function bounds(){const p=playArea();let b=p?L.latLngBounds(p.rings.flat()):map.getBounds();if(act&&act.a)b=L.latLngBounds(b.getSouthWest(),b.getNorthEast()).extend(act.a);return b}
const wrap=x=>L.Util.wrapNum(x,[-180,180]);
const bbox=b=>[b.getSouth(),L.Util.wrapNum(b.getWest(),[-180,180]),b.getNorth(),L.Util.wrapNum(b.getEast(),[-180,180])].map(x=>x.toFixed(4)).join();
const tooBig=b=>b.getNorth()-b.getSouth()>5||b.getEast()-b.getWest()>7;
function tidy(els){ // drop places outside the play area (rules: they don't exist) and same-name duplicates
  const p=playArea(),o=[];
  for(const x of els){const q=x.center||x;if(!Number.isFinite(q.lat))continue;const pt=[+q.lat.toFixed(5),+q.lon.toFixed(5)],n=(x.tags&&(x.tags['name:en']||x.tags.name))||'';
    if(p&&!inside(...pt,p.rings))continue;if(n&&o.some(y=>y.n===n&&miles(y.p,pt)<.2))continue;o.push({p:pt,n})}
  return o;
}

/* ---------- Using a card on the map ---------- */
const ANS={radar:['Yes, within','No'],thermo:['Hotter','Colder'],match:['Yes, same','No, different'],measure:['Closer','Further'],line:['Closer','Further'],area:['Yes, same','No, different'],stations:['Yes','No']};
const isPoi=()=>['match','measure','tent'].includes(act.t);
let ctl=null;
function start(o){stopLoad();act={step:'a',pts:[],names:[],lines:[],rings:[],...o};document.body.classList.add('acting');$('#map').classList.add('pick');$('#results').hidden=true;$('#undo').disabled=false;map.invalidateSize();showAct()}
function stopLoad(){if(ctl){ctl.abort();ctl=null}}
function stop(){hush();shown='';stopLoad();act=null;draft.clearLayers();document.body.classList.remove('acting');$('#map').classList.remove('pick');$('#act').hidden=true;map.invalidateSize();render();redraw()}
function finish(extra){
  const{t,label,a,b,r,pts,lines,rings:rg,cat:k,name}=act,c={t,label,cat:k||'',key:act.key||'',yes:false,off:false,...extra};
  if(a)c.a=a;if(b)c.b=b;if(r!==undefined)c.r=r;if(name&&!c.name)c.name=name;
  if(t==='area')c.rings=rg;else if(t==='line')c.lines=lines;else if(pts.length)c.pts=pts;
  if(label==='Play area'){S.clues=S.clues.filter(x=>x.label!=='Play area');stations=null}
  label==='Play area'?S.clues.unshift(c):S.clues.push(c);
  if(act.key&&!S.asked.includes(act.key))S.asked.push(act.key);
  save();stop();drawMarks();reveal([c.a,c.b].filter(Boolean));
}
const rnd=ll=>{return[+ll.lat.toFixed(5),+ll.lng.toFixed(5)]};
function put(p){
  if(!act)return;
  if(act.step==='a'||(act.step==='fail'&&act.a)){
    act.a=p;
    if(act.t==='thermo')act.step='b';else if(act.t==='pin')act.step='zone';else if(act.t==='radar')act.step='ans';
    else return load();
  }else if(act.step==='b'){if(miles(act.a,p)<.005)return toast('Pick a second point further away');act.b=p;act.step='ans'}
  else if(act.step==='draw'){
    if(isPoi()){act.pts.push(p);act.names.push('Added place')}
    else if(act.t==='area'){if(!act.rings.length)act.rings=[[]];act.rings[0].push(p)}
    else if(act.t==='line'){if(!act.lines.length)act.lines=[[]];act.lines[act.lines.length-1].push(p)}
    else return;
  }else return;
  showAct();
}
map.on('click',e=>{if(!$('#results').hidden)$('#results').hidden=true;put(rnd(e.latlng))});
async function load(){
  const me=act;stopLoad();ctl=new AbortController();const sig=ctl.signal,live=()=>act===me&&!sig.aborted;
  if(act.hand){act.step='draw';return showAct()}
  const b=bounds();act.step='load';act.fail='';showAct();
  try{
    if(!['area','route'].includes(act.kind)&&act.t!=='tent'&&tooBig(b)){act.fail='That is too much map to search. '+(playArea()?'Use a smaller play area':'Zoom in or set a play area')+', or tap them in by hand.';throw 0}
    if(act.kind==='area'){
      const loc=HERE&&await HERE.region(act.a,act.z),j=HERE?{name:loc?loc.name:''}:await nominatim(`reverse?format=jsonv2&lat=${act.a[0]}&lon=${wrap(act.a[1])}&zoom=${act.z}&polygon_geojson=1&polygon_threshold=0.0005&accept-language=en`,sig);if(!live())return;
      act.rings=loc?loc.rings:rings(j.geojson);act.name=j.name||'';if(!act.rings.length){if(HERE)act.fail='No region of that kind here. If the map has none, the answer is null.';throw 0}act.step='check';fit(L.latLngBounds(act.rings.flat()));
    }else if(act.kind==='line'){
      const els=HERE?await HERE.lines(act.f,b):await overpass(act.f.replaceAll('{b}',bbox(b))+`out geom(${bbox(b)});`,sig);if(!live())return;
      const tol=Math.max(.00004,(b.getNorth()-b.getSouth())/3000),raw=[];
      for(const x of els)for(const g of x.geometry?[x.geometry]:(x.members||[]).map(m=>m.geometry).filter(Boolean)){let run=[];for(const q of[...g,null]){if(q)run.push([+q.lat.toFixed(5),+q.lon.toFixed(5)]);else{if(run.length>1)raw.push(simplify(run,tol));run=[]}}}
      act.lines=raw;if(!raw.length){act.fail='None found in '+(playArea()?'your play area':'view')+'. If that\'s right, the answer is null and nothing gets cut. Otherwise trace it by hand.';throw 0}
      act.step='check';
    }else if(act.kind==='route'){
      const els=HERE?await HERE.routes(act.a):await overpass(`rel(around:600,${act.a[0]},${wrap(act.a[1])})[type=route][route~"^(subway|light_rail|train|tram|monorail|ferry|bus)$"];out tags;`,sig);if(!live())return;
      const rank=['subway','train','light_rail','monorail','tram','ferry','bus'];
      act.items=els.map(x=>({id:x.id,n:x.tags.name||x.tags.ref||'Unnamed line',k:x.tags.route})).sort((x,y)=>rank.indexOf(x.k)-rank.indexOf(y.k)||x.n.localeCompare(y.n,'en',{numeric:true})).slice(0,120);
      if(!act.items.length){act.fail='No transit lines found within a few blocks. Tap closer to your line.';throw 0}act.step='route';
    }else if(act.kind==='namelen'){
      const o=tidy(HERE?await HERE.places(STATION,b):await overpass(`${STATION}(${bbox(b)});out center tags 3000;`,sig)).filter(x=>x.n);if(!live())return;
      if(!o.length){act.fail='No stations found here.';throw 0}act.all=o;act.items=o.map(x=>({...x,m:miles(act.a,x.p)})).sort((x,y)=>x.m-y.m).slice(0,8);act.step='name';
    }else{
      let els,part=false;const area=act.t==='tent'?L.latLng(act.a).toBounds(act.r*KM*2000*1.02):b;
      try{els=HERE?await HERE.places(act.f,area):await overpass(`${act.f}(${bbox(area)});out center tags 1501;`,sig)}catch(e){if(!live())return;if(HERE)throw e;els=await photon(act.f,area,sig);part=els.length>=50}
      if(!live())return;if(els.length>1500){act.fail='Too many to load. Use a smaller play area.';throw 0}
      const o=tidy(els);act.pts=o.map(x=>x.p);act.names=o.map(x=>x.n);act.part=part;
      if(!o.length){act.fail='None found in '+(act.t==='tent'?'range':playArea()?'your play area':'view')+'. If that\'s right, the answer is null and nothing gets cut. Or tap them in by hand.';throw 0}
      act.step=act.t==='tent'?'pick':'ans';
    }
  }catch(e){if(!live())return;act.fail=act.fail||'The lookup service isn\'t answering. Try again, or do it by hand.';act.step='fail'}
  showAct();
}
async function useRoute(it){
  const me=act;stopLoad();ctl=new AbortController();const sig=ctl.signal;act.step='load';showAct();
  try{const els=HERE?await HERE.stops(it.id):await overpass(`rel(${it.id});node(r)->.n;(node.n[public_transport=stop_position];node.n[railway~"^(stop|station|halt|tram_stop)$"];node.n[highway=bus_stop];node.n[public_transport=platform];);out;`,sig);if(act!==me||sig.aborted)return;
    const o=[];for(const x of els){const p=[+x.lat.toFixed(5),+x.lon.toFixed(5)];if(!o.some(q=>miles(q,p)<.08))o.push(p)}
    if(!o.length)throw 0;act.pts=o;act.name=it.n;act.r=S.size==='L'?.5:.25;act.step='ans';fit(L.latLngBounds(o));
  }catch{if(act!==me||sig.aborted)return;act.fail='Couldn\'t load that line\'s stops. Try again.';act.step='fail'}
  showAct();
}
function useStation(x){const n=[...x.n].length,o=act.all.filter(y=>[...y.n].length===n);act.pts=o.map(y=>y.p);act.name=x.n+' ('+n+' characters)';act.r=S.size==='L'?.5:.25;act.step='ans';showAct()}
async function searchArea(){const me=act,st=act.step,q=await ask('Which area?','Type its name, for example Brooklyn.','Search',{});if(!q||act!==me)return;
  try{const j=HERE?(await HERE.search(q)).find(x=>x.rings.length):(await nominatim('search?format=jsonv2&limit=5&polygon_geojson=1&polygon_threshold=0.0005&accept-language=en&q='+encodeURIComponent(q))).find(x=>rings(x.geojson).length);if(act!==me||act.step!==st)return;
    if(!j)return toast('No area called "'+q+'"');act.rings=HERE?j.rings:rings(j.geojson);act.name=j.name||q;act.step='check';fit(L.latLngBounds(act.rings.flat()));showAct()}catch{toast('Search isn\'t answering. Try again.')}}
const byHand=()=>{act.step='draw';act.hand=true;act.rings=[];act.lines=[];act.name='';showAct()};
function drawDraft(){
  draft.clearLayers();const k=act.cat?colour(act):'#2f6bff';
  if(act.rings.length)L.polygon(act.rings,{color:k,weight:3,fillOpacity:.15,interactive:false}).addTo(draft);
  if(act.lines.length)L.polyline(act.lines,{color:k,weight:4,interactive:false}).addTo(draft);
  if(act.step==='draw')for(const p of flat({rings:act.rings,lines:act.lines}))dotAt(p,{radius:5,fillColor:k}).addTo(draft);
  act.pts.forEach((p,i)=>{
    const tap=isPoi()&&['draw','ans','pick'].includes(act.step);
    const m=L.circleMarker(p,{radius:tap?8:6,color:'#fff',weight:2,fillColor:k,fillOpacity:1,interactive:tap,bubblingMouseEvents:false});
    if(tap){if(act.names[i])m.bindTooltip(el('span',{textContent:act.names[i]}));m.on('click',()=>{if(!act)return;
      if(act.step==='pick')return miles(act.a,p)<=act.r?finish({pick:i,name:act.names[i]}):toast('That one is outside the circle');
      if(act.step==='draw'){act.pts.splice(i,1);act.names.splice(i,1);showAct()}else toast(act.names[i]||'Unnamed place')})}
    m.addTo(draft)});
  if(act.a){if(act.r&&act.t!=='stations'&&act.t!=='pin')ring(act.a,act.r,k).addTo(draft);if(act.t==='thermo'&&!act.b){ring(act.a,act.d,'#fff',{weight:7,opacity:.8}).addTo(draft);ring(act.a,act.d,'#1b1b2f',{dashArray:'4 8'}).addTo(draft)};pin(act.a,act.t==='thermo'?'A':'',k).addTo(draft)}
  if(act.b){L.polyline([act.a,act.b],{color:'#1b1b2f',weight:3,dashArray:'2 7',interactive:false}).addTo(draft);pin(act.b,'B',k).addTo(draft)}
}
let shown='';function showAct(){
  if(act.step!==shown){hush();shown=act.step}
  drawDraft();
  const row=el('div',{className:'row'}),add=(...b)=>row.append(...b);let m='',mid=null;
  const gps=()=>HERE||add(btn('Use my location',()=>locate(p=>put(p)),'pri','locate'));
  const list=(items,f)=>el('div',{className:'list'},...items.map(x=>el('button',{type:'button',className:'pickrow',onclick:()=>f(x)},el('span',{textContent:x.n}),x.s?el('small',{textContent:x.s}):null)));
  const st=act.step,hand=()=>btn(act.t==='area'?'Trace by hand':act.t==='line'?'Trace by hand':'Tap them in',byHand);
  if(st==='a'){m=act.t==='thermo'?'Tap where you started.':act.t==='pin'?'Tap the station or spot.':act.kind==='route'?'Tap a spot next to the line you are riding.':'Tap where the seekers are.';gps()}
  else if(st==='b'){m='Now tap where you ended. The dashed ring is '+dist(act.d)+' from the start.';gps()}
  else if(st==='load'){m='Looking it up…';mid=el('div',{className:'busy'})}
  else if(st==='fail'){m=act.fail;if(act.key&&/^None found/.test(m))add(btn('Mark as asked',()=>{if(!S.asked.includes(act.key))S.asked.push(act.key);save();stop()},'pri','check'));if(act.kind!=='area'||act.a)add(btn('Try again',load,/^None found/.test(m)?'':'pri'));if(act.kind==='area')add(btn('Search by name',searchArea));if(!['route','namelen'].includes(act.kind))add(hand())}
  else if(st==='check'){
    m=act.t==='area'?(act.name?'You are in '+act.name+'. Is that the right area?':'Is this the right area?'):'Found these. Do they look right?';
    add(btn('Looks right',()=>{act.step='ans';showAct()},'pri','check'));if(act.t==='area')add(btn('Search by name',searchArea));add(hand())}
  else if(st==='draw'){
    const n=isPoi()?act.pts.length:flat({rings:act.rings,lines:act.lines}).length,min=act.t==='area'?3:act.t==='line'?2:1;
    m=isPoi()?(n?n+(n===1?' place':' places')+'. Tap the map to add, tap a dot to remove.':'Tap each one on the map.'):act.t==='area'?'Tap around the edge of the area.':'Tap along it to trace the line.';
    if(!isPoi()&&n)add(btn('Undo point',()=>{(act.t==='area'?act.rings[0]:act.lines[act.lines.length-1]).pop();showAct()}));
    const b=btn('Done',()=>{act.step=act.t==='tent'?'pick':'ans';showAct()},'pri','check');b.disabled=n<min;add(b)}
  else if(st==='route'){m='Which line are you on? Pick your direction and service.';mid=list(act.items.map(x=>({...x,s:x.k.replace('_',' ')})),useRoute)}
  else if(st==='name'){m='Which station are you at?';mid=list(act.items.map(x=>({...x,s:near(x.m)})),useStation)}
  else if(st==='pick'){
    const o=act.pts.map((p,i)=>({i,n:act.names[i]||'Unnamed',m:miles(act.a,p)})).filter(x=>x.m<=act.r).sort((x,y)=>x.m-y.m);
    m=o.length?'Which one is the hider closest to?'+(act.part?' This list may be missing some.':''):'None of these are inside the circle.';if(o.length)mid=list(o.map(x=>({...x,s:near(x.m)})),x=>finish({pick:x.i,name:act.names[x.i]}));
    add(btn('Not in range',()=>finish({pick:-1}),'no'),btn('Edit places',()=>{act.step='draw';showAct()}))}
  else if(st==='zone'){m='How big is the hiding zone?';for(const r of[.25,.5])add(btn(dist(r),()=>{act.r=r;finish()}));add(btn('Just a pin',()=>{act.r=0;finish()}))}
  else{
    const w=act.ans||ANS[act.t];m=act.ask||'What did the hider say?';
    if(act.t==='thermo'){const d=miles(act.a,act.b);m='You travelled '+near(d)+(d<act.d*.99?', which is short of '+dist(act.d):'')+'. What did the hider say?'}
    if(act.t==='match'||act.t==='measure'){const k=nearest(vec(act.a),act.pts.map(vec)),n=act.names[k];m='Your nearest is '+(n||'unnamed')+', '+near(miles(act.a,act.pts[k]))+' away. '+(act.t==='match'?'Is the hider\'s the same?':'Is the hider closer or further from one?');
      if(act.part)m+=' Some places may be missing, so check first.'}
    if(act.t==='line')m='You are '+near(R*Math.acos(Math.min(1,bestSeg(vec(act.a),segs(act.lines)))))+' away. Is the hider closer or further?';
    if(act.t==='area'&&act.name&&!act.ask)m='Is the hider in '+act.name+' too?';
    if(act.t==='stations')m=act.kind==='route'?'Would your train stop at the hider\'s station?':act.pts.length+' stations have a name as long as '+act.name+'. Does the hider\'s?';
    add(btn(w[0],()=>finish({yes:true}),'yes'),btn(w[1],()=>finish({yes:false}),'no'));
    if(isPoi())add(btn('Edit places',()=>{act.step='draw';showAct()}))}
  const x=ibtn('close','Cancel',stop);
  $('#act').replaceChildren(el('header',{},act.art?art(act.art):null,el('b',{textContent:act.label}),x),P(m,'mut'),...(mid?[mid]:[]),row);$('#act').hidden=false;
}
function locate(f){
  if(!navigator.geolocation)return toast('Location isn\'t available here');
  const me=act,st=act&&act.step;toast('Finding you…');
  navigator.geolocation.getCurrentPosition(g=>{$('#toast').hidden=true;if(act!==me||(act&&act.step!==st))return;const p=[+g.coords.latitude.toFixed(5),+g.coords.longitude.toFixed(5)];map.setView(p,Math.max(map.getZoom(),13));f(p)},
    e=>toast(e.code===1?'Location is blocked. Allow it in your browser, or tap the map.':'Couldn\'t find you. Tap the map instead.'),{enableHighAccuracy:true,timeout:12000,maximumAge:15000});
}

/* ---------- Stations still in play ---------- */
let left=0;
function drawStations(){
  stLayer.clearLayers();if(!stations)return;left=0;
  const fs=S.clues.filter(c=>!c.off).map(ruleOut).filter(Boolean),r=(S.size==='L'?.5:.25)*.98,no=S.clues.filter(c=>!c.off&&c.t==='stations'&&!c.yes).flatMap(c=>c.pts);
  const on=S.clues.filter(c=>!c.off&&c.t==='stations'&&c.yes);const ok=p=>{const v=vec(p);return!fs.some(f=>f(v,p[0],p[1]))};
  for(const s of stations){const cs=Math.cos(s.p[0]*rad),g=r/(R*rad);
    let can=!no.some(q=>miles(q,s.p)<.06)&&on.every(c=>c.pts.some(q=>miles(q,s.p)<.12));
    if(can){can=ok(s.p);for(const q of[1,.5])for(let i=0;i<12&&!can;i++)can=ok([s.p[0]+g*q*Math.sin(i*Math.PI/6),s.p[1]+g*q*Math.cos(i*Math.PI/6)/cs])}
    if(can)left++;
    L.circleMarker(s.p,{radius:can?6:3,color:'#fff',weight:can?2:1,fillColor:can?'#2f6bff':'#8d8da3',fillOpacity:1,bubblingMouseEvents:true}).bindTooltip(el('span',{textContent:s.n||'Station'})).addTo(stLayer)}
}
async function loadStations(e){
  const b=bounds();if(tooBig(b))return toast('Zoom in or set a play area first');const t=e.currentTarget;t.disabled=true;t.lastChild.textContent='Loading stations…';
  try{const o=tidy(HERE?await HERE.places(STATION,b):await overpass(`${STATION}(${bbox(b)});out center tags 3000;`));if(!o.length)toast('No stations found here');else{stations=o;drawStations();if(!act)fit(L.latLngBounds(o.map(x=>x.p)))}}
  catch{toast('The lookup service isn\'t answering. Try again in a minute.')}render();
}

/* ---------- Panel ---------- */
const fits=o=>!o.s||o.s.includes(S.size);
const optName=o=>o.k==='radar'||o.k==='thermo'?(o.d?dist(o.d):o.n):o.n;
const keyOf=(q,o)=>q.id+':'+(o.n||o.d);
// Without a play area, a closer place just off screen would be missed and the wrong ground greyed out
function needArea(then){
  const go=f=>()=>{$('#dlg').close();f()};
  modal(el('div',{className:'box'},el('h2',{textContent:'Set your play area first'}),P('Otherwise places just off screen get missed and the map gets cut wrong.','mut'),
    btn('Use the map on screen',go(()=>{const r=$('#map').getBoundingClientRect(),low=(wide()?r.height:innerHeight-sheet.offsetHeight-r.top),b=L.latLngBounds(map.containerPointToLatLng([0,wide()?0:70]),map.containerPointToLatLng([r.width,Math.max(low,160)]));
      S.clues.unshift({t:'area',label:'Play area',cat:'',key:'',name:'map on screen',yes:true,off:false,rings:[[b.getNorthWest(),b.getNorthEast(),b.getSouthEast(),b.getSouthWest()].map(rnd)]});stations=null;changed();then()}),'pri wideb'),
    btn('Search a city',go(()=>$('#place').focus()),'wideb','search'),btn('Draw it',go(()=>drawArea('Play area','Is this your play area?')),'wideb','polygon')));
}
async function useCard(q,o){
  if(!playArea()&&(o.k==='line'||o.k==='namelen'||(o.k==='poi')))return needArea(()=>useCard(q,o));
  const key=keyOf(q,o),label=q.name+': '+optName(o)+(o.k==='tent'?' within '+dist(o.d):''),x={key,label,cat:q.id,art:q.art||q.id};
  if(o.k==='note'){const i=S.asked.indexOf(key);i<0?S.asked.push(key):S.asked.splice(i,1);save();return render()}
  if(o.k==='radar'){let r=o.d;if(!r){const v=await ask('Custom radius',null,'Use it',{type:'number',mode:'decimal',hint:S.unit==='mi'?'Miles':'Kilometres'});if(v===null)return;if(!(+v>0))return toast('Enter a number above 0');r=S.unit==='mi'?+v:v/KM}
    return start({...x,t:'radar',r,label:'Radar: '+dist(r),ask:'Is the hider inside the circle?'})}
  if(o.k==='thermo')return start({...x,t:'thermo',d:o.d});
  if(o.k==='tent')return start({...x,t:'tent',r:o.d,f:o.f});
  if(o.k==='line')return start({...x,t:'line',kind:'line',f:o.f});
  if(o.k==='area')return start({...x,t:'area',kind:'area',z:o.z,...(o.z?{}:{hand:true,step:'draw'})});
  if(o.k==='route'||o.k==='namelen')return start({...x,t:'stations',kind:o.k});
  start({...x,t:q.id,f:o.f});
}
const drawArea=(label,ask)=>start({t:'area',hand:true,step:'draw',label,ask,ans:['Keep inside','Rule it out']});
function seg(vals,cur,f,lab){const s=el('div',{className:'seg'});s.setAttribute('role','group');s.setAttribute('aria-label',lab);for(const[v,t]of vals){const b=btn(t,()=>{f(v);save();drawStations();render()});b.setAttribute('aria-pressed',v===cur);s.append(b)}return s}
const sized=t=>t.replace(/\{(.+?)\}/g,(_,x)=>x.split('|')['SML'.indexOf(S.size)]);
const tile=(img,name,small,c,f)=>{const b=el('button',{type:'button',className:'tile',onclick:f},art(img),el('div',{},el('b',{textContent:name}),small?el('small',{textContent:small}):null));b.style.setProperty('--c',c);return b};
function answer(c){if(c.t==='pin')return c.r?dist(c.r)+' zone':'Pin';const n=c.name?', '+c.name:'';if(c.t==='tent')return c.pick<0?'Not in range':c.name||'Answered';if(c.t==='area'&&!c.cat)return(c.yes?'Keep inside':'Ruled out')+n;return(ANS[c.t]||['Yes','No'])[c.yes?0:1]+n}
const sizes=()=>seg([['S','Small'],['M','Medium'],['L','Large']],S.size,v=>S.size=v,'Game size');
function showCard(img,name,text,cost,c){
  const d=modal(art(img),el('div',{},el('h2',{textContent:name}),P(sized(text)),cost?el('div',{className:'cost'},el('b',{textContent:'Casting cost'}),sized(cost)):el('br'),el('div',{className:'row'},btn('Close',()=>$('#dlg').close(),'pri'))));d.className='full';d.style.setProperty('--c',c);
}
function render(){
  document.querySelectorAll('#tabs [data-t]').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===tab));
  $('#count').hidden=!S.clues.length;$('#count').textContent=S.clues.length;$('#undo').disabled=!hist.length&&!act;
  const k=[],B=$('#body');
  if(tab==='ask'&&cat){
    const q=QUESTIONS.find(x=>x.id===cat),hero=el('div',{className:'hero'+(['#2f6bff','#7c5cff'].includes(q.c)?' lt':'')},art(q.art||q.id),P(q.ask));hero.style.setProperty('--c',q.c);
    const o=q.opts.filter(fits),na=o.filter(x=>x.k==='note');
    k.push(el('div',{className:'head'},ibtn('chevron','Back to all questions',()=>{cat=null;render()}),el('h2',{textContent:q.name}),el('span',{className:'mut',textContent:q.cost})),hero,P(q.how+' They get '+(q.id==='photo'?sized('{10|10|20}'):'5')+' minutes to answer.','mut'),
      el('div',{className:'opts'},...o.map(x=>{const done=S.asked.includes(keyOf(q,x)),b=el('button',{type:'button',className:'opt'+(done?' done':''),onclick:()=>useCard(q,x)},icon(done?'check':x.i||(x.k==='radar'?'circle':'distance')),el('span',{textContent:optName(x)}));if(done)b.setAttribute('aria-label',optName(x)+', asked');return b})),
      ...(na.length&&q.id!=='photo'?[P(na.map(x=>x.n).join(' and ')+' can\'t be drawn on the map. Tapping only marks '+(na.length>1?'them':'it')+' as asked.','mut')]:[]));
    B.className=q.id;
    k[0].firstChild.firstChild.style.transform='rotate(180deg)';
  }else if(tab==='ask'){
    B.className='';
    if(!playArea())k.push(el('div',{className:'setup'},el('h2',{textContent:'Where are you playing?'}),P('Set the play area first so places outside it are ignored.'),el('div',{className:'row'},btn('Search a city',()=>{$('#place').focus()},'','search'),btn('Draw it',()=>drawArea('Play area','Is this your play area?'),'','polygon'))));
    k.push(el('div',{className:'bar'},sizes(),seg([['mi','mi'],['km','km']],S.unit,v=>S.unit=v,'Units')),
      el('div',{className:'grid'},...QUESTIONS.filter(fits).map(q=>tile(q.art||q.id,q.name,q.cost,q.c,()=>{cat=q.id;render();B.scrollTop=0}))),
      el('h3',{textContent:'Map tools'}),el('div',{className:'opts'},...[['polygon',playArea()?'Redraw play area':'Draw play area',()=>drawArea('Play area','Is this your play area?')],['eraser','Rule out an area',()=>drawArea('Drawn area','Keep only this area, or rule it out?')],['pin','Mark a station',()=>start({t:'pin',label:'Station'})],['train',stations?'Hide stations':'Show stations left',e=>{if(stations){stations=null;drawStations();render()}else loadStations(e)}]].map(([i,t,f])=>el('button',{type:'button',className:'opt',onclick:f},icon(i),el('span',{textContent:t})))));
  }else if(tab==='deck'){
    B.className='';
    const q=el('input',{id:'q',type:'search',placeholder:'Search cards',value:query}),list=el('div');q.setAttribute('aria-label','Search cards');
    const fill=()=>{const hit=t=>t.toLowerCase().includes(query.toLowerCase().trim()),L=[],cs=deck==='all'||deck==='curse'?CURSES.filter(c=>hit('curse of the '+c.slice(0,3).join(' '))):[],ps=deck==='all'||deck==='power'?POWERS.filter(c=>hit('powerup '+c[0]+' '+c[1])):[];
      if(cs.length)L.push(el('div',{className:'grid'},...cs.map(c=>tile(c[3],c[0],null,'#7c5cff',()=>showCard(c[3],'Curse of the '+c[0],c[1],c[2]+'.','#7c5cff')))));
      if(ps.length)L.push(el('h3',{textContent:'Powerups'}),el('div',{className:'grid'},...ps.map(c=>tile(c[2],c[0],null,'#2f6bff',()=>showCard(c[2],c[0],c[1],null,'#2f6bff')))));
      if((deck==='all'||deck==='time')&&hit('time bonus'))L.push(el('h3',{textContent:'Time bonuses'}),el('div',{className:'grid'},...BONUS.map(b=>tile('time_bonus','+'+b['SML'.indexOf(S.size)]+' min',null,'#5bb450',()=>showCard('time_bonus','+'+b['SML'.indexOf(S.size)]+' minutes','Adds to your hiding time, but only if it is still in your hand when you are found.',null,'#5bb450')))));
      if(!L.length)L.push(P('No cards match.','mut'));
      list.replaceChildren(...L,el('br'),P('Unofficial and paraphrased. If your printed card says something else, follow the card.','mut'),el('a',{href:'https://www.lifack.ch/docs/quick_start_guide/',target:'_blank',rel:'noopener',textContent:'Full rules'}))};
    q.oninput=()=>{query=q.value;fill()};fill();
    k.push(el('div',{className:'search'},icon('search'),q),el('div',{className:'bar'},seg([['all','All'],['curse','Curses'],['power','Powerups'],['time','Time']],deck,v=>deck=v,'Card type'),sizes()),list);
  }else{
    B.className='';
    k.push(el('div',{className:'bar'},HERE?null:btn('Share map',share,'pri','share'),S.clues.length||S.asked.length?btn('New round',async()=>{if(await ask('Start a new round?','This clears every clue and asked question. Your play area stays.','Clear it')){S.clues=S.clues.filter(c=>c.label==='Play area');S.asked=[];changed()}},'','eraser'):null));
    if(stations){const s=P('','stat');s.append(el('b',{textContent:left}),'of '+stations.length+' stations still possible');k.push(s)}
    if(!S.clues.length)k.push(el('div',{className:'empty'},svg('0 0 48 48',ART.logo,''),el('h2',{textContent:'No clues yet'}),P('Ask a question to start cutting down the map.','mut')));
    S.clues.forEach((c,i)=>{const q=QUESTIONS.find(x=>x.id===c.cat),d=el('div',{className:'clue'+(c.off?' off':'')},q?art(q.art||q.id):svg('0 0 48 48',ART.logo,'art'),el('div',{},el('b',{textContent:c.label}),el('span',{className:'mut',textContent:answer(c)})));
      if(!['pin','tent'].includes(c.t))d.append(ibtn('swap','Flip the answer',()=>{c.yes=!c.yes;changed()}));
      d.append(ibtn(c.off?'eye_off':'eye',c.off?'Show':'Hide',()=>{c.off=!c.off;changed()}),ibtn('trash','Delete',()=>{hush();S.clues.splice(i,1);unask(c);changed()}));k.push(d)});
    if(S.clues.length)k.push(P(HERE?'Your map saves by itself.':'Sharing sends a snapshot. Send a new one after each clue.','mut'));
  }
  B.replaceChildren(...k);
}
const unask=c=>{if(c.key&&!S.clues.some(x=>x.key===c.key))S.asked=S.asked.filter(a=>a!==c.key)};
function changed(){save();drawMarks();redraw();render()}

/* ---------- Share link: the whole map lives in the URL ---------- */
const pipe=async(d,T)=>new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(T)).arrayBuffer());
function slim(c,tol,all){const o={...c};if(all)tol=0;else{
  if(c.t==='match'){const vs=c.pts.map(vec),k=nearest(vec(c.a),vs);o.pts=[k,...neighbours(k,vs)].map(i=>c.pts[i])}
  if(c.t==='tent'&&c.pts){if(c.pick<0){delete o.pts}else{const cr=Math.cos(c.r/R),a=vec(c.a);o.pts=[c.pts[c.pick],...c.pts.filter((p,i)=>i!==c.pick&&dot(vec(p),a)>=cr)];o.pick=0}}}
  if(o.pts)o.pts=pack(o.pts);for(const k of['rings','lines'])if(o[k])o[k]=o[k].map(l=>pack(tol?simplify(l,tol):l));return o}
async function shareUrl(){
  let s;for(const tol of[0,.0002,.0006,.002]){const z=await pipe(JSON.stringify({...S,style:undefined,clues:S.clues.map(c=>slim(c,tol))}),new CompressionStream('deflate-raw'));s='';z.forEach(b=>s+=String.fromCharCode(b));if(s.length<6000)break}
  return location.href.split('#')[0]+'#m='+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function share(){
  let url;try{url=await shareUrl()}catch{return toast('This browser can\'t make a share link')}
  if(location.protocol==='file:')toast('Friends can only open this once the page is on a website');
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{return await navigator.share({title:'Hide + Seek map',url})}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(url);if(location.protocol!=='file:')toast('Link copied')}
  catch{const i=el('input',{value:url,readOnly:true});i.setAttribute('aria-label','Share link');modal(el('div',{className:'box'},el('h2',{textContent:'Copy this link'}),i,btn('Done',()=>$('#dlg').close(),'pri')));i.select()}
}
async function fromLink(){
  const m=location.hash.match(/^#m=([\w-]+)$/);if(!m)return;
  try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
  try{
    const raw=Uint8Array.from(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const n=clean(JSON.parse(new TextDecoder().decode(await pipe(raw,new DecompressionStream('deflate-raw')))));
    if(S.clues.length&&!await ask('Open the shared map?','It replaces the map you have now.','Open it'))return;
    if(act)stop();n.style=S.style;S=n;stations=null;if(S.view)map.setView(S.view.slice(0,2),S.view[2]);changed();toast('Shared map loaded');
  }catch{toast('That share link is broken')}
}
addEventListener('hashchange',fromLink);

/* ---------- Search ---------- */
let sq=0;$('#find').onsubmit=async e=>{e.preventDefault();const q=$('#place').value.trim(),box=$('#results'),my=++sq;if(!q)return;$('#place').blur();
  box.hidden=false;box.replaceChildren(el('div',{className:'busy',style:'margin:12px'}));
  let o;try{o=HERE?await HERE.search(q):(await nominatim('search?format=jsonv2&limit=6&polygon_geojson=1&polygon_threshold=0.0005&accept-language=en&q='+encodeURIComponent(q))).map(x=>({n:x.display_name,b:x.boundingbox.map(Number),p:[+x.lat,+x.lon],rings:rings(x.geojson),name:x.name}))}
  catch{try{const j=await(await fetch('https://photon.komoot.io/api/?limit=6&q='+encodeURIComponent(q))).json();o=j.features.map(x=>{const c=x.geometry.coordinates,t=x.properties.extent,p=x.properties;return{n:[p.name,p.state,p.country].filter(Boolean).join(', '),p:[c[1],c[0]],b:t?[t[3],t[1],t[0],t[2]]:null,rings:[],name:p.name}})}catch{box.replaceChildren(P('Search isn\'t answering. Try again in a minute.','mut box'));return}}
  if(my!==sq)return;if(!o.length)return box.replaceChildren(P('No match for "'+q+'".','mut box'));
  const go=x=>x.b&&x.b.every(Number.isFinite)?fit([[x.b[0],x.b[2]],[x.b[1],x.b[3]]]):map.setView(x.p,14);
  box.replaceChildren(...o.map(x=>el('button',{type:'button',className:'pickrow',onclick:()=>{go(x);
    if(act||!x.rings.length)return box.hidden=true;
    box.replaceChildren(el('div',{className:'box'},el('h2',{textContent:x.name}),P('Use its border as your play area?','mut'),el('div',{className:'row'},btn('Just look',()=>box.hidden=true),btn('Use as play area',()=>{box.hidden=true;S.clues=S.clues.filter(c=>c.label!=='Play area');S.clues.unshift({t:'area',label:'Play area',cat:'',name:x.name,yes:true,off:false,rings:x.rings});stations=null;changed();toast('Play area set to '+x.name)},'pri'))))}},icon(x.rings.length?'polygon':'pin'),el('span',{textContent:x.n}))))};

/* ---------- Wiring ---------- */
const sheet=$('#sheet'),SNAP={peek:()=>88,half:()=>innerHeight*.46,full:()=>innerHeight-84};
function snap(p){sheet.dataset.pos=p;if(!wide())document.documentElement.style.setProperty('--sheet',Math.round(SNAP[p]())+'px');else document.documentElement.style.removeProperty('--sheet')}
{let y0=null,h0,moved;const g=$('#grip');
 g.onpointerdown=e=>{y0=e.clientY;h0=sheet.offsetHeight;moved=false;g.setPointerCapture(e.pointerId);sheet.classList.add('drag')};
 g.onpointermove=e=>{if(y0===null)return;if(Math.abs(e.clientY-y0)>4)moved=true;document.documentElement.style.setProperty('--sheet',Math.max(70,Math.min(innerHeight-70,h0+y0-e.clientY))+'px')};
 g.onpointerup=g.onpointercancel=()=>{if(y0===null)return;y0=null;sheet.classList.remove('drag');const h=sheet.offsetHeight;if(moved)snap(Object.keys(SNAP).sort((a,b)=>Math.abs(SNAP[a]()-h)-Math.abs(SNAP[b]()-h))[0]);else snap({peek:'half',half:'full',full:'peek'}[sheet.dataset.pos])};
 g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();snap({peek:'half',half:'full',full:'peek'}[sheet.dataset.pos])}}}
addEventListener('resize',()=>snap(sheet.dataset.pos));snap('half');
document.querySelectorAll('#tabs [data-t]').forEach(b=>b.onclick=()=>{if(act)return;if(tab===b.dataset.t)cat=null;tab=b.dataset.t;if(sheet.dataset.pos==='peek')snap('half');render();$('#body').scrollTop=0});
$('#undo').onclick=()=>{if(act)return stop();const h=hist.pop();if(h){last=h;[S.clues,S.asked]=JSON.parse(h);toast('Undone');changed()}};
$('#gps').onclick=()=>locate(p=>{meLayer.clearLayers();ring(p,.05,'#2f6bff',{weight:1,fill:true,fillOpacity:.15}).addTo(meLayer);dotAt(p,{fillColor:'#2f6bff',radius:8,weight:3}).addTo(meLayer)});
$('#style').onclick=()=>{const d=modal(el('div',{className:'box'},el('h2',{textContent:'Map style'}),...Object.entries(STYLES).map(([k,n])=>el('button',{type:'button',className:'pickrow',onclick:()=>{S.style=k;save();setBase();redraw();$('#dlg').close()}},icon(k===S.style?'check':'layers'),el('span',{textContent:n})))))};
if(HERE){$('#gps').hidden=true;$('#place').placeholder='Search the Bay Area';$('#offline').querySelector('b').textContent='The map didn\'t load';$('#offline').querySelector('span').textContent='Check your connection, then reload the page.';
  HERE.sync(()=>JSON.stringify({...S,clues:S.clues.map(c=>slim(c,0,true))}),v=>{try{const n=clean(JSON.parse(v));if(act)return;S=n;last=snapS();stations=null;setBase();if(S.view)map.setView(S.view.slice(0,2),S.view[2]);changed()}catch{}})}
render();drawMarks();redraw();fromLink();

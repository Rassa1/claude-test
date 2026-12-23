const fs=require('fs'),zlib=require('zlib');const J=f=>JSON.parse(fs.readFileSync(f+'.json')).elements||JSON.parse(fs.readFileSync(f+'.json'));
const {QUESTIONS,STATION}=new Function(fs.readFileSync(process.argv[2]||'../src/cards.js','utf8')+';return{QUESTIONS,STATION}')();
const r5=x=>Math.round(x*1e5)/1e5;
const miles=(a,b)=>{const k=Math.PI/180,x=(b[1]-a[1])*k*Math.cos((a[0]+b[0])/2*k),y=(b[0]-a[0])*k;return Math.hypot(x,y)*3958.8};
const simp=(pts,tol)=>{if(pts.length<3)return pts;const cx=.79,keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];while(st.length){const[a,b]=st.pop(),[y1,x1]=pts[a],dx=(pts[b][1]-x1)*cx,dy=pts[b][0]-y1,l=dx*dx+dy*dy;let m=0,k=0;for(let i=a+1;i<b;i++){const px=(pts[i][1]-x1)*cx,py=pts[i][0]-y1,t=l?Math.max(0,Math.min(1,(px*dx+py*dy)/l)):0,d=Math.hypot(px-t*dx,py-t*dy);if(d>m){m=d;k=i}}if(m>tol){keep[k]=1;st.push([a,k],[k,b])}}return pts.filter((_,i)=>keep[i])};
const out={};
// places
const poi={},NAMES={},conds=f=>[...f.matchAll(/\[(\w+)(?:(=|~)"?([^\]"]+)"?)?\]/g)].map(m=>[m[1],m[2],m[3]]);
const els=J('poi');
for(const q of QUESTIONS)for(const o of q.opts)if(o.f&&!o.f.includes('{b}')&&!poi[o.f]){NAMES[o.f]=o.n.toLowerCase();const C=conds(o.f),nodeOnly=o.f.startsWith('node');
  poi[o.f]=els.filter(e=>(!nodeOnly||e.type==='node')&&C.every(([k,op,v])=>{const t=(e.tags||{})[k];return t!==undefined&&(!op||(op==='='?t===v:new RegExp(v).test(t)))}))
   .filter(e=>!(e.tags.disused||e.tags.abandoned)).map(e=>{const c=e.center||e;return[r5(c.lat),r5(c.lon),e.tags['name:en']||e.tags.name||'',e.tags.iata]});
  if(o.f.includes('iata'))poi[o.f]=poi[o.f].filter(p=>['SFO','OAK','SJC'].includes(p[3]));poi[o.f]=poi[o.f].map(p=>p.slice(0,3));console.log(o.n,poi[o.f].length,poi[o.f].slice(0,3).map(p=>p[2]).join(' | '))}
out.poi=poi;
// lines
const src={'High-speed rail line':'hsr','1st admin. border':'b4','2nd admin. border':'bord','Body of water':'water','Coastline':'coast'},lines={};
for(const o of QUESTIONS.find(q=>q.id==='measure').opts)if(o.k==='line'){const L=[];if(src[o.n])for(const x of J(src[o.n]))for(const g of x.geometry?[x.geometry]:(x.members||[]).map(m=>m.geometry).filter(Boolean)){let run=[];for(const q of[...g,null]){if(q)run.push([r5(q.lat),r5(q.lon)]);else{if(run.length>1)L.push(simp(run,.00006));run=[]}}}lines[o.f]=L;console.log(o.n,L.length,L.flat().length)}
out.lines=lines;
// routes
const N=new Map(J('stops').filter(e=>e.type==='node').map(e=>[e.id,[r5(e.lat),r5(e.lon)]])),R=[],seen=new Set();let none=0;
for(const f of['r_subway','r_train','r_light_rail','r_tram','r_ferry','r_monorail','r_bus1','r_bus2'])for(const e of J(f)){if(seen.has(e.id))continue;seen.add(e.id);const ns=e.members.filter(m=>m.type==='node'&&N.has(m.ref));let s=ns.filter(m=>/^stop/.test(m.role));if(s.length<2)s=ns.filter(m=>/platform/.test(m.role));if(s.length<2)s=ns;const o=[];for(const m of s){const p=N.get(m.ref);if(!o.some(q=>miles(q,p)<.05))o.push(p)}if(o.length<2){none++;continue}R.push([e.id,e.tags.name||[e.tags.network,e.tags.ref].filter(Boolean).join(' ')||'Unnamed line',e.tags.route,o])}
out.routes=R;console.log('routes',R.length,'no stops',none,R.filter(r=>r[2]!=='bus').map(r=>r[1]).slice(0,30).join(' | '));
// regions
const adm=new Map(J('adm').map(e=>[e.id,e.tags.admin_level])),rg={4:[],6:[],8:[],10:[]};
for(const x of J('regions_raw')){const f=r=>r.map(([a,b])=>[r5(b),r5(a)]),g=x.geojson,rs=g.type==='Polygon'?g.coordinates.map(f):g.coordinates.flat().map(f);const near=rs.filter(r=>r.some(p=>p[0]>37.1&&p[0]<38.2&&p[1]>-122.72&&p[1]<-121.6));rg[adm.get(x.osm_id)].push([x.name,near])}
const sf=rg[6].find(x=>x[0].includes('San Francisco'));rg[8].push(['San Francisco',sf[1]]);out.regions=rg;console.log('regions',Object.entries(rg).map(([k,v])=>k+':'+v.length+'/'+v.map(x=>x[1].flat().length).reduce((a,b)=>a+b)).join(' '),rg[8].map(x=>x[0]).join(', '));
out.towns=J('places').map(e=>[r5(e.lat),r5(e.lon),e.tags['name:en']||e.tags.name,e.tags.place==='neighbourhood'?'neighborhood':e.tags.place]);
const idx={},bufs=[];let off=0;for(const[k,v]of Object.entries(out)){const z=zlib.gzipSync(JSON.stringify(v),{level:9});idx[k]=[off,z.length];off+=z.length;bufs.push(z);console.log(k,z.length)}
const h=Buffer.from(JSON.stringify(idx)),n=Buffer.alloc(4);n.writeUInt32LE(h.length);fs.writeFileSync('site/map/places.bin',Buffer.concat([n,h,...bufs]));
// tile ranges + styles
const T={};for(const f of fs.readdirSync('site/map')){if(!f.startsWith('z'))continue;const b=fs.readFileSync('site/map/'+f),k=b.readUInt32LE(0);const ks=Object.keys(JSON.parse(b.subarray(4,4+k))).map(s=>s.split('/').map(Number));const xs=ks.map(a=>a[1]),ys=ks.map(a=>a[2]);T[f.slice(0,-4)]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]}
const ST={};for(const n of['bright','dark']){const j=JSON.parse(fs.readFileSync(n+'.json'));j.layers=j.layers.filter(l=>l.source!=='ne2_shaded'&&l['source-layer']!=='building');j.sources={openmaptiles:{type:'vector',tiles:['bay://x/{z}/{x}/{y}'],minzoom:8,maxzoom:14,bounds:[-122.62,37.2,-121.72,38.1]}};j.glyphs='bay://x/glyph/{fontstack}/{range}';j.sprite='bay://x/sprite';ST[n]=j}
fs.writeFileSync('consts.js','const TILES='+JSON.stringify(T)+',STYLE_JSON='+JSON.stringify(ST)+',NAMES='+JSON.stringify(NAMES)+';\n');

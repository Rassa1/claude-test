/* Bay Area build: map tiles, places and borders come from files beside the page, so nothing outside is contacted */
const LOCAL=(()=>{
  const packs=new Map(),BOX=[[37.20,-122.62],[38.10,-121.72]];
  const pack=n=>{if(!packs.has(n))packs.set(n,(async()=>{for(let i=0;;i++)try{const r=await fetch('map/'+n+'.bin');if(!r.ok)throw Error(r.status);const b=await r.arrayBuffer(),k=new DataView(b).getUint32(0,true);
    return{b,o:4+k,i:JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,k)))}}catch(e){if(i>1){packs.delete(n);throw e}await new Promise(r=>setTimeout(r,500*(i+1)))}})());return packs.get(n)};
  const read=async(n,key)=>{const p=await pack(n),e=p.i[key];if(!e||!e[1])return new ArrayBuffer(0);return new Response(new Blob([new Uint8Array(p.b,p.o+e[0],e[1])]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()};
  maplibregl.addProtocol('bay',async q=>{
    const u=decodeURIComponent(q.url.slice(8)),t=u.match(/^(\d+)\/(\d+)\/(\d+)$/); // bay://x/...
    if(t){if(+t[1]<8)return{data:new ArrayBuffer(0)};const[z,x,y]=t.slice(1).map(Number),n=z<12?'z'+z:`z${z}_${x>>3}_${y>>3}`;if(!TILES[n]||x<TILES[n][0]||x>TILES[n][1]||y<TILES[n][2]||y>TILES[n][3])return{data:new ArrayBuffer(0)};return{data:await read(n,u)}}
    const d=await read('base',u.replace(/^glyph\//,''));
    return{data:q.type==='json'?JSON.parse(new TextDecoder().decode(d)):d};
  });
  const cache={},data=k=>cache[k]||(cache[k]=read('places',k).then(b=>JSON.parse(new TextDecoder().decode(b))).catch(e=>{delete cache[k];throw e}));
  const within=(b,la,lo)=>la>=b.getSouth()&&la<=b.getNorth()&&lo>=b.getWest()&&lo<=b.getEast();
  const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'');
  return{BOX,
    style:k=>STYLE_JSON[k],
    places:async(f,b)=>((await data('poi'))[f]||[]).filter(p=>within(b,p[0],p[1])).map(p=>({lat:p[0],lon:p[1],tags:{name:p[2]}})),
    lines:async(f,b)=>((await data('lines'))[f]||[]).map(l=>({geometry:l.map(p=>within(b,...p)?{lat:p[0],lon:p[1]}:null)})),
    routes:async a=>{const r=await data('routes');return r.map(x=>({x,m:Math.min(...x[3].map(p=>miles(a,p)))})).filter(o=>o.m<.5).map(({x})=>({id:x[0],tags:{name:x[1],route:x[2]}}))},
    stops:async id=>(await data('routes')).find(x=>x[0]===id)[3].map(p=>({lat:p[0],lon:p[1]})),
    region:async(a,z)=>{const r=(await data('regions'))[{5:4,8:6,10:8,12:10}[z]]||[];const x=r.find(x=>inside(a[0],a[1],x[1]));return x&&{name:x[0],rings:x[1]}},
    search:async q=>{
      const w=plain(q).split(/\s+/),[rg,pt,poi]=await Promise.all([data('regions'),data('towns'),data('poi')]),o=[];
      const add=(n,s,x)=>{const t=plain(n);if(!w.every(k=>t.includes(k)))return;const e=t===plain(q)?0:t.startsWith(w[0])?1:t.includes(' '+w[0])?2:3;o.push({n:n+', '+s,name:n,s:e*10+x.k,...x})};
      for(const[l,s,k]of[[8,'city',0],[6,'county',1],[10,'district',2]])for(const x of rg[l]||[])add(x[0],s,{k,rings:x[1]});
      for(const x of pt)add(x[2],x[3],{k:3,p:[x[0],x[1]],rings:[]});
      for(const[f,l]of Object.entries(poi))for(const x of l)if(x[2])add(x[2],NAMES[f],{k:f===STATION?4:6,p:[x[0],x[1]],rings:[]});
      const seen=new Set();return o.sort((a,b)=>a.s-b.s||a.n.length-b.n.length).filter(x=>!seen.has(x.n)&&seen.add(x.n)).slice(0,8).map(x=>{if(!x.p){const b=L.latLngBounds(x.rings.flat());x.p=[b.getCenter().lat,b.getCenter().lng];x.b=[b.getSouth(),b.getNorth(),b.getWest(),b.getEast()]}return x});
    },
    // Private to whoever is viewing, and follows them between devices
    async sync(get,put){
      const T=s=>{try{return+localStorage.getItem('hideseek-t')||0}catch{return 0}};let ready=false,doc,busy=false,want=false,timer,edited=false;
      const push=async()=>{if(!ready)return;if(busy){want=true;return}busy=true;want=false;try{await doc.set({v:get(),t:T()})}catch(e){if(!this.warned){this.warned=true;toast('Couldn\'t save to your account. Your map is still saved on this device.')}}busy=false;if(want)push()};
      this.touch=()=>{edited=true;try{localStorage.setItem('hideseek-t',Date.now())}catch{}clearTimeout(timer);timer=setTimeout(push,1200)};
      addEventListener('visibilitychange',()=>{if(document.hidden&&edited){clearTimeout(timer);push()}});
      try{if(!window.claude)return;const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);if(!db||!user)return;const id=await user.id();if(!id)return;
        doc=db.doc('data/users/'+id+'/game');const s=await doc.get();if(s.metadata&&s.metadata.fromCache&&!s.exists)return;
        if(s.exists&&!edited&&s.data().t>T()){put(s.data().v);try{localStorage.setItem('hideseek-t',s.data().t)}catch{}}
        ready=true;if(edited)push()}catch{}
    }};
})();

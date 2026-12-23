// Packs src/ and vendor/ into one self-contained index.html: node build.mjs
import{readFileSync as r,writeFileSync as w}from'node:fs';
const f=p=>r(new URL(p,import.meta.url),'utf8'),safe=s=>s.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--').replace(/\/\/# sourceMappingURL.*$/gm,'');
const font=r(new URL('vendor/figtree.woff2',import.meta.url)).toString('base64');
const art=JSON.parse(f('src/art.json'));
const css=f('vendor/leaflet.css').replace(/url\(images\/[^)]*\)/g,'none')+`@font-face{font-family:Figtree;font-weight:300 900;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}\n`+f('src/app.css');
const icon='<link rel="icon" href="data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${art.logo}</svg>`)+'">';
const libs=['leaflet.js','maplibre-gl.js','leaflet-maplibre-gl.js'].map(x=>safe(f('vendor/'+x))).join('\n;\n');
const app='{const ART='+safe(JSON.stringify(art))+';\n'+safe(f('src/cards.js')+f('src/app.js'))+'}';
const put=(s,k,v)=>{if(!s.includes(k))throw Error('missing '+k);return s.replace(k,()=>v)};
let h=f('src/index.html');h=put(h,'<!--ICON-->',icon);h=put(h,'/*CSS*/',css);h=put(h,'/*VENDOR*/',libs);h=put(h,'/*APP*/',app);
w(new URL('index.html',import.meta.url),h);console.log('index.html',Math.round(h.length/1024)+' KB');

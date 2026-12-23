import os,json,struct,urllib.request,gzip,shutil
shutil.rmtree('site/map',ignore_errors=True);os.makedirs('site/map')
G={}
for f in os.listdir('s'):
    z,x,y=map(int,f.split('_'))
    if z<8:continue
    k=f'z{z}' if z<12 else f'z{z}_{x>>3}_{y>>3}'
    G.setdefault(k,[]).append((f'{z}/{x}/{y}',open('s/'+f,'rb').read()))
def w(name,items):
    idx={};b=b''
    for k,d in items:idx[k]=[len(b),len(d)];b+=d
    h=json.dumps(idx,separators=(',',':')).encode();open('site/map/'+name+'.bin','wb').write(struct.pack('<I',len(h))+h+b)
for k,v in G.items():w(k,v)
def get(u):
    try:return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=20).read()
    except Exception as e:print(u,e);return b''
os.makedirs('f',exist_ok=True);it=[]
for font in('Noto Sans Regular','Noto Sans Italic','Noto Sans Bold'):
    for r in('0-255','256-511','512-767','7680-7935','8192-8447'):
        p=f'f/{font}_{r}'
        if not os.path.exists(p):open(p,'wb').write(get('https://tiles.openfreemap.org/fonts/'+font.replace(' ','%20')+f'/{r}.pbf'))
        it.append((f'{font}/{r}',gzip.compress(open(p,'rb').read(),9)))
for s in('.json','.png','@2x.json','@2x.png'):
    p='f/sprite'+s
    if not os.path.exists(p):open(p,'wb').write(get('https://tiles.openfreemap.org/sprites/ofm_f384/ofm'+s))
    it.append(('sprite'+s,gzip.compress(open(p,'rb').read(),9)))
w('base',it)
L=os.listdir('site/map');sz=[os.path.getsize('site/map/'+f) for f in L];print(len(L),sum(sz)/1e6,max(sz)/1e6,os.path.getsize('site/map/base.bin'))

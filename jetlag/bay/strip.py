import gzip,os,json,struct,re,sys
from multiprocessing import Pool
used=set(re.findall(r'"([a-z_:]+)"',open('bright.json').read()+open('dark.json').read()))|{'name:latin','name:nonlatin','name:en','name_en','name'}
def rv(b,i):
    r=s=0
    while 1:
        c=b[i];i+=1;r|=(c&127)<<s;s+=7
        if c<128:return r,i
def wv(n):
    o=bytearray()
    while n>127:o.append(n&127|128);n>>=7
    o.append(n);return bytes(o)
def fields(b):
    i=0
    while i<len(b):
        k,i=rv(b,i);t=k&7;f=k>>3
        if t==0:v,i=rv(b,i)
        elif t==2:n,i=rv(b,i);v=b[i:i+n];i+=n
        elif t==5:v=b[i:i+4];i+=4
        else:v=b[i:i+8];i+=8
        yield f,t,v
def put(f,t,v):
    return wv(f<<3|t)+(wv(v) if t==0 else wv(len(v))+v if t==2 else v)
def layer(b,z):
    F=list(fields(b));name=next(v for f,t,v in F if f==1).decode()
    if name in('housenumber','building'):return b'',name
    keys=[v.decode() for f,t,v in F if f==3];vals=[v for f,t,v in F if f==4]
    nk,nv,ko,vo={},{},[],[]
    out=[];feats=0
    for f,t,v in F:
        if f!=2:continue
        o=b''
        for g,u,w in fields(v):
            if g==1:continue # feature id
            if g==2:
                i=0;tg=[]
                while i<len(w):a,i=rv(w,i);tg.append(a)
                n=b''
                for a,c in zip(tg[::2],tg[1::2]):
                    k=keys[a]
                    if k not in used:continue
                    if k not in nk:nk[k]=len(nk);ko.append(k)
                    if vals[c] not in nv:nv[vals[c]]=len(nv);vo.append(vals[c])
                    n+=wv(nk[k])+wv(nv[vals[c]])
                if n:o+=put(2,2,n)
            else:o+=put(g,u,w)
        out.append(put(2,2,o));feats+=1
    if not feats:return b'',name
    r=put(1,2,name.encode())+b''.join(out)+b''.join(put(3,2,k.encode()) for k in ko)+b''.join(put(4,2,v) for v in vo)
    for f,t,v in F:
        if f in(5,15):r+=put(f,t,v)
    return put(3,2,r),name
def do(fn):
    d=open('t/'+fn,'rb').read()
    if d[:2]==b'\x1f\x8b':d=gzip.decompress(d)
    z=int(fn.split('_')[0]);o=b'';sz={}
    for f,t,v in fields(d):
        if f==3:r,n=layer(v,z);o+=r;sz[n]=len(gzip.compress(r,6)) if r else 0
    c=gzip.compress(o,9,mtime=0) if o else b''
    open('s/'+fn,'wb').write(c);return z,len(c),sz
if __name__=='__main__':
    os.makedirs('s',exist_ok=True);L=[f for f in os.listdir('t') if int(f.split('_')[0])>=7]
    S={};N={}
    with Pool() as p:
        for z,n,sz in p.imap_unordered(do,L,20):
            S[z]=S.get(z,0)+n
            if z==14:
                for k,v in sz.items():N[k]=N.get(k,0)+v
    print({k:round(v/1e6,1) for k,v in sorted(S.items())},round(sum(S.values())/1e6,1));print({k:round(v/1e6,1) for k,v in sorted(N.items(),key=lambda a:-a[1])})

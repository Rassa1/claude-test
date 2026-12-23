import json,math,sys,os,subprocess
from concurrent.futures import ThreadPoolExecutor
import urllib.request
B=(37.20,-122.62,38.10,-121.72)
T=json.load(open('planet.json'))['tiles'][0]
def xy(la,lo,z):
    n=2**z;return int((lo+180)/360*n),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
L=[]
for z in range(0,15):
    x0,y1=xy(B[0],B[1],z);x1,y0=xy(B[2],B[3],z)
    p=1 if z<11 else 0
    n=2**z
    L+=[(z,x,y) for x in range(max(0,x0-p),min(n-1,x1+p)+1) for y in range(max(0,y0-p),min(n-1,y1+p)+1)]
def get(t):
    f='t/%d_%d_%d'%t
    if os.path.exists(f):return
    for i in range(4):
        try:
            r=urllib.request.Request(T.format(z=t[0],x=t[1],y=t[2]),headers={'Accept-Encoding':'gzip','User-Agent':'Mozilla/5.0'})
            with urllib.request.urlopen(r,timeout=20) as h:d=h.read()
            open(f+'.p','wb').write(d);os.rename(f+'.p',f);return
        except Exception as e:err=e
    print(t,err)
print(len(L))
with ThreadPoolExecutor(12) as e:list(e.map(get,L))
s={}
for t in L:
    f='t/%d_%d_%d'%t
    if os.path.exists(f):a=s.setdefault(t[0],[0,0]);a[0]+=1;a[1]+=os.path.getsize(f)
print(T,s,sum(a[1] for a in s.values())/1e6,'MB')

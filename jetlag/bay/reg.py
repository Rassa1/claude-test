import json,urllib.request,time
E=[e for e in json.load(open('adm.json'))['elements'] if e['type']=='relation'];out=[]
for i in range(0,len(E),40):
    ids=','.join('R%d'%e['id'] for e in E[i:i+40])
    r=urllib.request.Request('https://nominatim.openstreetmap.org/lookup?format=jsonv2&polygon_geojson=1&polygon_threshold=0.0002&accept-language=en&osm_ids='+ids,headers={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) Chrome/143'})
    out+=json.load(urllib.request.urlopen(r,timeout=40));time.sleep(1.5)
json.dump(out,open('regions_raw.json','w'));print(len(E),len(out),{x['geojson']['type'] for x in out})

import urllib.request,urllib.parse,time,os,json
U="https://maps.mail.ru/osm/tools/overpass/api/interpreter"; C="1.255,103.805,1.322,103.895"
Q={"land":f'(way["landuse"~"commercial|retail|residential|construction|industrial|port|railway|brownfield|greenfield"]({C});relation["landuse"~"commercial|retail|residential|construction|industrial|port"]({C});way["amenity"="parking"]({C});way["highway"="pedestrian"]["area"="yes"]({C});way["place"="square"]({C}););out geom;',
"foot":f'way["highway"~"^(footway|path|cycleway|pedestrian)$"][!"bridge"][!"tunnel"]({C});out geom;',
"sport":f'way["leisure"~"pitch|track"]({C});out geom;'}
la=[1.235,1.262,1.29,1.318,1.348]; lo=[103.765,103.795,103.825,103.855,103.885,103.915,103.945]
for i in range(4):
    for j in range(6):
        if 103.805<=lo[j] and lo[j+1]<=103.895 and 1.255<=la[i] and la[i+1]<=1.322: continue
        b=f"{la[i]},{lo[j]},{la[i+1]},{lo[j+1]}"; Q[f"ring_{i}{j}"]=f'way["building"]["building"!~"roof|shed|garage|hut"]({b});out geom;'
for k,q in Q.items():
    if os.path.exists(k+".json"):continue
    for t in range(6):
        try:
            r=urllib.request.Request(U,urllib.parse.urlencode({"data":"[out:json][timeout:120];"+q}).encode(),{"User-Agent":"sg-flight-sim-build/1.0"})
            d=urllib.request.urlopen(r,timeout=130).read(); json.loads(d); open(k+".json","wb").write(d); print(k,len(d),flush=True);break
        except Exception as e: print(k,str(e)[:60],flush=True);time.sleep(6)
    time.sleep(1)
print("ALLDONE",flush=True)

import urllib.request,urllib.parse,time,os,math,concurrent.futures as cf
U="https://maps.mail.ru/osm/tools/overpass/api/interpreter"
C="1.255,103.805,1.322,103.895"; W="1.225,103.70,1.375,104.01"; I="1.13,103.55,1.50,104.15"
Q={
"build":f'(way["building"]({C});relation["building"]({C}););out geom;',
"parts":f'(way["building:part"]({C}););out geom;',
"outer":f'(way["building"]["building:levels"~"^([89]|[1-9][0-9])$"]({W});way["building"]["height"~"^[3-9][0-9]|^[12][0-9][0-9]"]({W}););out geom;',
"coast":f'way["natural"="coastline"]({I});out geom;',
"water":f'(way["natural"="water"]({W});relation["natural"="water"]({W});way["waterway"="riverbank"]({W}););out geom;',
"roads":f'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|residential|unclassified|service)$"]({C});out geom;',
"paths":f'way["highway"~"^(pedestrian|footway)$"]["bridge"]({C});out geom;',
"oroads":f'way["highway"~"^(motorway|trunk|primary|secondary)$"]({W});out geom;',
"green":f'(way["leisure"~"park|garden|golf_course|pitch|track|swimming_pool|nature_reserve"]({C});relation["leisure"~"park|garden|golf_course"]({C});way["landuse"~"grass|forest|recreation_ground|cemetery|meadow"]({C});relation["landuse"~"grass|forest"]({C});way["natural"~"wood|scrub|grassland|beach|sand"]({C});relation["natural"~"wood|scrub|beach"]({C}););out geom;',
"trees":f'node["natural"="tree"]({C});out;',
"piers":f'(way["man_made"~"pier|breakwater"]({W});way["place"~"island|islet"]({W}););out geom;',
}
for k,q in Q.items():
    if os.path.exists(k+".json") and os.path.getsize(k+".json")>2000: continue
    for t in range(4):
        try:
            r=urllib.request.Request(U,urllib.parse.urlencode({"data":"[out:json][timeout:170];"+q}).encode(),{"User-Agent":"sg-flight-sim-build/1.0"})
            d=urllib.request.urlopen(r,timeout=180).read()
            if b'"remark"' in d[-600:]: print(k,d[-400:],flush=True)
            open(k+".json","wb").write(d);print(k,len(d),flush=True);break
        except Exception as e: print(k,e,flush=True);time.sleep(8)
    time.sleep(2)
def T(z,la,lo):
    n=2**z;return (lo+180)/360*n,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
z=13;x0,y0=map(int,T(z,1.50,103.55));x1,y1=map(int,T(z,1.10,104.15))
print("tiles",x0,x1,y0,y1,flush=True)
os.makedirs("t",exist_ok=True)
def g(p):
    x,y=p;f=f"t/{z}_{x}_{y}.jpg"
    if os.path.exists(f):return 1
    for _ in range(4):
        try:
            d=urllib.request.urlopen(urllib.request.Request(f"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",headers={"User-Agent":"sg-flight-sim-build/1.0"}),timeout=30).read()
            open(f,"wb").write(d);return 1
        except Exception as e: err=e;time.sleep(1)
    print(p,err,flush=True);return 0
with cf.ThreadPoolExecutor(6) as ex: print("got",sum(ex.map(g,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)])),flush=True)
print("ALLDONE",flush=True)

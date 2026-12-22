"""Turns raw OpenStreetMap JSON + Sentinel-2 tiles (see fetch_map.py) into the compact files in public/data.
Usage: python bake_map.py <raw dir> <output dir>    (needs pillow numpy shapely)"""
import json,math,sys,struct,random,re,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import polygonize,linemerge,unary_union
from shapely.strtree import STRtree
from shapely import make_valid
Image.MAX_IMAGE_PIXELS=None
RAW,OUT=sys.argv[1],sys.argv[2]; random.seed(7); np.random.seed(7)
LAT,LON=1.2835,103.8585; KX=111319.5*math.cos(math.radians(LAT)); KZ=110574
P=lambda la,lo:((lo-LON)*KX,-(la-LAT)*KZ)
def load(n): return json.load(open(f"{RAW}/{n}.json"))["elements"]
def line(e): return [P(p["lat"],p["lon"]) for p in e["geometry"] if p]
def polys(e):
    """outer polygons with holes"""
    if e["type"]=="way":
        l=line(e); return [Polygon(l)] if len(l)>3 and l[0]==l[-1] else []
    o,i=[],[]
    for m in e.get("members",[]):
        if m["type"]=="way" and m.get("geometry"):
            l=line(m)
            if len(l)>1:(i if m.get("role")=="inner" else o).append(LineString(l))
    def rings(ls):
        if not ls:return []
        m=linemerge(ls); return [Polygon(g.coords) for g in getattr(m,"geoms",[m]) if g.is_ring and len(g.coords)>3]
    R=[]
    I=[p for p in rings(i) if p.is_valid]
    for p in rings(o):
        if not p.is_valid:p=p.buffer(0)
        for h in I:
            if p.intersects(h):p=p.difference(h)
        R+=[g for g in getattr(p,"geoms",[p]) if g.geom_type=="Polygon"]
    return R
def flat(g):
    if g.is_empty:return []
    return [g] if g.geom_type=="Polygon" else [x for q in getattr(g,"geoms",[]) for x in flat(q)]

# ---------------------------------------------------------------- extents (metres, x east / z south)
CORE=(-5120,-3840,5120,3840)            # x0,z0,x1,z1  -> 4096x3072 @2.5 m
FAR=(-30720,-20480,30720,20480)         # -> 3072x2048 @20 m
# ---------------------------------------------------------------- land
ls=[LineString(line(e)) for e in load("coast")]
m=linemerge(ls); land=[]
for g in getattr(m,"geoms",[m]):
    c=list(g.coords)
    if g.is_ring: land.append(Polygon(c).buffer(0))
    else:
        a,b=c[0],c[-1]; big=60000
        if math.dist(a,b)<400: land.append(Polygon(c).buffer(0)); continue
        z=-big if b[0]>a[0] else big
        print("open chain",[round(v) for v in a+b],len(c))
        land.append(Polygon(c+[(b[0],z),(a[0],z)]).buffer(0))
land=[p for g in land for p in flat(g)]
water=[p for e in load("water") for p in polys(e) if p.area>1500]
piers=[]
for e in load("piers"):
    if e["tags"].get("man_made"):
        l=line(e); piers+= [Polygon(l)] if len(l)>3 and l[0]==l[-1] else [LineString(l).buffer(4)]
def raster(ext,w,h,items,ss=1):
    im=Image.new("L",(w*ss,h*ss),0); d=ImageDraw.Draw(im); sx=w*ss/(ext[2]-ext[0]); sz=h*ss/(ext[3]-ext[1])
    T=lambda c:[((x-ext[0])*sx,(z-ext[1])*sz) for x,z in c]
    for g,v in items:
        for p in flat(g):
            holes=[T(r.coords) for r in p.interiors]
            if holes:
                mk=Image.new("1",im.size,0); q=ImageDraw.Draw(mk); q.polygon(T(p.exterior.coords),fill=1)
                for r in holes:q.polygon(r,fill=0)
                im.paste(v,mask=mk)
            else: d.polygon(T(p.exterior.coords),fill=v)
    return im.resize((w,h),Image.BOX) if ss>1 else im
def edt(mask):
    """approximate signed distance by repeated blur-free chamfer (numpy two-pass on small ints)"""
    from math import sqrt
    INF=1e6; h,w=mask.shape
    def dist(b):
        d=np.where(b,0,INF).astype(np.float32); idx=np.arange(w,dtype=np.float32)
        # exact in x
        l=np.where(b,idx,-INF); l=np.maximum.accumulate(l,1); r=np.where(b,idx,INF); r=np.minimum.accumulate(r[:,::-1],1)[:,::-1]
        gx=np.minimum(idx-l,r-idx); out=gx.copy()
        for k in range(1,33):
            out[k:]=np.minimum(out[k:],np.hypot(gx[:-k],k)); out[:-k]=np.minimum(out[:-k],np.hypot(gx[k:],k))
        return np.minimum(out,33)
    return dist(mask)-dist(~mask)          # + in water, - on land (pixels)
def landmask(ext,w,h,ss):
    a=raster(ext,w,h,[(p,255) for p in land]+[(p,0) for p in water]+[(p,255) for p in piers],ss)
    return np.asarray(a).astype(np.float32)/255
cl=landmask(CORE,4096,3072,2); fl=landmask(FAR,3072,2048,2)
def sdf8(cov,scale):                     # 128 = shoreline, sub-pixel from coverage
    d=edt(cov>=.5); d=np.where(np.abs(d)<=1.01,(0.5-cov)*1.4,d-np.sign(d)*.5)
    return np.clip(128-d*scale,0,255).astype(np.uint8)   # >128 land
cs=sdf8(cl,8); fs=sdf8(fl,16)
def island(x,z):
    c=int((x-CORE[0])/2.5); r=int((z-CORE[1])/2.5); return 0<=c<4096 and 0<=r<3072 and cl[r,c]>.6
# ---------------------------------------------------------------- roads
WD=dict(motorway=15,trunk=14,primary=13,secondary=11,tertiary=9,motorway_link=7.5,trunk_link=7.5,primary_link=7,secondary_link=7,residential=7,unclassified=7,service=4.5,pedestrian=7,footway=5)
rd=Image.new("L",(8192,6144),0); D=ImageDraw.Draw(rd); bridges=[]; cars=[]
roads=load("roads")
def nl(t):
    try:return int(re.match(r"\d+",t.get("lanes","")).group())
    except: return 0
for e in roads+load("paths"):
    t=e["tags"];
    if t.get("tunnel") in("yes","building_passage") or t.get("covered")=="yes" or t.get("location")=="underground":continue
    l=line(e); w=WD.get(t["highway"],6)
    if nl(t): w=max(w*.7,nl(t)*3.4+1.5)
    try: lay=int(t.get("layer","0"))
    except: lay=0
    if t.get("bridge") and t["bridge"]!="no" and lay>=0:
        bridges.append((e["nodes"][0],e["nodes"][-1],l,w,max(1,lay),t["highway"],t.get("name","")))
        if t["highway"] in("footway","pedestrian") : continue
        if t["highway"]!="service": cars.append((l,w,1,"oneway" in t))
        continue
    px=[((x-CORE[0])/1.25,(z-CORE[1])/1.25) for x,z in l]; W=max(2,round(w/1.25))
    D.line(px,fill=255 if t["highway"]!="service" else 170,width=W,joint="curve")
    if t["highway"] in("motorway","trunk","primary","secondary","tertiary"): cars.append((l,w,0,t.get("oneway")=="yes"))
R=np.asarray(rd.resize((4096,3072),Image.BOX)).copy(); R[cl<.4]=0
# ---------------------------------------------------------------- greenery
G=[];sand=[];pool=[]
rank={"park":120,"garden":130,"grass":90,"recreation_ground":90,"cemetery":110,"golf_course":100,"meadow":90,"grassland":90,"pitch":60,"track":60,"scrub":170,"forest":220,"wood":225,"nature_reserve":200}
for e in load("green"):
    t=e["tags"]; k=t.get("leisure") or t.get("natural") or t.get("landuse")
    for p in polys(e):
        if not p.is_valid:p=p.buffer(0)
        if k in("beach","sand"):sand.append((p,255))
        elif k=="swimming_pool":pool.append((p,255))
        elif k in rank:G.append((p,rank[k]))
G.sort(key=lambda a:(a[1]>150 or a[1]<=60, -a[0].area if a[1]>60 else 0))
G.sort(key=lambda a:-a[0].area)
ga=np.asarray(raster(CORE,4096,3072,G,1)).copy(); ga[cl<.4]=0
# ---------------------------------------------------------------- buildings
def num(s):
    try:return float(re.match(r"[\d.]+",str(s)).group())
    except:return 0
FORCE={51761904:13,97582570:8}   # low podiums that our wheel and domes stand on
SKIP={116800998,116801004,172307471,172307472,230082125,256163011,256163012,171142595,171142597,182827369,14314416,172472785}
B=[]
CBD=lambda x,z:(-1700<x<-250 and -500<z<1500) or (-600<x<700 and -2000<z<-800)
# Landmarks we model by hand: every map building or building part standing in their footprint has to go,
# otherwise (for example) the slabs OSM uses to sketch the Flyer's wheel fill it in.
_all={e["id"]:e for f in("build","parts") for e in load(f)}
def outline(*ids): return unary_union([p.buffer(0) for i in ids if i in _all for p in polys(_all[i])])
ZONE=[(outline(230082125).buffer(6),0),(outline(14314416).buffer(3),0),(outline(256163011,256163012).buffer(2),0),
 (outline(171142595).buffer(4),0),(outline(171142597).buffer(4),0),(outline(182827369).buffer(4),0),(outline(172472785).buffer(3),0),
 (outline(116800998,116801004,172307471,172307472).buffer(2),25),(Point(-436,-372).buffer(11),0),(box(430,70,800,300),14)]
def in_landmark(p,h,src):
    c=p.representative_point()
    for k,(z,minh) in enumerate(ZONE):
        if h>=minh and z.contains(c) and not(k==len(ZONE)-1 and (src!="parts" or p.area>1200)):return True
    return False
def classify(t,h,a,x,z):
    b=t.get("building") or t.get("building:part") or "yes"
    if b in("house","detached","terrace","semidetached_house","bungalow"):return 3
    if b in("warehouse","industrial","hangar"):return 5
    if b in("apartments","residential","dormitory"):return 1 if h>18 else 3
    if b in("hotel",):return 2 if h>25 else 4
    if h>75 and CBD(x,z):return 0
    if b in("office","commercial") and h>35:return 0
    if h>60:return random.choice([0,2,2])
    if h>26:return random.choice([1,2,2,0])
    if a<420 and h<17:return 3
    if a>5000 and h<16 :return 5 if (z>900 and x<-1500) else 4
    return 4
def guess(t,a):
    b=t.get("building","yes")
    if b in("roof","shed","garage","kiosk","hut"):return 4.5
    if b in("house","detached","terrace","semidetached_house"):return random.uniform(7,11)
    if b in("apartments","residential"):return random.uniform(30,48) if a>350 else 12
    if b in("industrial","warehouse"):return random.uniform(9,15)
    if a<90:return 5
    if a<420:return random.uniform(9,14)
    if a<1500:return random.uniform(10,24)
    return random.uniform(12,22)
import glob
RING=[os.path.basename(f)[:-5] for f in sorted(glob.glob(f"{RAW}/ring_*.json"))]
raw=[]
for src in("build","parts","outer",*RING):
    for e in load(src):
        if e["id"] in SKIP and e["type"] in("way","relation"):continue
        t=e["tags"]
        if t.get("location")=="underground" or t.get("building")=="no" or num(t.get("layer","0") if not str(t.get("layer","0")).startswith("-") else 0)<0:continue
        if str(t.get("layer","")).startswith("-"):continue
        h=num(t.get("height",0)) or (num(t.get("building:levels",0))*(3.0 if t.get("building") in("apartments","residential") else 3.8)+ (2 if num(t.get("building:levels",0)) else 0))
        mh=num(t.get("min_height",0)) or num(t.get("building:min_level",0))*3.6
        for p in polys(e):
            if not p.is_valid:p=p.buffer(0)
            for q in flat(p):
                if q.area>14: raw.append([src,q,h,mh,t,e["id"]])
parts=[r for r in raw if r[0]=="parts"]; tr=STRtree([r[1].representative_point() for r in parts]); seen=set(); drop=0; gone=0
for src,p,h,mh,t,i in raw:
    if src in RING and (p.area<130 or abs(p.centroid.x)>9500 or not -7200<p.centroid.y<7000):continue
    if i in FORCE:h=FORCE[i]
    elif in_landmark(p,h or 99,src):gone+=1;continue
    if src!="parts":
        if (i,round(p.area)) in seen:continue
        seen.add((i,round(p.area)))
    a=p.area; x,z=p.centroid.x,p.centroid.y
    if abs(x)>16000 or abs(z)>16000:continue
    if src=="build":
        k=[parts[j] for j in tr.query(p) if p.contains(parts[j][1].representative_point())]
        if i in FORCE:k=[]
        if k and sum(q[1].area for q in k if q[3]<3)>a*.45: drop+=1; continue
        if k and not h: h=min([q[2] for q in k if q[2]>0] or [12]); h=min(h,20)
    h=h or guess(t,a)
    if src=="parts" and not num(t.get("height",0)) and not num(t.get("building:levels",0)): h=max(h,mh+6)
    if h>300:h=60
    if h-mh<1:continue
    B.append((p,h,mh,classify(t,h,a,x,z)))
# the same block is often mapped twice (way + relation, outline + copy): keep one, or their walls flicker
_t=STRtree([b[0] for b in B]); dead=set()
for i,(p,h,mh,ty) in enumerate(B):
    if i in dead:continue
    for j in _t.query(p):
        if j<=i or j in dead or abs(B[j][2]-mh)>1:continue
        q=B[j][0]; it=p.intersection(q).area
        if it>.8*max(p.area,q.area):
            if h>=B[j][1]:dead.add(j)
            else:dead.add(i);break
air=0
for i,(p,h,mh,ty) in enumerate(B):            # a part that starts in mid-air with nothing beneath it is a mapping slip
    if mh<4 or i in dead:continue
    if not any(j!=i and j not in dead and B[j][2]<mh and B[j][1]>=mh-3 and B[j][0].intersects(p) for j in _t.query(p)):
        air+=1
        if h-mh<12:dead.add(i)
        else:B[i]=(p,h,0,ty)
B=[b for i,b in enumerate(B) if i not in dead]
for z,mn in ZONE[:-1]:
    for p,h,mh,ty in B:
        if h>mn+16 and p.intersects(z) and p.intersection(z).area>25:print("  still overlaps a landmark:",[round(v) for v in p.centroid.coords[0]],h,mh,round(p.intersection(z).area),"/",round(p.area))
print("duplicates or strays dropped",len(dead),"unsupported",air)
print("removed from landmark footprints",gone);print("buildings",len(B),"outlines replaced by parts",drop)
buf=bytearray(); n=0; pts=0
for p,h,mh,ty in B:
    core=abs(p.centroid.x)<5200 and abs(p.centroid.y)<3950
    s=p.simplify((.7 if p.area>200 else .4) if core else 1.6)
    if s.geom_type!="Polygon" or len(s.exterior.coords)<4:s=p
    # courtyards: cut the ring open with a hairline slit so one outline describes it
    c=list(s.exterior.coords)[:-1]
    if s.exterior.is_ccw:c=c[::-1]
    for hole in s.interiors:
        r=list(hole.coords)[:-1]
        if Polygon(r).area<60:continue
        if not hole.is_ccw:r=r[::-1]
        bi=min(((math.dist(u,v),i,j) for i,u in enumerate(c) for j,v in enumerate(r)))
        _,i,j=bi; c=c[:i+1]+r[j:]+r[:j+1]+c[i:]
    if len(c)>250 or len(c)<3:continue
    buf+=struct.pack("<BBHH",len(c),ty,round(h*10),round(mh*10))
    for x,z in c:buf+=struct.pack("<hh",max(-32767,min(32767,round(x*2))),max(-32767,min(32767,round(z*2))))
    n+=1;pts+=len(c)
open(f"{OUT}/buildings.bin","wb").write(struct.pack("<I",n)+buf); print("packed",n,pts,len(buf))
bm=raster(CORE,4096,3072,[(p,min(255,int(60+h*2.2))) for p,h,mh,ty in B if mh<4],1)
foot=np.asarray(bm)>0
ao=np.asarray(bm.filter(ImageFilter.GaussianBlur(5)).resize((2048,1536),Image.BOX))
# ---------------------------------------------------------------- trees
tr=[]
free=lambda x,z:(lambda c,r:0<=c<4096 and 0<=r<3072 and cl[r,c]>.7 and not foot[r,c] and R[r,c]<60)(int((x-CORE[0])/2.5),int((z-CORE[1])/2.5))
for e in load("trees"):
    x,z=P(e["lat"],e["lon"])
    if abs(x)<5100 and abs(z)<3800 and island(x,z):tr.append((x,z,random.uniform(.7,1.05)))
yy,xx=np.nonzero(ga>80); sel=np.random.permutation(len(yy))
gn=np.asarray(Image.effect_noise((256,192),90).filter(ImageFilter.GaussianBlur(1.5)).resize((4096,3072),Image.BICUBIC)).astype(float)
# ---- fine ground cover: paths, plazas, car parks, sports courts; everything left over near no building is lawn
ft=Image.new("L",(8192,6144),0);D=ImageDraw.Draw(ft);S2=lambda l:[((x-CORE[0])/1.25,(z-CORE[1])/1.25) for x,z in l]
for e in load("foot"):
    l=line(e)
    if len(l)>1:
        if e["tags"].get("area")=="yes" and l[0]==l[-1] and len(l)>3:D.polygon(S2(l),fill=230)
        else:D.line(S2(l),fill=230,width=3 if e["tags"]["highway"]!="pedestrian" else 5,joint="curve")
park=[];lots=[]
for e in load("land"):
    t=e["tags"]
    for p in polys(e):
        if not p.is_valid:p=p.buffer(0)
        if t.get("amenity")=="parking" and t.get("parking") not in("underground","multi-storey","rooftop") and str(t.get("layer","0"))[0]!="-":park.append(p)
        elif t.get("area")=="yes" or t.get("place"):
            for q in flat(p):D.polygon(S2(q.exterior.coords),fill=230)
        elif t.get("landuse") in("construction","brownfield"):lots.append(p)
pave=np.asarray(ft.resize((4096,3072),Image.BOX)).copy()
hard=np.asarray(raster(CORE,4096,3072,[(p,255) for e in load("land") if e["tags"].get("landuse") in("industrial","port","railway") for p in polys(e)],1))
pk=np.asarray(raster(CORE,4096,3072,[(p,255) for p in park],1)); con=np.asarray(raster(CORE,4096,3072,[(p,255) for p in lots],1))
near=np.asarray(bm.point(lambda v:255 if v else 0).filter(ImageFilter.GaussianBlur(4.5))).astype(float)/255
lawn=np.clip((.30-near)*6,0,1)*(cl>.7)*(cs>150)*(hard<9)*(pk<9)*(con<9)*(pave<90)*(R<50)*(ga<30)
CT={"tennis":60,"basketball":110,"netball":110,"soccer":170,"athletics":230,"running":230}
court=[(p,next((v for k,v in CT.items() if k in e["tags"].get("sport","")),170)) for e in load("sport") for p in polys(e) if p.area<30000]
ct=np.asarray(raster(CORE,4096,3072,court,1)); rgb=np.dstack([np.maximum(pave,0),np.where(con>0,255,np.where(pk>0,150,(lawn*80).astype(np.uint8))),ct]); rgb[cl<.4]=0
Image.fromarray(rgb.astype(np.uint8)).save(f"{OUT}/core3.webp",lossless=True,quality=80,method=5)
cars_p=[]
for p in park:
    r=p.minimum_rotated_rectangle
    if r.geom_type!="Polygon" or not(150<p.area<40000):continue
    c=list(r.exterior.coords); a,b,d=c[0],c[1],c[3]; w,h=math.dist(a,b),math.dist(a,d)
    if w<h:b,d=d,b; w,h=h,w
    ux,uz=(b[0]-a[0])/w,(b[1]-a[1])/w; vx,vz=(d[0]-a[0])/h,(d[1]-a[1])/h; v=2.8;k=0
    while v<h-2.4:
        u=1.6
        while u<w-1.4:
            x,z=a[0]+ux*u+vx*v,a[1]+uz*u+vz*v
            if random.random()<.62 and p.contains(Point(x,z)):cars_p.append((x,z,math.atan2(vx,vz)))
            u+=2.65
        v+=5.4 if k%2 else 11.2;k+=1
def spread(ps,n):
    random.shuffle(ps);return ps[:n]
lots=[p.representative_point() for p in lots if p.area>2500]
yl,xl=np.nonzero(lawn>.7); lp=np.random.permutation(len(yl))[:330000]
cnt=0
for i in lp:
    if random.random()<.16*(1.6 if gn[yl[i],xl[i]]>128 else .45):
        x=CORE[0]+(xl[i]+random.random())*2.5; z=CORE[1]+(yl[i]+random.random())*2.5
        if free(x,z):tr.append((x,z,random.uniform(.6,1.1)))
for i in sel[:900000]:
    r,c=yy[i],xx[i]; g=ga[r,c]; pr=.030 if g>150 else (.0075 if gn[r,c]>126 else .0012)
    if random.random()<pr*2.6:
        x=CORE[0]+(c+random.random())*2.5; z=CORE[1]+(r+random.random())*2.5
        if free(x,z): tr.append((x,z,random.uniform(.8,1.45) if g>150 else random.uniform(.7,1.25)))
for l,w,br,ow in cars:                    # Singapore's roadside rain trees
    if br:continue
    g=LineString(l); d=random.uniform(0,14)
    while d<g.length:
        a,b=g.interpolate(d),g.interpolate(min(d+1,g.length)); dx,dz=b.x-a.x,b.y-a.y; q=math.hypot(dx,dz) or 1
        for s in(-1,1):
            o=s*(w/2+random.uniform(3.5,6)); x,z=a.x-dz/q*o,a.y+dx/q*o
            if random.random()<.75 and free(x,z):tr.append((x,z,random.uniform(.7,1.15)))
        d+=random.uniform(11,20)
occ=set();T=[]
for x,z,s in tr:
    k=(int(x//4.5),int(z//4.5))
    if k in occ or not(abs(x)<5110 and abs(z)<3830):continue
    occ.add(k);T.append((x,z,s))
print("trees",len(T))
open(f"{OUT}/trees.bin","wb").write(b"".join(struct.pack("<hhh",round(x*5),round(z*5),round(s*1000)) for x,z,s in T))
# ---------------------------------------------------------------- textures
Image.fromarray(np.dstack([R,ga,cs])).save(f"{OUT}/core.webp",quality=90,method=6)
sd=np.asarray(raster(CORE,2048,1536,sand,2)); pl=np.asarray(raster(CORE,2048,1536,pool,2))
Image.fromarray(np.dstack([ao,sd,pl])).save(f"{OUT}/core2.webp",quality=88,method=6)
ro=Image.new("L",(6144,4096),0);d=ImageDraw.Draw(ro)
for e in load("oroads"):
    if e["tags"].get("tunnel")=="yes":continue
    d.line([((x-FAR[0])/10,(z-FAR[1])/10) for x,z in line(e)],fill=255,width=3 if e["tags"]["highway"] in("motorway","trunk") else 2)
ro=np.asarray(ro.resize((3072,2048),Image.BOX))
z0=13;files=[f[:-4].split("_") for f in os.listdir(f"{RAW}/t")]
X=[int(f[1]) for f in files];Y=[int(f[2]) for f in files];x0,y0=min(X),min(Y)
mo=Image.new("RGB",((max(X)-x0+1)*256,(max(Y)-y0+1)*256))
for x in range(x0,max(X)+1):
    for y in range(y0,max(Y)+1):
        f=f"{RAW}/t/{z0}_{x}_{y}.jpg"
        if os.path.exists(f):mo.paste(Image.open(f).convert("RGB"),((x-x0)*256,(y-y0)*256))
def G2(x,z):
    lo=LON+x/KX;la=LAT-z/KZ;n=2**z0
    return ((lo+180)/360*n-x0)*256,((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-y0)*256
a=G2(FAR[0],FAR[1]);b=G2(FAR[2],FAR[3]); print("sat crop",a,b,mo.size)
mo.transform((3072,2048),Image.AFFINE,((b[0]-a[0])/3072,0,a[0],0,(b[1]-a[1])/2048,a[1]),Image.BICUBIC).save(f"{OUT}/sat.webp",quality=82,method=6)
Image.fromarray(np.dstack([ro,np.zeros_like(ro),fs])).save(f"{OUT}/far.webp",quality=88,method=6)
# ---------------------------------------------------------------- vectors: bridges, cars, minimap coast
ends={}
for b in bridges:
    for k in b[:2]:ends[k]=ends.get(k,0)+1
def rnd(l,q=1):return [round(v*q)/q if q>1 else round(v) for p in l for v in p]
V={"bridges":[{"p":rnd(LineString(l).simplify(.6).coords,2),"w":round(w,1),"l":min(la,3),"a":int(ends[a]>1),"b":int(ends[b]>1),"k":k,"n":nm} for a,b,l,w,la,k,nm in bridges if all(abs(v)<9000 for q in l for v in q)],
"cars":[{"p":rnd(LineString(l).simplify(1.5).coords),"w":round(w),"o":int(bool(ow))} for l,w,br,ow in cars if not br and LineString(l).length>90 and all(abs(q[0])<5100 and abs(q[1])<3800 for q in l)]}
pu=unary_union([p.buffer(0) for p in land if p.area>30000]).difference(unary_union([w.buffer(0) for w in water if w.area>40000]))
near=box(-5200,-4200,5200,4600); sh=[]
for p in flat(pu.intersection(near)):
    for r in [p.exterior,*p.interiors]:
        s=r.simplify(1.2); c=[]
        for q in list(s.coords):
            if abs(q[0])>5190 or q[1]<-4190 or q[1]>4590:
                if len(c)>1:sh.append(rnd(c))
                c=[]
            else:c.append(q)
        if len(c)>1:sh.append(rnd(c))
V["shore"]=sh
V["parked"]=[v for x,z,a in spread(cars_p,9000) for v in(round(x),round(z),round(a*100))]
V["sites"]=[v for p in spread(lots,26) if abs(p.x)<5000 and abs(p.y)<3700 for v in(round(p.x),round(p.y))]
print("parked",len(V["parked"])//3,"sites",len(V["sites"])//2)
json.dump(V,open(f"{OUT}/vectors.json","w"),separators=(",",":")); print("bridges",len(V["bridges"]),"cars",len(V["cars"]),"shore",len(sh))

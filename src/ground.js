import * as THREE from 'three';
import { U, NOISE_GLSL } from './env.js';
import { SNOW, SNOW_GLSL } from './snow.js';
import { CORE, FAR, HILLS, groundHeight, field } from './world.js';

import coreMap from './data/core.webp?inline';
import coreDetail from './data/core2.webp?inline';
import coreFine from './data/core3.webp?inline';
import farMap from './data/far.webp?inline';
import satellite from './data/sat.webp?inline';

async function image(url) {
  const b = await (await fetch(url)).blob();
  return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
function channel(img, w, h, ch) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + ch];
  return o;
}
function tex(img, aniso, srgb) {
  const t = new THREE.Texture(img);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}

/** Room for pictures of one size in layers, to be filled in later. */
function blank(size, layers = 1, format = THREE.RGBAFormat, aniso = 1) {
  const t = new THREE.DataArrayTexture(null, size, size, layers); t.format = format; t.source.dataReady = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

/** Tileable wave normals: a sum of integer-frequency sines with sharpened crests. */
function waveNormals(n = 512) {
  const h = new Float32Array(n * n), waves = []; let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const f = 2 + Math.floor(rnd() ** 1.6 * 30), a = rnd() * Math.PI * 2;
    waves.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.28, 1 / (f + 3)]);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0; for (const [fx, fy, p, a] of waves) s += a * (1 - Math.abs(Math.sin(((x * fx + y * fy) / n) * Math.PI + p)) * 1.2);
    h[y * n + x] = s;
  }
  const d = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    d[i] = 128 - dx * 420; d[i + 1] = 128 - dy * 420; d[i + 2] = 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

function gridGeometry() {
  const axis = (half, inner, step) => {
    const a = []; let p = 0, s = step;
    while (p < half) { a.push(p); p += s; if (p > inner) s *= 1.22; }
    a.push(half); return [...a.slice(1).reverse().map((v) => -v), ...a];
  };
  const X = axis(70000, 6200, 40), Z = axis(70000, 5000, 40), pos = [], nor = [], idx = [], w = X.length;
  const point = (x, z, y = groundHeight(x, z)) => {
    const e = 15, nx = groundHeight(x - e, z) - groundHeight(x + e, z), nz = groundHeight(x, z - e) - groundHeight(x, z + e), l = Math.hypot(nx, 2 * e, nz);
    pos.push(x, y, z); nor.push(nx / l, (2 * e) / l, nz / l); return pos.length / 3 - 1;
  }, quad = (a, b, c, d) => idx.push(a, c, b, b, c, d);
  for (const z of Z) for (const x of X) point(x, z);
  // Out where the lines lie far apart, whatever a hill touches is halved until it is fine enough. Only level ground is left with a coarse side next to a fine one.
  const far = HILLS.filter(([x, z, rx, rz]) => Math.abs(x) + rx > 6200 || Math.abs(z) + rz > 5000), near = (v, a, b) => Math.min(b, Math.max(a, v)), extra = new Map(), at = (x, z) => { const k = `${x},${z}`; let i = extra.get(k); if (i === undefined) extra.set(k, (i = point(x, z))); return i; };
  const hilly = (a, c, b, d) => far.some(([x, z, rx, rz]) => ((near(x, a, b) - x) / rx) ** 2 + ((near(z, c, d) - z) / rz) ** 2 < 1);
  const halve = (a, c, b, d) => { const u = b - a > 36 ? (a + b) / 2 : 0, v = d - c > 36 ? (c + d) / 2 : 0; if (!(u || v) || !hilly(a, c, b, d)) { quad(at(a, c), at(b, c), at(a, d), at(b, d)); return; } for (const [p, q] of u ? [[a, u], [u, b]] : [[a, b]]) for (const [r, s] of v ? [[c, v], [v, d]] : [[c, d]]) halve(p, r, q, s); };
  for (let r = 0; r < Z.length - 1; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c; if (hilly(X[c], Z[r], X[c + 1], Z[r + 1])) halve(X[c], Z[r], X[c + 1], Z[r + 1]); else quad(a, a + 1, a + w, a + w + 1); }
  for (const [x, z, rx, rz] of far) quad(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => point(x + i * (rx + 60), z + j * (rz + 60), -1.5))); // a floor, for the hairline gaps along those sides
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

export async function createGround(renderer, reflection) {
  const [core, core2, core3, far, sat] = await Promise.all([coreMap, coreDetail, coreFine, farMap, satellite].map(image));
  field.lw = 2048; field.lh = 1536; field.land = channel(core, 2048, 1536, 2);
  field.fw = 1536; field.fh = 1024; field.farLand = channel(far, 1536, 1024, 2);
  const an = renderer.capabilities.getMaxAnisotropy();
  const u = {
    tCore: { value: tex(core, an) }, tCore2: { value: tex(core2, 4) }, tCore3: { value: tex(core3, an) }, tFar: { value: tex(far, an) }, tSat: { value: tex(sat, an, true) },
    tWave: { value: waveNormals() }, tRefl: reflection.uniform, uRefl: reflection.matrix, uReflOn: reflection.on,
    uTime: U.uTime, uNight: U.uNight, uWaterCol: U.uWaterCol, uSunG: U.uSun, uWet: U.uWet, uGust: U.uGust, uRain: U.uRain, uSnow: SNOW.uSnow, uIce: SNOW.uIce,
    // the whole island (island/index.js): its sectors lie in layers, tWhere says which are there. Nothing until it is opened
    tRoads: { value: null }, tKinds: { value: null }, tWhere: { value: null }, tWide: { value: null }, uIsle: { value: 0 }, uField: { value: new THREE.Vector4(0, 0, 1, 0) }, uDistricts: { value: 0 }, uWide: { value: 0 }, uGrid: { value: new THREE.Vector4() }, uGridN: { value: new THREE.Vector2(1, 1) },
    uFR: { value: new THREE.Vector4(FAR.x, FAR.z, FAR.w, FAR.h) }, uWR: { value: new THREE.Vector4(0, 0, 1, 1) },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${NOISE_GLSL}
      ${SNOW_GLSL}
      uniform float uSnow,uIce;
      varying vec3 vW; uniform sampler2D tCore,tCore2,tCore3,tFar,tSat,tWave,tRefl; uniform mat4 uRefl; uniform float uTime,uNight,uReflOn,uWet,uGust,uRain; uniform vec3 uWaterCol,uSunG;
      uniform sampler2DArray tRoads,tKinds; uniform sampler2D tWhere,tWide; uniform float uIsle,uDistricts,uWide; uniform vec4 uGrid,uFR,uWR,uField; uniform vec2 uGridN;
      // rings spreading from raindrops
      vec2 rings(vec2 p,float t){ vec2 s=vec2(0.); for(int i=0;i<2;i++){ float f=float(i); vec2 q=p*(.55+.5*f)+f*7.3,c=floor(q),u=fract(q)-.5; float h=hash21(c+f*31.),k=fract(t*1.25+h); vec2 o=u-(vec2(hash21(c+3.1),hash21(c+9.7))-.5)*.4; float r=length(o),e=r-k*.42; s+=o/max(r,.02)*sin(e*46.)*smoothstep(.10,0.,abs(e))*(1.-k); } return s; }
      float gLand,gGloss,gFoam,gPud,gSnw=0.; vec3 gWN,gLit;
      const vec4 CR=vec4(${CORE.x.toFixed(1)},${CORE.z.toFixed(1)},${CORE.w.toFixed(1)},${CORE.h.toFixed(1)});`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec2 p=vW.xz; float dist=length(vW-cameraPosition);
        vec2 cu=(p-CR.xy)/CR.zw, fu=(p-uFR.xy)/uFR.zw;
        vec2 e=min(cu,1.-cu)*CR.zw; float inC=smoothstep(0.,260.,min(e.x,e.y));
        // inS: how much of the island's own map shows here. It takes over where the hand-dressed middle ends, a little before its south and east edges
        float inS=0., SR=0.; vec4 S=vec4(0.); vec2 gx=dFdx(p), gy=dFdy(p);
        if(uIsle>.5){
          float mid=smoothstep(0.,260.,min(min(e.x,e.y),min(3960.-p.x,3060.-p.y)));
          if(mid<1.){
            vec2 g=(p-uGrid.xy)/uGrid.z; float on=texture2D(tWhere,g/uGridN).r;
            if(on>0.){
              inC=mix(inC,mid,on); inS=(1.-inC)*on; float k=1./(uGrid.z+2.*uGrid.w);
              vec3 at=vec3((fract(g)*uGrid.z+uGrid.w)*k,floor(texelFetch(tWhere,ivec2(floor(g))*16+8,0).g*255.+.5));
              S=textureGrad(tKinds,at,gx*k,gy*k); SR=textureGrad(tRoads,at,gx*k,gy*k).r;
            }
          }
        }
        float inA=inC+inS;
        vec2 e2=min(fu,1.-fu); float inF=smoothstep(0.,.02,min(e2.x,e2.y));
        vec4 F=texture2D(tFar,fu)*vec4(inF), K=texture2D(tCore,cu)*step(.0001,inC); vec3 K2=texture2D(tCore2,cu).rgb*inC, K3=texture2D(tCore3,cu).rgb*inC;
        vec3 st=texture2D(tSat,fu).rgb; float sdF=(F.b*255.-128.)*1.25*inF-30.*(1.-inF), sdC=(K.b*255.-128.)*.3125;
        if(uWide>.5&&inF<1.){ vec4 G=texture2D(tWide,(p-uWR.xy)/uWR.zw); sdF=mix((G.a-.5)*220.,(texture2D(tFar,fu).b*255.-128.)*1.25,inF); st=mix(G.rgb,st,inF); }
        K.rg=(K.rg*inC+vec2(SR,S.g)*inS)/max(inA,1e-4); K2+=vec3(S.r,S.a,0.)*inS;
        float sd=mix(sdF,(sdC*inC+(S.b*255.-128.)*.3125*inS)/max(inA,1e-4),inA), px=max(fwidth(p.x)+fwidth(p.y),.4)*.6;
        gLand=smoothstep(-px,px,sd);

        // ---- land
        float n1=fbm(p*.021), n2=vnoise(p*.35), n3=vnoise(p*1.7), near=smoothstep(900.,60.,dist);
        st=pow(st,vec3(1.12))*1.16; float satG=clamp((st.g-max(st.r,st.b))*9.+.12,0.,1.);
        vec3 paving=mix(vec3(.20,.196,.186),vec3(.33,.322,.30),n1)*mix(1.,.86+.28*n2,.7);
        paving*=1.-.16*near*step(.94,max(fract(p.x*.25),fract(p.y*.25)));
        vec3 grass=mix(vec3(.078,.098,.036),vec3(.165,.168,.072),n1*.75+n2*.35)*(1.+.25*near*(n3-.5));
        vec3 wood=mix(vec3(.020,.036,.014),vec3(.052,.072,.026),smoothstep(.2,.8,vnoise(p*.11)*.6+n2*.5));
        float g=K.g;
        vec3 urban=mix(paving,st*1.12,.34);
        vec3 land=mix(urban,mix(grass,wood,smoothstep(.45,.75,g)),smoothstep(.13,.24,g));
        // verges are lawn in Singapore: mown stripes, footpaths, car parks, courts and building sites
        float cd=K3.g*255., lawn=smoothstep(12.,60.,cd)*(1.-smoothstep(84.,110.,cd)), park=smoothstep(128.,144.,cd)*(1.-smoothstep(156.,175.,cd)), site=smoothstep(200.,240.,cd);
        vec3 turf=mix(vec3(.070,.090,.032),vec3(.150,.156,.064),n1*.8+n2*.3)*(1.+.22*near*(n3-.5))*(1.+.07*near*sin(p.x*.9+p.y*.5));
        land=mix(land,turf,lawn); land=mix(land,vec3(.13,.132,.138)*(.85+.3*n2),park);
        { float cell=fract(p.x/2.65); land=mix(land,vec3(.55),park*near*step(cell,.05)*step(.35,fract(p.y/16.))*.6); }
        land=mix(land,mix(vec3(.36,.235,.14),vec3(.47,.33,.21),n1)*(.8+.4*n2),site);
        float path=smoothstep(.28,.52,K3.r)*(1.-smoothstep(.2,.5,K.r)); land=mix(land,mix(vec3(.31,.30,.275),vec3(.41,.39,.355),n2)*(1.-.12*near*step(.9,fract((p.x+p.y)*.5))),path*.92);
        float ct=K3.b*255.; if(ct>30.){ vec3 cc=ct<85.?vec3(.10,.27,.42):(ct<140.?vec3(.44,.17,.10):(ct<200.?mix(vec3(.10,.24,.055),vec3(.14,.30,.075),step(.5,fract(p.x/9.))):vec3(.50,.16,.085))); land=mix(land,cc*(.9+.2*n2),smoothstep(30.,50.,ct)); }
        land*=mix(vec3(1.),clamp(st/max(dot(st,vec3(.333)),.02)*mix(.72,1.35,clamp(dot(st,vec3(.333))*4.,0.,1.)),.55,1.5),.45); // real colour variation from orbit
        // away from the detailed core, texture the satellite colour itself
        vec2 cell=floor(p/vec2(46.,38.)); float blk=hash21(cell), roof=step(.42,blk)*(1.-satG);
        vec3 outer=mix(st,st*(.72+.7*vnoise(p*.05)),.7)*(.82+.4*n2); outer=mix(outer,vec3(.40,.38,.35)*(.6+.7*blk),roof*.28);
        outer=mix(outer,wood*1.05+st*.25,satG*.62);
        land=mix(outer,land,inA);
        land=mix(land,mix(vec3(.62,.53,.39),vec3(.72,.63,.48),n2),smoothstep(.3,.7,K2.g));
        float beach=smoothstep(7.,0.,sd)*(1.-inA); land=mix(land,vec3(.45,.41,.34),beach*.5);
        float quay=smoothstep(5.,2.,sd)*(inC+inS*.8*(1.-smoothstep(.13,.24,g)))*(1.-K2.g); land=mix(land,vec3(.47,.45,.42)*(.9+.2*n2),quay*.75);
        // The original signed shoreline remains authoritative. Distinguish
        // mapped sand, green banks and revetments before painting roads.
        float coast=uDistricts*inS*(1.-smoothstep(850.,2400.,dist));
        float sand=smoothstep(.63,.90,K2.g), hardBank=(1.-sand)*(1.-smoothstep(.14,.42,g));
        if(coast>.0 && sd<26. && sd>-.5){
          float wetEdge=1.-smoothstep(1.2,6.4,sd+1.4*(n2-.5));
          float ridge=abs(fract((sd+2.6*n1+.86*n2)*.46)-.5);
          vec3 dune=mix(vec3(.75,.622,.424),vec3(.39,.314,.204),wetEdge);
          float grain=vnoise(p*7.3)-.5;
          dune*=.92+.16*n3+near*(.11*grain-.056*wetEdge*smoothstep(.34,.49,ridge))*(1.-smoothstep(.4,2.,px));
          float wall=hardBank*(1.-smoothstep(2.4,4.6,sd));
          vec2 joint=abs(fract(p*.5+.18*n2)-.5);
          vec3 block=vec3(.39,.41,.393)*(.7+.48*hash21(floor(p*.5+.18*n2)));
          block*=1.-.29*near*smoothstep(.427,.5,max(joint.x,joint.y));
          block=mix(block,vec3(.57,.56,.48),1.-smoothstep(.18,.42,abs(sd-2.2)));
          land=mix(land,mix(mix(land,block,wall),dune,sand),coast*(1.-smoothstep(12.,25.,sd)));
        }
        float road=max(smoothstep(.36,.6,K.r)*inA,smoothstep(.16,.5,F.r)*(1.-inA)*.8);
        float minor=smoothstep(.2,.5,K.r)*inA;
        vec3 asphalt=vec3(.082,.085,.092)*(.82+.4*n2+.12*n3); asphalt=mix(asphalt,vec3(.15,.145,.14),(1.-smoothstep(.5,.95,K.r))*.55*inA);
        land=mix(land,asphalt,max(road,minor*.6));
        // the airfield at Changi: grass cut in long stripes beside the runways, thin and dry in places. uField: its middle, how far it goes, and whether it is open
        if(uField.w>.5){ float field=(1.-smoothstep(uField.z*.92,uField.z,length(p-uField.xy)))*inS*smoothstep(.15,.24,g)*(1.-smoothstep(.45,.62,g))*(1.-max(road,minor));
          if(field>.002){ vec2 a=vec2(dot(p,vec2(.9205,.3908)),dot(p,vec2(.3908,-.9205))); float close=smoothstep(70.,8.,dist), mid=smoothstep(420.,60.,dist), aw=fwidth(a.x);
            float stripe=smoothstep(-.12-aw,.12+aw,sin(a.x*.5236))*(1.-smoothstep(2.,9.,aw)), dry=smoothstep(.42,.74,fbm(p*.012+7.)), b1=vnoise(p*5.3), b2=vnoise(p*vec2(21.,18.)), tuft=vnoise(p*.9+3.);
            vec3 cut=mix(vec3(.052,.092,.022),vec3(.115,.150,.044),clamp(n1*.6+n2*.45,0.,1.)); cut=mix(cut,vec3(.205,.180,.082),dry*.55); cut*=.76+.44*stripe; cut*=.84+.30*vnoise(vec2(a.x*.33,a.y*.006))+.10*(tuft-.5); cut=mix(cut,vec3(.082,.118,.030),.6*smoothstep(.60,.72,vnoise(a*vec2(.030,.008)+5.)));
            cut*=mix(1.,.70+.60*tuft,.6*mid); float f1=close*(1.-smoothstep(.05,.18,aw)), f2=close*(1.-smoothstep(.010,.045,aw)); cut*=mix(1.,.72+.56*b1,f1)*mix(1.,.76+.48*b2,f2); float bare=smoothstep(.70,.80,vnoise(p*.17+11.)*.72+b1*.2+dry*.12); cut=mix(cut,vec3(.21,.145,.082)*(.75+.5*mix(.5,b2,f2)),bare*.75*mix(.5,1.,mid));
            land=mix(land,cut,field*.92); } }
        float pool=smoothstep(.35,.65,K2.b); land=mix(land,vec3(.05,.44,.50),pool);
        land*=1.-.62*smoothstep(.03,.75,K2.r)*(1.-.4*road);
        // Keep distant routes readable at night, but leave enough contrast
        // between the pools of light to see the lane paint on close approach.
        float lamps=smoothstep(.45,.95,vnoise(p*.045));
        float glow=mix(.42+.9*lamps,.026+.21*lamps,uDistricts*inS*(1.-smoothstep(100.,650.,dist)));
        gLit=vec3(1.,.56,.22)*road*glow*.95+vec3(1.,.66,.36)*(1.-smoothstep(.1,.3,g))*(1.-lawn*.75)*.06*inA*(.4+n1)+vec3(1.,.8,.55)*path*.07
            +vec3(1.,.6,.3)*(1.-inA)*(1.-satG)*(.06+.5*smoothstep(.72,1.,hash21(floor(p/17.)))*smoothstep(9000.,2500.,dist))*.5+vec3(.1,.8,.9)*pool*.5;

        // soaked ground: darker everywhere, with a mirror sheen where water pools on tarmac and paving
        { float hard=max(max(road,minor),max(park,(1.-smoothstep(.10,.24,g))*(1.-lawn)*.65))*(1.-pool); gPud=uWet*hard*mix(.45,1.,smoothstep(.40,.62,vnoise(p*.09)*.6+vnoise(p*.41)*.4)); land*=1.-uWet*(.24+.20*hard)*(1.-pool); }
        // snow: lawns and paving whiten first, roads stay slushy
        if(uSnow>0.){ float tar=max(road,minor*.6), sn=vnoise(p*.045)*.45+mix(.5,vnoise(p*.38),smoothstep(3500.,500.,dist))*.35+mix(.5,n3,near)*.2; gSnw=snowOn(1.,sn,uSnow*(1.-.50*tar))*(1.-pool);
          land=mix(land,vec3(.80,.85,.92)*(.84+.18*sn),gSnw*mix(.96,.66,tar)); gLit*=1.-.45*gSnw; gPud*=1.-gSnw; }

        // ---- water
        float t=uTime; vec2 d1=vec2(.8,.35), d2=vec2(-.4,.75);
        vec2 w=(texture2D(tWave,p/210.+d1*t*.006).xy-.5)*1.1+(texture2D(tWave,p/61.+d2*t*.016).xy-.5)*.9*smoothstep(3800.,250.,dist)+(texture2D(tWave,p/17.-d1*t*.05).xy-.5)*.75*smoothstep(700.,30.,dist);
        float open=smoothstep(6.,65.,-sd); // sheltered water lies flatter
        // Stretches of calm and rough water break up the repeating wave tiles.
        float gust=vnoise(p*vec2(.008,.019)-d1*t*.036);
        w*=mix(.32,.69,open)*mix(.59,1.13,gust)*(1.-.55*smoothstep(900.,9000.,dist))*(1.+.85*uGust);
        if(uRain>0.){ float nr=smoothstep(170.,20.,dist); w*=1.-.35*uRain*nr; if(nr>0.) w+=rings(p,t)*nr*uRain*.55; w+=(vec2(vnoise(p*2.1+t*3.),vnoise(p*2.3-t*3.+5.))-.5)*.16*uRain*smoothstep(900.,60.,dist); }
        gWN=normalize(vec3(w.x,1.,w.y));
        float shore=smoothstep(-34.,-1.,sd);
        vec3 wc=mix(uWaterCol*.85,uWaterCol*vec3(1.35,1.5,1.25)+vec3(.0,.012,.008),shore*.8);
        wc*=.82+.5*fbm(p*.0016+3.);
        gFoam=smoothstep(-4.5,-.4,sd)*smoothstep(.42,.75,vnoise(p*.55+w*4.+t*.25)+.35*sin(sd*1.5+t*1.1)*.5+.12)*.55*(1.-gLand);
        { float cap=smoothstep(.80-.13*uGust,.93-.07*uGust,vnoise(p*vec2(.10,.23)+t*.22)*.7+vnoise(p*.9-t*.4)*.38)*open*smoothstep(4500.,600.,dist); gFoam=max(gFoam,cap*.5*(1.-gLand)); }
        if(coast>.0 && sd<.5 && sd> -34.){
          float shelf=coast*shore*shore;
          wc=mix(wc,vec3(.043,.218,.197)*(.85+.27*n2),shelf*.76);
          float lace=sd+2.35+sin(t*.93+p.x*.051+p.y*.072)*1.19+1.7*(n2-.5)+w.y;
          float line=1.-smoothstep(.18,.64+px,abs(lace));
          gFoam=max(gFoam,shelf*line*(.48+.28*n3)*(1.-gLand)*(1.-.64*hardBank));
        }
        wc=mix(wc,vec3(.62,.66,.66),gFoam);
        if(uIce>0.){ float ic=uIce*smoothstep(-34.,-3.,sd+(vnoise(p*.13)-.5)*26.)*(.55+.45*smoothstep(.30,.52,vnoise(p*.32)*.6+vnoise(p*1.1)*.4)); wc=mix(wc,vec3(.46,.56,.62)*(.85+.3*vnoise(p*.7)),ic*.85); gFoam=max(gFoam,ic*.72*(1.-gLand)); } // ice skin along the shore
        gGloss=1.-gLand;
        diffuseColor.rgb=mix(wc,land,gLand);
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(mix(.125,.28,smoothstep(90.,3200.,length(vW-cameraPosition)))+gFoam*.6+uRain*.10,mix(mix(roughnessFactor,.085,gPud*.92),.80,gSnw),gLand);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float k=vnoise(vW.xz*.9)-.5,k2=vnoise(vW.zx*.9+9.)-.5; float dry=.25*(1.-.92*gPud); vec3 bump=normalize(vec3(k*dry,1.,k2*dry)); normal=normalize(mix((viewMatrix*vec4(gWN,0.)).xyz,normalize(normal+(viewMatrix*vec4(bump-vec3(0,1,0),0.)).xyz),gLand)); }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        if(gLand<.995){
          vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
          float fr=.02+mix(.98,.70,smoothstep(300.,4000.,dist))*pow(1.-clamp(dot(V,normalize(mix(vec3(0,1,0),gWN,.55))),0.,1.),5.);
          // Project the change in reflected direction into the mirror camera. This also
          // keeps highlights aligned as the pilot banks or looks sideways over the wing.
          vec4 q=uRefl*vec4(vW.x,0.,vW.z,1.); vec2 ru=q.xy/q.w;
          vec3 delta=reflect(-V,gWN)-reflect(-V,vec3(0.,1.,0.));
          vec4 dq=uRefl*vec4(delta,0.);
          vec2 o=(dq.xy-ru*dq.w)*mix(.34,.12,smoothstep(50.,2200.,dist));
          vec3 r=vec3(0.); float sw=0.;
          for(int i=-2;i<=2;i++){
            float f=float(i), ww=3.-abs(f);
            vec2 su=ru+o*(1.+.24*f)+vec2(0.,f*.0018);
            vec2 edge=min(su,1.-su); ww*=smoothstep(0.,.018,min(edge.x,edge.y));
            r+=min(texture2D(tRefl,su).rgb,vec3(12.))*ww; sw+=ww;
          }
          r/=max(sw,.001); float wa=(1.-gLand)*(1.-gFoam);
          float blend=wa*uReflOn*smoothstep(0.,3.,sw);
          reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,r*fr,blend);
          // light scattered up through small wave crests, toward the sun
          reflectedLight.indirectDiffuse+=wa*uWaterCol*.10*pow(max(dot(-V,uSunG),0.),3.)*(1.-uNight);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=gLit*gLand*uNight;`);
  };
  const mesh = new THREE.Mesh(gridGeometry(), m);
  mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  const up = new THREE.Vector3();
  return {
    mesh, uniforms: u, minimap: core, farmap: far, chart: u.tCore.value,
    districts(on) { u.uDistricts.value = +on; },
    /** Makes room for the island's sectors: grid is [x, z, size, columns, rows, how far a picture reaches past its sector], layers how many fit at once, where the picture that says what is loaded. */
    open([x, z, size, cols, rows, past], layers, where) { u.tRoads.value = blank(1024, layers, THREE.RedFormat, an); u.tKinds.value = blank(512, layers, THREE.RGBAFormat, an); u.tWhere.value = where; u.uGrid.value.set(x, z, size, past); u.uGridN.value.set(cols, rows); u.uIsle.value = 1; },
    /** Fills one layer: road 1024 x 1024 with one byte each, kind 512 x 512 with shade, green, shore and bare earth. */
    put(layer, road, kind) { for (const [data, size, to] of [[road, 1024, u.tRoads.value], [kind, 512, u.tKinds.value]]) if (data) { const t = new THREE.DataTexture(data, size, size, to.format); renderer.copyTextureToTexture(t, to, null, up.set(0, 0, layer)); t.dispose(); } },
    /** Swaps in the map of the whole region for the distance: the same size as the game's own but further north, and the horizon round it. */
    distance({ whole, shore }, rect, north, wide, wideRect) {
      const c = new OffscreenCanvas(sat.width, sat.height), g = c.getContext('2d'); g.drawImage(north, 0, 0); g.drawImage(sat, 0, north.height); u.tSat.value.image = c; u.tSat.value.needsUpdate = true;
      u.tFar.value.image = whole; u.tFar.value.needsUpdate = true; field.farLand = shore; field.far = { x: rect[0], z: rect[1], w: rect[2], h: rect[3] }; u.uFR.value.set(...rect); u.tWide.value = tex(wide, 4, true); u.uWR.value.set(...wideRect); u.uWide.value = 1;
    },
  };
}

/** Mirrors the city into Marina Bay. */
export function createReflection(size) {
  const rt = new THREE.WebGLRenderTarget(size, size / 2, { type: THREE.HalfFloatType, samples: 0 });
  rt.texture.minFilter = THREE.LinearFilter;
  const cam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4(), on = { value: 1 };
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const p = new THREE.Vector3(), l = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    uniform: { value: rt.texture }, matrix: { value: M }, on, rt,
    render(renderer, scene, main, hide) {
      if (!on.value) return;
      p.setFromMatrixPosition(main.matrixWorld);
      main.getWorldDirection(l); up.set(0, 1, 0).applyQuaternion(main.quaternion);
      cam.position.set(p.x, -p.y, p.z); cam.up.set(-up.x, up.y, -up.z);
      cam.lookAt(p.x + l.x, -p.y - l.y, p.z + l.z);
      cam.fov = main.fov; cam.aspect = main.aspect; cam.near = main.near; cam.far = main.far; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      M.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const v = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
      const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = sh; hide.forEach((o, i) => (o.visible = v[i]));
    },
  };
}

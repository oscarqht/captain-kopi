import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { createPuffs } from '../lights.js';
import { snowify } from '../snow.js';
import { KINDS } from './planes.js';
import { pose } from './airliners.js';
import { leafSheets } from './greenery.js';
import { createRain } from './rain.js';

const { clamp } = THREE.MathUtils, smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, BUSY = [800, 380], GARDEN = [[520, 900], [300, 520]], SMOKE = [2200, 900], FINE = [1900, 1000], LEAFY = 330; // metres to which the vehicles round a stand are drawn: on a computer, on a phone or tablet; from which the glass of Jewel is clear, and at which it hides what is inside; to which tyres are seen to smoke; to which the small things on the roofs are drawn, from the middle of the square they are in; from which the trees inside Jewel have all their leaves

/** Everything built on an airport, in one program: aStuff says what a face is made of (the list is in airport.js), aAt where on it a point lies, in metres. */
function buildings(deep, open = null, rich = false) { // open: for the glass of Jewel, how far one sees through it. rich: with all that Changi has to show from close by
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, polygonOffset: !deep, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  m.customProgramCacheKey = () => `airport${+!!open}${+rich}`; if (rich) m.defines = { ...m.defines, RICH: 1 }; m.onBeforeCompile = (s) => {
    if (open) s.uniforms.uOpen = open; if (rich) { const l = leafSheets(); s.uniforms.uLeaf = { value: l.leaf }; s.uniforms.uLeaves = { value: l.mat }; } s.uniforms.uNight = U.uNight; s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTone,aStuff; attribute vec2 aAt; varying vec4 vTone; varying vec2 vAt; flat varying vec2 vStuff; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone=aTone; vAt=aAt; vStuff=aStuff.xy; { vec4 q=vec4(position,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWp=q.xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec4 vTone; varying vec2 vAt; flat varying vec2 vStuff; varying vec3 vWp; uniform float uNight,uTime${open ? ',uOpen' : ''}; float gR,gM; vec3 gE;
      float loop(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=mod(i.x,n),b=mod(i.x+1.,n); return mix(mix(hash21(vec2(a,i.y)),hash21(vec2(b,i.y)),f.x),mix(hash21(vec2(a,i.y+1.)),hash21(vec2(b,i.y+1.)),f.x),f.y); } // noise that comes round to itself
      float drops(vec2 p){ vec2 i=floor(p); float h=hash21(i), t=uTime*(.8+.5*h)+h*9., age=fract(t); vec2 at=.5+.36*(vec2(hash21(i+floor(t)*1.7),hash21(i+floor(t)*2.3+5.))-.5); float d=length(fract(p)-at)-age*.32; return exp(-d*d*900.)*(1.-age); }
      float rule(float x,float every,float half_,float w){ float d=abs(fract(x/every+.5)-.5)*every; return clamp((half_-d)/w+.5,0.,1.)*min(1.,2.*half_/w); }
      #ifdef RICH
      uniform sampler2D uLeaf,uLeaves;
      float seal(vec2 p,float w){ float a=vnoise(p*.21)*.62+vnoise(p*.57+4.)*.28+vnoise(p*1.9)*.10; return (1.-smoothstep(0.,.006+w*.16,abs(a-.5)))*(1.-smoothstep(.05,.5,w)); } // cracks, filled with tar
      vec3 room(float u,float v,vec3 dir,float id,out float lit){ // what is behind the glass: halls 6.4 m high and 18 m wide, with a floor, lights in the ceiling, a back wall and people
        float f=fract((v-.3)/6.4)*6.4, lvl=floor((v-.3)/6.4), hall=floor(u/18.), x=u-hall*18., h=hash21(vec2(hall,lvl)+id), deep=6.+5.*h;
        float ty=dir.y<0.?f/max(-dir.y,1e-4):(6.4-f)/max(dir.y,1e-4), tz=deep/max(dir.z,1e-4), tx=dir.x>0.?(18.-x)/max(dir.x,1e-4):x/max(-dir.x,1e-4), t=min(ty,min(tz,tx)); vec3 q=vec3(x,f,0.)+dir*t; vec3 c; lit=.25;
        if(t==ty){ if(dir.y<0.) c=mix(vec3(.30,.27,.23),vec3(.20,.21,.22),step(.5,h))*(.85+.3*step(.5,fract(q.x/1.2))*step(.5,fract(q.z/1.2))); else { float strip=step(.82,fract(q.z/2.2))*step(.12,fract(q.x/6.)); c=mix(vec3(.40),vec3(1.),strip); lit+=2.6*strip; } }
        else if(t==tz){ float panel=floor(q.x/3.6), ph=hash21(vec2(panel+hall*7.,lvl+id)); vec3 wall=ph<.35?vec3(.46,.32,.19):ph<.7?vec3(.55,.55,.52):vec3(.16,.28,.24); float ad=step(.62,ph)*step(1.2,q.y)*step(q.y,3.6)*step(.12,fract(q.x/3.6))*step(fract(q.x/3.6),.88); c=mix(wall,mix(vec3(.75,.25,.12),vec3(.12,.45,.75),fract(ph*9.))*(.6+.5*vnoise(q.xy*2.3)),ad); lit+=1.1*ad; }
        else c=vec3(.42,.41,.38);
        c*=.55+.45*smoothstep(0.,1.2,q.y); c*=exp(-t*.035);
        float tp=2.2/max(dir.z,1e-4); if(tp<t){ vec2 s=vec2(u+dir.x*tp,f+dir.y*tp); float n=floor(s.x/1.5), w1=hash21(vec2(n,lvl)+id*3.), px=(fract(s.x/1.5)-.5)*1.5+(w1-.5)*.6, tall=1.55+.25*fract(w1*7.); if(w1>.66&&s.y<tall){ float body=step(abs(px),s.y>tall-.24?.10:s.y>.8?.21:.15); c=mix(c,s.y>tall-.24?vec3(.16,.10,.07):s.y>.8?mix(vec3(.55,.12,.10),vec3(.10,.25,.48),fract(w1*23.)):vec3(.05,.05,.07),body); lit=mix(lit,.25,body); } }
        return c; }
      #endif`)
      .replace('#include <color_fragment>', /* glsl */`
        { int k=int(vStuff.x+.5); vec3 c=vTone.rgb, P=vWp; float glow=vTone.a, u=vAt.x, v=vAt.y, wu=max(fwidth(u),.004), wv=max(fwidth(v),.004), w=max(wu,wv), n=uNight, d=length(P-cameraPosition); gR=.72; gM=0.; gE=vec3(0.);
          #ifdef RICH
          vec3 pX=dFdx(P), pY=dFdy(P), fN=normalize(cross(pX,pY)); vec2 uX=vec2(dFdx(u),dFdy(u)), aX=dFdx(vAt), aY=dFdy(vAt); if(dot(fN,P-cameraPosition)>0.) fN=-fN; float px=max(length(pX),length(pY)), close=(1.-smoothstep(8.,45.,d))*(1.-smoothstep(.03,.10,px)), grit=(hash21(floor(P.xz*31.))-.5)*(1.-smoothstep(.008,.030,px));
          #endif
          if(k==0){ gE=c*glow*n*1.6; c*=.95+.05*vnoise(P.xz*.7+P.y); gR=.55; }
          else if(k==1){ vec2 q=vec2(u,v)/7.5; float cell=hash21(floor(q)); c*=.88+.20*cell; c*=.90+.20*vnoise(P.xz*.09); c*=1.-.30*max(rule(u,7.5,.03,wu),rule(v,7.5,.03,wv)); float oil=smoothstep(.62,.95,vnoise(P.xz*.23+7.)*.62+vnoise(P.xz*1.1)*.38); c*=1.-.38*oil; float big=vnoise(P.xz*.022+3.); gE=vec3(1.,.84,.58)*c*glow*n*(.35+1.25*big)*1.5; gR=.86;
            #ifdef RICH
            { vec2 id=floor(q), f=fract(q); float a=hash21(id+31.), b=hash21(id*1.7+9.); c*=mix(vec3(.94,.97,1.02),vec3(1.07,1.01,.90),a)*(.90+.20*b); c=mix(c,c*1.28,step(.955,b)); vec2 e=min(f,1.-f)*7.5; float edge=min(e.x,e.y);
              c*=1.-.16*(1.-smoothstep(.0,.55,edge))*vnoise(P.xz*1.9)*(1.-smoothstep(.1,.8,w)); c*=1.-.42*seal(P.xz,w)*step(.55,a); float tyre=smoothstep(.70,.88,vnoise(vec2(u*1.15,v*.022)))+smoothstep(.74,.9,vnoise(vec2(u*.024+9.,v*1.05))); c*=1.-.15*min(tyre,1.);
              c*=1.-.30*smoothstep(.80,.93,vnoise(P.xz*.46+19.)); c*=1.+grit*.34+(vnoise(P.xz*9.)-.5)*.14*close; gR=.80-.14*b; }
            #endif
            }
          else if(k==2){ c*=.85+.30*vnoise(P.xz*.05)+.16*(vnoise(P.xz*.9)-.5); c=mix(c,c*1.6,smoothstep(.58,.62,hash21(floor(vec2(u/38.,v/11.))))*.35); gR=.88;
            #ifdef RICH
            { float lane=floor(u/4.5), a=hash21(vec2(lane,floor(v/70.))); c*=.86+.30*a; c*=1.-.34*rule(u,4.5,.045,wu); float patch_=step(.95,hash21(floor(vec2(u/3.4,v/7.5))+5.)); c*=1.-.34*patch_; float tar=seal(P.xz*1.1+40.,w); c*=1.-.55*tar; gR=mix(.88,.45,tar*close); c*=1.-.14*smoothstep(.62,.85,vnoise(vec2(u*1.4,v*.02))); c*=1.+grit*.55+(vnoise(P.xz*11.)-.5)*.22*close; }
            #endif
            }
          else if(k==3){ float a=abs(u), far=abs(v); c*=.88+.22*vnoise(vec2(u*.4,v*.02))+.12*(vnoise(P.xz*.8)-.5); float rub=smoothstep(120.,330.,far)*(1.-smoothstep(700.,1250.,far))*exp(-pow((a-4.6)/4.2,2.))*(.55+.45*vnoise(vec2(u*2.1,v*.012))); c*=1.-.55*rub*step(.5,vStuff.y); c*=1.-.10*rule(v,3.8,.03,wv)*(1.-smoothstep(.02,.2,wv)); gR=.82;
            #ifdef RICH
            { float lane=floor(u/5.+.5), tone=hash21(vec2(lane,floor(v/160.)+vStuff.y*7.)); c*=.80+.40*tone; c*=1.-.45*rule(u+2.5,5.,.09,wu); c*=.88+.24*vnoise(vec2(u*.55,v*.004)); float skid=smoothstep(110.,260.,far)*(1.-smoothstep(650.,1000.,far))*step(.5,vStuff.y), s1=vnoise(vec2(u*7.,v*.009)), s2=vnoise(vec2(u*17.+3.,v*.021)); c*=1.-.52*skid*smoothstep(.46,.80,s1*.6+s2*.4)*exp(-pow((a-4.8)/5.6,2.)); float tar=seal(P.xz*1.2+90.,w); c*=1.-.5*tar; float out_=smoothstep(29.9,30.3,a); c=mix(c,vec3(.105,.098,.084)*(.8+.4*vnoise(P.xz*.6)),out_*.75);
              c*=1.-.20*close*(.5+.5*sin(v*41.))*(1.-smoothstep(.01,.05,wv)); c*=1.+grit*.6+(vnoise(P.xz*12.)-.5)*.24*close; gR=mix(.82,.5,tar*close); }
            #endif
            }
          else if(k==4){ vec2 q=vec2(floor(u/1.5),floor(v/3.2)); float h=hash21(q+vStuff.y), post=rule(u,9.,.20,wu), bar=max(rule(u,1.5,.035,wu),rule(v,3.2,.055,wv)), slab=rule(v-.3,6.4,.32,wv); vec3 g=c*(.62+.55*h); float lit=mix(.45,1.,hash21(vec2(floor(u/9.),floor(v/6.4))+vStuff.y*3.)); gE=vec3(1.,.87,.64)*glow*n*lit*(1.-.85*max(bar,slab))*(1.-post)*.85*(.7+.5*vnoise(vec2(u*.35,v*.6))); c=mix(g,vec3(.33,.35,.36),bar); c=mix(c,vec3(.42,.43,.43),slab); c=mix(c,vec3(.55,.56,.55),post); float solid=max(max(bar,slab),post); gR=mix(.07,.5,solid); gM=.35*(1.-solid);
            #ifdef RICH
            if(abs(fN.y)<.3){ vec3 T=normalize(vec3(fN.z,0.,-fN.x)), V=normalize(P-cameraPosition); float way=dot(vec2(dot(T,pX),dot(T,pY)),uX)<0.?-1.:1., see=(1.-smoothstep(.05,.28,w))*(1.-solid), li; vec3 in_=room(u,v,vec3(dot(V,T)*way,V.y,-dot(V,fN)),vStuff.y,li); c=mix(c,vec3(.018,.026,.028),see*.9); gE=mix(gE,in_*(vec3(.62)*(1.-n)+vec3(1.,.88,.68)*n*glow)*(.55+li),see); gM=mix(gM,.10,see); }
            #endif
            }
          else if(k==5){ c*=1.-.16*rule(u,.9,.05,wu); c*=.93+.10*vnoise(P.xz*.12); gR=.48; gM=.25; gE=c*glow*n*.2;
            #ifdef RICH
            { float a=hash21(vec2(floor(u/.9),floor(v/12.)+vStuff.y)); c*=.92+.16*a; c*=1.-.30*rule(v,12.,.06,wv); float run=vnoise(vec2(u*2.4,v*.10)); c*=1.-.22*smoothstep(.55,.9,run); c=mix(c,c*vec3(1.10,.96,.80),.5*smoothstep(.6,.85,vnoise(P.xz*.21+5.))); c*=1.+(vnoise(P.xz*3.7)-.5)*.10; gR=.40+.22*a; }
            #endif
            }
          else if(k==6){ float bar=max(rule(u,1.55,.05,wu),rule(v,4.,.09,wv)); c=mix(c,vec3(.55),bar); gR=mix(.08,.5,bar); gE=vec3(1.,.88,.66)*glow*n*(1.-bar)*.75; }
          else if(k==7){ float x=u+v*.5, y=u-v*.5, wx=max(fwidth(x),.002), wy=max(fwidth(y),.002), bar=max(max(rule(x,1.,.035,wx),rule(y,1.,.035,wy)),rule(v,1.,.03,wv)); float tri=hash21(floor(vec2(x,y))+step(.5,fract(v))*17.); vec3 inn=mix(vec3(.03,.075,.035),vec3(.10,.15,.12),smoothstep(3.,9.,v)); c=mix(inn*(.7+.6*vnoise(P.xz*.12)),c,.45)*(.80+.35*tri); ${open ? 'c=mix(c,vec3(.10,.17,.17)*(.8+.4*tri),uOpen);' : ''} c=mix(c,vec3(.72,.74,.74),bar); gR=mix(.06,.4,bar); gM=.25*(1.-bar); gE=mix(vec3(1.,.80,.50),vec3(.45,.35,1.),smoothstep(5.,11.,v)*(.5+.5*sin(uTime*.25)))*glow*n*(1.-bar)*(.35+.65*tri)*.55; ${open ? 'gE*=1.-.8*uOpen; vec3 N=normalize(cross(dFdx(P),dFdy(P))); float graze=1.-abs(dot(N,normalize(P-cameraPosition))); diffuseColor.a=mix(1.,mix(.07+.38*graze*graze*graze,1.,bar*.85),uOpen); { float wet=smoothstep(8.4,10.6,v), run=loop(vec2(u*2.,v*2.2-uTime*2.1),144.)*.55+loop(vec2(u*6.,v*4.6-uTime*3.6),432.)*.45, film=wet*smoothstep(.62-.42*wet,.92-.30*wet,run); c=mix(c,vec3(.78,.87,.90),film*.85); gR=mix(gR,.16,wet); gM*=1.-wet; gE*=1.-film; diffuseColor.a=mix(diffuseColor.a,.93,film); }' : ''} } // round the hole water runs down over the glass, more and more of it
          else if(k==8){ float win=clamp((.42-abs(v-1.72))/wv+.5,0.,1.); float rib=rule(u,2.4,.05,wu)*(1.-smoothstep(.2,.8,wu)); c*=.96+.06*vnoise(P.xz*.6); c=mix(c,c*.8,rib); c=mix(c,vec3(.03,.045,.05),win*(1.-rib)); gR=mix(.5,.08,win); gE=vec3(1.,.88,.66)*glow*n*win*(1.-rib)*.9; }
          else if(k==10){ float bay=floor(u/8.), h=hash21(vec2(bay,vStuff.y)), x=fract(u/8.)*8.; float door=step(.42,h)*step(1.,x)*step(x,7.)*step(v,4.1), ribs=rule(v,.35,.03,wv); float col=1.-step(.45,x)*step(x,7.55); vec3 dc=h>.8?vec3(.03,.032,.036):mix(vec3(.24,.27,.29),vec3(.36,.30,.12),step(.72,h)); c=mix(c*(.55+.35*step(.42,h)),dc*(1.-.25*ribs),door); c=mix(c,vTone.rgb*1.05,col); c=mix(c,vec3(.55,.36,.03)*step(.5,fract((u+v)*1.1)),step(v,.95)*col); gE=vec3(1.,.86,.6)*n*glow*(h>.8?.9*door:.25)*(.6+.4*vnoise(vec2(u,v))); }
          else if(k==11){ gE=vec3(1.,.93,.78)*glow*mix(.25,7.,n); c=vec3(.75); gR=.2; }
          else if(k==12){ float a=vnoise(P.xz*2.3+P.y*1.7), b=vnoise(P.xz*7.1-P.y*5.3), near=1.-smoothstep(30.,160.,d); c*=mix(1.,.45+1.1*a,.85)*mix(1.,.55+.9*b,near); c.r*=.85+.5*a; gR=.78;
            #ifdef RICH
            if(vStuff.y>1.5){ vec2 q=textureGrad(uLeaf,vAt,aX,aY).rg; float lod=max(0.,.5*log2(max(max(dot(aX,aX),dot(aY,aY))*262144.,1e-6))); if(q.g*(1.+.22*lod)<.5) discard; c=vTone.rgb*(.34+1.30*q.r)*(.82+.36*a); c.r*=.9+.3*q.r; } // one spray, cut out
            else { vec3 f=abs(fN); vec2 q=f.y>.6?P.xz:f.x>f.z?P.zy:P.xy; float t1=textureGrad(uLeaves,q*.62,(f.y>.6?pX.xz:f.x>f.z?pX.zy:pX.xy)*.62,(f.y>.6?pY.xz:f.x>f.z?pY.zy:pY.xy)*.62).r; c*=.30+1.55*t1; }
            #endif
            gE=c*(vec3(1.,.86,.55)*glow*n*1.5+.22*(1.-n)); } // leaves, with a little light coming through them
          else if(k==13){ float r=v, near=1.-smoothstep(.04,.30,w), churn=loop(vec2(u*6.3662,r*1.1-uTime*1.5),40.)*.6+loop(vec2(u*19.0986,r*2.6-uTime*2.4),120.)*.4, foam=smoothstep(.42,.80,churn+.75*(1.-smoothstep(1.4,4.6,r)))*(1.-smoothstep(3.2,7.5,r));
            float swell=sin(r*3.2-uTime*4.6+vnoise(P.xz*.9)*3.)*exp(-r*.13), rings=drops(P.xz*1.15)+drops(P.xz*1.7+31.); c*=.72+.35*vnoise(P.xz*.5+uTime*.15)+.30*swell; c+=vec3(.16,.22,.23)*(max(swell,0.)*.5+rings*.8*near*exp(-r*.07)); c=mix(c,vec3(.74,.84,.86),foam*.88);
            gR=mix(.08,.55,foam); gE=mix(vec3(.16,.42,1.),vec3(.60,.34,.95),.5+.5*sin(uTime*.1))*c*glow*n*.9; } // the pool: foam under the fall, a swell running out from it, and rings where stray drops land
          else if(k==14){ float a=vnoise(P.xz*.05), wheel=smoothstep(.55,.15,abs(abs(fract(u/3.6+.5)-.5)*3.6-.85)); c*=.86+.34*a+.10*(vnoise(P.xz*.7)-.5); c*=1.-.13*wheel; c=mix(c,c*1.5,.35*step(.90,hash21(floor(vec2(u/3.6,v/14.))))); gR=.86; // road: u from the middle, v along it
            #ifdef RICH
            { float tar=seal(P.xz*1.3+9.,w); c*=1.-.5*tar; float lid=length(vec2(fract(u/7.2+.23)-.5,(fract(v/46.)-.5)*6.39)*7.2); c=mix(c,vec3(.075,.07,.065)*(.8+.5*step(.5,fract(u*6.))),(1.-smoothstep(.34,.36+w,lid))*(1.-smoothstep(.05,.3,w))); c*=1.+grit*.7+(vnoise(P.xz*13.)-.5)*.26*close; gR=mix(.86,.45,tar*close); }
            #endif
          }
          else if(k==15){ vec2 q=vec2(u,v)/1.2; float a=hash21(floor(q)), band=step(.84,fract(u/7.2)); c*=.86+.22*a; c=mix(c,c*vec3(.66,.60,.56),band*.8); float g1=max(rule(u,1.2,.012,wu),rule(v,1.2,.012,wv)); c*=1.-.45*g1; float g2=max(rule(u,.4,.006,wu),rule(v+.2*step(.5,fract(u/.8)),.4,.006,wv))*(1.-smoothstep(.02,.09,w)); c*=1.-.28*g2; c*=.92+.16*vnoise(P.xz*.8); gR=.62; gE=c*glow*n*.9; } // paving
          diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  }; return m;
}
/** Paint on the ground: strokes that never get thinner than a pixel, only fainter. pixel: metres a pixel covers one metre away. */
function paint(pixel) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.uniforms.uPixel = pixel; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSide,aTone; uniform float uPixel; varying vec4 vInk; varying vec3 vWp;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float d=length(cameraPosition-position), h=max(aSide.z,d*uPixel*.6); transformed.xz+=aSide.xy*h; vInk=vec4(aTone.rgb,min(1.,aSide.z/h*1.05)*(1.-smoothstep(3200.,5200.,d))); vWp=transformed; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec4 vInk; varying vec3 vWp; uniform float uNight;`).replace('#include <color_fragment>', 'if(vInk.a<.01) discard; diffuseColor=vec4(vInk.rgb*(.86+.2*vnoise(vWp.xz*1.3)),vInk.a*(.74+.26*smoothstep(.25,.6,vnoise(vWp.xz*.8+3.))));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uNight*.10;');
  }; return m;
}
function lampwork() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight, uTime: U.uTime, uPR: { value: 1 } },
    vertexShader: `attribute vec4 aC,aD; varying vec3 vC; uniform float uPR,uNight,uTime; void main(){ vec3 to=cameraPosition-position; float d=max(length(to),1.); vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; float a=aC.a, f=1.; vec3 c=aC.rgb; if(dot(aD.xy,aD.xy)>.1) f=smoothstep(.05,.75,dot(to.xz,aD.xy)/max(length(to.xz),1.));
      if(aD.z>1.5) c=degrees(atan(to.y,length(to.xz)))>aD.w?vec3(1.,.97,.9):vec3(1.,.05,.03); else if(aD.z>.5) f*=1.-smoothstep(.03,.09,abs(fract(uTime*.95)*1.35-(1.-aD.w)));
      float shine=f*a*mix(a>1.05?.32:0.,1.,uNight), s=1900.*uPR*sqrt(max(shine,1e-4))/d; vC=c*shine*min(1.,s*s*.5+.10)*smoothstep(3.,26.,d); gl_PointSize=shine<.004?0.:clamp(s,1.7*uPR,12.*uPR); if(shine<.004) gl_Position=vec4(0.,0.,-9.,1.); }`,
    fragmentShader: 'varying vec3 vC; uniform float uNight; void main(){ float d=length(gl_PointCoord-.5)*2., a=smoothstep(1.,0.,d); gl_FragColor=vec4(vC*a*a*mix(3.,8.,uNight),1.); }' });
}

/** The same materials for the ground round Changi, which comes with the sectors of the map (changiGround.js). */
export function groundwork(deep, rich) { const pixel = { value: 0.001 }, works = buildings(deep, null, rich), ink = paint(pixel); return { pixel, works, ink }; }

/** Who waits on a plane, where, and where they stand when there is none: [thing, x to its left, z ahead of its main wheels, heading in degrees (0 as the plane, 90 to its left), the same three at rest, seconds after it stops, and before it leaves]. */
function crew(K, bridge) {
  const big = K.span > 50, r = K.r[0], n = K.nose, back = K.doors[K.doors.length > 4 ? 3 : K.doors.length - 1], hold = big ? K.wing.z + 4.5 : K.wing.z + 2.6, aft = K.wing.z - K.wing.chord[0] - (big ? 7 : 4.5), L = [];
  if (K.span < 12) return L; L.push(['power', -(r + 2.4), K.base + 2.5, 180, -7, n + 7, 90, 14, 70]); if (K.span < 29) { L.push(['fuel', -(K.span * 0.34), K.wing.z - 11, 0, -17, n + 6, 180, 40, 110]); return L; }
  L.push(big ? ['loader', -(r + 5.1), hold, -90, -15, n + 8, 90, 26, 95] : ['belt', -(r + 4.7), hold, -90, -14, n + 8, 90, 24, 80], ['belt', -(r + 4.7), aft, -90, -19, n + 5, 90, 32, 85], ['dollies', -(r + (big ? 13.5 : 11.5)), hold - 1.5, 180, -23, n + 9, 180, 38, 90], ['dollies', -(r + 11.5), aft + 1, 0, -26, n + 5, 180, 44, 75], ['fuel', -(K.span * 0.27 + 2), K.wing.z - K.span * 0.17 - K.wing.chord[1] - 7, 180, -11, n + 4.5, 90, 52, 130], ['catering', -(r + 5.3), back[0] + 0.2, -90, -29, n + 8, 180, 48, 120, back[1]]);
  if (!bridge) L.push(['steps', r + 4.75, K.doors[0][0], 90, 14, n + 7, -90, 16, 60, K.doors[0][1] / 3.35]); return L;
}

/** One airport. out: airfield() of airport.js, from the worker. green(): the trees of greenery.js. add(chore): puts off work to a frame with time to spare. The stands and moves in it are kept up to date by airliners.js. deep: the depth buffer can tell paving from the ground under it a long way off. */
export function createAirport({ out, small = false, deep = true, add, green = null }) {
  const rich = out.name === 'changi' && !small, group = new THREE.Group(), works = buildings(deep, null, rich), pixel = { value: 0.001 }, ink = paint(pixel), lampmat = lampwork(), far = [], busy = BUSY[+small]; group.matrixAutoUpdate = false; const things = {}; let ready = false, gone = false;
  const shape = (o, spec) => { const g = new THREE.BufferGeometry(); for (const [name, key, size, unit] of spec) g.setAttribute(name, new THREE.BufferAttribute(o[key], size, !!unit)); g.setIndex(new THREE.BufferAttribute(o.x, 1)); const [a, b, c, d, e, f] = o.box; g.boundingBox = new THREE.Box3(new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; }, SOLID = [['position', 'p', 3], ['normal', 'n8', 4, 1], ['aTone', 'c', 4, 1], ['aAt', 't', 2], ['aStuff', 'w', 4]], LINES = [['position', 'p', 3], ['aSide', 's', 4], ['aTone', 'c', 4, 1]];
  const keep = (m, x, z) => { m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); far.push([m, x, z]); return m; };
  for (const c of out.chunks) add(() => { if (gone) return; if (c.works) keep(new THREE.Mesh(shape(c.works, SOLID), works), c.x, c.z).castShadow = true; if (c.fine) { const m = keep(new THREE.Mesh(shape(c.fine, SOLID), works), c.x, c.z); m.castShadow = true; m.userData.far = FINE[+small]; m.visible = false; } [c.under, c.marks].forEach((part, i) => { if (!part) return; const m = keep(new THREE.Mesh(shape(part, LINES), ink), c.x, c.z); m.renderOrder = 0.9 + i * 0.1; m.userData.paint = true; if (!i) m.userData.under = true; }); });
  const L = out.lamps, n = L.length / 11, lampAt = new Float32Array(n * 3), lampC = new Float32Array(n * 4), lampD = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) lampAt[i * 3 + j] = L[i * 11 + j]; for (let j = 0; j < 4; j++) { lampC[i * 4 + j] = L[i * 11 + 3 + j]; lampD[i * 4 + j] = L[i * 11 + 7 + j]; } }
  add(() => { if (gone) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(lampAt, 3)); g.setAttribute('aC', new THREE.BufferAttribute(lampC, 4)); g.setAttribute('aD', new THREE.BufferAttribute(lampD, 4)); const m = new THREE.Points(g, lampmat); m.frustumCulled = false; m.renderOrder = 2; m.matrixAutoUpdate = false; group.add(m); });
  for (const [name, o] of Object.entries(out.things)) add(() => { if (gone) return; const most = /tunnel|sleeve|leg|cab|bogie/.test(name) ? out.bridges.length : name === 'cone' ? 260 : 90; if (!most) return; const m = new THREE.InstancedMesh(shape(o, SOLID), works, most); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); things[name] = { mesh: m, n: 0, most }; });
  add(() => { if (gone) return; snowify(group, { amount: 0.8 }); ready = true; });

  // Jewel: from far off the dome is as solid as it looks. Close by the glass clears, and the garden is there behind it.
  const jewel = out.jewel, open = { value: 0 }, [clearAt, hideAt] = GARDEN[+small]; let inner = null, rain = null, falls = 0;
  if (jewel) {
    const glass = buildings(deep, open, rich); add(() => { if (gone) return; rain = createRain(jewel, small); group.add(rain.group); });
    add(() => { if (gone) return; const m = keep(new THREE.Mesh(shape(jewel.glass, SOLID), glass), jewel.x, jewel.z); m.castShadow = true; snowify(m, { amount: 0.8 }); glass.transparent = true; glass.side = THREE.DoubleSide; glass.needsUpdate = true; m.renderOrder = 1; m.name = 'jewel'; });
    add(() => {
      if (gone) return; inner = new THREE.Group(); inner.name = 'garden'; inner.matrixAutoUpdate = false; inner.visible = false; inner.add(new THREE.Mesh(shape(jewel.shape, SOLID), works)); // nothing in here takes a shadow: the dome would throw one over all of it
      const G = green?.(); for (const [at, form] of [[jewel.palms, 'palm'], [jewel.trees, 'tree']]) if (G && at.length) { const m = new THREE.InstancedMesh(G[form][1], G.full.mat, 0); m.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); m.count = at.length / 16; m.userData.shared = true; m.userData.shapes = G[form]; m.computeBoundingSphere(); inner.add(m); }
      for (const m of inner.children) m.matrixAutoUpdate = false; group.add(inner);
    });
  }
  const smoke = createPuffs(small ? 60 : 160), reek = SMOKE[+small]; smoke.mesh.visible = false; group.add(smoke.mesh);
  /** A puff from every wheel as it meets the runway. Worked out afresh from the time since, so nothing has to be kept. */
  function tyres(eye) {
    let n = 0; const most = smoke.A.count, each = small ? 10 : 20;
    for (const m of out.moves) {
      const t = m.u - m.at[0]; if (!m.in || !(t >= 0 && t < 6)) continue; const K = KINDS[m.kind], legs = K.gear.body ? [-K.gear.x, -K.gear.body[0], K.gear.body[0], K.gear.x] : [-K.gear.x, K.gear.x], big = clamp(K.span / 60, 0.6, 1.25);
      for (let i = 0; i < each; i++) {
        const born = i * 0.035, age = t - born; if (age < 0 || age > 5) continue; pose(m, m.at[0] + born, p); if (Math.hypot(p.x - eye.x, p.z - eye.z) > reek) break;
        for (const x of legs) { if (n >= most) break; const s = (i * 0.618 + x * 0.37 + 9) % 1, v = age * (1.4 + s); smoke.A.setXYZW(n, p.x + p.fz * x + p.fx * v * 2.6, 0.5 + age * (0.55 + s * 0.5), p.z - p.fx * x + p.fz * v * 2.6, (0.8 + 2.7 * Math.sqrt(age)) * big * (0.8 + s * 0.4), 0); smoke.B.setXY(n++, Math.min(1, 0.12 + age / 5 + (i / each) * 0.35), s); }
      }
    }
    if (n || smoke.mesh.visible) smoke.show(n);
  }

  const place = (name, x, y, z, fx, fz, sy = 1, sz = 1, fy = 0) => { const t = things[name]; if (!t || t.n >= t.most) return; const l = Math.hypot(fx, fy, fz) || 1, Z = [fx / l, fy / l, fz / l], h = Math.hypot(Z[0], Z[2]) || 1, X = [Z[2] / h, 0, -Z[0] / h], Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]]; const e = t.mesh.instanceMatrix.array, o = t.n++ * 16; e[o] = X[0]; e[o + 1] = 0; e[o + 2] = X[2]; e[o + 3] = 0; for (let i = 0; i < 3; i++) { e[o + 4 + i] = Y[i] * sy; e[o + 8 + i] = Z[i] * sz; } e[o + 7] = e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; };
  const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

  /** A bridge q of the way from where it rests to the plane's door. */
  function bridge(b, q) {
    const s = smooth(q), t = b.to, rx = b.rest[0] - b.x, rz = b.rest[2] - b.z, r = Math.hypot(rx, rz), a0 = Math.atan2(rx, rz); let a = a0, len = r, y = b.rest[1], face = a0;
    if (t) { const cx = t[0] + t[3] * 2.45, cz = t[2] + t[4] * 2.45, dx = cx - b.x, dz = cz - b.z, far = Math.hypot(dx, dz); a = turn(a0, Math.atan2(dx, dz), smooth(Math.min(1, q * 1.6))); len = r + (far - r) * smooth((q - 0.3) / 0.7); y = b.rest[1] + (t[1] - 0.05 - b.rest[1]) * s; face = turn(a, Math.atan2(-t[3], -t[4]), s); b.most ??= Math.max(r, far); } b.most ??= r;
    const fx = Math.sin(a), fz = Math.cos(a), rise = (y - b.y) / len, first = Math.min(b.most * 0.56, len - 2.2), at = (d) => [b.x + fx * d, b.y + rise * d, b.z + fz * d], p0 = at(2.2), p1 = at(Math.max(2.4, len - 1.2 - b.most * 0.62)), k = Math.hypot(1, rise); place('tunnel', ...p0, fx, fz, 1, Math.max(0.5, first - 2.2) * k, rise); place('sleeve', ...p1, fx, fz, 1, Math.min(b.most * 0.62, len - 3.6) * k, rise);
    const c = at(len), g = at(Math.max(3.4, len - 3.6)); place('cab', ...c, Math.sin(face), Math.cos(face)); place('leg', g[0], 0.9, g[2], fx, fz, Math.max(0.5, g[1] - 0.95)); const w = a + (q > 0 && q < 1 ? 1.2 : 0); place('bogie', g[0], 0, g[2], Math.sin(w), Math.cos(w));
  }
  /** A vehicle q of the way from where it waits to where it works. It drives up, then backs in. */
  function vehicle(s, v, q) {
    const [name, x1, z1, h1, x0, z0, h0, , , lift] = v, to = (x, z) => [s.x + s.fz * x + s.fx * z, s.z - s.fx * x + s.fz * z], a = Math.atan2(s.fx, s.fz), H0 = a + (h0 * Math.PI) / 180, H1 = a + (h1 * Math.PI) / 180, P = to(x0, z0), Q = to(x1, z1); let x = P[0], z = P[1], h = H0;
    if (q >= 1) { [x, z] = Q; h = H1; } else if (q > 0) { const S = [Q[0] + Math.sin(H1) * 9, Q[1] + Math.cos(H1) * 9], t = Math.min(1, q / 0.72); if (t < 1) { const e = smooth(t), d = Math.hypot(S[0] - P[0], S[1] - P[1]) * 0.8, c = [P[0] + Math.sin(H0) * d * 0.5, P[1] + Math.cos(H0) * d * 0.5], g = (u) => [(1 - u) ** 2 * P[0] + 2 * u * (1 - u) * c[0] + u * u * S[0], (1 - u) ** 2 * P[1] + 2 * u * (1 - u) * c[1] + u * u * S[1]], [ax, az] = g(e), [bx, bz] = g(Math.min(1, e + 0.02)); x = ax; z = az; h = e > 0.975 ? Math.atan2(S[0] - c[0], S[1] - c[1]) : Math.atan2(bx - ax, bz - az); if (t > 0.8) h = turn(h, H1, smooth((t - 0.8) / 0.2)); } else { const e = smooth((q - 0.72) / 0.28); x = S[0] + (Q[0] - S[0]) * e; z = S[1] + (Q[1] - S[1]) * e; h = H1; } }
    const fx = Math.sin(h), fz = Math.cos(h); if (name === 'steps') { place(name, x, 0.06, z, fx, fz, lift); return; } place(name, x, 0.06, z, fx, fz); if (name === 'catering') { const y = 0.95 + (lift - 0.95) * smooth((q - 0.97) / 0.03); place('galley', x, y, z, fx, fz); place('jack', x, 0.85, z, fx, fz, Math.max(0.05, y - 0.9)); }
  }
  const p = {}, teams = out.stands.map((s, i) => (s.kind ? crew(KINDS[s.kind], out.bridges.some((b) => b.stand === i && b.to)) : [])), home = [0, 0];
  return {
    group, out, things, paint: ink, get ready() { return ready; }, /** How loud the waterfall in Jewel is from where the lens is, 0 to 1. */ get falls() { return falls; }, center: out.runways[0] && [(out.runways[0].a[0] + out.runways[0].b[0]) / 2, (out.runways[0].a[1] + out.runways[0].b[1]) / 2],
    update(clock, eye, metres, scale) {
      pixel.value = metres; lampmat.uniforms.uPR.value = scale; for (const [m, x, z] of far) m.visible = Math.hypot(x - eye.x, z - eye.z) < (m.userData.far ? m.userData.far : m.userData.under ? 1500 : m.userData.paint ? 6200 : 13000); if (!ready) return; for (const k in things) things[k].n = 0;
      if (jewel) { const d = Math.hypot(jewel.x - eye.x, eye.y * 0.7, jewel.z - eye.z); open.value = 1 - smooth((d - clearAt) / (hideAt - clearAt)); rain?.near(d); { const far = Math.hypot(jewel.x - eye.x, Math.max(0, eye.y - 22), jewel.z - eye.z); falls = (30 / Math.max(30, far)) ** 1.1 * (1 - smooth((far - 240) / 260)); } if (inner) { inner.visible = open.value > 0.004; for (const m of inner.children) if (m.userData.shapes) m.geometry = m.userData.shapes[d < LEAFY ? 0 : 1]; } }
      tyres(eye); if (out.tower && Math.hypot(out.tower[0] - eye.x, out.tower[1] - eye.z) < 2500) { const a = U.uTime.value * 1.3; place('radar', out.tower[0], out.tower[2] - 0.7, out.tower[1], Math.sin(a), Math.cos(a)); }
      for (const b of out.bridges) { if (Math.hypot(b.x - eye.x, b.z - eye.z, eye.y) > 3600) continue; const s = out.stands[b.stand]; let q = b.to ? 1 : 0; if (s?.turn && b.to) q = s.since < 0 || s.since === undefined ? 0 : Math.min(clamp((s.since - 14) / 20, 0, 1), clamp((s.until - 34) / 18, 0, 1)); bridge(b, q); }
      out.stands.forEach((s, i) => { if (!s.kind || Math.hypot(s.x - eye.x, s.z - eye.z, eye.y * 0.8) > busy) return; const idle = !s.turn && i % 3 === 0, here = s.since >= 0; for (const v of teams[i]) vehicle(s, v, idle || !here ? 0 : Math.min(clamp((s.since - v[7]) / 16, 0, 1), clamp((s.until - v[8] + 18) / 16, 0, 1))); const K = KINDS[s.kind]; if (here && s.since > 20 && s.until > 45 && K.span > 20) { const half = K.span / 2, w = K.wing, t = w.z - half * Math.tan((w.sweep * Math.PI) / 180); for (const [x, z] of [[half + 0.7, t], [-half - 0.7, t], [0, K.nose + 2.2], [0, K.nose - K.long - 1.6], ...(K.engines || []).flatMap(([x, , z]) => [[x, z + 1.6], [-x, z + 1.6]])]) place('cone', s.x + s.fz * x + s.fx * z, 0.06, s.z - s.fx * x + s.fz * z, 1, 0); }
        if (K.span > 20) { const Z = K.base + 5.3, rest = [9, K.nose + 6]; let a = null; if (here && s.turn) { const q = clamp((78 - s.until) / 18, 0, 1); vehicle(s, ['tug', 0, Z, 180, rest[0], rest[1], -90], q); a = 1; } if (a === null && (!s.turn || !out.moves.some((m) => m.stand === i && !m.in && m.u >= 0 && m.u < m.at[0] + 34))) vehicle(s, ['tug', 0, Z, 180, rest[0], rest[1], -90], 0); } });
      for (const m of out.moves) if (!m.in && m.u >= 0 && m.u < m.at[0] + 34 && KINDS[m.kind].span > 20) { // the tug that pushes back, and then goes home
        const K = KINDS[m.kind], s = out.stands[m.stand], Z = K.base + 5.3; pose(m, Math.min(m.u, m.at[0]), p); if (Math.hypot(p.x - eye.x, p.z - eye.z) > busy * 1.4) continue; const x = p.x + p.fx * Z, z = p.z + p.fz * Z, e = clamp((m.u - m.at[0] - 8) / 26, 0, 1); if (!e) { place('tug', x, 0.06, z, -p.fx, -p.fz); continue; }
        home[0] = s.x + s.fz * 9 + s.fx * (K.nose + 6); home[1] = s.z - s.fx * 9 + s.fz * (K.nose + 6); const d = Math.hypot(home[0] - x, home[1] - z), c = [x + p.fx * d * 0.35 + s.fz * 6, z + p.fz * d * 0.35 - s.fx * 6], g = (u) => [(1 - u) ** 2 * x + 2 * u * (1 - u) * c[0] + u * u * home[0], (1 - u) ** 2 * z + 2 * u * (1 - u) * c[1] + u * u * home[1]], u = smooth(e), [ax, az] = g(u), [bx, bz] = g(Math.min(1, u + 0.02)), h = turn(Math.atan2(-p.fx, -p.fz), Math.atan2(bx - ax || c[0] - x, bz - az || c[1] - z), smooth(e * 5)); place('tug', ax, 0.06, az, Math.sin(h), Math.cos(h));
      }
      for (const k in things) { const t = things[k]; t.mesh.count = t.n; t.mesh.visible = t.n > 0; if (t.n) { const b = t.mesh.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(0, t.n * 16); b.needsUpdate = true; } }
    },
    dispose() { gone = true; group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (!o.userData.shared) o.geometry?.dispose(); if (o.name === 'jewel') o.material.dispose(); }); rain?.dispose(); smoke.mesh.material.dispose(); works.dispose(); ink.dispose(); lampmat.dispose(); },
  };
}

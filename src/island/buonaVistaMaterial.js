import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { FINISH as M } from './buonaVistaSite.js';

// The airport vertex layout, with local surface coordinates and a finish per face.
// Shared across the active scenery sectors. No image requests or texture atlas.
export function vistaMaterial() {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = s => {
    s.uniforms.uNight = U.uNight;
    s.uniforms.uWet = U.uWet;
    const vars = 'varying vec4 vTone; varying vec2 vAt; flat varying vec2 vStuff; varying vec3 vWp;';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aTone,aStuff; attribute vec2 aAt; ${vars}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone=aTone; vAt=aAt; vStuff=aStuff.xy; vWp=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        ${NOISE_GLSL}
        ${vars}
        uniform float uNight,uWet;
        float finishR, finishM;
        vec3 lamps;
        float stripe(float x, float period, float radius, float px) {
          float d=abs(fract(x/period+.5)-.5)*period;
          return clamp(.5+(radius-d)/px,0.,1.)*min(1.,2.*radius/px);
        }
        float inset(float x, float a, float b, float px) {
          return clamp(.5+min(x-a,b-x)/px,0.,1.);
        }
      `)
      .replace('#include <color_fragment>', /* glsl */`
      {
        int kind=int(vStuff.x+.5);
        vec3 c=vTone.rgb, light=vec3(1.,.76,.45);
        float u=vAt.x, v=vAt.y, dx=max(.0001,fwidth(u)), dy=max(.0001,fwidth(v));
        float dist=length(vWp-cameraPosition), seed=vStuff.y;
        float grain=vnoise((vWp.xz+vWp.y)*.81);
        finishR=.72; finishM=0.; lamps=c*vTone.a*uNight*2.;
        if(kind==${M.panel}){
          float joint=max(stripe(u,2.,.014,dx),stripe(v,.87,.018,dy));
          c*=(1.-joint*.32)*(.955+.065*hash21(floor(vAt/vec2(2.,.87))));
          finishR=.45; finishM=.12;
        } else if(kind==${M.shop}||kind==${M.curtain}){
          bool shop=kind==${M.shop};
          float w=shop?1.65:1.42, h=shop?4.8:1.25;
          float bar=max(stripe(u,w,.039,dx),stripe(v,h,.036,dy));
          float pane=hash21(floor(vAt/vec2(w,h)));
          float sky=smoothstep(-.18,.45,(vWp.y-cameraPosition.y)/max(dist,.01));
          vec3 tint=mix(c*.51,c*1.45+vec3(.05,.09,.12),sky);
          tint*=.78+.17*pane+.24*vnoise(vec2(u*.1,v*.18));
          if(shop) {
            float head=inset(v,3.7,4.55,dy);
            tint=mix(tint,mix(vec3(.19,.06,.032),vec3(.14,.25,.22),hash11(floor(u/7.5))),head);
            bar=max(bar,stripe(u,8.25,.12,dx));
          } else {
            bar=max(bar,.6*stripe(v,.4167,.018,dy));
          }
          float lit=hash21(floor(vAt/vec2(6.6,3.2)));
          float interior=shop?(.07+.54*lit+.78*inset(v,3.52,3.75,dy)):(.038+.07*lit);
          lamps=light*(interior+uNight*(.06+.39*lit))*vTone.a*(1.-bar);
          c=mix(tint,vec3(.53,.60,.59),bar);
          finishR=mix(.14,.57,bar); finishM=.28*(1.-bar);
        } else if(kind==${M.stall}){
          // A shaded five-foot way: individual shop bays below a continuous canopy.
          float booth=hash11(floor(u)+seed), slat=hash11(floor(u*8.)+seed);
          vec3 sign=booth<.35?vec3(.64,.12,.055):booth<.65?vec3(.05,.32,.29):vec3(.80,.40,.06);
          float vertical=stripe(u,.2,.006,dx), posts=stripe(u,1.,.046,dx);
          float board=inset(v,2.62,3.22,dy), lampshade=inset(v,2.42,2.56,dy);
          float panes=inset(v,.19,2.41,dy)*(1.-max(vertical,posts));
          vec3 shop=mix(vec3(.035,.073,.081),vec3(.25,.32,.32),slat);
          shop*=.78+.17*grain-.46*stripe(v,1.18,.035,dy);
          if(booth<.17) shop=vec3(.32,.34,.33)*(1.-.49*stripe(v,.105,.018,dy));
          // Shelf rails and warm display windows beneath the shop fascia.
          float shelf=step(.45,booth)*inset(v,.37,1.74,dy)*inset(fract(u),.29,.93,dx);
          float stock=inset(fract(v*2.25),.08,.76,dy*2.25)*inset(fract(u*23.),.09,.91,dx*23.);
          vec3 item=mix(sign,vec3(.77,.64,.47),hash21(floor(vec2(u*23.,v*2.25))));
          shop=mix(shop,mix(vec3(.06,.06,.05),item,.63*stock),shelf);
          c=mix(c*.64,shop,panes);
          c=mix(c,sign,board);
          c=mix(c,vec3(.75,.73,.62),posts);
          lamps=(light*lampshade*.86+sign*board*.36+shop*panes*step(.17,booth)*(.32+slat))*(.19+.89*uNight);
          finishR=.55;
        } else if(kind==${M.office}){
          // Metres along the glass, one unit per floor up the towers.
          float bay=floor(u/1.55), floorNo=floor(v);
          float pane=hash21(vec2(bay,floorNo)+seed);
          float reflection=vnoise(vec2(u*.035,v*.32)+seed);
          float sky=smoothstep(-.2,.32,(vWp.y-cameraPosition.y)/max(dist,.01));
          vec3 glass=mix(.53*c,c*1.28+vec3(.08,.1,.11),sky);
          glass*=.76+.42*reflection+.16*pane;
          float spandrel=inset(fract(v),.035,.24,dy);
          float bars=max(stripe(u,1.55,.035,dx),stripe(v,.5,.009,dy));
          c=mix(glass,c*.74+vec3(.04,.058,.06),spandrel);
          c=mix(c,vec3(.57,.62,.64),max(bars,stripe(v,1.,.021,dy)));
          float suite=hash21(vec2(floor(bay/4.),floorNo)+seed);
          float interior=.018+.44*step(.57,suite)*(.54+.46*pane);
          lamps=mix(vec3(.72,.85,1.),light,pane)*uNight*interior*(1.-bars)*(1.-spandrel);
          finishR=.21; finishM=.27;
        } else if(kind==${M.shophouse}){
          // A plaster surround, a half-round fanlight and two timber leaves.
          // Each bay has its own louvres and a recessed pair of tall panes.
          vec2 p=fract(vAt);
          float x=abs(p.x-.5), y=p.y;
          float blur=max(dx,dy);
          float arch=length(vec2(x,max(0.,y-.686)*1.43));
          float frame=(1.-smoothstep(.304-blur,.304+blur,arch))*inset(y,.096,.96,dy);
          float window=(1.-smoothstep(.266-blur,.266+blur,arch))*inset(y,.136,.96,dy);
          float pane=hash21(floor(vAt)+seed);
          float leaf=inset(x,.127,.246,dx)*inset(y,.156,.652,dy);
          float bars=max(stripe(u-.5,1.,.012,dx),stripe(v-.676,1.,.015,dy));
          float grille=(1.-smoothstep(.016,.028+blur,abs(x-1.34*(y-.68))))*step(.68,y);
          vec3 timber=mix(vec3(.023,.107,.091),vec3(.147,.041,.017),step(.55,hash11(seed)));
          vec3 recess=vec3(.024,.091,.094)*(.77+.35*pane);
          recess=mix(recess,timber*(1.-.52*stripe(v,.043,.009,dy)),leaf);
          vec3 stucco=vec3(.91,.862,.732);
          c=mix(c*(.89+.15*grain),stucco,max(frame,stripe(v-.062,1.,.027,dy)));
          c=mix(c,mix(recess,stucco,max(bars,grille)),window);
          lamps=light*uNight*step(.53,pane)*window*(1.-max(leaf,bars))*.31;
        } else if(kind==${M.cycle}){
          // Painted two-way cycle track. u is cumulative distance along
          // the way so the dashes and chevrons survive cuts at tile edges.
          float dash=stripe(v-1.5,4.,.042,dy)*stripe(u,5.,.92,dx);
          vec2 arrow=vec2(mod(u+8.,21.)-10.5,mod(v,1.5)-.75);
          float chevron=abs(arrow.x+sign(v-1.5)*abs(arrow.y)*1.32);
          float mark=(1.-smoothstep(.056,.095+dx,chevron))*inset(arrow.y,-.37,.37,dy);
          c*=.88+.18*grain+.095*vnoise(vWp.xz*5.7);
          c=mix(c,vec3(.93,.84,.66),.93*max(dash,mark)*(1.-smoothstep(55.,177.,dist)));
          finishR=.89-.62*uWet;
        } else if(kind==${M.drum}){
          // u follows the circumference. Offset plate seams on alternate courses.
          float seam=max(stripe(v-.62,2.4,.024,dy),stripe(u+5.*mod(floor((v-.62)/2.4),2.),10.,.016,dx));
          float band=seed/3.-v;
          float hoop=max(stripe(v-.65,64.,.115,dy),inset(band,.22,.44,dy));
          c*=.96+.06*grain-.19*seam-.42*hoop;
          c*=.59+.41*smoothstep(.48,1.03,v);
          finishR=.48-.25*uWet; finishM=.08;
        } else if(kind==${M.cap}){
          // Each wedge runs out from the centre in metres. Keep the dark
          // perimeter seal and rolled lip visible from above.
          float seal=inset(seed/3.-v,.11,.42,dy);
          float seam=1.-smoothstep(.02,.04+dx+.5*dy,.5*v-abs(u));
          c*=.95+.065*grain-.14*stripe(v,3.5,.024,dy)-.17*seam-.56*seal;
          c=mix(vec3(.58,.6,.58),c,smoothstep(.43,.64+dy,v));
          finishR=.51-.23*uWet; finishM=.13;
        } else if(kind==${M.sheet}){
          float rib=stripe(u,.33,.032,dx);
          float join=max(stripe(u,3.3,.039,dx),stripe(v,12.,.047,dy));
          c*=(.93+.08*grain+.14*rib)*(1.-.46*join);
          finishR=.46-.23*uWet; finishM=.19;
        } else if(kind==${M.solar}){
          float panel=max(stripe(u,1.07,.027,dx),stripe(v,1.82,.029,dy));
          float grid=max(stripe(u,.17833,.006,dx),stripe(v,.182,.006,dy));
          c*=.72+.44*hash21(floor(vAt/vec2(1.07,1.82)))+.34*grid;
          c=mix(c,vec3(.39,.42,.43),panel);
          finishR=.23; finishM=.23;
        } else if(kind==${M.shutter}){
          float slat=stripe(v,.16,.024,dy);
          float arch=inset(v,2.45,3.11,dy)*inset(abs(fract(u*.25)-.5),.025,.44,dx*.25);
          c=mix(c*(.92+.1*grain-.45*slat),vec3(.04,.07,.08),arch);
          lamps=light*arch*.26*uNight;
        } else if(kind==${M.tiles}){
          float rib=stripe(u,.245,.034,dx), course=stripe(v,.31,.015,dy);
          c*=(.82+.19*grain+.22*rib)*(1.-.41*course);
          finishR=.74-.43*uWet;
        } else if(kind==${M.flats}||kind==${M.corridor}||kind==${M.walkup}||kind==${M.gallery}||kind==${M.brickwork}||kind==${M.home}||kind==${M.veranda}){
          // u counts bays along this face. Each integer of v is one real storey.
          vec2 id=floor(vAt);
          float x=fract(u), y=fract(v), room=hash21(id+seed), pane=hash21(vec2(floor(u*5.),id.y)+seed);
          float daylight=1.-uNight;
          bool clay=kind==${M.walkup}||kind==${M.gallery}||kind==${M.brickwork};
          if(clay) {
            vec2 p=kind==${M.brickwork}?vAt:vAt*vec2(3.5,3.15);
            p.x+=.12*mod(floor(p.y/.08),2.);
            vec2 w=max(fwidth(p),vec2(.001));
            float joint=max(stripe(p.x,.24,.005,w.x),stripe(p.y,.08,.005,w.y));
            c=mix(c*(.81+.28*hash21(floor(p/vec2(.24,.08)))),vec3(.52,.41,.33),joint*.57);
          }
          if(kind==${M.veranda}){
            float edge=min(x,1.-x);
            float opening=inset(x,.038,.962,dx)*inset(y,.325,.925,dy);
            float bars=max(stripe(v-.415,1.,.019,dy),stripe(v-.35,1.,.012,dy));
            bars=max(bars,stripe(u,.125,.004,dx)*step(y,.42));
            vec3 recess=mix(vec3(.028,.048,.055),vec3(.19,.23,.23),.55*room+.45*y);
            recess*=1.-.6*inset(x,.19,.48,dx)*step(y,.79);
            recess*=.53+.47*smoothstep(.03,.18,min(edge,.93-y));
            c=mix(c,mix(recess,vec3(.62,.65,.62),bars),opening);
            c=mix(c,vec3(.81,.82,.76),max(stripe(v-.29,1.,.025,dy),stripe(u,1.,.034,dx)));
            lamps=light*opening*(.04+.12*room+.66*inset(y,.82,.85,dy)*inset(x,.32,.69,dx))*uNight;
          } else if(kind==${M.gallery}||kind==${M.corridor}){
            float hole=(clay?inset(x,.015,.985,dx):inset(x,.23,.77,dx))*inset(y,.32,.93,dy);
            float handrail=stripe(v-.44,1.,.018,dy);
            float reveal=max(inset(x,.23,.274,dx),inset(y,.86,.93,dy));
            vec3 recess=mix(vec3(.025,.042,.049),vec3(.20,.21,.20),step(y,.47));
            recess=mix(recess,vec3(.27,.29,.30),reveal*.82);
            handrail=max(handrail,stripe(u,.125,.004,dx)*step(y,.45));
            c=mix(c,mix(recess,vec3(.49),handrail),hole);
            lamps=light*hole*uNight*.14;
          } else if(kind!=${M.brickwork}){
            float win=(clay?inset(x,.14,.86,dx):inset(x,.064,.936,dx))*inset(y,.23,.84,dy);
            float rim=max(stripe(u-.064,1.,.013,dx),stripe(u+.064,1.,.013,dx));
            float bars=max(stripe((x-.064)/.872,.2,.009,dx*1.15),stripe(v-.56,1.,.013,dy));
            bars=max(bars,max(rim,max(stripe(v-.25,1.,.023,dy),stripe(v-.82,1.,.022,dy))));
            float grille=stripe(v,.061,.006,dy)*step(.72,room);
            float blind=step(.80,pane)*step(.52,y);
            vec3 paneCol=mix(vec3(.012,.062,.076),vec3(.165,.35,.30),.23*room+.77*pane);
            paneCol=mix(paneCol,vec3(.52,.49,.40),blind*.77);
            paneCol*=.8+.2*daylight;
            c*=.88+.09*room-.20*stripe(v,.082,.005,dy);
            c=mix(c,mix(paneCol,vec3(.73,.78,.75),max(bars,grille)),win);
            if(!clay) c=mix(c,vec3(.76,.79,.77),max(stripe(u,1.,.036,dx),stripe(v-.19,1.,.023,dy)));
            lamps=light*step(.62,room)*win*(1.-bars)*uNight*(.23+.4*pane);
            finishR=mix(.75,.24,win*(1.-bars));
            if(kind==${M.home}) {
              // Condensers belong to individual flats. Fade their thin vanes
              // before a grill would occupy less than a pixel.
              float unit=step(.64,room)*inset(x,.64,.9,dx)*inset(y,.025,.24,dy)*(1.-smoothstep(95.,225.,dist));
              float vent=1.-smoothstep(.071,.092+dx,length(vec2(x-.744,(y-.131)*.84)));
              c=mix(c,vec3(.67,.68,.63)*(1.-vent*(.58-.31*stripe(u,.024,.004,dx))),unit);
              lamps*=1.-unit;
            }
          }
        } else if(kind==${M.deck}){
          // Recessed ground-floor bays. Keep the building footprint solid for flight.
          float x=fract(u), bay=hash11(seed+floor(u)), pier=stripe(u,1.,.052,dx);
          float gap=inset(v,.09,3.51,dy)*(1.-pier);
          float inner=inset(x,.21,.81,dx)*inset(v,.61,2.92,dy);
          vec3 inside=mix(vec3(.048,.066,.069),vec3(.18,.2,.19),bay);
          inside*=1.-.55*inset(v,3.02,3.46,dy);
          inside=mix(inside,vec3(.47,.49,.45),stripe(u+.18,1.,.044,dx));
          inside=mix(inside,vec3(.15,.16,.15),inset(v,.09,.57,dy));
          if(bay>.68) inside=mix(inside,vec3(.13,.17,.18)*(1.-.53*stripe(v,.12,.028,dy)),inner);
          else inside=mix(inside,vec3(.24,.35,.32),inner*.72);
          c=mix(c*(.7+.3*step(.63,v)),inside,gap);
          lamps=light*gap*(.04+.09*inner+.72*inset(v,2.94,3.04,dy)*inset(x,.35,.65,dx))*uNight;
        } else if(kind==${M.vent}){
          float cut=inset(v,.38,3.55,dy)*(1.-stripe(u,3.2,.24,dx));
          c=mix(vec3(.66,.69,.69),vec3(.16,.18,.18)*(1.-.68*stripe(v,.11,.026,dy)),cut);
        } else if(kind==${M.grille}){
          c*=.6+.4*stripe(v,.09,.018,dy);
          finishM=.3;
        } else if(kind==${M.bricks}||kind==${M.paving}||kind==${M.stone}||kind==${M.mall}){
          bool brick=kind==${M.bricks};
          vec2 span=brick?vec2(.26,.13):kind==${M.stone}?vec2(.9,.9):vec2(.58,.42);
          vec2 uv=vAt/span;
          if(brick) uv.x+=.5*mod(floor(uv.y),2.);
          float w=brick?.005:.008;
          float seam=max(stripe(uv.x*span.x,span.x,w,dx),stripe(v,span.y,w,dy));
          float soften=smoothstep(.03,.22,max(dx,dy));
          float cell=hash21(floor(uv));
          c*=mix((.80+.36*cell)*(1.-seam*.63),.92,soften);
          c*=.82+.25*grain+.15*(hash21(floor(vAt*80.))-.5)*(1.-soften);
          if(kind==${M.mall}){
            // Two staggered rows of lamps, with a little spill from the shops.
            vec2 d=vec2(mod(u+14.,28.)-14.,v+2.62);
            vec2 e=vec2(mod(u,28.)-14.,v-2.62);
            float pool=1.-smoothstep(0.,50.,min(dot(d,d),dot(e,e)));
            lamps=c*light*(.08+.61*pool+.23*smoothstep(2.9,4.2,abs(v)))*uNight;
          }
          finishR=.88-.55*uWet;
        } else if(kind==${M.grass}){
          c*=.65+.36*grain+.45*vnoise(vWp.xz*8.+vWp.y);
        } else c*=.97+.055*grain;
        // Soft warm fill from the paved court and the void decks, where the sun is occluded.
        lamps+=c*vec3(.23,.16,.082)*(1.-uNight);
        diffuseColor.rgb=c;
      }
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=finishR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=finishM;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lamps;');
  };
  return m;
}

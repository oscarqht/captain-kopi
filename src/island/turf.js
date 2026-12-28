import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { SNOW } from '../snow.js';

// Blades of grass round the camera when it is low over Changi. There is one fixed carpet of them: the graphics card moves it along with the camera,
// plants each tuft at a place of its own, and leaves out those that would stand on a road, a taxiway or anything else that is not grass.
const SIDE = 176, SPACE = 0.38, BLADES = 7, LOW = 42; // tufts along each side; metres between them; blades in each; metres up to which they are drawn

/** ground: what createGround() gives, for its maps of what is grass. */
export function createTurf(ground) {
  const g = new THREE.InstancedBufferGeometry(), P = [], n = SIDE * SIDE, at = new Float32Array(n * 2); for (let b = 0; b < BLADES; b++) P.push(-1, 0, b, 1, 0, b, 0, 1, b);
  for (let i = 0; i < n; i++) { at[i * 2] = (i % SIDE) - SIDE / 2; at[i * 2 + 1] = Math.floor(i / SIDE) - SIDE / 2; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(at, 2)); g.instanceCount = n;
  const { tKinds, tRoads, tWhere, uGrid, uGridN } = ground.uniforms, uPixel = { value: 0.001 }, m = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tKinds, tRoads, tWhere, uGrid, uGridN, uPixel, uTime: U.uTime, uGust: U.uGust });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nprecision highp sampler2DArray;
      attribute vec2 aCell; varying vec3 vBlade; uniform sampler2DArray tKinds,tRoads; uniform sampler2D tWhere; uniform vec4 uGrid; uniform vec2 uGridN; uniform float uPixel,uTime,uGust;
      float tarmac(vec3 at,vec2 o){ return textureLod(tRoads,at+vec3(o,0.),0.).r; }`)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed=vec3(0.); vBlade=vec3(0.);
        { vec2 id=floor(cameraPosition.xz/${SPACE.toFixed(2)})+aCell; float h1=hash21(id*.731+.5), h2=hash21(id*1.37+7.3), b=position.z, h3=hash21(id*.57+b*3.1+1.7), h4=hash21(id*.91+b*5.7);
          vec2 p=(id+vec2(h1,h2))*${SPACE.toFixed(2)}, sp=(uGrid.z>0.?(p-uGrid.xy)/uGrid.z:vec2(0.)); float k=1./(uGrid.z+2.*uGrid.w), d=length(p-cameraPosition.xz);
          vec3 at=vec3((fract(sp)*uGrid.z+uGrid.w)*k,floor(texelFetch(tWhere,ivec2(floor(sp))*16+8,0).g*255.+.5)); float e=3.4*k, green=textureLod(tKinds,at,0.).g;
          float road=max(tarmac(at,vec2(0.)),max(max(tarmac(at,vec2(e,0.)),tarmac(at,vec2(-e,0.))),max(tarmac(at,vec2(0.,e)),tarmac(at,vec2(0.,-e)))));
          float clump=vnoise(p*.55), keep=step(.21,green)*step(road,.2)*step(.16,h1*.55+clump*.6)*(1.-smoothstep(${(SIDE * SPACE * 0.32).toFixed(1)},${(SIDE * SPACE * 0.49).toFixed(1)},d+h2*4.));
          float tall=keep*(.10+.17*h3+.30*smoothstep(.60,.85,clump)*h4+.26*step(.97,h2)), a=h3*6.2832, w=max(.011+.010*h4,d*uPixel*.75);
          vec2 side=vec2(cos(a),sin(a)), lean=vec2(-side.y,side.x)*(.25+.5*h4)+vec2(.35,.12)*(.4+uGust)*sin(uTime*(1.7+h1)+p.x*.35+p.y*.22)*.35, root=(vec2(h3,h4)-.5)*.34;
          if(tall>.01){ transformed=vec3(p.x+root.x+side.x*w*position.x*(1.-position.y)+lean.x*tall*position.y,tall*position.y,p.y+root.y+side.y*w*position.x*(1.-position.y)+lean.y*tall*position.y); vBlade=vec3(mix(position.y,.52,smoothstep(7.,26.,d)*.85),h2,clump); } }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=mix(mix(vec3(.050,.088,.020),vec3(.125,.165,.045),vBlade.y),vec3(.24,.21,.10),step(.86,vBlade.y)*.7)*(.34+1.25*vBlade.x)*(.8+.4*vBlade.z);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;');
  };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'turf'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false;
  return { mesh, update(eye, metres, near) { mesh.visible = near && eye.y < LOW && SNOW.uSnow.value < 0.15; uPixel.value = metres; }, dispose() { g.dispose(); m.dispose(); } };
}

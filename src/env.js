import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';

const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const dir = (elev, az) => {
  const e = (elev * Math.PI) / 180, a = (az * Math.PI) / 180; // azimuth: 0 = north, 90 = east
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

// Each hour only sets the sun, the air and the camera; colours come from light travelling through the atmosphere.
// haze: extinction per metre at sea level for red, green, blue. turb: how much dust and moisture is in the air.
// sky scales scattered radiance, fill controls bounced light, key sets camera metering and shade tints shadows.
export const TIMES = {
  day: { label: 'Midday', sun: dir(34, 300), E: 6.1, turb: 3.6, haze: [4.6e-5, 7.0e-5, 11.5e-5], night: 0, exposure: 0.90, key: 0.23, fill: 0.52, sky: [2.58, 3.06, 3.52], shade: [0.64, 0.90, 1.26], cloud: 0.43, water: C('#0d2f3c', 0.55) },
  golden: { label: 'Golden hour', sun: dir(8.5, 297), E: 7.8, turb: 4.1, haze: [6.5e-5, 8.2e-5, 11e-5], night: 0, exposure: 1.12, key: 0.25, fill: 1.12, sky: [1.21, 0.95, 0.70], shade: [0.98, 1.02, 1.03], cloud: 0.34, air: C('#ffe1af', 0.08), water: C('#0f3036', 0.55) },
  dusk: { label: 'Sunset', sun: dir(3.2, 292), E: 9.6, turb: 4.2, haze: [11e-5, 12.5e-5, 15e-5], night: 0.16, exposure: 1.01, key: 0.175, fill: 1.0, sky: [1.25, 1.18, 1.07], shade: [0.88, 0.97, 1.20], cloud: 0.33, water: C('#0a1f28', 0.5) },
  night: { label: 'Blue hour', sun: dir(24, 118), E: 0.34, turb: 2, haze: [5e-5, 6e-5, 8e-5], night: 1, moon: true, exposure: 1.32, key: 0.066, fill: 0.88, sky: [1, 1, 1], shade: [0.80, 0.92, 1.16], cloud: 0.42, air: C('#1d2f7a', 0.16), water: C('#061422', 0.6) },
};
// Street Play has its own sun: a clear one off the bay, high enough to reach the pavement between towers and throw long shadows. Flight keeps the hours above.
// Shade belongs to the sky and stays cool, while sun, lamps and windows stay warm: that contrast is most of what makes an hour read as itself.
TIMES.day.street = { sun: dir(48, 118), E: 7.2, fill: 1, sky: [1.5, 2.05, 2.7], warm: [1, 1, 1.02], shade: [0.98, 1, 1.02], exposure: 0.92, look: { meter: 0.182, lift: 0.11, colour: 1.20, contrast: 0.46, glare: 0.03, cool: [0.90, 0.99, 1.15], warm: [1.05, 1, 0.94] } };
TIMES.golden.street = { sun: dir(23, 113), E: 9.2, turb: 4, sky: [1, 1.36, 1.95], fill: 1, warm: [1.05, 1, 0.92], shade: [1.05, 1, 0.93], exposure: 0.98, key: 0.21, cloud: 0.42, air: C('#ffe1af', 0.02), damp: 0.30, mist: 0.0034, look: { meter: 0.176, lift: 0.12, colour: 1.20, contrast: 0.40, glare: 0.05, cool: [0.86, 0.98, 1.20], warm: [1.12, 1, 0.82] } };
TIMES.dusk.street = { sun: dir(2.2, 286), E: 11.5, sky: [1.15, 1.05, 1.75], fill: 1, night: 0.62, shade: [1.0, 0.95, 1.08], exposure: 1.0, key: 0.16, cloud: 0.42, air: C('#3f55c0', 0.10), damp: 0.85, mist: 0.0030, look: { meter: 0.130, lift: 0.10, colour: 1.18, contrast: 0.38, cool: [0.82, 0.97, 1.28], warm: [1.13, 1, 0.84], glare: 0.06 } };
TIMES.night.street = { E: 0.5, fill: 1, damp: 1, mist: 0.0030, shade: [0.94, 0.95, 1.08], air: C('#2450c8', 0.36), look: { meter: 0.098, lift: 0.10, colour: 1.10, contrast: 0.40, cool: [0.83, 0.98, 1.25], warm: [1.16, 1, 0.76], glare: 0.075 } };
export const TIME_ORDER = ['day', 'golden', 'dusk', 'night'];

/** Uniform objects shared by reference across every custom shader. */
export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uMoon: { value: 0 }, tSky: { value: null },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: new THREE.Color() }, uAir: { value: new THREE.Color() },
  uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() },
  uSkyTint: { value: new THREE.Vector3() }, uDisc: { value: 1 }, uHaze: { value: new THREE.Vector3() },
  uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uWaterCol: { value: new THREE.Color() },
  // weather: uOver greys the sky, uCover closes the cloud deck, uRain is falling rain, uWet soaked ground, uGust rough water, uBolt lightning
  uOver: { value: 0 }, uCover: { value: 0 }, uRain: { value: 0 }, uWet: { value: 0 }, uGust: { value: 0 }, uBolt: { value: 0 }, uBoltDir: { value: new THREE.Vector3(0, 0.3, -1) }, uOverCol: { value: new THREE.Color() },
};

export const NOISE_GLSL = /* glsl */`
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

// ------------------------------------------------------------------ atmosphere
// Single scattering through Rayleigh, Mie and ozone layers with a small isotropic term for multiple scattering (lengths in km).
const ATMO = /* glsl */`
const float RG=6360., RT=6460.; const vec3 BR=vec3(5.802,13.558,33.1)*1e-3, BO=vec3(.650,1.881,.085)*1e-3;
float exitT(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; return h<0.?-1.:-b+sqrt(h); }
vec3 dens(float h){ return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 sunT(vec3 p,vec3 s,float turb){ float b=dot(p,s),q=dot(p,p)-b*b; if(b<0.&&q<RG*RG) return vec3(0.);
  float t=exitT(p,s,RT),dt=t/10.; vec3 od=vec3(0.); for(int i=0;i<10;i++) od+=dens(length(p+s*dt*(float(i)+.5))-RG)*dt;
  return exp(-(BR*od.x+4.4e-3*turb*od.y+BO*od.z)); }
vec3 scatter(vec3 d,vec3 s,float turb){
  vec3 o=vec3(0.,RG+.25,0.); float tg=exitT(o,d,RG),t=exitT(o,d,RT); { float b=dot(o,d),h=b*b-dot(o,o)+RG*RG; if(b<0.&&h>0.) t=-b-sqrt(h); }
  float mu=dot(d,s),pr=.0596831*(1.+mu*mu),g=.78,pm=.1193662*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  vec3 L=vec3(0.),od=vec3(0.); float a=0.; for(int i=0;i<40;i++){ float k=(float(i)+1.)/40.,b=t*k*k,dt=b-a; vec3 p=o+d*(a+b)*.5; a=b; vec3 q=dens(length(p)-RG); od+=q*dt*.5;
    vec3 T=exp(-(BR*od.x+4.4e-3*turb*od.y+BO*od.z)),S=sunT(p,s,turb); od+=q*dt*.5; vec3 sr=BR*q.x,sm=vec3(4e-3*turb*q.y);
    L+=T*(S*(sr*pr+sm*pm)+(S*.6+.12*max(s.y+.12,0.))*(sr+sm)*.055)*dt; } return L; }`;

/** skyBase(dir): radiance of the sky, looked up from a small table baked whenever the hour changes. */
export const SKY_GLSL = /* glsl */`
uniform sampler2D tSky; uniform vec3 uSun,uLight,uAir,uGroundCol,uSkyTint; uniform float uDisc,uNight,uMoon,uOver,uBolt; uniform vec3 uOverCol,uBoltDir;
vec3 skyBase(vec3 d){
  float e=asin(clamp(d.y,-1.,1.))/1.5707963, v=.5+.5*sign(e)*sqrt(abs(e));
  float a=acos(clamp(dot(normalize(d.xz+1e-6),normalize(uSun.xz+1e-6)),-1.,1.))/3.14159265;
  vec3 c=texture2D(tSky,vec2(a,v)).rgb*uSkyTint+uAir*(.55+.9*pow(1.-clamp(d.y,0.,1.),4.));
  // rain cloud: a flat grey lid, a little brighter low down and toward the hidden sun
  if(uOver>0.) c=mix(c,uOverCol*(mix(1.16,.66,smoothstep(0.,.55,d.y))+.30*pow(max(dot(d,uSun),0.),3.)),uOver);
  return c+vec3(.70,.82,1.)*uBolt*(.22+1.5*pow(max(dot(d,uBoltDir),0.),7.));
}`;

function createAtmosphere(renderer) {
  const rt = new THREE.WebGLRenderTarget(256, 192, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const u = { s: { value: new THREE.Vector3() }, turb: { value: 1 }, E: { value: 1 } }, whole = renderer.extensions.has('EXT_color_buffer_float'), probe = new THREE.WebGLRenderTarget(4, 1, { type: whole ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false }); // some phones can only draw to half floats
  const mk = (body) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy*2.,0.,1.); }', fragmentShader: `${ATMO} varying vec2 vUv; uniform vec3 s; uniform float turb,E; void main(){ ${body} }` });
  const lut = mk('float a=vUv.x*3.14159265,q=vUv.y*2.-1.,e=sign(q)*q*q*1.5707963; vec2 h=normalize(s.xz+1e-6); vec2 dh=cos(a)*h+sin(a)*vec2(-h.y,h.x); gl_FragColor=vec4(scatter(normalize(vec3(dh.x*cos(e),sin(e),dh.y*cos(e))),s,turb)*E,1.);');
  // sunlight at ground level, then zenith, mean and horizon sky, read back once for the lights
  const read = mk(`vec3 c; float x=gl_FragCoord.x; if(x<1.) c=sunT(vec3(0.,RG+.15,0.),s,turb); else if(x<2.) c=scatter(vec3(0.,1.,0.),s,turb);
    else if(x<3.){ c=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.7853982; c+=scatter(normalize(vec3(cos(a),.75,sin(a))),s,turb)/8.; } } else c=scatter(normalize(vec3(-s.x,.05,-s.z)),s,turb); gl_FragColor=vec4(c*E,1.);`);
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1)), cam = new THREE.OrthographicCamera(); quad.frustumCulled = false; scene.add(quad); U.tSky.value = rt.texture; const px = whole ? new Float32Array(16) : new Uint16Array(16), num = whole ? (v) => v : THREE.DataUtils.fromHalfFloat;
  return (t) => { u.s.value.copy(t.sun); u.turb.value = t.turb; u.E.value = t.E; quad.material = lut; renderer.setRenderTarget(rt); renderer.render(scene, cam); quad.material = read; renderer.setRenderTarget(probe); renderer.render(scene, cam); renderer.readRenderTargetPixels(probe, 0, 0, 4, 1, px); renderer.setRenderTarget(null); const c = (i) => new THREE.Color(num(px[i * 4]), num(px[i * 4 + 1]), num(px[i * 4 + 2])); return { sun: c(0), zenith: c(1), sky: c(2), horizon: c(3) }; };
}

// Street Play's sun is a disc, not a point: a shadow is crisp where it touches whatever casts it and softens with distance.
// Three maps sit side by side: arm's length, the block, and a fixed one of the whole quarter. Look for casters, average how far
// away they are, then blur by that much in whichever map has texels of about the right size.
const STREET_SUN = /* glsl */`
  #ifdef STREET_SUN
    uniform sampler2D tSunRaw; uniform float uFrame;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      #define TOWARD 1.
    #else
      #define TOWARD -1.
    #endif
    float sunRaw( vec2 uv ) { return dot( texture2D( tSunRaw, uv ), vec4( .99609375, .0038909912, 1.51991844e-5, 5.96046448e-8 ) ); }
    vec2 sunScale( mat4 m ) { return vec2( length( vec3( m[0][0], m[1][0], m[2][0] ) ), length( vec3( m[0][1], m[1][1], m[2][1] ) ) ); }
    float sunDepth( mat4 m ) { return length( vec3( m[0][2], m[1][2], m[2][2] ) ); }
    bool sunIn( vec3 p, float tile ) { vec2 q = abs( p.xy - vec2( ( tile + .5 ) / 3., .5 ) ); return q.x < .1645 && q.y < .4935 && p.z > 0. && p.z < 1.; }
    float streetSun( sampler2DShadow map, vec3 wp, vec3 wn, int o ) {
      mat4 A = sunShadowMatrix[ o ], B = sunShadowMatrix[ o + 1 ], C = sunShadowMatrix[ o + 2 ]; if ( dot( wn, vec3( C[0][2], C[1][2], C[2][2] ) ) * TOWARD < - .16 * sunDepth( C ) ) return 0.; // turned away from the sun: in its own shade
      vec3 a = ( A * vec4( wp + wn * .014, 1. ) ).xyz, b = ( B * vec4( wp + wn * .06, 1. ) ).xyz, c = ( C * vec4( wp + wn * .32, 1. ) ).xyz;
      bool ina = sunIn( a, 0. ), inb = sunIn( b, 1. ), inc = sunIn( c, 2. ); if ( ! ina && ! inb && ! inc ) return 1.;
      float ph = interleavedGradientNoise( gl_FragCoord.xy + uFrame * 5.588238 ) * PI2, n = 0., s = 0., m = 0., t = 0.;
      if ( inc ) { vec2 k = sunScale( C ) * 1.15; float z = TOWARD / sunDepth( C ); for ( int i = 0; i < 4; i ++ ) { float d = ( sunRaw( c.xy + vogelDiskSample( i, 4, ph + 1. ) * k ) - c.z ) * z; if ( d > ( ina || inb ? 14. : .9 ) ) { m += 1.; t += d; } } if ( m > 3.5 ) return 0.; } // deep in the shade of a tower: nothing nearer matters
      if ( ina || inb ) { vec3 p = ina ? a : b; vec2 k = ina ? sunScale( A ) * .10 : sunScale( B ) * .17; float z = TOWARD / ( ina ? sunDepth( A ) : sunDepth( B ) );
        for ( int i = 0; i < 5; i ++ ) { float d = ( sunRaw( p.xy + vogelDiskSample( i, 5, ph ) * k ) - p.z ) * z; if ( d > ( ina ? .03 : .10 ) ) { n += 1.; s += d; } } }
      if ( n + m < .5 ) return 1.; if ( n > 4.5 && ! inc ) return 0.;
      float r = clamp( ( s + t ) / ( n + m ) * .0068, .010, 1.4 ); int use = ina && r < .075 ? 0 : ( ina || inb ) && ( r < .45 || ! inc ) ? 1 : 2;
      mat4 M = use == 0 ? A : use == 1 ? B : C; r = max( r, use == 0 ? .014 : use == 1 ? .080 : .30 ); vec3 p = ( M * vec4( wp + wn * ( ( use == 0 ? .012 : use == 1 ? .05 : .25 ) + r * .9 ), 1. ) ).xyz; vec2 k = sunScale( M ) * r; p.z += TOWARD * sunDepth( M ) * ( use == 0 ? .012 : use == 1 ? .05 : .30 );
      float l = 0.; for ( int i = 0; i < 8; i ++ ) l += texture( map, vec3( p.xy + vogelDiskSample( i, 8, ph ) * k, p.z ) ); return l * .125;
    }
  #endif
  `;
// Everything else in the street, such as the skyline behind it, reads the same three maps with a plain filter.
const STREET_PLAIN = /* glsl */`
    if ( sunShadowCascade[ o ].w > .5 ) {
      #ifdef STREET_SUN
        return streetSun( shadowMap, wp, wn, o );
      #else
        for ( int i = 0; i < 3; i ++ ) { vec4 c = sunShadowMatrix[ o + i ] * vec4( wp + wn * ( i == 0 ? .02 : i == 1 ? .08 : .4 ), 1. ); vec2 q = abs( c.xy - vec2( ( float( i ) + .5 ) / 3., .5 ) ); if ( q.x < .1645 && q.y < .4935 && c.z > 0. && c.z < 1. ) return getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, i == 2 ? - .00025 : - .00006, 1.8, c ); }
        return 1.;
      #endif
    }`;

// Pick the shadow cascade by coverage rather than view depth: inside the small box around the plane use the
// crisp map, everywhere else the city-wide one, fading out in the distance.
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('float getSunShadow('), open = src.indexOf('{', a); let i = open + 1, d = 1;
  while (d) { const c = src[i++]; if (c === '{') d++; else if (c === '}') d--; }
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a).replace('#define SUN_LIGHT_CASCADES 2', '#define SUN_LIGHT_CASCADES 3') + STREET_SUN + src.slice(a, open) + `{
    int o = shadowIndex * SUN_LIGHT_CASCADES; vec3 wp = vSunShadowWorldPosition.xyz, wn = vSunShadowWorldNormal;${STREET_PLAIN}
    vec4 c0 = sunShadowMatrix[ o ] * vec4( wp + wn * 0.02, 1.0 );
    if ( c0.x > 0.004 && c0.x < 0.496 && c0.y > 0.004 && c0.y < 0.996 && c0.z > 0.0 && c0.z < 1.0 )
      return getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, - 0.00006, 1.8, c0 );
    vec4 c1 = sunShadowMatrix[ o + 1 ] * vec4( wp + wn * 1.3, 1.0 ); vec2 e = min( c1.xy - vec2( 0.5, 0.0 ), vec2( 1.0 ) - c1.xy );
    float f = smoothstep( 0.0, 0.03, min( e.x, e.y ) ); if ( f <= 0.0 || c1.z <= 0.0 ) return 1.0;
    return mix( 1.0, getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, - 0.00035, 1.2, c1 ), f );
  }` + src.slice(i);
}

/** Two shadow cascades: a crisp one hugging the plane and a wide one for the city. */
export class CityShadow {
  static attach(light, { mapSize = 4096, maxSize = mapSize, near = 46, far = 2600 } = {}) {
    const s = light.shadow;
    s.mapSize.set(mapSize, mapSize);
    s.camera.near = 1; s.camera.far = far;
    s.bias = -0.0004; s.normalBias = 0.6; s.radius = 1.6;
    s.focus = new THREE.Vector3();
    s.split = near;
    s.streetSize = 3072;
    const O = new THREE.Matrix4(), V = new THREE.Vector3(), D = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3();
    s.updateMatrices = function (l, cam) {
      if (!cam) return;
      const inset = Math.min(0.25, (Math.ceil(this.radius) + 1) / this.mapSize.x), res = this.mapSize.x * (1 - 2 * inset);
      D.setFromMatrixPosition(l.matrixWorld).normalize();
      O.lookAt(D, V.set(0, 0, 0), up);
      cam.getWorldDirection(F);
      // A reused far shadow needs its original projection as well as its pixels.
      for (let i = 0; i < (this.half ? 1 : 2); i++) {
        this._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
        const r = i ? this.camera.far * 0.62 : this.split * 0.36, c = V;
        if (i) c.setFromMatrixPosition(cam.matrixWorld).addScaledVector(F, this.camera.far * 0.46); else c.copy(this.focus);
        this._cascadeData[i].set(i ? this.split * 0.86 : -1e10, i ? this.camera.far : this.split, i ? this.camera.far * 0.8 : this.split * 0.9, 0);
        const inv = O.clone().transpose(); c.applyMatrix4(inv);
        const t = (2 * r) / res; c.x = Math.round(c.x / t) * t; c.y = Math.round(c.y / t) * t;
        const lift = i ? 5200 : 900; c.z += lift; c.applyMatrix4(O);
        const k = this._cameras[i];
        k.position.copy(c); k.quaternion.setFromRotationMatrix(O);
        k.left = -r; k.right = r; k.top = r; k.bottom = -r; k.near = 1; k.far = lift + (i ? 3200 : 60);
        k.coordinateSystem = this.camera.coordinateSystem; k._reversedDepth = this.camera.reversedDepth;
        k.updateProjectionMatrix(); k.updateMatrixWorld();
        this._updateMatrix(k, this._matrices[i], this._frustums[i], this._viewports[i]);
      }
    };

    // Street Play swaps in three smaller maps. The third holds only what never moves, so it is drawn once an hour and kept.
    const flight = s.updateMatrices, T = new THREE.Matrix4(), one = (i) => (s.still ? 2 : i);
    let wide = mapSize;
    while (s._cameras.length < 3) { s._cameras.push(new THREE.OrthographicCamera()); s._matrices.push(new THREE.Matrix4()); s._frustums.push(new THREE.Frustum()); s._cascadeData.push(new THREE.Vector4()); } while (s._viewports.length < 3) s._viewports.push(new THREE.Vector4());
    Object.assign(s, { drawing: false, cast: null, still: false, half: false, skip: false, whole: true, fine: [], quarter: new THREE.Box3(new THREE.Vector3(-940, 0, -440), new THREE.Vector3(-380, 190, 140)) });
    s.getViewportCount = () => (!s.drawing ? 3 : s.still || s.half ? 1 : 2); s.getCamera = (i = 0) => s._cameras[one(i)]; s.getViewport = (i) => s._viewports[one(i)];
    // small things (fine) only throw shadows into the sharpest map; the wider ones could not show them. cast(k, camera) lets the trees say which of them stand in map k
    s.getFrustum = (i = 0) => { const k = one(i); if (s.drawing && s._cascadeData[0].w) { for (const o of s.fine) o.castShadow = k === 0; s.cast?.(k, s._cameras[k]); } return s._frustums[k]; };
    /** Keep the wider map between updates. Always redraw both after a cut. */
    s.turn = () => { if (s.still) { s.half = false; return; } s.half = s.skip && !s.whole; s.whole = false; s.fence(!s._cascadeData[0].w && !s.half); };
    s.setFlightSize = (size) => {
      const n = Math.min(maxSize, size);
      if (n === wide) return;
      wide = n;
      if (!s._cascadeData[0].w) s.setStreet(false);
    };
    /** Between flight's two maps and the street's three. */
    s.setStreet = (on, limit = 16384) => {
      const n = on ? Math.min(s.streetSize, maxSize, 3072, Math.floor(limit / 3)) : wide;
      s.mapSize.set(n, n); s._frameExtents.set(on ? 3 : 2, 1); s._cascadeData[0].w = on ? 1 : 0;
      const w = n * s._frameExtents.x;
      s.map.setSize(w, n);
      Object.assign(s.map.depthTexture.image, { width: w, height: n });
      s.half = false; s.whole = true; s.fence(!on);
    };
    /** Keep the fixed picture out of reach of the clear that starts every frame. */
    s.fence = (open) => { if (!s.map) return; const n = s.mapSize.x; s.map.scissorTest = !open; if (s.still) s.map.scissor.set(n * 2, 0, n, n); else s.map.scissor.set(0, 0, open ? n * s._frameExtents.x : s.half ? n : n * 2, n); };
    s.updateMatrices = function (l, cam) {
      if (!this._cascadeData[0].w) { flight.call(this, l, cam); this._cascadeData[0].w = 0; return; } if (!cam) return;
      const n = this.mapSize.x, inset = 6 / n, res = n * (1 - 2 * inset); D.setFromMatrixPosition(l.matrixWorld).normalize(); O.lookAt(D, V.set(0, 0, 0), up); T.copy(O).transpose(); cam.getWorldDirection(F).setY(0).normalize();
      for (const i of this.still ? [2] : this.half ? [0] : [0, 1]) {
        this._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset); let rx = i ? 96 : 17, ry = rx, lift = 1000, sink = rx + 70; const c = V;
        if (i === 2) { const q = this.quarter, lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(); for (let k = 0; k < 8; k++) { c.set(k & 1 ? q.max.x : q.min.x, k & 2 ? q.max.y : q.min.y, k & 4 ? q.max.z : q.min.z).applyMatrix4(T); lo.min(c); hi.max(c); } rx = (hi.x - lo.x) / 2; ry = (hi.y - lo.y) / 2; lift = (hi.z - lo.z) / 2 + 900; sink = (hi.z - lo.z) / 2 + 40; c.addVectors(lo, hi).multiplyScalar(0.5); }
        else { c.setFromMatrixPosition(cam.matrixWorld).addScaledVector(F, i ? 70 : 13.5).applyMatrix4(T); const t = (2 * rx) / res; c.x = Math.round(c.x / t) * t; c.y = Math.round(c.y / t) * t; }
        c.z += lift; c.applyMatrix4(O); const k = this._cameras[i]; k.position.copy(c); k.quaternion.setFromRotationMatrix(O); k.left = -rx; k.right = rx; k.top = ry; k.bottom = -ry; k.near = 1; k.far = lift + sink; k.coordinateSystem = this.camera.coordinateSystem; k._reversedDepth = this.camera.reversedDepth; k.updateProjectionMatrix(); k.updateMatrixWorld();
        this._updateMatrix(k, this._matrices[i], this._frustums[i], this._viewports[i]);
      }
    };
  }
}

export function createEnvironment(renderer, scene, light = false, flightShadow = 4096) {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position*20000.+cameraPosition,1.); }',
    fragmentShader: NOISE_GLSL + SKY_GLSL + /* glsl */`
      varying vec3 vD; uniform float uTime; uniform vec3 uCloudLit;
      void main(){
        vec3 d=normalize(vD); vec3 c=skyBase(vec3(d.x,max(d.y,0.),d.z)); float s=max(dot(d,uSun),0.);
        if(d.y>.015){ // high, brushed cirrus
          vec2 p=d.xz/(d.y+.12)*1.5+vec2(uTime*.0012,0.); p+=.5*vec2(fbm(p*.7),fbm(p*.7+7.));
          float ci=smoothstep(.52,1.,fbm(p*vec2(.8,2.6)))*smoothstep(.02,.28,d.y)*(1.-uOver); c=mix(c,uCloudLit*(.5+.7*pow(s,6.))+c*.45,ci*.30);
        }
        c+=uLight*uDisc*(pow(s,2200.)*1.4+pow(s,230.)*.085+smoothstep(.99995,.999985,s)*mix(90.,26.,uMoon));
        if(uMoon>.5&&d.y>0.){ vec3 q=floor(d*260.); float r=hash31(q); vec3 f=fract(d*260.)-.5;
          c+=step(.9965,r)*(1.-smoothstep(.0,.32,length(f)))*smoothstep(.05,.4,d.y)*(1.-uOver)*(.22+.2*sin(uTime*2.+r*900.)); }
        c=mix(c,uGroundCol,smoothstep(0.,.10,-d.y));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -100; sky.layers.enable(1);
  scene.add(sky);

  const sun = new SunLight(0xffffff, 1);
  sun.castShadow = true; sun.layers.enable(1);
  const maxSize = Math.min(light ? 2048 : 4096, Math.floor(renderer.capabilities.maxTextureSize / 2));
  CityShadow.attach(sun, { mapSize: Math.min(flightShadow, maxSize), maxSize });
  scene.add(sun);
  // Shadow maps write their depth into the colour picture too, where Street Play can read how far away a caster is. The renderer keeps its
  // depth material to itself, so the first thing it draws, a speck out of sight, sets it up on the way past.
  const speck = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial()); speck.castShadow = true; speck.frustumCulled = false; speck.position.y = -900; scene.add(speck);
  speck.onBeforeShadow = (r, o, c, k, g, m) => { if (m.depthPacking !== THREE.RGBADepthPacking) { m.depthPacking = THREE.RGBADepthPacking; m.needsUpdate = true; } };
  { const s = sun.shadow, w = s.mapSize.x * 2, h = s.mapSize.y, m = (s.map = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })), d = (m.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)); m.texture.name = 'sun depth, readable'; d.format = THREE.DepthFormat; d.compareFunction = renderer.capabilities.reversedDepthBuffer ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; renderer.initRenderTarget(m); } // the bay's mirror reads it before the first shadow is drawn
  { const draw = renderer.shadowMap.render; renderer.shadowMap.render = function (...a) { if ((!this.autoUpdate && !this.needsUpdate) || !a[0].length) return; const s = sun.shadow; s.drawing = true; s.turn(); draw.apply(this, a); s.drawing = false; if (s._cascadeData[0].w) s.cast?.(-1); }; }

  // Image based light: re-baked from the sky whenever the hour changes.
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const envMat = skyMat.clone(); envMat.uniforms = U; envMat.vertexShader = skyMat.vertexShader.replace('20000.', '20.'); const envSky = new THREE.Mesh(sky.geometry, envMat); envSky.frustumCulled = false; envScene.add(envSky);
  const bake = createAtmosphere(renderer); const looks = new Map(), look = () => { const t = TIMES[cur]; if (!low || !t.street) return t; if (!looks.has(cur)) looks.set(cur, { ...t, ...t.street }); return looks.get(cur); }; let low = false, rt = null, cur = 'golden', base = null, info = null, lift = 1; // lift: extra skylight for street level, where towers hide most of the sky
  const W = { over: 0, gloom: 0, cover: 0, haze: 0, lamps: 0, bolt: 0 }, baked = { over: -9, gloom: 0 }, grey = new THREE.Color(), mix = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
  // Lays the weather over the current hour. Uniforms follow every frame; the image based light is only re-baked once the sky has visibly changed.
  const apply = (force) => {
    const { t, L, A, air } = base, o = W.over, k = 1 - 0.95 * o, sky = mix.copy(A.sky); sky.r *= t.sky[0]; sky.g *= t.sky[1]; sky.b *= t.sky[2]; sky.add(air);
    const lum = sky.r * 0.2126 + sky.g * 0.7152 + sky.b * 0.0722, dim = 0.74 - 0.46 * W.gloom; grey.setRGB(lum * 0.92, lum, lum * 1.08).lerp(sky, 0.16).multiplyScalar(dim); if (t.night) grey.add(new THREE.Color(0.030, 0.023, 0.016).multiplyScalar(t.night)); U.uOverCol.value.copy(grey);
    U.uOver.value = o; U.uCover.value = W.cover; U.uLight.value.copy(L).multiplyScalar(k); U.uZen.value.copy(A.zenith).add(air).lerp(grey, o); U.uNight.value = Math.max(t.night, W.lamps);
    U.uHaze.value.set(t.haze[0] + W.haze, t.haze[1] + W.haze * 1.03, t.haze[2] + W.haze * 1.08); U.uWaterCol.value.copy(t.water).multiplyScalar(1 - 0.25 * o);
    U.uCloudLit.value.copy(L).multiplyScalar(t.cloud).add(A.sky.clone().multiplyScalar(0.35)).lerp(mix.copy(grey).multiplyScalar(0.5), o); U.uCloudDark.value.copy(A.sky).multiplyScalar(0.95).add(air).add(L.clone().multiplyScalar(0.03)).lerp(mix.copy(grey).multiplyScalar(0.95), o);
    U.uGroundCol.value.copy(L).multiplyScalar(((low ? t.bounce ?? 0.4 : 0.16) * k * Math.max(0.05, t.sun.y)) / Math.PI).add(A.sky.clone().add(air).lerp(grey, o).multiplyScalar(0.16));
    const m = Math.max(L.r, L.g, L.b); sun.color.copy(L).multiplyScalar(1 / m).lerp(WHITE, o); sun.intensity = m * k;
    if (force || Math.abs(o - baked.over) + Math.abs(W.gloom - baked.gloom) > 0.06) { baked.over = o; baked.gloom = W.gloom; const b = U.uBolt.value; U.uDisc.value = U.uBolt.value = 0; const old = rt; rt = pm.fromScene(envScene, 0.01, 0.1, 100); U.uBolt.value = b; scene.environment = rt.texture; old?.dispose(); }
    U.uDisc.value = k; scene.environmentIntensity = THREE.MathUtils.lerp(t.fill, 1.02, o) * (1 + W.bolt) * lift;
  };
  const setTime = (name) => {
    cur = name; const t = look(), air = t.air || new THREE.Color(0, 0, 0), A = bake(t), L = A.sun.clone(); if (t.warm) L.multiply(new THREE.Color(...t.warm)); if (t.moon) L.multiply(new THREE.Color(0.8, 0.95, 1.35)).multiplyScalar(1.6);
    U.uSkyTint.value.set(...t.sky); U.uSun.value.copy(t.sun); U.uAir.value.copy(air); U.uMoon.value = t.moon ? 1 : 0; U.uGlow.value.copy(L).multiplyScalar(1 / Math.max(L.r, 1e-3)); sun.position.copy(t.sun);
    base = { t, L, A, air }; apply(true); info = { light: L.toArray(), sky: A.sky.toArray(), zen: A.zenith.toArray(), hor: A.horizon.toArray() };
  };
  const setWeather = (w) => { let d = 0; for (const k in W) { d += Math.abs(W[k] - w[k]); W[k] = w[k]; } if (d > 1e-5) apply(false); };
  return { sky, sun, setTime, setWeather, setLift(v) { if (v !== lift) { lift = v; apply(false); } }, weather: W, get info() { return info; }, get time() { return cur; }, get preset() { return look(); }, setStreet(on) { if (on !== low) { low = on; setTime(cur); } } };
}

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lite } from '../three-kit';
import { loft, PLAN } from './kit';

/* Sea water. Sunlight is focused by the surface into caustics, red is absorbed first, and distance
   turns everything the colour of the water. Textures come from scripts/data/surfaces.py and panels.py. */
const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
export function tex(name: string, srgb = false) {
  if (!cache.has(name)) { const t = loader.load(`/textures/${lite ? 's/' : ''}${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(name, t); }
  return cache.get(name)!;
}
/** 48 looping frames of simulated caustics, packed four by four into three channels. */
function causticFrames() {
  const n = 256, F = 48, t = new THREE.DataArrayTexture(new Uint8Array(n * n * F).fill(114), n, n, F);
  t.format = THREE.RedFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const im = new Image(); im.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = n * 4; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, n * 4, n * 4).data, o = t.image.data as Uint8Array;
    for (let f = 0; f < F; f++) { const j = (f / 3) | 0, ox = (j % 4) * n, oy = ((j / 4) | 0) * n, ch = f % 3; for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) o[f * n * n + y * n + i] = d[((oy + y) * n * 4 + ox + i) * 4 + ch]; }
    t.needsUpdate = true;
  }; im.src = '/textures/caustics.webp';
  return t;
}
export const SUN = new THREE.Vector3(-14, 30, 16).normalize();
export const water = {
  uTop: { value: new THREE.Color().setRGB(0.055, 0.30, 0.47) }, uMid: { value: new THREE.Color().setRGB(0.010, 0.088, 0.165) }, uLow: { value: new THREE.Color().setRGB(0.004, 0.030, 0.062) },
  uT: { value: 0 }, uMurk: { value: 1 }, uSun: { value: SUN }, tCaus: { value: causticFrames() },
};
export const waterFn = /* glsl */ `
precision highp sampler2DArray;
uniform vec3 uTop, uMid, uLow, uSun; uniform float uT, uMurk; uniform sampler2DArray tCaus;
vec3 waterAt(vec3 d){
  vec3 c = mix(uLow, uMid, smoothstep(-.5,.16,d.y)); c = mix(c, uTop, pow(smoothstep(.0,.95,d.y),1.6));
  float s = max(dot(d,uSun),0.); return c + uTop*(.16*pow(s,3.)+.5*pow(s,14.));
}
float causticAt(vec3 p, float lod){
  vec2 q=(p.xz-uSun.xz/uSun.y*(p.y-2.))/5.2; float f=mod(uT*9.,48.); float a=floor(f),k=f-a;
  float u=mix(textureLod(tCaus,vec3(q,a),lod).r,textureLod(tCaus,vec3(q,mod(a+1.,48.)),lod).r,k);
  return 5.*u*u;
}
float causticSharp(vec3 p){
  vec2 q=(p.xz-uSun.xz/uSun.y*(p.y-2.))/5.2; float f=mod(uT*9.,48.); float a=floor(f),k=f-a;
  float u=mix(texture(tCaus,vec3(q,a)).r,texture(tCaus,vec3(q,mod(a+1.,48.))).r,k); float v=texture(tCaus,vec3(q*.37+.31,mod(a+17.,48.))).r;
  return 5.*u*u*(.45+2.6*v*v);
}
`;
const triFn = /* glsl */ `
vec3 triW(vec3 n){ vec3 b=pow(abs(n),vec3(5.)); return b/dot(b,vec3(1.)); }
vec3 triC(sampler2D t, vec3 p, vec3 b){ return texture2D(t,p.zy).rgb*b.x+texture2D(t,p.xz).rgb*b.y+texture2D(t,p.xy).rgb*b.z; }
vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 b, float k){
  vec3 x=texture2D(t,p.zy).xyz*2.-1., y=texture2D(t,p.xz).xyz*2.-1., z=texture2D(t,p.xy).xyz*2.-1.; x.y=-x.y; y.y=-y.y; z.y=-z.y;
  x=vec3(x.xy*k+n.zy,n.x); y=vec3(y.xy*k+n.xz,n.y); z=vec3(z.xy*k+n.xy,n.z);
  return normalize(x.zyx*b.x+y.xzy*b.y+z.xyz*b.z);
}`;
type Skin = 'none' | 'rock' | 'plate' | 'paint';
/** Give a lit material underwater light, absorption and a weathered surface. */
export function wet<T extends THREE.Material>(mat: T, caustics = 1, skin: Skin = 'none'): T {
  const maps = skin === 'rock' ? { tA: { value: tex('rock-c', true) }, tB: { value: tex('rock-n') } } : skin === 'none' ? {} : { tA: { value: tex('grime') }, tB: { value: tex('plate-n') }, tC: { value: tex('plate-m') } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, water, maps, { uCaus: { value: caustics } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vL; varying vec3 vLN;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal; vL=position; vLN=objectNormal;
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_;
        #endif
        vW=(modelMatrix*wp_).xyz; vWN=normalize(mat3(modelMatrix)*wn_);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vL; varying vec3 vLN; uniform float uCaus; uniform sampler2D tA,tB,tC; float rgh_=0.;\n#define CAUSK 1.\n' + waterFn + triFn)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color *= mix(1., causticSharp(vW), uCaus*CAUSK*exp(-length(vW-cameraPosition)*.025));`))
      .replace('#include <tonemapping_fragment>', `vec3 vd=vW-cameraPosition; float ds=length(vd)*uMurk; gl_FragColor.rgb = gl_FragColor.rgb*exp(-ds*vec3(.085,.036,.030)) + waterAt(vd/max(length(vd),.001))*(1.-exp(-ds*vec3(.030,.036,.038)));
        #include <tonemapping_fragment>`);
    if (skin === 'rock') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gn_=normalize(vWN), tb_=triW(gn_); { vec3 c=triC(tA,vW*.42,tb_)*.65+triC(tA,vW*1.7,tb_)*.5; float top=smoothstep(.35,.85,gn_.y+c.g*.6-.1); c=mix(c,vec3(.20,.22,.10)*(.5+c.g*1.6),top*.55); c=mix(c,vec3(.50,.43,.33),smoothstep(.72,.98,gn_.y+c.r*.3)*.5); diffuseColor.rgb*=c*2.2; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 w=triN(tB,vW*.42,gn_,tb_,1.3); w=triN(tB,vW*1.9,w,tb_,.7); normal=normalize((viewMatrix*vec4(w,0.)).xyz); }`);
    if (skin === 'plate') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gn_=normalize(vWN)*(gl_FrontFacing?1.:-1.), tb_=triW(gn_); { vec3 p=vW*.5; vec3 m=triC(tC,p,tb_); vec3 g=texture2D(tA,vec2(vW.x+vW.z,vW.y)*.21).rgb; vec3 g2=triC(tA,vW*.11,tb_);
          diffuseColor.rgb*=mix(.55,1.,m.r)*(1.-.34*g.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.10,.05),m.b*.32*g2.g+.10*m.b);
          float low=smoothstep(.1,-.8,gn_.y)*.35+smoothstep(.55,.95,gn_.y)*.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.17,.09),clamp(low*(.35+g2.g+g.r*.6)+g2.g*.22,0.,.75)); rgh_=m.g; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*.5+rgh_*.6,.2,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 w=triN(tB,vW*.5,gn_,tb_,.9); normal=normalize((viewMatrix*vec4(w,0.)).xyz); }`);
    if (skin === 'paint') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 b=triW(normalize(vLN)); vec3 g=triC(tA,vL*.7,b); diffuseColor.rgb*=1.-.16*g.r-.05*g.g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42),g.b*.16); rgh_=g.g*.18+g.b*.3+g.r*.12; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=min(roughnessFactor+rgh_,1.);');
  };
  mat.customProgramCacheKey = () => `wet-${skin}`;
  return mat;
}
export function wetAll(o: THREE.Object3D, caustics = 1, skin: Skin = 'none') {
  const seen = new Set<THREE.Material>();
  o.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.Material; if ((c as THREE.Mesh).isMesh && !c.userData.plan && m && (m as any).isMeshStandardMaterial && !seen.has(m)) { seen.add(m); wet(m, caustics, m.transparent ? 'none' : skin); } });
}

/* value noise, shared by the ground height and anything that must stand on it */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x: number, y: number, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); x *= 2.03; y *= 2.03; a *= 0.5; } return s; };
export type Ground = (x: number, z: number) => number;
/** flat: places to keep level, [x, z, radius] */
export const makeGround = (flat: [number, number, number][] = [], amp = 1, rim = 0.14): Ground => (x, z) => {
  const hills = (fbm(x * 0.035 + 7, z * 0.035 + 3) - 0.45) * 11 * amp; const far = Math.max(0, Math.hypot(x, z) - 32) * rim;
  let h = hills + far + (fbm(x * 0.35, z * 0.35, 3) - 0.45) * 0.55;
  for (const [fx, fz, r] of flat) { const d = Math.hypot(x - fx, z - fz); const k = 1 - THREE.MathUtils.smoothstep(d, r * 0.6, r * 1.8); h = h * (1 - k) + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.3 * k; }
  return h;
};

/** A patch of sand that can be written on. Texture: r = height of the mark, g = when along the stroke it is made. */
export const sandWriting = { tWrite: { value: null as THREE.Texture | null }, uPatch: { value: new THREE.Vector4(0, 0, 1, 1) }, uWrite: { value: 0 } };

export function seabed(ground: Ground, size = 190, seg = 260) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const mat = wet(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.8 }), 1);
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); Object.assign(s.uniforms, sandWriting, { tSc: { value: tex('sand-c', true) }, tSn: { value: tex('sand-n') } });
    s.fragmentShader = s.fragmentShader.replace('#define CAUSK 1.', '#define CAUSK (1.-.85*min(abs(g0_)*1.6,1.))').replace('uniform float uCaus;', `uniform float uCaus; uniform sampler2D tSc,tSn,tWrite; uniform vec4 uPatch; uniform float uWrite;
      float vn_(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
      float groove_(vec2 u){ vec4 t=texture2D(tWrite,u); return (t.r-.5)*2.*smoothstep(0.,.006,uWrite-t.g); }
      float blend_, g0_=0.; vec2 uvA_, uvB_, gr_=vec2(0.);`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vec2(vW.x,-vW.z); float w=vn_(q*.09)*.6; uvA_=(mat2(.97,-.24,.24,.97)*q+w)*.30; uvB_=(mat2(.62,.78,-.78,.62)*q-w)*.145+.37; blend_=smoothstep(.38,.62,vn_(q*.16+9.)*.7+vn_(q*.7)*.3);
        vec3 c=mix(texture2D(tSc,uvA_).rgb,texture2D(tSc,uvB_).rgb,blend_); c*=.80+.36*vn_(q*.05+3.)+.12*(vn_(q*1.6)-.5); c=mix(c,c*vec3(.62,.66,.58),smoothstep(.55,.85,vn_(q*.23+20.))*.6);
        vec2 u=(vW.xz-uPatch.xy)/uPatch.zw+.5; if(uWrite>0.&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec2 e=vec2(1./1536.,1./768.)*1.5; g0_=groove_(u); gr_=vec2(groove_(u+vec2(e.x,0.))-groove_(u-vec2(e.x,0.)),groove_(u+vec2(0.,e.y))-groove_(u-vec2(0.,e.y))); c*=g0_<0.?mix(1.,.10,smoothstep(0.,.7,-g0_)):1.+.75*g0_; }
        diffuseColor.rgb*=c*1.12; }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 a=texture2D(tSn,uvA_).xyz*2.-1., b=texture2D(tSn,uvB_).xyz*2.-1.; a.y=-a.y; b.y=-b.y; a.xy=mat2(.97,.24,-.24,.97)*a.xy; b.xy=mat2(.62,-.78,.78,.62)*b.xy; vec3 t=mix(a,b,blend_); float fade=exp(-length(vW-cameraPosition)*.018); float cut=1.-.8*min(abs(g0_),1.);
        vec3 wn=normalize(vWN); wn=normalize(vec3(wn.x+t.x*1.15*fade*cut-gr_.x*2.6,wn.y*max(t.z,.3),wn.z-t.y*1.15*fade*cut-gr_.y*2.6)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`); };
  mat.customProgramCacheKey = () => 'seabed';
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true;
  // on the plan the ground is contour lines
  const c = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){ float h=p.y*2.; float w=fwidth(h); float l=1.-smoothstep(0.,1.4,abs(fract(h-.5)-.5)/max(w,1e-4)); float M=p.y*.4; float l2=1.-smoothstep(0.,1.7,abs(fract(M-.5)-.5)/max(fwidth(M),1e-4)); float f=1.-smoothstep(.35,.9,w); float d=1.-smoothstep(40.,88.,length(p.xz)); vec3 c=mix(vec3(.0395,.2509,.5019),vec3(.62,.82,1.),max(l*.36*f,l2*.62)*d); gl_FragColor=vec4(pow(c,vec3(2.2)),1.); }`,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  })); c.layers.set(PLAN); c.userData.plan = true; mesh.add(c);
  return mesh;
}

export function rocks(ground: Ground, spots: [number, number, number][], seed = 1, detail = 22) {
  const raw = new THREE.IcosahedronGeometry(1, detail); raw.deleteAttribute('normal'); raw.deleteAttribute('uv'); const g = mergeVertices(raw, 1e-4); const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.4 + 5 + seed * 3, v.y * 1.4 + v.z * 1.7 + 9, 5), k = fbm(v.x * 2.3 + v.y + 20, v.z * 2.3 - v.y * 1.3 + 4, 3); v.multiplyScalar(0.55 + n * 0.8 + Math.abs(k - 0.45) * 0.55); p.setXYZ(i, v.x, v.y * 0.72, v.z); }
  g.computeVertexNormals();
  const m = wet(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 1, 'rock');
  const im = new THREE.InstancedMesh(g, m, spots.length); const o = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => { o.position.set(x, ground(x, z) + s * 0.1, z); o.rotation.set(0, hash(i, seed) * 6.3, hash(i, seed + 4) * 0.4); o.scale.set(s, s * (0.6 + hash(i, seed + 2) * 0.7), s * (0.8 + hash(i, seed + 3) * 0.5)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = im.receiveShadow = true;
  return im;
}

/** Sea grass: tapered blades in clumps, bending with the swell. */
export function weed(ground: Ground, spots: [number, number, number][]) {
  const g = new THREE.PlaneGeometry(0.034, 1, 2, 10); g.translate(0, 0.5, 0); const gp = g.attributes.position;
  for (let i = 0; i < gp.count; i++) { const y = gp.getY(i), x = gp.getX(i), w = 1 - y ** 2.6 * 0.94; gp.setXYZ(i, x * w, y, Math.abs(x) * 0.5 * w); } g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }); wet(m, 0.8);
  const b = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { b.call(m, s, r); s.vertexShader = 'uniform float uT; varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vH=position.y; float ph=instanceMatrix[3].x*.6+instanceMatrix[3].z*.4; float k=position.y*position.y; float L=length(instanceMatrix[1].xyz); float lean=fract(instanceMatrix[3].x*7.3)*.9+.15; float sw=(sin(uT*.8+ph)*.30+sin(uT*1.9+ph*3.+position.y*2.)*.07); transformed.z+=(lean+sw)*k*.75*L/length(instanceMatrix[2].xyz); transformed.y-=(lean+sw)*(lean+sw)*k*.22; }`);
    s.fragmentShader = s.fragmentShader.replace('uniform float uCaus;', 'uniform float uCaus; varying float vH;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(.35,1.25,vH);'); };
  m.customProgramCacheKey = () => 'weed';
  const n = 30, im = new THREE.InstancedMesh(g, m, spots.length * n), o = new THREE.Object3D(), c = new THREE.Color(); im.frustumCulled = false;
  spots.forEach(([x, z, s], i) => { for (let j = 0; j < n; j++) { const a = hash(i, j) * 6.3, r = Math.sqrt(hash(j, i)) * 0.55 * (0.5 + s), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, k = i * n + j; o.position.set(px, ground(px, pz) - 0.03, pz); o.rotation.set(0, hash(j + 7, i) * 6.3, 0); const h = (0.35 + hash(j + 3, i) * 0.75) * (0.45 + s * 0.6); o.scale.set(0.8 + hash(j, i + 9) * 0.8, h, 1); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, c.setHSL(0.2 + hash(i, j + 5) * 0.09, 0.42, 0.13 + hash(j + 1, i) * 0.1)); } });
  im.castShadow = true; return im;
}

/** Background water with light shafts falling from the surface. */
export function backdrop() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(160, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: water,
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: waterFn + `varying vec3 p; float h1(float x){return fract(sin(x*91.7)*437.5);} float n1(float x){float i=floor(x),f=fract(x);return mix(h1(i),h1(i+1.),f*f*(3.-2.*f));}
      void main(){ vec3 d=normalize(p); vec3 c=waterAt(d); float a=atan(d.x*.9+.25,-d.z+d.y*.6)*9.+d.y*1.2; float s=n1(a*2.+uT*.12)*.6+n1(a*5.3-uT*.17)*.4; s=smoothstep(.45,.95,s)*smoothstep(.1,.7,d.y); gl_FragColor=vec4(c+uTop*s*.10,1.); }`,
  })); m.frustumCulled = false; m.renderOrder = -10; return m;
}

/** Drifting particles that always surround the camera. */
export function snow(n = 900, box = 22) {
  const a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random() * box;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...water, uPx: { value: 1 } },
    vertexShader: `uniform float uT,uPx; varying float a; void main(){ vec3 c=cameraPosition; vec3 q=position+vec3(uT*.12,-uT*.06,uT*.05)+.3*sin(uT*.3+position.yzx*3.); q=mod(q-c+${(box / 2).toFixed(1)},${box.toFixed(1)})-${(box / 2).toFixed(1)}; vec4 v=viewMatrix*vec4(q+c,1.); float d=-v.z; a=smoothstep(.4,1.6,d)*(1.-smoothstep(${(box * 0.28).toFixed(1)},${(box * 0.5).toFixed(1)},d)); gl_PointSize=uPx*clamp(16./d,1.,5.); gl_Position=projectionMatrix*v; }`,
    fragmentShader: 'varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.6,.82,.95)*a*smoothstep(.5,.1,r)*.36,1.); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

/** A soft cone of light. Points down local -y. */
export function beam(len: number, r0: number, r1: number, color: THREE.ColorRepresentation, power = 1) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 48, 1, true); g.translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: power } },
    vertexShader: 'varying float h; varying vec3 n,v; void main(){ h=uv.y; vec4 q=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; v=-q.xyz; gl_Position=projectionMatrix*q; }',
    fragmentShader: 'varying float h; varying vec3 n,v; uniform vec3 c; uniform float k; void main(){ float f=abs(dot(normalize(n),normalize(v))); gl_FragColor=vec4(c*k*pow(f,2.4)*pow(max(h,0.),1.8)*.5,1.); }' });
  const b = new THREE.Mesh(g, m); b.renderOrder = 5; b.userData.power = m.uniforms.k; return b;
}

/** A small school of fish going about its day. */
export function fish(n: number, centre: THREE.Vector3, radius = 7) {
  const body = loft([[-0.17, 0.004, 0.012, 0, 2], [-0.12, 0.01, 0.022, 0, 2], [0, 0.026, 0.056, 0, 2], [0.1, 0.028, 0.052, 0, 2], [0.17, 0.016, 0.03, -0.004, 2], [0.2, 0.001, 0.002, -0.006, 2]], { nx: 16, na: 12, rings: 0, strings: 0 }).geo;
  const tri = (v: number[]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2)); q.setIndex([...Array(v.length / 3).keys()]); q.computeVertexNormals(); return q; };
  const g = mergeGeometries([body, tri([-0.16, 0, 0, -0.26, 0.07, 0, -0.225, 0, 0, -0.16, 0, 0, -0.225, 0, 0, -0.26, -0.07, 0, 0.06, 0.05, 0, -0.06, 0.085, 0, -0.07, 0.035, 0, 0.02, -0.05, 0, -0.07, -0.075, 0, -0.06, -0.03, 0])])!;
  const col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < col.length / 3; i++) { const y = g.attributes.position.getY(i), k = THREE.MathUtils.smoothstep(y, -0.02, 0.035); col.set([0.62 - k * 0.48, 0.68 - k * 0.46, 0.7 - k * 0.42], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55, side: THREE.DoubleSide }), 0.7); { const b = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { b.call(m, q, r); q.vertexShader = 'uniform float uT;\n' + q.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float bk=smoothstep(.12,-.26,position.x); transformed.z+=sin(uT*8.+float(gl_InstanceID)*2.1+position.x*13.)*.045*bk; }`); }; m.customProgramCacheKey = () => 'fish'; }
  const im = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(); im.frustumCulled = false;
  const at = (i: number, t: number, v: THREE.Vector3) => { const k = t * 0.11 + hash(i, 1) * 0.5; return v.set(centre.x + Math.cos(k) * radius + (hash(i, 2) - 0.5) * 3 + Math.sin(t * 0.5 + i) * 0.2, centre.y + Math.sin(k * 1.7) * 0.8 + (hash(i, 3) - 0.5) * 1.8, centre.z + Math.sin(k) * radius * 0.6 + (hash(i, 4) - 0.5) * 3); };
  im.userData.tick = (t: number) => { for (let i = 0; i < n; i++) { at(i, t, a); at(i, t + 0.2, b); o.position.copy(a); o.lookAt(b); o.rotateY(-Math.PI / 2); o.scale.setScalar(0.7 + hash(i, 5) * 0.7); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.instanceMatrix.needsUpdate = true; };
  return im;
}

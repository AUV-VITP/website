import * as THREE from 'three';
import { lite, loadDat } from '../three-kit';
import { ALBEDO, buildInterior, DOORS, F, GAPS, GLOW, HALL, LEAF, type Zone } from './interior';
import { tex } from './water';

/* Puts the baked interior on screen: light from the bake, reflections from probes, a mirrored deck, glass, displays and holograms. */
export const DRAWN = 2; // layer used when the rooms are shown as a drawing
const LIGHT_MAX = 24;
const FINISH: Record<string, { rough: number; metal?: number; skin?: 'wall' | 'deck' }> = {
  wall: { rough: 0.5, skin: 'wall' }, white: { rough: 0.32 }, dark: { rough: 0.45, metal: 0.25 }, deck: { rough: 0.3, skin: 'deck' }, metal: { rough: 0.28, metal: 0.95 }, orange: { rough: 0.4 },
  rubber: { rough: 0.75 }, navy: { rough: 0.38 }, panel: { rough: 0.46, metal: 0.15 },
};
export const floor = { tRefl: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) } };
const CLEAN = new Set(['wall', 'white', 'panel', 'navy', 'orange']);
const T = { value: 0 };

function baked(name: string, map: boolean, light: THREE.Texture) {
  const f = FINISH[name], [r, g, b] = ALBEDO[name], deck = name === 'deck';
  const m = new THREE.MeshStandardMaterial({ roughness: f.rough, metalness: f.metal ?? 0, color: new THREE.Color().setRGB(r, g, b) }); if (f.metal && f.metal > 0.8) m.color.setRGB(0.72, 0.74, 0.76);
  if (f.skin) { m.normalMap = tex(`${f.skin}-n`); m.normalScale.set(deck ? 0.7 : 0.9, deck ? -0.7 : -0.9); }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, floor, { tLight: { value: light }, tGrime: { value: tex('grime') }, tM: { value: f.skin ? tex(`${f.skin}-m`) : null } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vP; ${map ? 'attribute vec2 uv1; varying vec2 vL1;' : 'attribute vec3 irr; varying vec3 vIrr;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vP=position; ${map ? 'vL1=uv1;' : 'vIrr=irr*irr*' + LIGHT_MAX.toFixed(1) + ';'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vP; uniform sampler2D tLight,tGrime,tM,tRefl; uniform vec2 uRes; float ao_=1.,rg_=0.; ${map ? 'varying vec2 vL1;' : 'varying vec3 vIrr;'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q=abs(normalize(cross(dFdx(vP),dFdy(vP))).y)>.6?vP.xz:vec2(vP.x+vP.z,vP.y); vec3 g=texture2D(tGrime,q*.23).rgb, g2=texture2D(tGrime,q*.91+.3).rgb; rg_=${CLEAN.has(name)?'g.g*.03+g2.b*.06':'g.g*.07+g2.b*.12'}; diffuseColor.rgb*=1.-${CLEAN.has(name)?'.03':'.07'}*g.r;
          ${f.skin ? `vec3 k=texture2D(tM,vNormalMapUv).rgb; ao_=k.r; rg_+=(k.g-.42)*${deck ? '1.' : '.7'}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.056,.062),k.b*${deck ? '.7' : '.8'});` : ''} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+rg_,.08,1.);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin + `
        reflectedLight.directDiffuse=vec3(0.); reflectedLight.directSpecular=vec3(0.);
        vec3 E_=${map ? 'texture2D(tLight,vL1).rgb; E_*=E_*' + LIGHT_MAX.toFixed(1) : 'vIrr'}; E_*=ao_; float cast_=1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          cast_=getShadow( directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1., directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0] ); E_*=mix(.34,1.,cast_);
        #endif
        irradiance=E_;`)
      .replace('#include <lights_fragment_maps>', deck ? '' : THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + '\n radiance*=ao_*mix(.12,1.,clamp(dot(E_,vec3(.33))*.45,0.,1.));')
      .replace('#include <opaque_fragment>', deck ? `{ vec3 V=normalize(cameraPosition-vP); float fr=.035+.965*pow(1.-max(V.y,0.),5.); vec3 wn=normal*mat3(viewMatrix); float d=length(cameraPosition-vP); vec2 q=gl_FragCoord.xy/uRes; q.x=1.-q.x; q+=wn.xz*vec2(.06,.10)/(1.+d*.12); float lod=clamp(roughnessFactor*6.2,0.,5.); vec3 R=textureLod(tRefl,q,lod).rgb; outgoingLight+=R*min(fr*1.5+.03,.75)*ao_*(1.-roughnessFactor*.55); }
        #include <opaque_fragment>` : '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `baked-${name}-${map}`;
  return m;
}

/* what the displays show: a fine grid, traces and blocks of figures, all in metres on the wall */
const screenMat = () => new THREE.ShaderMaterial({ uniforms: { uT: T }, vertexShader: 'varying vec3 p,n; void main(){ p=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 p,n; uniform float uT; float h(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}
  void main(){ vec2 q=abs(n.y)>.7?p.xz:abs(n.x)>.7?p.zy:p.xy; vec2 w=fwidth(q); vec2 g=abs(fract(q/.1-.5)-.5)*.1/w; float l=1.-min(min(g.x,g.y),1.); vec3 c=vec3(.012,.06,.15)+vec3(.05,.22,.42)*l*.5*smoothstep(.06,.0,max(w.x,w.y));
   vec2 b=floor(q/vec2(.31,.17)); float k=h(b); vec2 f=fract(q/vec2(.31,.17)); if(k>.62){ float y=.5+.28*sin(f.x*9.+b.x*3.+uT*(.6+k))*sin(f.x*23.+uT*.9+b.y); c+=vec3(.2,1.1,1.9)*smoothstep(w.y/.17*1.6,0.,abs(f.y-y))*step(.06,f.x)*step(f.x,.94); } else if(k>.34){ float r=floor(f.y*7.); float m=step(.2,fract(f.y*7.))*step(.06,f.x)*step(f.x,.2+.7*h(b+r*3.1))*step(.35,h(floor(q*vec2(160.,1.))+r)); c+=vec3(.16,.62,1.05)*m*.55; }
   gl_FragColor=vec4(c*1.25,1.); }` });

const svg = (src: string, w: number, h: number, paint: (x: CanvasRenderingContext2D, im: HTMLImageElement) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const im = new Image(); im.onload = () => { paint(c.getContext('2d')!, im); t.needsUpdate = true; }; im.src = src; return t; };
const FONT = '"Mona Sans Variable", system-ui, sans-serif';
function sheet(view: string, title: string, light = false) {
  return svg(`/drawings/${view}.svg`, 1024, 720, (x, im) => {
    if (!light) { x.fillStyle = '#06306a'; x.fillRect(0, 0, 1024, 720); x.strokeStyle = 'rgba(150,200,255,.16)'; x.lineWidth = 1; for (let i = 0; i < 1024; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 720); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); } x.strokeStyle = '#cfe6ff'; x.lineWidth = 3; x.strokeRect(22, 22, 980, 676); x.lineWidth = 1.5; x.strokeRect(700, 600, 302, 98); x.fillStyle = '#e8f4ff'; x.font = `600 30px ${FONT}`; x.fillText(title, 722, 660); }
    const r = im.width / im.height, w = Math.min(820, 480 * r); x.drawImage(im, 512 - w / 2, 320 - w / r / 2, w, w / r);
  });
}
const glowing = (map: THREE.Texture, k = 1.2, add = false) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k), transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add, side: add ? THREE.DoubleSide : THREE.FrontSide });

/** the light at each corner, as packed by scripts/data/bake-finish.py */
function unpack(d: Uint8Array) { const n = d.length / 3, o = new Uint8Array(d.length); let g = 0, r = 0, b = 0; for (let i = 0; i < n; i++) { g = (g + d[i]) & 255; r = (r + d[n + i]) & 255; b = (b + d[2 * n + i]) & 255; o[i * 3 + 1] = g * 2; o[i * 3] = ((g + r) & 255) * 2; o[i * 3 + 2] = ((g + b) & 255) * 2; } return o; }

export async function buildInside(renderer: THREE.WebGLRenderer, small: boolean) {
  const scene = new THREE.Scene(), SEA = new THREE.Color(0.03, 0.2, 0.29);
  const { parts } = buildInterior(), v = parts.reduce((n, p) => n + p.geo.attributes.position.count, 0); // the light only fits the geometry it was traced for
  const [light, irr] = await Promise.all([new THREE.TextureLoader().loadAsync(`/textures/lab-light.webp?v=${v}`), loadDat(`/data/lab-light.dat?v=${v}b`)]); light.generateMipmaps = false; light.minFilter = light.magFilter = THREE.LinearFilter;
  const zones = new Map<Zone, THREE.Group>(), mats: { m: THREE.MeshStandardMaterial; z: Zone }[] = [], decks: THREE.Object3D[] = [], cache = new Map<string, THREE.Material>(); let at = 0; const I = unpack(new Uint8Array(irr));
  const zone = (z: Zone) => { let g = zones.get(z); if (!g) { zones.set(z, (g = new THREE.Group())); scene.add(g); } return g; };
  const scr = screenMat(); const leaves = new Map<string, THREE.Group>(); const leaf = (t: string) => { let g = leaves.get(t); if (!g) { leaves.set(t, (g = new THREE.Group())); zone('hall').add(g); } return g; };
  for (const p of parts) {
    if (!p.map) { const n = p.geo.attributes.position.count * 3; p.geo.setAttribute('irr', new THREE.BufferAttribute(I.slice(at, at + n), 3, true)); at += n; }
    const key = `${p.zone}|${p.mat}|${p.map}`; let m = cache.get(key);
    if (!m) { if (p.mat === 'screen') m = scr; else if (p.mat in GLOW) { const [r, g, b] = GLOW[p.mat], k = p.mat === 'cyan' ? 0.3 : p.mat === 'amber' ? 0.22 : 0.17; m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r * k, g * k, b * k) }); } else { m = baked(p.mat, p.map, light); mats.push({ m: m as THREE.MeshStandardMaterial, z: p.zone }); } cache.set(key, m); }
    const o = new THREE.Mesh(p.geo, m); o.receiveShadow = !(p.mat in GLOW); o.matrixAutoUpdate = false; o.layers.enable(DRAWN); if (p.mat === 'deck') decks.push(o); (p.tag ? leaf(p.tag) : zone(p.zone)).add(o);
  }
  if (at !== I.length) console.warn('lab-light.dat does not match the interior; run scripts/data/bake.sh', at, I.length);

  /* glass */
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc4cf, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.9 }); const panes: THREE.Object3D[] = [];
  const pane = (w: number, h: number, x: number, y: number, z: number, ry: number, zn: Zone) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); o.position.set(x, y, z); o.rotation.y = ry; o.renderOrder = 3; zone(zn).add(o); panes.push(o); return o; };
  for (const g of GAPS) if (g.kind !== 'portal' && !(g.kind === 'glass' && !g.r)) pane(g.a - g.b, g.y1 - g.y0, HALL.x + g.s * (HALL.w + 0.2), F + (g.y0 + g.y1) / 2, (g.a + g.b) / 2, Math.PI / 2, 'hall');
  pane(11, 2.8, 14.75, F + 2.15, 0, -Math.PI / 2, 'ctrl'); pane(16, 5.2, HALL.x, F + 2.85, -18.4, 0, 'deck'); for (const z of [19.2, 15, 10.8]) pane(3, 3, -11.3, F + 2.75, z, Math.PI / 2, 'shop');

  // the three glass fronts: fixed panes at the sides and above, and one in each sliding leaf
  const lampOff = new THREE.Color(0.9, 0.36, 0.05), lampOn = new THREE.Color(0.35, 2.6, 3.4);
  const doors = DOORS.map((g, i) => {
    const X = HALL.x + g.s * (HALL.w + 0.2), xl = HALL.x + g.s * (HALL.w + LEAF.inset), side = (g.a - g.b) / 2 - 0.8, mid = (g.y0 + g.y1) / 2;
    for (const d of [-1, 1]) pane(side, g.y1 - g.y0, X, F + mid, g.z + d * (0.8 + side / 2), Math.PI / 2, 'hall'); pane(1.6, g.y1 - 2.18, X, F + (g.y1 + 2.18) / 2, g.z, Math.PI / 2, 'hall');
    const pair = [-1, 1].map((d) => { const p = pane(LEAF.w - 0.1, LEAF.y1 - LEAF.y0 - 0.34, xl, F + (LEAF.y0 + LEAF.y1) / 2 + 0.09, g.z + (d * LEAF.w) / 2, Math.PI / 2, 'hall'), l = leaf(`${i}${d < 0 ? 'a' : 'b'}`); l.add(p); return l; });
    const m = new THREE.MeshBasicMaterial({ color: lampOff.clone() }), lamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.62), m); lamp.position.set(HALL.x + g.s * (HALL.w + 0.085), F + 2.17, g.z); zone('hall').add(lamp);
    return { open: 0, set(k: number) { this.open = k; pair.forEach((l, j) => (l.position.z = (j ? 1 : -1) * k * (LEAF.w - 0.04))); m.color.lerpColors(lampOff, lampOn, Math.min(1, k * 6)); } };
  });

  /* drawings on the displays */
  const put = (zn: Zone, o: THREE.Object3D, x: number, y: number, z: number, ry = 0, rx = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); zone(zn).add(o); return o; };
  const board = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  const side = sheet('auv-side', 'isonavi-1, side'), top = sheet('auv-top', 'isonavi-1, top'), front = sheet('auv-front', 'isonavi-1, front'), rside = sheet('rov-side', 'isonavi-rov, side'), rfront = sheet('rov-front', 'isonavi-rov, front');
  [side, rfront, top].forEach((t, i) => put('draw', board(1.74, 1.2, glowing(t, 0.9)), -3.955, F + 1.575, [32.6, 30.5, 28.4][i], Math.PI / 2));
  put('shop', board(2.4, 1.66, glowing(side, 0.9)), -8.02, F + 3.1, 22.89, Math.PI); put('shop', board(2.4, 1.66, glowing(rside, 0.9)), -6.38, F + 3.1, 7.515, 0); put('ctrl', board(1.68, 1.18, glowing(front, 0.8)), 10.2, F + 2, 6.475, Math.PI); put('ctrl', board(1.68, 1.18, glowing(top, 0.8)), 10.2, F + 2, -6.475, 0);
  // the light table: three views of the vehicle standing on it
  const holo = (v: string) => glowing(sheet(v, '', true), 1, true); const H = new THREE.Group(); const hs = [board(1.9, 1.34, holo('auv-side')), board(1.9, 1.34, holo('auv-top')), board(1.9, 1.34, holo('auv-front'))]; hs.forEach((h) => { (h.material as THREE.MeshBasicMaterial).color.setRGB(0.9, 2.6, 4.2); H.add(h); }); hs[0].position.set(0, 0.16, -0.0); hs[1].rotation.x = -Math.PI / 2; hs[1].position.y = -0.36; hs[2].rotation.y = Math.PI / 2; put('draw', H, -1.2, F + 1.4, 30.5, Math.PI / 2);
  // crew room: slices of a person above each platform
  const busts = new THREE.Group(); { const pts: number[] = []; for (let i = 0; i < 62; i++) { const y = i / 61, yy = y * 0.95; let rx = 0.1, rz = 0.1, cz = 0; if (y < 0.42) { const k = y / 0.42; rx = 0.36 - 0.02 * k - 0.22 * Math.max(0, (k - 0.62) / 0.38) ** 1.5; rz = 0.17 - 0.07 * k ** 3; } else if (y < 0.54) { rx = 0.082; rz = 0.085; } else { const k = (y - 0.54) / 0.46, s = Math.sqrt(Math.max(0, 1 - (k * 2 - 1.02) ** 2)); rx = 0.05 + s * 0.085; rz = 0.05 + s * 0.11; if (k > 0.97) rx = rz = 0.03; cz = 0.02; } for (let j = 0; j < 40; j++) for (const q of [j, j + 1]) { const a = (q / 40) * 6.28318; pts.push(Math.cos(a) * rx, yy, cz + Math.sin(a) * rz); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const m = new THREE.LineBasicMaterial({ color: new THREE.Color(0.14, 0.6, 1.1), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }); for (const z of [28.5, 30.5, 32.5]) for (const x of [8.2, 10.4]) { const l = new THREE.LineSegments(g, m); l.position.set(x, F + 0.95, z); l.scale.setScalar(1.15); busts.add(l); } zone('crew').add(busts); }
  // blade signs along the passage
  const sign = (t: string) => { const c = document.createElement('canvas'); c.width = 640; c.height = 160; const x = c.getContext('2d')!; x.fillStyle = '#0a1a28'; x.fillRect(0, 0, 640, 160); x.fillStyle = '#eef7ff'; x.font = `600 76px ${FONT}`; (x as any).fontStretch = 'expanded'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(t, 320, 86); x.fillStyle = '#ff8a1f'; x.fillRect(0, 150, 640, 10); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; };
  await document.fonts?.ready; const post = new THREE.MeshStandardMaterial({ color: 0x1a2229, roughness: 0.5, metalness: 0.4 });
  for (const [t, s, z] of [['Projects', -1, 33.75], ['Team', 1, 33.75], ['The Deep Dive', 1, 21.75], ['Workshop', -1, 17.95], ['Control room', 1, 2.4]] as const) { const x = HALL.x + s * (HALL.w - 0.5), m = glowing(sign(t), 1.1); const b = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.23, 0.035), [post, post, post, post, m, m]); b.position.set(x, F + 2.28, z); zone('hall').add(b); const k = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.05), post); k.position.set(HALL.x + s * (HALL.w - 0.05), F + 2.28, z); zone('hall').add(k); }

  /* reflections: one probe per room, captured from the finished rooms */
  scene.background = SEA; const pm = new THREE.PMREMGenerator(renderer), env = new Map<Zone, THREE.Texture>(); const eye: Record<Zone, [number, number, number]> = { hall: [4, F + 1.6, 25], draw: [0.6, F + 1.6, 30.5], crew: [7, F + 1.6, 30.5], shop: [-3, F + 2.2, 15], log: [7, F + 1.6, 17.5], ctrl: [10.6, F + 1.8, 0], deck: [4, F + 2.4, -12.5] };
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const black = new THREE.DataTexture(new Uint8Array([8, 14, 18, 255]), 1, 1); black.needsUpdate = true; floor.tRefl.value = black;
  await Promise.all([...new Set(mats.map((q) => q.m.normalMap).filter(Boolean) as THREE.Texture[]), tex('grime'), tex('wall-m'), tex('deck-m')].map((t) => new Promise<void>((r) => { const w = () => ((t.image as any)?.complete || (t.image as any)?.width ? r() : setTimeout(w, 30)); w(); })));
  for (const z of Object.keys(eye) as Zone[]) env.set(z, pm.fromScene(scene, 0, 0.05, 80, { size: 128, position: new THREE.Vector3(...eye[z]) } as any).texture); pm.dispose();
  for (const { m, z } of mats) { m.envMap = env.get(z)!; m.needsUpdate = true; } glass.envMap = env.get('hall')!; scene.environment = env.get('shop')!; scene.background = null; renderer.toneMapping = tm;

  /* the deck mirrors the room above it */
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), vc = new THREE.PerspectiveCamera(); const pl = new THREE.Plane(), v4 = new THREE.Vector4(), q4 = new THREE.Vector4();
  const reflect = (cam: THREE.PerspectiveCamera) => {
    vc.position.copy(cam.position); vc.position.y = 2 * F - cam.position.y; const d = cam.getWorldDirection(new THREE.Vector3()); d.y = -d.y; const u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); u.y = -u.y; vc.up.copy(u); vc.lookAt(d.add(vc.position)); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    // clip everything below the deck
    pl.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, F + 0.01, 0)).applyMatrix4(vc.matrixWorldInverse); v4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const P = vc.projectionMatrix.elements; P[8] = -P[8]; q4.set((Math.sign(v4.x) + P[8]) / P[0], (Math.sign(v4.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); v4.multiplyScalar(2 / v4.dot(q4)); P[2] = v4.x; P[6] = v4.y; P[10] = v4.z + 1; P[14] = v4.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    decks.forEach((o) => (o.visible = false)); panes.forEach((o) => (o.visible = false)); const sc = out.scene, s = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; sc.background = SEA; const a = renderer.autoClear; renderer.autoClear = true; renderer.setRenderTarget(mirror); renderer.render(sc, vc); renderer.setRenderTarget(null); renderer.autoClear = a; sc.background = null; renderer.shadowMap.autoUpdate = s; decks.forEach((o) => (o.visible = true)); panes.forEach((o) => (o.visible = true)); floor.tRefl.value = mirror.texture;
  };
  /** mirrored screen coordinates run upside down, so the shader reads the target flipped left to right */
  const size = (w: number, h: number) => { const k = lite ? 0.22 : small ? 0.35 : 0.5; mirror.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k))); floor.uRes.value.set(w, h); };
  const show = (z: number, x: number, room?: Zone) => { // skip rooms that cannot be seen from here
    const on: Record<Zone, boolean> = { hall: true, draw: z > 21 && x > 1, crew: z > 21 && x > 1, log: z > 6, shop: z > 4, ctrl: z < 19 && z > -9, deck: z < 12 }; if (x < 1.5) { on.crew = on.draw = on.deck = false; on.ctrl = false; on.hall = true; } if (x > 6.5) { on.shop = on.log = on.deck = false; } if (z < -9) { on.shop = on.log = on.ctrl = on.draw = on.crew = false; } if (room) on[room] = on.hall = true; zones.forEach((g, k) => (g.visible = on[k]));
  };
  const tick = (t: number) => { T.value = t; H.rotation.y = Math.PI / 2 + Math.sin(t * 0.25) * 0.5; H.position.y = F + 1.42 + Math.sin(t * 0.8) * 0.02; busts.children.forEach((b, i) => (b.rotation.y = -Math.PI / 2 + Math.sin(t * 0.3 + i * 1.3) * 0.5)); };
  const all = () => zones.forEach((g) => (g.visible = true)); const out = { scene, env, size, reflect, show, all, tick, mirror, doors }; return out;
}

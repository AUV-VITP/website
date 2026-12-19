import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* The pair of lab doors that close and open between pages, rendered once to public/assets/door-l.webp and door-r.webp.
   Bundle this with esbuild, open it in a page served from public/, and save the canvas (2800 x 1400), cut down the middle. */
const load = (n: string) => new Promise<THREE.Texture>((r) => new THREE.TextureLoader().load(`/textures/${n}.webp`, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; r(t); }));
(async () => {
  const [pn, pm, gr] = await Promise.all([load('plate-n'), load('plate-m'), load('grime')]);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(2800, 1400, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(r.domElement);
  const s = new THREE.Scene(), pmr = new THREE.PMREMGenerator(r); s.environment = pmr.fromScene(new RoomEnvironment(), 0.03).texture; s.environmentIntensity = 0.3; s.background = new THREE.Color(0x05090c);
  const cam = new THREE.OrthographicCamera(-2, 2, 1, -1, 0.1, 20); cam.position.z = 8;
  const mat = (c: number, rough: number, metal: number, n = 0.35) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, normalMap: pn, normalScale: new THREE.Vector2(n, n) });
    m.onBeforeCompile = (q) => { q.uniforms.tG = { value: gr }; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vQ=(modelMatrix*vec4(position,1.)).xyz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vQ; uniform sampler2D tG;').replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 g=texture2D(tG,vQ.xy*.31+.2).rgb, h=texture2D(tG,vQ.xy*1.1).rgb; diffuseColor.rgb*=1.-.22*g.r-.10*h.g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32),h.b*.10); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.22*texture2D(tG,vQ.xy*.6).r,.1,1.);'); }; return m; };
  pn.repeat.set(1, 1); pm.repeat.set(1, 1);
  const plate = mat(0x51606a, 0.44, 0.35, 0.3), dark = mat(0x161d23, 0.5, 0.55), steel = mat(0x76838b, 0.36, 0.9), orange = mat(0xc84405, 0.45, 0.05, 0.2), rubber = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.85 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 3.1, 4.0) });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; s.add(o); return o; };
  const box = (w: number, h: number, d: number, q = 0.02) => new RoundedBoxGeometry(w, h, d, 4, Math.min(q, w / 2.1, h / 2.1, d / 2.1));
  const bolt = new THREE.CylinderGeometry(0.0105, 0.0115, 0.012, 6); bolt.rotateX(Math.PI / 2);
  /** a thick plate cut to shape, with a machined edge */
  const cut = (pts: [number, number][], k: number, d: number, e = 0.012) => { const q = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? q.lineTo(k * x, y) : q.moveTo(k * x, y))); q.closePath(); return new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2 }); };
  const ring = (k: number, r0: number, r1: number, d: number, a = 0, e = 0.008) => { const q = new THREE.Shape(), n = 60, A = Math.PI / 2 - a; for (let i = 0; i <= n; i++) { const t = -A + (2 * A * i) / n; const x = k * Math.cos(t) * r1, y = Math.sin(t) * r1; if (i) q.lineTo(x, y); else q.moveTo(x, y); } for (let i = n; i >= 0; i--) { const t = -A + (2 * A * i) / n; q.lineTo(k * Math.cos(t) * r0, Math.sin(t) * r0); } q.closePath(); return new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2, curveSegments: 1 }); };
  const arcPts = (r: number, a: number, b: number, n = 26): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [Math.cos(t) * r, Math.sin(t) * r]; });
  for (const k of [-1, 1]) {
    const at = (x: number) => k * x;
    add(box(2.02, 2.2, 0.1, 0.004), dark, at(1.012), 0, 0);
    add(box(0.012, 2.2, 0.14, 0.004), rubber, at(0.006), 0, 0.02);
    // the main plate, cut back around the lock
    const R = 0.43; add(cut([[0.05, 1.2], [0.05, 0.62], [0.11, 0.55], [0.11, 0.425], ...arcPts(R, 1.32, -1.32), [0.11, -0.425], [0.11, -0.55], [0.05, -0.62], [0.05, -1.2], [2.2, -1.2], [2.2, 1.2]], k, 0.05), plate, 0, 0, 0.04);
    // a second layer of armour with stepped edges
    for (const q of [1, -1]) add(cut([[0.2, q * 1.2], [0.2, q * 0.7], [0.34, q * 0.56], [0.86, q * 0.56], [1.0, q * 0.42], [2.2, q * 0.42], [2.2, q * 1.2]], k, 0.035, 0.014), plate, 0, 0, 0.1);
    add(cut([[0.62, 0.3], [0.7, 0.36], [2.2, 0.36], [2.2, -0.36], [0.7, -0.36], [0.62, -0.3]], k, 0.02, 0.01), plate, 0, 0, 0.1);
    // recessed channel with a light line, and the locking bar that runs into the ring
    add(box(1.7, 0.07, 0.05, 0.012), dark, at(1.42), 0, 0.125); add(box(1.62, 0.012, 0.02, 0.005), glow, at(1.44), 0, 0.148); add(box(0.22, 0.16, 0.08, 0.02), steel, at(0.52), 0, 0.12); add(box(0.1, 0.1, 0.06, 0.012), orange, at(0.54), 0, 0.15);
    for (const y of [0.2, -0.2]) { add(box(0.9, 0.018, 0.02, 0.006), rubber, at(1.3), y, 0.126); add(box(0.9, 0.018, 0.02, 0.006), rubber, at(1.3), y * 1.22, 0.126); }
    // split lock ring
    add(ring(k, 0.0, 0.4, 0.02), rubber, 0, 0, 0.03); add(ring(k, 0.335, 0.405, 0.07, 0.02), steel, 0, 0, 0.06); add(ring(k, 0.318, 0.327, 0.02, 0.03, 0.002), glow, 0, 0, 0.075); add(ring(k, 0, 0.305, 0.03, 0.02), dark, 0, 0, 0.05);
    for (let i = 0; i < 9; i++) { const t = -1.36 + i * 0.34; add(bolt, dark, at(Math.cos(t) * 0.37), Math.sin(t) * 0.37, 0.144); }
    for (const t of [0.95, -0.95]) add(box(0.1, 0.07, 0.07, 0.01), orange, at(Math.cos(t) * 0.425), Math.sin(t) * 0.425, 0.115, k * t);
    // bolts along every edge
    for (const q of [1, -1]) { for (let x = 1.06; x < 2; x += 0.13) add(bolt, steel, at(x), q * 0.47, 0.155); for (let x = 0.4; x < 0.85; x += 0.13) add(bolt, steel, at(x), q * 0.61, 0.155); for (let y = 0.76; y < 1; y += 0.1) add(bolt, steel, at(0.25), q * y, 0.155); for (let x = 0.8; x < 2; x += 0.2) add(bolt, steel, at(x), q * 0.32, 0.137); for (let y = 0.66; y < 1; y += 0.11) add(bolt, steel, at(0.1), q * y, 0.108); }
    // ribs pressed into the armour
    for (const q of [1, -1]) for (let i = 0; i < 3; i++) add(box(0.9, 0.028, 0.03, 0.012), dark, at(1.45), q * (0.62 + i * 0.1), 0.146);
  }
  const key = new THREE.DirectionalLight(0xe9f4ff, 2.6); key.position.set(-1.6, 5, 3.0); key.castShadow = true; key.shadow.mapSize.setScalar(4096); Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2, bottom: -2, far: 14 }); key.shadow.radius = 5; key.shadow.normalBias = 0.004; s.add(key);
  for (const x of [-0.5, 0.5]) { const p = new THREE.PointLight(0x7fe4ff, 0.12, 1.4, 2); p.position.set(x * 1.2, 0, 0.3); s.add(p); }
  r.render(s, cam); (window as any).done = true;
})();

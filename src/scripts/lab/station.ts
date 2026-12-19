import * as THREE from 'three';
import { solid } from './kit';
import { beam, type Ground } from './water';

/* The lab. A round hub, a long workshop with an observation window, a crew module and a moon pool on legs. */
export const FLOOR = 4.2; // centreline height above the seabed
/** what you glimpse through a porthole: a lamp overhead, shelves and a bench going out of focus */
function roomGlow() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff3dc'); g.addColorStop(0.4, '#f3dcb8'); g.addColorStop(1, '#a3835f'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.filter = 'blur(5px)'; x.fillStyle = 'rgba(48,40,36,.75)'; x.fillRect(0, 168, 256, 10); for (const [a, b, w, h] of [[18, 118, 26, 50], [58, 138, 40, 30], [150, 104, 22, 64], [186, 128, 48, 40]]) x.fillRect(a, b, w, h); x.fillRect(0, 84, 110, 7); x.fillStyle = 'rgba(40,70,90,.6)'; x.fillRect(20, 58, 18, 26); x.fillRect(46, 50, 12, 34); x.fillRect(70, 62, 24, 22); x.fillStyle = '#fffaf0'; x.fillRect(90, 18, 120, 12); x.filter = 'none';
  const v = x.createRadialGradient(128, 128, 70, 128, 128, 140); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(24,22,20,.6)'); x.fillStyle = v; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildStation(ground: Ground) {
  const m = {
    hull: new THREE.MeshStandardMaterial({ color: 0xe3e9ea, roughness: 0.5, metalness: 0.05 }),
    navy: new THREE.MeshStandardMaterial({ color: 0x24445c, roughness: 0.55, metalness: 0.15 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7f919b, roughness: 0.42, metalness: 0.6 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xf65200, roughness: 0.5 }),
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.9, 1.15), map: roomGlow() }),
    pool: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.5, 1.8), side: THREE.DoubleSide }),
    cable: new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.8 }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.2) }),
  };
  const root = new THREE.Group();
  const put = (o: THREE.Object3D, x: number, y: number, z: number, p: THREE.Object3D = root) => { o.position.set(x, y, z); p.add(o); return o; };
  const cyl = (r: number, h: number, mat: THREE.Material, r2 = r, seg = 56) => solid(new THREE.CylinderGeometry(r, r2, h, seg), mat, 30);
  const ring = (r: number, t: number, mat: THREE.Material) => solid(new THREE.TorusGeometry(r, t, 12, 72), mat, 85);
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 12) => { const c = cyl(r, a.distanceTo(b), mat, r, seg); c.position.copy(a).lerp(b, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); root.add(c); return c; };
  const porthole = (r: number) => { const g = new THREE.Group(); const f = ring(r * 1.14, r * 0.17, m.navy); const p = solid(new THREE.CircleGeometry(r * 1.05, 40), m.warm, 80); g.add(f, p); for (const a of [0, Math.PI / 2]) { const b = solid(new THREE.BoxGeometry(r * 2.1, r * 0.07, 0.03), m.navy); b.rotation.z = a; b.position.z = 0.02; g.add(b); } for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; const b = new THREE.Mesh(bolt, m.steel); b.scale.setScalar(r * 2); b.position.set(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, r * 0.16); g.add(b); } return g; };
  const bolt = new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6); bolt.rotateX(Math.PI / 2);

  // hub
  put(cyl(4.1, 4.4, m.hull), 0, FLOOR + 0.5, 0);
  const dome = solid(new THREE.SphereGeometry(4.1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), m.hull, 60); dome.scale.y = 0.62; put(dome, 0, FLOOR + 2.7, 0);
  for (const y of [-1.7, 2.7]) { const r = ring(4.14, 0.13, m.navy); r.rotation.x = Math.PI / 2; put(r, 0, FLOOR + y, 0); }
  const belt = ring(4.12, 0.07, m.orange); belt.rotation.x = Math.PI / 2; put(belt, 0, FLOOR + 2.2, 0);
  put(cyl(4.1, 0.8, m.navy, 3.0), 0, FLOOR - 2.1, 0);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26; if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) !== 0) continue; const p = porthole(0.5); p.rotation.y = a; put(p, Math.sin(a) * 4.12, FLOOR + 0.9, Math.cos(a) * 4.12); }
  const top = cyl(1.2, 0.7, m.navy); put(top, 0, FLOOR + 5.3, 0); const hatch = solid(new THREE.SphereGeometry(1.0, 32, 12, 0, 6.3, 0, 1.4), m.orange, 60); hatch.scale.y = 0.4; put(hatch, 0, FLOOR + 5.6, 0);
  // mast and beacon
  tube(new THREE.Vector3(-1.8, FLOOR + 4.6, -1), new THREE.Vector3(-1.8, FLOOR + 9.4, -1), 0.06, m.steel); for (const y of [6.6, 7.8]) tube(new THREE.Vector3(-2.5, FLOOR + y, -1), new THREE.Vector3(-1.1, FLOOR + y, -1), 0.035, m.steel);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), m.red); put(beacon, -1.8, FLOOR + 9.5, -1);

  // things bolted to the outside: stringers, a guard rail, a ladder, vents, anodes, lines running down to the seabed
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; if (Math.abs(Math.cos(a)) > 0.93 || (Math.sin(a) > 0.9)) continue; const b = solid(new THREE.BoxGeometry(0.12, 4.1, 0.1), m.hull); b.rotation.y = -a + Math.PI / 2; put(b, Math.cos(a) * 4.13, FLOOR + 0.5, Math.sin(a) * 4.13); }
  for (const y of [0.62, 1.05]) { const r = ring(3.62, 0.03, m.steel); r.rotation.x = Math.PI / 2; put(r, 0, FLOOR + 2.9 + y, 0); } for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; tube(new THREE.Vector3(Math.cos(a) * 3.62, FLOOR + 2.9, Math.sin(a) * 3.62), new THREE.Vector3(Math.cos(a) * 3.62, FLOOR + 3.95, Math.sin(a) * 3.62), 0.03, m.steel, 8); }
  { const g = new THREE.Group(); g.rotation.y = 0.86; root.add(g); const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => { const c = tube(a, b, r, m.steel, 8); g.add(c); }; for (const x of [-0.24, 0.24]) bar(new THREE.Vector3(x, FLOOR - 1.6, 4.36), new THREE.Vector3(x, FLOOR + 3.9, 4.36), 0.035); for (let y = -1.4; y < 3.8; y += 0.32) bar(new THREE.Vector3(-0.24, FLOOR + y, 4.36), new THREE.Vector3(0.24, FLOOR + y, 4.36), 0.022); }
  for (const a of [0.2, 2.3, 3.6]) for (let i = 0; i < 4; i++) { const b = solid(new THREE.BoxGeometry(0.9, 0.05, 0.12), m.navy); b.rotation.y = a; put(b, Math.sin(a) * 4.16, FLOOR - 0.75 - i * 0.13, Math.cos(a) * 4.16); }
  for (const [a, x1, z1] of [[0.5, 5.4, 8.6], [0.62, 6.8, 7.4], [-0.75, -6.2, 7.8]] as const) { const s0 = new THREE.Vector3(Math.sin(a) * 4.0, FLOOR - 1.9, Math.cos(a) * 4.0); const pts = [s0, new THREE.Vector3(Math.sin(a) * 4.5, FLOOR - 3, Math.cos(a) * 4.5), new THREE.Vector3(Math.sin(a) * 5.0, ground(Math.sin(a) * 5, Math.cos(a) * 5) + 0.3, Math.cos(a) * 5.0), new THREE.Vector3(x1, ground(x1, z1) + 0.05, z1), new THREE.Vector3(x1 * 1.5, ground(x1 * 1.5, z1 * 1.2) + 0.04, z1 * 1.2), new THREE.Vector3(x1 * 2.3, ground(x1 * 2.3, z1 * 1.3) - 0.05, z1 * 1.3)]; root.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.055, 8), m.cable, 85)); }

  // two horizontal modules
  const module = (x: number, len: number, r: number, dir: 1 | -1, win: boolean) => {
    const g = new THREE.Group(); g.position.set(x, FLOOR + 0.3, 0); root.add(g);
    const b = cyl(r, len, m.hull); b.rotation.z = Math.PI / 2; g.add(b);
    for (let i = 0; i <= 5; i++) { const q = ring(r + 0.02, 0.09, i % 5 ? m.steel : m.navy); q.rotation.y = Math.PI / 2; q.position.x = -len / 2 + (i * len) / 5; g.add(q); }
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const p = porthole(0.52); p.position.set(-len / 2 + ((i + 0.5) * len) / 4, 0.35, s * (r - 0.02)); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
    for (const s of [1, -1]) { for (const y of [1.25, 1.42]) { const c = cyl(0.045, len - 0.4, m.steel, 0.045, 10); c.rotation.z = Math.PI / 2; c.position.set(0, y * (r / 2.1), s * Math.sqrt(Math.max(0, r * r - (y * r / 2.1) ** 2)) * 1.02 + s * 0.05); g.add(c); } for (let i = 0; i < 5; i++) { const b = solid(new THREE.BoxGeometry(0.5, 0.12, 0.14), m.steel); b.position.set(-len / 2 + ((i + 0.5) * len) / 5, -r * 0.62, s * r * 0.8); b.rotation.x = s * 0.65; g.add(b); } }
    const rail = cyl(0.03, len - 1, m.steel, 0.03, 8); rail.rotation.z = Math.PI / 2; rail.position.set(0, r + 0.62, 0.5); g.add(rail); for (let i = 0; i < 7; i++) { const q = cyl(0.025, 0.75, m.steel, 0.025, 8); q.position.set(-len / 2 + 0.6 + (i * (len - 1.2)) / 6, r + 0.26, 0.5); g.add(q); }
    const end = new THREE.Group(); end.position.x = (dir * len) / 2; g.add(end);
    if (win) { // observation window: a glazed dome with the light on inside
      const gl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.94, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xbfe4f5, transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1 })); gl.rotation.z = (-dir * Math.PI) / 2; gl.scale.set(1, 0.6, 1); end.add(gl);
      const wall = solid(new THREE.CircleGeometry(r * 0.94, 56), m.warm, 80); wall.rotation.y = (dir * Math.PI) / 2; wall.position.x = dir * 0.02; end.add(wall);
      for (let i = 0; i < 4; i++) { const t = solid(new THREE.TorusGeometry(r * 0.95, 0.055, 8, 40, Math.PI), m.navy, 85); t.rotation.set((i / 4) * Math.PI, 0, (-dir * Math.PI) / 2, 'XYZ'); const h = new THREE.Group(); h.add(t); t.scale.y = 0.6; t.rotation.set(0, 0, 0); h.rotation.set((i / 4) * Math.PI, 0, (-dir * Math.PI) / 2); end.add(h); }
      const q = ring(r * 0.98, 0.18, m.orange); q.rotation.y = Math.PI / 2; end.add(q);
    } else { const c = solid(new THREE.SphereGeometry(r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), m.hull, 60); c.rotation.z = (-dir * Math.PI) / 2; c.scale.y = 0.5; end.add(c); }
    return g;
  };
  module(9.6, 9, 2.1, 1, true); module(-9.0, 7.6, 1.9, -1, false);
  for (const s of [1, -1]) { const c = cyl(1.2, 2.2, m.navy); c.rotation.z = Math.PI / 2; put(c, s * 4.6, FLOOR + 0.3, 0); }
  // tanks and pipes
  for (let i = 0; i < 3; i++) { const t = solid(new THREE.CapsuleGeometry(0.42, 1.7, 8, 24), i === 1 ? m.orange : m.navy, 60); put(t, -6.6 - i * 1.05, FLOOR + 2.9, 0); const h = t; h.rotation.x = Math.PI / 2; }
  for (const z of [0.9, 1.25]) tube(new THREE.Vector3(3.2, FLOOR + 2.1 - z * 0.2, z + 0.5), new THREE.Vector3(13.4, FLOOR + 2.1 - z * 0.2, z + 0.1), 0.07, m.steel);

  // moon pool: a deck in front of the hub, lit from below
  const pool = new THREE.Group(); pool.position.set(0.4, FLOOR - 0.2, 7.2); root.add(pool);
  const pb = cyl(2.6, 2.1, m.hull); pool.add(pb); const pr = ring(2.62, 0.12, m.orange); pr.rotation.x = Math.PI / 2; pr.position.y = 0.9; pool.add(pr);
  const roof = solid(new THREE.SphereGeometry(2.6, 48, 16, 0, 6.2832, 0, 1.5708), m.navy, 60); roof.scale.y = 0.35; roof.position.y = 1.05; pool.add(roof);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 1.1 - Math.PI * 0.55; const p = porthole(0.36); p.rotation.y = a; p.position.set(Math.sin(a) * 2.61, 0.15, Math.cos(a) * 2.61); pool.add(p); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), m.pool); disc.rotation.x = Math.PI / 2; disc.position.y = -1.07; pool.add(disc);
  const lipR = ring(1.8, 0.16, m.navy); lipR.rotation.x = Math.PI / 2; lipR.position.y = -1.08; pool.add(lipR);
  const cone = beam(4.4, 1.7, 2.9, 0x8fe0ff, 0.4); cone.position.y = -1.1; pool.add(cone);
  const neck = cyl(1.15, 2.4, m.navy); neck.rotation.x = Math.PI / 2; put(neck, 0.4, FLOOR, 4.4);
  const poolLight = new THREE.PointLight(0xa5e6ff, 34, 14, 1.8); poolLight.position.set(0.4, FLOOR - 2, 7.2); root.add(poolLight);

  // legs, standing on the ground wherever it is
  const leg = (x: number, z: number, tx: number, tz: number, y: number) => { const gy = ground(tx, tz); tube(new THREE.Vector3(x, y, z), new THREE.Vector3(tx, gy, tz), 0.17, m.steel); const f = cyl(0.62, 0.22, m.navy, 0.75, 28); put(f, tx, gy + 0.08, tz); };
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; leg(Math.sin(a) * 3.2, Math.cos(a) * 3.2, Math.sin(a) * 4.9, Math.cos(a) * 4.9, FLOOR - 1.7); }
  for (const x of [6.8, 12.4, -7, -11]) for (const s of [1, -1]) leg(x, s * 1.3, x, s * 2.5, FLOOR - 1.2);
  for (const [a, b] of [[-2, 1.6], [2, 1.6]]) leg(0.4 + a, 7.2 + b, 0.4 + a * 1.35, 7.2 + b * 1.3, FLOOR - 1.1);

  // flood lights on the hub
  const beams: THREE.Object3D[] = [];
  for (const [x, z, rx, rz] of [[3.3, 3.2, 0.7, 0.45], [-3.3, 3.2, 0.7, -0.5]] as const) { const h = new THREE.Group(); h.position.set(x, FLOOR + 2.9, z); h.rotation.set(-rx, 0, rz); const b = beam(9, 0.1, 1.9, 0xcfeaff, 0.5); const hd = cyl(0.2, 0.35, m.navy, 0.26, 20); h.add(b, hd); root.add(h); beams.push(b); }
  const glow = new THREE.PointLight(0xffc27a, 55, 16, 1.7); glow.position.set(15.4, FLOOR, 0); root.add(glow);
  root.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && !q.userData.plan && (q.material as any).isMeshStandardMaterial && !(q.material as any).transparent) { q.castShadow = true; q.receiveShadow = true; } });
  return { root, mats: m, beacon, pool };
}

import * as THREE from 'three';
import { draft, loft, solid, type Station } from './kit';
import type { Ground } from './water';

export interface Site { id: string; x: number; z: number; y: number; stand: number; from: [number, number]; size: number }
export const SITES: Site[] = [
  { id: 'frame', x: 26, z: 8.5, y: 1.3, stand: 4.2, from: [-0.5, -0.9], size: 0.17 },
  { id: 'boat', x: 35, z: 12, y: 1.2, stand: 6, from: [-0.8, -0.6], size: 0.2 },
  { id: 'pipe', x: 43, z: -1, y: 0.9, stand: 5.2, from: [-1, 0.25], size: 0.19 },
  { id: 'pier', x: 33, z: -12.5, y: 2.2, stand: 6.2, from: [-0.75, 0.66], size: 0.24 },
];
/** The flood has dug a hole around the pier. */
export const dip = (x: number, z: number) => { const d = Math.hypot(x - 32.4, (z + 12) * 1.1); return 2.7 * Math.exp(-((d - 2.2) ** 2) / 5) + (Math.hypot(x - 43, z + 2) < 4 ? 0.5 * Math.exp(-(((x - 43) / 2.4) ** 2 + ((z + 2) / 2) ** 2)) : 0); };

export function buildSites(ground: Ground) {
  const root = new THREE.Group();
  const m = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xa7aca6, roughness: 0.95 }), growth: new THREE.MeshStandardMaterial({ color: 0x55705a, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9, side: THREE.DoubleSide }), paint: new THREE.MeshStandardMaterial({ color: 0xd9d2bf, roughness: 0.85, side: THREE.DoubleSide }), red: new THREE.MeshStandardMaterial({ color: 0xa83a24, roughness: 0.85, side: THREE.DoubleSide }),
    pipe: new THREE.MeshStandardMaterial({ color: 0xc9a13c, roughness: 0.6 }), steel: new THREE.MeshStandardMaterial({ color: 0x8e9ca5, roughness: 0.45, metalness: 0.5 }), orange: new THREE.MeshStandardMaterial({ color: 0xf65200, roughness: 0.5 }), black: new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.7 }),
  };
  const at = (g: THREE.Group, x: number, z: number, y = 0) => { g.position.set(x, ground(x, z) + y, z); root.add(g); return g; };
  const add = (g: THREE.Object3D, o: THREE.Mesh, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
  const bar = (g: THREE.Group, a: number[], b: number[], r: number, mat: THREE.Material) => { const A = new THREE.Vector3(...(a as [number, number, number])), B = new THREE.Vector3(...(b as [number, number, number])); const c = solid(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 16), mat); c.position.copy(A).lerp(B, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); g.add(c); return c; };

  // bridge pier on its footing, with the bed washed away in front and a fallen slab beside it
  const pier = at(new THREE.Group(), 33, -12.5); pier.position.y = -0.6;
  add(pier, solid(new THREE.CylinderGeometry(1.55, 1.6, 20, 56), m.concrete), 0, 9, 0); add(pier, solid(new THREE.CylinderGeometry(2.3, 2.45, 1.3, 56), m.concrete), 0, -0.5, 0);
  for (const [y, r] of [[4.6, 1.6], [8.2, 1.6], [1.3, 1.63]]) { const b = add(pier, solid(new THREE.TorusGeometry(r, 0.05, 8, 64), m.growth, 85), 0, y, 0); b.rotation.x = Math.PI / 2; }
  add(pier, solid(new THREE.CylinderGeometry(1.62, 1.66, 1.6, 56, 1, true), m.growth), 0, 2.3, 0);
  const slab = add(pier, solid(new THREE.BoxGeometry(6.4, 0.5, 2.6), m.concrete), 4.6, 0.9, 2.6); slab.rotation.set(0.12, 0.5, -0.3); for (let i = 0; i < 5; i++) { const r = solid(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), m.steel); r.rotation.z = Math.PI / 2; r.position.set(-3.5, 0, -1 + i * 0.5); slab.add(r); }

  // a small fishing boat lying on its side
  const H: Station[] = [[-3.3, 0.95, 0.85, 0.2, 2.6], [-2.2, 1.12, 1.05, 0.12, 2.5], [0, 1.2, 1.15, 0.08, 2.3], [1.8, 0.95, 1.1, 0.16, 2.1], [2.9, 0.45, 1.0, 0.34, 1.9], [3.5, 0.03, 0.75, 0.62, 1.8]];
  const boat = at(new THREE.Group(), 35, 12, 0.75); boat.rotation.set(0.42, 0.75, 0.1);
  const h = loft(H, { a0: 180, a1: 360, rings: 10, strings: 5 }); boat.add(draft(new THREE.Mesh(h.geo, m.paint), h.lines)); const band = loft(H, { a0: 180, a1: 196, grow: 0.015, rings: 0, strings: 2 }); boat.add(draft(new THREE.Mesh(band.geo, m.red), band.lines)); const band2 = loft(H, { a0: 344, a1: 360, grow: 0.015, rings: 0, strings: 2 }); boat.add(draft(new THREE.Mesh(band2.geo, m.red), band2.lines));
  const dk = new THREE.Shape(); dk.moveTo(-3.2, -0.9); dk.lineTo(0, -1.12); dk.quadraticCurveTo(2.4, -0.9, 3.3, 0); dk.quadraticCurveTo(2.4, 0.9, 0, 1.12); dk.lineTo(-3.2, 0.9); const deck = add(boat, solid(new THREE.ShapeGeometry(dk, 16), m.wood), 0, -0.06, 0); deck.rotation.x = -Math.PI / 2;
  add(boat, solid(new THREE.BoxGeometry(1.5, 1.2, 1.35), m.paint), -1.5, 0.55, 0); add(boat, solid(new THREE.BoxGeometry(1.75, 0.1, 1.6), m.red), -1.5, 1.2, 0); for (const z of [0.69, -0.69]) add(boat, solid(new THREE.BoxGeometry(0.9, 0.45, 0.02), m.black), -1.45, 0.75, z); add(boat, solid(new THREE.BoxGeometry(0.02, 0.45, 0.95), m.black), -0.74, 0.75, 0);
  bar(boat, [0.5, 0, 0], [0.4, 2.7, 0], 0.05, m.wood); bar(boat, [0.45, 2.1, 0], [2.6, 0.6, 0], 0.02, m.steel);

  // a pipeline with one unsupported span
  const pipe = new THREE.Group(); root.add(pipe); pipe.position.set(43, 0, 0); const py = (z: number) => Math.max(ground(43, z), -0.2) + 0.62; const pts = Array.from({ length: 17 }, (_, i) => -19 + i * 2.4).map((z) => new THREE.Vector3(Math.sin(z * 0.12) * 0.7, (py(z) + py(z - 2) + py(z + 2)) / 3, z)); const curve = new THREE.CatmullRomCurve3(pts);
  pipe.add(solid(new THREE.TubeGeometry(curve, 90, 0.42, 22), m.pipe, 60)); for (let i = 1; i < 12; i++) { const p = curve.getPoint(i / 12), t = curve.getTangent(i / 12); const f = solid(new THREE.CylinderGeometry(0.6, 0.6, 0.2, 28), m.steel); f.position.copy(p); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t); pipe.add(f); if (i % 2) { const s = solid(new THREE.BoxGeometry(1.5, 0.6, 0.5), m.concrete); s.position.set(p.x, p.y - 0.55, p.z + 0.9); pipe.add(s); } }

  // instrument frame with a float
  const fr = at(new THREE.Group(), 26, 8.5); const F = [0, 1, 2].map((i) => [Math.cos(i * 2.094 + 0.4) * 1.1, 0, Math.sin(i * 2.094 + 0.4) * 1.1]); F.forEach((f, i) => { bar(fr, f, [f[0] * 0.3, 1.7, f[2] * 0.3], 0.05, m.steel); bar(fr, f, F[(i + 1) % 3], 0.04, m.steel); add(fr, solid(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 20), m.black), f[0], 0.04, f[2]); });
  add(fr, solid(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 28), m.orange), 0, 0.8, 0); add(fr, solid(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 28), m.steel), 0, 1.7, 0); bar(fr, [0, 1.7, 0], [0.15, 4.1, 0.1], 0.018, m.black); add(fr, solid(new THREE.SphereGeometry(0.4, 32, 20), m.orange, 80), 0.15, 4.4, 0.1);
  root.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && !q.userData.plan) { q.castShadow = q.receiveShadow = true; } });
  root.userData.at = { pier, boat, pipe, frame: fr };
  return root;
}

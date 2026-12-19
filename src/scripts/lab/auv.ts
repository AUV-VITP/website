import * as THREE from 'three';
import { draft, loft, solid, type Station } from './kit';

/* The vehicle drawn for this website. It is an illustration: the team's own vehicles are isonavi-1 and isonavi-rov. */
const HULL: Station[] = [
  [-1.85, 0.05, 0.05, 0.05], [-1.6, 0.15, 0.15, 0.04], [-1.15, 0.31, 0.265, 0.02, 2.2], [-0.55, 0.43, 0.345, 0, 2.5],
  [0.1, 0.48, 0.375, 0, 2.6], [0.75, 0.465, 0.365, 0, 2.5], [1.2, 0.4, 0.325, -0.01, 2.3], [1.38, 0.36, 0.297, -0.015, 2.15],
];
const NOSE: Station[] = [[1.38, 0.355, 0.292, -0.015, 2.1], [1.5, 0.325, 0.268, -0.018], [1.62, 0.262, 0.216, -0.02], [1.7, 0.18, 0.148, -0.02], [1.745, 0.085, 0.07, -0.02], [1.755, 0.001, 0.001, -0.02]];

export function auvMaterials() {
  return {
    white: new THREE.MeshPhysicalMaterial({ color: 0xf1f5f6, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.22, side: THREE.DoubleSide }),
    dark: new THREE.MeshPhysicalMaterial({ color: 0x15293a, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
    orange: new THREE.MeshPhysicalMaterial({ color: 0xf65200, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9c4cb, roughness: 0.28, metalness: 0.9 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0c1318, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x5f9fc4, roughness: 0.04, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.5, 3.8), toneMapped: true, fog: false }),
    status: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.9, 2.8), fog: false }),
    board: new THREE.MeshStandardMaterial({ color: 0x0f6a58, roughness: 0.55 }),
    cell: new THREE.MeshStandardMaterial({ color: 0x2a73b8, roughness: 0.45 }),
  };
}
type Mats = ReturnType<typeof auvMaterials>;

function thruster(m: Mats, r = 0.2, len = 0.26) {
  const g = new THREE.Group(); // axis +x
  const prof = [[r, -len / 2], [r * 1.1, -len * 0.42], [r * 1.16, 0], [r * 1.14, len * 0.36], [r * 1.06, len / 2], [r * 0.99, len * 0.46], [r * 0.95, 0], [r * 0.95, -len * 0.4], [r, -len / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  const duct = solid(new THREE.LatheGeometry(prof, 48), m.dark, 35); duct.rotation.z = -Math.PI / 2; g.add(duct);
  const lip = solid(new THREE.TorusGeometry(r * 1.035, r * 0.055, 12, 48), m.orange, 80); lip.rotation.y = Math.PI / 2; lip.position.x = len * 0.47; g.add(lip);
  const hub = solid(new THREE.CapsuleGeometry(r * 0.25, len * 0.5, 6, 18), m.metal, 60); hub.rotation.z = Math.PI / 2; g.add(hub);
  for (let i = 0; i < 3; i++) { const s = solid(new THREE.BoxGeometry(len * 0.22, r * 0.95, 0.012), m.dark); s.rotation.x = (i / 3) * Math.PI * 2; s.position.set(-len * 0.28, Math.cos(s.rotation.x) * r * 0.5, Math.sin(s.rotation.x) * r * 0.5); g.add(s); }
  const prop = new THREE.Group(); prop.position.x = len * 0.14;
  for (let i = 0; i < 5; i++) {
    const sh = new THREE.Shape(); sh.moveTo(-0.02, 0); sh.bezierCurveTo(-r * 0.32, r * 0.4, -r * 0.3, r * 0.85, -r * 0.05, r * 0.9); sh.bezierCurveTo(r * 0.22, r * 0.86, r * 0.2, r * 0.35, 0.02, 0);
    const b = solid(new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false, curveSegments: 10 }), m.metal, 50);
    const h = new THREE.Group(); b.rotation.y = Math.PI / 2 - 0.62; h.add(b); h.rotation.x = (i / 5) * Math.PI * 2; prop.add(h);
  }
  g.add(prop); g.userData.prop = prop;
  return g;
}

/** Flat tapered blade in the xz plane, root at z=0, with rounded edges. */
function blade(m: THREE.Material, root: number, tip: number, span: number, sweep: number, thick: number) {
  const s = new THREE.Shape();
  s.moveTo(root / 2, 0); s.bezierCurveTo(root / 2 - sweep * 0.3, span * 0.4, tip / 2 - sweep * 0.8, span * 0.8, tip / 2 - sweep, span);
  s.lineTo(-tip / 2 - sweep, span); s.bezierCurveTo(-tip / 2 - sweep * 0.9, span * 0.7, -root / 2 - sweep * 0.1, span * 0.4, -root / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick * 0.3, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: 0.022, bevelSegments: 5, curveSegments: 18 });
  g.translate(0, 0, -thick * 0.15); g.rotateX(Math.PI / 2);
  return solid(g, m, 24);
}

function label(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const x = c.getContext('2d')!; x.fillStyle = color; x.font = '600 104px "Mona Sans Variable", system-ui, sans-serif'; (x as any).fontStretch = 'expanded'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(text, 512, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildAuv() {
  const m = auvMaterials();
  const root = new THREE.Group(), parts = new Map<string, THREE.Group>(), props: THREE.Object3D[] = [];
  /** off: where the part waits before it is fitted */
  const part = (name: string, off: [number, number, number], ...objs: THREE.Object3D[]) => {
    const g = new THREE.Group(); g.name = name; g.add(...objs); g.userData.off = new THREE.Vector3(...off); root.add(g); parts.set(name, g); return g;
  };
  const skin = (st: Station[], mat: THREE.Material, o: Parameters<typeof loft>[1]) => { const l = loft(st, o); return draft(new THREE.Mesh(l.geo, mat), l.lines); };

  // skeleton and insides
  const frames: THREE.Object3D[] = [];
  for (const x of [-1.05, -0.5, 0.1, 0.7, 1.2]) { const s = HULL.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); const t = solid(new THREE.TorusGeometry(1, 0.045, 10, 56), m.metal, 80); t.rotation.y = Math.PI / 2; t.scale.set(s[1] * 0.9, s[2] * 0.9, 0.6); t.position.x = x; frames.push(t); }
  for (const z of [-0.24, 0.24]) { const r = solid(new THREE.BoxGeometry(2.5, 0.035, 0.05), m.metal); r.position.set(0.1, -0.2, z); frames.push(r); }
  part('frame', [0, -0.1, 0], ...frames);
  const tube = solid(new THREE.CylinderGeometry(0.2, 0.2, 1.15, 40), m.glass, 40); tube.rotation.z = Math.PI / 2; tube.position.set(0.52, 0.05, 0);
  const caps = [-0.07, 1.11].map((x) => { const c = solid(new THREE.CylinderGeometry(0.215, 0.215, 0.06, 40), m.metal); c.rotation.z = Math.PI / 2; c.position.set(x, 0.05, 0); return c; });
  const boards = [0.16, 0.42, 0.68, 0.94].map((x, i) => { const b = solid(new THREE.BoxGeometry(0.2, 0.02, 0.28), m.board); b.position.set(x, i % 2 ? 0.0 : 0.08, 0); const chip = solid(new THREE.BoxGeometry(0.07, 0.03, 0.07), m.black); chip.position.y = 0.025; b.add(chip); return b; });
  part('electronics', [0.2, 1.15, 0], tube, ...caps, ...boards);
  const cells: THREE.Object3D[] = []; for (let i = 0; i < 6; i++) for (const z of [-0.1, 0.1]) { const c = solid(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 20), m.cell); c.rotation.z = Math.PI / 2; c.position.set(-0.98 + i * 0.165, -0.04, z); cells.push(c); }
  part('battery', [-0.2, 1.15, 0], ...cells);

  // skin
  const top = skin(HULL, m.white, { a0: -14, a1: 194, from: -1.6, rings: 12, strings: 8 });
  const spine = skin([[-0.95, 0.03, 0.02, 0.28], [-0.5, 0.085, 0.085, 0.335], [0.1, 0.1, 0.09, 0.36], [0.6, 0.08, 0.06, 0.345], [0.95, 0.02, 0.01, 0.33]], m.dark, { a0: 0, a1: 180, rings: 5, strings: 3 });
  const strip = solid(new THREE.BoxGeometry(0.42, 0.012, 0.02), m.status); strip.position.set(0.12, 0.452, 0);
  const tag = [0, 1].map((i) => { const l = loft(HULL, { a0: i ? 168 : 12, a1: i ? 148 : 32, from: i ? -0.62 : 0.78, to: i ? 0.78 : -0.62, grow: 0.004, nx: 40, na: 12 }); const uv = l.geo.attributes.uv; const me = new THREE.Mesh(l.geo, new THREE.MeshStandardMaterial({ map: label('AUV VIT PUNE', '#0a3a66'), transparent: true, roughness: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)); return me; });
  part('shell top', [0, 0.95, 0], top, spine, strip, ...tag);
  const bottom = skin(HULL, m.dark, { a0: 194, a1: 346, from: -1.6, rings: 12, strings: 6 });
  const pin = [[-16.5, -12.5], [192.5, 196.5]].map(([a, b]) => new THREE.Mesh(loft(HULL, { a0: a, a1: b, from: -1.5, to: 1.36, grow: 0.006, na: 4 }).geo, m.orange));
  part('shell bottom', [0, -0.75, 0], bottom, ...pin);
  const tail = skin(HULL, m.orange, { to: -1.585, from: -1.85, rings: 2, strings: 8, nx: 14, grow: 0.004 });
  part('tail', [-0.9, 0, 0], tail);

  // nose: glass, with the camera and sonar behind it
  const collar = skin(HULL, m.orange, { from: 1.3, to: 1.38, grow: 0.012, rings: 1, strings: 0, nx: 6 });
  const glass = skin(NOSE, m.glass, { rings: 4, strings: 12, nx: 30 });
  const ball = solid(new THREE.SphereGeometry(0.15, 32, 20), m.black, 80); ball.position.set(1.47, 0.02, 0);
  const iris = solid(new THREE.TorusGeometry(0.072, 0.014, 10, 36), m.metal, 80); iris.rotation.y = Math.PI / 2; iris.position.set(1.602, 0.02, 0);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x0a2c55, roughness: 0.02, clearcoat: 1, emissive: 0x0b4f96, emissiveIntensity: 0.7 })); lens.position.set(1.575, 0.02, 0);
  const back = solid(new THREE.CircleGeometry(0.33, 40), m.black, 80); back.rotation.y = Math.PI / 2; back.scale.y = 0.82; back.position.set(1.375, -0.015, 0);
  part('nose', [1.0, 0, 0], collar, back, ball, iris, lens, glass);

  // lamps: a slim bar on each cheek
  const lamps: THREE.Object3D[] = [];
  for (const s of [1, -1]) { const pod = solid(new THREE.CapsuleGeometry(0.052, 0.16, 6, 18), m.dark, 60); pod.rotation.z = Math.PI / 2; pod.position.set(1.26, -0.06, s * 0.425); const l = new THREE.Mesh(new THREE.CircleGeometry(0.044, 24), m.lamp); l.rotation.y = Math.PI / 2; l.position.set(1.394, -0.06, s * 0.425); l.scale.set(1, 1, 1); lamps.push(pod, l); }
  part('lamps', [0.9, -0.5, 0], ...lamps);
  const pod = solid(new THREE.CapsuleGeometry(0.1, 0.26, 8, 24), m.dark, 60); pod.rotation.z = Math.PI / 2; pod.position.set(0.72, -0.4, 0);
  const dvl = solid(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 32), m.metal); dvl.position.set(-0.2, -0.39, 0);
  const eyes = [0, 1, 2, 3].map((i) => { const e = solid(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 18), m.orange); const a = (i + 0.5) * Math.PI / 2; e.position.set(-0.2 + Math.cos(a) * 0.058, -0.438, Math.sin(a) * 0.058); return e; });
  part('sonar', [0.3, -1.1, 0], pod, dvl, ...eyes);

  // rear wings with the main thrusters, shoulder ducts for depth
  for (const s of [1, -1]) {
    const w = new THREE.Group(); const b = blade(m.white, 0.62, 0.3, 0.42, 0.16, 0.09); b.scale.z = s; w.add(b); w.position.set(-0.72, 0.02, s * 0.36); w.rotation.x = -s * 0.1;
    const t = thruster(m, 0.2, 0.34); t.position.set(-0.94, -0.03, s * 0.98);
    part(`main ${s}`, [-0.5, 0, s * 0.95], w, t); props.push(t.userData.prop);
    const w2 = new THREE.Group(); const b2 = blade(m.white, 0.34, 0.2, 0.16, 0.02, 0.085); b2.scale.z = s; w2.add(b2); w2.position.set(0.6, 0.02, s * 0.42);
    const v = thruster(m, 0.165, 0.2); v.rotation.z = Math.PI / 2; v.position.set(0.58, 0.02, s * 0.74);
    part(`lift ${s}`, [0.35, 0.25, s * 0.8], w2, v); props.push(v.userData.prop);
  }
  // V tail and a keel fin
  const fins: THREE.Object3D[] = [];
  for (const a of [0.72, -0.72]) { const f = new THREE.Group(); const b = blade(m.orange, 0.46, 0.2, 0.5, 0.26, 0.05); b.rotation.x = -Math.PI / 2; f.add(b); f.rotation.x = a; f.position.set(-1.32, 0.14, Math.sin(a) * 0.12); fins.push(f); }
  const k = new THREE.Group(); const kb = blade(m.dark, 0.4, 0.18, 0.26, 0.2, 0.05); kb.rotation.x = Math.PI / 2; k.add(kb); k.position.set(-1.28, -0.16, 0); fins.push(k);
  const mast = solid(new THREE.CylinderGeometry(0.012, 0.016, 0.3, 10), m.metal); mast.position.set(-0.62, 0.52, 0); const bead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), m.status); bead.position.set(-0.62, 0.68, 0);
  part('fins', [-0.7, 0.6, 0], ...fins, mast, bead);

  const home = new Map<string, THREE.Vector3>(); parts.forEach((g, n) => home.set(n, g.position.clone()));
  /** 0 = fitted, 1 = waiting at its offset */
  const place = (n: string, t: number, reach = 1) => { const g = parts.get(n)!; g.position.copy(home.get(n)!).addScaledVector(g.userData.off, t * reach); };
  const spin = (dt: number, v = 1) => props.forEach((p, i) => { p.rotation.x += dt * 14 * v * (i % 2 ? -1 : 1); });
  return { root, parts, place, spin, mats: m };
}

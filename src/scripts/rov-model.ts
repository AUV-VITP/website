import * as THREE from 'three';

/** isonavi-rov, simplified from the team's SolidWorks assembly: 600 x 400 x 300 mm,
    110 mm acrylic hull, six thrusters. Returned parts carry their explode offsets in metres. */
export function buildRov() {
  const root = new THREE.Group();
  const parts = new Map<string, THREE.Object3D>();
  const M = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
  const plate = M({ color: 0x063a5c, roughness: 0.4, clearcoat: 0.5 });
  const side = M({ color: 0xff6a04, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const dark = M({ color: 0x1b2229, roughness: 0.45, metalness: 0.3 });
  const metal = M({ color: 0xb4bec5, roughness: 0.3, metalness: 0.85 });
  const glass = M({ color: 0xcfeaf5, roughness: 0.05, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false });
  const cap = M({ color: 0x33424d, roughness: 0.4, metalness: 0.5 });
  const board = M({ color: 0x14705a, roughness: 0.5 }), cell = M({ color: 0x2c6b46, roughness: 0.5 });

  const add = (name: string, o: THREE.Object3D, off: [number, number, number]) => { o.userData.off = new THREE.Vector3(...off); o.userData.home = o.position.clone(); root.add(o); parts.set(name, o); return o; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0]) => { const x = new THREE.Mesh(g, m); x.position.set(...p); x.rotation.set(...r); return x; };
  const group = (...c: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...c); return g; };
  const rr = (s: THREE.Path, x: number, y: number, w: number, h: number, r: number) => { s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); };

  const plateGeo = () => {
    const s = new THREE.Shape(); rr(s, -0.3, -0.2, 0.6, 0.4, 0.035);
    for (const y of [-0.18, 0.1]) { const h = new THREE.Path(); rr(h, -0.235, y, 0.47, 0.08, 0.02); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); return g;
  };
  add('top plate', mesh(plateGeo(), plate, [0, 0.142, 0]), [0, 0.24, 0]);
  add('bottom plate', mesh(plateGeo(), plate, [0, -0.15, 0]), [0, -0.2, 0]);

  for (const z of [-1, 1]) {
    const web = mesh(new THREE.BoxGeometry(0.46, 0.27, 0.006), side);
    const fl = [-0.133, 0.133].map((y) => mesh(new THREE.BoxGeometry(0.46, 0.006, 0.036), side, [0, y, 0]));
    const s = group(web, ...fl); s.position.set(0, 0, z * 0.092);
    add(`side support ${z}`, s, [0, 0, z * 0.2]);
  }

  const hull = group(
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 64, 1, true), glass, [0, 0, 0], [0, 0, Math.PI / 2]),
    mesh(new THREE.BoxGeometry(0.2, 0.003, 0.084), board, [0.09, 0.012, 0]), mesh(new THREE.BoxGeometry(0.06, 0.018, 0.05), dark, [0.11, 0.023, 0]),
    mesh(new THREE.BoxGeometry(0.2, 0.05, 0.07), cell, [-0.1, -0.008, 0]),
    ...[-1, 1].map((x) => mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.022, 64), cap, [x * 0.238, 0, 0], [0, 0, Math.PI / 2])),
  );
  add('hull', hull, [0, 0.0, 0]);
  for (const x of [-1, 1]) {
    const ring = mesh(new THREE.TorusGeometry(0.066, 0.006, 12, 56), metal, [x * 0.12, 0, 0], [0, Math.PI / 2, 0]);
    add(`bracket ${x}`, ring, [x > 0 ? 0.3 : 0.24, 0, 0]);
  }

  const duct = new THREE.LatheGeometry([[0.039, -0.024], [0.043, -0.026], [0.0455, -0.021], [0.0445, 0.018], [0.043, 0.026], [0.041, 0.026], [0.039, -0.024]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
  const thruster = () => {
    const t = group(mesh(duct, dark), mesh(new THREE.CapsuleGeometry(0.011, 0.026, 8, 20), metal));
    for (let k = 0; k < 4; k++) { const b = mesh(new THREE.BoxGeometry(0.028, 0.002, 0.016), side, [0, 0, 0]); const h = new THREE.Group(); b.position.x = 0.021; b.rotation.x = 0.5; h.add(b); h.rotation.y = (k * Math.PI) / 2; t.add(h); }
    return t;
  };
  for (const z of [-1, 1]) for (const x of [-1, 0, 1]) {
    const t = thruster();
    t.position.set(x * 0.175, 0, z * 0.15);
    if (x) t.rotation.set(Math.PI / 2, 0, x * z * Math.PI / 4, 'YXZ'), t.rotation.y = x * z * -Math.PI / 4, t.rotation.z = 0;
    add(`thruster ${x} ${z}`, t, [0, 0, z * 0.4]);
  }

  const cg = new THREE.CylinderGeometry(0.09, 0.09, 0.17, 40, 1, false, Math.PI * 0.12, Math.PI * 0.76);
  const shroud = group(mesh(cg, side, [0.205, 0, 0]), mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 40), dark, [0.297, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.SphereGeometry(0.02, 24, 16), M({ color: 0x0b2030, roughness: 0.04, clearcoat: 1 }), [0.303, 0, 0]));
  side.side = THREE.DoubleSide;
  add('camera mount', shroud, [0.44, 0, 0]);
  for (const z of [-1, 1]) add(`lamp ${z}`, mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.05, 32), metal, [0.27, 0.1, z * 0.17], [0, 0, -Math.PI / 2]), [0.12, 0, z * 0.1]);

  const jaw = (s: number) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.05, 0.026 * s); sh.lineTo(0.12, 0.004 * s); sh.lineTo(0.075, 0.004 * s); sh.lineTo(0.05, 0.013 * s); sh.lineTo(0.03, 0.003 * s); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return mesh(g, metal, [0.05, 0, 0]); };
  const grip = group(mesh(new THREE.BoxGeometry(0.06, 0.028, 0.05), dark, [0.02, 0.011, 0]), jaw(1), jaw(-1));
  grip.position.set(0.285, -0.118, 0);
  add('gripper', grip, [0.26, -0.06, 0]);
  return { root, parts };
}

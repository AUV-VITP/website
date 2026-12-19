import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp01, ramp } from '../three-kit';
import { buildAuv } from './auv';
import { DRAWN } from './inside';
import { BAY, F } from './interior';
import { tex } from './water';

/* The build in the workshop: two arms on the crane rails bring in the parts and fit them where the drawing says.
   Everything here is in the bay's own frame: x along the vehicle, +z towards the passage. */
const UP = new THREE.Vector3(0, 1, 0);
/** part, start, end (in section progress) and which arm carries it */
const PLAN: [string, number, number, 0 | 1][] = [
  ['frame', 0.17, 0.225, 0], ['shell bottom', 0.2, 0.26, 1], ['tail', 0.24, 0.29, 0],
  ['battery', 0.34, 0.4, 0], ['electronics', 0.38, 0.44, 1],
  ['sonar', 0.49, 0.535, 0], ['nose', 0.52, 0.575, 1], ['lamps', 0.56, 0.6, 0],
  ['main 1', 0.64, 0.685, 0], ['main -1', 0.66, 0.705, 1], ['lift 1', 0.69, 0.73, 0], ['lift -1', 0.71, 0.745, 1], ['fins', 0.725, 0.765, 0],
  ['shell top', 0.81, 0.88, 1],
];
export const STEPS = [0, 0.16, 0.33, 0.48, 0.63, 0.8];
/** camera for each step: yaw, pitch, distance, look x, look y */
const CAMS = [[0.72, 0.16, 6.7, 0, 1.75], [0.55, 0.2, 5.4, 0, 1.6], [0.95, 0.42, 4.5, 0.1, 1.7], [0.78, 0.06, 4.0, 1.0, 1.62], [2.2, 0.22, 5.2, -0.2, 1.65], [0.8, 0.12, 5.7, 0, 1.68]];

interface Mats { paint: THREE.Material; joint: THREE.Material; metal: THREE.Material; rubber: THREE.Material; light: THREE.MeshBasicMaterial }
function arm(m: Mats) {
  const L1 = 1.5, L2 = 1.45, root = new THREE.Group();
  const mk = (g: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const box = (w: number, h: number, d: number, r = 0.015) => new RoundedBoxGeometry(w, h, d, 3, r);
  const turned = (pts: [number, number][], seg = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  /** a casting between two bearings, with a pocket milled out of each face */
  const casting = (L: number, r0: number, r1: number, d: number) => { const s = new THREE.Shape(), a = Math.asin((r0 - r1) / L); s.absarc(0, 0, r0, a, Math.PI - a, true); s.absarc(0, L, r1, Math.PI - a, a, true); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 4, curveSegments: 28 }); g.translate(0, 0, -(d - 0.05) / 2); return g; };
  const pocket = (L: number, r0: number, r1: number) => { const s = new THREE.Shape(); const y0 = r0 * 1.25, y1 = L - r1 * 1.5, w0 = r0 * 0.55, w1 = r1 * 0.55; s.moveTo(-w0, y0); s.lineTo(w0, y0); s.lineTo(w1, y1); s.lineTo(-w1, y1); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.012, bevelSegments: 2 }); };
  const joint = (p: THREE.Object3D, r: number, half: number, y = 0) => { // a drive unit seen from both ends: housing, cover, bolts
    for (const s of [1, -1]) { mk(turned([[0, 0], [r * 0.98, 0], [r, 0.012], [r, 0.07], [r * 0.9, 0.085], [r * 0.86, 0.085], [r * 0.82, 0.07], [r * 0.45, 0.07], [r * 0.42, 0.1], [0, 0.1]]), m.joint, p, 0, y, s * half, (s * Math.PI) / 2); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; mk(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 6), m.metal, p, Math.cos(a) * r * 0.64, y + Math.sin(a) * r * 0.64, s * (half + 0.074), Math.PI / 2); } } };
  // trolley, running on both rails
  const car = new THREE.Group(); root.add(car); mk(box(0.5, 0.16, 2.7, 0.03), m.joint, car, 0, 0.0, 0); for (const z of [-1.24, 1.24]) for (const x of [-0.17, 0.17]) mk(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 26), m.metal, car, x, 0.12, z + (z > 0 ? 0.07 : -0.07), Math.PI / 2);
  mk(box(0.3, 0.2, 0.34, 0.03), m.paint, car, 0.0, -0.02, 0.7); mk(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 26), m.joint, car, 0, 0.0, 0.98, Math.PI / 2); mk(turned([[0, -0.4], [0.17, -0.4], [0.2, -0.36], [0.2, -0.3], [0.25, -0.22], [0.27, -0.1], [0.27, -0.04], [0, -0.04]], 48), m.paint, car); mk(new THREE.TorusGeometry(0.205, 0.01, 8, 48), m.light, car, 0, -0.33, 0, Math.PI / 2);
  // links
  const limb = (L: number, r0: number, r1: number, d: number) => { const g = new THREE.Group(); root.add(g); mk(casting(L, r0, r1, d), m.paint, g); for (const s of [1, -1]) { const q = mk(pocket(L, r0, r1), m.joint, g, 0, 0, s * (d / 2 + 0.001)); if (s < 0) q.rotation.y = Math.PI; } joint(g, r0 * 1.02, d / 2); mk(new THREE.CylinderGeometry(r0 * 0.42, r0 * 0.42, d * 1.7, 26), m.joint, g, 0, 0, d * 0.35, Math.PI / 2);
    // cable run held by clips
    const pts = [0, 0.16, 0.38, 0.62, 0.84, 1].map((t, i) => new THREE.Vector3(-(r0 + (r1 - r0) * t) - 0.035 - (i % 5 ? 0.02 : 0.05), t * L, d * 0.22)); for (const k of [0, 1]) mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(new THREE.Vector3(k * 0.012, 0, k * 0.04)))), 30, 0.014, 8), m.rubber, g); for (const t of [0.3, 0.7]) mk(box(0.06, 0.03, 0.11, 0.006), m.metal, g, -(r0 + (r1 - r0) * t) - 0.03, t * L, d * 0.22 + 0.02); return g; };
  const a = limb(L1, 0.185, 0.14, 0.2), b = limb(L2, 0.145, 0.085, 0.15); joint(b, 0.088, 0.075, L2);
  // piston beside the upper link
  mk(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 18), m.joint, a, 0.2, 0.5, 0); mk(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 14), m.metal, a, 0.185, 1.0, 0);
  // wrist and gripper
  const hand = new THREE.Group(); root.add(hand); mk(turned([[0, 0.1], [0.07, 0.1], [0.075, 0.06], [0.06, 0.04], [0.06, 0.02], [0.085, 0.01], [0.085, -0.03], [0, -0.03]]), m.joint, hand); mk(new THREE.TorusGeometry(0.062, 0.006, 8, 36), m.light, hand, 0, 0.03, 0, Math.PI / 2); mk(box(0.26, 0.05, 0.1, 0.01), m.paint, hand, 0, -0.055, 0); const jaws = [1, -1].map((s) => { const j = new THREE.Group(); hand.add(j); mk(box(0.03, 0.15, 0.075, 0.008), m.metal, j, 0, -0.14, 0); mk(box(0.012, 0.07, 0.07, 0.004), m.rubber, j, -s * 0.02, -0.18, 0); return j; });
  const base = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), tip = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), side = new THREE.Vector3(); void q; void UP;
  const aim = (o: THREE.Group, from: THREE.Vector3, to: THREE.Vector3) => { o.position.copy(from); n.copy(to).sub(from).normalize(); Z.copy(side).addScaledVector(n, -side.dot(n)).normalize(); X.crossVectors(n, Z).normalize(); M.makeBasis(X, n, Z); o.quaternion.setFromRotationMatrix(M); };
  return { root, pose(x: number, y: number, target: THREE.Vector3, bend: number, grip: number) {
    car.position.set(x, y, 0); base.set(x, y - 0.5, 0); d.copy(target).sub(base); const D = Math.min(Math.max(d.length(), 0.45), L1 + L2 - 0.02); d.normalize(); tip.copy(base).addScaledVector(d, D);
    const c = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), s = Math.sqrt(Math.max(0, 1 - c * c)); n.set(bend, 0.25, 0.1).addScaledVector(d, -n.dot(d)).normalize(); side.crossVectors(d, n).normalize(); if (side.z < 0) side.negate(); e.copy(base).addScaledVector(d, c * L1).addScaledVector(n, s * L1);
    aim(a, base, e); aim(b, e, tip); hand.position.copy(tip); jaws[0].position.x = 0.05 + grip * 0.06; jaws[1].position.x = -0.05 - grip * 0.06;
  } };
}

export function buildRig(env: THREE.Texture, small: boolean) {
  const root = new THREE.Group(); root.position.set(BAY.x, F, BAY.z); root.rotation.y = Math.PI / 2;
  const std = (color: number, roughness: number, metalness = 0) => { const q = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env }); q.onBeforeCompile = (s) => { s.uniforms.tG = { value: tex('grime') }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vQ,vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vQ=position; vR=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vQ,vR; uniform sampler2D tG; float w_=0.;').replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 b=pow(abs(vR),vec3(4.)); b/=dot(b,vec3(1.)); vec3 g=texture2D(tG,vQ.zy*.9).rgb*b.x+texture2D(tG,vQ.xz*.9).rgb*b.y+texture2D(tG,vQ.xy*.9).rgb*b.z; w_=g.g*.2+g.b*.3; diffuseColor.rgb*=1.-.22*g.r-.1*g.g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3),g.b*.25); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=min(1.,roughnessFactor+w_);'); }; q.customProgramCacheKey = () => 'worn'; return q; };
  const m: Mats = { paint: std(0xf05a06, 0.36), joint: std(0x23292e, 0.42, 0.35), metal: std(0xc2c8cb, 0.24, 1), rubber: std(0x101214, 0.8), light: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.6, 4.2) }) };
  const auv = buildAuv(), rig = new THREE.Group(); rig.position.set(0, 1.62, 0); rig.add(auv.root); root.add(rig);
  auv.root.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && !q.userData.plan) { q.castShadow = q.receiveShadow = true; const k = q.material as THREE.MeshStandardMaterial; if (k.isMeshStandardMaterial && !k.envMap) { k.envMap = env; } } });
  // the drawing: every part's ink lines hang in the air where the part belongs, and lie on the plinth below
  const ghosts = new Map<string, THREE.LineBasicMaterial>(), ghost = new THREE.Group(); rig.add(ghost); auv.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(auv.root.matrixWorld).invert();
  const cast = new THREE.Group(); cast.scale.y = 0.0001; cast.position.y = 0.172; root.add(cast); const flat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.05, 0.24, 0.42), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  auv.parts.forEach((g, n) => { const q = new THREE.LineBasicMaterial({ color: new THREE.Color(0.12, 0.55, 0.95), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }); ghosts.set(n, q); g.traverse((o) => { const l = o as THREE.LineSegments; if (l.isLineSegments) { for (const [p, mt] of [[ghost, q], [cast, flat]] as const) { const c = new THREE.LineSegments(l.geometry, mt); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(inv, l.matrixWorld); p.add(c); } } }); });
  // a thin measuring frame that sweeps the vehicle
  const gate = new THREE.Group(); root.add(gate); const gm = new THREE.LineBasicMaterial({ color: new THREE.Color(0.3, 1.2, 2.0), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }); { const p: number[] = []; const R = (w: number, h: number, y: number) => { const c = [[-w, y - h], [w, y - h], [w, y + h], [-w, y + h]]; for (let i = 0; i < 4; i++) p.push(0, c[i][1], c[i][0], 0, c[(i + 1) % 4][1], c[(i + 1) % 4][0]); }; R(1.35, 0.85, 1.62); for (let i = -13; i <= 13; i++) p.push(0, 0.77, i * 0.1, 0, i % 5 ? 0.8 : 0.84, i * 0.1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gate.add(new THREE.LineSegments(g, gm)); const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.006, 0.03, 0.055), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); sheet.rotation.y = Math.PI / 2; sheet.position.y = 1.62; gate.add(sheet); }
  const arms = [0, 1].map(() => arm(m)); arms.forEach((a) => root.add(a.root));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.5); key.position.set(BAY.x + 2.4, F + 8, BAY.z + 2.2); key.target.position.set(BAY.x, F, BAY.z); key.castShadow = true; key.shadow.mapSize.setScalar(small ? 1024 : 2048); key.shadow.radius = 5; Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  const fill = new THREE.HemisphereLight(0xdfeef5, 0x39505e, 0.55); const back = new THREE.DirectionalLight(0x7fd0ff, 1.5); back.position.set(BAY.x - 6, F + 3, BAY.z + 3); back.target = key.target;
  root.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && !q.userData.plan) q.layers.enable(DRAWN); if (q.userData.plan) q.visible = false; });

  const centre = new Map<string, THREE.Vector3>(), box = new THREE.Box3(), q0 = root.quaternion.clone(); root.quaternion.identity(); root.position.set(0, 0, 0); root.updateMatrixWorld(true);
  auv.parts.forEach((g, n) => { box.makeEmpty(); g.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.plan) box.expandByObject(o); }); const c = box.getCenter(new THREE.Vector3()).sub(rig.position); c.y = box.max.y - rig.position.y; centre.set(n, c); }); root.quaternion.copy(q0); root.position.set(BAY.x, F, BAY.z);

  const tgt = [new THREE.Vector3(), new THREE.Vector3()], cur = [new THREE.Vector3(-2.2, 3.1, 0.3), new THREE.Vector3(2.2, 3.1, 0.3)], cx = [-2.6, 2.6], grip = [1, 1]; let cam = [...CAMS[0]];
  const cp = new THREE.Vector3(), cl = new THREE.Vector3();
  const update = (p: number, dt: number, t: number, still: boolean) => {
    tgt[0].set(-2.3, 2.95, 0.35); tgt[1].set(2.3, 2.95, 0.35); const busy = [false, false], want = [1, 1];
    for (const [n, a, b, w] of PLAN) {
      const k = clamp01((p - a) / (b - a)), g = auv.parts.get(n)!, left = 1 - ramp(k, 0, 1); g.visible = k > 0; auv.place(n, left, 1.4); ghosts.get(n)!.opacity = 0.75 * (1 - ramp(k, 0.75, 1)) * (0.85 + 0.15 * Math.sin(t * 2.1 + a * 40));
      const held = k > 0 && k < 1, reach = p > a - 0.02 && p < b + 0.012;
      if (reach && !busy[w]) { busy[w] = true; want[w] = held ? 0 : 1; const c = centre.get(n)!, o = g.userData.off as THREE.Vector3, bk = held ? 0 : k >= 1 ? ramp(p, b, b + 0.012) : 1 - ramp(p, a - 0.02, a); tgt[w].set(c.x + o.x * left * 1.4, c.y + o.y * left * 1.4 + rig.position.y + 0.2 + bk * 0.45, c.z + o.z * left * 1.4); }
    }
    for (const i of [0, 1]) { if (!busy[i] && !still) { tgt[i].y += Math.sin(t * 0.7 + i * 2) * 0.05; tgt[i].x += Math.sin(t * 0.45 + i) * 0.06; } cur[i].lerp(tgt[i], still ? 1 : 1 - Math.exp(-dt * 14)); const w = Math.min(Math.max(cur[i].x + (i ? 0.95 : -0.95), -6), 6); cx[i] += (w - cx[i]) * (still ? 1 : 1 - Math.exp(-dt * 5)); grip[i] += (want[i] - grip[i]) * Math.min(1, dt * 10); arms[i].pose(cx[i], 4.36, cur[i], i ? 1 : -1, grip[i]); }
    const live = ramp(p, 0.89, 0.93); auv.mats.lamp.color.setRGB(0.25 + live * 3, 0.28 + live * 3.2, 0.3 + live * 3.4); auv.mats.status.color.setRGB(0.1 + live * 0.2, 0.2 + live * 1.6, 0.3 + live * 2.4); if (!still) auv.spin(dt, live); rig.position.y = 1.62 + (still ? 0 : live * (0.05 + Math.sin(t * 1.1) * 0.02));
    gate.position.x = Math.sin((still ? 0.8 : t) * 0.42) * 2.1; (gm.opacity = 0.25 + 0.5 * Math.abs(Math.cos((still ? 0.8 : t) * 0.42))); flat.opacity = 0.55 - live * 0.25;
    let s = 0; STEPS.forEach((v, i) => { if (p >= v) s = i; }); const to = CAMS[s], kc = still ? 1 : 1 - Math.exp(-dt * 2.2); cam = cam.map((v, i) => v + (to[i] - v) * kc); return s;
  };
  /** where the camera should stand, in world space */
  const view = (tall: boolean, t: number, still: boolean) => { const yaw = cam[0] + (still ? 0 : Math.sin(t * 0.17) * 0.05), d = cam[2] * (tall ? 1.0 : 1); cl.set(cam[3], cam[4], 0); cp.set(cl.x + Math.cos(yaw) * Math.cos(cam[1]) * d, cl.y + Math.sin(cam[1]) * d, Math.max(Math.sin(yaw) * Math.cos(cam[1]) * d, 0.6)); cp.z = Math.min(cp.z, 5.7); root.updateMatrixWorld(); return { pos: root.localToWorld(cp), look: root.localToWorld(cl) }; };
  return { root, lights: [key, key.target, fill, back], update, view };
}

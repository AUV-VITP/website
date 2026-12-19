import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* The inside of the lab, as plain geometry. This file runs twice: in the browser, and in scripts/data/bake.sh, which
   traces light around the rooms and saves the result. Keep it free of randomness and of anything that needs a page. */
export const F = 3.4;              // deck height
export const HALL = { x: 4, w: 1.9, z0: 38, z1: -8, h: 3.1 };
export const BAY = { x: -4.6, z: 15 };  // where the vehicle is assembled
export type Zone = 'hall' | 'draw' | 'crew' | 'shop' | 'log' | 'ctrl' | 'deck';
type V3 = [number, number, number];
export const ALBEDO: Record<string, V3> = {
  wall: [0.70, 0.72, 0.72], white: [0.78, 0.79, 0.78], dark: [0.055, 0.065, 0.075], deck: [0.20, 0.22, 0.235], metal: [0.45, 0.47, 0.48], orange: [0.75, 0.16, 0.02],
  rubber: [0.03, 0.03, 0.035], navy: [0.035, 0.085, 0.15], panel: [0.33, 0.36, 0.38], cool: [0.8, 0.8, 0.8], warm: [0.8, 0.8, 0.8], cyan: [0.5, 0.5, 0.5], screen: [0.05, 0.05, 0.05], amber: [0.6, 0.6, 0.6],
};
export const GLOW: Record<string, V3> = { cool: [9.5, 10.6, 11.2], warm: [12, 8.4, 5.0], cyan: [0.5, 3.4, 5.6], screen: [0.25, 0.75, 1.5], amber: [7, 2.4, 0.4] };
export interface Chart { o: V3; u: V3; v: V3; n: V3; w: number; h: number; px: [number, number, number, number] }
interface Group { zone: Zone; tag: string; mat: string; map: boolean; pos: number[]; nor: number[]; uv: number[]; lm: number[]; idx: number[] }
export const ATLAS = 2048;
const DENSITY = 27;

class Builder {
  groups = new Map<string, Group>(); charts: Chart[] = []; zone: Zone = 'hall'; /** names a piece that moves on its own */ tag = ''; M = new THREE.Matrix4();
  private g(mat: string, map: boolean) { const k = `${this.zone}|${mat}|${map ? 1 : 0}|${this.tag}`; let g = this.groups.get(k); if (!g) this.groups.set(k, (g = { zone: this.zone, tag: this.tag, mat, map, pos: [], nor: [], uv: [], lm: [], idx: [] })); return g; }
  in(x: number, y: number, z: number, ry: number, fn: () => void) { const keep = this.M.clone(); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); this.M.copy(keep); }
  private tuv(p: THREE.Vector3, n: THREE.Vector3): [number, number] { return Math.abs(n.y) > 0.7 ? [p.x / 2, p.z / 2] : Math.abs(n.x) > 0.7 ? [p.z / 2, (p.y - F) / 2] : [p.x / 2, (p.y - F) / 2]; }
  /** flat polygon in the frame o + s·u + t·v, with points given in metres along u and v */
  flat(o: V3, u: V3, v: V3, mat: string, outline: [number, number][], holes: [number, number][][] = []) {
    const O = new THREE.Vector3(...o).applyMatrix4(this.M), U = new THREE.Vector3(...u).transformDirection(this.M), W = new THREE.Vector3(...v).transformDirection(this.M), n = U.clone().cross(W).normalize();
    const all = outline; let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; for (const [a, b] of all) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const w = a1 - a0, h = b1 - b0, big = Math.max(w, h) > 0.5 && w * h > 0.02 && !(mat in GLOW), g = this.g(mat, big), base = g.pos.length / 3;
    const toV = (l: [number, number][]) => l.map(([a, b]) => new THREE.Vector2(a, b)); const A = toV(outline), H = holes.map(toV); if (THREE.ShapeUtils.isClockWise(A)) A.reverse(); H.forEach((q) => { if (!THREE.ShapeUtils.isClockWise(q)) q.reverse(); });
    const tris = THREE.ShapeUtils.triangulateShape(A, H), pts = [A, ...H].flat(), p = new THREE.Vector3(); let id = -1;
    if (big) { id = this.charts.length; const c = O.clone().addScaledVector(U, a0).addScaledVector(W, b0); this.charts.push({ o: c.toArray() as V3, u: U.clone().multiplyScalar(w).toArray() as V3, v: W.clone().multiplyScalar(h).toArray() as V3, n: n.toArray() as V3, w, h, px: [0, 0, 0, 0] }); }
    for (const q of pts) { p.copy(O).addScaledVector(U, q.x).addScaledVector(W, q.y); g.pos.push(p.x, p.y, p.z); g.nor.push(n.x, n.y, n.z); g.uv.push(...this.tuv(p, n)); if (big) g.lm.push(id, (q.x - a0) / w, (q.y - b0) / h); }
    for (const t of tris) g.idx.push(base + t[0], base + t[1], base + t[2]);
  }
  quad(o: V3, u: V3, v: V3, mat: string) { const w = Math.hypot(...u), h = Math.hypot(...v); this.flat(o, u.map((k) => k / w) as V3, v.map((k) => k / h) as V3, mat, [[0, 0], [w, 0], [w, h], [0, h]]); }
  /** box by centre and size. skip: faces that nobody sees, from x X y Y z Z */
  box(c: V3, s: V3, mat: string, skip = '') {
    const [x, y, z] = c, [a, b, d] = s.map((k) => k / 2);
    if (!skip.includes('X')) this.quad([x + a, y - b, z + d], [0, 0, -2 * d], [0, 2 * b, 0], mat); if (!skip.includes('x')) this.quad([x - a, y - b, z - d], [0, 0, 2 * d], [0, 2 * b, 0], mat);
    if (!skip.includes('Y')) this.quad([x - a, y + b, z + d], [2 * a, 0, 0], [0, 0, -2 * d], mat); if (!skip.includes('y')) this.quad([x - a, y - b, z - d], [2 * a, 0, 0], [0, 0, 2 * d], mat);
    if (!skip.includes('Z')) this.quad([x - a, y - b, z + d], [2 * a, 0, 0], [0, 2 * b, 0], mat); if (!skip.includes('z')) this.quad([x + a, y - b, z - d], [-2 * a, 0, 0], [0, 2 * b, 0], mat);
  }
  /** any geometry, lit per vertex */
  geo(q: THREE.BufferGeometry, mat: string, m = new THREE.Matrix4()) {
    const g = this.g(mat, false), base = g.pos.length / 3, t = this.M.clone().multiply(m), nm = new THREE.Matrix3().getNormalMatrix(t), p = new THREE.Vector3(), n = new THREE.Vector3(), P = q.attributes.position, N = q.attributes.normal;
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(t); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); g.pos.push(p.x, p.y, p.z); g.nor.push(n.x, n.y, n.z); g.uv.push(...this.tuv(p, n)); }
    if (q.index) for (let i = 0; i < q.index.count; i++) g.idx.push(base + q.index.getX(i)); else for (let i = 0; i < P.count; i++) g.idx.push(base + i);
  }
  rbox(c: V3, s: V3, r: number, mat: string, rot: V3 = [0, 0, 0]) { this.geo(new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.min(r, ...s.map((k) => k / 2.01))), mat, new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))); }
  cyl(a: V3, b: V3, r: number, mat: string, seg = 14, r2 = r) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); this.geo(new THREE.CylinderGeometry(r2, r, L, seg, Math.max(1, Math.min(60, Math.round(L / 0.5)))), mat, new THREE.Matrix4().compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()), new THREE.Vector3(1, 1, 1))); }
  ring(c: V3, axis: V3, R: number, r: number, mat: string, seg = 56) { this.geo(new THREE.TorusGeometry(R, r, 10, seg), mat, new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis)), new THREE.Vector3(1, 1, 1))); }
  hose(pts: V3[], r: number, mat: string, n = 24) { this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 8), mat); }
  pack() {
    const order = this.charts.map((c, i) => i).sort((a, b) => this.charts[b].h - this.charts[a].h); const size = (c: Chart, k: number): [number, number] => [Math.min(ATLAS - 4, Math.max(3, Math.ceil(c.w * k))), Math.max(3, Math.ceil(c.h * k))];
    for (let k = DENSITY; ; k *= 0.95) { let x = 1, y = 1, row = 0, ok = true; for (const i of order) { const c = this.charts[i]; let [w, h] = size(c, k); if (x + w + 2 > ATLAS) { x = 1; y += row + 3; row = 0; } if (y + h + 2 > ATLAS) { ok = false; break; } c.px = [x, y, w, h]; x += w + 3; row = Math.max(row, h); } if (ok) break; }
  }
}

const rect = (a: number, b: number, c: number, d: number, r = 0): [number, number][] => { if (!r) return [[a, b], [c, b], [c, d], [a, d]]; const o: [number, number][] = []; for (const [x, y, s] of [[c - r, b + r, -1], [c - r, d - r, 0], [a + r, d - r, 1], [a + r, b + r, 2]]) for (let i = 0; i <= 7; i++) { const t = ((s + i / 7) * Math.PI) / 2; o.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } return o; };
const disc = (x: number, y: number, r: number, n = 44): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.28318) * r, y + Math.sin((i / n) * 6.28318) * r]);

/** openings between the passage and whatever is beside it: z from, z to, y from, y to (above the deck), corner radius */
type Gap = { s: -1 | 1; a: number; b: number; y0: number; y1: number; r?: number; kind: 'glass' | 'portal' | 'sea' };
export const GAPS: Gap[] = [
  { s: -1, a: 33.4, b: 27.6, y0: 0.2, y1: 2.45, kind: 'glass' }, { s: 1, a: 33.4, b: 27.6, y0: 0.2, y1: 2.45, kind: 'glass' },
  { s: -1, a: 21.4, b: 18.6, y0: 0.9, y1: 2.25, r: 0.25, kind: 'glass' }, { s: -1, a: 17.6, b: 12.4, y0: 0, y1: 2.6, kind: 'portal' }, { s: -1, a: 11.4, b: 8.6, y0: 0.9, y1: 2.25, r: 0.25, kind: 'glass' },
  { s: 1, a: 21.4, b: 15.6, y0: 0.2, y1: 2.45, kind: 'glass' },
  { s: 1, a: 2, b: -2, y0: 0, y1: 2.6, kind: 'portal' }, { s: 1, a: 5.9, b: 3, y0: 0.9, y1: 2.25, r: 0.25, kind: 'glass' }, { s: 1, a: -3, b: -5.9, y0: 0.9, y1: 2.25, r: 0.25, kind: 'glass' },
  { s: -1, a: 5.2, b: 1.9, y0: 0.7, y1: 2.4, r: 0.6, kind: 'sea' }, { s: -1, a: 1.1, b: -2.2, y0: 0.7, y1: 2.4, r: 0.6, kind: 'sea' }, { s: -1, a: -3, b: -6.3, y0: 0.7, y1: 2.4, r: 0.6, kind: 'sea' },
];

/** the three glass fronts with sliding doors, in passage order. Each has two leaves, tagged `<n>a` and `<n>b`. */
export const DOORS = GAPS.filter((g) => g.kind === 'glass' && !g.r).map((g) => ({ ...g, z: (g.a + g.b) / 2 }));
export const LEAF = { w: 0.76, y0: 0.2, y1: 2.12, inset: 0.13 };

export function buildInterior() {
  const b = new Builder(), { x: cx, w, z0, z1, h } = HALL, WT = 0.4;
  /* ---------- the passage ---------- */
  b.zone = 'hall';
  const wallH = 2.62, chX = 0.72;
  for (const s of [-1, 1] as const) {
    const X = cx + s * w; const mine = GAPS.filter((g) => g.s === s);
    // side wall in three lengths, so the light map stays sharp
    for (const [za, zb] of [[z0, 23.9], [23.9, 6.8], [6.8, z1]]) {
      const holes = mine.filter((g) => g.a <= za + 0.01 && g.b >= zb - 0.01); const L = za - zb;
      const poly = rect(0, 0, L, wallH), hs = holes.filter((g) => g.y0 > 0).map((g) => (s < 0 ? rect(za - g.a, g.y0, za - g.b, g.y1, g.r) : rect(g.b - zb, g.y0, g.a - zb, g.y1, g.r)));
      let out: [number, number][] = poly; const por = holes.filter((g) => g.y0 === 0); if (por.length) { out = [[0, 0]]; for (const g of por) { const [p, q] = s < 0 ? [za - g.a, za - g.b] : [g.b - zb, g.a - zb]; out.push([p, 0], [p, g.y1], [q, g.y1], [q, 0]); } out.push([L, 0], [L, wallH], [0, wallH]); }
      if (s < 0) b.flat([X, F, za], [0, 0, -1], [0, 1, 0], 'wall', out, hs); else b.flat([X, F, zb], [0, 0, 1], [0, 1, 0], 'wall', out, hs);
    }
    const q = (a: V3, u: V3, v: V3, m: string) => (s < 0 ? b.quad(a, u, v, m) : b.quad([a[0] + u[0], a[1] + u[1], a[2] + u[2]], [-u[0], -u[1], -u[2]], v, m));
    // sloping upper panel and ceiling edge
    for (const [za, zb] of [[z0, 23.9], [23.9, 6.8], [6.8, z1]]) { q([X, F + wallH, za], [0, 0, zb - za], [-s * chX, h - wallH, 0], 'panel'); const xa = cx + s * (w - chX), xb = cx + s * 0.62; b.quad(s < 0 ? [xa, F + h, zb] : [xb, F + h, zb], [Math.abs(xb - xa), 0, 0], [0, 0, za - zb], 'wall');
      b.quad(s < 0 ? [xb, F + h, za] : [xb, F + h, zb], [0, 0, s < 0 ? zb - za : za - zb], [0, 0.42, 0], 'dark'); }
    // gutter with a light line at the edge of the walkway
    for (const [za, zb] of [[z0, 23.9], [23.9, 6.8], [6.8, z1]]) { const xa = cx + s * 1.36; b.quad([Math.min(X, xa), F - 0.02, za], [Math.abs(X - xa), 0, 0], [0, 0, zb - za], 'dark'); b.quad([xa - 0.022, F + 0.003, za], [0.044, 0, 0], [0, 0, zb - za], 'cyan'); }
    for (const g of mine) {
      const zm = (g.a + g.b) / 2, L = g.a - g.b, Y = F + (g.y0 + g.y1) / 2, HH = g.y1 - g.y0, xo = X + s * WT;
      // reveal through the thickness of the wall
      const path = rect(g.b, g.y0, g.a, g.y1, g.r); for (let i = 0; i < path.length; i++) { const p = path[i], n = path[(i + 1) % path.length]; if (g.y0 === 0 && p[1] < 0.01 && n[1] < 0.01) { b.quad([Math.min(X, xo), F, g.a], [WT, 0, 0], [0, 0, -L], 'deck'); continue; } const u: V3 = [0, n[1] - p[1], n[0] - p[0]]; if (Math.hypot(...u) < 1e-4) continue; if (s < 0) b.quad([xo, F + p[1], p[0]], u, [WT, 0, 0], 'dark'); else b.quad([X, F + p[1], p[0]], u, [WT, 0, 0], 'dark'); }
      // surround
      const t = g.kind === 'portal' ? 0.2 : 0.1, d = 0.09, xf = X - s * d / 2, m = g.kind === 'portal' ? 'white' : 'dark';
      if (!g.r) { b.rbox([xf, F + g.y1 + t / 2, zm], [d, t, L + 2 * t], 0.02, m); for (const z of [g.a + t / 2, g.b - t / 2]) b.rbox([xf, Y - (g.y0 ? 0 : 0.0), z], [d, HH, t], 0.02, m); if (g.y0) b.rbox([xf, F + g.y0 - t / 2, zm], [d, t, L + 2 * t], 0.02, m); }
      else { const pts = rect(g.b - 0.04, g.y0 - 0.04, g.a + 0.04, g.y1 + 0.04, g.r + 0.04).map(([z, y]) => new THREE.Vector3(X - s * 0.02, F + y, z)); b.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.02), 110, 0.055, 8, true), g.kind === 'sea' ? 'orange' : 'dark'); }
      if (g.kind === 'portal') { b.quad(s < 0 ? [X + 0.092, F + g.y1 + 0.085, g.a] : [X - 0.092, F + g.y1 + 0.085, g.b], [0, 0, s < 0 ? -L : L], [0, 0.035, 0], 'amber'); for (const z of [g.a - 0.03, g.b + 0.03]) b.box([X + s * 0.2, F + 1.3, z], [0.05, 2.5, 0.012], 'cool'); }
      if (g.kind === 'glass' && !g.r) { // sliding door in the middle of the glass
        for (const z of [zm - 0.8, zm + 0.8, zm - 1.9, zm + 1.9]) b.box([X + s * 0.2, Y, z], [0.05, HH, 0.035], 'dark'); b.box([X + s * 0.2, F + 2.16, zm], [0.05, 0.05, L], 'dark'); b.box([X + s * LEAF.inset, F + 2.17, zm], [0.07, 0.07, 3.3], 'metal'); b.box([X + s * LEAF.inset, F + 0.19, zm], [0.07, 0.02, 3.3], 'metal');
        const n = DOORS.findIndex((q) => q.s === g.s && q.a === g.a), lx = X + s * LEAF.inset, lh = LEAF.y1 - LEAF.y0, ly = F + (LEAF.y0 + LEAF.y1) / 2;
        for (const d of [-1, 1]) { b.tag = `${n}${d < 0 ? 'a' : 'b'}`; const c = zm + (d * LEAF.w) / 2;
          for (const k of [0.028, LEAF.w - 0.028]) b.rbox([lx, ly, zm + d * k], [0.05, lh, 0.054], 0.008, 'dark'); b.rbox([lx, F + LEAF.y1 - 0.045, c], [0.05, 0.09, LEAF.w], 0.008, 'dark'); b.rbox([lx, F + LEAF.y0 + 0.13, c], [0.05, 0.26, LEAF.w], 0.008, 'dark'); b.rbox([lx, F + LEAF.y0 + 0.13, c], [0.062, 0.18, LEAF.w - 0.12], 0.008, 'metal');
          for (const e of [-1, 1]) { b.cyl([lx + e * 0.065, F + 0.86, zm + d * 0.115], [lx + e * 0.065, F + 1.46, zm + d * 0.115], 0.014, 'metal', 12); for (const y of [0.92, 1.4]) b.cyl([lx, F + y, zm + d * 0.115], [lx + e * 0.065, F + y, zm + d * 0.115], 0.01, 'metal', 8); } }
        b.tag = ''; }
    }
    // skirting, handrail and service pipes where there is wall to put them on
    const solids: [number, number][] = []; let z = z0; for (const g of [...mine].sort((p, q2) => q2.a - p.a)) { solids.push([z, g.a + 0.14]); z = g.b - 0.14; } solids.push([z, z1]);
    for (const [a, c] of solids) if (a - c > 0.25) { b.box([X - s * 0.03, F + 0.1, (a + c) / 2], [0.06, 0.2, a - c], 'dark', s < 0 ? 'x' : 'X'); if (a - c > 1) { b.cyl([X - s * 0.1, F + 1.02, a - 0.12], [X - s * 0.1, F + 1.02, c + 0.12], 0.02, 'metal', 10); for (let k = a - 0.3; k > c + 0.2; k -= 1.1) b.cyl([X, F + 1.02, k], [X - s * 0.1, F + 1.02, k], 0.012, 'metal', 8); } }
    for (const g of mine) if (g.y0 > 0) b.box([X - s * 0.03, F + 0.06, (g.a + g.b) / 2], [0.06, 0.12, g.a - g.b], 'dark', s < 0 ? 'x' : 'X');
    // wall hardware on the plain lengths
    const gear = (k: number, kind: number) => { const x = X - s * 0.05; if (kind === 0) { b.rbox([x, F + 1.55, k], [0.1, 0.62, 0.44], 0.02, 'white'); b.quad(s < 0 ? [X + 0.102, F + 1.5, k + 0.15] : [X - 0.102, F + 1.5, k - 0.15], [0, 0, s < 0 ? -0.3 : 0.3], [0, 0.24, 0], 'screen'); b.rbox([x - s * 0.04, F + 1.35, k], [0.06, 0.06, 0.3], 0.01, 'dark'); } if (kind === 1) { b.cyl([X - s * 0.13, F + 0.35, k], [X - s * 0.13, F + 0.95, k], 0.09, 'orange', 22); b.cyl([X - s * 0.13, F + 0.95, k], [X - s * 0.13, F + 1.05, k], 0.04, 'metal', 14); b.box([X - s * 0.06, F + 0.75, k], [0.12, 0.05, 0.22], 'dark'); } if (kind === 2) { b.rbox([x, F + 1.9, k], [0.12, 0.3, 0.7], 0.02, 'dark'); for (let i = 0; i < 5; i++) b.cyl([X - s * 0.06, F + 1.76, k - 0.26 + i * 0.13], [X - s * 0.06, F + 1.2, k - 0.26 + i * 0.13], 0.018, i % 2 ? 'rubber' : 'orange', 8); b.rbox([x, F + 1.1, k], [0.1, 0.2, 0.7], 0.02, 'dark'); } };
    if (s < 0) { gear(36.4, 0); gear(25.6, 2); gear(24.2, 1); gear(7.0, 0); } else { gear(36.2, 2); gear(25.2, 0); gear(23, 1); gear(10.4, 2); gear(13.6, 0); gear(8.2, 1); }
  }
  for (const [za, zb] of [[z0, 23.9], [23.9, 6.8], [6.8, z1]]) { b.quad([cx - 1.36, F, za], [2.72, 0, 0], [0, 0, zb - za], 'deck'); b.quad([cx - 0.62, F + h + 0.42, zb], [1.24, 0, 0], [0, 0, za - zb], 'dark'); }
  b.quad([cx - w, F, z0], [0, 0, 0.001], [0, 0.001, 0], 'dark'); b.flat([cx + w, F, z0], [-1, 0, 0], [0, 1, 0], 'wall', [[0, 0], [2 * w, 0], [2 * w, wallH], [2 * w - chX, h], [w + 0.62, h], [w + 0.62, h + 0.42], [w - 0.62, h + 0.42], [w - 0.62, h], [chX, h], [0, wallH]]);
  // pipes and trays overhead
  for (const [x, r, m] of [[-0.42, 0.07, 'metal'], [-0.22, 0.045, 'orange'], [-0.08, 0.045, 'metal'], [0.4, 0.06, 'white']] as const) b.cyl([cx + x, F + h + 0.22, z0], [cx + x, F + h + 0.22, z1], r, m, 14);
  b.box([cx + 0.18, F + h + 0.2, (z0 + z1) / 2], [0.2, 0.05, z0 - z1], 'dark'); for (let i = 0; i < 4; i++) b.cyl([cx + 0.11 + i * 0.045, F + h + 0.175, z0], [cx + 0.11 + i * 0.045, F + h + 0.175, z1], 0.016, 'rubber', 6);
  // ribs, every other one carrying light
  let ri = 0; for (let z = 37.2; z > z1 + 0.2; z -= 1.9, ri++) {
    const lit = ri % 2 === 0; b.rbox([cx, F + h - 0.05, z], [1.5 * 2 * (w - chX) / 2.36, 0.11, 0.2], 0.02, 'dark'); 
    for (const s of [-1, 1] as const) { const a = Math.atan2(h - wallH, chX), Lc = Math.hypot(chX, h - wallH); b.rbox([cx + s * (w - chX / 2) - s * 0.03, F + (h + wallH) / 2 - 0.045, z], [Lc + 0.06, 0.11, 0.2], 0.02, 'dark', [0, 0, -s * a]);
      const blocked = GAPS.some((g) => g.s === s && z < g.a + 0.25 && z > g.b - 0.25); if (!blocked) { b.rbox([cx + s * (w - 0.05), F + wallH / 2, z], [0.1, wallH, 0.2], 0.02, 'dark'); if (lit) b.box([cx + s * (w - 0.103), F + wallH / 2 + 0.05, z], [0.012, wallH - 0.35, 0.026], 'cool', s < 0 ? 'x' : 'X'); }
      if (lit) { const n = new THREE.Matrix4().makeRotationZ(-s * a).setPosition(cx + s * (w - chX / 2) - s * 0.068, F + (h + wallH) / 2 - 0.1, z); b.geo(new THREE.BoxGeometry(Lc - 0.06, 0.012, 0.026), 'cool', n); } }
    if (lit) b.box([cx, F + h - 0.11, z], [2.2, 0.012, 0.026], 'cool', 'Y');
    // long lamps between the ribs
    for (const s of [-1, 1]) { const a = Math.atan2(h - wallH, chX); const n = new THREE.Matrix4().makeRotationZ(-s * a).setPosition(cx + s * (w - chX / 2) - s * 0.012, F + (h + wallH) / 2 - 0.016, z - 0.95); if (z - 0.95 > z1 + 0.2) b.geo(new THREE.BoxGeometry(0.1, 0.02, 1.5), 'cool', n); }
  }

  /* ---------- a plain room beside the passage ---------- */
  const room = (zone: Zone, xa: number, xb: number, za: number, zb: number, H: number, o: { ceil?: string; floor?: string; far?: [number, number][][]; farMat?: string; endA?: [number, number][][]; endB?: [number, number][][] } = {}) => {
    b.zone = zone; const s = xa < cx ? -1 : 1, xi = cx + s * (w + WT), xo = s < 0 ? xa : xb, L = za - zb, D = Math.abs(xo - xi);
    b.quad([Math.min(xi, xo), F, za], [D, 0, 0], [0, 0, -L], o.floor ?? 'deck'); b.quad([Math.min(xi, xo), F + H, zb], [D, 0, 0], [0, 0, L], o.ceil ?? 'panel');
    const mine = GAPS.filter((g) => g.s === s && g.a <= za + 0.1 && g.b >= zb - 0.1); let out = rect(0, 0, L, H); const por = mine.filter((g) => g.y0 === 0); const loc = (g: Gap): [number, number] => (s < 0 ? [g.b - zb, g.a - zb] : [za - g.a, za - g.b]);
    if (por.length) { const [p, q] = loc(por[0]); out = [[0, 0], [p, 0], [p, por[0].y1], [q, por[0].y1], [q, 0], [L, 0], [L, H], [0, H]]; }
    const hs = mine.filter((g) => g.y0 > 0).map((g) => { const [p, q] = loc(g); return rect(p, g.y0, q, g.y1, g.r); });
    if (s < 0) b.flat([xi, F, zb], [0, 0, 1], [0, 1, 0], 'wall', out, hs); else b.flat([xi, F, za], [0, 0, -1], [0, 1, 0], 'wall', out, hs);
    if (s < 0) b.flat([xo, F, za], [0, 0, -1], [0, 1, 0], o.farMat ?? 'wall', rect(0, 0, L, H), o.far); else b.flat([xo, F, zb], [0, 0, 1], [0, 1, 0], o.farMat ?? 'wall', rect(0, 0, L, H), o.far);
    b.flat([Math.max(xi, xo), F, za], [-1, 0, 0], [0, 1, 0], 'wall', rect(0, 0, D, H), o.endA); b.flat([Math.min(xi, xo), F, zb], [1, 0, 0], [0, 1, 0], 'wall', rect(0, 0, D, H), o.endB);
    for (const z of [za - 0.04, zb + 0.04]) b.box([(xi + xo) / 2, F + 0.08, z], [D, 0.16, 0.08], 'dark'); b.box([xo - s * 0.04, F + 0.08, (za + zb) / 2], [0.08, 0.16, L], 'dark');
  };
  const lamp = (x: number, y: number, z: number, lx: number, lz: number, m = 'cool') => { b.box([x, y, z], [lx + 0.08, 0.07, lz + 0.08], 'dark', 'Y'); b.quad([x - lx / 2, y - 0.037, z - lz / 2], [lx, 0, 0], [0, 0, lz], m); };

  /* drawing office: a light table in the middle, sheets on the wall */
  room('draw', -4, 2, 34, 27, 2.9); for (const x of [-2.8, -0.6]) lamp(x, F + 2.82, 30.5, 0.14, 5.2);
  b.rbox([-1.2, F + 0.45, 30.5], [1.5, 0.9, 2.6], 0.06, 'white'); b.rbox([-1.2, F + 0.93, 30.5], [1.8, 0.08, 3.0], 0.03, 'dark'); b.quad([-2.0, F + 0.972, 31.9], [1.6, 0, 0], [0, 0, -2.8], 'screen'); b.box([-1.2, F + 0.06, 30.5], [1.56, 0.12, 2.66], 'dark');
  for (const z of [28.4, 30.5, 32.6]) b.quad([-3.97, F + 0.95, z + 0.9], [0, 0, -1.8], [0, 1.25, 0], 'screen'); for (const z of [28.4, 30.5, 32.6]) b.box([-3.985, F + 1.575, z], [0.02, 1.33, 1.88], 'dark', 'x');
  for (const [x, z] of [[0.2, 29.6], [0.2, 31.4]] as const) { b.cyl([x, F, z], [x, F + 0.62, z], 0.03, 'metal', 10); b.cyl([x, F + 0.62, z], [x, F + 0.68, z], 0.18, 'orange', 26); b.cyl([x, F, z], [x, F + 0.025, z], 0.2, 'dark', 26); }
  /* crew room: scan platforms */
  room('crew', 6, 12, 34, 27, 2.9); for (const x of [7.6, 9.4]) lamp(x, F + 2.82, 30.5, 0.1, 5.4);
  for (const z of [28.5, 30.5, 32.5]) for (const x of [8.2, 10.4]) { b.cyl([x, F, z], [x, F + 0.16, z], 0.62, 'white', 44); b.cyl([x, F + 0.16, z], [x, F + 0.2, z], 0.56, 'dark', 44); b.ring([x, F + 0.2, z], [0, 1, 0], 0.5, 0.014, 'cyan', 52); b.cyl([x, F + 2.6, z], [x, F + 2.9, z], 0.5, 'dark', 40); b.ring([x, F + 2.6, z], [0, 1, 0], 0.42, 0.014, 'cyan', 52); }
  for (const z of [28, 29.6, 31.4, 33]) { b.rbox([11.8, F + 1.05, z], [0.4, 2.1, 0.8], 0.03, z < 30 ? 'white' : 'navy'); b.box([11.59, F + 1.2, z + 0.28], [0.02, 0.3, 0.02], 'metal'); }
  /* log room: racks of data cores and a desk */
  room('log', 6, 11, 22, 13, 2.9); lamp(7.9, F + 2.82, 17.5, 0.14, 6.6, 'warm');
  for (const z of [20.9, 18.9, 16.9, 14.9]) { b.rbox([10.4, F + 1.2, z], [0.8, 2.4, 1.6], 0.03, 'dark'); for (let j = 0; j < 8; j++) { b.box([9.985, F + 0.28 + j * 0.28, z], [0.03, 0.012, 1.46], 'metal'); for (let i = 0; i < 9; i++) if ((i * 7 + j * 5 + Math.round(z)) % 4) b.box([9.985, F + 0.4 + j * 0.28, z - 0.64 + i * 0.16], [0.03, 0.17, 0.11], (i * 3 + j) % 5 ? 'panel' : 'white', 'X'); for (let i = 0; i < 9; i += 2) b.box([9.965, F + 0.46 + j * 0.28, z - 0.64 + i * 0.16], [0.014, 0.012, 0.03], (i + j) % 7 ? 'cyan' : 'amber'); } }
  b.rbox([7.9, F + 0.74, 17.4], [0.9, 0.05, 2.6], 0.02, 'white'); for (const z of [16.3, 18.5]) b.rbox([7.9, F + 0.36, z], [0.7, 0.72, 0.06], 0.02, 'dark'); for (const z of [17, 17.9]) { b.rbox([8.1, F + 1.06, z], [0.04, 0.44, 0.74], 0.015, 'dark'); b.quad([8.075, F + 0.87, z - 0.35], [0, 0, 0.7], [0, 0.39, 0], 'screen'); b.cyl([8.12, F + 0.76, z], [8.12, F + 0.9, z], 0.02, 'metal', 8); }

  /* ---------- workshop ---------- */
  const SX = -11, SH = 5.6; room('shop', SX, 2, 23, 7.4, SH, { far: [19.2, 15, 10.8].map((z) => disc(23 - z, 2.75, 1.5)), ceil: 'dark' });
  for (const z of [19.2, 15, 10.8]) { for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.28318, c = ((i + 1) / 44) * 6.28318; b.quad([SX - 0.5, F + 2.75 + Math.sin(a) * 1.5, z + Math.cos(a) * 1.5], [0, (Math.sin(c) - Math.sin(a)) * 1.5, (Math.cos(c) - Math.cos(a)) * 1.5], [0.5, 0, 0], 'dark'); } b.ring([SX + 0.05, F + 2.75, z], [1, 0, 0], 1.6, 0.13, 'white', 72); b.ring([SX + 0.12, F + 2.75, z], [1, 0, 0], 1.48, 0.03, 'orange', 72); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; b.cyl([SX + 0.12, F + 2.75 + Math.sin(a) * 1.64, z + Math.cos(a) * 1.64], [SX + 0.2, F + 2.75 + Math.sin(a) * 1.64, z + Math.cos(a) * 1.64], 0.035, 'metal', 6); } }
  // ceiling structure: beams, crane rails, lamps, ducts
  for (const z of [21.4, 17.2, 13, 8.8]) { b.box([-4.65, F + SH - 0.04, z], [12.7, 0.05, 0.3], 'panel', 'Y'); b.box([-4.65, F + SH - 0.22, z], [12.7, 0.34, 0.06], 'panel', 'yY'); b.box([-4.65, F + SH - 0.4, z], [12.7, 0.05, 0.3], 'panel'); for (const x of [SX + 0.12, 1.58]) b.box([x, F + SH / 2, z], [0.24, SH, 0.34], 'dark'); }
  for (const x of [-9.6, -6.4, -2.8, 0.6]) { lamp(x, F + SH - 0.55, 19.3, 0.34, 2.9); lamp(x, F + SH - 0.55, 10.9, 0.34, 2.9); } for (const x of [-9.6, 0.6]) lamp(x, F + SH - 0.55, 15.1, 0.34, 2.9);
  b.cyl([-8.2, F + SH - 0.75, 23], [-8.2, F + SH - 0.75, 7.4], 0.26, 'metal', 28); for (let z = 22; z > 8; z -= 1.6) b.ring([-8.2, F + SH - 0.75, z], [0, 0, 1], 0.27, 0.018, 'dark', 32); for (const [x, r, m] of [[-10.4, 0.08, 'orange'], [-10.15, 0.06, 'metal'], [-9.95, 0.06, 'metal']] as const) b.cyl([x, F + SH - 0.7, 23], [x, F + SH - 0.7, 7.4], r, m, 14);
  for (const x of [BAY.x - 1.24, BAY.x + 1.24]) { b.box([x, F + 4.74, 15.2], [0.16, 0.05, 15.4], 'orange'); b.box([x, F + 4.62, 15.2], [0.05, 0.2, 15.4], 'orange', 'yY'); b.box([x, F + 4.5, 15.2], [0.16, 0.05, 15.4], 'orange'); for (const z of [21.4, 17.2, 13, 8.8]) b.box([x, F + 4.98, z], [0.08, 0.44, 0.12], 'dark', 'yY'); }
  // assembly plinth: a low round stage with services under its edge
  b.cyl([BAY.x, F, BAY.z], [BAY.x, F + 0.14, BAY.z], 3.1, 'panel', 96); b.cyl([BAY.x, F + 0.14, BAY.z], [BAY.x, F + 0.16, BAY.z], 2.98, 'dark', 96); b.ring([BAY.x, F + 0.15, BAY.z], [0, 1, 0], 3.06, 0.012, 'cyan', 120); b.ring([BAY.x, F + 0.164, BAY.z], [0, 1, 0], 2.3, 0.008, 'cyan', 120);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; b.box([BAY.x + Math.cos(a) * 2.66, F + 0.165, BAY.z + Math.sin(a) * 2.66], [0.05, 0.008, 0.05], i % 6 ? 'panel' : 'amber'); }
  for (const z of [-0.85, 0.8]) { b.rbox([BAY.x, F + 0.22, BAY.z - z], [1.2, 0.12, 0.26], 0.03, 'dark'); b.rbox([BAY.x, F + 0.66, BAY.z - z], [0.18, 0.84, 0.14], 0.03, 'metal'); b.cyl([BAY.x - 0.36, F + 0.28, BAY.z - z], [BAY.x - 0.04, F + 0.86, BAY.z - z], 0.028, 'metal', 12); b.cyl([BAY.x + 0.36, F + 0.28, BAY.z - z], [BAY.x + 0.04, F + 0.86, BAY.z - z], 0.028, 'metal', 12); }
  b.hose([[BAY.x - 0.5, F + 0.25, 15.6], [BAY.x - 1.5, F + 0.19, 16.4], [BAY.x - 2.8, F + 0.17, 16.6], [BAY.x - 3.6, F + 0.04, 17.1], [-9.6, F + 0.04, 17.6]], 0.035, 'orange', 40); b.hose([[BAY.x - 0.5, F + 0.25, 14.4], [BAY.x - 1.6, F + 0.19, 14.2], [BAY.x - 3.4, F + 0.05, 13.4], [-9.8, F + 0.04, 13.2]], 0.028, 'rubber', 40);
  // benches and cabinets under the portholes
  const bench = (x: number, z: number, ry: number, L: number, seed: number) => b.in(x, F, z, ry, () => { // long side along local x, front at +z
    b.rbox([0, 0.92, 0], [L, 0.06, 0.8], 0.015, 'metal'); b.box([0, 0.07, 0], [L - 0.1, 0.14, 0.6], 'dark'); const n = Math.round(L / 0.62); for (let i = 0; i < n; i++) { const cxl = -L / 2 + ((i + 0.5) * L) / n, wd = L / n - 0.02; b.rbox([cxl, 0.52, 0], [wd, 0.74, 0.7], 0.012, (i + seed) % 4 === 1 ? 'navy' : 'white'); for (const y of (i + seed) % 3 ? [0.8] : [0.8, 0.58, 0.36]) b.box([cxl, y, 0.362], [wd * 0.5, 0.018, 0.02], 'dark'); }
    b.box([0, 1.36, -0.38], [L, 0.82, 0.03], 'panel'); for (let i = 0; i < L * 2.2; i++) { const xx = -L / 2 + 0.25 + i * 0.44, k = (i + seed) % 4; if (k === 0) { b.cyl([xx, 1.2, -0.33], [xx, 1.6, -0.33], 0.014, 'metal', 8); b.rbox([xx, 1.64, -0.33], [0.08, 0.06, 0.03], 0.01, 'metal'); } if (k === 1) { b.rbox([xx, 1.5, -0.32], [0.14, 0.2, 0.07], 0.02, 'orange'); b.rbox([xx, 1.36, -0.32], [0.05, 0.14, 0.05], 0.015, 'dark'); } if (k === 2) b.ring([xx, 1.5, -0.33], [0, 0, 1], 0.1, 0.02, 'rubber', 26); if (k === 3) { for (const q of [0, 0.07, 0.14]) b.cyl([xx - 0.07 + q, 1.3, -0.33], [xx - 0.07 + q, 1.48 + q * 0.7, -0.33], 0.012, 'metal', 8); } } });
  bench(SX + 0.55, 17.1, Math.PI / 2, 3.0, 0); bench(SX + 0.55, 12.9, Math.PI / 2, 3.0, 2); bench(-7.2, 22.5, Math.PI, 5.4, 1); bench(-7.2, 7.9, 0, 5.4, 3);
  // things on the benches: a hull ring, a thruster duct, test sets
  b.ring([SX + 0.6, F + 1.22, 17.7], [0, 0, 1], 0.24, 0.028, 'metal', 44); b.ring([SX + 0.6, F + 1.22, 17.5], [0, 0, 1], 0.24, 0.028, 'metal', 44); b.geo(new THREE.CylinderGeometry(0.17, 0.19, 0.26, 36, 1, true), 'dark', new THREE.Matrix4().setPosition(SX + 0.6, F + 1.08, 16.6)); b.ring([SX + 0.6, F + 1.21, 16.6], [0, 1, 0], 0.175, 0.016, 'orange', 40);
  for (const [z, m] of [[13.8, 'orange'], [12.2, 'white']] as const) { b.rbox([SX + 0.5, F + 1.12, z], [0.4, 0.34, 0.52], 0.03, m); b.quad([SX + 0.702, F + 1.1, z + 0.18], [0, 0, -0.24], [0, 0.14, 0], 'screen'); for (const y of [1.04, 1.12, 1.2]) b.cyl([SX + 0.7, F + y, z - 0.16], [SX + 0.73, F + y, z - 0.16], 0.02, 'dark', 12); }
  // wall displays at both ends, a parts rack, a printer cabinet
  for (const [z, d] of [[22.97, -1], [7.43, 1]] as const) { const x0 = -7.2; b.rbox([x0, F + 3.1, z + d * 0.03], [4.3, 1.9, 0.08], 0.03, 'dark'); if (d < 0) b.quad([x0 + 2.05, F + 2.25, z - 0.072], [-4.1, 0, 0], [0, 1.7, 0], 'screen'); else b.quad([x0 - 2.05, F + 2.25, z + 0.072], [4.1, 0, 0], [0, 1.7, 0], 'screen'); }
  for (const [z, d] of [[22.4, -1], [8, 1]] as const) { const x0 = -1.6; for (const x of [-1.3, 0, 1.3]) for (const k of [-0.3, 0.3]) b.box([x0 + x, F + 1.2, z + k], [0.05, 2.4, 0.05], 'metal'); for (const y of [0.3, 0.95, 1.6, 2.25]) b.box([x0, F + y, z], [2.7, 0.035, 0.66], 'panel'); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = x0 - 0.98 + i * 0.65, y = F + [0.32, 0.97, 1.62, 2.27][j], k = (i * 5 + j * 3 + (d > 0 ? 1 : 0)) % 5; if (k < 2) b.rbox([x, y + 0.17, z], [0.5, 0.32, 0.46], 0.02, k ? 'navy' : 'white'); if (k === 2) b.rbox([x, y + 0.13, z], [0.46, 0.24, 0.4], 0.02, 'orange'); if (k === 3) { b.cyl([x, y, z], [x, y + 0.3, z], 0.16, 'dark', 26); b.ring([x, y + 0.3, z], [0, 1, 0], 0.16, 0.014, 'orange', 30); } } }

  // tool trolleys, gas bottles, a hoist, floor markings
  for (const [x, z, ry] of [[-8.3, 18.5, 0.5], [-8.1, 11.3, -0.35]] as const) b.in(x, F, z, ry, () => { b.rbox([0, 0.5, 0], [0.5, 0.72, 0.86], 0.03, 'orange'); for (const y of [0.3, 0.44, 0.58, 0.74]) { b.box([0.255, y, 0], [0.012, 0.11, 0.78], 'dark', 'x'); b.box([0.268, y + 0.03, 0], [0.016, 0.014, 0.5], 'metal', 'x'); } b.rbox([0, 0.885, 0], [0.56, 0.05, 0.92], 0.02, 'dark'); for (const q of [-0.32, 0.32]) for (const k of [-0.18, 0.18]) b.cyl([k, 0.07, q - 0.02], [k, 0.07, q + 0.02], 0.065, 'rubber', 18); b.cyl([-0.3, 0.8, -0.36], [-0.3, 0.8, 0.36], 0.016, 'metal', 10); b.rbox([0.05, 0.96, -0.2], [0.2, 0.1, 0.3], 0.02, 'navy'); b.cyl([0.05, 0.91, 0.2], [0.05, 1.06, 0.2], 0.05, 'metal', 20); b.cyl([-0.1, 0.94, 0.05], [0.16, 0.94, 0.12], 0.014, 'metal', 8); });
  for (const [z, m] of [[21.9, 'white'], [21.6, 'orange'], [21.3, 'white']] as const) { b.cyl([SX + 0.34, F + 0.05, z], [SX + 0.34, F + 1.36, z], 0.115, m, 26); b.geo(new THREE.SphereGeometry(0.115, 24, 10, 0, 6.2832, 0, 1.5708), m, new THREE.Matrix4().setPosition(SX + 0.34, F + 1.36, z)); b.cyl([SX + 0.34, F + 1.45, z], [SX + 0.34, F + 1.56, z], 0.035, 'metal', 12); } b.box([SX + 0.3, F + 0.95, 21.6], [0.3, 0.05, 1.0], 'dark');
  for (const z of [17.2, 13]) { b.rbox([-9.4, F + SH - 0.56, z], [0.4, 0.26, 0.22], 0.03, 'orange'); b.cyl([-9.4, F + 3.6, z], [-9.4, F + SH - 0.6, z], 0.012, 'metal', 8); b.rbox([-9.4, F + 3.5, z], [0.1, 0.18, 0.06], 0.02, 'orange'); b.ring([-9.4, F + 3.34, z], [1, 0, 0], 0.06, 0.014, 'metal', 20); }
  for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.2832; b.in(BAY.x + Math.cos(a) * 3.5, F + 0.003, BAY.z + Math.sin(a) * 3.5, -a, () => b.quad([-0.05, 0, 0.22], [0.1, 0, 0], [0, 0, -0.44], i % 2 ? 'orange' : 'white')); }

  /* ---------- control room ---------- */
  const CX = 14.5, CH = 4.1; room('ctrl', 6, CX, 6.6, -6.6, CH, { far: [rect(1.1, 0.75, 12.1, 3.55, 0.7)], ceil: 'dark' });
  { const pts = rect(-5.5, 0.75, 5.5, 3.55, 0.7); for (let i = 0; i < pts.length; i++) { const p = pts[i], n = pts[(i + 1) % pts.length], u: V3 = [0, n[1] - p[1], n[0] - p[0]]; if (Math.hypot(...u) < 1e-4) continue; b.quad([CX, F + p[1], p[0]], u, [0.5, 0, 0], 'dark'); } b.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rect(-5.6, 0.65, 5.6, 3.65, 0.8).map(([z, y]) => new THREE.Vector3(CX - 0.02, F + y, z)), true, 'catmullrom', 0.02), 160, 0.11, 10, true), 'white'); for (const z of [-1.9, 1.9]) b.rbox([CX + 0.25, F + 2.15, z], [0.3, 2.9, 0.16], 0.04, 'dark'); }
  for (const x of [7.6, 10.2]) { lamp(x, F + CH - 0.12, 0, 0.16, 11.5); } for (const z of [-4.4, 0, 4.4]) b.box([10.4, F + CH - 0.16, z], [8.2, 0.3, 0.2], 'panel', 'Y');
  // the console: three desks in a shallow arc with slanted screens
  for (const [z, ry] of [[0, 0], [3.05, 0.34], [-3.05, -0.34]] as const) b.in(z ? 12.55 : 12.95, F, z, -Math.PI / 2 - ry, () => { // front (operator side) at +z local
    b.rbox([0, 0.4, -0.12], [2.7, 0.8, 0.5], 0.04, 'white'); b.box([0, 0.05, -0.1], [2.5, 0.1, 0.4], 'dark'); b.rbox([0, 0.8, 0.1], [2.86, 0.06, 0.95], 0.025, 'dark'); b.geo(new THREE.BoxGeometry(2.7, 0.04, 0.46), 'panel', new THREE.Matrix4().makeRotationX(0.3).setPosition(0, 0.86, 0.02)); b.box([0, 0.72, 0.585], [2.7, 0.02, 0.012], 'amber');
    for (const x of [-0.92, 0, 0.92]) { const m = new THREE.Matrix4().makeRotationX(-0.32).setPosition(x, 1.07, -0.3); b.geo(new RoundedBoxGeometry(0.86, 0.46, 0.04, 2, 0.015), 'dark', m); const q = new THREE.PlaneGeometry(0.82, 0.42); b.geo(q, 'screen', m.clone().multiply(new THREE.Matrix4().setPosition(0, 0, 0.022))); b.cyl([x, 0.82, -0.3], [x, 0.98, -0.32], 0.025, 'metal', 10); }
    for (let i = 0; i < 18; i++) b.geo(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 10), i % 5 ? 'white' : 'amber', new THREE.Matrix4().makeRotationX(0.3).setPosition(-1.15 + (i % 9) * 0.285, 0.872 - Math.floor(i / 9) * 0.032, 0.1 + Math.floor(i / 9) * 0.1)); });
  for (const z of [-1.3, 1.3]) { const x = 11.35; b.cyl([x, F + 0.06, z], [x, F + 0.42, z], 0.035, 'metal', 12); for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.cyl([x, F + 0.08, z], [x + Math.cos(a) * 0.28, F + 0.04, z + Math.sin(a) * 0.28], 0.018, 'dark', 8); } b.rbox([x, F + 0.47, z], [0.5, 0.09, 0.5], 0.04, 'navy'); b.rbox([x - 0.24, F + 0.86, z], [0.08, 0.66, 0.46], 0.035, 'navy', [0, 0, 0.12]); for (const k of [-0.27, 0.27]) b.rbox([x + 0.02, F + 0.68, z + k], [0.3, 0.03, 0.05], 0.012, 'dark'); }
  for (const [z, d] of [[6.57, -1], [-6.57, 1]] as const) { b.rbox([10.2, F + 2.0, z + d * 0.04], [5.6, 1.9, 0.08], 0.03, 'dark'); for (let i = 0; i < 3; i++) { const x = 8.36 + i * 1.84; if (d < 0) b.quad([x + 0.86, F + 1.12, z - 0.085], [-1.72, 0, 0], [0, 1.76, 0], 'screen'); else b.quad([x - 0.86, F + 1.12, z + 0.085], [1.72, 0, 0], [0, 1.76, 0], 'screen'); } b.rbox([10.2, F + 0.5, z + d * 0.3], [5.6, 0.9, 0.5], 0.03, 'white'); }

  /* ---------- the viewing deck at the end ---------- */
  b.zone = 'deck'; const DX0 = -5, DX1 = 13, DZ0 = z1, DZ1 = -18, DH = 6.2, WW = rect(1.0, 0.22, 17.0, 5.45, 1.3);
  b.quad([DX0, F, DZ0], [DX1 - DX0, 0, 0], [0, 0, DZ1 - DZ0], 'deck'); b.quad([DX0, F + DH, DZ1], [DX1 - DX0, 0, 0], [0, 0, DZ0 - DZ1], 'dark');
  b.flat([DX0, F, DZ1], [1, 0, 0], [0, 1, 0], 'wall', rect(0, 0, 18, DH), [WW]); b.flat([DX1, F, DZ0], [-1, 0, 0], [0, 1, 0], 'wall', [[0, 0], [9 - w, 0], [9 - w, wallH], [9 - w + chX, h], [9 + w - chX, h], [9 + w, wallH], [9 + w, 0], [18, 0], [18, DH], [0, DH]]);
  b.quad([DX0, F, DZ0], [0, 0, DZ1 - DZ0], [0, DH, 0], 'wall'); b.quad([DX1, F, DZ1], [0, 0, DZ0 - DZ1], [0, DH, 0], 'wall');
  for (let i = 0; i < WW.length; i++) { const p = WW[i], n = WW[(i + 1) % WW.length], u: V3 = [n[0] - p[0], n[1] - p[1], 0]; if (Math.hypot(...u) < 1e-4) continue; b.quad([DX0 + p[0], F + p[1], DZ1 - 0.8], u, [0, 0, 0.8], 'dark'); }
  b.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rect(0.88, 0.14, 17.12, 5.57, 1.4).map(([x, y]) => new THREE.Vector3(DX0 + x, F + y, DZ1 + 0.04)), true, 'catmullrom', 0.02), 220, 0.16, 12, true), 'white'); b.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rect(0.62, 0.05, 17.38, 5.82, 1.6).map(([x, y]) => new THREE.Vector3(DX0 + x, F + y, DZ1 + 0.03)), true, 'catmullrom', 0.02), 220, 0.022, 8, true), 'amber');
  for (let i = 0; i < 4; i++) { const z = DZ0 - 1.4 - i * 2.4; for (const x of [DX0 + 0.14, DX1 - 0.14]) b.rbox([x, F + DH / 2, z], [0.28, DH, 0.42], 0.05, 'dark'); b.rbox([cx, F + DH - 0.16, z], [18, 0.32, 0.42], 0.05, 'dark'); b.box([cx, F + DH - 0.326, z], [15, 0.012, 0.05], 'cool', 'Y'); for (const [x, sk] of [[DX0 + 0.286, 'x'], [DX1 - 0.286, 'X']] as const) b.box([x, F + 2.9, z], [0.012, 4.6, 0.04], 'cool', sk); }
  for (const x of [-1.4, 9.4]) { b.rbox([x, F + 0.44, -12.6], [2.6, 0.1, 0.62], 0.04, 'navy'); for (const k of [-0.95, 0.95]) b.rbox([x + k, F + 0.2, -12.6], [0.08, 0.4, 0.5], 0.02, 'dark'); }
  for (const s of [-1, 1]) b.box([cx + s * 1.36, F + 0.004, -12.6], [0.044, 0.008, 9.2], 'cyan', 'y');

  b.pack();
  const out: { zone: Zone; tag: string; mat: string; map: boolean; geo: THREE.BufferGeometry }[] = [];
  b.groups.forEach((g) => {
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); q.setIndex(g.idx);
    if (g.map) { const l: number[] = []; for (let i = 0; i < g.lm.length; i += 3) { const c = b.charts[g.lm[i]].px; l.push((c[0] + g.lm[i + 1] * c[2]) / ATLAS, (c[1] + g.lm[i + 2] * c[3]) / ATLAS); } q.setAttribute('uv1', new THREE.Float32BufferAttribute(l, 2)); }
    out.push({ zone: g.zone, tag: g.tag, mat: g.mat, map: g.map, geo: q });
  });
  return { parts: out, charts: b.charts };
}

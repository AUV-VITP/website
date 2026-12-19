import * as THREE from 'three';

/* Handwriting for the vehicle: single-stroke letters, the order they are drawn in, and the marks they leave in the sand. */
type P = [number, number];
const arc = (x: number, y: number, rx: number, ry: number, a: number, b: number, n = 12): P[] => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]; });
/** unit cell, 1 wide and 1 high, y up */
const GLYPH: Record<string, P[][]> = {
  I: [[[0.5, 1], [0.5, 0]]], N: [[[0.05, 0], [0.05, 1], [0.95, 0], [0.95, 1]]], T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]], E: [[[0.92, 1], [0.08, 1], [0.08, 0], [0.92, 0]], [[0.08, 0.52], [0.78, 0.52]]],
  R: [[[0.08, 0], [0.08, 1], ...arc(0.58, 0.75, 0.34, 0.25, 90, -90), [0.08, 0.5]], [[0.5, 0.5], [0.95, 0]]], S: [[...arc(0.5, 0.75, 0.42, 0.25, 25, 270), ...arc(0.5, 0.25, 0.42, 0.25, 90, -155)]],
  D: [[[0.08, 0], [0.08, 1], ...arc(0.42, 0.5, 0.52, 0.5, 90, -90, 16), [0.08, 0]]], J: [[[0.8, 1], [0.8, 0.28], ...arc(0.46, 0.28, 0.34, 0.28, 0, -170)]], O: [[...arc(0.5, 0.5, 0.45, 0.5, 90, 450, 28)]],
  G: [[...arc(0.5, 0.5, 0.45, 0.5, 40, 320, 22), [0.92, 0.46], [0.58, 0.46]]], U: [[[0.08, 1], [0.08, 0.36], ...arc(0.5, 0.36, 0.42, 0.36, 180, 360), [0.92, 1]]], '?': [[...arc(0.48, 0.74, 0.36, 0.26, 165, -60), [0.5, 0.42], [0.5, 0.26]], [[0.5, 0.05], [0.5, 0.0]]],
};
export interface Script { pts: { x: number; z: number; t: number; down: boolean }[]; tex: THREE.DataTexture; w: number; h: number; cx: number; cz: number; at: (t: number, v: THREE.Vector3) => boolean }

/** lines of text, top line first. cw, ch: letter size on the ground in metres; seen from the +z side */
export function writeInSand(lines: string[], o: { cx: number; cz: number; cw: number; ch: number; gap: number; lead: number; pen: number }): Script {
  const raw: { x: number; z: number; down: boolean }[] = [], W = Math.max(...lines.map((l) => width(l))), H = lines.length * o.ch + (lines.length - 1) * o.lead;
  function adv(c: string) { return c === ' ' ? o.cw * 0.62 : c === 'I' ? o.cw * 0.42 + o.gap : o.cw + o.gap; } function width(l: string) { return [...l].reduce((s, c) => s + adv(c), 0) - o.gap; }
  lines.forEach((l, i) => { let x = o.cx - width(l) / 2; const z1 = o.cz - H / 2 + o.ch + i * (o.ch + o.lead); for (const c of l) { const off = c === 'I' ? -o.cw * 0.29 : 0; for (const s of GLYPH[c] ?? []) s.forEach(([u, v], k) => raw.push({ x: x + off + u * o.cw, z: z1 - v * o.ch, down: k > 0 })); x += adv(c); } });
  // time runs with distance; moving between strokes is quicker
  let T = 0; const pts = raw.map((p, i) => { if (i) T += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z) * (p.down ? 1 : 0.35); return { ...p, t: T }; }); pts.forEach((p) => (p.t /= T));
  const w = W + 3, h = H + 3, NX = 1536, NZ = Math.round((1536 * h) / w), data = new Uint16Array(NX * NZ * 2), D = new Float32Array(NX * NZ).fill(9), G = new Float32Array(NX * NZ), px = NX / w, R = Math.ceil(o.pen * 1.9 * px), x0 = o.cx - w / 2, z0 = o.cz - h / 2; const wob = (a: number) => Math.sin(a * 7.1) * 0.5 + Math.sin(a * 17.3 + 2) * 0.3 + Math.sin(a * 31.7 + 1) * 0.2;
  for (let i = 1; i < pts.length; i++) { if (!pts[i].down) continue; const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L * px * 0.5)); for (let k = 0; k <= n; k++) { const f = k / n, X = (a.x + (b.x - a.x) * f - x0) * px, Z = (a.z + (b.z - a.z) * f - z0) * px, t = a.t + (b.t - a.t) * f; for (let j = Math.max(0, Math.floor(Z - R)); j <= Math.min(NZ - 1, Z + R); j++) for (let q = Math.max(0, Math.floor(X - R)); q <= Math.min(NX - 1, X + R); q++) { const d = Math.hypot(q - X, j - Z) / px, id = j * NX + q; if (d < D[id]) { D[id] = d; G[id] = t; } } } }
  const half = THREE.DataUtils.toHalfFloat; for (let i = 0; i < NX * NZ; i++) { let v = 0; if (D[i] < 9) { const e = (D[i] / o.pen) * (1 + 0.12 * wob((i % NX) / 40 + ((i / NX) | 0) / 53)); v = e < 1 ? -(Math.cos((e * Math.PI) / 2) ** 0.8) : 0.75 * Math.sin(((Math.min(e, 1.7) - 1) / 0.7) * Math.PI); } data[i * 2] = half(v * 0.5 + 0.5); data[i * 2 + 1] = half(D[i] < 9 ? G[i] : 2); }
  const tex = new THREE.DataTexture(data, NX, NZ, THREE.RGFormat, THREE.HalfFloatType); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const at = (t: number, v: THREE.Vector3) => { let i = 1; while (i < pts.length - 1 && pts[i].t < t) i++; const a = pts[i - 1], b = pts[i], f = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1; v.set(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f); return b.down && t < 1 && t > 0; };
  return { pts, tex, w, h, cx: o.cx, cz: o.cz, at };
}

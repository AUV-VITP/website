import * as THREE from 'three';

/* Shared pieces for every scene in the lab.
   Each solid can carry a twin on layer 1: a flat fill plus ink lines. Pointing a camera at
   layer 1 therefore gives the same view as a blueprint, hidden lines removed. */
export const REAL = 0, PLAN = 1;
export const PLAN_BLUE = 0x0a4080;
const fill = new THREE.MeshBasicMaterial({ color: PLAN_BLUE, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, toneMapped: false, fog: false, side: THREE.DoubleSide });
export const ink = new THREE.LineBasicMaterial({ color: 0xdcefff, transparent: true, opacity: 0.92, toneMapped: false, fog: false });
export const inkSoft = new THREE.LineBasicMaterial({ color: 0x9cc9f2, transparent: true, opacity: 0.5, toneMapped: false, fog: false });

/** Back faces pushed out a constant number of pixels: an outline for smooth shapes. */
export const planPx = { value: new THREE.Vector2(1 / 1440, 1 / 810) };
const outline = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { px: planPx },
  vertexShader: 'uniform vec2 px; void main(){ vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); vec2 n=normalize((projectionMatrix*vec4(normalize(normalMatrix*normal),0.)).xy+1e-6); p.xy+=n*px*2.6*p.w; gl_Position=p; }',
  fragmentShader: 'void main(){ gl_FragColor=vec4(.5,.74,1.,1.); }' });

export function draft(mesh: THREE.Mesh, lines?: THREE.BufferGeometry | null, angle = 28) {
  const f = new THREE.Mesh(mesh.geometry, fill); f.layers.set(PLAN); f.userData.plan = true; mesh.add(f);
  const s = new THREE.Mesh(mesh.geometry, outline); s.layers.set(PLAN); s.userData.plan = true; mesh.add(s);
  const l = new THREE.LineSegments(lines ?? new THREE.EdgesGeometry(mesh.geometry, angle), lines ? inkSoft : ink); l.layers.set(PLAN); l.userData.plan = true; mesh.add(l);
  if (lines) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 40), ink); e.layers.set(PLAN); e.userData.plan = true; mesh.add(e); }
  return mesh;
}
export const solid = (g: THREE.BufferGeometry, m: THREE.Material, angle = 28) => draft(new THREE.Mesh(g, m), null, angle);

export type Station = [x: number, w: number, h: number, y?: number, n?: number];
/** Skin a hull through cross-sections, the way a ship's lines plan is faired. Angles in degrees, 0 = starboard, 90 = up. */
export function loft(st: Station[], o: { a0?: number; a1?: number; nx?: number; na?: number; grow?: number; from?: number; to?: number; rings?: number; strings?: number } = {}) {
  const { a0 = 0, a1 = 360, nx = 56, na = 72, grow = 0, from = st[0][0], to = st[st.length - 1][0], rings = 9, strings = 8 } = o;
  const closed = Math.abs(a1 - a0) >= 360;
  const at = (x: number) => {
    let i = 0; while (i < st.length - 2 && x > st[i + 1][0]) i++;
    const s = (k: number, c: 1 | 2 | 3 | 4) => (st[Math.min(Math.max(k, 0), st.length - 1)][c] ?? (c === 4 ? 2 : 0)) as number;
    const sx = (k: number) => st[Math.min(Math.max(k, 0), st.length - 1)][0];
    const h = sx(i + 1) - sx(i), t = (x - sx(i)) / h;
    return ([1, 2, 3, 4] as const).map((c) => {
      const d = (k: number) => (k <= 0 ? (s(1, c) - s(0, c)) / (sx(1) - sx(0)) : k >= st.length - 1 ? (s(k, c) - s(k - 1, c)) / (sx(k) - sx(k - 1)) : (s(k + 1, c) - s(k - 1, c)) / (sx(k + 1) - sx(k - 1)));
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * s(i, c) + (t3 - 2 * t2 + t) * h * d(i) + (3 * t2 - 2 * t3) * s(i + 1, c) + (t3 - t2) * h * d(i + 1);
    });
  };
  const pt = (x: number, deg: number) => {
    const [w, h, y, n] = at(x), a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), e = 2 / Math.max(n, 1.2);
    return [x, y + Math.sign(s) * Math.abs(s) ** e * (Math.max(h, 0) + grow), Math.sign(c) * Math.abs(c) ** e * (Math.max(w, 0) + grow)];
  };
  const P: number[] = [], U: number[] = [], I: number[] = [], cols = closed ? na : na + 1;
  for (let i = 0; i <= nx; i++) for (let j = 0; j < cols; j++) { P.push(...pt(from + ((to - from) * i) / nx, a0 + ((a1 - a0) * j) / na)); U.push(i / nx, j / na); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < na; j++) { const a = i * cols + j, b = i * cols + ((j + 1) % cols), c = a + cols, d = b + cols; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const L: number[] = [];
  for (let r = 0; rings && r <= rings; r++) { const x = from + ((to - from) * r) / rings; for (let j = 0; j < 48; j++) L.push(...pt(x, a0 + ((a1 - a0) * j) / 48), ...pt(x, a0 + ((a1 - a0) * (j + 1)) / 48)); }
  for (let s = 0; strings && s <= strings; s++) { const a = a0 + ((a1 - a0) * s) / strings; for (let i = 0; i < 48; i++) L.push(...pt(from + ((to - from) * i) / 48, a), ...pt(from + ((to - from) * (i + 1)) / 48, a)); }
  const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
  return { geo: g, lines, pt };
}

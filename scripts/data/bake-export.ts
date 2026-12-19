import { writeFileSync } from 'node:fs';
import { ALBEDO, ATLAS, buildInterior, GLOW } from '../../src/scripts/lab/interior';

/* Hands the lab's geometry to bake.cpp. */
const { parts, charts } = buildInterior(); const T: number[] = [], V: number[] = [], C: number[] = [];
for (const p of parts) {
  const P = p.geo.attributes.position, N = p.geo.attributes.normal, I = p.geo.index!, a = ALBEDO[p.mat], g = GLOW[p.mat] ?? [0, 0, 0];
  for (let i = 0; i < I.count; i += 3) { for (let k = 0; k < 3; k++) { const j = I.getX(i + k); T.push(P.getX(j), P.getY(j), P.getZ(j)); } T.push(...a, ...g); }
  if (!p.map) for (let i = 0; i < P.count; i++) V.push(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i));
}
for (const c of charts) C.push(...c.o, ...c.u, ...c.v, ...c.n, ...c.px);
writeFileSync(process.argv[2], Buffer.concat([Buffer.from(new Int32Array([T.length / 15, charts.length, V.length / 6, ATLAS]).buffer), Buffer.from(new Float32Array(T).buffer), Buffer.from(new Float32Array(C).buffer), Buffer.from(new Float32Array(V).buffer)]));
console.log(T.length / 15, 'triangles', charts.length, 'charts', V.length / 6, 'vertex-lit points', charts.reduce((s, c) => s + c.px[2] * c.px[3], 0), 'texels');

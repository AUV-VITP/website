import * as THREE from 'three';
import { clamp01, lite, loadVehicle, mix, ramp, stage, warm, waterEnv } from '../three-kit';
import { buildRov } from '../rov-model';
import { lenis, reduced } from '../site';
import { buildAuv } from './auv';
import { compositor } from './compositor';
import { solid } from './kit';
import { buildSites } from './sites';
import { buildStation } from './station';
import { beam, fish, makeGround, rocks, sandWriting, seabed, snow, SUN, water, weed, wetAll } from './water';
import { writeInSand } from './writing';

/* The quick tour: a strip of seabed seen from above. Scrolling moves the camera down the strip while the vehicle sweeps
   from right to left and back, the way a real survey covers the ground. Each block of text belongs to its own patch of sand. */
async function run(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.view')!, stops = [...root.querySelectorAll<HTMLElement>('[data-stop]')], N = stops.length, last = N - 1, small = lite || innerWidth < 760;
  root.classList.add('is-live'); // first, so the canvas has its real size when the seabed is laid out
  const st = stage(canvas, { maxDpr: 1.5 }), { renderer, camera } = st;
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; camera.far = 120; camera.near = 1;
  water.uMurk.value = 0.55;

  /** metres of seabed on screen, and the camera distance that gives it */
  const lens = () => { const tall = camera.aspect < 0.95, fov = tall ? 40 : 34, high = tall ? 20.5 : 15; return { tall, fov, high, d: high / 2 / Math.tan((fov * Math.PI) / 360) }; };
  const L0 = lens(), S = L0.high, wide = Math.min(L0.high * camera.aspect, 30), A = L0.tall ? Math.max(1.5, wide * 0.24) : wide * 0.25, TILT = 0.2;
  const Z = stops.map((_, i) => (i - last / 2) * S), side = (i: number) => (i % 2 ? -1 : 1); // the side the vehicle is on at each stop
  const low = L0.tall ? S * 0.22 : S * 0.19; // how far below the middle of the screen it swims
  const PHASE = 0.1, track = (u: number, v: THREE.Vector3) => v.set(Math.cos((u + PHASE) * Math.PI) * A, 0, mix(Z[0], Z[last], u / last) + low);

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0.01, 0.07, 0.11); scene.environment = waterEnv(renderer, '#9fd6e8', '#2b6f8c', '#15303a'); scene.environmentIntensity = 0.6;
  const hills = makeGround([], 0.5, 0), P0: [number, number] = [L0.tall ? side(2) * A * 0.9 + 1.2 : A + 3.4, Z[2] - (L0.tall ? 0.2 : 2.9)];
  const ground = (x: number, z: number) => hills(x, z) * ramp(Math.abs(x), 9, 26) + Math.sin(x * 0.31 + z * 0.22) * 0.16 + Math.sin(x * 0.83 - z * 0.47) * 0.08 - 0.9 * Math.exp(-((x - P0[0]) ** 2 + (z - P0[1]) ** 2) / 9);

  /* what lies at each stop */
  const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); scene.add(o); return o; };
  const cast = (o: THREE.Object3D) => o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && !c.userData.plan) m.castShadow = m.receiveShadow = true; });
  const up0 = L0.tall ? S * 0.09 : -S * 0.2; // things sit a little above the vehicle
  const spot = (i: number, dx = 0, dz = 0): [number, number] => [side(i) * A * (L0.tall ? -0.75 : 1) + dx * side(i), Z[i] + up0 + dz]; // on phones they share the lower half with it, so they take the other side

  const lab = buildStation(() => 0); wetAll(lab.root, 0.8, 'plate'); const ls = L0.tall ? 0.36 : 0.52; lab.root.scale.setScalar(ls); lab.root.rotation.y = Math.PI / 2 - 0.12; at(lab.root, -wide * (L0.tall ? 0.42 : 0.44), -0.2, Z[1] + (L0.tall ? S * 0.16 : -1.2));
  const sites = buildSites(() => 0); wetAll(sites, 0.8, 'plate'); const P = sites.userData.at as Record<'pier' | 'boat' | 'pipe' | 'frame', THREE.Group>, put = (g: THREE.Group, x: number, y: number, z: number) => at(g, x, ground(x, z) + y, z);
  P.pier.scale.set(L0.tall ? 0.7 : 1, 0.15, L0.tall ? 0.7 : 1); put(P.pier, P0[0], 0.3, P0[1]);
  P.boat.rotation.set(0.3, 0.9, 0.06); P.boat.scale.setScalar(L0.tall ? 0.62 : 1); put(P.boat, ...(([x, z]) => [x, 0.75, z] as const)(spot(7, L0.tall ? 0.2 : 2.6, L0.tall ? 0.5 : 0.1)));
  P.frame.scale.setScalar(L0.tall ? 0.6 : 0.9); put(P.frame, L0.tall ? wide * 0.3 : -wide * 0.07, 0, Z[7] + (L0.tall ? S * 0.31 : -0.6));
  P.pipe.rotation.y = Math.PI / 2 - 0.1; put(P.pipe, 0, -0.35, Z[5] + low + 0.2);
  // a pool practice gate
  const pvc = new THREE.MeshStandardMaterial({ color: 0xf0f2ee, roughness: 0.45 }), red = new THREE.MeshStandardMaterial({ color: 0xf65200, roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: 0x8e9ca5, roughness: 0.45, metalness: 0.5 }), gate = new THREE.Group();
  for (const k of [-1, 1]) { const a = solid(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 20), k < 0 ? red : pvc); a.position.set(k * 1.7, 1.3, 0); const f = solid(new THREE.BoxGeometry(0.6, 0.12, 1), steel); f.position.set(k * 1.7, 0.06, 0); gate.add(a, f); }
  for (let i = 0; i < 6; i++) { const t = solid(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 20), i % 2 ? pvc : red); t.rotation.z = Math.PI / 2; t.position.set(-1.5 + i * 0.6, 2.6, 0); gate.add(t); }
  wetAll(gate, 0.8); gate.rotation.y = 0.14; if (L0.tall) gate.scale.setScalar(0.72); const [gx, gz] = spot(3, L0.tall ? 0 : 3.2, L0.tall ? 2.4 : 2.5); at(gate, gx, ground(gx, gz), gz);
  // one marker buoy for each person on the team
  const buoys = new THREE.Group(); for (let i = 0; i < 6; i++) { const [sx, sz] = spot(6), g = L0.tall ? 1.05 : 2.1, x = sx + ((i % 3) - 1) * g + (i > 2 ? g * 0.3 : 0), z = sz + (i > 2 ? g * 0.95 : 0) - (L0.tall ? -0.4 : 0.9), b = new THREE.Group(); b.position.set(x, ground(x, z), z); const ball = solid(new THREE.SphereGeometry(L0.tall ? 0.3 : 0.46, 32, 22), i % 2 ? pvc : red, 80); ball.position.y = 1.5; const belt = solid(new THREE.TorusGeometry(L0.tall ? 0.31 : 0.47, 0.05, 10, 40), steel); belt.rotation.x = Math.PI / 2; belt.position.y = 1.5; const cap = solid(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 18), steel); cap.position.y = L0.tall ? 1.85 : 2.0; const line = solid(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6), steel); line.position.y = 0.65; b.add(line, ball, belt, cap); buoys.add(b); } wetAll(buoys, 0.9); scene.add(buoys);
  for (const o of [gate, buoys, ...Object.values(P), lab.root]) cast(o);
  // the team's own two vehicles, larger than life so they read at this distance
  const rov = new THREE.Group(), body = buildRov().root; body.scale.setScalar(L0.tall ? 3 : 5); rov.add(body); wetAll(rov, 0.6); cast(rov); at(rov, spot(3, L0.tall ? 0 : 1.2)[0], 2.1, spot(3)[1] - (L0.tall ? 0 : 0.3));
  const one = new THREE.Group(); at(one, L0.tall ? spot(2)[0] - 0.2 : A - 0.6, 2.2, spot(2)[1] - (L0.tall ? 0 : 0.4)); loadVehicle().then((v) => { v.root.scale.setScalar(L0.tall ? 2.6 : 4.1); wetAll(v.root, 0.6); cast(v.root); one.add(v.root); }).catch(() => {});
  // a vehicle on its side that comes apart as you reach it
  const kit = buildAuv(); wetAll(kit.root, 0.7, 'paint'); cast(kit.root); at(kit.root, spot(4)[0], 2.0, spot(4)[1] - (L0.tall ? 0 : 0.3)); kit.root.rotation.set(-1.25, 0, 0.12); kit.root.scale.setScalar(L0.tall ? 0.66 : 1.05);

  const frac = (v: number) => v - Math.floor(v), solidAt: [number, number, number][] = [[...P0, 2.6], [P.boat.position.x, P.boat.position.z, 3.6], [P.frame.position.x, P.frame.position.z, 1.6], [gx, gz, 2.6], [spot(6)[0], spot(6)[1], 3.2], [0, Z[last], 11]];
  const free = (x: number, z: number, r: number) => !solidAt.some(([a, b, c]) => Math.hypot(x - a, z - b) < c + r) && Math.abs(z - P.pipe.position.z + x * 0.1) > 1 + r && !(Math.abs(x - lab.root.position.x) < 6 * ls + r && Math.abs(z - lab.root.position.z) < 17 * ls + r);
  const LZ = Z[last] - Z[0] + S * 2, scatter = (n: number, r: number, seed: number, big: number) => { const o: [number, number, number][] = []; for (let i = 0; o.length < n && i < n * 5; i++) { const x = (frac(i * 0.618034 + seed) - 0.5) * 34, z = (frac(i * 0.3719 + seed * 2.3) - 0.5) * LZ; if (free(x, z, r)) o.push([x, z, (0.3 + frac(i * 0.731 + seed) ** 2 * 0.9) * big]); } return o; };
  scene.add(seabed(ground, 190, small ? 200 : 300), rocks(ground, scatter(small ? 40 : 80, 1.1, 0.2, 0.95)), rocks(ground, scatter(small ? 220 : 520, 0.1, 0.7, 0.2), 7, 5), weed(ground, scatter(small ? 50 : 120, 0.2, 0.43, 0.8)), snow(small ? 300 : 700, 26));
  const school = fish(small ? 18 : 40, new THREE.Vector3(0, 4.2, 0), 5); scene.add(school);

  /* the survey line: dots still to visit, and the strip already covered */
  const M = 900, pos = new Float32Array((M + 1) * 6), uv = new Float32Array((M + 1) * 4), idx: number[] = [], HALF = L0.tall ? 1 : 1.5; { const a = new THREE.Vector3(), b = new THREE.Vector3(); let far = 0; for (let i = 0; i <= M; i++) { const u = (i / M) * (last - 0.5); track(u, a); track(u + 0.004, b); const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (i) far += Math.hypot(a.x - pos[(i - 1) * 6] - (pos[(i - 1) * 6 + 3] - pos[(i - 1) * 6]) / 2, a.z - (pos[(i - 1) * 6 + 2] + pos[(i - 1) * 6 + 5]) / 2); [-1, 1].forEach((k, j) => { const x = a.x - (dz / l) * HALF * k, z = a.z + (dx / l) * HALF * k; pos.set([x, ground(x, z) + 0.09, z], i * 6 + j * 3); uv.set([far, k * HALF], i * 4 + j * 2); }); if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); } } }
  const lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lineG.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); lineG.setIndex(idx); const total = uv[M * 4], done = { value: 0 };
  const line = new THREE.Mesh(lineG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { done, half_: { value: HALF } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 q; uniform float done,half_; void main(){ float past=smoothstep(.05,-.05,q.x-done); vec2 c=vec2((fract(q.x/.62)-.5)*.62,q.y); float r=length(c), w=fwidth(q.x); float dot_=smoothstep(.085+w,.085-w,r); float e=abs(q.y)/half_; float strip=past*(1.-smoothstep(.96,1.,e)); float edge=past*smoothstep(.90,.95,e)*(1.-smoothstep(.97,1.,e));
    vec3 col=mix(vec3(.45,.75,.85),vec3(1.,.42,.06),past); float a=dot_*mix(.4,.95,past); gl_FragColor=vec4(mix(vec3(.42,.75,.78),col,step(.02,a)),max(a,strip*.10+edge*.20)); }` })); line.renderOrder = 2; scene.add(line);

  const auv = buildAuv(); wetAll(auv.root, 0.7, 'paint'); cast(auv.root); scene.add(auv.root); for (const s of [1, -1]) { const b = beam(5, 0.04, 0.9, 0xd8efff, 0.5); b.rotation.z = Math.PI / 2 - 0.16; b.position.set(1.4, -0.06, s * 0.425); auv.root.add(b); }
  const sun = new THREE.DirectionalLight(0xe4f3ea, 3.7); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);

  const script = writeInSand(['JOIN', 'US'], L0.tall ? { cx: 0, cz: Z[last] + S * 0.18, cw: Math.min(1.1, wide * 0.145), ch: 2.1, gap: 0.42, lead: 0.7, pen: 0.17 } : { cx: wide * 0.24, cz: Z[last] - 0.2, cw: 1.3, ch: 3.1, gap: 0.5, lead: 0.9, pen: 0.23 });
  Object.assign(sandWriting.uPatch.value, { x: script.cx, y: script.cz, z: script.w, w: script.h }); sandWriting.tWrite.value = script.tex;

  const fx = compositor(renderer, scene, camera); fx.u.uIn.value = 1.01; fx.u.uOut.value = 0; fx.u.uExp.value = 1.2; fx.bloom.strength = 0.2; st.onResize(() => fx.size(st.size.w, st.size.h, st.size.dpr));

  /* moving along. offsetTop, not the on-screen box: the page is still being scaled by its entrance when this first runs */
  let target = 0, s = 0, now = -1; const range = () => Math.max(root.offsetHeight - innerHeight, 1), top = () => root.offsetTop;
  const read = () => { target = clamp01((scrollY - top()) / range()) * last; if (reduced) target = Math.round(target); }; addEventListener('scroll', read, { passive: true }); addEventListener('resize', read); read(); s = target;
  const jump = (i: number) => { const y = top() + (Math.min(Math.max(i, 0), last) / last) * range(); if (lenis) lenis.scrollTo(y, { duration: 1.1 }); else scrollTo(0, y); };
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-jump]')], bar = root.querySelector<HTMLElement>('.rail i')!; tabs.forEach((b, i) => b.addEventListener('click', () => jump(i)));
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && scrollY < top() + range() + 80) { e.preventDefault(); jump(Math.round(target) + d); } });
  stops.forEach((el, i) => el.addEventListener('focusin', () => { if (Math.abs(target - i) > 0.3) jump(i); }));

  const ease = (u: number) => { const i = Math.min(Math.floor(u), last - 1), f = u - i; return i + mix(f, f * f * (3 - 2 * f), 0.72); };
  const look = new THREE.Vector3(), pen = new THREE.Vector3(), ship = new THREE.Vector3(), want = new THREE.Vector3(), ahead = new THREE.Vector3(), v = new THREE.Vector3(), dir = new THREE.Vector3(0, 0, 1), head = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let face = 1, first = true, vel = 0, wrote = 0, bank = 0;
  camera.up.set(0, 0, -1);
  await warm(renderer, scene, camera);
  st.start((dt, t) => {
    const T = reduced ? 3 : t, L = lens(); s += (target - s) * (reduced ? 1 : 1 - Math.exp(-dt * 6)); const u = ease(s), camZ = mix(Z[0], Z[last], u / last), ppm = st.size.h / L.high, k1 = reduced ? 1 : 1 - Math.exp(-dt * 7);
    look.set(0, 0.6, camZ); camera.position.set(reduced ? 0 : Math.sin(t * 0.23) * 0.12, 0.6 + L.d * Math.cos(TILT), camZ + L.d * Math.sin(TILT)); camera.fov = L.fov; camera.updateProjectionMatrix(); camera.lookAt(look); camera.updateMatrixWorld();
    const sz = Math.round(camZ / 2) * 2; sun.target.position.set(0, 0, sz); sun.position.copy(SUN).multiplyScalar(36.8).add(sun.target.position); school.position.set(Math.sin(T * 0.06) * 5, 0, camZ * 0.96 - S * 0.1);

    // the vehicle follows the line, turns round when the visitor scrolls back, and does the writing at the end
    track(u, want); track(u + 0.01, ahead); dir.subVectors(ahead, want).normalize();
    const k = clamp01((s - (last - 0.5)) / 0.48); wrote += (k - wrote) * (reduced ? 1 : 1 - Math.exp(-dt * 5)); script.at(wrote, pen); sandWriting.uWrite.value = wrote <= 0.0005 ? 0 : wrote >= 0.999 ? 2 : wrote;
    const writing = ramp(s, last - 0.62, last - 0.5), rest = ramp(wrote, 0.985, 1); v.set(pen.x - 0.3, 0, pen.z - 0.9).lerp(ahead.set(L.tall ? A * 0.1 : script.cx - 6.2, 0, script.cz + (L.tall ? -script.h / 2 - 0.2 : 2.1)), rest); want.lerp(v, writing);
    want.y = 1.7 + ground(want.x, want.z) + Math.sin(T * 0.8) * 0.06; if (first) ship.copy(want); v.copy(ship); ship.lerp(want, k1); v.subVectors(ship, v).divideScalar(Math.max(dt, 0.004)); v.y = 0; const run = first ? 0 : v.length(); vel += (run - vel) * Math.min(1, dt * 5); first = false;
    if (Math.abs(target - s) > 0.02) face = Math.sign(target - s); else if (writing > 0.5) face = 1;
    if (writing > 0.02) { if (run > 0.6) dir.lerp(v.normalize(), writing); dir.lerp(v.set(1, 0, 0), Math.max(rest, run > 0.6 ? 0 : writing)); } else dir.multiplyScalar(face); dir.y = 0; if (dir.lengthSq() < 0.01) dir.copy(head);
    const turn = Math.atan2(head.x * dir.z - head.z * dir.x, head.dot(dir)), step = turn * (reduced ? 1 : Math.min(1, dt * 4)); head.applyAxisAngle(up, -step).normalize(); bank += (THREE.MathUtils.clamp((step / Math.max(dt, 0.004)) * 0.28, -0.45, 0.45) - bank) * Math.min(1, dt * 4);
    right.crossVectors(head, up).normalize(); m4.makeBasis(head, v.crossVectors(right, head), right); auv.root.quaternion.copy(q.setFromRotationMatrix(m4)); auv.root.rotateX(reduced ? 0 : bank + Math.sin(T * 0.6) * 0.03); auv.root.position.copy(ship); auv.root.scale.setScalar(L.tall ? 0.78 : 1.02); auv.spin(reduced ? 0 : dt, 0.5 + Math.min(vel * 0.35, 3));
    done.value = (Math.min(u, last - 0.5) / (last - 0.5)) * total; { const i = Math.min(M - 1, Math.floor((Math.min(u, last - 0.5) / (last - 0.5)) * M)); done.value = uv[i * 4]; }

    one.rotation.set(0.1, 0.5 + Math.sin(T * 0.3) * 0.2, Math.sin(T * 0.5) * 0.04); rov.rotation.set(0.06, -1.45 + Math.sin(T * 0.26 + 1) * 0.16, 0);
    const apart = 0.62 * (1 - ramp(Math.abs(s - 4), 0.12, 0.62)); kit.parts.forEach((_, n) => kit.place(n, apart)); kit.spin(reduced ? 0 : dt, 0.15); buoys.children.forEach((b, j) => { b.rotation.z = Math.sin(T * 0.7 + j * 1.3) * 0.07; b.rotation.x = Math.sin(T * 0.5 + j) * 0.06; });

    // text travels with its patch of sand
    stops.forEach((el, j) => { const d = (camZ - Z[j]) / S, o = 1 - ramp(Math.abs(d), 0.34, 0.66), on = o > 0.01; el.style.visibility = on ? 'visible' : 'hidden'; if (on) { el.style.opacity = String(o); el.style.transform = `translate3d(0,${((Z[j] - camZ) * ppm).toFixed(1)}px,0)`; } });
    bar.style.transform = `scaleX(${(s / last).toFixed(4)})`; const n = Math.round(target); if (n !== now) { now = n; tabs.forEach((b, j) => { b.classList.toggle('past', j <= n); if (j === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
    fx.u.uShade.value = 0; water.uT.value = T; school.userData.tick(T); lab.beacon.visible = T % 2.4 < 0.35; fx.render();
  });
  root.classList.add('is-ready', 'is-drawn'); (window as any).__tour = { s: () => s, jump };
}
const el = document.querySelector<HTMLElement>('[data-tour]');
if (el) run(el).catch((e) => { el.classList.remove('is-live'); console.error(e); });

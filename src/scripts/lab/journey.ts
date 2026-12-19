import * as THREE from 'three';
import { clamp01, lite, mix, ramp, stage, warm } from '../three-kit';
import { doors as ways } from '../../data/rooms';
import { doorSound } from '../sound';
import { compositor } from './compositor';
import { buildInside } from './inside';
import { F } from './interior';
import { buildMission } from './mission-room';
import { buildRig } from './rig';
import { buildSites, dip, SITES } from './sites';
import { sandWriting, SUN, wetAll } from './water';
import { buildWorld } from './world';
import { lenis } from '../site';
import { writeInSand } from './writing';

/* One walk, start to finish. Scroll position, counted in screens, moves the camera from open water, through the passage
   and its rooms, to the window at the far end. The sea and the lab share one set of coordinates. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
type V3 = [number, number, number];
const V = (v: V3) => new THREE.Vector3(...v);
/** when each part happens, in screens */
export const AT = { enter: 2.2, shop: [5.55, 9.95], mission: [11.6, 13.1], write: [14.5, 16.5], end: 17.1 } as const;
const Y = F + 1.62;
/** screens, eye, look */
const WALK: [number, V3, V3][] = [
  [2.2, [4, Y, 37.3], [4, Y - 0.1, 30]], [2.65, [4, Y, 36.6], [3.9, Y - 0.1, 29]], [3.1, [4.5, Y, 33.6], [-1.0, Y - 0.35, 30.4]], [3.4, [4.4, Y, 32.2], [-1.4, Y - 0.35, 30.2]],
  [3.85, [3.5, Y, 31.4], [9.4, Y - 0.35, 30.0]], [4.1, [3.5, Y, 30.6], [9.4, Y - 0.35, 29.6]], [4.55, [4, Y, 25.6], [4.6, Y - 0.15, 18]], [4.85, [3.3, Y, 20.2], [10, Y - 0.4, 17.6]], [5.1, [3.3, Y, 19.2], [10, Y - 0.4, 17.0]],
  [5.45, [4.2, Y, 15.6], [-3, Y - 0.4, 15.0]], [5.75, [2.6, Y, 15.1], [-4.6, F + 1.7, 15]],
  [9.75, [2.6, Y, 14.8], [-4.6, F + 1.7, 15]], [10.15, [4.1, Y, 13.0], [3.4, Y - 0.1, 5]], [10.55, [4.3, Y, 7.4], [-1.5, Y - 0.3, 1.6]], [10.95, [4.1, Y, 2.6], [6.4, Y - 0.15, -1.6]], [11.3, [6.2, Y, 0.15], [16, Y - 0.25, 0]], [11.6, [9.4, F + 2.02, 0], [24, F + 0.4, 0]],
  [13.1, [9.4, F + 2.02, 0], [24, F + 0.4, 0]], [13.5, [5.2, Y, 0.1], [5.4, Y - 0.2, -7]], [13.85, [4, Y, -4.4], [4, Y - 0.5, -16]], [14.5, [4, F + 2.5, -12.6], [4, F - 1.8, -27.5]], [17.1, [4, F + 3.3, -15.2], [4, F - 2.7, -28.5]],
];
/** for people who prefer less movement: stand still at each of these */
const STOPS = [0, 1.5, 2.75, 3.3, 4.0, 5.0, 5.7, 6.5, 7.2, 7.9, 8.5, 9.3, 12.2, 16.8];

/** going through one of the three doors: the room, the way in, and what fills the screen when its page takes over */
const ROOMS: Record<string, { door: number; zone: 'draw' | 'crew' | 'log' | 'ctrl'; way: [V3, V3][]; veil: string; fov?: [number, number] }> = {
  '/projects/': { door: 0, zone: 'draw', veil: '#0a4080', way: [[[3.5, Y, 30.5], [-3.9, Y - 0.15, 30.6]], [[1.7, Y, 30.6], [-3.9, Y - 0.1, 31.4]], [[-0.4, Y + 0.02, 32.2], [-3.95, F + 1.58, 32.5]], [[-3.0, F + 1.58, 32.6], [-3.95, F + 1.575, 32.6]]] },
  '/team/': { door: 1, zone: 'crew', veil: '#eef4f7', way: [[[4.3, Y, 30.5], [9, Y - 0.1, 30.5]], [[5.9, Y, 30.5], [9, Y - 0.05, 30.5]], [[6.8, Y + 0.02, 30.5], [8.2, F + 1.66, 30.5]], [[7.35, F + 1.68, 30.5], [8.2, F + 1.7, 30.5]]] },
  '/deep-dive/': { door: 2, zone: 'log', veil: '#fafcfb', way: [[[4.3, Y, 18.5], [9, Y - 0.35, 18.2]], [[5.9, Y, 18.4], [8.6, Y - 0.45, 18.0]], [[6.8, F + 1.4, 18.0], [8.1, F + 1.1, 17.9]], [[7.64, F + 1.08, 17.9], [8.1, F + 1.07, 17.9]]] },
  // no door of its own: from the window you turn to the displays on the side wall. It stops exactly where the picture on that page was taken
  '/simulation/': { door: -1, zone: 'ctrl', veil: '#0d1a24', fov: [50, 62], way: [[[9.6, F + 1.9, 0.5], [15, F + 1.8, -5]], [[10.0, F + 1.8, 1.2], [11.4, F + 1.76, -6.5]], [[10.2, F + 1.75, 1.6], [10.2, F + 1.75, -6.5]]] },
};
const cover = (href: string) => (ROOMS[href].zone === 'ctrl' ? `${ROOMS[href].veil} url(/rooms/wall${innerWidth / innerHeight < 0.95 ? 'm' : ''}.webp) center / cover` : ROOMS[href].veil);
const ENTER = 2.5; // seconds from the click to the page

function path(keys: typeof WALK) {
  const n = keys.length, tan = (c: 1 | 2, k: number, i: number) => { if (i === 0 || i === n - 1) return 0; const a = keys[i - 1], b = keys[i], d = keys[i + 1], s0 = (b[c][k] - a[c][k]) / (b[0] - a[0]), s1 = (d[c][k] - b[c][k]) / (d[0] - b[0]); return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1); };
  return (s: number, eye: THREE.Vector3, look: THREE.Vector3) => { let i = 0; while (i < n - 2 && s > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = clamp01((s - a[0]) / h), t2 = t * t, t3 = t2 * t; ([[1, eye], [2, look]] as const).forEach(([c, v]) => { for (let k = 0; k < 3; k++) v.setComponent(k, (2 * t3 - 3 * t2 + 1) * a[c][k] + (t3 - 2 * t2 + t) * h * tan(c, k, i) + (3 * t2 - 2 * t3) * b[c][k] + (t3 - t2) * h * tan(c, k, i + 1)); }); };
}

async function run(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.view')!, small = lite || innerWidth < 760;
  const st = stage(canvas, { maxDpr: 1.5 }); const { renderer, camera } = st; renderer.toneMapping = THREE.NoToneMapping; camera.far = 400; camera.near = 0.08; root.classList.add('is-live'); /* only once WebGL is known to work */
  const PLAIN: V3 = [4, 0, -30.5];
  const clearView = (x: number, z: number) => (z > 12 && x > -8 && x < 26) || (x > 13 && x < 23 && Math.abs(z) < 6) || Math.abs(x - 43) < 2.4 || SITES.some((s) => { const k = clamp01(((x - 16) * (s.x - 16) + z * s.z) / ((s.x - 16) ** 2 + s.z ** 2)); return Math.hypot(x - 16 - (s.x - 16) * k, z - s.z * k) < 3 || Math.hypot(x - s.x, z - s.z) < 5.5; }) || (Math.abs(x - 4) < 11.5 && z < -16 && z > -37.5);
  const w = buildWorld(renderer, { small, keepClear: clearView, flats: [[26, 8.5, 4], [35, 12, 6], [33, -12, 8], [43, 0, 6], [21, 1, 5], [4, -29, 13]], dip });
  const sites = buildSites(w.ground); wetAll(sites, 0.8, 'plate'); w.scene.add(sites);
  // the sand by the window
  const tallNow = innerWidth / innerHeight < 0.95; const script = tallNow ? writeInSand(['JOIN', 'US'], { cx: 4, cz: -28.2, cw: 1.35, ch: 4.0, gap: 0.5, lead: 1.4, pen: 0.26 }) : writeInSand(['INTERESTED', 'IN JOINING?'], { cx: 4, cz: -30.2, cw: 1.12, ch: 4.0, gap: 0.46, lead: 1.5, pen: 0.23 });
  Object.assign(sandWriting.uPatch.value, { x: script.cx, y: script.cz, z: script.w, w: script.h }); sandWriting.tWrite.value = script.tex;
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 0.75, 0.8), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); jet.geometry.translate(0, -0.5, 0); jet.visible = false; w.scene.add(jet);
  const puffs = sandCloud(small ? 120 : 260); w.scene.add(puffs.mesh);

  const labScene = new THREE.Scene(); const fx = compositor(renderer, w.scene, camera, labScene); const dock = { inside: null as Awaited<ReturnType<typeof buildInside>> | null, rig: null as ReturnType<typeof buildRig> | null };
  const fit = () => { fx.size(st.size.w, st.size.h, st.size.dpr); dock.inside?.size(st.size.w * st.size.dpr, st.size.h * st.size.dpr); }; st.onResize(fit);
  const mission = buildMission(root, canvas, w, camera, fx);

  const swim = new THREE.CatmullRomCurve3([V([13.1, 4.35, 19.2]), V([10.2, 4.0, 18.9]), V([7.6, 3.5, 16.6]), V([4.8, 2.5, 12.8]), V([1.6, 1.75, 8.6]), V([0.4, 1.75, 7.4])], false, 'centripetal');
  const eyeC = new THREE.CatmullRomCurve3([V([17.5, 5.9, 25.5]), V([13.5, 5.2, 25]), V([7.5, 3.9, 21.5]), V([3.4, 2.5, 16]), V([1.5, 1.7, 12.3])], false, 'centripetal');
  const lookC = new THREE.CatmullRomCurve3([V([1.2, 4.9, 0]), V([1.6, 4.6, 3]), V([0.6, 3.6, 7]), V([0.4, 3.1, 7.2]), V([0.4, 3.3, 7.2])], false, 'centripetal'); const walk = path(WALK);

  let target = 0, s = 0, intro = reduced ? 1 : 0, hold = 0.5;
  const read = () => { target = clamp01((scrollY - root.offsetTop) / Math.max(root.offsetHeight - innerHeight, 1)) * AT.end; if (reduced) { let k = 0; for (const q of STOPS) if (q <= target + 0.25) k = q; target = k; } }; addEventListener('scroll', read, { passive: true }); addEventListener('resize', read); read(); s = target; if (s > 0.1) intro = 1;
  const lens = { x: 0.7, y: 0.5, r: 0, want: 0 }, ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  if (matchMedia('(hover: hover)').matches) {
    root.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); lens.x = (e.clientX - r.left) / r.width; lens.y = 1 - (e.clientY - r.top) / r.height; ptr.x = lens.x * 2 - 1; ptr.y = lens.y * 2 - 1; lens.want = (e.target as HTMLElement).closest('a,button,[data-panel]') ? 0 : 1; }, { passive: true });
    root.addEventListener('pointerleave', () => { lens.want = 0; });
  }
  const joinPanel = root.querySelector<HTMLElement>('.join')!;
  const panels = [...root.querySelectorAll<HTMLElement>('[data-show]')].map((el) => { const [a, b] = el.dataset.show!.split(' ').map(Number); return { el, a, b, on: null as boolean | null }; });
  /* walking into a room: t runs forward on a click, and backward when the visitor comes back with the browser's back button */
  const going = { href: '', t: 0, dir: 1, eye: null as THREE.CatmullRomCurve3 | null, look: null as THREE.CatmullRomCurve3 | null, lift: 0 }, ajar = [0, 0, 0, 0]; const veil = root.querySelector<HTMLElement>('.veil')!;
  const leave = () => { if (going.href && going.dir > 0) { const h = going.href; try { sessionStorage.setItem('arrive', JSON.stringify({ kind: 'room', t: Date.now() })); } catch { /* private mode */ } going.dir = 0; location.href = h; } };
  const cards = [...root.querySelectorAll<HTMLAnchorElement>('a[data-walk]')];
  cards.forEach((el, i) => {
    const near = (v: number) => () => { ajar[i] = v; }; el.addEventListener('pointerenter', near(0.2)); el.addEventListener('pointerleave', near(0)); el.addEventListener('focus', near(0.2)); el.addEventListener('blur', near(0));
    el.addEventListener('click', (e) => { if (reduced || !dock.inside || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); const href = el.getAttribute('href')!; if (going.href) return; Object.assign(going, { href, t: 0, dir: 1, eye: null, look: null }); veil.style.background = cover(href); document.documentElement.classList.add('is-entering'); doorSound(0.95); });
  });
  const hold1 = (e: Event) => { if (going.href) e.preventDefault(); }; addEventListener('wheel', hold1, { passive: false, capture: true }); addEventListener('touchmove', hold1, { passive: false, capture: true }); addEventListener('pointerdown', () => { if (going.href && going.t > 0.3) leave(); });
  addEventListener('pageshow', (e) => { if (e.persisted && going.href) { going.dir = -1; going.t = Math.min(going.t, ENTER); doorSound(1.2); } });
  const panel = (v: number) => panels.forEach((p) => { const on = v >= p.a && v < p.b; if (on !== p.on) { p.on = on; p.el.classList.toggle('on', on); p.el.inert = !on; } });

  /* the marker at the side: where you are, and a way to jump */
  const range = () => Math.max(root.offsetHeight - innerHeight, 1), place = (v: number) => root.offsetTop + (v / AT.end) * range();
  const rail = root.querySelector<HTMLElement>('.rail')!, spots = [...rail.querySelectorAll<HTMLButtonElement>('[data-rail]')], from = [0, 2.2, 3.0, 3.72, 4.6, 5.5, 10.4, 13.5]; let spot = -1, quiet = 0;
  spots.forEach((b) => b.addEventListener('click', () => { const y = place(+b.dataset.rail!); if (lenis) lenis.scrollTo(y, { duration: Math.min(3.2, 0.9 + Math.abs(y - scrollY) / innerHeight / 5) }); else scrollTo(0, y); }));
  const where = (v: number) => { let n = 0; while (n < from.length - 1 && v >= from[n + 1]) n++; if (n === spot) return; if (spot >= 0) { rail.classList.add('say'); clearTimeout(quiet); quiet = window.setTimeout(() => rail.classList.remove('say'), 1800); } spot = n; spots.forEach((b, i) => { b.classList.toggle('past', i < n); if (i === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); document.documentElement.toggleAttribute('data-inside', n > 0); };
  /** stand at a room's door, inside it, and walk out */
  const walkOut = (key: string) => { const html = document.documentElement, done = () => { delete html.dataset.arrive; delete html.dataset.room; }; const href = `/${key}/`; if (!ROOMS[href]) return done(); scrollTo({ top: place(ways[key].at), behavior: 'instant' }); lenis?.resize(); lenis?.scrollTo(place(ways[key].at), { immediate: true, force: true }); read(); s = target; intro = 1; Object.assign(going, { href, t: ENTER, dir: -1, eye: null, look: null }); veil.style.background = cover(href); veil.style.opacity = '1'; html.classList.add('is-entering'); requestAnimationFrame(() => requestAnimationFrame(done)); doorSound(1.2); };

  const lp = { x: 0.7, y: 0.5 }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), right = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), pen = new THREE.Vector3(), penWas = new THREE.Vector3(), ship = V([-9, 4, -33]), shipV = new THREE.Vector3(); let bank = 0, fov = 40, wrote = 0, sunAt = '';
  const aimSun = (k: string, x: number, z: number) => { if (k === sunAt) return; sunAt = k; w.sun.target.position.set(x, 0, z); w.sun.position.copy(SUN).multiplyScalar(36.8).add(w.sun.target.position); w.sun.target.updateMatrixWorld(); }; w.scene.add(w.sun.target);
  const orient = (o: THREE.Object3D, dir: THREE.Vector3, roll: number) => { right.crossVectors(dir, up).normalize(); m4.makeBasis(dir, new THREE.Vector3().crossVectors(right, dir), right); q.setFromRotationMatrix(m4); o.quaternion.copy(q); o.rotateX(roll); };

  await warm(renderer, w.scene, camera);
  st.start((dt, t) => {
    const T = reduced ? 3 : t, tall = camera.aspect < 0.95; if (!going.href) s += (target - s) * (reduced ? 1 : 1 - Math.exp(-dt * 6)); panel(going.href ? -50 : reduced ? target : s); where(s);
    const ready = !!dock.inside, inLab = ready && s >= AT.enter, sh = clamp01((s - AT.shop[0]) / (AT.shop[1] - AT.shop[0]));
    ptr.sx += (ptr.x - ptr.sx) * Math.min(dt * 2.5, 1); ptr.sy += (ptr.y - ptr.sy) * Math.min(dt * 2.5, 1);
    w.lab.root.visible = !inLab; fx.world.showLab = inLab; let wantFov = tall ? 50 : 40, shift = 0, lift = 0, speed = 0.6, view: 'sea' | 'lab' = 'sea', lensOn = 0, floorShade = 0;

    if (!inLab) {
      /* outside, swimming in */
      const p = Math.min(s / AT.enter, 1), k = ramp(p, 0.04, 0.95); aimSun('out', 0, 0);
      if (import.meta.env.DEV && (window as any).__poster) intro = 0; else if (hold > 0) hold -= dt; else intro = Math.min(1, intro + dt / 2.1);
      fx.u.uIn.value = intro >= 1 ? 1.01 : mix(-0.01, 1.01, ramp(intro, 0, 1)); fx.u.uOut.value = ramp(p, 0.76, 0.93) * 1.002; fx.u.uInk.value = ready ? 1 - ramp(p, 0.94, 1) : 1; fx.u.uShade.value = 1 - ramp(p, 0.66, 0.78);
      eyeC.getPoint(k, camera.position); lookC.getPoint(k, b); const sd = 1 - ramp(p, 0.3, 0.7); a.copy(b).sub(camera.position); const dist = a.length(); right.crossVectors(a, up).normalize();
      if (tall) { camera.position.addScaledVector(a, -0.32 * sd); b.y -= dist * 0.2 * sd; camera.position.y += 1.4 * sd; } else b.addScaledVector(right, -dist * 0.25 * sd);
      if (!reduced) { camera.position.addScaledVector(right, ptr.sx * 0.5 + Math.sin(t * 0.21) * 0.25); camera.position.y += ptr.sy * 0.28 + Math.sin(t * 0.33) * 0.12; } camera.position.y = Math.max(camera.position.y, w.ground(camera.position.x, camera.position.z) + 0.7);
      const sk = ramp(p, 0.02, 0.92); swim.getPoint(sk, a); swim.getTangent(Math.min(sk, 0.94), c); a.y += Math.sin(T * 0.8) * 0.1; c.y += Math.sin(T * 0.8 + 1) * 0.02; c.normalize(); bank += ((target - s) * 0.9 + Math.sin(T * 0.6) * 0.03 - bank) * Math.min(dt * 3, 1); w.auv.root.position.copy(a); w.auv.root.scale.setScalar(1); orient(w.auv.root, c, bank); speed = 0.6 + Math.abs(target - s) * 5;
      lensOn = intro >= 1 && p < 0.7 && lens.x > 0.46 ? lens.want : 0; jet.visible = false;
    } else {
      /* inside */
      const inside = dock.inside!, rig = dock.rig!; view = 'lab'; fx.u.uShade.value = 0; fx.u.uOut.value = 0; fx.u.uInk.value = ramp(s, AT.enter, AT.enter + 0.07); fx.u.uIn.value = reduced ? 1.01 : mix(-0.01, 1.01, ramp(s, AT.enter + 0.08, AT.enter + 0.48)); intro = 1;
      walk(s, camera.position, b); wantFov = tall ? 66 : 52;
      const near = ramp(s, 5.6, 5.95) * (1 - ramp(s, 9.45, 9.85)); rig.update(sh, dt, t, reduced);
      if (near > 0) { const v = rig.view(tall, t, reduced); camera.position.lerp(v.pos, near); b.lerp(v.look, near); wantFov = mix(wantFov, tall ? 62 : 46, near); shift = -0.15 * near; lift = 0.17 * near; }
      const side = ramp(s, 2.85, 3.05) * (1 - ramp(s, 5.15, 5.4)); if (tall) lift = Math.max(lift, 0.14 * side);
      const ms = s > 10.3 && s < 13.45; const hold = ramp(s, 11.35, 11.65) * (1 - ramp(s, 13.0, 13.3));
      if (ms || s < 10.3) { aimSun('sites', 32, 0); if (ms) { const r = mission.update(dt, T, hold > 0.6); speed = 0.35 + r.spd * 0.5; const k = hold * r.near; b.lerp(r.look, hold * (0.35 + 0.65 * r.near)); camera.position.x += k * 2.7; camera.position.y += k * 0.42; const far = camera.position.distanceTo(r.look); wantFov = mix(wantFov, THREE.MathUtils.clamp(((Math.atan((tall ? 8.6 : 7.4) / Math.max(far, 6)) * 180) / Math.PI) * 1.9, 30, 52), k); lift = tall ? 0.13 * hold : 0.08 * hold; floorShade = hold * 0.55; } else w.auv.root.position.set(20, 4, 14); w.auv.root.scale.setScalar(1); jet.visible = false; }
      if (s >= 13.45) {
        /* the vehicle writes in the sand */
        aimSun('sand', PLAIN[0], PLAIN[2]); wantFov = mix(wantFov, tall ? 68 : 56, ramp(s, 13.6, 14.4)); lift = (tall ? 0.24 : clamp01((joinPanel.offsetHeight + 24) / st.size.h - 0.31)) * ramp(s, 15.6, 16.5); /* keeps the writing clear of the join panel */ const k = clamp01((s - AT.write[0]) / (AT.write[1] - AT.write[0])); wrote += (k - wrote) * (reduced ? 1 : 1 - Math.exp(-dt * 5)); if (reduced) wrote = 1; const down = script.at(wrote, pen); sandWriting.uWrite.value = wrote <= 0.0005 ? 0 : wrote >= 0.999 ? 2 : wrote;
        const gone = ramp(s, AT.write[1] - 0.02, AT.write[1] + 0.35), come = 1 - ramp(s, AT.write[0] - 0.5, AT.write[0]); a.set(pen.x - 0.5, 2.5, pen.z - 1.5); a.lerp(c.set(-10, 4.4, -35), come); a.lerp(c.set(15.5, 3.6, -33), gone); a.y += w.ground(a.x, a.z) * 0.5 + Math.sin(T * 0.9) * 0.06;
        b.y += 0; const before = penWas.copy(ship); ship.lerp(a, reduced ? 1 : 1 - Math.exp(-dt * 3.2)); shipV.lerp(c.copy(ship).sub(before).divideScalar(Math.max(dt, 0.004)), 1 - Math.exp(-dt * 2)); speed = 0.6 + Math.min(shipV.length() * 0.3, 2);
        c.set(1, 0, 0).addScaledVector(shipV, 0.16); if (c.x < 0.35) c.x = 0.35; c.y *= 0.4; c.normalize(); w.auv.root.position.copy(ship); w.auv.root.scale.setScalar(0.86); orient(w.auv.root, c, THREE.MathUtils.clamp(shipV.z * 0.05, -0.3, 0.3));
        pen.y = w.ground(pen.x, pen.z); const tip = c.copy(ship).add(new THREE.Vector3(0.45, -0.34, 0.1)); const L = tip.distanceTo(pen); jet.visible = down && !reduced && wrote > 0.001 && wrote < 0.998; if (jet.visible) { jet.position.copy(tip); jet.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), a.copy(pen).sub(tip).normalize()); jet.scale.set(1, L, 1); } puffs.tick(reduced ? 0 : dt, pen, jet.visible ? Math.min(1, Math.abs(k - wrote) * 60 + 0.25) : 0);
      }
      const room = ROOMS[going.href]; inside.doors.forEach((d, i) => { const want = room?.door === i ? ramp(going.t, 0.12, 0.95) : ajar[i]; d.set(room?.door === i ? Math.max(want, going.dir < 0 ? 0 : Math.min(d.open, 0.25)) : d.open + (want - d.open) * Math.min(1, dt * 5)); });
      if (room) {
        if (!going.eye) { going.eye = new THREE.CatmullRomCurve3([camera.position.clone(), ...room.way.map((k) => V(k[0]))], false, 'centripetal'); going.look = new THREE.CatmullRomCurve3([b.clone(), ...room.way.map((k) => V(k[1]))], false, 'centripetal'); going.lift = lift; }
        going.t += dt * (going.dir > 0 ? 1 : going.dir * 1.7); const g = clamp01(going.t / ENTER), k = g * g * (3 - 2 * g); going.eye.getPointAt(k, camera.position); going.look!.getPoint(going.eye.getUtoTmapping(k, 0), b); lift = going.lift * (1 - ramp(g, 0, 0.5)); wantFov = mix(wantFov, room.fov?.[tall ? 1 : 0] ?? 50, g); if (room.fov) fov = wantFov; floorShade = 0; shift = 0;
        veil.style.opacity = String(ramp(g, 0.8, 0.97)); if (going.dir > 0 && g >= 1) leave(); if (going.dir < 0 && going.t <= 0) { going.href = ''; veil.style.opacity = '0'; document.documentElement.classList.remove('is-entering'); }
      }
      lensOn = 0; /* the drawing lens is only for outside */
      if (!reduced && !room) { const sway = 1 - hold * 0.7, v = Math.min(Math.abs(target - s) * 3, 1); right.crossVectors(a.copy(b).sub(camera.position), up).normalize(); camera.position.addScaledVector(right, (ptr.sx * 0.10 + Math.sin(t * 0.31) * 0.02) * sway); camera.position.y += ptr.sy * 0.05 * sway + Math.sin(t * 0.8) * 0.008 + Math.abs(Math.sin(s * 14)) * 0.02 * v * (1 - near); b.addScaledVector(right, ptr.sx * -0.15 * sway); }
      inside.tick(T); inside.show(camera.position.z, camera.position.x, room?.zone); fx.world.showSea = !room || room.zone === 'ctrl'; /* the other rooms have no windows */
    }

    const shot = import.meta.env.DEV && (window as any).__shot; /* pictures of the rooms for other pages, see scripts/data/README.md */ if (shot?.eye && inLab) { const i = dock.inside!; camera.position.set(...(shot.eye as V3)); b.set(...(shot.look as V3)); fov = wantFov = shot.fov; shift = lift = floorShade = 0; lens.want = lens.r = lensOn = 0; fx.world.showSea = true; i.doors.forEach((d) => d.set(shot.open ?? 0)); i.all(); }
    fov += (wantFov - fov) * (reduced || !inLab ? 1 : Math.min(1, dt * 4)); camera.fov = fov; const W = st.size.w, H = st.size.h; if (shift || lift) camera.setViewOffset(W, H, tall ? 0 : W * shift, tall ? H * lift : H * lift * (shift ? 0 : 1), W, H); else camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.lookAt(b); camera.updateMatrixWorld();
    fx.u.uTall.value = tall ? 1 : 0; fx.u.uFloor.value = floorShade; fx.drawing = view; fx.u.uExp.value = inLab ? 1.45 : 1.25; fx.bloom.strength = inLab ? 0.16 : 0.26; fx.world.join.uniforms.uGain.value = inLab ? 0.82 : 1;
    lp.x += (lens.x - lp.x) * Math.min(dt * 9, 1); lp.y += (lens.y - lp.y) * Math.min(dt * 9, 1); lens.r += (lensOn * 0.17 - lens.r) * Math.min(dt * 7, 1);
    fx.u.uLens.value.set(lp.x, lp.y, lens.r < 0.004 ? 0 : lens.r);
    w.tick(reduced ? 0 : dt, T, speed); if (inLab) dock.inside!.reflect(camera); fx.render();
  });
  root.classList.add('is-drawn'); read(); s = target; if (s > 0.1) intro = 1; /* the page only has its full length now */ (window as any).__lab = { s: () => s, info: renderer.info };

  // the rooms are ready long before anyone reaches the door
  const inside = await buildInside(renderer, small); while (inside.scene.children.length) labScene.add(inside.scene.children[0]); inside.scene = labScene; labScene.environment = inside.env.get('shop')!;
  const rig = buildRig(inside.env.get('shop')!, small); labScene.add(rig.root, ...rig.lights); fit(); inside.size(st.size.w * st.size.dpr, st.size.h * st.size.dpr);
  // compile and upload everything now, in small pieces, so that stepping inside doesn't stall
  const idle = () => new Promise<void>((r) => setTimeout(r, 40)); rig.update(1, 0, 0, true); renderer.setRenderTarget(inside.mirror); const done = renderer.compileAsync(labScene, camera); renderer.setRenderTarget(null); await done; const seen = new Set<THREE.Texture>();
  labScene.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture && !(v as any).isRenderTargetTexture) seen.add(v as THREE.Texture); }); for (const q of seen) { renderer.initTexture(q); await idle(); }
  const eye = new THREE.PerspectiveCamera(60, 1.6, 0.1, 80); for (const [a, c] of [[[4, Y, 37], [4, Y, 0]], [[1, Y, 10], [-6, Y, 16]], [[8, Y, 0], [14, Y, 0]], [[4, Y, -9], [4, Y, -20]]] as [V3, V3][]) { eye.position.set(...a); eye.lookAt(...c); eye.updateMatrixWorld(); inside.show(-99, 4); inside.all(); inside.reflect(eye); await idle(); }
  rig.update(0, 0, 0, true); dock.inside = inside; dock.rig = rig; root.classList.add('is-ready'); const out = document.documentElement.dataset; if (out.arrive === 'exit') walkOut(out.room ?? '');
}

/** silt thrown up where the jet meets the sand */
function sandCloud(n: number) {
  const P = new Float32Array(n * 3).fill(-99), A = new Float32Array(n * 2), vel = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('a', new THREE.BufferAttribute(A, 2)); let k = 0, owe = 0;
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec2 a; varying float o; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); o=a.x; gl_PointSize=a.y*900./-v.z; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying float o; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.30,.40,.36),smoothstep(1.,.0,r)*o*.42); }' })); mesh.frustumCulled = false;
  return { mesh, tick(dt: number, at: THREE.Vector3, rate: number) { owe += rate * dt * 90; while (owe > 1) { owe--; P.set([at.x, at.y + 0.05, at.z], k * 3); const r = Math.random() * 6.28, q = 0.2 + Math.random() * 0.5; vel.set([Math.cos(r) * q, 0.15 + Math.random() * 0.4, Math.sin(r) * q], k * 3); A.set([1, 0.12], k * 2); k = (k + 1) % n; } for (let i = 0; i < n; i++) { if (A[i * 2] <= 0) continue; A[i * 2] -= dt * 0.55; A[i * 2 + 1] += dt * 0.34; for (let j = 0; j < 3; j++) { P[i * 3 + j] += vel[i * 3 + j] * dt; vel[i * 3 + j] *= 1 - dt * 1.3; } } g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; } };
}

const el = document.querySelector<HTMLElement>('[data-journey]');
if (el && !el.classList.contains('is-frugal')) run(el).catch((e) => { console.error(e); el.classList.remove('is-live'); delete document.documentElement.dataset.arrive; });

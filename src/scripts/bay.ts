import * as THREE from 'three';
import { loadVehicle, stage, waterEnv } from './three-kit';
import { buildRov } from './rov-model';
import { draft, PLAN, planPx, REAL } from './lab/kit';

/* The drawing office: both vehicles as blueprints that scan into solid models, see-through or pulled apart. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Explode directions copied from add(..., offset) in the team's cad/isonavi_cad.py (x fwd, y port, z up). */
function auvOffset(n: string): [number, number, number] {
  const sy = /1m1$/.test(n) ? -1 : 1;
  if (n === 'acoustic_window') return [1.5, 0, 0];
  if (n === 'sonar_head') return [2, 0, 0];
  if (/^(battery|electronics|esc|inertial)/.test(n)) return [0, 0, -1.5];
  if (n === 'trim_ballast') return [0, 0, -2.4];
  if (n.startsWith('ring_frame')) return [0, 0, 2.2];
  if (n.startsWith('rail')) return [0, n === 'rail_1' ? 1.7 : -1.7, -0.7];
  if (n === 'aft_closure') return [-1.6, 0, 0];
  if (n.startsWith('pylon_h')) return [0, sy * 0.9, 0];
  if (/^(thruster|collar)_h/.test(n)) return [0, sy * 1.9, 0];
  if (n.startsWith('pylon_v')) return [0, sy * 0.25, 0.9];
  if (/^(thruster|collar)_v/.test(n)) return [0, sy * 0.5, 2];
  if (n === 'fin_0') return [0, 0, 1.5];
  if (n === 'fin_90') return [0, -1.5, 0];
  if (n === 'fin_180') return [0, 0, -1.5];
  if (n === 'fin_270') return [0, 1.5, 0];
  if (n.startsWith('anode')) return [0, 0, -1];
  if (/^(lifting|vent)/.test(n)) return [0, 0, 1.2];
  if (n === 'antenna_mast') return [0, 0, 2];
  if (n === 'drop_weight') return [0, 0, -2.2];
  if (n === 'clamp_band_forward') return [0.9, 0, 0];
  if (n === 'clamp_band_aft') return [-0.9, 0, 0];
  if (/^(doppler|depth)/.test(n)) return [0, 0, -1.8];
  return [0, 0, 0];
}

async function mount(el: HTMLElement) {
  const canvas = el.querySelector('canvas')!;
  const kind = el.dataset.bay!;
  const st = stage(canvas, { alpha: true, maxDpr: 2 });
  const { renderer, camera } = st;
  renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  scene.environment = waterEnv(renderer, '#ffffff', '#7fb0dc', '#123d6e');
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1.5, 4, 2.5); scene.add(key);

  const body = new THREE.Group(); scene.add(body);
  const parts = new Map<string, THREE.Object3D>();
  const shells: THREE.MeshPhysicalMaterial[] = [];
  if (kind === 'auv') {
    const v = await loadVehicle();
    body.add(v.root);
    const skin = /^(hull|acoustic_window|clamp_band)/;
    const own = new Map<string, THREE.MeshPhysicalMaterial>();
    v.parts.forEach((o, n) => {
      const [x, y, z] = auvOffset(n);
      o.userData.home = o.position.clone(); o.userData.off = new THREE.Vector3(x, z, -y).multiplyScalar(0.17);
      parts.set(n, o);
      if (skin.test(n)) {
        const m = o as THREE.Mesh, src = m.material as THREE.MeshPhysicalMaterial;
        if (!own.has(src.uuid)) { const c = src.clone(); own.set(src.uuid, c); shells.push(c); }
        m.material = own.get(src.uuid)!;
      }
    });
  } else {
    const r = buildRov();
    body.add(r.root);
    r.parts.forEach((o, n) => parts.set(n, o));
  }

  // a drawn twin of every part
  const meshes: THREE.Mesh[] = []; body.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  meshes.forEach((m) => draft(m, null, 30));

  // soft shadow on the sheet below
  const c2 = document.createElement('canvas'); c2.width = c2.height = 128;
  const cx = c2.getContext('2d')!, gr = cx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(2,20,48,.55)'); gr.addColorStop(0.5, 'rgba(2,20,48,.22)'); gr.addColorStop(1, 'rgba(2,20,48,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);

  const base = kind === 'auv' ? { r: 1.62, yaw: -0.72, pitch: 0.34, sh: [1.35, 0.85], floor: -0.4 } : { r: 1.26, yaw: -0.7, pitch: 0.36, sh: [0.85, 0.6], floor: -0.27 };
  let yaw = base.yaw, pitch = base.pitch, vy = 0, drag = false, lx = 0, ly = 0, idle = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); el.classList.add('is-held'); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - lx; vy = -dx * 0.0065; yaw += vy; if (e.pointerType === 'mouse') pitch = Math.min(1.25, Math.max(-0.5, pitch + (e.clientY - ly) * 0.005)); lx = e.clientX; ly = e.clientY; idle = 0; });
  const up = () => { drag = false; el.classList.remove('is-held'); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', (e) => { const k: Record<string, number> = { ArrowLeft: 0.12, ArrowRight: -0.12 }; if (k[e.key]) { yaw += k[e.key]; idle = 0; e.preventDefault(); } });

  // modes
  const want = { apart: 0, glass: 0, drawn: 1 }, now = { apart: 0, glass: 0, drawn: 1 };
  let touched = false, fresh = true;
  const tags = [...el.querySelectorAll<HTMLElement>('[data-part]')];
  const svg = el.querySelector('svg.leads')!;
  const lines = tags.map(() => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); const d = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); d.setAttribute('r', '3.5'); svg.append(l, d); return [l, d] as const; });
  const setMode = (m: string) => {
    want.drawn = m === 'print' ? 1 : 0; want.apart = m === 'apart' ? 1 : 0; want.glass = m === 'inside' ? 1 : 0;
    el.dataset.mode = m;
    el.querySelectorAll<HTMLButtonElement>('[data-mode-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modeBtn === m)));
    fresh = true; tags.forEach((t) => { t.hidden = !t.dataset.modes!.split(' ').includes(m === 'print' ? 'whole' : m); });
  };
  el.querySelectorAll<HTMLButtonElement>('[data-mode-btn]').forEach((b) => b.addEventListener('click', () => { touched = true; setMode(b.dataset.modeBtn!); }));
  setMode('print');
  const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; seen.disconnect(); setTimeout(() => { if (!touched) setMode('whole'); }, 1500); }, { threshold: 0.55 });
  seen.observe(canvas);
  const scan = el.querySelector<HTMLElement>('.scan')!;

  const v = new THREE.Vector3(), box = new THREE.Box3();
  const anchors = new Map<string, THREE.Vector3>();
  parts.forEach((o, n) => { box.setFromObject(o); anchors.set(n, o.worldToLocal(box.getCenter(new THREE.Vector3()))); });

  /* where the labels go. Each one takes a place on the left or right so that no two lines cross; as the model turns, they change places */
  const roomy = matchMedia('(min-width: 1001px)'), act = tags.map(() => ({ left: true, slot: 0, of: 1, x: 0, y: 0, busy: false })); let wait = 0;
  const rowY = (slot: number, of: number) => ((slot + 1) / (of + 1)) * (canvas.clientHeight - 24) - 12;
  const crossing = (a: number[], b: number[]) => { const o = (p: number, q: number, r: number, s: number, u: number, v: number) => (r - p) * (v - q) - (s - q) * (u - p); const [ax, ay, bx, by] = a, [cx, cy, dx, dy] = b; return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 && o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0; };
  const perms = (n: number): number[][] => (n < 2 ? [[...Array(n).keys()]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
  const arrange = () => {
    const ids = tags.map((_, i) => i).filter((i) => !tags[i].hidden && parts.has(tags[i].dataset.part!)); if (!ids.length) return; const W = canvas.clientWidth, w = Math.min(W * 0.21, 250) + 38;
    const ray = (i: number, left: boolean, slot: number, of: number) => [left ? w : W - w, rowY(slot, of) - 10, act[i].x, act[i].y];
    const tangles = (r: number[][]) => { let n = 0; for (let i = 0; i < r.length; i++) for (let j = 0; j < i; j++) if (crossing(r[i], r[j])) n++; return n; };
    const now = fresh ? 99 : tangles(ids.map((i) => ray(i, act[i].left, act[i].slot, act[i].of))); if (!now) return;
    const byX = [...ids].sort((a, b) => act[a].x - act[b].x); let best = { n: 1e9, cost: 1e9, put: [] as [number, boolean, number, number][] };
    for (const nl of new Set([Math.floor(ids.length / 2), Math.ceil(ids.length / 2)])) { const put: typeof best.put = []; let n = 0, cost = 0; for (const [set, left] of [[byX.slice(0, nl), true], [byX.slice(nl), false]] as const) { let top = { n: 1e9, cost: 1e9, p: [] as number[] }; for (const p of perms(set.length)) { const r = set.map((i, k) => ray(i, left, p[k], set.length)), c = tangles(r), d = r.reduce((q, [, a, , b]) => q + Math.abs(a - b), 0); if (c < top.n || (c === top.n && d < top.cost)) top = { n: c, cost: d, p }; } n += top.n; cost += top.cost; set.forEach((i, k) => put.push([i, left, top.p[k], set.length])); } if (n < best.n || (n === best.n && cost < best.cost)) best = { n, cost, put }; }
    if (best.n >= now) return;
    for (const [i, left, slot, of] of best.put) { const a = act[i], el = tags[i], set = () => { Object.assign(a, { left, slot, of }); el.classList.toggle('at-l', left); el.style.top = `${rowY(slot, of) - 23}px`; }; if (fresh || a.left === left) { if (fresh) { el.style.transition = 'none'; set(); el.offsetWidth; el.style.transition = ''; } else set(); } else if (!a.busy) { a.busy = true; el.style.opacity = '0'; setTimeout(() => { el.style.transition = 'none'; set(); el.offsetWidth; el.style.transition = ''; el.style.opacity = ''; a.busy = false; }, 190); } }
    fresh = false;
  };
  el.classList.add('has-leads');

  st.start((dt, t) => {
    const k = reduced ? 1 : 1 - Math.exp(-dt * 4.2);
    now.apart += (want.apart - now.apart) * k; now.glass += (want.glass - now.glass) * k;
    const e = now.apart;
    parts.forEach((o) => o.position.copy(o.userData.home).addScaledVector(o.userData.off, e));
    for (const m of shells) { m.opacity = 1 - now.glass * 0.86; const tr = now.glass > 0.01; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.depthWrite = now.glass < 0.4; }
    idle += dt;
    if (!drag) { yaw += vy; vy *= Math.exp(-dt * 5); if (idle > 3 && !reduced) yaw += dt * 0.09 * Math.min((idle - 3) / 2, 1); }
    body.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.012;
    body.rotation.z = reduced ? 0 : Math.sin(t * 0.6) * 0.012;
    const narrow = camera.aspect < 1.25 ? 1.25 / camera.aspect : 1;
    const r = base.r * (1 + e * (kind === 'auv' ? 0.3 : 0.5)) * (1 + (narrow - 1) * 0.8);
    camera.position.set(Math.cos(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, -Math.sin(yaw) * Math.cos(pitch) * r);
    const tx = kind === 'auv' ? 0 : e * 0.12;
    camera.lookAt(tx, kind === 'auv' ? e * 0.06 : 0, 0);
    shadow.position.set(tx, base.floor * (1 + e * 0.75), 0); shadow.scale.set(base.sh[0] * (1 + e * 0.5), base.sh[1] * (1 + e * 0.6), 1);
    const dv = want.drawn - now.drawn; now.drawn = reduced ? want.drawn : Math.abs(dv) < 0.004 ? want.drawn : now.drawn + Math.sign(dv) * Math.min(dt / 1.5, Math.abs(dv));
    // solid above the scan line, drawing below it
    const W0 = st.size.w, H0 = st.size.h, cut = Math.round(H0 * now.drawn);
    planPx.value.set(0.7 / W0, 0.7 / H0);
    renderer.setScissorTest(true);
    if (cut < H0) { camera.layers.set(REAL); renderer.setScissor(0, cut, W0, H0 - cut); renderer.render(scene, camera); }
    if (cut > 0) { camera.layers.set(PLAN); renderer.setScissor(0, 0, W0, cut); renderer.render(scene, camera); camera.layers.set(REAL); }
    renderer.setScissorTest(false);
    scan.style.opacity = cut > 0 && cut < H0 ? '1' : '0'; scan.style.transform = `translateY(${H0 - cut}px)`;

    if (roomy.matches) { tags.forEach((tag, i) => { const o = parts.get(tag.dataset.part!); if (!o || tag.hidden) return; o.localToWorld(v.copy(anchors.get(tag.dataset.part!)!)).project(camera); act[i].x = (v.x * 0.5 + 0.5) * st.size.w; act[i].y = (-v.y * 0.5 + 0.5) * st.size.h; }); if ((wait -= dt) < 0 || fresh) { wait = 0.3; arrange(); } }
    if (svg.clientWidth) {
      const W = st.size.w, H = st.size.h, R = canvas.getBoundingClientRect();
      tags.forEach((tag, i) => {
        const [l, d] = lines[i];
        const o = parts.get(tag.dataset.part!);
        if (tag.hidden || !o || !tag.offsetWidth) { l.setAttribute('points', ''); d.setAttribute('cx', '-9999'); return; }
        o.localToWorld(v.copy(anchors.get(tag.dataset.part!)!)).project(camera);
        const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        const b = tag.getBoundingClientRect(), left = act[i].left, see = act[i].busy ? '0' : ''; l.style.opacity = d.style.opacity = see;
        const sx = (left ? b.right + 10 : b.left - 10) - R.left, sy = b.top + 13 - R.top;
        l.setAttribute('points', `${sx},${sy} ${sx + (left ? 28 : -28)},${sy} ${x},${y}`);
        d.setAttribute('cx', `${x}`); d.setAttribute('cy', `${y}`);
      });
    }
  });
  el.classList.add('is-live');
}

const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  mount(e.target as HTMLElement).catch((err) => { console.error(err); e.target.classList.add('no-gl'); });
}), { rootMargin: '900px' });
document.querySelectorAll('[data-bay]').forEach((b) => io.observe(b));

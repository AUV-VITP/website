import * as THREE from 'three';
import { clamp01, loadBed, loadDat, loadVehicle, mix, stage, toWorld, waterEnv } from './three-kit';

/* Replay of mission_isonavi_s1 from the isonavi repo: the logged track, the soundings in the
   order they were made, and the sonar frames the simulator produces from the logged poses. */

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.querySelector<HTMLElement>('[data-mission]')!;
const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
const SPEED = 18;
const COL = { x: 0, y: 1, z: 2, roll: 3, pitch: 4, yaw: 5, ex: 6, ey: 7, alt: 8, cur: 9, err: 10, spd: 11, th: 12, ph: 20, lock: 21 };
const PHASES = ['Deploy', 'Lock on', 'Search', 'Inspect', 'Return'];
const STORY = [
  'Drops from the surface to working depth.',
  'Finds the riverbed with its doppler log and plans a route from what it sees.',
  'Sweeps the search box in lines nine metres apart, mapping as it goes.',
  'Circles two bridge piers to measure the holes the flood has cut around them.',
  'Flies back to where it started. No GPS the whole way.',
];

async function boot() {
  const [bed, tb, sb, info, atlas, veh, sheet] = await Promise.all([
    loadBed(), loadDat('/data/track.dat'), loadDat('/data/soundings.dat'),
    fetch('/data/scene.json').then((r) => r.json()), fetch('/data/sonar-atlas.json').then((r) => r.json()), loadVehicle(),
    new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = '/data/sonar-atlas.webp'; }),
  ]);
  const [, n] = new Uint32Array(tb, 0, 2);
  const T = new Float32Array(tb, 8);
  const val = (c: number, f: number) => { const i = Math.min(f | 0, n - 2), k = f - i; return T[c * n + i] * (1 - k) + T[c * n + i + 1] * k; };
  // height over the bed comes from the site grid: the logged altimeter drops out with the doppler log
  for (let i = 0; i < n; i++) T[COL.alt * n + i] = T[2 * n + i] - bed.at(T[i], T[n + i]);
  const END = (n - 1) / 2; // two samples a second
  const phaseAt = (f: number) => Math.min(T[COL.ph * n + Math.min(Math.round(f), n - 1)], 4);

  /* ---- scene ---- */
  const st = stage($('canvas.world'), { alpha: true });
  const { renderer, camera } = st;
  const scene = new THREE.Scene();
  scene.environment = waterEnv(renderer);
  camera.fov = 34;

  const dv = new DataView(sb), m = dv.getUint32(0, true);
  const pos = new Float32Array(m * 3), pg = new Float32Array(m), hard = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    pos[i * 3] = (dv.getUint16(4 + i * 2, true) / 65535) * 140 - 70;
    pos[i * 3 + 2] = -((dv.getUint16(4 + (m + i) * 2, true) / 65535) * 110 - 55);
    pos[i * 3 + 1] = (dv.getUint16(4 + (2 * m + i) * 2, true) / 65535) * 24 - 20;
    pg[i] = info.pings[dv.getUint16(4 + (3 * m + i) * 2, true)];
    const k = dv.getUint8(4 + m * 8 + i); hard[i] = k >= 4 ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(pg, 1));
  g.setAttribute('aHard', new THREE.BufferAttribute(hard, 1));
  const U = { uT: { value: 0 }, uScale: { value: 1 }, uDpr: { value: st.size.dpr } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: U,
    vertexShader: /* glsl */ `
      attribute float aT,aHard; uniform float uT,uScale,uDpr; varying vec4 vC;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.); float a=uT-aT;
        if(a<0.){ gl_Position=vec4(2.); gl_PointSize=0.; return; }
        float fresh=exp(-a*.12), d=smoothstep(-16.8,-7.,position.y);
        vec3 c=mix(vec3(.004,.10,.22),vec3(.03,.34,.52),smoothstep(0.,.45,d)); c=mix(c,vec3(.45,.82,.92),smoothstep(.4,1.,d));
        c=mix(c,vec3(1.,.36,.04),aHard); c+=mix(vec3(.5,.8,.9),vec3(.5,.3,.1),aHard)*fresh;
        vC=vec4(c,.62+.3*fresh+.3*aHard); gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(uScale*(.2+.1*aHard+.16*fresh)/-mv.z,1.2,6.)*uDpr;
      }`,
    fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(.5,.25,d));
      #include <colorspace_fragment>
    }`,
  }));
  pts.frustumCulled = false; scene.add(pts);
  st.onResize(() => { U.uScale.value = st.size.h / (2 * Math.tan((camera.fov * Math.PI) / 360)); });

  // track: full route faint, flown part bright
  const tp = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { tp[i * 3] = T[i]; tp[i * 3 + 1] = T[2 * n + i]; tp[i * 3 + 2] = -T[n + i]; }
  const flown = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(tp, 3));
  const line = new THREE.Line(flown, new THREE.LineBasicMaterial({ color: 0xeaf5f8, transparent: true, opacity: 0.95, toneMapped: false }));
  line.frustumCulled = false;
  const ghost = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(tp, 3)), new THREE.LineBasicMaterial({ color: 0x9dbccb, transparent: true, opacity: 0.14, toneMapped: false }));
  scene.add(ghost, line);

  const ship = new THREE.Group(); veh.root.scale.setScalar(5.5); ship.add(veh.root); scene.add(ship);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.position.set(-20, 60, 30); scene.add(sun);
  // the sonar's 130 degree fan, 45 m deep in the log; drawn shorter so the map stays readable
  const fanG = new THREE.CircleGeometry(24, 48, -Math.PI * 65 / 180, Math.PI * 130 / 180); fanG.rotateX(-Math.PI / 2);
  const fan = new THREE.Mesh(fanG, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying float r; void main(){ r=length(position.xz)/24.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float r; uniform float uK; void main(){ float w=exp(-pow((r-uK)*9.,2.)); gl_FragColor=vec4(1.,.6,.22,(1.-r)*.12+w*.4*(1.-uK)); }',
  }));
  fan.position.y = -0.4; ship.add(fan);

  /* ---- sonar display ---- */
  const sc = $<HTMLCanvasElement>('canvas.fan'), W = 360, H = 226; sc.width = W; sc.height = H;
  const ctx = sc.getContext('2d')!, off = document.createElement('canvas'); off.width = atlas.w; off.height = atlas.h;
  const octx = off.getContext('2d', { willReadFrequently: true })!;
  const lut = new Int32Array(W * H).fill(-1), half = (atlas.fov / 2) * (Math.PI / 180);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / (W / 2 - 2) * Math.sin(half), dy = (H - 4 - y) / (W / 2 - 2) * Math.sin(half);
    const r = Math.hypot(dx, dy), b = Math.atan2(dx, dy);
    if (r > 1 || r < 0.02 || Math.abs(b) > half) continue;
    lut[y * W + x] = Math.min(atlas.h - 1, (r * atlas.h) | 0) * atlas.w + Math.min(atlas.w - 1, ((-b / half * 0.5 + 0.5) * atlas.w) | 0);
  }
  const ramp = new Uint8ClampedArray(256 * 3), stops = [[0, 2, 32, 48], [0.35, 4, 62, 96], [0.6, 40, 128, 168], [0.78, 255, 138, 31], [1, 255, 240, 205]];
  for (let i = 0; i < 256; i++) { const t = i / 255; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++; const [a, ...c] = stops[k], [b, ...d] = stops[k + 1], q = (t - a) / (b - a); for (let j = 0; j < 3; j++) ramp[i * 3 + j] = c[j] + (d[j] - c[j]) * q; }
  const times = atlas.pings.map((i: number) => info.pings[i]);
  const out = ctx.createImageData(W, H);
  let shown = -2;
  const drawSonar = (t: number) => {
    let i = -1; while (i + 1 < times.length && times[i + 1] <= t) i++;
    if (i === shown) return; shown = i;
    if (i >= 0) octx.drawImage(sheet, (i % atlas.cols) * atlas.w, Math.floor(i / atlas.cols) * atlas.h, atlas.w, atlas.h, 0, 0, atlas.w, atlas.h);
    const src = i >= 0 ? octx.getImageData(0, 0, atlas.w, atlas.h).data : null;
    for (let p = 0; p < lut.length; p++) { const l = lut[p], q = p * 4; if (l < 0) { out.data[q + 3] = 0; continue; } const v = src ? src[l * 4] : 0; out.data[q] = ramp[v * 3]; out.data[q + 1] = ramp[v * 3 + 1]; out.data[q + 2] = ramp[v * 3 + 2]; out.data[q + 3] = 255; }
    ctx.putImageData(out, 0, 0);
  };

  /* ---- profile scrubber ---- */
  const svg = $<SVGSVGElement>('svg.profile'), scrub = $('.scrub');
  const X = (i: number) => (i / (n - 1)) * 1000, Y = (z: number) => ((-z - 1.5) / 16.5) * 100;
  let dv1 = '', bd = 'M0 100';
  for (let i = 0; i < n; i += 4) { dv1 += `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(T[2 * n + i]).toFixed(1)}`; bd += `L${X(i).toFixed(1)} ${Math.min(100, Y(T[2 * n + i] - T[COL.alt * n + i])).toFixed(1)}`; }
  svg.querySelector('.bed')!.setAttribute('d', bd + 'L1000 100Z');
  svg.querySelectorAll('.path').forEach((p) => p.setAttribute('d', dv1));
  const starts = PHASES.map((_, p) => { let i = 0; while (i < n && phaseAt(i) < p) i++; return i / (n - 1); });
  root.querySelectorAll<HTMLElement>('[data-phase]').forEach((b, p) => { b.style.setProperty('--x', `${starts[p] * 100}%`); b.addEventListener('click', () => { seek(starts[p] * END + 0.5); play(true); }); });

  /* ---- state ---- */
  let t = 150, playing = false, yaw = -2.2, pitch = 0.72, drag = false, lx = 0, ly = 0, yawV = 0, touched = false;
  const seek = (s: number) => { t = Math.min(Math.max(s, 0), END); };
  const btn = $<HTMLButtonElement>('.play');
  const play = (on: boolean) => { if (on && t >= END - 0.1) t = 0; playing = on; btn.setAttribute('aria-label', on ? 'Pause' : 'Play'); btn.classList.toggle('on', on); };
  btn.addEventListener('click', () => { touched = true; play(!playing); });
  const toT = (e: PointerEvent) => { const r = scrub.getBoundingClientRect(); seek(clamp01((e.clientX - r.left) / r.width) * END); };
  let was = false;
  scrub.addEventListener('pointerdown', (e) => { touched = true; was = playing; play(false); scrub.setPointerCapture(e.pointerId); toT(e); });
  scrub.addEventListener('pointermove', (e) => { if (scrub.hasPointerCapture(e.pointerId)) toT(e); });
  scrub.addEventListener('pointerup', () => { if (was) play(true); });
  scrub.addEventListener('keydown', (e) => { const d = { ArrowRight: 10, ArrowLeft: -10, PageUp: 60, PageDown: -60 }[e.key]; if (d) { seek(t + d); e.preventDefault(); } });
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; yawV = (e.clientX - lx) * 0.005; yaw += yawV; if (e.pointerType === 'mouse') pitch = Math.min(1.5, Math.max(0.25, pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; });
  ['pointerup', 'pointercancel'].forEach((k) => cv.addEventListener(k, () => { drag = false; }));
  new IntersectionObserver(([e]) => { if (!touched && !reduced) play(e.isIntersecting); else if (!e.isIntersecting) play(false); }, { threshold: 0.35 }).observe($('.stage'));
  if (reduced) t = 655;

  /* ---- labels pinned to the piers ---- */
  const pins = [...root.querySelectorAll<HTMLElement>('[data-pin]')].map((el) => ({ el, at: toWorld(0, +el.dataset.pin!, -3.2), from: +el.dataset.from! }));

  const out2 = Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-v]')].map((e) => [e.dataset.v!, e]));
  const bars = [...root.querySelectorAll<HTMLElement>('.thr i')];
  const head = $('.head-line'), story = $('.story'), phaseName = $('.phase-name');
  let lastPhase = -1, lastText = 0;
  const look = new THREE.Vector3(8, -11, 0), v = new THREE.Vector3(), lock = { v: 1 };
  const clip = svg.querySelector('#flown rect')!;

  st.start((dt, now) => {
    if (playing) { t += dt * SPEED; if (t >= END) { t = END; play(false); } }
    const f = t * 2;
    U.uT.value = t;
    flown.setDrawRange(0, Math.max(2, Math.ceil(f)));
    ship.position.copy(toWorld(val(0, f), val(1, f), val(2, f)));
    ship.rotation.set(val(COL.roll, f), val(COL.yaw, f), -val(COL.pitch, f), 'YZX');
    (fan.material as THREE.ShaderMaterial).uniforms.uK.value = (now * 0.6) % 1;
    fan.visible = t > 19 && t < 746;

    if (!drag) { yaw += yawV; yawV *= Math.exp(-dt * 5); if (playing) yaw += dt * 0.018; }
    const wide = camera.aspect > 1.2;
    look.lerp(v.set(mix(8, ship.position.x, 0.3), -11, mix(wide ? 2 : 0, ship.position.z, 0.3)), 1 - Math.exp(-dt * 1.2));
    const R = wide ? 92 : 150;
    camera.position.set(look.x + Math.cos(yaw) * Math.cos(pitch) * R, look.y + Math.sin(pitch) * R, look.z - Math.sin(yaw) * Math.cos(pitch) * R);
    camera.lookAt(look);
    if (wide) camera.setViewOffset(st.size.w, st.size.h, st.size.w * 0.07, st.size.h * 0.05, st.size.w, st.size.h); else camera.clearViewOffset();
    renderer.render(scene, camera);

    for (const p of pins) {
      const on = t >= p.from; p.el.classList.toggle('on', on);
      if (on) { v.copy(p.at).project(camera); p.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * st.size.w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * st.size.h).toFixed(1)}px)`; }
    }
    const k = t / END;
    head.style.left = `${k * 100}%`; clip.setAttribute('width', `${k * 1000}`);
    const ph = phaseAt(f);
    if (ph !== lastPhase) { lastPhase = ph; phaseName.textContent = PHASES[ph]; story.textContent = STORY[ph]; root.querySelectorAll('[data-phase]').forEach((b, i) => b.toggleAttribute('data-on', i === ph)); }
    if (now - lastText > 0.1) {
      lastText = now;
      const s = Math.round(t), at = T[COL.lock * n + Math.min(Math.round(f), n - 1)];
      lock.v = at;
      out2.time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      out2.depth.textContent = (-val(2, f)).toFixed(1);
      out2.alt.textContent = val(COL.alt, f).toFixed(1);
      out2.cur.textContent = val(COL.cur, f).toFixed(1);
      out2.err.textContent = String(Math.round(val(COL.err, f) * 100));
      bars.forEach((b, i) => { const q = val(COL.th + i, f) / 120; b.style.setProperty('--q', String(Math.max(-1, Math.min(1, q)))); });
      scrub.setAttribute('aria-valuenow', String(s)); scrub.setAttribute('aria-valuetext', `${out2.time.textContent}, ${PHASES[ph]}`);
      drawSonar(t);
    }
  });
  root.classList.add('is-live');
  (window as any).__mission = { seek: (s: number) => { touched = true; play(false); seek(s); } };
}
new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); boot().catch((e) => { console.error(e); root.classList.add('no-gl'); }); } }, { rootMargin: '1200px' }).observe(root);

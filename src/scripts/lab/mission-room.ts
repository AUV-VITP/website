import * as THREE from 'three';
import { ramp } from '../three-kit';
import type { compositor } from './compositor';
import { SITES, type Site } from './sites';
import type { buildWorld } from './world';

/* Fly a mission. Pick a place, or click the seabed, and the vehicle goes there. Arriving at a site draws it. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOCK = new THREE.Vector3(24, 3.9, -2.2);
const NAMES: Record<string, string> = { frame: 'the instrument frame', boat: 'the sunken boat', pipe: 'the pipeline', pier: 'the bridge pier' };
const MAP = { x0: 15, x1: 49, z0: -20, z1: 20 };

export function buildMission(root: HTMLElement, canvas: HTMLCanvasElement, w: ReturnType<typeof buildWorld>, camera: THREE.PerspectiveCamera, fx: ReturnType<typeof compositor>) {
  const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!; const state = { active: false };
  // where you asked it to go
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.9, 0.2), transparent: true, side: THREE.DoubleSide, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.visible = false; w.scene.add(mark);

  // sheet on the console: contours of the same ground the vehicle is flying over
  const map = $<HTMLCanvasElement>('canvas.map'), mc = map.getContext('2d')!; const MW = (map.width = 480), MH = (map.height = 300);
  const toMap = (x: number, z: number): [number, number] => [((z - MAP.z0) / (MAP.z1 - MAP.z0)) * MW, MH - ((x - MAP.x0) / (MAP.x1 - MAP.x0)) * MH];
  const base = document.createElement('canvas'); base.width = MW; base.height = MH; { const b = base.getContext('2d')!, im = b.createImageData(MW, MH), f = new Float32Array(MW * MH);
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) f[j * MW + i] = w.ground(MAP.x0 + (1 - j / MH) * (MAP.x1 - MAP.x0), MAP.z0 + (i / MW) * (MAP.z1 - MAP.z0));
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const k = j * MW + i, v = f[k]; let a = 0; if (i + 1 < MW && j + 1 < MH) for (const n of [f[k + 1], f[k + MW]]) { if (Math.floor(v / 0.4) !== Math.floor(n / 0.4)) a = Math.max(a, 0.3); if (Math.floor(v / 2) !== Math.floor(n / 2)) a = 0.7; } if (i % 60 === 0 || j % 60 === 0) a = Math.max(a, 0.13); im.data.set([10 + a * 170, 64 + a * 160, 128 + a * 127, 255], k * 4); } b.putImageData(im, 0, 0); }

  const pos = DOCK.clone(), vel = new THREE.Vector3(), head = new THREE.Vector3(1, 0, 0), goal = DOCK.clone(), face = new THREE.Vector3(30, 4, 0);
  let site: Site | null = null, arrived = true, auto = !reduced, wait = 2.2, lensT = 0, home = true; const trail: [number, number][] = [], done = new Set<string>(); let trailT = 0;
  const status = $('[data-status]'), cards = [...root.querySelectorAll<HTMLElement>('[data-site-card]')], btns = [...root.querySelectorAll<HTMLButtonElement>('[data-go]')];
  let said = ''; const say = (s: string) => { if (s !== said) { said = s; status.textContent = s; } };
  const show = (id: string | null) => cards.forEach((c) => c.classList.toggle('on', c.dataset.siteCard === id));
  const go = (id: string) => {
    show(null); lensT = 0; arrived = false; home = id === 'home'; site = SITES.find((s) => s.id === id) ?? null; btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.go === id)));
    if (site) { const l = Math.hypot(...site.from); goal.set(site.x + (site.from[0] / l) * site.stand, 0, site.z + (site.from[1] / l) * site.stand); goal.y = w.ground(goal.x, goal.z) + Math.max(site.y, 1.7) + 0.5; face.set(site.x, goal.y - 0.4, site.z); mark.visible = false; }
    else { goal.copy(DOCK); face.set(30, 4, 0); mark.visible = false; }
  };
  const point = (x: number, z: number) => { show(null); lensT = 0; site = null; home = false; arrived = false; goal.set(THREE.MathUtils.clamp(x, 17.5, 47), 0, THREE.MathUtils.clamp(z, -19, 19)); goal.y = w.ground(goal.x, goal.z) + 1.9; face.set(NaN, 0, 0); mark.position.set(goal.x, w.ground(goal.x, goal.z) + 0.12, goal.z); mark.visible = true; btns.forEach((b) => b.setAttribute('aria-pressed', 'false')); };
  btns.forEach((b) => b.addEventListener('click', () => { auto = false; go(b.dataset.go!); }));
  const ray = new THREE.Raycaster(), seabed = w.scene.children.find((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.type === 'PlaneGeometry')!;
  canvas.addEventListener('click', (e) => { if (!state.active) return; const r = canvas.getBoundingClientRect(); ray.layers.set(0); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)), camera); const h = ray.intersectObject(seabed, false)[0]; if (h && h.distance < 60) { auto = false; point(h.point.x, h.point.z); } });
  map.addEventListener('click', (e) => { const r = map.getBoundingClientRect(); auto = false; point(MAP.x0 + (1 - (e.clientY - r.top) / r.height) * (MAP.x1 - MAP.x0), MAP.z0 + ((e.clientX - r.left) / r.width) * (MAP.z1 - MAP.z0)); });


  const d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), look = new THREE.Vector3(30, 3.4, 0), v = new THREE.Vector3(); let bank = 0, spd = 0, near = 0;
  const PIER = SITES[3];
  const update = (dt: number, t: number, active: boolean) => {
    state.active = active; mark.visible = mark.visible && active;
    if (active && auto) { wait -= dt; if (wait < 0 && arrived) { const n = ['pier', 'boat', 'pipe', 'frame'].find((x) => !done.has(x)); if (n) { go(n); wait = 9; } else { go('home'); auto = false; } } }
    // steer: seek the goal, slow down near it, keep off the ground and round the pier
    d.copy(goal).sub(pos); const dist = d.length(); const want = Math.min(4.6, dist * 0.95); if (dist > 0.01) d.multiplyScalar(want / dist);
    v.set(pos.x - PIER.x, 0, pos.z - PIER.z); const pd = v.length(); if (pd < 5.2) d.addScaledVector(v.normalize(), (5.2 - pd) * 1.8);
    vel.lerp(d, 1 - Math.exp(-dt * 1.5)); pos.addScaledVector(vel, dt); const floor = w.ground(pos.x, pos.z) + 1.5; if (pos.y < floor) pos.y += (floor - pos.y) * Math.min(dt * 4, 1);
    spd = vel.length();
    if (dist > 2.6) v.copy(vel).setY(vel.y * 0.6).normalize(); else if (!Number.isNaN(face.x)) v.copy(face).sub(pos).normalize(); else v.copy(head).setY(0).normalize();
    const before = Math.atan2(head.z, head.x); head.lerp(v, 1 - Math.exp(-dt * 2)).normalize(); let turn = Math.atan2(head.z, head.x) - before; if (turn > 3) turn -= 6.283; if (turn < -3) turn += 6.283;
    bank += (THREE.MathUtils.clamp((turn / Math.max(dt, 0.001)) * 0.35, -0.5, 0.5) - bank) * Math.min(dt * 3, 1);
    right.crossVectors(head, up).normalize(); m4.makeBasis(head, new THREE.Vector3().crossVectors(right, head), right); q.setFromRotationMatrix(m4); w.auv.root.quaternion.copy(q); w.auv.root.rotateX(bank); w.auv.root.position.copy(pos); if (!reduced) w.auv.root.position.y += Math.sin(t * 0.9) * 0.07;
    if (!arrived && dist < 0.7) { arrived = true; if (site) { done.add(site.id); root.querySelector(`[data-go="${site.id}"]`)?.classList.add('seen'); show(site.id); lensT = 0.001; wait = 7; } }
    if (arrived) say(site ? `At ${NAMES[site.id]}. ${done.size} of 4 visited.` : home ? (done.size === 4 ? 'Back at the lab. All four visited.' : 'Waiting at the lab.') : 'Holding position.'); else say(`${site ? `Going to ${NAMES[site.id]}` : home ? 'Coming home' : 'Going there'}, ${Math.max(1, Math.round(dist))} m to go`);
    // what the person at the window is watching
    look.lerp(v.copy(pos).lerp(site ? d.set(site.x, site.y + 0.6, site.z) : pos, 0.35), 1 - Math.exp(-dt * 1.6)); near += ((site || !home ? 1 : 0) - near) * (1 - Math.exp(-dt * 1.1));
    if (mark.visible) { mark.scale.setScalar(1 + (reduced ? 0 : (t % 1.2) / 1.2)); (mark.material as THREE.Material).opacity = arrived ? 0 : 1 - (t % 1.2) / 1.3; }
    // map
    trailT += dt; if (trailT > 0.12 && spd > 0.15) { trailT = 0; trail.push(toMap(pos.x, pos.z)); if (trail.length > 900) trail.shift(); }
    mc.drawImage(base, 0, 0); mc.lineJoin = 'round'; mc.strokeStyle = '#ff9a3d'; mc.lineWidth = 2.5; mc.beginPath(); trail.forEach(([x, y], i) => (i ? mc.lineTo(x, y) : mc.moveTo(x, y))); mc.stroke();
    for (const s of SITES) { const [x, y] = toMap(s.x, s.z); mc.beginPath(); mc.arc(x, y, 9, 0, 7); mc.fillStyle = done.has(s.id) ? '#ff8a1f' : '#0a4080'; mc.fill(); mc.strokeStyle = '#e6f3ff'; mc.lineWidth = 2.5; mc.stroke(); }
    if (!arrived) { const [x, y] = toMap(goal.x, goal.z), [a, b] = toMap(pos.x, pos.z); mc.setLineDash([5, 6]); mc.strokeStyle = '#e6f3ff'; mc.lineWidth = 1.5; mc.beginPath(); mc.moveTo(a, b); mc.lineTo(x, y); mc.stroke(); mc.setLineDash([]); }
    const [ax, ay] = toMap(pos.x, pos.z); mc.save(); mc.translate(ax, ay); mc.rotate(Math.atan2(-head.x, head.z)); mc.beginPath(); mc.moveTo(14, 0); mc.lineTo(-9, 8); mc.lineTo(-5, 0); mc.lineTo(-9, -8); mc.closePath(); mc.fillStyle = '#fff'; mc.fill(); mc.strokeStyle = '#04223c'; mc.lineWidth = 2; mc.stroke(); mc.restore();
    return { look, near, spd };
  };
  /** the lens that draws a site once the vehicle is there */
  const lens = (dt: number, tall: boolean) => { if (lensT > 0 && site && state.active) { lensT += dt; const r = site.size * ramp(lensT, 0.1, 1.1) * (1 - ramp(lensT, 5.2, 6.2)); v.set(site.x, site.y + (site.id === 'pier' ? 0.6 : 0.2), site.z).project(camera); fx.u.uLens.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, r < 0.004 ? 0 : r * (tall ? 0.75 : 1.15)); return r >= 0.004; } return false; };
  (window as any).__obs = { go: (i: string) => { auto = false; go(i); } };
  return { update, lens };
}

import * as THREE from 'three';
import { waterEnv } from '../three-kit';
import { buildAuv } from './auv';
import { beam, backdrop, fish, makeGround, rocks, seabed, snow, SUN, water, weed, wetAll } from './water';
import { buildStation } from './station';

const spread = (n: number, from: number, range: number, skip: (x: number, z: number) => boolean) => {
  const out: [number, number, number][] = [];
  for (let i = 0; out.length < n && i < n * 6; i++) { const a = i * 2.39996, d = from + ((i * 7.31) % range), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.85 + 3; if (!skip(x, z)) out.push([x, z, 0.35 + ((i * 13) % 10) / 8]); }
  return out;
};

/** Broken stone gathered around the big rocks. */
const clusters = (n: number, skip: (x: number, z: number) => boolean) => { const big = spread(58, 12, 34, skip); return Array.from({ length: n }, (_, i) => { const [x, z, s] = big[i % big.length], a = i * 2.4, d = s * (0.8 + ((i * 37) % 23) / 12); return [x + Math.cos(a) * d, z + Math.sin(a) * d, 0.05 + (((i * 29) % 17) / 17) ** 2 * 0.26] as [number, number, number]; }); };

/** The outside of the lab, shared by the arrival and the observation room. */
export function buildWorld(renderer: THREE.WebGLRenderer, o: { small: boolean; keepClear?: (x: number, z: number) => boolean; flats?: [number, number, number][]; dip?: (x: number, z: number) => number; sunAt?: [number, number, number]; fishAt?: [number, number, number] }) {
  const scene = new THREE.Scene();
  scene.environment = waterEnv(renderer, '#9fd6e8', '#2b6f8c', '#15303a'); scene.environmentIntensity = 0.5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const level = makeGround([[0, 2, 15], [12, 0, 6], [-10, 0, 6], ...(o.flats ?? [])]);
  const ground = (x: number, z: number) => level(x, z) - (o.dip?.(x, z) ?? 0);
  const near = (x: number, z: number) => (Math.abs(x) < 15.5 && Math.abs(z) < 5) || Math.hypot(x, z - 7) < 7 || !!o.keepClear?.(x, z);
  scene.add(backdrop(), seabed(ground, 190, o.small ? 170 : 260), rocks(ground, spread(o.small ? 34 : 58, 12, 34, near)), rocks(ground, clusters(o.small ? 160 : 420, near), 7, 5), weed(ground, spread(o.small ? 40 : 110, 10, 33, near)));
  const flakes = snow(o.small ? 450 : 1000); scene.add(flakes);
  const lab = buildStation(ground); wetAll(lab.root, 0.8, 'plate'); scene.add(lab.root);
  const auv = buildAuv(); wetAll(auv.root, 0.7, 'paint'); auv.root.traverse((c) => { if ((c as THREE.Mesh).isMesh && !c.userData.plan) c.castShadow = true; }); scene.add(auv.root);
  for (const s of [1, -1]) { const b = beam(5.5, 0.04, 0.75, 0xd8efff, 0.42); b.rotation.z = Math.PI / 2 - 0.1; b.position.set(1.4, -0.06, s * 0.425); auv.root.add(b); }
  const head = new THREE.PointLight(0xdff2ff, 9, 8, 1.8); head.position.set(2.5, -0.1, 0); auv.root.add(head);
  const school = fish(o.small ? 34 : 70, new THREE.Vector3(...(o.fishAt ?? [-7, 10, 4]))); scene.add(school);
  const sun = new THREE.DirectionalLight(0xd9efe9, 4.2); sun.position.copy(SUN).multiplyScalar(36.8); if (o.sunAt) { sun.target.position.set(...o.sunAt); sun.position.add(sun.target.position); scene.add(sun.target); } sun.castShadow = true; sun.shadow.mapSize.setScalar(o.small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, far: 80 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun);
  const tick = (dt: number, t: number, thrust = 1) => {
    water.uT.value = t; school.userData.tick(t); auv.spin(dt, thrust);
    lab.beacon.visible = t % 2.4 < 0.35;
  };
  return { scene, ground, lab, auv, sun, flakes, tick };
}

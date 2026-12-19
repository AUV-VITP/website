import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Slower devices start at a lower resolution. Phones get the lighter set too: half-size textures and fewer particles. ?lite=1 and ?lite=0 force it, for testing. */
const force = new URLSearchParams(location.search).get('lite'), hw = navigator as any;
const weak = force ? force === '1' : (hw.deviceMemory ?? 8) <= 4 || (hw.hardwareConcurrency ?? 8) <= 4;
export const lite = force ? weak : weak || Math.min(innerWidth, innerHeight) < 600;

/** Simulation frame (x downstream, y across, z up) to three's y-up frame. */
export const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** The .dat files are gzipped so size does not depend on how the host compresses binaries. */
const cache = new Map<string, Promise<ArrayBuffer>>();
export function loadDat(url: string) {
  if (!cache.has(url)) {
    cache.set(url, (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      const raw = await res.arrayBuffer();
      const head = new Uint8Array(raw, 0, 2);
      if (head[0] !== 0x1f || head[1] !== 0x8b) return raw; // host already inflated it
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    })());
  }
  return cache.get(url)!;
}

export async function loadBed() {
  const buf = await loadDat('/data/bed.dat');
  const [nx, ny] = new Uint16Array(buf, 0, 2);
  const mm = new Uint16Array(buf, 4, nx * ny);
  const at = (x: number, y: number) => {
    const u = Math.min(Math.max((x + 70) * 2, 0), nx - 1.001), v = Math.min(Math.max((y + 55) * 2, 0), ny - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * nx + i;
    return -((mm[k] * (1 - fu) + mm[k + 1] * fu) * (1 - fv) + (mm[k + nx] * (1 - fu) + mm[k + nx + 1] * fu) * fv) / 1000;
  };
  return { nx, ny, mm, at };
}

/** Finishes for the CAD parts. Base colours come from the CAD assembly itself. */
const finish = (n: string): THREE.MeshPhysicalMaterialParameters => {
  if (n === 'hull') return { color: 0xff6a04, roughness: 0.36, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18 };
  if (n === 'acoustic_window') return { color: 0x0b3a5a, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 };
  if (/^(pylon|fin|antenna)/.test(n)) return { color: 0xe85a02, roughness: 0.45, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.35 };
  if (/^(thruster|esc|inertial)/.test(n)) return { color: 0x20262d, roughness: 0.5, metalness: 0.3 };
  if (n === 'battery') return { color: 0x2c6b46, roughness: 0.55 };
  if (n === 'electronics') return { color: 0x14705a, roughness: 0.5 };
  if (/^(trim_ballast|drop_weight)/.test(n)) return { color: 0x565d66, roughness: 0.55, metalness: 0.5 };
  return { color: 0xaab4bb, roughness: 0.32, metalness: 0.85 };
};

let vehicle: Promise<THREE.Group> | null = null;
export async function loadVehicle() {
  vehicle ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/isonavi-1.glb').then((g) => g.scene);
  const root = (await vehicle).clone(true);
  const mats = new Map<string, THREE.MeshPhysicalMaterial>();
  const parts = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = o.name || o.parent?.name || '';
    const key = JSON.stringify(finish(name));
    if (!mats.has(key)) mats.set(key, new THREE.MeshPhysicalMaterial(finish(name)));
    m.material = mats.get(key)!;
    parts.set(name, o);
  });
  return { root, parts, mats: [...mats.values()] };
}

/** A small studio: soft light from the surface, dark below. */
export function waterEnv(renderer: THREE.WebGLRenderer, top = '#bfe8ff', mid = '#1b5f80', low = '#02141f') {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) } },
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; uniform vec3 a,b,c; void main(){ vec3 k=mix(c,b,smoothstep(-.7,.35,p.y)); k=mix(k,a*3.2,smoothstep(.55,.95,p.y)); k+=a*1.4*smoothstep(.93,1.,dot(p,normalize(vec3(-.6,.35,.7)))); gl_FragColor=vec4(k,1.); }',
  });
  scene.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.03).texture;
  pm.dispose(); geo.dispose(); mat.dispose();
  return tex;
}

/** Resize + on-screen-only render loop. */
export function stage(canvas: HTMLCanvasElement, opts: { alpha?: boolean; maxDpr?: number } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: opts.alpha ?? false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const dpr = Math.min(devicePixelRatio, weak ? 1.1 : opts.maxDpr ?? 1.75), least = lite ? 0.65 : 0.85;
  renderer.setPixelRatio(dpr);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 260);
  const size = { w: 1, h: 1, dpr };
  const fit: (() => void)[] = [];
  const resize = () => {
    size.w = Math.max(canvas.clientWidth, 1); size.h = Math.max(canvas.clientHeight, 1);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    fit.forEach((f) => f());
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  let on = false, last = 0, slow = 0, seen = 0;
  // if frames run long, trade resolution for smoothness
  const pace = (ms: number) => {
    if (ms > 120 || document.hidden) { seen = 0; return; }
    if (++seen < 40) return;
    slow += (ms - slow) * 0.06;
    if (seen > 90 && slow > 19 && size.dpr > least) { size.dpr = Math.max(least, size.dpr * 0.85); renderer.setPixelRatio(size.dpr); resize(); seen = 0; slow = 0; }
  };
  const start = (frame: (dt: number, t: number) => void) => {
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; }, { rootMargin: '80px' });
    io.observe(canvas);
    renderer.setAnimationLoop((ms) => {
      const raw = ms - last, dt = Math.min(raw / 1000, 0.05); last = ms;
      if (on) { pace(raw); frame(dt, ms / 1000); } else seen = 0;
    });
  };
  return { renderer, camera, size, start, onResize: (f: () => void) => { fit.push(f); f(); } };
}

/** Prepare every material while the page stays responsive. The scenes are drawn into float targets, so compile for one. */
export async function warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); renderer.setRenderTarget(t); const done = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await done; t.dispose();
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ramp = (v: number, a: number, b: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

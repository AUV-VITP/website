/* Optional sound, made in the browser so there is nothing to download. Off until the visitor turns it on; the choice is remembered.
   Outside: moving water. Inside the lab (html[data-inside]): the same water through the hull, with a quiet hum. */
let ctx: AudioContext | null = null, master: GainNode, tone: BiquadFilterNode, hum: GainNode, noise: AudioBuffer, timer = 0;
const KEY = 'sound', html = document.documentElement;
const load = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };
let on = load();

function build() {
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  noise = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = noise.getChannelData(c); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k); } }
  const n = loop(noise, 1), slow = ctx.createOscillator(), depth = ctx.createGain(); tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 520; slow.frequency.value = 0.07; depth.gain.value = 140; slow.connect(depth).connect(tone.frequency); slow.start();
  const bed = ctx.createGain(); bed.gain.value = 0.5; n.connect(tone).connect(bed).connect(master);
  hum = ctx.createGain(); hum.gain.value = 0; for (const [f, g] of [[55, 0.05], [110.4, 0.022], [164.2, 0.009]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = f; v.gain.value = g; o.connect(v).connect(hum); o.start(); } hum.connect(master);
}
const loop = (b: AudioBuffer, rate: number) => { const s = ctx!.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = b.duration - 4000 / b.sampleRate; s.playbackRate.value = rate; s.start(); return s; };
const place = () => { if (!ctx) return; const inside = html.hasAttribute('data-inside'), t = ctx.currentTime; tone.frequency.setTargetAtTime(inside ? 190 : 520, t, 0.6); hum.gain.setTargetAtTime(inside ? 1 : 0, t, 0.8); };
/** a few bubbles, and now and then a far-off sonar ping */
function life() {
  if (!ctx || !on) return; const t = ctx.currentTime, inside = html.hasAttribute('data-inside');
  if (Math.random() < 0.7) { const n = 3 + Math.floor(Math.random() * 5); let w = t; for (let i = 0; i < n; i++) { w += 0.05 + Math.random() * 0.13; const o = ctx.createOscillator(), g = ctx.createGain(), f = 380 + Math.random() * 620; o.frequency.setValueAtTime(f, w); o.frequency.exponentialRampToValueAtTime(f * 1.9, w + 0.07); g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(inside ? 0.006 : 0.02, w + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.09); o.connect(g).connect(master); o.start(w); o.stop(w + 0.1); } }
  else { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1240; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4); o.connect(g).connect(master); o.start(t); o.stop(t + 2.5); }
  timer = window.setTimeout(life, 5000 + Math.random() * 9000);
}
/** air rushing past as a door slides, then the soft knock when it stops */
export function doorSound(length = 0.8) {
  if (!ctx || !on || ctx.state !== 'running') return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1500, t + length * 0.6); f.frequency.exponentialRampToValueAtTime(240, t + length);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + length * 0.3); g.gain.linearRampToValueAtTime(0, t + length); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3); s.stop(t + length);
  const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.setValueAtTime(96, t + length * 0.9); o.frequency.exponentialRampToValueAtTime(42, t + length + 0.16); k.gain.setValueAtTime(0, t); k.gain.setValueAtTime(0.3, t + length * 0.9); k.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.3); o.connect(k).connect(master); o.start(t + length * 0.88); o.stop(t + length + 0.32);
}
const level = (v: number) => { if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(v, ctx.currentTime, 0.35); } };
async function start() { if (!ctx) { build(); new MutationObserver(place).observe(html, { attributes: true, attributeFilter: ['data-inside'] }); } await ctx!.resume(); place(); level(0.55); clearTimeout(timer); timer = window.setTimeout(life, 2500); }

const btns = [...document.querySelectorAll<HTMLButtonElement>('[data-sound]')];
const paint = () => btns.forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Turn sound off' : 'Turn sound on'; });
btns.forEach((b) => b.addEventListener('click', () => { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ } paint(); if (on) start(); else { level(0); clearTimeout(timer); } }));
paint();
// browsers only allow sound after a tap or key press, so on later pages it waits for one
if (on) { const wake = (e: Event) => { if ((e.target as Element).closest?.('[data-sound]')) return; removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); if (on) start(); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); if ((navigator as any).userActivation?.hasBeenActive) start(); }
document.addEventListener('visibilitychange', () => { if (ctx && on) { if (document.hidden) { level(0); clearTimeout(timer); } else start(); } });

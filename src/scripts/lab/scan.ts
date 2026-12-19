/* Team cards. A scan line moves down each card and builds a sliced model as it goes, like a body scanner.
   If the member has a photo, the line uncovers that instead. */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// height from the crown, half width, depth in front, depth behind, nose
const K = [[0, 0.02, 0.02, 0.02, 0], [0.03, 0.17, 0.17, 0.18, 0], [0.1, 0.29, 0.3, 0.33, 0], [0.22, 0.375, 0.4, 0.44, 0], [0.36, 0.395, 0.43, 0.46, 0], [0.46, 0.385, 0.425, 0.45, 0.01], [0.52, 0.375, 0.395, 0.44, 0.03], [0.6, 0.36, 0.41, 0.41, 0.08], [0.66, 0.345, 0.415, 0.38, 0.12], [0.7, 0.33, 0.415, 0.35, 0.04], [0.77, 0.295, 0.425, 0.3, 0.035], [0.84, 0.25, 0.4, 0.24, 0.0], [0.9, 0.2, 0.34, 0.2, 0.02], [0.95, 0.175, 0.2, 0.2, 0], [1.02, 0.17, 0.15, 0.22, 0], [1.13, 0.18, 0.14, 0.25, 0], [1.2, 0.27, 0.15, 0.28, 0], [1.27, 0.5, 0.18, 0.31, 0], [1.35, 0.74, 0.22, 0.33, 0], [1.47, 0.89, 0.28, 0.35, 0], [1.65, 0.95, 0.33, 0.36, 0], [1.95, 0.93, 0.36, 0.37, 0]];
const at = (y: number) => { let i = 0; while (i < K.length - 2 && y > K[i + 1][0]) i++; const t = Math.min(1, (y - K[i][0]) / (K[i + 1][0] - K[i][0])), s = t * t * (3 - 2 * t); return [1, 2, 3, 4].map((c) => K[i][c] + (K[i + 1][c] - K[i][c]) * (c === 4 ? s : t * 0.5 + s * 0.5)); };
const N = 62, SL = Array.from({ length: N }, (_, i) => { const y = (i / (N - 1)) ** 1.0 * 1.95; return { y, k: at(y) }; });

document.querySelectorAll<HTMLElement>('[data-scan]').forEach((card, idx) => {
  const cv = card.querySelector('canvas')!, c = cv.getContext('2d')!, line = card.querySelector<HTMLElement>('.beam')!;
  let W = 0, H = 0, s = 0, going = false, seen = false, yaw = 0, yawTo = 0, hover = false, on = false, last = 0;
  const size = () => { const d = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); draw(0); };
  const draw = (t: number) => {
    if (!W) return; c.clearRect(0, 0, W, H);
    const S = H * 0.455, top = H * 0.14, cut = s * H, cy = Math.cos(yaw), sy = Math.sin(yaw), tilt = 0.2, photo = !!card.dataset.photo;
    for (let i = N - 1; i >= 0; i--) {
      const { y, k } = SL[i], [a, f, b, n] = k, Y = top + y * S; const lit = Y < cut, near = Math.max(0, 1 - Math.abs(Y - cut) / (H * 0.055)) * (s < 1 ? 1 : 0);
      if (photo && lit && !near) continue;
      c.beginPath();
      for (let j = 0; j <= 56; j++) { const th = (j / 56) * 6.28319, co = Math.cos(th), si = Math.sin(th); const x = a * co, z = (si > 0 ? f : b) * si + n * Math.exp(-((th - 1.5708) ** 2) / 0.035); const X = x * cy + z * sy, Z = z * cy - x * sy; const px = W / 2 + X * S * (1 + Z * 0.06), py = Y + Z * S * tilt; j ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.fillStyle = lit ? 'rgba(9,54,108,.96)' : 'rgba(8,44,90,.9)'; c.fill();
      c.lineWidth = near ? 1.6 : lit ? 1.15 : 0.8; c.strokeStyle = near ? `rgba(255,${150 + 50 * near | 0},${70 + 60 * near | 0},${0.55 + near * 0.45})` : lit ? `rgba(205,231,255,${0.92 - y * 0.18})` : 'rgba(130,180,230,.2)'; c.stroke();
    }
    line.style.transform = `translateY(${cut}px)`; line.style.opacity = s > 0 && s < 1 ? '1' : '0'; card.style.setProperty('--s', String(s)); void t;
  };
  const tick = (ms: number) => {
    if (!on) return; requestAnimationFrame(tick); const dt = Math.min((ms - last) / 1000, 0.05); last = ms;
    if (going) { s = Math.min(1, s + dt / 1.9); if (s >= 1) { going = false; card.classList.add('done'); } }
    const idle = Math.sin(ms / 2600 + idx * 1.1) * 0.5; yaw += ((hover ? yawTo : idle) - yaw) * Math.min(dt * 4, 1); draw(ms);
  };
  const start = () => { s = 0; going = true; };
  if (reduced) { s = 1; yaw = 0.45 * (idx % 2 ? -1 : 1); card.classList.add('done'); }
  new ResizeObserver(size).observe(cv); size();
  if (reduced) return;
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !on) { on = true; last = performance.now(); requestAnimationFrame(tick); if (!seen && e.intersectionRatio > 0.35) { seen = true; setTimeout(start, (idx % 3) * 260); } } else if (e.isIntersecting && !seen && e.intersectionRatio > 0.35) { seen = true; setTimeout(start, (idx % 3) * 260); } else if (!e.isIntersecting) on = false; }, { threshold: [0, 0.4] }).observe(card);
  card.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; hover = true; if (!going && s >= 1) start(); });
  card.addEventListener('pointermove', (e) => { const r = card.getBoundingClientRect(); yawTo = ((e.clientX - r.left) / r.width - 0.5) * 1.9; });
  card.addEventListener('pointerleave', () => { hover = false; });
});

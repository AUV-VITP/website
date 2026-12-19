/* The simulation room. The page opens on a picture of the control room whose wall display is the live replay, shrunk to fit.
   Scrolling walks you up to the display until it fills the screen. The picture was taken straight on, so where the display sits in it is exact. */
const arrive = document.querySelector<HTMLElement>('.arrive'), wide = matchMedia('(min-width: 901px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');
if (arrive) {
  const img = arrive.querySelector<HTMLElement>('.wall')!, stage = arrive.querySelector<HTMLElement>('.stage')!, title = arrive.querySelector<HTMLElement>('.title')!;
  const IMG = 16 / 9, SCREEN = { x: 0.5, y: 0.467, w: 0.4029, h: 0.2334 }; const clamp = (v: number) => Math.min(1, Math.max(0, v)), ease = (v: number) => v * v * (3 - 2 * v);
  const draw = () => {
    if (!wide.matches) { img.style.cssText = stage.style.cssText = title.style.cssText = ''; arrive.classList.remove('is-far'); return; }
    const W = arrive.clientWidth, H = innerHeight, p = clamp((scrollY - arrive.offsetTop) / Math.max(1, arrive.offsetHeight - H)), iw = Math.max(W, H * IMG), ih = iw / IMG;
    const dw = iw * SCREEN.w, dh = ih * SCREEN.h, K1 = Math.max(W / dw, H / dh) * 1.01, g = ease(clamp(p / 0.86)), K = K1 ** g, k = (K - 1) / (K1 - 1);
    const x0 = (W - iw) / 2 + iw * SCREEN.x, y0 = (H - ih) / 2 + ih * SCREEN.y, x = x0 + (W / 2 - x0) * k, y = y0 + (H / 2 - y0) * k, s = Math.min(1, (dw * K) / W), cut = Math.max(0, (H - (dh * K) / s) / 2);
    img.style.transformOrigin = `${x0}px ${y0}px`; img.style.transform = `translate(${x - x0}px,${y - y0}px) scale(${K})`; img.style.visibility = p >= 0.9 ? 'hidden' : 'visible';
    stage.style.transform = `translate(${x - W / 2}px,${y - H / 2}px) scale(${s})`; stage.style.clipPath = cut > 0.5 ? `inset(${cut}px 0)` : 'none'; stage.style.setProperty('--near', String(ease(clamp((p - 0.74) / 0.2))));
    title.style.opacity = String(1 - ease(clamp(p / 0.3))); title.style.transform = `translateY(${-p * 90}px)`; arrive.classList.toggle('is-far', p < 0.86);
  };
  addEventListener('scroll', draw, { passive: true }); addEventListener('resize', draw); wide.addEventListener('change', draw); draw();
}

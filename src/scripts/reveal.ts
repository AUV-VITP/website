/* Things that play once when they come into view. Elements marked data-reveal get .wait while they are still below the fold and lose it on arrival;
   the styles describe the waiting state, so with scripts off or reduced motion everything is simply there. */
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); requestAnimationFrame(() => e.target.classList.remove('wait')); count(e.target as HTMLElement); } }), { threshold: 0.25, rootMargin: '0px 0px -6% 0px' });
  const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  for (const el of items) if (el.getBoundingClientRect().top > innerHeight * 0.8) { el.classList.add('wait'); io.observe(el); }
  /** numbers marked data-count run up to their value */
  function count(el: HTMLElement) {
    el.querySelectorAll<HTMLElement>('[data-count]').forEach((n) => { const text = n.textContent!, m = text.match(/[\d.,]+/); if (!m) return; const to = parseFloat(m[0].replace(/,/g, '')), dp = (m[0].split('.')[1] ?? '').length, t0 = performance.now(); const run = (t: number) => { const k = Math.min(1, (t - t0) / 1100), e = 1 - (1 - k) ** 3; n.textContent = k < 1 ? text.replace(m[0], (to * e).toFixed(dp)) : text; if (k < 1) requestAnimationFrame(run); }; requestAnimationFrame(run); });
  }
}

import Lenis from 'lenis';
import { doors, roomKey, roomName } from '../data/rooms';
import { doorSound } from './sound';

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const lenis = reduced ? null : new Lenis({ lerp: 0.12, anchors: { offset: -72 } });
if (lenis) {
  const step = (t: number) => { lenis.raf(t); requestAnimationFrame(step); }; requestAnimationFrame(step);
}

// The header takes the tone of whatever section sits beneath it.
const nav = document.querySelector<HTMLElement>('[data-nav]');
const toned = [...document.querySelectorAll<HTMLElement>('[data-tone]')];
if (nav) {
  let last = 0; const scenic = !!document.querySelector('[data-journey], [data-tour]'); // over a full-screen scene the header can stay clear for longer
  const sync = () => {
    const y = scrollY;
    for (const s of toned) {
      const r = s.getBoundingClientRect();
      if (r.top <= 36 && r.bottom > 36) nav.dataset.navTone = s.dataset.tone;
    }
    nav.classList.toggle('is-away', y > last && y > innerHeight * 0.6 && !nav.classList.contains('is-open'));
    nav.classList.toggle('is-down', y > (scenic ? innerHeight * 0.6 : 24));
    if (Math.abs(y - last) > 4) last = y;
  };
  addEventListener('scroll', sync, { passive: true });
  sync();
}

/* Moving between pages. Another room: the lab doors close here and open there. The same room, such as one article to the next: a quick fade.
   The homepage takes care of its own three doors (lab/journey.ts) and cancels the click before it gets here. */
const page = document.documentElement, sign = document.querySelector<HTMLElement>('.gate b');
if (!reduced && sign) {
  const here = sign.textContent; let busy = 0;
  const reset = () => { clearTimeout(busy); busy = 0; page.classList.remove('is-closing', 'is-fading', 'is-leaving'); };
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]'); if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const u = new URL(a.href); if (u.origin !== location.origin || u.pathname === location.pathname || /\.\w+$/.test(u.pathname)) return;
    e.preventDefault(); if (busy) return; const from = roomKey(location.pathname), door = doors[from];
    if (a.hasAttribute('data-exit') && door) { // back out through the room's own door. If the visitor came in that way, the browser still has the homepage, exactly as they left it
      page.style.setProperty('--veil', door.veil); delete page.dataset.arrive; page.classList.add('is-leaving'); busy = window.setTimeout(() => { try { sessionStorage.setItem('arrive', JSON.stringify({ kind: 'exit', room: from, veil: door.veil, t: Date.now() })); } catch { /* private mode */ } if (history.state?.door) history.back(); else location.href = u.href; busy = window.setTimeout(reset, 8000); }, 360); return;
    }
    const same = roomKey(u.pathname) === roomKey(location.pathname), kind = same ? 'fade' : 'door';
    sign.textContent = roomName(u.pathname); delete page.dataset.arrive; page.classList.add(same ? 'is-fading' : 'is-closing'); if (!same) doorSound(0.5);
    busy = window.setTimeout(() => { try { sessionStorage.setItem('arrive', JSON.stringify({ kind, t: Date.now() })); } catch { /* private mode */ } location.href = u.href; busy = window.setTimeout(reset, 8000); }, same ? 170 : 500);
  });
  // coming back with the browser's back button: the doors were left shut, so open them
  addEventListener('pageshow', (e) => { if (e.persisted) { try { sessionStorage.removeItem('arrive'); } catch { /* private mode */ } reset(); setTimeout(() => { sign.textContent = here; }, 600); } });
  setTimeout(() => { if (page.dataset.arrive !== 'exit') delete page.dataset.arrive; for (const s of ['l', 'r']) new Image().src = `/assets/door-${s}.webp`; }, 1800);
}

// the way out steps aside while reading on, and at the end of the page where there is a larger one
const exit = document.querySelector<HTMLElement>('.exit');
if (exit) { let was = scrollY; const end = document.querySelector('.onward, footer'); const look = () => { const y = scrollY, over = !!end && end.getBoundingClientRect().top < innerHeight - 40; if (Math.abs(y - was) > 6 || over) { exit.classList.toggle('is-hid', over || (y > was && y > 300)); was = y; } }; addEventListener('scroll', look, { passive: true }); look(); }

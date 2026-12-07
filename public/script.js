const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- Nav ----------------

const nav = document.getElementById('nav');
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');

window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 8);
}, { passive: true });

function closeMenu() {
  navLinks.classList.remove('open');
  navToggle.setAttribute('aria-expanded', 'false');
  navToggle.setAttribute('aria-label', 'Open menu');
}

navToggle.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
navLinks.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenu));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

const sections = [...document.querySelectorAll('main section[id]')];
const navLinkEls = [...document.querySelectorAll('.nav-link')];

function updateActiveNav() {
  const probe = window.scrollY + nav.offsetHeight + 80;
  let current = null;
  sections.forEach((s) => { if (s.offsetTop <= probe) current = s.id; });
  navLinkEls.forEach((link) => {
    const on = link.getAttribute('href') === `#${current}`;
    link.classList.toggle('active', on);
    if (on) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', updateActiveNav, { passive: true });
updateActiveNav();

// ---------------- Hero: architecture search illustration ----------------
// A 25x25 grid of candidate networks over a made-up accuracy landscape.
// A guided search samples a few at random, then mostly mutates the best
// candidates found so far, until it lands on the global optimum.

(function searchFigure() {
  const canvas = document.getElementById('searchCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const evalEl = document.getElementById('evalCount');
  const bestEl = document.getElementById('bestScore');
  const rerun = document.getElementById('rerunSearch');

  const N = 25;
  const STEP_MS = 55;
  const INK = [20, 33, 61];
  const RULE = '#c8d0dc';
  const SIGNAL = '#2b44ff';

  let fitness, evaluated, order, links, best, globalIdx, done, timer, visible = true, w = 0, h = 0, dpr = 1;

  const idx = (x, y) => y * N + x;
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const toAcc = (f) => `${(46 + 27.6 * f).toFixed(1)}%`;

  function makeLandscape() {
    const bumps = Array.from({ length: 5 }, (_, i) => ({
      x: 2 + Math.random() * (N - 4),
      y: 2 + Math.random() * (N - 4),
      s: 2.5 + Math.random() * 4,
      a: i === 0 ? 1 : 0.35 + Math.random() * 0.45,
    }));
    const f = new Float32Array(N * N);
    let max = -Infinity, min = Infinity;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0;
      for (const b of bumps) v += b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s));
      v += Math.random() * 0.08;
      f[idx(x, y)] = v;
      if (v > max) { max = v; globalIdx = idx(x, y); }
      if (v < min) min = v;
    }
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - min) / (max - min);
    return f;
  }

  function reset() {
    fitness = makeLandscape();
    evaluated = new Uint8Array(N * N);
    order = [];
    links = [];
    best = -1;
    done = false;
  }

  function evaluate(i, parent) {
    evaluated[i] = 1;
    order.push(i);
    if (parent != null) links.push([parent, i]);
    if (links.length > 14) links.shift();
    if (best < 0 || fitness[i] > fitness[best]) best = i;
    if (i === globalIdx || order.length >= 200) done = true;
  }

  function randomUnevaluated() {
    let i;
    do { i = Math.floor(Math.random() * N * N); } while (evaluated[i]);
    return i;
  }

  function step() {
    if (done) return;
    if (order.length < 10 || Math.random() < 0.15) { evaluate(randomUnevaluated(), null); return; }
    // mutate one of the top few candidates found so far
    const top = [...order].sort((a, b) => fitness[b] - fitness[a]).slice(0, 4);
    const parent = top[Math.floor(Math.random() * top.length)];
    const px = parent % N, py = Math.floor(parent / N);
    for (let tries = 0; tries < 40; tries++) {
      const r = 1.2 + Math.random() * 2.2;
      const x = Math.round(px + gauss() * r), y = Math.round(py + gauss() * r);
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const i = idx(x, y);
      if (!evaluated[i]) { evaluate(i, parent); return; }
    }
    evaluate(randomUnevaluated(), null);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width; h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!fitness || !w) return;
    ctx.clearRect(0, 0, w, h);
    const pad = Math.max(18, w * 0.05);
    const bottom = 40;
    const size = Math.min(w - pad * 2, h - pad - bottom);
    const cell = size / N;
    const ox = (w - size) / 2, oy = pad;
    const cx = (i) => ox + (i % N + 0.5) * cell;
    const cy = (i) => oy + (Math.floor(i / N) + 0.5) * cell;

    // search trace
    ctx.lineWidth = 1;
    links.forEach(([a, b], k) => {
      ctx.strokeStyle = `rgba(43, 68, 255, ${0.08 + 0.3 * (k / links.length)})`;
      ctx.beginPath(); ctx.moveTo(cx(a), cy(a)); ctx.lineTo(cx(b), cy(b)); ctx.stroke();
    });

    const latest = order[order.length - 1];
    for (let i = 0; i < N * N; i++) {
      const x = cx(i), y = cy(i);
      ctx.beginPath();
      if (!evaluated[i]) {
        ctx.fillStyle = RULE;
        ctx.arc(x, y, Math.max(1, cell * 0.09), 0, Math.PI * 2);
      } else {
        const f = fitness[i];
        ctx.fillStyle = i === latest && !done ? SIGNAL : `rgba(${INK}, ${0.22 + 0.78 * f})`;
        ctx.arc(x, y, cell * (0.14 + 0.24 * f), 0, Math.PI * 2);
      }
      ctx.fill();
    }

    if (best >= 0) {
      ctx.beginPath();
      ctx.strokeStyle = SIGNAL;
      ctx.lineWidth = 2;
      ctx.arc(cx(best), cy(best), cell * (done ? 0.75 : 0.6), 0, Math.PI * 2);
      ctx.stroke();
      if (done) {
        ctx.beginPath(); ctx.fillStyle = SIGNAL;
        ctx.arc(cx(best), cy(best), cell * 0.38, 0, Math.PI * 2); ctx.fill();
      }
    }

    evalEl.textContent = order.length;
    bestEl.textContent = best >= 0 ? toAcc(fitness[best]) : '—';
  }

  function tick() {
    if (!visible) { timer = null; return; }
    step();
    draw();
    timer = done ? null : setTimeout(tick, STEP_MS);
  }

  function run() {
    clearTimeout(timer); timer = null;
    reset();
    if (prefersReducedMotion) { while (!done) step(); draw(); return; }
    draw();
    timer = setTimeout(tick, 500);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !done && !timer && !prefersReducedMotion) tick();
  }).observe(canvas);

  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('click', run);
  rerun.addEventListener('click', run);
  reset();
  resize();
  run();
})();

// ---------------- Contact form ----------------

const contactForm = document.getElementById('contactForm');
const formStatus = document.getElementById('formStatus');

function setStatus(msg, kind) {
  formStatus.textContent = msg;
  formStatus.className = `form-status ${kind || ''}`;
}

if (contactForm) {
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(contactForm));
    let firstBad = null;
    contactForm.querySelectorAll('input, textarea').forEach((el) => {
      const val = (data[el.name] || '').trim();
      const bad = !val || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val));
      el.setAttribute('aria-invalid', String(bad));
      if (bad && !firstBad) firstBad = el;
    });
    if (firstBad) {
      setStatus(firstBad.type === 'email' && data.email ? 'Enter a valid email address.' : 'Fill in every field to send.', 'err');
      firstBad.focus();
      return;
    }

    const btn = contactForm.querySelector('.submit-btn');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    setStatus('', '');

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success) {
        setStatus('Message sent. I’ll reply by email.', 'ok');
        contactForm.reset();
        contactForm.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      } else {
        setStatus(result.error || 'The message didn’t send. Try again, or email me directly.', 'err');
      }
    } catch {
      setStatus('No connection. Check your network and try again, or email me directly.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send message';
    }
  });
}

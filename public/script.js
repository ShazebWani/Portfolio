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

// ---------------- Hero: MAP-Elites archive illustration ----------------
// A 32x32 archive (1,024 cells) of walking styles. Each step an emitter
// picks a parent elite, an "LLM" mutates it, and the trained child lands in
// a nearby cell. It takes that cell if the cell is empty or it scores higher.
// Corners are unreachable, like gaits with neither foot ever on the ground.

(function archiveFigure() {
  const canvas = document.getElementById('searchCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const evalEl = document.getElementById('evalCount');
  const cellEl = document.getElementById('cellCount');
  const bestEl = document.getElementById('bestScore');
  const rerun = document.getElementById('rerunSearch');

  const N = 32;
  const BUDGET = 320;
  const STEP_MS = 45;
  const INK = '20, 33, 61';
  const RULE = '#c8d0dc';
  const SIGNAL = '#2b44ff';

  let quality, reachable, archive, filled, trained, links, latest, best, done, timer, visible = true, w = 0, h = 0;

  const idx = (x, y) => y * N + x;
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const toReturn = (q) => Math.round(1500 + 5000 * q).toLocaleString('en-US');

  function makeWorld() {
    quality = new Float32Array(N * N);
    reachable = new Uint8Array(N * N);
    const peaks = Array.from({ length: 4 }, (_, i) => ({
      x: 8 + Math.random() * 16, y: 8 + Math.random() * 16, s: 3 + Math.random() * 5, a: i === 0 ? 1 : 0.5 + Math.random() * 0.35,
    }));
    const wobble = Array.from({ length: 4 }, () => Math.random() * Math.PI * 2);
    let max = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x - 15.5) / 15.5, dy = (y - 15.5) / 15.5;
      const ang = Math.atan2(dy, dx);
      const edge = 0.86 + 0.1 * Math.sin(3 * ang + wobble[0]) + 0.06 * Math.sin(5 * ang + wobble[1]);
      reachable[idx(x, y)] = Math.hypot(dx, dy) < edge ? 1 : 0;
      let q = 0.12;
      for (const p of peaks) q += p.a * Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / (2 * p.s * p.s));
      quality[idx(x, y)] = q;
      if (q > max) max = q;
    }
    for (let i = 0; i < quality.length; i++) quality[i] /= max;
  }

  function reset() {
    makeWorld();
    archive = new Float32Array(N * N).fill(-1);
    filled = [];
    trained = 0;
    links = [];
    latest = -1;
    best = -1;
    done = false;
  }

  function place(i, parent) {
    trained++;
    latest = i;
    if (parent != null) { links.push([parent, i]); if (links.length > 12) links.shift(); }
    if (i >= 0 && reachable[i]) {
      const score = quality[i] * (0.55 + 0.45 * Math.random());
      if (archive[i] < 0) filled.push(i);
      if (score > archive[i]) archive[i] = score;
      if (best < 0 || archive[i] > archive[best]) best = i;
    }
    if (trained >= BUDGET) done = true;
  }

  function neighbours(i) {
    const x = i % N, y = Math.floor(i / N); let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < N && ny < N && archive[idx(nx, ny)] >= 0) n++;
    }
    return n;
  }

  function step() {
    if (done) return;
    if (filled.length < 8) {
      // seed genes: similar behaviours near the middle
      const x = Math.round(15.5 + gauss() * 3), y = Math.round(15.5 + gauss() * 3);
      place(idx(Math.max(0, Math.min(N - 1, x)), Math.max(0, Math.min(N - 1, y))), null);
      return;
    }
    const r = Math.random();
    let parent;
    if (r < 0.34) parent = filled[Math.floor(Math.random() * filled.length)];              // uniform
    else if (r < 0.67) {                                                                    // sparse
      const sample = Array.from({ length: 6 }, () => filled[Math.floor(Math.random() * filled.length)]);
      parent = sample.sort((a, b) => neighbours(a) - neighbours(b))[0];
    } else {                                                                                // directional
      const sample = Array.from({ length: 6 }, () => filled[Math.floor(Math.random() * filled.length)]);
      parent = sample.sort((a, b) => archive[b] - archive[a])[0];
    }
    const px = parent % N, py = Math.floor(parent / N);
    const spread = 1.2 + Math.random() * 1.8;
    const x = Math.round(px + gauss() * spread), y = Math.round(py + gauss() * spread);
    place(x < 0 || y < 0 || x >= N || y >= N ? -1 : idx(x, y), parent);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width; h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!archive || !w) return;
    ctx.clearRect(0, 0, w, h);
    const pad = Math.max(16, w * 0.045);
    const bottom = 42;
    const size = Math.min(w - pad * 2, h - pad - bottom);
    const cell = size / N;
    const ox = (w - size) / 2, oy = pad;
    const cx = (i) => ox + (i % N + 0.5) * cell;
    const cy = (i) => oy + (Math.floor(i / N) + 0.5) * cell;

    ctx.lineWidth = 1;
    links.forEach(([a, b], k) => {
      if (b < 0) return;
      ctx.strokeStyle = `rgba(43, 68, 255, ${0.08 + 0.32 * (k / links.length)})`;
      ctx.beginPath(); ctx.moveTo(cx(a), cy(a)); ctx.lineTo(cx(b), cy(b)); ctx.stroke();
    });

    const sq = cell * 0.78;
    for (let i = 0; i < N * N; i++) {
      const x = cx(i), y = cy(i);
      if (archive[i] < 0) {
        if (!reachable[i]) continue;
        ctx.fillStyle = RULE;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, cell * 0.08), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = i === latest && !done ? SIGNAL : `rgba(${INK}, ${0.15 + 0.85 * archive[i]})`;
        ctx.fillRect(x - sq / 2, y - sq / 2, sq, sq);
      }
    }

    if (best >= 0) {
      ctx.strokeStyle = SIGNAL; ctx.lineWidth = 2;
      const r = cell * 0.95;
      ctx.strokeRect(cx(best) - r, cy(best) - r, r * 2, r * 2);
      if (done) { ctx.fillStyle = SIGNAL; ctx.fillRect(cx(best) - sq / 2, cy(best) - sq / 2, sq, sq); }
    }

    evalEl.textContent = trained;
    cellEl.textContent = filled.length;
    bestEl.textContent = best >= 0 ? toReturn(archive[best]) : '—';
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

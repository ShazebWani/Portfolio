const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- Nav: scroll state, mobile toggle, active link ----------------

const nav = document.querySelector('.nav');
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');

window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

if (navToggle && navLinks) {
  navToggle.addEventListener('click', () => {
    const isActive = navToggle.classList.toggle('active');
    navLinks.classList.toggle('active');
    navToggle.setAttribute('aria-expanded', String(isActive));
  });

  navLinks.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      navToggle.classList.remove('active');
      navLinks.classList.remove('active');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });
}

const sections = [...document.querySelectorAll('main section[id]')];
const navLinkEls = document.querySelectorAll('.nav-link');

// deterministic scroll-position check — avoids IntersectionObserver states
// where two adjacent links can end up marked active at once
function updateActiveNav() {
  const probe = window.scrollY + nav.offsetHeight + 40;
  let currentId = sections[0]?.id;
  sections.forEach((section) => {
    if (section.offsetTop <= probe) currentId = section.id;
  });
  navLinkEls.forEach((link) => {
    link.classList.toggle('active', link.getAttribute('href') === `#${currentId}`);
  });
}

window.addEventListener('scroll', updateActiveNav, { passive: true });
updateActiveNav();

// ---------------- In-page anchor scrolling (accounts for fixed nav height) ----------------

function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const navOffset = nav.offsetHeight + 16;
  const top = target.getBoundingClientRect().top + window.pageYOffset - navOffset;
  window.scrollTo({ top: Math.max(top, 0), behavior: prefersReducedMotion ? 'auto' : 'smooth' });
}

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    const id = link.getAttribute('href').slice(1);
    if (!id || !document.getElementById(id)) return;
    e.preventDefault();
    // let the mobile menu finish closing (layout settles) before measuring
    requestAnimationFrame(() => scrollToId(id));
    if (history.pushState) history.pushState(null, '', `#${id}`);
  });
});

// ---------------- Scroll reveal ----------------

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });

document.querySelectorAll('.reveal').forEach((el, i) => {
  el.style.transitionDelay = `${Math.min(i % 6, 5) * 0.06}s`;
  revealObserver.observe(el);
});

// ---------------- Ambient bubbles ----------------

if (!prefersReducedMotion) {
  document.querySelectorAll('.bubble-field').forEach((field) => {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const bubble = document.createElement('span');
      bubble.className = 'bubble';
      const size = 4 + Math.random() * 18;
      // smaller bubbles read as farther away — soften them slightly for depth-of-field
      const blur = size < 10 ? (1 + Math.random()).toFixed(1) : 0;
      bubble.style.width = `${size}px`;
      bubble.style.height = `${size}px`;
      bubble.style.left = `${Math.random() * 100}%`;
      bubble.style.filter = blur ? `blur(${blur}px)` : 'none';
      bubble.style.animationDuration = `${13 + Math.random() * 16}s`;
      bubble.style.animationDelay = `${Math.random() * 18}s`;
      field.appendChild(bubble);
    }
  });
}

// ---------------- Contact form ----------------

const contactForm = document.getElementById('contactForm');

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showToast(message, type = 'success') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('show'));

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 5000);
}

if (contactForm) {
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(contactForm);
    const payload = {
      name: formData.get('name'),
      email: formData.get('email'),
      subject: formData.get('subject'),
      message: formData.get('message'),
    };

    if (!payload.name || !payload.email || !payload.subject || !payload.message) {
      showToast('Please fill in all fields.', 'error');
      return;
    }
    if (!isValidEmail(payload.email)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    const submitBtn = contactForm.querySelector('.submit-btn');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (response.ok && result.success) {
        showToast(result.message || 'Message sent — I\'ll get back to you soon.');
        contactForm.reset();
      } else {
        showToast(result.error || 'Something went wrong. Please try again.', 'error');
      }
    } catch (err) {
      showToast('Network error. Please check your connection and try again.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });
}

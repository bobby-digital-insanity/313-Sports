/**
 * 313Sports – main entry point
 *
 * Wires together:
 *  - LaunchDarkly Observability + Session Replay
 *  - Three.js WebGL backgrounds
 *  - UI interactions (nav, counter, scroll-reveal, form)
 */

import './style.css';
import { initHeroWebGL, initCtaWebGL } from './webgl.js';
import { initLaunchDarkly, identifyUser, trackEvent, wireDataTrackAttributes } from './launchdarkly.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// ─────────────────────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────────────────────
(async () => {
  // 1. LaunchDarkly — init first so all subsequent interactions are tracked
  const ldClient = await initLaunchDarkly();

  // 2. WebGL backgrounds — hero controlled by 'webgl-hero-enabled' feature flag
  const heroCanvas = document.getElementById('heroCanvas');
  const ctaCanvas  = document.getElementById('ctaCanvas');

  let cleanupHeroWebGL = null;

  function applyWebGLFlag(enabled) {
    if (enabled) {
      document.getElementById('hero').classList.remove('hero--no-webgl');
      if (heroCanvas && !cleanupHeroWebGL) {
        cleanupHeroWebGL = initHeroWebGL(heroCanvas);
      }
    } else {
      document.getElementById('hero').classList.add('hero--no-webgl');
      if (cleanupHeroWebGL) {
        cleanupHeroWebGL();
        cleanupHeroWebGL = null;
      }
    }
  }

  function applyErrorFlag(enabled) {
    if (!cleanupHeroWebGL) return;
    cleanupHeroWebGL({ simulateError: enabled });
    console.info('[LaunchDarkly] webgl-error-simulation:', enabled);
  }

  if (ldClient) {
    // ── webgl-hero-enabled ──
    const webglEnabled = ldClient.variation('webgl-hero-enabled', true);
    console.info('[LaunchDarkly] webgl-hero-enabled initial value:', webglEnabled);
    applyWebGLFlag(webglEnabled);

    ldClient.on('change:webgl-hero-enabled', () => {
      const newValue = ldClient.variation('webgl-hero-enabled', true);
      console.info('[LaunchDarkly] webgl-hero-enabled changed to:', newValue);
      applyWebGLFlag(newValue);
    });

    // ── webgl-error-simulation ──
    const errorEnabled = ldClient.variation('webgl-error-simulation', false);
    applyErrorFlag(errorEnabled);

    ldClient.on('change:webgl-error-simulation', () => {
      const newValue = ldClient.variation('webgl-error-simulation', false);
      applyErrorFlag(newValue);
    });
  } else {
    applyWebGLFlag(true);
  }

  if (ctaCanvas) initCtaWebGL(ctaCanvas);

  // 3. UI
  initNav();
  initScrollReveal();
  initCounters();
  initForm(ldClient);

  // 4. Wire [data-track] click events to LaunchDarkly custom events
  wireDataTrackAttributes(ldClient);

  // 5. Track initial page view
  trackEvent(ldClient, 'page_view', {
    page: '313sports_home',
    referrer: document.referrer || 'direct',
    timestamp: new Date().toISOString(),
  });
})();

// ─────────────────────────────────────────────────────────────────────────────
// Navigation
// ─────────────────────────────────────────────────────────────────────────────
function initNav() {
  const nav    = document.getElementById('nav');
  const burger = document.getElementById('navBurger');
  const menu   = document.getElementById('mobileMenu');
  let menuOpen = false;

  // Scroll → add frosted-glass style
  const onScroll = () => {
    nav.classList.toggle('scrolled', window.scrollY > 20);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Hamburger
  burger.addEventListener('click', () => {
    menuOpen = !menuOpen;
    menu.classList.toggle('open', menuOpen);
    document.body.style.overflow = menuOpen ? 'hidden' : '';
  });

  // Close mobile menu on link click
  menu.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      menuOpen = false;
      menu.classList.remove('open');
      document.body.style.overflow = '';
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Scroll-reveal (Intersection Observer)
// ─────────────────────────────────────────────────────────────────────────────
function initScrollReveal() {
  // Add reveal class to key sections
  const revealTargets = [
    '.stats-bar',
    '.clients__header',
    '.feature__copy',
    '.feature__media',
    '.values__header',
    '.value-card',
    '.testimonial-card',
    '.cta-section__inner',
  ];

  revealTargets.forEach((sel, _si) => {
    document.querySelectorAll(sel).forEach((el, i) => {
      el.classList.add('reveal');
      if (i > 0) el.classList.add(`reveal-delay-${Math.min(i, 4)}`);
    });
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
}

// ─────────────────────────────────────────────────────────────────────────────
// Animated number counters
// ─────────────────────────────────────────────────────────────────────────────
function initCounters() {
  const counters = document.querySelectorAll('.stat__number[data-target]');

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el     = entry.target;
        const target = parseInt(el.dataset.target, 10);
        const dur    = 1800;
        const start  = performance.now();

        const tick = (now) => {
          const elapsed = now - start;
          const progress = Math.min(elapsed / dur, 1);
          // Ease-out cubic
          const ease = 1 - Math.pow(1 - progress, 3);
          el.textContent = Math.round(ease * target).toLocaleString();
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        observer.unobserve(el);
      });
    },
    { threshold: 0.5 }
  );

  counters.forEach((el) => observer.observe(el));
}

// ─────────────────────────────────────────────────────────────────────────────
// Demo request form
// ─────────────────────────────────────────────────────────────────────────────
function initForm(ldClient) {
  const form    = document.getElementById('ctaForm');
  const success = document.getElementById('ctaSuccess');
  const btn     = document.getElementById('submitBtn');
  if (!form) return;

  // Track form field focus
  form.querySelectorAll('input').forEach((input) => {
    input.addEventListener('focus', () => {
      trackEvent(ldClient, 'form_field_focus', { field: input.name });
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Basic validation
    const inputs = [...form.querySelectorAll('input[required]')];
    let valid = true;
    inputs.forEach((inp) => {
      inp.style.borderColor = inp.value.trim() ? '' : 'rgba(239,68,68,0.6)';
      if (!inp.value.trim()) valid = false;
    });

    const emailInput = form.querySelector('input[name="email"]');
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value)) {
      emailInput.style.borderColor = 'rgba(239,68,68,0.6)';
      valid = false;
    }

    if (!valid) {
      trackEvent(ldClient, 'demo_form_validation_error', {
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Submit state
    btn.textContent = 'Submitting…';
    btn.disabled = true;

    const formData = {
      firstName: form.firstName.value.trim(),
      lastName:  form.lastName.value.trim(),
      email:     form.email.value.trim(),
      company:   form.company.value.trim(),
    };

    // Identify the user in LaunchDarkly
    await identifyUser(ldClient, {
      email:   formData.email,
      name:    `${formData.firstName} ${formData.lastName}`,
      company: formData.company,
    });

    // Track conversion event
    trackEvent(ldClient, 'demo_request_submitted', {
      company: formData.company,
      timestamp: new Date().toISOString(),
    });

    // Simulate API call
    await new Promise((r) => setTimeout(r, 800));

    // Show success
    form.hidden = true;
    success.hidden = false;

    console.info('[Form] Demo request submitted:', formData.email);
  });
}

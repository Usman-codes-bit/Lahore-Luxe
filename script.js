'use strict';

/* ==========================================================================
   Lahore Luxe — Site Script (Phase 6 / final)

   Deliberately dependency-free and small (~5 KB unminified). Everything
   here is progressive enhancement: with JavaScript disabled the page still
   renders fully — see the <noscript> block in index.html.

   Performance notes:
   · One passive scroll listener, throttled through requestAnimationFrame,
     drives the header state, active nav link and back-to-top button.
   · Section offsets are cached and only re-measured on resize, so the
     scroll handler never forces a synchronous layout.
   · Reveal animations use IntersectionObserver and unobserve on first hit.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  setCurrentYear();
  initNavigation();
  initScrollReveal();
  initContactForm();
});

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* -------------------------------------------------------------------------
   Footer year
   ------------------------------------------------------------------------- */
function setCurrentYear() {
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
}

/* -------------------------------------------------------------------------
   Navigation: sticky header state, mobile panel, active link, back-to-top.
   These share a single scroll listener so the page only does one pass of
   work per frame instead of three.
   ------------------------------------------------------------------------- */
function initNavigation() {
  const header = document.getElementById('siteHeader');
  const toggle = document.getElementById('navToggle');
  const panel = document.getElementById('mobileNav');
  const backdrop = document.getElementById('mobileNavBackdrop');
  const backToTop = document.getElementById('backToTop');

  const navLinks = document.querySelectorAll('.nav__link, .mobile-nav__link');
  const sections = Array.from(document.querySelectorAll('main > section[id]'));

  /* ---- Mobile menu -------------------------------------------------- */
  if (toggle && panel && backdrop) {
    const focusables = panel.querySelectorAll('a[href]');
    let lastFocused = null;

    const isOpen = () => panel.classList.contains('is-open');

    const openMenu = () => {
      lastFocused = document.activeElement;
      panel.classList.add('is-open');
      backdrop.classList.add('is-open');
      toggle.classList.add('is-active');
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close menu');
      panel.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      // The panel is `visibility: hidden` until the class lands, and a
      // hidden element cannot take focus. Two frames guarantees the new
      // computed style has been applied before we move focus into it.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => focusables[0]?.focus())
      );
    };

    const closeMenu = ({ restoreFocus = true } = {}) => {
      panel.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      toggle.classList.remove('is-active');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
      panel.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('no-scroll');
      if (restoreFocus && lastFocused) lastFocused.focus();
    };

    toggle.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu()));
    backdrop.addEventListener('click', () => closeMenu());

    // Tapping a link should close the panel but let the browser move focus
    // to the target section rather than yanking it back to the toggle.
    focusables.forEach((link) =>
      link.addEventListener('click', () => closeMenu({ restoreFocus: false }))
    );

    document.addEventListener('keydown', (event) => {
      if (!isOpen()) return;

      if (event.key === 'Escape') {
        closeMenu();
        return;
      }

      // Keep Tab focus inside the open panel.
      if (event.key === 'Tab' && focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    // Returning to a desktop width while the panel is open would otherwise
    // leave the body scroll-locked.
    window.matchMedia('(min-width: 901px)').addEventListener('change', (e) => {
      if (e.matches && isOpen()) closeMenu({ restoreFocus: false });
    });
  }

  /* ---- Back-to-top -------------------------------------------------- */
  if (backToTop) {
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  /* ---- Cached section offsets --------------------------------------- */
  let offsets = [];
  const measure = () => {
    offsets = sections.map((section) => ({
      id: section.id,
      top: section.getBoundingClientRect().top + window.scrollY
    }));
  };

  /* ---- Single throttled scroll pass --------------------------------- */
  let ticking = false;

  const update = () => {
    const y = window.scrollY;

    header?.classList.toggle('is-scrolled', y > 40);
    backToTop?.classList.toggle('is-visible', y > 480);

    if (offsets.length) {
      // A section counts as "current" once its top passes 30% down the viewport.
      const marker = y + window.innerHeight * 0.3;
      let currentId = offsets[0].id;
      for (const entry of offsets) {
        if (entry.top <= marker) currentId = entry.id;
      }
      navLinks.forEach((link) =>
        link.classList.toggle('is-active', link.getAttribute('href') === `#${currentId}`)
      );
    }

    ticking = false;
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  measure();
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    measure();
    onScroll();
  }, { passive: true });

  // Lazy-loaded artwork changes section heights as it arrives.
  window.addEventListener('load', () => {
    measure();
    onScroll();
  });
}

/* -------------------------------------------------------------------------
   Scroll reveal
   ------------------------------------------------------------------------- */
function initScrollReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!items.length) return;

  if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  items.forEach((el) => observer.observe(el));
}

/* -------------------------------------------------------------------------
   Contact form

   Client-side only — there is no backend in this build. Validation state
   is mirrored into `aria-invalid` so screen readers announce a failed
   field, and each error message is already wired to its input through
   `aria-describedby` in the markup.
   ------------------------------------------------------------------------- */
function initContactForm() {
  const form = document.getElementById('contactForm');
  if (!form) return;

  const successEl = document.getElementById('formSuccess');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phonePattern = /^[+()\d][\d\s\-().]{6,}$/;

  const fields = {
    fullName: { el: document.getElementById('fullName'), label: 'full name' },
    email: { el: document.getElementById('email'), label: 'email address' },
    phone: { el: document.getElementById('phone'), label: 'phone number' },
    message: { el: document.getElementById('message'), label: 'message' }
  };

  const setError = (key, message) => {
    const { el } = fields[key];
    if (!el) return;

    const group = el.closest('.form-group');
    const errorEl = document.getElementById(`${key}Error`);

    group.classList.toggle('has-error', Boolean(message));
    el.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (errorEl) errorEl.textContent = message || '';
  };

  const validateField = (key) => {
    const { el, label } = fields[key];
    if (!el) return true;

    const value = el.value.trim();

    if (!value) {
      setError(key, `Please enter your ${label}.`);
      return false;
    }
    if (key === 'email' && !emailPattern.test(value)) {
      setError(key, 'Please enter a valid email address.');
      return false;
    }
    if (key === 'phone' && !phonePattern.test(value)) {
      setError(key, 'Please enter a valid phone number.');
      return false;
    }

    setError(key, '');
    return true;
  };

  Object.keys(fields).forEach((key) => {
    const { el } = fields[key];
    if (!el) return;

    el.addEventListener('blur', () => validateField(key));
    el.addEventListener('input', () => {
      // Only re-validate a field that is already showing an error, so the
      // user isn't scolded mid-typing.
      if (el.closest('.form-group').classList.contains('has-error')) validateField(key);
      successEl?.classList.remove('is-visible');
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const allValid = Object.keys(fields)
      .map(validateField)
      .every(Boolean);

    if (!allValid) {
      form.querySelector('.form-group.has-error input, .form-group.has-error textarea')?.focus();
      successEl?.classList.remove('is-visible');
      return;
    }

    // No backend in this build — hook a real endpoint in here when ready.
    successEl?.classList.add('is-visible');
    form.reset();
    Object.keys(fields).forEach((key) => setError(key, ''));
  });
}

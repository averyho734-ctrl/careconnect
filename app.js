/* ==========================================================================
   CareConnect SG — shared behaviour (theme, mobile nav, icons, helpers)
   Loaded with `defer` on every page, after Lucide. Exposes window.CC.
   ========================================================================== */
(function () {
  'use strict';

  var THEME_KEY = 'cc_theme';
  var root = document.documentElement;

  /* Storage that never throws (private mode, blocked cookies, quota). */
  var storage = {
    get: function (key) {
      try { return window.localStorage.getItem(key); } catch (_) { return null; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, value); return true; } catch (_) { return false; }
    }
  };

  var HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) { return HTML_ESCAPES[ch]; });
  }

  function renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---- Theme ---------------------------------------------------------- */
  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncThemeToggles() {
    var isDark = currentTheme() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      var label = btn.querySelector('.theme-label');
      if (label) label.textContent = isDark ? 'Light' : 'Dark';
    });
  }

  function setTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (persist) storage.set(THEME_KEY, theme);
    syncThemeToggles();
    document.dispatchEvent(new CustomEvent('cc:themechange', { detail: { theme: theme } }));
  }

  function initTheme() {
    syncThemeToggles();
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
      });
    });

    // Follow the OS theme until the person picks one explicitly.
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (e) {
        if (!storage.get(THEME_KEY)) setTheme(e.matches ? 'dark' : 'light', false);
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---- Mobile navigation --------------------------------------------- */
  function initNav() {
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.getElementById('siteNav');
    if (!toggle || !nav) return;

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }

    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !e.target.closest('.site-header')) setOpen(false);
    });
    if (window.matchMedia) {
      var desktop = window.matchMedia('(min-width: 921px)');
      var close = function (e) { if (e.matches) setOpen(false); };
      if (desktop.addEventListener) desktop.addEventListener('change', close);
      else if (desktop.addListener) desktop.addListener(close);
    }
  }

  /* ---- Scroll reveal --------------------------------------------------- */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { observer.observe(el); });
  }

  window.CC = {
    storage: storage,
    escapeHtml: escapeHtml,
    renderIcons: renderIcons,
    prefersReducedMotion: prefersReducedMotion,
    currentTheme: currentTheme
  };

  // Deferred scripts run after the document is parsed, so the DOM is ready.
  initTheme();
  initNav();
  initReveal();
  renderIcons();
})();
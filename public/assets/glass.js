// UnyKorn liquid-glass behaviour: background blobs, 3D pointer tilt, scroll reveal.
(function () {
  var root = document.documentElement, isLab = location.pathname.indexOf('/lab') === 0;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  function syncTheme() {
    var t = root.getAttribute('data-theme');
    var dark = !isLab && (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('lg-dark', dark);
  }
  syncTheme();
  new MutationObserver(syncTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }

  ready(function () {
    if (!document.querySelector('.lg-bg')) {
      var bg = document.createElement('div'); bg.className = 'lg-bg'; bg.setAttribute('aria-hidden', 'true');
      bg.innerHTML = '<i></i><i></i><i></i>'; document.body.prepend(bg);
    }
    var TILT = isLab ? '.stat-widget, .uk-stat, .grid-3 > .card, .grid-4 > .card, .vault-card-3d'
                     : 'a.card, .card, .steps > div, .kpis';
    var MAX = isLab ? 4 : 6;

    function bind(el) {
      if (el.__lg) return; el.__lg = 1; el.classList.add('lg-tilt');
      if (!fine || reduce) return;
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.classList.add('lg-live');
        el.style.setProperty('--ry', ((x - .5) * 2 * MAX).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((.5 - y) * 2 * MAX).toFixed(2) + 'deg');
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', function () {
        el.classList.remove('lg-live'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
      });
    }
    function decorate(scope) { (scope.querySelectorAll ? scope.querySelectorAll(TILT) : []).forEach(bind); }
    decorate(document);
    if (isLab) new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) decorate(n); }); }); })
      .observe(document.body, { childList: true, subtree: true });

    // hero stack follows the pointer a little
    var stack = document.querySelector('.lg-stack');
    if (stack && fine && !reduce) window.addEventListener('pointermove', function (e) {
      stack.style.setProperty('--sz', ((e.clientX / innerWidth - .5) * 14).toFixed(2) + 'deg');
      stack.style.setProperty('--sx', ((.5 - e.clientY / innerHeight) * 8).toFixed(2) + 'deg');
    }, { passive: true });

    // scroll reveal (main site only; the Lab is an app shell)
    if (!isLab && !reduce && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { var t = e.target; t.classList.add('lg-in'); io.unobserve(t); setTimeout(function () { t.classList.remove('lg-reveal', 'lg-in'); t.style.transitionDelay = ''; }, 1100); } }); }, { threshold: .08 });
      document.querySelectorAll('section.block .section-head, section.block .grid > *, section.block .kpis, section.block .steps > div, section.block .table-wrap, section.block .notice, section.block .diagram')
        .forEach(function (el, i) { el.classList.add('lg-reveal'); el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
    }
  });
})();

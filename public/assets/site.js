(function () {
  const path = location.pathname.replace(/index\.html$/, '');
  document.querySelectorAll('nav.main a[data-nav]').forEach(a => {
    const t = a.getAttribute('href');
    if (t !== '/' && path.startsWith(t.replace(/\.html$/, ''))) a.classList.add('active');
    if (t === '/' && path === '/') a.classList.add('active');
  });
  const tg = document.querySelector('.menu-toggle'), nav = document.querySelector('nav.main');
  if (tg && nav) tg.addEventListener('click', () => nav.classList.toggle('open'));
  const tt = document.querySelector('.theme-toggle');
  try { const s = localStorage.getItem('theme'); if (s) document.documentElement.setAttribute('data-theme', s); } catch (e) {}
  if (tt) tt.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  // Live pilot telemetry: one /api/pilot read per page. A failed read shows "unavailable",
  // never 0; a last-good reading is shown with its verification time.
  const els = document.querySelectorAll('[data-live]');
  if (!els.length) return;
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? undefined : a[p]), o);
  const when = (t) => { try { return new Date(t).toUTCString().replace(' GMT', ' UTC'); } catch (e) { return t; } };
  const paint = (d) => els.forEach(el => {
    const key = el.getAttribute('data-live');
    const section = d && d[key.split('.')[0]];
    const v = get(d, key);
    el.classList.remove('live-unavailable', 'live-stale');
    if (!d || v === undefined || v === null) {
      el.textContent = 'unavailable';
      el.title = (section && section.error) || 'Live read failed; verify on the explorer';
      el.classList.add('live-unavailable');
      return;
    }
    el.textContent = typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 6 }) : String(v);
    if (section && section.stale) {
      el.classList.add('live-stale');
      el.title = 'Public nodes unavailable; last verified ' + when(section.lastVerifiedAt);
    } else {
      el.title = section && section.lastVerifiedAt ? 'Read live ' + when(section.lastVerifiedAt) : '';
    }
  });
  fetch('/api/pilot', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(paint)
    .catch(() => paint(null));
})();

// Live market figures (homepage KPIs): DefiLlama via /api/market; static values stay if the read fails.
(function () {
  const els = document.querySelectorAll('[data-market]');
  if (!els.length) return;
  fetch('/api/market').then(r => (r.ok ? r.json() : null)).then(m => {
    if (!m || !m.totalMarketCapUSD) return;
    const top2 = (m.top || []).slice(0, 2).reduce((s, x) => s + x.marketCapUSD, 0);
    const d = new Date(m.asOf);
    const vals = {
      total: '$' + (m.totalMarketCapUSD / 1e9).toFixed(1) + 'B',
      top2: (top2 / m.totalMarketCapUSD * 100).toFixed(1) + '%',
      asof: (m.live ? 'Supply read live ' : 'Supply as of ') + (isNaN(d) ? m.asOf : d.toUTCString().slice(5, 16)),
    };
    els.forEach(el => { const k = el.getAttribute('data-market'); if (vals[k]) el.textContent = vals[k]; });
  }).catch(() => {});
})();

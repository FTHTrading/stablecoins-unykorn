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

// UnyKorn systems band + verified listings (rendered on every page from this one place).
// Listings verified 10 Nov 2026 at their source; add a badge only after checking it the same way.
(function () {
  const foot = document.querySelector('footer.site .wrap');
  if (!foot || document.querySelector('.sys-band')) return;
  const here = location.hostname;
  const systems = [
    ['UnyKorn', 'https://unykorn.ai/', 'Lending-ready projects and document-tied rails'],
    ['Stablecoins', 'https://stablecoins.unykorn.ai/', 'Multi-chain reference hub and live proof'],
    ['Genesis402', 'https://genesis402.com/', 'Pay-per-call APIs for AI agents'],
    ['btc402', 'https://btc402.genesis402.com/', 'Bitcoin node data, paid per call in USDC'],
    ['UnyKorn Chain', 'https://chain.unykorn.ai/', 'Check before you send, with proof'],
    ['MIA by VIA', 'https://mia.unykorn.ai/', 'Municipal system (sandbox)'],
  ];
  const listings = [
    ['ERC-8004 · agent 95721 (Base)', 'https://8004scan.io/agents/base/95721', '#1d4ed8'],
    ['x402scan', 'https://www.x402scan.com/server/twin.unykorn.org', '#0b7a70'],
    ['npm · genesis402-mcp', 'https://www.npmjs.com/package/genesis402-mcp', '#b91c1c'],
    ['GitHub · btc402-verify', 'https://github.com/FTHTrading/btc402-verify', '#334155'],
    ['ERC-8004 registry (Basescan)', 'https://basescan.org/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432', '#7c3aed'],
  ];
  const el = (tag, attrs, text) => { const n = document.createElement(tag); for (const k in attrs || {}) n.setAttribute(k, attrs[k]); if (text) n.textContent = text; return n; };
  const band = el('div', { class: 'sys-band', 'aria-label': 'UnyKorn systems' });
  band.append(el('h4', {}, 'UnyKorn systems'));
  const grid = el('div', { class: 'sys-grid' });
  for (const [name, url, desc] of systems) {
    const a = el('a', { href: url, class: 'sys-item' + (new URL(url).hostname === here ? ' current' : '') });
    a.append(el('b', {}, name), el('span', {}, desc));
    grid.append(a);
  }
  band.append(grid);
  const lh = el('div', { class: 'sys-listed' });
  lh.append(el('span', { class: 'sys-k' }, 'Listed on'));
  for (const [name, url, color] of listings) {
    const b = el('a', { href: url, class: 'sys-badge', target: '_blank', rel: 'noopener' }, name);
    b.style.setProperty('--b', color);
    lh.append(b);
  }
  lh.append(el('span', { class: 'sys-note' }, 'Listings checked at source on 10 Nov 2026.'));
  band.append(lh);
  const before = foot.querySelector('.fth-band') || foot.querySelector('.legal');
  foot.insertBefore(band, before);
})();

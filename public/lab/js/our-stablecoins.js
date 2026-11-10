// Our Stablecoins & Live Proof: fills the panel from the site's read-only APIs.
// Nothing here is hard-coded as a result; if a lookup fails, the page says so.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return typeof n === 'number' ? n.toLocaleString('en-US') : '—'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function set(id, v) { var e = $(id); if (e) e.textContent = v; }

  function load() {
    if (!$('uk-tx-rows')) return;
    fetch('/api/pilot', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (p) {
      var show = function (v, sec) { return v == null ? 'unavailable' : fmt(v) + (sec && sec.stale ? ' (last verified ' + String(sec.lastVerifiedAt).slice(0, 16).replace('T', ' ') + ' UTC)' : ''); };
      set('uk-poly-supply', show(p.polygon && p.polygon.totalSupply, p.polygon));
      set('uk-xrpl-supply', show(p.xrpl && p.xrpl.obligations, p.xrpl));
      set('uk-fetched', 'Read ' + new Date(p.fetchedAt).toUTCString() + ' · Polygon block ' + show(p.polygon.blockNumber) + ' · XRPL ledger ' + show(p.xrpl.ledgerIndex));
    }).catch(function () { set('uk-poly-supply', 'unavailable'); set('uk-xrpl-supply', 'unavailable'); set('uk-fetched', 'Live read unavailable right now. Use the explorer links below.'); });

    fetch('/api/proof', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
      var tx = d.transactions || [], s = d.summary || { confirmed: tx.filter(function (t) { return t.success === true; }).length, unavailable: 0 }, ok = s.confirmed;
      set('uk-tx-ok', ok + ' / ' + tx.length);
      if (d.tests) set('uk-tests', d.tests.passed + ' / ' + d.tests.total + (d.tests.published === false ? ' (self-reported; test file not yet published)' : ''));
      var b = $('uk-tx-badge');
      if (b) { b.textContent = s.unavailable ? ok + ' of ' + tx.length + ' confirmed · ' + s.unavailable + ' unreadable right now (node outage)' : ok + ' of ' + tx.length + ' confirmed on-chain'; b.className = 'badge ' + (ok === tx.length ? 'badge-emerald' : 'badge-amber'); }
      $('uk-tx-rows').innerHTML = tx.map(function (t) {
        var st = t.success === true ? esc(t.result) + (t.stale ? ' · verified ' + esc(String(t.verifiedAt).slice(0, 10)) : '') : t.success === false ? esc('failed (' + t.result + ')') : 'unavailable (node outage) — check explorer';
        return '<tr><td>' + esc(t.label) + '</td><td>' + esc(t.network) + '</td><td class="' + (t.success === true ? 'uk-ok' : t.success === false ? 'uk-bad' : '') + '">' + st + '</td><td>' + (t.ledger ? fmt(t.ledger) : '—') + '</td><td>' + esc(t.time ? t.time.replace('T', ' ').replace('Z', '') : '—') + '</td><td><a target="_blank" rel="noopener" href="' + esc(t.explorer) + '">Explorer ↗</a></td></tr>';
      }).join('');
    }).catch(function () {
      set('uk-tx-ok', '—'); set('uk-tests', '—');
      $('uk-tx-rows').innerHTML = '<tr><td colspan="6">Live lookup unavailable right now. Every hash above links to a public explorer.</td></tr>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();

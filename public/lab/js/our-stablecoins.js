// Our Stablecoins & Live Proof: fills the panel from the site's read-only APIs.
// Nothing here is hard-coded as a result; if a lookup fails, the page says so.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return typeof n === 'number' ? n.toLocaleString('en-US') : '—'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function set(id, v) { var e = $(id); if (e) e.textContent = v; }

  function load() {
    if (!$('uk-tx-rows')) return;
    fetch('/api/pilot').then(function (r) { return r.json(); }).then(function (p) {
      set('uk-poly-supply', p.polygon ? fmt(p.polygon.totalSupply) : '—');
      set('uk-xrpl-supply', p.xrpl ? fmt(p.xrpl.obligations) : '—');
      if (p.polygon && p.xrpl) set('uk-fetched', 'Read ' + new Date(p.fetchedAt).toUTCString() + ' · Polygon block ' + fmt(p.polygon.blockNumber) + ' · XRPL ledger ' + fmt(p.xrpl.ledgerIndex));
    }).catch(function () { set('uk-poly-supply', '—'); set('uk-xrpl-supply', '—'); set('uk-fetched', 'Live read unavailable right now. Use the explorer links below.'); });

    fetch('/api/proof').then(function (r) { return r.json(); }).then(function (d) {
      var tx = d.transactions || [], ok = tx.filter(function (t) { return t.success; }).length;
      set('uk-tx-ok', ok + ' / ' + tx.length);
      if (d.tests) set('uk-tests', d.tests.passed + ' / ' + d.tests.total);
      var b = $('uk-tx-badge');
      if (b) { b.textContent = ok + ' of ' + tx.length + ' confirmed on-chain'; b.className = 'badge ' + (ok === tx.length ? 'badge-emerald' : 'badge-amber'); }
      $('uk-tx-rows').innerHTML = tx.map(function (t) {
        return '<tr><td>' + esc(t.label) + '</td><td>' + esc(t.network) + '</td><td class="' + (t.success ? 'uk-ok' : 'uk-bad') + '">' + esc(t.success ? t.result : 'not confirmed (' + t.result + ')') + '</td><td>' + (t.ledger ? fmt(t.ledger) : '—') + '</td><td>' + esc(t.time ? t.time.replace('T', ' ').replace('Z', '') : '—') + '</td><td><a target="_blank" rel="noopener" href="' + esc(t.explorer) + '">Explorer ↗</a></td></tr>';
      }).join('');
    }).catch(function () {
      set('uk-tx-ok', '—'); set('uk-tests', '—');
      $('uk-tx-rows').innerHTML = '<tr><td colspan="6">Live lookup unavailable right now. Every hash above links to a public explorer.</td></tr>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();

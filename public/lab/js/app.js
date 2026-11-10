/**
 * Main Application Controller
 * Handles routing, reactive DOM rendering, simulation execution,
 * and user interactions across all modules.
 */
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Core Engines
  const sandbox = new StablecoinSandbox();
  const baselCalc = new BaselCalculator();
  const isoEngine = new IsoStandardsEngine();

  // Elements
  const navButtons = document.querySelectorAll('.nav-btn');
  const viewPanels = document.querySelectorAll('.view-panel');
  const currentViewTitle = document.getElementById('current-view-title');

  // Navigation Logic
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetView = btn.getAttribute('data-view');
      navButtons.forEach(b => b.classList.remove('active'));
      viewPanels.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const panel = document.getElementById(`view-${targetView}`);
      if (panel) panel.classList.add('active');

      const viewNames = {
        'jurisdictions': 'Global Legal & Jurisdictional Matrix',
        'contracts': 'Contract Control Surfaces (verified on-chain)',
        'sandbox': 'Interactive On-Chain Sandbox & Compliance Console',
        'basel': 'BCBS SCO60 Cryptoasset Classification & Capital',
        'iso': 'ISO 20022 / 24165 / 17442 Interbank Messaging Studio',
        'forge': 'The Stablecoin Forge (jurisdiction-aware reference generator, unaudited)',
        'codex': 'Regulatory Codex & Institutional Architecture Vault',
        'quantum': 'Our Stablecoins & Live On-Chain Proof',
        'realvault': 'Genesis Deposit & Multi-Asset Vault (Simulation)',
        'warroom': 'Institutional Asset Ingestion War Room (Simulation)',
        'lending': 'Sovereign Lending Pool & Oracle (Simulation)',
        'bankportal': 'UnyKorn Treasury OS // Multi-Rail Clearing Rails & Laboratory'
      };
      if (currentViewTitle) currentViewTitle.textContent = viewNames[targetView] || 'Overview';
    });
  });

  // --- 1. JURISDICTIONS MODULE ---
  const J_TO_REGIME = { usa: 'us-genius', eu: 'eu-mica-emt', uk: 'uk-fca', singapore: 'sg-mas', hongkong: 'hk-hkma', uae: 'ae-cbuae', japan: 'jp-fsa', switzerland: 'ch-finma' };
  const escHtml = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function sourcedObligations(jid) {
    const data = (typeof REG_DATA !== 'undefined') ? REG_DATA : null;
    const r = data && data.regimes.find(x => x.id === J_TO_REGIME[jid]);
    if (!r) return '';
    const rows = r.obligations.map(o => `<li><strong>${escHtml(o.area)}:</strong> ${escHtml(o.text)} ${o.verified ? `<a href="${escHtml(o.source)}" target="_blank" rel="noopener">(${escHtml(o.sourceType)} source)</a>` : '<span class="badge badge-amber" style="font-size:10px">UNVERIFIED</span>'}</li>`).join('');
    return `<div style="margin-top: 12px; font-size: 12px; color: var(--text-muted);"><strong style="color: var(--text-main);">Sourced obligations (${escHtml(r.instrument)}; dataset ${escHtml(data.asOf)}; not legal advice)</strong><ul style="padding-left: 18px; margin-top: 6px;">${rows}</ul></div>`;
  }
  function renderJurisdictions(filterRegion = 'all', searchQuery = '') {
    const container = document.getElementById('jurisdictions-cards-container');
    if (!container) return;

    let items = JURISDICTIONS_DATA;
    if (filterRegion !== 'all') {
      items = items.filter(j => j.region.toLowerCase() === filterRegion.toLowerCase());
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter(j => j.name.toLowerCase().includes(q) || j.framework.toLowerCase().includes(q));
    }

    container.innerHTML = items.map(j => `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-header">
          <div class="card-title">
            <span style="font-size: 20px;">${j.flag}</span>
            <span>${j.name}</span>
            <span class="badge badge-cyan">${j.region}</span>
          </div>
          <span class="badge ${j.riskClassification.includes('Group 1b') ? 'badge-emerald' : 'badge-amber'}">${j.status.split('/')[0]}</span>
        </div>
        <div style="font-size: 13px; color: var(--accent-cyan); font-weight: 600; margin-bottom: 12px;">
          ⚖️ Framework: ${j.framework}
        </div>
        <div class="grid-2" style="margin-bottom: 14px;">
          <div style="background: var(--bg-surface-alt); padding: 12px; border-radius: 8px; border: 1px solid var(--border-subtle);">
            <div style="font-size: 11px; font-weight: 700; color: var(--accent-emerald); text-transform: uppercase;">Reserve Mandate (${j.reserveRequirements.backingRatio})</div>
            <ul style="padding-left: 18px; margin-top: 6px; font-size: 12px; color: var(--text-muted);">
              ${j.reserveRequirements.eligibleAssets.map(a => `<li>${a}</li>`).join('')}
            </ul>
          </div>
          <div style="background: var(--bg-surface-alt); padding: 12px; border-radius: 8px; border: 1px solid var(--border-subtle);">
            <div style="font-size: 11px; font-weight: 700; color: var(--accent-rose); text-transform: uppercase;">Prohibitions & Restrictions</div>
            <ul style="padding-left: 18px; margin-top: 6px; font-size: 12px; color: var(--text-muted);">
              ${j.reserveRequirements.prohibitions.map(p => `<li>${p}</li>`).join('')}
            </ul>
          </div>
        </div>
        <div style="font-size: 12px; margin-bottom: 10px; color: var(--text-muted);">
          <strong style="color: var(--text-main);">Redemption rights:</strong> ${j.redemptionRights}
        </div>
        <div style="font-size: 12px; margin-bottom: 10px; color: var(--text-muted);">
          <strong style="color: var(--text-main);">Bankruptcy Remoteness:</strong> ${j.bankruptcyRemoteness}
        </div>
        <div style="font-size: 12px; margin-bottom: 10px; color: var(--text-muted);">
          <strong style="color: var(--text-main);">Travel Rule Protocol:</strong> ${j.travelRuleCompliance}
        </div>
        <div style="background: rgba(245, 158, 11, 0.08); border-left: 3px solid var(--accent-amber); padding: 10px 14px; border-radius: 0 6px 6px 0; font-size: 12px; color: #92400e; margin-top: 12px;">
          <strong>Practitioner note:</strong> ${j.insiderDetails}
        </div>
        ${sourcedObligations(j.id)}
      </div>
    `).join('');
  }

  // --- 2. DECOMPILED CONTRACTS MODULE ---
  let currentContractId = 'usdt';

  function renderContractSelector() {
    const list = document.getElementById('contract-selector-list');
    if (!list) return;

    list.innerHTML = CONTRACTS_DATABASE.map(c => `
      <button class="nav-btn contract-pick-btn ${c.id === currentContractId ? 'active' : ''}" data-cid="${c.id}" style="margin-bottom: 6px;">
        <span class="badge badge-cyan" style="font-size: 11px; padding: 2px 6px;">${c.ticker}</span>
        <span>${c.name}</span>
      </button>
    `).join('');

    document.querySelectorAll('.contract-pick-btn').forEach(b => {
      b.addEventListener('click', () => {
        currentContractId = b.getAttribute('data-cid');
        renderContractSelector();
        renderContractDetails(currentContractId);
      });
    });
  }

  function renderContractDetails(cid) {
    const data = CONTRACTS_DATABASE.find(c => c.id === cid);
    const container = document.getElementById('contract-details-view');
    if (!data || !container) return;

    container.innerHTML = `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-header">
          <div>
            <span class="badge badge-cyan" style="font-size: 12px; padding: 3px 8px;">${data.ticker}</span>
            <span style="font-size: 18px; font-weight: 800; color: var(--text-main); margin-left: 8px;">${data.name}</span>
            <span style="font-size: 12px; color: var(--text-muted); margin-left: 12px;">(${data.category})</span>
          </div>
          <span class="badge badge-emerald">${data.chain}</span>
        </div>
        <div class="grid-3" style="margin-bottom: 16px;">
          <div class="stat-widget">
            <div class="stat-label">Mainnet Address</div>
            <div style="font-size: 12px; font-family: var(--font-mono); color: var(--accent-cyan); word-break: break-all; margin-top: 4px;">${data.address}</div>
          </div>
          <div class="stat-widget">
            <div class="stat-label">Architecture / Proxy</div>
            <div style="font-size: 13px; font-weight: 700; color: var(--text-main); margin-top: 4px;">${data.proxyType}</div>
          </div>
          <div class="stat-widget">
            <div class="stat-label">Bytecode (checked 2026-11-10)</div>
            <div style="font-size: 16px; font-weight: 800; color: var(--accent-emerald); margin-top: 4px;">${data.locCount}</div>
          </div>
        </div>

        <div style="margin-bottom: 16px;">
          <div style="font-size: 13px; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 8px;">Privileged Governance Roles</div>
          <div class="grid-2">
            ${data.roles.map(r => `
              <div style="background: var(--bg-surface-alt); padding: 10px 14px; border-radius: 6px; border: 1px solid var(--border-subtle); font-size: 12px;">
                <strong style="color: var(--accent-cyan);">${r.name}:</strong> <span style="color: var(--text-muted);">${r.power}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <div style="font-size: 14px; font-weight: 800; text-transform: uppercase; color: var(--accent-rose); margin-bottom: 12px;">
            Control surface: what the operator can do (${data.hiddenSecrets.length})
          </div>
          ${data.hiddenSecrets.map(s => `
            <div style="background: rgba(244, 63, 94, 0.05); border: 1px solid rgba(244, 63, 94, 0.25); border-radius: 8px; padding: 16px; margin-bottom: 14px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-size: 14px; font-weight: 700; color: var(--text-main);">${s.title}</span>
                <span class="badge ${s.severity === 'CRITICAL' ? 'badge-red' : s.severity === 'HIGH' ? 'badge-amber' : 'badge-cyan'}">${s.severity}</span>
              </div>
              <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px; line-height: 1.5;">${s.description}</p>
              <pre class="code-block"><code>${escapeHtml(s.codeSnippet)}</code></pre>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // --- 3. INTERACTIVE SANDBOX MODULE ---
  function updateSandboxUI() {
    // Total supply & status
    const supplyEl = document.getElementById('sb-total-supply');
    const pauseStatusEl = document.getElementById('sb-pause-status');
    const pauseBtn = document.getElementById('sb-btn-pause-toggle');

    if (supplyEl) supplyEl.textContent = `${sandbox.totalSupply.toLocaleString()} HGUSD`;
    if (pauseStatusEl) {
      pauseStatusEl.textContent = sandbox.paused ? 'PAUSED (Frozen)' : 'ACTIVE (Normal)';
      pauseStatusEl.className = `badge ${sandbox.paused ? 'badge-red' : 'badge-emerald'}`;
    }
    if (pauseBtn) {
      pauseBtn.textContent = sandbox.paused ? '▶️ Unpause Contract' : '⏸️ Trigger Circuit Breaker';
      pauseBtn.className = `btn ${sandbox.paused ? 'btn-primary' : 'btn-danger'}`;
    }

    // Ledger Table
    const tableBody = document.getElementById('sb-ledger-body');
    if (tableBody) {
      tableBody.innerHTML = Object.entries(sandbox.accounts).map(([addr, acc]) => `
        <tr>
          <td>
            <div style="font-weight: 700; color: var(--text-main);">${acc.label}</div>
            <div style="font-family: var(--font-mono); font-size: 11px; color: var(--text-dim);">${addr}</div>
          </td>
          <td style="font-weight: 800; font-size: 14px; color: var(--accent-cyan); font-family: var(--font-mono);">
            ${acc.balance.toLocaleString()} HGUSD
          </td>
          <td>
            <span class="badge ${acc.blacklisted ? 'badge-red' : 'badge-emerald'}">
              ${acc.blacklisted ? '🛑 Blacklisted' : '✅ Clear'}
            </span>
          </td>
          <td>
            <button class="btn btn-secondary btn-sm toggle-bl-btn" data-addr="${addr}" style="padding: 4px 8px; font-size: 11px;">
              ${acc.blacklisted ? 'Un-blacklist' : 'Blacklist'}
            </button>
            ${acc.blacklisted && acc.balance > 0 ? `
              <button class="btn btn-danger btn-sm wipe-btn" data-addr="${addr}" style="padding: 4px 8px; font-size: 11px; margin-left: 4px;">
                ⚖️ Seize/Wipe
              </button>
            ` : ''}
          </td>
        </tr>
      `).join('');

      // Wire row buttons
      document.querySelectorAll('.toggle-bl-btn').forEach(b => {
        b.addEventListener('click', () => {
          const addr = b.getAttribute('data-addr');
          const curr = sandbox.accounts[addr].blacklisted;
          try {
            sandbox.setBlacklist(sandbox.roles.blacklister, addr, !curr);
            showToast(`Sanctions status updated for ${sandbox.accounts[addr].label}`);
            updateSandboxUI();
          } catch (e) {
            alert(e.message);
          }
        });
      });

      document.querySelectorAll('.wipe-btn').forEach(b => {
        b.addEventListener('click', () => {
          const addr = b.getAttribute('data-addr');
          if (confirm(`Execute Law Enforcement Asset Forfeiture on ${sandbox.accounts[addr].label}? This will WIPE the balance to 0 and reduce total supply!`)) {
            try {
              sandbox.wipeBlacklistedAccount(sandbox.roles.blacklister, addr);
              showToast(`Confiscation complete: balance wiped to zero.`);
              updateSandboxUI();
            } catch (e) {
              alert(e.message);
            }
          }
        });
      });
    }

    // Select dropdowns
    const fromSelect = document.getElementById('sb-transfer-from');
    const toSelect = document.getElementById('sb-transfer-to');
    if (fromSelect && toSelect) {
      const options = Object.entries(sandbox.accounts).map(([addr, acc]) =>
        `<option value="${addr}">${acc.label} (${acc.balance.toLocaleString()} HGUSD)</option>`
      ).join('');
      fromSelect.innerHTML = options;
      toSelect.innerHTML = options;
      if (toSelect.children.length > 1) toSelect.selectedIndex = 1;
    }

    // Event Log
    const logContainer = document.getElementById('sb-event-stream');
    if (logContainer) {
      logContainer.innerHTML = sandbox.eventLog.map(evt => `
        <div style="padding: 8px 12px; border-bottom: 1px solid var(--border-subtle); font-size: 12px;">
          <div style="display: flex; justify-content: space-between; color: var(--text-dim); font-size: 11px;">
            <span>[#${evt.id}] ${evt.time}</span>
            <span class="badge ${evt.type.includes('REVERT') || evt.type.includes('CONFISCATION') ? 'badge-red' : 'badge-cyan'}">${evt.type}</span>
          </div>
          <div style="color: ${evt.type.includes('REVERT') ? '#b91c1c' : 'var(--text-main)'}; margin-top: 3px;">${evt.message}</div>
        </div>
      `).join('');
    }
  }

  // --- 4. BASEL CALCULATOR MODULE ---
  function updateBaselUI() {
    const val = (id, d) => { const v = parseFloat(document.getElementById(id)?.value); return Number.isFinite(v) ? v : d; };
    const on = (id, d) => document.getElementById(id)?.checked ?? d;
    const exposure = val('basel-holding-input', 100000000);
    const tier1 = val('basel-tier1-input', 5000000000);
    const cls = baselCalc.classify({
      issuerSupervisedWithPrudentialRules: on('basel-c-issuer', true),
      reservesMeetRedemptionRiskTest: on('basel-c-redeem', true),
      reserveAssetsMinimalRisk: on('basel-c-assets', true),
      rightsLegallyEnforceable: on('basel-c-legal', true),
      networkRisksMitigated: on('basel-c-network', true),
      intermediariesRegulated: on('basel-c-intermediaries', true),
      algorithmicStabilization: on('basel-c-algo', false),
      meetsHedgingRecognition: on('basel-c-hedge', false),
    });
    const cap = baselCalc.capital({ group: cls.group, exposure, tier1 });
    const liq = baselCalc.liquidityStress(exposure, 0.95, 0.35);
    const set = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };

    const badge = document.getElementById('basel-class-badge');
    if (badge) { badge.textContent = cls.label; badge.className = 'badge ' + (cls.group === '1b' ? 'badge-emerald' : cls.group === '2a' ? 'badge-amber' : 'badge-red'); }
    set('basel-rw-val', cap.effectiveGroup === '2b' ? '1250% (Group 2b)' : cls.group === '1b' ? 'Follows reserve assets' : 'Market-risk treatment (2a)');
    set('basel-cap-req', cap.capitalAt8pct != null ? `$${Math.round(cap.capitalAt8pct).toLocaleString()} USD` : 'Not estimated');
    set('basel-explanation', cap.explanation + (cap.limitStatus !== 'n/a' ? ` Group 2 exposure vs Tier 1: ${(cap.tier1Share * 100).toFixed(2)}%, ${cap.limitStatus}.` : ''));
    const lv = document.getElementById('basel-lcr-val');
    if (lv) { lv.textContent = liq.ratio; lv.style.color = liq.passes ? 'var(--accent-emerald)' : 'var(--accent-rose)'; }
    set('basel-lcr-desc', liq.assessment);
    const fl = document.getElementById('basel-failures-list');
    if (fl) {
      fl.textContent = '';
      const items = cls.failures.length ? cls.failures : ['All SCO60 Group 1b conditions selected. A holding bank\'s capital follows the reserve assets. Capital treatment only; not a custody permission or a regulatory determination.'];
      for (const t of items) { const li = document.createElement('li'); li.textContent = t; li.style.color = cls.failures.length ? '#b91c1c' : 'var(--accent-emerald)'; fl.append(li); }
    }
  }

  // --- 5. ISO 20022 GENERATOR MODULE ---
  function updateIsoUI() {
    const msgType = document.getElementById('iso-msg-select')?.value || 'pacs008';
    const amount = parseFloat(document.getElementById('iso-amount-input')?.value || 5000000);
    const tokenSymbol = document.getElementById('iso-token-select')?.value || 'HGUSD';
    const previewEl = document.getElementById('iso-xml-preview');
    if (!previewEl) return;

    let xml = '';
    const dti = isoEngine.registeredDTIs[tokenSymbol]?.dti || "XXDEMO005";

    if (msgType === 'pacs008') {
      xml = isoEngine.generatePacs008({
        amount,
        tokenSymbol,
        dti
      });
    } else {
      xml = isoEngine.generateCamt053({
        totalReservesUSD: amount * 1.004,
        onChainSupplyUSD: amount
      });
    }

    previewEl.textContent = xml;
  }

  // --- 6. FORGE GENERATOR MODULE ---
  const REGIME_IDS = ['us-genius', 'eu-mica-emt', 'uk-fca', 'sg-mas', 'hk-hkma', 'ae-cbuae', 'jp-fsa', 'ch-finma'];
  const TOGGLE_IDS = { enablePermit: 'forge-permit', enableBlacklist: 'forge-blacklist', enableWipe: 'forge-wipe', enablePause: 'forge-pause', enableRescuer: 'forge-rescuer' };
  let REG_DATA = null;
  fetch('/data/regulation.json').then(r => r.ok ? r.json() : null).then(d => { REG_DATA = d; updateForgeUI(); renderJurisdictions(); }).catch(() => {
    const el = document.getElementById('forge-checklist-preview'); if (el) el.textContent = 'Regulatory dataset unavailable; reload the page.';
  });

  function updateForgeUI() {
    let config = {
      name: document.getElementById('forge-name')?.value || "Reference Institutional Dollar",
      symbol: document.getElementById('forge-symbol')?.value || "RIDX",
      decimals: parseInt(document.getElementById('forge-decimals')?.value || 6),
    };
    for (const [k, id] of Object.entries(TOGGLE_IDS)) config[k] = document.getElementById(id)?.checked ?? true;
    config.regimes = REGIME_IDS.filter(id => document.getElementById('forge-reg-' + id)?.checked);

    const notes = document.getElementById('forge-reg-notes');
    if (REG_DATA) {
      config = StablecoinForge.applyJurisdictions(config, REG_DATA);
      // Reflect enforced controls in the UI and lock them while the regime is selected.
      for (const [k, id] of Object.entries(TOGGLE_IDS)) {
        const el = document.getElementById(id); if (!el) continue;
        const required = config.regimes.some(r => (REG_DATA.regimes.find(x => x.id === r)?.forge.required || []).some(c => ({ blacklist: 'enableBlacklist', wipe: 'enableWipe', pause: 'enablePause', rescuer: 'enableRescuer', permit: 'enablePermit' })[c] === k))
          || (k === 'enableBlacklist' && config.enableWipe && config.enforced.includes('enableBlacklist'));
        el.checked = !!config[k]; el.disabled = required;
        el.title = required ? 'Required by a selected jurisdiction' : '';
      }
      if (notes) notes.textContent = [config.enforced.length ? 'Switched on for the selected regimes: ' + config.enforced.join(', ') + '.' : '', ...config.warnings].filter(Boolean).join(' ');
      const cl = document.getElementById('forge-checklist-preview');
      if (cl) cl.textContent = StablecoinForge.generateComplianceChecklist({ name: config.name, symbol: config.symbol, regimes: config.regimes }, REG_DATA);
    }

    const codeBox = document.getElementById('forge-solidity-preview');
    if (codeBox) codeBox.textContent = StablecoinForge.generateSolidityContract(config);
    const deployBox = document.getElementById('forge-deploy-preview');
    if (deployBox) deployBox.textContent = StablecoinForge.generateDeploymentScript(config);
  }

  // Helper: Toast
  function showToast(msg) {
    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
  }

  // --- EVENT LISTENERS INITIALIZATION ---

  // Jurisdictions search
  const jSearchInput = document.getElementById('jurisdictions-search');
  const jRegionSelect = document.getElementById('jurisdictions-region-filter');
  if (jSearchInput && jRegionSelect) {
    const handleJFilter = () => renderJurisdictions(jRegionSelect.value, jSearchInput.value);
    jSearchInput.addEventListener('input', handleJFilter);
    jRegionSelect.addEventListener('change', handleJFilter);
  }

  // Sandbox buttons
  document.getElementById('sb-btn-transfer')?.addEventListener('click', () => {
    const from = document.getElementById('sb-transfer-from')?.value;
    const to = document.getElementById('sb-transfer-to')?.value;
    const amt = parseFloat(document.getElementById('sb-transfer-amount')?.value || 0);
    if (!amt || amt <= 0) return alert('Enter a valid transfer amount');
    try {
      sandbox.transfer('0xUser', from, to, amt);
      showToast(`Transfer of ${amt.toLocaleString()} HGUSD completed successfully!`);
      updateSandboxUI();
    } catch (e) {
      showToast(e.message);
      updateSandboxUI();
    }
  });

  document.getElementById('sb-btn-mint')?.addEventListener('click', () => {
    const to = document.getElementById('sb-transfer-from')?.value;
    const amt = parseFloat(document.getElementById('sb-mint-amount')?.value || 1000000);
    try {
      sandbox.mint(sandbox.roles.masterMinter, to, amt);
      showToast(`Minted ${amt.toLocaleString()} HGUSD to account`);
      updateSandboxUI();
    } catch (e) {
      alert(e.message);
    }
  });

  document.getElementById('sb-btn-pause-toggle')?.addEventListener('click', () => {
    try {
      sandbox.togglePause(sandbox.roles.pauser);
      showToast(sandbox.paused ? 'Circuit breaker active: transfers frozen' : 'Circuit breaker lifted');
      updateSandboxUI();
    } catch (e) {
      alert(e.message);
    }
  });

  document.getElementById('sb-btn-permit-sim')?.addEventListener('click', () => {
    const from = document.getElementById('sb-transfer-from')?.value;
    const spender = "0xUniswapV3Router4444444444444444444444444";
    const res = sandbox.simulatePermit(from, spender, 2500000);
    alert(`EIP-2612 Gasless Permit Signature Generated!\nDigest: ${res.digest}\nv: ${res.v}\nr: ${res.r.slice(0, 18)}...\ns: ${res.s.slice(0, 18)}...\nNonce: ${res.nonce}`);
    updateSandboxUI();
  });

  document.getElementById('sb-btn-reset')?.addEventListener('click', () => {
    if (confirm("Reset ledger to genesis state?")) {
      sandbox.resetToGenesis();
      showToast("Ledger reset to genesis.");
      updateSandboxUI();
    }
  });

  // Basel Inputs
  ['basel-holding-input', 'basel-tier1-input'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateBaselUI);
  });
  ['basel-c-issuer', 'basel-c-redeem', 'basel-c-assets', 'basel-c-legal', 'basel-c-network', 'basel-c-intermediaries', 'basel-c-algo', 'basel-c-hedge'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', updateBaselUI);
  });

  // ISO Inputs
  ['iso-msg-select', 'iso-amount-input', 'iso-token-select'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', updateIsoUI);
    document.getElementById(id)?.addEventListener('input', updateIsoUI);
  });

  // Copy ISO XML
  document.getElementById('btn-copy-iso')?.addEventListener('click', () => {
    const text = document.getElementById('iso-xml-preview')?.textContent || '';
    if (window.electronAPI) {
      window.electronAPI.copyToClipboard(text);
    } else {
      navigator.clipboard.writeText(text);
    }
    showToast('ISO 20022 XML copied to clipboard!');
  });

  // Forge Inputs
  ['forge-name', 'forge-symbol', 'forge-decimals'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateForgeUI);
  });
  ['forge-permit', 'forge-blacklist', 'forge-wipe', 'forge-pause', 'forge-rescuer'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', updateForgeUI);
  });

  // Copy / Save Forge Code
  document.getElementById('btn-copy-forge')?.addEventListener('click', () => {
    const text = document.getElementById('forge-solidity-preview')?.textContent || '';
    if (window.electronAPI) {
      window.electronAPI.copyToClipboard(text);
    } else {
      navigator.clipboard.writeText(text);
    }
    showToast('Solidity Smart Contract copied to clipboard!');
  });

  document.getElementById('btn-export-forge')?.addEventListener('click', async () => {
    const symbol = document.getElementById('forge-symbol')?.value || "RIDX";
    const text = document.getElementById('forge-solidity-preview')?.textContent || '';
    if (window.electronAPI) {
      const res = await window.electronAPI.saveFile(`${symbol}Token.sol`, text);
      if (res.success) {
        showToast(`Saved contract to: ${res.filePath}`);
      }
    } else {
      const blob = new Blob([text], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${symbol}Token.sol`;
      a.click();
      showToast('Solidity contract downloaded!');
    }
  });

  // Audio Player Engine (Ultra-smooth neural voice tracks + Web Speech fallback)
  let currentAudio = null;
  const btnAudioPlay = document.getElementById('btn-audio-play');
  const audioTrackSelect = document.getElementById('audio-track-select');
  const audioWaveAnim = document.getElementById('audio-wave-anim');

  function toggleAudio() {
    if (currentAudio && !currentAudio.paused) {
      currentAudio.pause();
      currentAudio = null;
      btnAudioPlay.textContent = '🎙️ Play Voice Briefing';
      btnAudioPlay.classList.remove('btn-danger');
      btnAudioPlay.classList.add('btn-primary');
      if (audioWaveAnim) audioWaveAnim.style.display = 'none';
      return;
    }

    const track = audioTrackSelect?.value || 'intro';
    const audioMap = {
      'intro': 'assets/audio/intro_briefing.mp3'
    };
    const audioUrl = audioMap[track] || 'assets/audio/intro_briefing.mp3';

    currentAudio = new Audio(audioUrl);
    btnAudioPlay.textContent = '⏹️ Stop Voice';
    btnAudioPlay.classList.remove('btn-primary');
    btnAudioPlay.classList.add('btn-danger');
    if (audioWaveAnim) audioWaveAnim.style.display = 'inline';

    currentAudio.play().catch(e => {
      console.warn("HTML5 audio playback notice, falling back to Web Speech:", e);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const text = track === 'intro' 
          ? "Welcome to the UnyKorn Settlement Lab. A production stablecoin is an institutional state machine combining ERC-20 ledgers and compliance hooks."
          : "Our next generation stablecoins, Aeterna Sovereign Dollar and Quantum Shielded Dollar, implement a hybrid dual-cryptographic architecture.";
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 0.92;
        const voices = window.speechSynthesis.getVoices();
        const naturalVoice = voices.find(v => v.name.includes('Natural') || v.name.includes('Google') || v.lang === 'en-US');
        if (naturalVoice) utter.voice = naturalVoice;
        window.speechSynthesis.speak(utter);
      }
    });

    currentAudio.onended = () => {
      btnAudioPlay.textContent = '🎙️ Play Voice Briefing';
      btnAudioPlay.classList.remove('btn-danger');
      btnAudioPlay.classList.add('btn-primary');
      if (audioWaveAnim) audioWaveAnim.style.display = 'none';
      currentAudio = null;
    };
  }

  btnAudioPlay?.addEventListener('click', toggleAudio);

  REGIME_IDS.forEach(id => document.getElementById('forge-reg-' + id)?.addEventListener('change', updateForgeUI));
  document.getElementById('btn-copy-checklist')?.addEventListener('click', () => {
    const t = document.getElementById('forge-checklist-preview')?.textContent || '';
    navigator.clipboard?.writeText(t).then(() => showToast('Checklist copied')).catch(() => {});
  });

  // INITIAL RUN
  renderJurisdictions();
  renderContractSelector();
  renderContractDetails(currentContractId);
  updateSandboxUI();
  updateBaselUI();
  updateIsoUI();
  updateForgeUI();
});

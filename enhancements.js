/* =========================================================================
   StayPilot Enhancement Layer — Non-destructive Motion & Paid Tier Value UI
   Safely augments the existing compiled React bundle without rebuilding it.
   ========================================================================= */
(function () {
  'use strict';

  // ---------- Saved Display Mode (Auto / Mobile / Computer) ----------
  const VIEW_MODE_KEY = 'staypilot_view_mode_v1';
  const VALID_MODES = ['auto', 'mobile', 'computer'];

  function readViewMode() {
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      if (saved && VALID_MODES.includes(saved)) return saved;
    } catch {}
    return 'auto';
  }

  function applyViewModeAttr(mode) {
    const html = document.documentElement;
    if (mode === 'mobile' || mode === 'computer') {
      html.setAttribute('data-sp-layout', mode);
    } else {
      html.removeAttribute('data-sp-layout');
    }
  }

  applyViewModeAttr(readViewMode());

  // ---------- Handle Email Confirmation / Recovery Callback ----------
  let pendingToast = null;
  (function handleAuthCallback() {
    try {
      const rawHash = window.location.hash || '';
      if (rawHash.includes('access_token=') || rawHash.includes('error_description=')) {
        const queryPart = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
        const params = new URLSearchParams(queryPart);
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        const type = params.get('type') || '';
        const errDesc = params.get('error_description');

        if (accessToken) {
          localStorage.setItem('staypilot_token', accessToken);
          if (refreshToken) {
            localStorage.setItem('staypilot_refresh_token', refreshToken);
          }
          const nextHash = type === 'recovery' ? '#/reset-password' : '#/dashboard';
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search + nextHash
          );
          pendingToast =
            type === 'recovery'
              ? 'Verification complete. You can now set a new password.'
              : 'Email confirmed! Welcome to StayPilot.';
        } else if (errDesc) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search + '#/login'
          );
          pendingToast = errDesc;
        }
      }
    } catch {}
  })();

  function showPendingToast() {
    if (!pendingToast) return;
    const msg = pendingToast;
    pendingToast = null;
    const toast = document.createElement('div');
    toast.setAttribute('role', 'status');
    toast.textContent = msg;
    toast.style.cssText =
      'position:fixed;bottom:82px;right:20px;z-index:10001;padding:12px 18px;border-radius:10px;background:#0b192c;color:#ffffff;border:1px solid rgba(45,212,191,0.55);font-size:13px;font-weight:600;box-shadow:0 16px 36px -12px rgba(0,0,0,0.45);transition:opacity 300ms ease,transform 300ms ease;';
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      setTimeout(() => toast.remove(), 320);
    }, 5000);
  }

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Global Progress Bars ----------
  let scrollBar = null;
  let routeBar = null;

  function ensureBars() {
    if (!scrollBar) {
      scrollBar = document.createElement('div');
      scrollBar.id = 'sp-scroll-bar';
      document.body.appendChild(scrollBar);
    }
    if (!routeBar) {
      routeBar = document.createElement('div');
      routeBar.id = 'sp-route-progress';
      document.body.appendChild(routeBar);
    }
  }

  function updateScrollBar() {
    if (!scrollBar) return;
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    scrollBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  function pulseRouteBar() {
    if (!routeBar || prefersReducedMotion) return;
    routeBar.classList.remove('is-active');
    void routeBar.offsetWidth;
    routeBar.classList.add('is-active');
  }

  // ---------- Scroll Reveal Observer ----------
  const revealed = new WeakSet();
  let revealObserver = null;

  function getRevealObserver() {
    if (revealObserver) return revealObserver;
    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion) {
      return null;
    }
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    return revealObserver;
  }

  function markReveal(el, delayMs) {
    if (!el || revealed.has(el)) return;
    revealed.add(el);
    el.classList.add('sp-reveal');
    if (delayMs > 0) {
      el.style.setProperty('--sp-delay', `${Math.min(delayMs, 420)}ms`);
    }
    const obs = getRevealObserver();
    if (!obs) {
      el.classList.add('is-visible');
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      requestAnimationFrame(() => el.classList.add('is-visible'));
    } else {
      obs.observe(el);
    }
    // Safety fallback so nothing can ever remain hidden
    setTimeout(() => el.classList.add('is-visible'), 900);
  }

  // ---------- Card Hover Enhancement (cursor tracking removed) ----------
  const spotlightBound = new WeakSet();
  function bindSpotlight(el) {
    if (!el || spotlightBound.has(el)) return;
    spotlightBound.add(el);
    el.classList.add('sp-spotlight');
  }

  // ---------- Button Shine Sweep ----------
  function enhanceButtons(root) {
    const btns = root.querySelectorAll('a, button');
    for (const btn of btns) {
      if (btn.dataset.spShine) continue;
      const cls = btn.className || '';
      if (
        typeof cls === 'string' &&
        (cls.includes('bg-teal-600') ||
          cls.includes('bg-teal-500') ||
          cls.includes('bg-[#0b192c]'))
      ) {
        btn.classList.add('sp-btn-shine');
        btn.dataset.spShine = '1';
      }
    }
  }

  // ---------- Hero Ambient Overlay ----------
  let lastHeroNode = null;
  function enhanceHero() {
    const hero = document.querySelector('#root section.relative.overflow-hidden');
    if (!hero || hero.dataset.spHero) return;
    hero.dataset.spHero = '1';
    hero.classList.add('sp-hero-enhanced');
    lastHeroNode = hero;

    const grid = document.createElement('div');
    grid.className = 'sp-hero-grid-overlay';
    grid.dataset.spInjected = '1';

    const orb1 = document.createElement('div');
    orb1.className = 'sp-hero-orb sp-hero-orb--one';
    orb1.dataset.spInjected = '1';

    const orb2 = document.createElement('div');
    orb2.className = 'sp-hero-orb sp-hero-orb--two';
    orb2.dataset.spInjected = '1';

    hero.insertBefore(orb2, hero.firstChild);
    hero.insertBefore(orb1, hero.firstChild);
    hero.insertBefore(grid, hero.firstChild);
    if (!prefersReducedMotion && typeof mountHeroNeuralCanvas === 'function') {
      mountHeroNeuralCanvas(hero);
    }
  }

  function updateHeroParallax() {
    if (!lastHeroNode || !document.contains(lastHeroNode) || prefersReducedMotion) {
      return;
    }
    const y = window.scrollY;
    if (y > 900) return;
    const orb1 = lastHeroNode.querySelector('.sp-hero-orb--one');
    const orb2 = lastHeroNode.querySelector('.sp-hero-orb--two');
    if (orb1) orb1.style.transform = `translate3d(0, ${(y * 0.16).toFixed(1)}px, 0)`;
    if (orb2) orb2.style.transform = `translate3d(0, ${(-y * 0.1).toFixed(1)}px, 0)`;
  }

  // ---------- Paid Tier Highlight Copy ----------
  const HIGHLIGHT_RE =
    /(0%-?commission|2[×x] capacity|unlimited rooms|two-way ota|99\.95%|15-min|4-hr|4-hour|sso|white-label|rate-parity|night audit|smart-lock|executive|forecasting|qr pass)/i;

  function addRibbon(card, type, text) {
    if (card.querySelector('.sp-tier-ribbon')) return;
    const ribbon = document.createElement('div');
    ribbon.className = `sp-tier-ribbon sp-tier-ribbon--${type}`;
    ribbon.dataset.spInjected = '1';
    ribbon.textContent = text;
    card.appendChild(ribbon);
  }

  function getElementText(el) {
    return (el && el.textContent ? el.textContent : '').replace(/\s+/g, ' ').trim();
  }

  function getCardTitle(card) {
    if (!card || !card.querySelector) return '';
    const heading = card.querySelector('h2, h3, h4, .text-sm.font-semibold');
    if (heading) return getElementText(heading).toLowerCase();
    const firstEl = card.firstElementChild;
    return firstEl ? getElementText(firstEl).toLowerCase() : '';
  }

  function isCurrentPlanCard(card) {
    if (!card || !card.querySelectorAll) return false;
    const buttons = card.querySelectorAll('button');
    for (const btn of buttons) {
      if (/^active plan$/i.test(getElementText(btn))) return true;
    }
    const nodes = card.querySelectorAll('span, div');
    for (const node of nodes) {
      if (node.children && node.children.length > 0) continue;
      if (/^(current plan|active plan)$/i.test(getElementText(node))) return true;
    }
    return false;
  }

  function isBasePricingGrid(grid) {
    if (!grid || !grid.children) return false;
    const found = new Set();
    for (const child of Array.from(grid.children)) {
      if (child.nodeType !== 1) continue;
      const tier = classifyPricingCard(child);
      if (tier) found.add(tier);
    }
    return found.has('starter') && found.has('professional') && found.has('enterprise');
  }

  function classifyPricingCard(card) {
    if (!card) return null;
    const title = getCardTitle(card);
    if (title === 'enterprise') return 'enterprise';
    if (title === 'professional') return 'professional';
    if (title === 'starter') return 'starter';

    // Fallback when heading structure differs (e.g., concatenated textContent)
    const text = (card.innerText || card.textContent || '').trim();
    if (!text) return null;
    if (/Enterprise/i.test(title || text) && /\$101|₹8,499|₹6,799|\$81/.test(text)) {
      return 'enterprise';
    }
    if (/Professional/i.test(title || text) && /\$19|₹999|₹799|\$15/.test(text)) {
      return 'professional';
    }
    if (/Starter/i.test(title || text) && /Free/i.test(text)) {
      return 'starter';
    }
    return null;
  }

  // ---------- Interactive ROI & Comparison Drawer ----------
  const COMPARE_ROWS = [
    ['Properties & Staff', '1 prop / 4 staff', '10 props / 100 staff (2×)', 'Unlimited', 'Unlimited + group P&L', 'Unlimited + multi-entity'],
    ['Rooms & Beds', 'Up to 10 rooms', 'Unlimited (0 fees)', 'Unlimited', 'Unlimited', 'Unlimited'],
    ['Guest QR & ID Capture', 'Pass + Scan', 'Pass + Offline Queue', 'Pass + Verified ID Log', 'Multi-property QR Desk', 'Custom branded passes'],
    ['Executive Statistics', 'Basic summary', 'Core ADR/RevPAR/Mix', '+ GOPPAR, Ops & Bench', '+ 30/60/90d Forecast', '+ Health Index & Anomalies'],
    ['Exports & Print Packs', 'Basic view', 'Print Pass & PDF Report', '+ CSV Export & Audits', 'Group P&L + cohorts', 'Boardroom .md + .csv + PDF'],
    ['OTA Channel Sync', 'Manual only', 'Two-way (5 major OTAs)', 'Two-way + rate parity', 'Auto parity auditor', 'Custom global channels'],
    ['Direct Booking Engine', 'Basic page', '0% commission + upsells', 'White-label & domain', 'Multi-brand engine', 'Native white-label app'],
    ['API & Integrations', '—', 'Webhooks ready', 'Full REST API & PMS', 'ERP sync + cluster', 'Private isolated tenant'],
    ['Security & Compliance', 'Standard', 'Role controls', 'SSO/SAML 2.0 & SOC-2', 'Multi-region RBAC', 'SOC-2 packs + residency'],
    ['Support SLA', 'Community', '4-hr email & live chat', '24/7 (15-min SLA)', 'Dedicated mgr (10-min)', 'War-room (5-min 24/7)'],
  ];

  function buildRoiDrawer(isBilling) {
    const shell = document.createElement('div');
    shell.className = `sp-roi-shell${isBilling ? ' sp-roi-shell--billing' : ''}`;
    shell.dataset.spInjected = '1';
    shell.dataset.spRoi = isBilling ? 'billing' : 'landing';

    const rowsHtml = COMPARE_ROWS.map(
      ([label, free, pro, ent, scale, sov]) =>
        `<tr>
          <td><strong>${label}</strong></td>
          <td>${free}</td>
          <td class="is-pro-col">${pro}</td>
          <td class="is-ent-col">${ent}</td>
          <td class="is-pro-col">${scale}</td>
          <td class="is-ent-col">${sov}</td>
        </tr>`
    ).join('');

    shell.innerHTML = `
      <div class="sp-roi-bar">
        <div class="sp-roi-meta">
          <span class="sp-roi-dot" aria-hidden="true"></span>
          <div>
            <div class="sp-roi-title">5 plans from Free up to Global Sovereign ($1,999/mo) with scaling Executive Statistics &amp; Front-Desk Tools</div>
            <div class="sp-roi-sub">Compare Professional, Enterprise, Chain Scale &amp; Global Sovereign analytics, exports &amp; QR workflows side-by-side.</div>
          </div>
        </div>
        <div class="sp-roi-bar-actions">
          <button type="button" class="sp-demo-launch-btn" data-sp-demo-launch>Try Live Preview</button>
          <button type="button" class="sp-roi-toggle" aria-expanded="false">
            <span>ROI Estimator &amp; Full Comparison</span>
            <span class="sp-roi-toggle-arrow" aria-hidden="true">▾</span>
          </button>
        </div>
      </div>
      <div class="sp-roi-panel" aria-hidden="true">
        <div class="sp-roi-panel-inner">
          <div class="sp-roi-content">
            <div class="sp-roi-calc">
              <div>
                <div class="sp-roi-label">
                  <span>Your room / unit count</span>
                  <strong data-sp-rooms-val>16 rooms</strong>
                </div>
                <input class="sp-roi-slider" data-sp-rooms type="range" min="5" max="100" step="1" value="16" />
              </div>
              <div>
                <div class="sp-roi-label">
                  <span>Avg. nightly rate (USD)</span>
                  <strong data-sp-rate-val>$85 / night</strong>
                </div>
                <input class="sp-roi-slider" data-sp-rate type="range" min="35" max="350" step="5" value="85" />
              </div>
              <div class="sp-roi-result">
                <div class="sp-roi-result-kicker">Est. Monthly Uplift</div>
                <div class="sp-roi-result-num" data-sp-uplift>+$2,140/mo</div>
                <div class="sp-roi-result-note" data-sp-roi-note>~112× Professional plan ($19/mo)</div>
              </div>
            </div>
            <div class="sp-compare-wrap">
              <table class="sp-compare-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Starter (Free)</th>
                    <th class="is-pro-col">Professional ($19/mo)</th>
                    <th class="is-ent-col">Enterprise ($101/mo)</th>
                    <th class="is-pro-col">Chain Scale ($599/mo)</th>
                    <th class="is-ent-col">Global Sovereign ($1,999/mo)</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
            <div class="sp-roi-share-row">
              <div class="sp-roi-disclaimer" style="margin:0;flex:1;">
                Illustrative estimate assuming ~60% occupancy, +5% smart-pricing lift, and 15% of bookings shifted from 15%-commission OTAs to your 0%-commission direct booking engine. Actual results vary by property and market.
              </div>
              <div class="sp-roi-share-actions">
                <button type="button" class="sp-roi-share-btn" data-sp-share-link>Copy Share Link</button>
                <button type="button" class="sp-roi-share-btn sp-roi-share-btn--primary" data-sp-share-text>Copy Savings Summary</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const toggleBtn = shell.querySelector('.sp-roi-toggle');
    const panel = shell.querySelector('.sp-roi-panel');
    const roomsInput = shell.querySelector('[data-sp-rooms]');
    const rateInput = shell.querySelector('[data-sp-rate]');
    const roomsVal = shell.querySelector('[data-sp-rooms-val]');
    const rateVal = shell.querySelector('[data-sp-rate-val]');
    const upliftEl = shell.querySelector('[data-sp-uplift]');
    const noteEl = shell.querySelector('[data-sp-roi-note]');

    const shareLinkBtn = shell.querySelector('[data-sp-share-link]');
    const shareTextBtn = shell.querySelector('[data-sp-share-text]');
    const demoBtn = shell.querySelector('[data-sp-demo-launch]');

    function getEstimateValues() {
      const rooms = Number(roomsInput.value);
      const rate = Number(rateInput.value);
      const monthlyGross = rooms * rate * 30 * 0.6;
      const pricingLift = monthlyGross * 0.05;
      const otaSavings = monthlyGross * 0.15 * 0.15;
      const total = Math.round(pricingLift + otaSavings);
      const annual = total * 12;
      return { rooms, rate, total, annual };
    }

    function recalc() {
      const { rooms, rate, total } = getEstimateValues();
      roomsVal.textContent = `${rooms} rooms`;
      rateVal.textContent = `$${rate} / night`;

      const fmt = total.toLocaleString('en-US');

      upliftEl.textContent = `+$${fmt}/mo`;
      if (rooms >= 35) {
        const mult = Math.max(1, Math.round(total / 101));
        noteEl.textContent = `~${mult}× Enterprise plan ($101/mo) · ideal for portfolios`;
      } else {
        const mult = Math.max(1, Math.round(total / 19));
        noteEl.textContent = `~${mult}× Professional plan ($19/mo)`;
      }
    }

    // Auto-fill from shared calculator link (?rooms=...&rate=...)
    let autoOpened = false;
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const qr = parseInt(sp.get('rooms') || '', 10);
      const qrate = parseInt(sp.get('rate') || '', 10);
      if (Number.isFinite(qr) && qr >= 5 && qr <= 100) {
        roomsInput.value = String(qr);
        autoOpened = true;
      }
      if (Number.isFinite(qrate) && qrate >= 35 && qrate <= 350) {
        rateInput.value = String(qrate);
        autoOpened = true;
      }
    } catch {}

    recalc();
    roomsInput.addEventListener('input', recalc);
    rateInput.addEventListener('input', recalc);

    if (demoBtn) {
      demoBtn.addEventListener('click', openDemoPreview);
    }

    if (shareLinkBtn) {
      shareLinkBtn.addEventListener('click', async () => {
        const { rooms, rate } = getEstimateValues();
        const url = `${window.location.origin}${window.location.pathname}?rooms=${rooms}&rate=${rate}${window.location.hash || ''}`;
        try {
          await navigator.clipboard.writeText(url);
          showToastMessage('Shareable estimate link copied!');
        } catch {
          showToastMessage(`Copy link: ${url}`);
        }
      });
    }

    if (shareTextBtn) {
      shareTextBtn.addEventListener('click', async () => {
        const { rooms, rate, total, annual } = getEstimateValues();
        const shareUrl = `${window.location.origin}${window.location.pathname}?rooms=${rooms}&rate=${rate}`;
        const summary = `StayPilot savings estimate (${rooms} rooms at $${rate}/night): +$${total.toLocaleString('en-US')}/mo (~$${annual.toLocaleString('en-US')}/yr) by optimizing rates & shifting 15% of OTA bookings direct. Try it: ${shareUrl}`;
        try {
          await navigator.clipboard.writeText(summary);
          showToastMessage('Savings summary copied — ready to share!');
        } catch {
          showToastMessage('Could not copy automatically — please try Copy Share Link.');
        }
      });
    }

    function setOpen(open) {
      shell.classList.toggle('is-open', open);
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    }

    if (autoOpened) {
      setOpen(true);
    }

    toggleBtn.addEventListener('click', () => {
      setOpen(!shell.classList.contains('is-open'));
    });

    return shell;
  }

  function isBillingRoute() {
    return `${window.location.hash || ''} ${window.location.pathname || ''}`.toLowerCase().includes('/billing');
  }

  function enhancePricingGrids() {
    const isBilling = isBillingRoute();
    const seenGrids = new Set();
    const candidateGrids = Array.from(document.querySelectorAll('#root .grid.md\\:grid-cols-3'));
    if (isBilling) {
      document.querySelectorAll('#root main .grid').forEach((g) => {
        if (g.closest('[data-sp-injected="1"]')) return;
        if (isBasePricingGrid(g)) {
          candidateGrids.push(g);
        }
      });
    }

    candidateGrids.forEach((grid) => {
      if (seenGrids.has(grid)) return;
      seenGrids.add(grid);
      const cards = Array.from(grid.children).filter((c) => c.nodeType === 1);
      if (cards.length < 3) return;

      let matched = 0;
      let detectedActiveBasePlan = null;
      cards.forEach((card, idx) => {
        const tier = classifyPricingCard(card);
        if (!tier) return;
        matched++;
        card.classList.add('sp-tier-card');
        card.dataset.spPricingCard = '1';
        bindSpotlight(card);
        if (!isBilling) {
          markReveal(card, idx * 90);
        } else {
          card.classList.remove('sp-reveal');
          card.classList.add('is-visible');
          card.style.opacity = '';
          card.style.transform = '';
        }

        if (tier === 'professional') {
          card.classList.add('sp-tier-pro');
          addRibbon(card, 'pro', '★ Most Popular · Best Value');
        } else if (tier === 'enterprise') {
          card.classList.add('sp-tier-ent');
          addRibbon(card, 'ent', '◆ All-Inclusive · Unlimited');
        } else {
          card.classList.add('sp-tier-free');
          addRibbon(card, 'free', 'Free Forever');
        }

        if (isBilling && isCurrentPlanCard(card)) {
          detectedActiveBasePlan = tier;
        }

        const items = card.querySelectorAll('li span');
        items.forEach((span) => {
          if (HIGHLIGHT_RE.test(span.textContent || '')) {
            span.classList.add('sp-feat-highlight');
          }
        });
      });

      const isBillingPricingGrid = isBilling && isBasePricingGrid(grid);

      if (matched >= 2 || isBillingPricingGrid) {
        const key = isBilling ? 'billing' : 'landing';
        const parent = grid.parentElement;
        if (!parent) return;

        let prem = parent.querySelector(`[data-sp-premium="${key}"]`);
        if (!prem) {
          prem = buildPremiumPlansSection(isBilling);
          grid.insertAdjacentElement('afterend', prem);
          if (!isBilling) {
            markReveal(prem, 140);
          } else {
            prem.classList.remove('sp-reveal');
            prem.classList.add('is-visible');
          }
        } else if (isBilling) {
          prem.hidden = false;
          prem.classList.remove('sp-reveal');
          prem.classList.add('is-visible');
          prem.style.opacity = '';
          prem.style.display = '';
        }

        let drawer = parent.querySelector(`[data-sp-roi="${key}"]`);
        if (!drawer) {
          const anchor = parent.querySelector(`[data-sp-premium="${key}"]`) || grid;
          drawer = buildRoiDrawer(isBilling);
          anchor.insertAdjacentElement('afterend', drawer);
          if (!isBilling) {
            markReveal(drawer, 190);
          } else {
            drawer.classList.remove('sp-reveal');
            drawer.classList.add('is-visible');
          }
        } else if (isBilling) {
          drawer.hidden = false;
          drawer.classList.remove('sp-reveal');
          drawer.classList.add('is-visible');
        }

        if (detectedActiveBasePlan) {
          if (detectedActiveBasePlan === 'professional' || detectedActiveBasePlan === 'enterprise') {
            applyDetectedPlanFallback(detectedActiveBasePlan);
            if (aiState.lastBadgePlan !== detectedActiveBasePlan) {
              updateAiTriggerBadge(detectedActiveBasePlan);
            }
            syncPremiumPlanCards(detectedActiveBasePlan);
          } else if (
            !aiState.lastBadgePlan ||
            aiState.lastBadgePlan === 'starter'
          ) {
            updateAiTriggerBadge('starter');
            syncPremiumPlanCards('starter');
          } else {
            syncPremiumPlanCards(aiState.lastBadgePlan);
          }
        } else if (aiState.lastBadgePlan) {
          syncPremiumPlanCards(aiState.lastBadgePlan);
        }
      }
    });
  }

  // ---------- Reveal Sections & Cards Across the App ----------
  function enhanceGeneralCards() {
    const isBilling = isBillingRoute();
    const sections = document.querySelectorAll('#root section');
    sections.forEach((sec, idx) => {
      if (idx === 0) return;
      const headings = sec.querySelectorAll('h2, h3');
      headings.forEach((h, hi) => markReveal(h, hi * 50));
    });

    const cardGrids = document.querySelectorAll('#root .grid');
    cardGrids.forEach((grid) => {
      if (grid.closest('[data-sp-injected="1"]')) return;
      if (isBilling && grid.classList.contains('md:grid-cols-3')) return;
      const children = Array.from(grid.children).filter((c) => c.nodeType === 1);
      if (children.length < 2 || children.length > 12) return;
      children.forEach((card, i) => {
        if (card.dataset && (card.dataset.spPricingCard === '1' || card.dataset.spInjected === '1')) return;
        const cls = typeof card.className === 'string' ? card.className : '';
        if (cls.includes('rounded-') && (cls.includes('border') || cls.includes('shadow'))) {
          bindSpotlight(card);
          if (!isBilling) {
            markReveal(card, i * 65);
          } else {
            card.classList.remove('sp-reveal');
            card.classList.add('is-visible');
            card.style.opacity = '';
          }
        }
      });
    });
  }

  // ---------- Cleanup Injected Nodes on Route Change ----------
  function cleanupInjected() {
    document.querySelectorAll('[data-sp-injected="1"]').forEach((node) => {
      node.remove();
    });
    document.querySelectorAll('[data-sp-hero]').forEach((node) => {
      delete node.dataset.spHero;
    });
  }

  let routeEnterTimer = null;
  function applyRouteEntrance() {
    pulseRouteBar();
    const target =
      document.querySelector('#root main') ||
      document.querySelector('#root > div');
    if (target && !prefersReducedMotion) {
      if (routeEnterTimer) clearTimeout(routeEnterTimer);
      target.classList.remove('sp-route-enter');
      void target.offsetWidth;
      target.classList.add('sp-route-enter');
      const cleanup = () => {
        target.classList.remove('sp-route-enter');
        target.removeEventListener('animationend', cleanup);
        if (routeEnterTimer) {
          clearTimeout(routeEnterTimer);
          routeEnterTimer = null;
        }
      };
      target.addEventListener('animationend', cleanup, { once: true });
      routeEnterTimer = setTimeout(cleanup, 520);
    }
  }

  function closeTopModal() {
    const modals = document.querySelectorAll('#root .fixed.inset-0.z-50.items-center.justify-center');
    if (!modals.length) return false;
    const top = modals[modals.length - 1];
    const closeBtn = top.querySelector(':scope > div > div:first-child button');
    if (closeBtn) {
      closeBtn.click();
      return true;
    }
    return false;
  }

  function bindModalDismiss() {
    document.addEventListener('click', (ev) => {
      const target = ev.target;
      if (
        target &&
        target.nodeType === 1 &&
        target.matches('#root .fixed.inset-0.z-50.items-center.justify-center')
      ) {
        const closeBtn = target.querySelector(':scope > div > div:first-child button');
        if (closeBtn) closeBtn.click();
      }
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      const deskBackdrop = document.querySelector('.sp-desk-backdrop');
      if (deskBackdrop) {
        deskBackdrop.remove();
        return;
      }
      const demoBackdrop = document.querySelector('.sp-demo-backdrop');
      if (demoBackdrop) {
        demoBackdrop.remove();
        return;
      }
      const cmdBackdrop = document.querySelector('.sp-cmd-backdrop');
      if (cmdBackdrop) {
        cmdBackdrop.remove();
        return;
      }
      const aiDrawer = document.querySelector('.sp-ai-backdrop');
      if (aiDrawer) {
        aiDrawer.remove();
        return;
      }
      const overlay = document.querySelector('.sp-cam-backdrop, .sp-lightbox-backdrop');
      if (overlay) {
        const btn = overlay.querySelector('[data-sp-cam-close], [data-sp-lb-close]');
        if (btn) btn.click();
        return;
      }
      closeTopModal();
    });
  }

  // ---------- Guest ID Document Store (Upload + Live Camera Capture) ----------
  const DOCS_KEY = 'staypilot_guest_docs_v1';
  const MAX_PDF_BYTES = 1.5 * 1024 * 1024;
  let pendingGuestDoc = null;

  function loadAllGuestDocs() {
    try {
      const raw = localStorage.getItem(DOCS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveAllGuestDocs(map) {
    try {
      localStorage.setItem(DOCS_KEY, JSON.stringify(map));
      return true;
    } catch {
      return false;
    }
  }

  window.__spGuestDocs = {
    getPending() {
      return pendingGuestDoc;
    },
    clearPending() {
      pendingGuestDoc = null;
    },
    commitPending(guestId) {
      if (!guestId || !pendingGuestDoc) return false;
      const hasContent =
        pendingGuestDoc.dataUrl || pendingGuestDoc.idType || pendingGuestDoc.idNumber;
      if (!hasContent) {
        pendingGuestDoc = null;
        return false;
      }
      const all = loadAllGuestDocs();
      all[guestId] = { ...pendingGuestDoc, updatedAt: new Date().toISOString() };
      const ok = saveAllGuestDocs(all);
      pendingGuestDoc = null;
      return ok;
    },
    get(guestId) {
      if (!guestId) return null;
      const all = loadAllGuestDocs();
      return all[guestId] || null;
    },
    set(guestId, doc) {
      if (!guestId) return false;
      const all = loadAllGuestDocs();
      if (!doc || (!doc.dataUrl && !doc.idType && !doc.idNumber)) {
        delete all[guestId];
      } else {
        all[guestId] = { ...doc, updatedAt: new Date().toISOString() };
      }
      return saveAllGuestDocs(all);
    },
  };

  function compressImageToDataUrl(fileOrCanvas, fileName) {
    return new Promise((resolve, reject) => {
      const finishFromCanvas = (canvas) => {
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          resolve({
            dataUrl,
            mimeType: 'image/jpeg',
            fileName: fileName || 'id-photo.jpg',
          });
        } catch (err) {
          reject(err);
        }
      };

      if (fileOrCanvas instanceof HTMLCanvasElement) {
        finishFromCanvas(fileOrCanvas);
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Could not decode image file.'));
        img.onload = () => {
          const maxDim = 1280;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          finishFromCanvas(canvas);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(fileOrCanvas);
    });
  }

  function processUploadedFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('No file selected.'));
        return;
      }
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        if (file.size > MAX_PDF_BYTES) {
          reject(new Error('PDF must be 1.5 MB or smaller.'));
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read PDF file.'));
        reader.onload = () =>
          resolve({
            dataUrl: String(reader.result),
            mimeType: 'application/pdf',
            fileName: file.name || 'id-document.pdf',
          });
        reader.readAsDataURL(file);
        return;
      }
      if (file.type.startsWith('image/')) {
        compressImageToDataUrl(file, file.name || 'id-document.jpg')
          .then(resolve)
          .catch(reject);
        return;
      }
      reject(new Error('Please choose an image (JPG, PNG, WebP) or a PDF file.'));
    });
  }

  function isSafePreviewUrl(url) {
    if (typeof url !== 'string') return false;
    return /^(data:(image\/(png|jpe?g|webp|gif)|application\/pdf);base64,|blob:)/i.test(url.trim());
  }

  function openLightbox(doc) {
    if (!doc || !isSafePreviewUrl(doc.dataUrl)) return;
    const safeName = typeof doc.fileName === 'string' && doc.fileName.trim()
      ? doc.fileName.trim()
      : 'Identification document';
    const downloadName = safeName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'id-document.jpg';

    const backdrop = document.createElement('div');
    backdrop.className = 'sp-lightbox-backdrop';

    const inner = document.createElement('div');
    inner.className = 'sp-lightbox-inner';
    inner.setAttribute('role', 'dialog');
    inner.setAttribute('aria-modal', 'true');
    inner.setAttribute('aria-label', 'Identification document preview');

    const img = document.createElement('img');
    img.src = doc.dataUrl;
    img.alt = safeName;

    const bar = document.createElement('div');
    bar.className = 'sp-lightbox-bar';

    const nameSpan = document.createElement('span');
    nameSpan.textContent = safeName;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '0.5rem';

    const dl = document.createElement('a');
    dl.className = 'sp-id-btn sp-id-btn--primary';
    dl.href = doc.dataUrl;
    dl.setAttribute('download', downloadName);
    dl.textContent = 'Download';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-id-btn';
    closeBtn.textContent = 'Close';

    const close = () => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') close();
    };

    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey);

    actions.appendChild(dl);
    actions.appendChild(closeBtn);
    bar.appendChild(nameSpan);
    bar.appendChild(actions);
    inner.appendChild(img);
    inner.appendChild(bar);
    backdrop.appendChild(inner);
    document.body.appendChild(backdrop);
    closeBtn.focus();
  }

  function openCameraCapture(onCapture, onFallbackFile) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onFallbackFile();
      return;
    }

    let stream = null;
    let facingMode = 'environment';
    let capturedData = null;

    const backdrop = document.createElement('div');
    backdrop.className = 'sp-cam-backdrop';
    backdrop.innerHTML = `
      <div class="sp-cam-card" role="dialog" aria-modal="true" aria-label="Take ID photo">
        <div class="sp-cam-head">
          <span>Capture Identification Photo</span>
          <button type="button" class="sp-id-btn" data-sp-cam-close>Close</button>
        </div>
        <div class="sp-cam-stage">
          <video autoplay playsinline muted></video>
          <img hidden alt="Captured ID preview" />
          <div class="sp-cam-frame" data-sp-cam-frame></div>
        </div>
        <div class="sp-cam-controls">
          <button type="button" class="sp-id-btn" data-sp-cam-flip>Flip Camera</button>
          <button type="button" class="sp-id-btn sp-id-btn--primary" data-sp-cam-snap>Capture Photo</button>
          <button type="button" class="sp-id-btn" data-sp-cam-retake hidden>Retake</button>
          <button type="button" class="sp-id-btn sp-id-btn--primary" data-sp-cam-use hidden>Use Photo</button>
        </div>
        <div class="sp-cam-hint">Align the ID card or passport inside the dashed frame.</div>
      </div>
    `;

    const video = backdrop.querySelector('video');
    const previewImg = backdrop.querySelector('img');
    const frame = backdrop.querySelector('[data-sp-cam-frame]');
    const flipBtn = backdrop.querySelector('[data-sp-cam-flip]');
    const snapBtn = backdrop.querySelector('[data-sp-cam-snap]');
    const retakeBtn = backdrop.querySelector('[data-sp-cam-retake]');
    const useBtn = backdrop.querySelector('[data-sp-cam-use]');
    const closeBtn = backdrop.querySelector('[data-sp-cam-close]');
    const hint = backdrop.querySelector('.sp-cam-hint');

    function stopStream() {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    }

    function onCamKey(ev) {
      if (ev.key === 'Escape') closeAll();
    }

    function closeAll() {
      document.removeEventListener('keydown', onCamKey);
      stopStream();
      backdrop.remove();
    }
    document.addEventListener('keydown', onCamKey);

    async function startStream() {
      stopStream();
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        video.srcObject = stream;
        hint.textContent = 'Align the ID card or passport inside the dashed frame.';
      } catch {
        closeAll();
        onFallbackFile('Camera access unavailable or denied — please choose a photo from your device.');
      }
    }

    flipBtn.addEventListener('click', () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      startStream();
    });

    snapBtn.addEventListener('click', () => {
      if (!video.videoWidth || !video.videoHeight) return;
      const maxDim = 1280;
      let w = video.videoWidth;
      let h = video.videoHeight;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(video, 0, 0, w, h);
      capturedData = {
        dataUrl: canvas.toDataURL('image/jpeg', 0.84),
        mimeType: 'image/jpeg',
        fileName: `id-photo-${new Date().toISOString().slice(0, 10)}.jpg`,
      };
      previewImg.src = capturedData.dataUrl;
      previewImg.hidden = false;
      video.hidden = true;
      frame.hidden = true;
      snapBtn.hidden = true;
      flipBtn.hidden = true;
      retakeBtn.hidden = false;
      useBtn.hidden = false;
      hint.textContent = 'Looks clear and readable? Click Use Photo to attach.';
    });

    retakeBtn.addEventListener('click', () => {
      capturedData = null;
      previewImg.hidden = true;
      video.hidden = false;
      frame.hidden = false;
      snapBtn.hidden = false;
      flipBtn.hidden = false;
      retakeBtn.hidden = true;
      useBtn.hidden = true;
      hint.textContent = 'Align the ID card or passport inside the dashed frame.';
    });

    useBtn.addEventListener('click', () => {
      if (capturedData) onCapture(capturedData);
      closeAll();
    });

    closeBtn.addEventListener('click', closeAll);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeAll();
    });

    document.body.appendChild(backdrop);
    startStream();
  }

  function createIdDocWidget({ initialDoc, onChange, mode }) {
    let current = initialDoc ? { ...initialDoc } : { idType: '', idNumber: '', dataUrl: '', mimeType: '', fileName: '' };

    const box = document.createElement('div');
    box.className = 'sp-id-box';
    box.dataset.spIdWidget = mode;

    box.innerHTML = `
      <div class="sp-id-head">
        <span class="sp-id-title">Identification Document</span>
        <span class="sp-id-opt">Optional</span>
      </div>
      <div class="sp-id-fields">
        <select class="sp-id-input" data-sp-id-type aria-label="ID document type">
          <option value="">ID Type (optional)</option>
          <option value="Passport">Passport</option>
          <option value="Driver's License">Driver's License</option>
          <option value="National ID">National ID</option>
          <option value="Visa">Visa</option>
          <option value="Other">Other</option>
        </select>
        <input type="text" class="sp-id-input" data-sp-id-num placeholder="Document # (optional)" aria-label="Document number" />
      </div>
      <div class="sp-id-actions">
        <input type="file" accept="image/*,.pdf" hidden data-sp-file-upload />
        <input type="file" accept="image/*" capture="environment" hidden data-sp-file-cam />
        <button type="button" class="sp-id-btn" data-sp-btn-upload>Upload Document</button>
        <button type="button" class="sp-id-btn sp-id-btn--primary" data-sp-btn-cam>Take Photo</button>
      </div>
      <div data-sp-preview-slot></div>
      <div class="sp-id-err" hidden data-sp-id-err></div>
      <div class="sp-id-note">Stored securely on this browser/device for quick desk check-in. Supports JPG, PNG, WebP, or PDF (max 1.5 MB).</div>
    `;

    const typeEl = box.querySelector('[data-sp-id-type]');
    const numEl = box.querySelector('[data-sp-id-num]');
    const fileInput = box.querySelector('[data-sp-file-upload]');
    const camInput = box.querySelector('[data-sp-file-cam]');
    const uploadBtn = box.querySelector('[data-sp-btn-upload]');
    const camBtn = box.querySelector('[data-sp-btn-cam]');
    const previewSlot = box.querySelector('[data-sp-preview-slot]');
    const errEl = box.querySelector('[data-sp-id-err]');

    typeEl.value = current.idType || '';
    numEl.value = current.idNumber || '';

    function showErr(text) {
      if (!text) {
        errEl.hidden = true;
        errEl.textContent = '';
      } else {
        errEl.hidden = false;
        errEl.textContent = text;
      }
    }

    function emit() {
      current.idType = typeEl.value;
      current.idNumber = numEl.value.trim();
      const ok = onChange(
        current.dataUrl || current.idType || current.idNumber ? { ...current } : null
      );
      if (ok === false) {
        showErr('Browser storage is full. Try removing an old document or using a smaller photo.');
      }
    }

    function renderPreview() {
      previewSlot.innerHTML = '';
      if (!current.dataUrl) return;
      const wrap = document.createElement('div');
      wrap.className = 'sp-id-preview';
      const isPdf =
        current.mimeType === 'application/pdf' || /\.pdf$/i.test(current.fileName || '');

      if (isPdf) {
        const badge = document.createElement('div');
        badge.className = 'sp-id-pdf-badge';
        badge.textContent = 'PDF';
        wrap.appendChild(badge);
      } else if (isSafePreviewUrl(current.dataUrl)) {
        const thumb = document.createElement('img');
        thumb.className = 'sp-id-thumb';
        thumb.src = current.dataUrl;
        thumb.alt = current.fileName || 'ID preview';
        thumb.title = 'Click to enlarge';
        thumb.addEventListener('click', () => openLightbox(current));
        wrap.appendChild(thumb);
      } else {
        const badge = document.createElement('div');
        badge.className = 'sp-id-pdf-badge';
        badge.textContent = 'FILE';
        wrap.appendChild(badge);
      }

      const meta = document.createElement('div');
      meta.className = 'sp-id-preview-meta';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'sp-id-preview-name';
      nameDiv.textContent = current.fileName || (isPdf ? 'id-document.pdf' : 'id-photo.jpg');
      meta.appendChild(nameDiv);
      const subDiv = document.createElement('div');
      subDiv.textContent = isPdf ? 'PDF document attached' : 'Photo attached (click to zoom)';
      meta.appendChild(subDiv);
      wrap.appendChild(meta);

      const actionWrap = document.createElement('div');
      actionWrap.style.cssText = 'display:flex;gap:0.35rem;flex-shrink:0;';

      const dl = document.createElement('a');
      dl.className = 'sp-id-btn';
      dl.href = current.dataUrl;
      dl.download = current.fileName || (isPdf ? 'id-document.pdf' : 'id-photo.jpg');
      dl.textContent = isPdf ? 'Save' : 'View';
      if (!isPdf) {
        dl.addEventListener('click', (ev) => {
          ev.preventDefault();
          openLightbox(current);
        });
      }
      actionWrap.appendChild(dl);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'sp-id-btn sp-id-btn--danger';
      rm.textContent = 'Remove';
      rm.addEventListener('click', () => {
        current.dataUrl = '';
        current.mimeType = '';
        current.fileName = '';
        showErr('');
        renderPreview();
        emit();
      });
      actionWrap.appendChild(rm);

      wrap.appendChild(actionWrap);
      previewSlot.appendChild(wrap);
    }

    async function handleFileSelection(file) {
      if (!file) return;
      showErr('');
      try {
        const processed = await processUploadedFile(file);
        current.dataUrl = processed.dataUrl;
        current.mimeType = processed.mimeType;
        current.fileName = processed.fileName;
        renderPreview();
        emit();
      } catch (err) {
        showErr(err instanceof Error ? err.message : 'Could not attach document.');
      }
    }

    typeEl.addEventListener('change', emit);
    numEl.addEventListener('input', emit);
    uploadBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      handleFileSelection(f);
    });
    camInput.addEventListener('change', () => {
      const f = camInput.files && camInput.files[0];
      camInput.value = '';
      handleFileSelection(f);
    });
    camBtn.addEventListener('click', () => {
      showErr('');
      openCameraCapture(
        (captured) => {
          current.dataUrl = captured.dataUrl;
          current.mimeType = captured.mimeType;
          current.fileName = captured.fileName;
          renderPreview();
          emit();
        },
        (fallbackMsg) => {
          if (fallbackMsg) showErr(fallbackMsg);
          camInput.click();
        }
      );
    });

    renderPreview();
    return box;
  }

  function enhanceGuestModals() {
    if (!(window.location.hash || '').includes('/guests')) return;

    // 1. Add Guest Profile modal -> insert optional ID Upload / Camera box
    const headings = document.querySelectorAll('h2, h3');
    for (const h of headings) {
      const titleText = (h.textContent || '').trim();
      if (titleText === 'Add Guest Profile') {
        const modal =
          h.closest('.rounded-2xl') ||
          h.closest('[role="dialog"]') ||
          h.parentElement?.parentElement?.parentElement;
        if (!modal) continue;
        const form = modal.querySelector('form');
        if (!form || form.querySelector('[data-sp-id-widget="add"]')) continue;
        pendingGuestDoc = null;
        const widget = createIdDocWidget({
          mode: 'add',
          initialDoc: null,
          onChange(doc) {
            pendingGuestDoc = doc;
            return true;
          },
        });
        const submitRow = form.querySelector('.flex.justify-end');
        if (submitRow) {
          form.insertBefore(widget, submitRow);
        } else {
          form.appendChild(widget);
        }
      }
    }

    // 2. Existing Guest Profile modal -> show & edit attached ID document
    const paras = document.querySelectorAll('p');
    for (const p of paras) {
      if ((p.textContent || '').trim() !== 'Reservation & payment history') continue;
      const modal =
        p.closest('.rounded-2xl') ||
        p.closest('[role="dialog"]') ||
        p.parentElement?.parentElement?.parentElement;
      if (!modal) continue;
      const guestId = window.__spLastViewedGuestId;
      if (!guestId) continue;
      const existing = modal.querySelector('[data-sp-id-widget="view"]');
      if (existing && existing.dataset.spGuestId === guestId) continue;
      if (existing) existing.remove();

      const body = modal.querySelector('.space-y-4');
      if (!body) continue;
      const savedDoc = window.__spGuestDocs.get(guestId);
      const sbMeta =
        window.__spLastViewedGuest && window.__spLastViewedGuest.id === guestId
          ? window.__spLastViewedGuest
          : null;
      const mergedDoc = savedDoc
        ? {
            ...savedDoc,
            idType: savedDoc.idType || (sbMeta ? sbMeta.idType : ''),
            idNumber: savedDoc.idNumber || (sbMeta ? sbMeta.idNumber : ''),
          }
        : sbMeta && (sbMeta.idType || sbMeta.idNumber)
          ? { idType: sbMeta.idType, idNumber: sbMeta.idNumber, dataUrl: '', mimeType: '', fileName: '' }
          : null;
      const widget = createIdDocWidget({
        mode: 'view',
        initialDoc: mergedDoc,
        onChange(doc) {
          return window.__spGuestDocs.set(guestId, doc);
        },
      });
      widget.dataset.spGuestId = guestId;
      const firstBlock = body.firstElementChild;
      if (firstBlock) {
        firstBlock.insertAdjacentElement('afterend', widget);
      } else {
        body.appendChild(widget);
      }

      if (!modal.querySelector('[data-sp-guest-actions="1"]')) {
        const row = document.createElement('div');
        row.className = 'sp-guest-enh-actions';
        row.dataset.spGuestActions = '1';

        const qrBtn = document.createElement('button');
        qrBtn.type = 'button';
        qrBtn.className = 'sp-qr-inline-btn';
        qrBtn.dataset.spGuestQr = '1';
        qrBtn.textContent = '▦ QR Check-In Pass';
        qrBtn.addEventListener('click', () => {
          openGuestQrPass({
            id: guestId,
            firstName: (sbMeta && sbMeta.firstName) || '',
            lastName: (sbMeta && sbMeta.lastName) || '',
            email: (sbMeta && sbMeta.email) || '',
            phone: (sbMeta && sbMeta.phone) || '',
            nationality: (sbMeta && sbMeta.nationality) || '',
            idType: (mergedDoc && mergedDoc.idType) || '',
            idNumber: (mergedDoc && mergedDoc.idNumber) || '',
          });
        });
        row.appendChild(qrBtn);
        widget.insertAdjacentElement('afterend', row);
      }
    }
  }

  // ---------- Display Mode Switcher (Auto / Mobile / Computer) ----------
  let modeToastEl = null;
  let modeToastTimer = null;

  function showModeToast(mode) {
    if (!modeToastEl) {
      modeToastEl = document.createElement('div');
      modeToastEl.id = 'sp-mode-toast';
      modeToastEl.setAttribute('role', 'status');
      modeToastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(modeToastEl);
    }
    const labels = {
      auto: 'Display set to Auto (responsive)',
      mobile: 'Optimized for Mobile view',
      computer: 'Optimized for Computer view',
    };
    modeToastEl.textContent = labels[mode] || labels.auto;
    modeToastEl.classList.add('is-show');
    if (modeToastTimer) clearTimeout(modeToastTimer);
    modeToastTimer = setTimeout(() => {
      modeToastEl.classList.remove('is-show');
    }, 2200);
  }

  function setViewMode(mode, notify) {
    const next = VALID_MODES.includes(mode) ? mode : 'auto';
    try {
      localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {}
    applyViewModeAttr(next);
    document.querySelectorAll('.sp-view-switcher .sp-view-btn').forEach((btn) => {
      const active = btn.dataset.spMode === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    updateScrollBar();
    if (notify) showModeToast(next);
  }

  function buildViewSwitcher(isFloating) {
    const wrap = document.createElement('div');
    wrap.className = `sp-view-switcher${isFloating ? ' sp-view-switcher--floating' : ''}`;
    wrap.dataset.spViewSwitcher = isFloating ? 'floating' : 'header';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Display optimization');

    const options = [
      {
        mode: 'auto',
        label: 'Auto',
        title: 'Auto (adapt to screen size)',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 3v9l6-3"/></svg>',
      },
      {
        mode: 'mobile',
        label: 'Mobile',
        title: 'Optimize for Mobile',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
      },
      {
        mode: 'computer',
        label: 'Computer',
        title: 'Optimize for Computer',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
      },
    ];

    const current = readViewMode();
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sp-view-btn${opt.mode === current ? ' is-active' : ''}`;
      btn.dataset.spMode = opt.mode;
      btn.title = opt.title;
      btn.setAttribute('aria-label', opt.title);
      btn.setAttribute('aria-pressed', opt.mode === current ? 'true' : 'false');
      btn.innerHTML = `${opt.icon}<span class="sp-view-label">${opt.label}</span>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setViewMode(opt.mode, true);
      });
      wrap.appendChild(btn);
    }

    return wrap;
  }

  function ensureViewSwitcher() {
    const dashTourBtn = document.querySelector('#root header.h-16 button[title="Start interactive tutorial"]');
    const dashActions = dashTourBtn ? dashTourBtn.parentElement : null;
    const landingActions = !dashActions
      ? document.querySelector('#root header.sticky.top-0.z-40 .max-w-7xl > div:last-child')
      : null;
    const target = dashActions || landingActions;

    const existingFloating = document.querySelector('.sp-view-switcher--floating');
    if (target) {
      if (existingFloating) existingFloating.remove();
      if (!target.querySelector('[data-sp-view-switcher="header"]')) {
        const switcher = buildViewSwitcher(false);
        target.insertBefore(switcher, target.firstChild);
      } else {
        const current = readViewMode();
        target.querySelectorAll('.sp-view-btn').forEach((btn) => {
          const active = btn.dataset.spMode === current;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
    } else if (!existingFloating) {
      document.body.appendChild(buildViewSwitcher(true));
    }
  }

  // ---------- Plan Status, Analytics & Front-Desk Helpers ----------
  const APP_PAGE_KEYS = [
    'dashboard',
    'bookings',
    'rooms',
    'guests',
    'tasks',
    'finances',
    'analytics',
    'marketing',
    'properties',
    'staff',
    'billing',
    'settings',
  ];

  let aiState = {
    status: null,
    error: '',
    loadingStatus: false,
    lastBadgePlan: null,
    lastExecPayload: null,
  };

  function getCurrentAppPageKey() {
    const h = (window.location.hash || '').toLowerCase();
    for (const k of APP_PAGE_KEYS) {
      if (h.includes(`/${k}`)) return k;
    }
    return 'dashboard';
  }

  function getAuthToken() {
    try {
      return localStorage.getItem('staypilot_token') || '';
    } catch {
      return '';
    }
  }

  function getActivePropertyLabel() {
    const switcher = document.querySelector('#root header.h-16 button');
    if (!switcher) return '';
    const line = switcher.querySelector('.font-semibold, div');
    const txt = (line ? line.textContent : switcher.textContent || '').trim();
    return txt.length <= 80 ? txt : '';
  }

  function renderSafeFormattedText(container, rawText) {
    container.textContent = '';
    const lines = String(rawText || '').split(/\r?\n/);
    let currentList = null;

    const appendInline = (parent, lineText) => {
      const parts = lineText.split(/(\*\*[^*]+\*\*)/g);
      for (const part of parts) {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2, -2);
          parent.appendChild(strong);
        } else if (part) {
          parent.appendChild(document.createTextNode(part));
        }
      }
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        currentList = null;
        continue;
      }
      if (/^#{1,4}\s+/.test(line)) {
        currentList = null;
        const h = document.createElement('h4');
        h.textContent = line.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
        container.appendChild(h);
        continue;
      }
      if (/^[-*•]\s+/.test(line) || /^\d+[.)]\s+/.test(line)) {
        if (!currentList) {
          currentList = document.createElement('ul');
          container.appendChild(currentList);
        }
        const li = document.createElement('li');
        appendInline(li, line.replace(/^([-*•]|\d+[.)])\s+/, ''));
        currentList.appendChild(li);
        continue;
      }
      currentList = null;
      const p = document.createElement('p');
      p.style.margin = '0';
      appendInline(p, line);
      container.appendChild(p);
    }
  }

  function updateAiTriggerBadge(planKey) {
    aiState.lastBadgePlan = planKey || null;
    const badge = document.querySelector('.sp-ai-trigger-badge');
    if (!badge) return;
    badge.className = 'sp-ai-trigger-badge';
    if (planKey === 'sovereign') {
      badge.classList.add('sp-ai-trigger-badge--sovereign');
      badge.textContent = 'SOV';
    } else if (planKey === 'scale') {
      badge.classList.add('sp-ai-trigger-badge--scale');
      badge.textContent = 'SCALE';
    } else if (planKey === 'enterprise') {
      badge.classList.add('sp-ai-trigger-badge--ent');
      badge.textContent = 'ENT';
    } else if (planKey === 'professional') {
      badge.textContent = 'PRO';
    } else {
      badge.classList.add('sp-ai-trigger-badge--lock');
      badge.textContent = 'PAID';
    }
  }

  const PLAN_META_CLIENT = {
    starter: { name: 'Starter', price: '$0', statsTier: 0, meta: 'Core PMS, QR Passes & ID Capture' },
    professional: { name: 'Professional', price: '$19', statsTier: 1, meta: 'Tier 1/4 Analytics · ADR, RevPAR & Print PDF' },
    enterprise: { name: 'Enterprise', price: '$101', statsTier: 2, meta: 'Tier 2/4 Analytics · Benchmarking, GOPPAR & CSV' },
    scale: { name: 'Chain Scale', price: '$599', statsTier: 3, meta: 'Tier 3/4 Analytics · 30/60/90d Forecast & Cohorts' },
    sovereign: { name: 'Global Sovereign', price: '$1,999', statsTier: 4, meta: 'Tier 4/4 Analytics · Health Index & Anomalies' },
  };

  let aiStatusReqSeq = 0;

  function applyDetectedPlanFallback(planKey) {
    const meta = PLAN_META_CLIENT[planKey];
    if (!meta || planKey === 'starter') return;
    if (!aiState.status || aiState.status.planKey !== planKey) {
      aiState.status = {
        ...(aiState.status || {}),
        authenticated: true,
        planKey,
        planName: meta.name,
        statsTier: meta.statsTier,
      };
    }
  }

  async function fetchAiStatus() {
    const token = getAuthToken();
    const reqId = ++aiStatusReqSeq;
    if (!token) {
      aiState.status = { authenticated: false, planKey: 'starter', planName: 'Starter', statsTier: 0 };
      updateAiTriggerBadge(null);
      return aiState.status;
    }
    aiState.loadingStatus = true;
    try {
      const res = await fetch('/api/ai/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (reqId !== aiStatusReqSeq) return aiState.status;
      if (res.ok && data.authenticated) {
        aiState.status = data;
        updateAiTriggerBadge(data.planKey);
        syncPremiumPlanCards(data.planKey);
      } else if (res.status === 401 && (data.code === 'UNAUTHORIZED' || data.code === 'SESSION_EXPIRED')) {
        const preservedPlan = aiState.lastBadgePlan && aiState.lastBadgePlan !== 'starter' ? aiState.lastBadgePlan : null;
        if (!preservedPlan) {
          aiState.status = {
            authenticated: false,
            planKey: 'starter',
            planName: 'Starter',
            statsTier: 0,
            error: data.error || 'Please sign in to access plan features.',
          };
          updateAiTriggerBadge('starter');
        } else {
          applyDetectedPlanFallback(preservedPlan);
          aiState.status.error = data.error || 'Please sign in again to refresh plan status.';
        }
      } else {
        const keepPlan = aiState.status?.planKey || aiState.lastBadgePlan;
        if (keepPlan && keepPlan !== 'starter') {
          applyDetectedPlanFallback(keepPlan);
          syncPremiumPlanCards(keepPlan);
        } else if (!aiState.status) {
          aiState.status = {
            authenticated: false,
            planKey: 'starter',
            planName: 'Starter',
            statsTier: 0,
            error: data.error || 'Could not reach the plan service right now.',
          };
        }
      }
    } catch {
      if (reqId !== aiStatusReqSeq) return aiState.status;
      const keepPlan = aiState.status?.planKey || aiState.lastBadgePlan;
      if (keepPlan && keepPlan !== 'starter') {
        applyDetectedPlanFallback(keepPlan);
        syncPremiumPlanCards(keepPlan);
      } else if (!aiState.status) {
        aiState.status = {
          authenticated: false,
          planKey: 'starter',
          planName: 'Starter',
          statsTier: 0,
          error: 'You appear to be offline.',
        };
      }
    } finally {
      if (reqId === aiStatusReqSeq) {
        aiState.loadingStatus = false;
      }
    }
    return aiState.status;
  }

  function downloadAiReport(toolName, text) {
    const slug = String(toolName || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([`# StayPilot Report — ${toolName}\nGenerated: ${stamp}\n\n${text}\n`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staypilot-${slug}-${stamp}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Ultra-Premium Plans ($599 Chain Scale & $1,999 Global Sovereign) ----------
  const PREMIUM_PLANS_CLIENT = [
    {
      key: 'scale',
      name: 'Chain Scale',
      ribbon: '▲ Regional Chains · Forecasting',
      price: '$599',
      period: '/ month · $479/mo annual',
      meta: 'Tier 3/4 Analytics · Forecasting & Cohort Stats',
      desc: 'High-volume revenue & operations command center for hotel chains, resort groups & 25–100+ property operators.',
      features: [
        'Everything in Enterprise (unlimited properties, rooms & staff)',
        '30/60/90-day revenue scenarios (Conservative / Base / Upside)',
        'Booking lead-time cohorts & OTA commission savings calculator',
        'Multi-property performance ranking & efficiency scoring',
        'Printable PDF reports, CSV exports & offline-ready QR check-in queue',
        'Automated OTA rate-parity monitoring & consolidated group P&L',
        'Bi-directional ERP / accounting sync & 10-minute priority SLA',
      ],
    },
    {
      key: 'sovereign',
      name: 'Global Sovereign',
      ribbon: '♛ Flagship · Boardroom Suite',
      price: '$1,999',
      period: '/ month · $1,599/mo annual',
      meta: 'Tier 4/4 Analytics · Anomaly & Health Index',
      desc: 'Institutional global hospitality suite with automated anomaly detection, boardroom reporting & dedicated war-room SLA.',
      features: [
        'Everything in Chain Scale (full portfolio governance & scale)',
        'Automated Risk & Anomaly Detection Engine (AR, costs, cancellations)',
        'Executive Portfolio Health Index (0–100 score) & concentration risk',
        'One-click Owner & Investor Boardroom exports (.md, .csv & Print PDF)',
        'Printable guest QR welcome passes & verified ID capture workflows',
        'White-label native guest app & multi-entity treasury payouts',
        'SOC-2 audit log packs, data residency & 5-min 24/7 war-room SLA',
      ],
    },
  ];

  function showToastMessage(msg) {
    const toast = document.createElement('div');
    toast.setAttribute('role', 'status');
    toast.textContent = msg;
    toast.style.cssText =
      'position:fixed;bottom:82px;right:20px;z-index:10035;padding:11px 16px;border-radius:10px;background:#0b192c;color:#f8fafc;border:1px solid rgba(45,212,191,0.55);font-size:12.5px;font-weight:600;box-shadow:0 16px 36px -12px rgba(0,0,0,0.45);';
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function syncPremiumPlanCards(activePlanKey) {
    const meta = activePlanKey && PLAN_META_CLIENT[activePlanKey];
    const banner = document.querySelector('.sp-active-tier-banner');
    if (banner) {
      if (meta && activePlanKey !== 'starter') {
        banner.hidden = false;
        const text = banner.querySelector('[data-sp-banner-text]');
        if (text) {
          text.textContent = `Active Plan: ${meta.name} (${meta.price}/mo) — ${meta.meta}.`;
        }
      } else {
        banner.hidden = true;
      }
    }
    document.querySelectorAll('.sp-premium-card').forEach((card) => {
      const key = card.dataset.spPlanKey;
      const btn = card.querySelector('.sp-premium-cta');
      if (!btn) return;
      const isActive = key === activePlanKey;
      btn.disabled = isActive;
      btn.textContent = isActive
        ? 'Active Plan ✓'
        : card.dataset.spIsBilling === '1'
          ? `Switch to ${card.dataset.spPlanName}`
          : `Choose ${card.dataset.spPlanName} →`;
    });
  }

  async function switchPlan(planKey, btn) {
    openStripeTestCheckout(planKey, btn);
  }

  // ---------- Stripe Test Payment Checkout Modal (All 5 Plans) ----------
  const STRIPE_CUSTOMER_PORTAL_URL = 'https://billing.stripe.com/p/login/test_dRm3cvdg059S5Zg69BfAc00';

  const STRIPE_PAYMENT_LINKS = {
    professional: 'https://buy.stripe.com/test_14A6oH0te45ObjAbtVfAc03',
    enterprise: 'https://buy.stripe.com/test_bJedR90te45O9bsdC3fAc04',
    scale: 'https://buy.stripe.com/test_9B628rb7SeKsafwcxZfAc05',
    sovereign: 'https://buy.stripe.com/test_6oU8wP4Ju6dW4Vc8hJfAc06',
  };

  const STRIPE_ADDON_LINKS = {
    ota_channel_pack: { name: 'Multi-Channel iCal Sync Pack', url: 'https://buy.stripe.com/test_dRmeVda3O8m40EW2XpfAc07' },
    advanced_reports_pack: { name: 'Executive Report Pack', url: 'https://buy.stripe.com/test_4gMfZhfo86dW2N4fKbfAc08' },
    marketing_suite: { name: 'Growth Marketing Suite', url: 'https://buy.stripe.com/test_4gM5kDek4fOwfzQ0PhfAc09' },
    website_builder_pro: { name: 'Direct Booking Site Pro', url: 'https://buy.stripe.com/test_dRm6oH0te9q8gDU9lNfAc0a' },
    extra_property_slot: { name: 'Additional Property Slot (+1)', url: 'https://buy.stripe.com/test_aFafZhgsceKsbjAfKbfAc0b' },
  };

  function getPaidPlans() {
    try {
      const raw = JSON.parse(localStorage.getItem('sp_paid_plans') || '[]');
      return Array.isArray(raw) ? raw.filter((k) => k && k !== 'starter') : [];
    } catch {
      return [];
    }
  }

  function recordPaidPlan(planKey) {
    if (!planKey || planKey === 'starter') return;
    try {
      const set = new Set(getPaidPlans());
      set.add(planKey);
      localStorage.setItem('sp_paid_plans', JSON.stringify(Array.from(set)));
    } catch {}
  }

  function getActiveSavedPlan() {
    try {
      const saved = localStorage.getItem('sp_active_plan');
      if (saved && STRIPE_PLANS_META[saved]) return saved;
    } catch {}
    return aiState.lastBadgePlan || 'starter';
  }

  const STRIPE_PLANS_META = {
    starter: { name: 'Starter', monthlyUsd: 0, tagline: 'Free plan • 1 property, up to 10 rooms' },
    professional: { name: 'Professional', monthlyUsd: 56, tagline: 'One-time payment • Core ADR/RevPAR, 2-way OTA sync & QR passes' },
    enterprise: { name: 'Enterprise', monthlyUsd: 149, tagline: 'One-time payment • Unlimited properties, GOPPAR, CSV exports & API' },
    scale: { name: 'Chain Scale', monthlyUsd: 499, tagline: 'One-time payment • 30/60/90d forecasting, group P&L & rate parity' },
    sovereign: { name: 'Global Sovereign', monthlyUsd: 1000, tagline: 'One-time payment • Health Index, anomalies, boardroom packs & SSO' },
  };

  function formatCardNumberInput(val) {
    return String(val || '').replace(/\D+/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function formatExpInput(val) {
    const d = String(val || '').replace(/\D+/g, '').slice(0, 4);
    if (d.length >= 3) return `${d.slice(0, 2)}/${d.slice(2)}`;
    return d;
  }

  function ensureStripeModalStyles() {
    if (document.getElementById('sp-stripe-styles')) return;
    const style = document.createElement('style');
    style.id = 'sp-stripe-styles';
    style.textContent = `
      .sp-stripe-backdrop {
        position: fixed; inset: 0; z-index: 99990;
        background: rgba(11, 25, 44, 0.72); backdrop-filter: blur(6px);
        display: flex; align-items: center; justify-content: center; padding: 16px;
        font-family: Inter, system-ui, -apple-system, sans-serif;
      }
      .sp-stripe-modal {
        width: 100%; max-width: 460px; background: #fff; color: #0f172a;
        border-radius: 16px; box-shadow: 0 24px 64px rgba(15, 23, 42, 0.35);
        overflow: hidden; border: 1px solid #e2e8f0;
      }
      .sp-stripe-head {
        background: linear-gradient(135deg, #0b192c 0%, #1e293b 100%);
        color: #fff; padding: 18px 20px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      }
      .sp-stripe-badge {
        display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.04em;
        text-transform: uppercase; background: #f59e0b; color: #0f172a;
        padding: 2px 8px; border-radius: 999px; margin-bottom: 6px;
      }
      .sp-stripe-title { font-size: 18px; font-weight: 700; margin: 0; }
      .sp-stripe-sub { font-size: 12.5px; color: #cbd5e1; margin-top: 3px; }
      .sp-stripe-close {
        background: rgba(255,255,255,0.12); border: 0; color: #fff; width: 30px; height: 30px;
        border-radius: 8px; cursor: pointer; font-size: 18px; line-height: 1;
      }
      .sp-stripe-close:hover { background: rgba(255,255,255,0.22); }
      .sp-stripe-body { padding: 18px 20px 20px; }
      .sp-stripe-cycle {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px;
        background: #f1f5f9; padding: 4px; border-radius: 10px;
      }
      .sp-stripe-cycle button {
        border: 0; background: transparent; padding: 8px 10px; border-radius: 8px;
        font-size: 13px; font-weight: 600; color: #475569; cursor: pointer;
      }
      .sp-stripe-cycle button.is-active {
        background: #fff; color: #0f172a; box-shadow: 0 1px 4px rgba(15,23,42,0.1);
      }
      .sp-stripe-summary {
        display: flex; align-items: baseline; justify-content: space-between;
        padding: 12px 14px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; margin-bottom: 14px;
      }
      .sp-stripe-price { font-size: 24px; font-weight: 800; color: #0f172a; }
      .sp-stripe-period { font-size: 12.5px; color: #64748b; }
      .sp-stripe-field { margin-bottom: 11px; }
      .sp-stripe-field label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 4px; }
      .sp-stripe-field input {
        width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 8px;
        border: 1px solid #cbd5e1; font-size: 14px; color: #0f172a; outline: none;
      }
      .sp-stripe-field input:focus { border-color: #635bff; box-shadow: 0 0 0 3px rgba(99, 91, 255, 0.15); }
      .sp-stripe-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .sp-stripe-presets {
        display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;
      }
      .sp-stripe-presets button {
        border: 1px solid #cbd5e1; background: #fff; color: #334155; border-radius: 6px;
        padding: 4px 8px; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      .sp-stripe-presets button:hover { border-color: #635bff; color: #635bff; }
      .sp-stripe-error {
        background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c;
        border-radius: 8px; padding: 8px 10px; font-size: 12.5px; margin-bottom: 12px;
      }
      .sp-stripe-success {
        background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534;
        border-radius: 10px; padding: 14px; font-size: 13.5px; text-align: center;
      }
      .sp-stripe-pay {
        width: 100%; border: 0; border-radius: 10px; padding: 11px 14px;
        background: #635bff; color: #fff; font-size: 14.5px; font-weight: 700; cursor: pointer;
        transition: opacity .15s;
      }
      .sp-stripe-pay:hover { opacity: 0.94; }
      .sp-stripe-pay:disabled { opacity: 0.6; cursor: not-allowed; }
      .sp-stripe-foot {
        margin-top: 10px; text-align: center; font-size: 11.5px; color: #64748b;
      }
      .sp-stripe-card-btn {
        margin-top: 8px; width: 100%; border: 1px solid #635bff; background: #f5f4ff;
        color: #4f46e5; border-radius: 8px; padding: 8px 10px; font-size: 12.5px;
        font-weight: 700; cursor: pointer; transition: background .15s;
      }
      .sp-stripe-card-btn:hover { background: #ebe9ff; }
    `;
    document.head.appendChild(style);
  }

  function closeStripeModal() {
    const existing = document.getElementById('sp-stripe-backdrop');
    if (existing) existing.remove();
  }

  function spConfirmDialog({ title, message, confirmText = 'Continue', cancelText = 'Cancel', danger = false, linkUrl = '' }) {
    return new Promise((resolve) => {
      const old = document.getElementById('sp-confirm-backdrop');
      if (old) old.remove();

      const esc = (v) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const backdrop = document.createElement('div');
      backdrop.id = 'sp-confirm-backdrop';
      backdrop.dataset.spInjected = '1';
      backdrop.style.cssText = 'position:fixed;inset:0;z-index:100030;background:rgba(15,23,42,0.68);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';

      const confirmStyle = `padding:9px 16px;border-radius:8px;border:0;background:${danger ? '#dc2626' : '#0f766e'};color:#fff;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;`;
      const copyBtnHtml = linkUrl
        ? '<button type="button" id="sp-cf-copy" style="padding:9px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:12.5px;font-weight:600;cursor:pointer;">Copy Link</button>'
        : '';
      const confirmControlHtml = linkUrl
        ? `<a id="sp-cf-ok" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer" style="${confirmStyle}">${esc(confirmText)}</a>`
        : `<button type="button" id="sp-cf-ok" style="${confirmStyle}">${esc(confirmText)}</button>`;

      backdrop.innerHTML = `
        <div role="alertdialog" aria-modal="true" style="width:100%;max-width:440px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.38);border:1px solid #e2e8f0;">
          <div style="padding:20px 22px 14px 22px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
              <div>
                <h3 style="margin:0;font-size:16.5px;font-weight:800;color:#0f172a;">${esc(title || 'Please Confirm')}</h3>
                <p style="margin:8px 0 0 0;font-size:13.5px;line-height:1.5;color:#475569;white-space:pre-line;">${esc(message)}</p>
              </div>
              <button type="button" id="sp-cf-close" aria-label="Close" style="background:#f1f5f9;border:0;color:#475569;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;flex-shrink:0;">×</button>
            </div>
            ${linkUrl ? '<p style="margin:10px 0 0 0;font-size:11.5px;color:#64748b;">Opens securely in a new browser tab.</p>' : ''}
          </div>
          <div style="padding:12px 22px 18px 22px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <button type="button" id="sp-cf-cancel" style="padding:9px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:13px;font-weight:600;cursor:pointer;">${esc(cancelText)}</button>
            ${copyBtnHtml}
            ${confirmControlHtml}
          </div>
        </div>
      `;

      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onEsc);
        backdrop.remove();
        resolve(val);
      };
      const onEsc = (e) => { if (e.key === 'Escape') done(false); };
      document.addEventListener('keydown', onEsc);
      backdrop.querySelector('#sp-cf-close').addEventListener('click', () => done(false));
      backdrop.querySelector('#sp-cf-cancel').addEventListener('click', () => done(false));
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) done(false); });
      backdrop.querySelector('#sp-cf-ok').addEventListener('click', () => {
        if (linkUrl) {
          setTimeout(() => done(true), 60);
        } else {
          done(true);
        }
      });
      const copyBtn = backdrop.querySelector('#sp-cf-copy');
      if (copyBtn && linkUrl) {
        copyBtn.addEventListener('click', () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(linkUrl).then(() => showToastMessage('Stripe link copied to clipboard!')).catch(() => showToastMessage(linkUrl));
          } else {
            showToastMessage('Copy link: ' + linkUrl);
          }
        });
      }
      document.body.appendChild(backdrop);
    });
  }

  async function openStripeTestCheckout(planKey, triggerBtn) {
    const activePlan = getActiveSavedPlan();
    const paidPlans = getPaidPlans();
    const meta = STRIPE_PLANS_META[planKey] || STRIPE_PLANS_META.professional;

    // 1. Require clicking "Cancel Membership" before downgrading to the free Starter plan
    if (planKey === 'starter') {
      if (activePlan === 'starter') {
        showToastMessage('You are already on the Starter (Free) plan.');
        return;
      }
      if (!triggerBtn || triggerBtn.id !== 'sp-active-plan-cancel') {
        await spConfirmDialog({
          title: 'Cancel your current membership first',
          message: `You currently have an active ${(STRIPE_PLANS_META[activePlan] && STRIPE_PLANS_META[activePlan].name) || activePlan} membership. Please click "Cancel Membership" next to your active plan before switching to Starter (Free).`,
          confirmText: 'OK',
        });
        return;
      }
      const okDown = await spConfirmDialog({
        title: 'Downgrade to Starter (Free)?',
        message: 'You will lose your current paid plan features. Your existing property data is kept.',
        confirmText: 'Downgrade Plan',
        danger: true,
      });
      if (!okDown) {
        return;
      }
      try {
        localStorage.setItem('sp_active_plan', 'starter');
        localStorage.setItem('sp_paid_plans', JSON.stringify([]));
      } catch {}
      aiState.status = {
        ...(aiState.status || { authenticated: !!getAuthToken() }),
        planKey: 'starter',
        planName: 'Starter',
        statsTier: 0,
      };
      aiState.lastBadgePlan = 'starter';
      updateAiTriggerBadge('starter');
      syncPremiumPlanCards('starter');

      const token = getAuthToken();
      if (token) {
        const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
        const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
        try {
          // Call the cancel-subscription Edge Function to cancel active Stripe subscriptions
          // AND downgrade organizations.plan_key to starter in one step.
          const fnRes = await fetch(`${SB_URL}/functions/v1/cancel-subscription`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          });
          if (fnRes.ok) {
            const fnData = await fnRes.json().catch(() => ({}));
            const cancelled = Number(fnData.cancelledSubscriptions || 0);
            try {
              const listRes2 = await fetch(`${SB_URL}/rest/v1/organizations?select=id`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
              });
              const orgs2 = listRes2.ok ? await listRes2.json().catch(() => []) : [];
              if (Array.isArray(orgs2) && orgs2[0]) {
                await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgs2[0].id)}`, {
                  method: 'PATCH',
                  headers: {
                    apikey: SB_KEY,
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ plan_key: 'starter' }),
                });
              }
            } catch {}
            showToastMessage(
              cancelled > 0
                ? `Cancelled ${cancelled} Stripe subscription(s) and switched to Starter. Reloading…`
                : 'Subscription cancelled and switched to Starter (Free). Reloading…'
            );
            setTimeout(() => window.location.reload(), 600);
            return;
          }
          // Fallback: update Supabase directly if Edge Function is unavailable
          const listRes = await fetch(`${SB_URL}/rest/v1/organizations?select=id`, {
            headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
          });
          const orgs = listRes.ok ? await listRes.json().catch(() => []) : [];
          if (Array.isArray(orgs) && orgs[0]) {
            await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgs[0].id)}`, {
              method: 'PATCH',
              headers: {
                apikey: SB_KEY,
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ plan_key: 'starter' }),
            });
          }
        } catch {}
      }
      showToastMessage('Downgraded to Starter (Free) plan. Reloading…');
      setTimeout(() => window.location.reload(), 500);
      return;
    }

    // 2. Block switching between paid plans until the current membership is cancelled
    const paymentLink = STRIPE_PAYMENT_LINKS[planKey];
    if (paymentLink) {
      if (planKey === activePlan) {
        showToastMessage(`You are already on the ${meta.name} plan.`);
        return;
      }
      if (activePlan && activePlan !== 'starter') {
        await spConfirmDialog({
          title: 'Cancel your current membership first',
          message: `You currently have an active ${(STRIPE_PLANS_META[activePlan] && STRIPE_PLANS_META[activePlan].name) || activePlan} membership. Please click "Cancel Membership" before switching to ${meta.name}.`,
          confirmText: 'OK',
        });
        return;
      }
      if (paidPlans.includes(planKey)) {
        try { localStorage.setItem('sp_active_plan', planKey); } catch {}
        aiState.status = {
          ...(aiState.status || { authenticated: !!getAuthToken() }),
          planKey,
          planName: meta.name,
          statsTier: { starter: 0, professional: 1, enterprise: 2, scale: 3, sovereign: 4 }[planKey] ?? 0,
        };
        aiState.lastBadgePlan = planKey;
        updateAiTriggerBadge(planKey);
        syncPremiumPlanCards(planKey);

        const entitlementKey = (planKey === 'scale' || planKey === 'sovereign') ? 'enterprise' : planKey;
        const token = getAuthToken();
        if (token) {
          const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
          const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
          try {
            const listRes = await fetch(`${SB_URL}/rest/v1/organizations?select=id`, {
              headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
            });
            const orgs = listRes.ok ? await listRes.json().catch(() => []) : [];
            if (Array.isArray(orgs) && orgs[0]) {
              await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgs[0].id)}`, {
                method: 'PATCH',
                headers: {
                  apikey: SB_KEY,
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ plan_key: entitlementKey }),
              });
            }
          } catch {}
        }
        showToastMessage(`Switched to your owned ${meta.name} plan (no charge). Reloading…`);
        setTimeout(() => window.location.reload(), 500);
        return;
      }
      const PLAN_RANK = { starter: 0, professional: 1, enterprise: 2, scale: 3, sovereign: 4 };
      const isUpgradeFromPaid =
        activePlan &&
        activePlan !== 'starter' &&
        (PLAN_RANK[planKey] ?? 0) > (PLAN_RANK[activePlan] ?? 0);
      if (isUpgradeFromPaid) {
        showToastMessage(`Upgrading to ${meta.name} — 40% off forever applied!`);
      }
      const queryParams = [];
      if (isUpgradeFromPaid) queryParams.push('prefilled_promo_code=UPGRADE40F');
      try {
        const token = getAuthToken();
        if (token && token.split('.').length === 3) {
          const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
          if (payload && payload.sub) {
            queryParams.push(`client_reference_id=${encodeURIComponent(payload.sub)}`);
          }
        }
      } catch {}
      const targetUrl = queryParams.length > 0
        ? `${paymentLink}?${queryParams.join('&')}`
        : paymentLink;
      const confirmed = await spConfirmDialog({
        title: `Continue to Stripe — ${meta.name}`,
        message: `Subscribe to the ${meta.name} Plan?\n\nYou can cancel or unsubscribe anytime from your billing settings or the Stripe Customer Portal to stop future charges.${isUpgradeFromPaid ? '\n\n40% off forever upgrade code will be prefilled.' : ''}`,
        confirmText: 'Open Stripe Checkout →',
        linkUrl: targetUrl,
      });
      if (!confirmed) return;
      return;
    }

    ensureStripeModalStyles();
    closeStripeModal();

    const isFree = meta.monthlyUsd <= 0;
    let billingCycle = 'monthly';

    // If a real Stripe secret key is configured on the server, create a session and redirect
    try {
      const preRes = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planKey, billingCycle }),
      });
      const preData = await preRes.json().catch(() => ({}));
      if (preRes.ok && preData.mode === 'stripe_redirect' && preData.url) {
        window.location.href = preData.url;
        return;
      }
    } catch {
      // Fall through cleanly to the built-in simulated Stripe test modal
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'sp-stripe-backdrop';
    backdrop.className = 'sp-stripe-backdrop';
    backdrop.dataset.spInjected = '1';

    const getAmountInfo = () => {
      const mo = billingCycle === 'annual' ? Math.round(meta.monthlyUsd * 0.8) : meta.monthlyUsd;
      const total = billingCycle === 'annual' ? mo * 12 : mo;
      return { mo, total };
    };

    const render = () => {
      const { mo, total } = getAmountInfo();
      backdrop.innerHTML = `
        <div class="sp-stripe-modal" role="dialog" aria-modal="true" aria-label="Stripe Test Checkout">
          <div class="sp-stripe-head">
            <div>
              <span class="sp-stripe-badge">Stripe Test Mode</span>
              <h3 class="sp-stripe-title">${meta.name} Plan</h3>
              <div class="sp-stripe-sub">${meta.tagline}</div>
            </div>
            <button type="button" class="sp-stripe-close" data-sp-stripe-close aria-label="Close">×</button>
          </div>
          <div class="sp-stripe-body">
            ${isFree ? '' : `
              <div class="sp-stripe-cycle">
                <button type="button" data-cycle="monthly" class="${billingCycle === 'monthly' ? 'is-active' : ''}">Monthly</button>
                <button type="button" data-cycle="annual" class="${billingCycle === 'annual' ? 'is-active' : ''}">Annual (Save 20%)</button>
              </div>
            `}
            <div class="sp-stripe-summary">
              <div>
                <div style="font-size:12.5px;font-weight:600;color:#475569;">${isFree ? 'Total due today' : billingCycle === 'annual' ? 'Billed annually' : 'Billed monthly'}</div>
                ${isFree || billingCycle !== 'annual' ? '' : `<div class="sp-stripe-period">$${mo}/mo equivalent</div>`}
              </div>
              <div style="text-align:right;">
                <span class="sp-stripe-price">$${total.toLocaleString()}</span>
                <span class="sp-stripe-period">${isFree ? '/forever' : billingCycle === 'annual' ? '/yr' : '/mo'}</span>
              </div>
            </div>
            <div id="sp-stripe-error" class="sp-stripe-error" hidden></div>
            <form id="sp-stripe-form">
              <div class="sp-stripe-field">
                <label for="sp-stripe-email">Receipt Email</label>
                <input id="sp-stripe-email" type="email" placeholder="owner@hotel.com" value="" />
              </div>
              ${isFree ? '' : `
                <div class="sp-stripe-presets">
                  <button type="button" data-preset="4242 4242 4242 4242">✓ Visa 4242</button>
                  <button type="button" data-preset="5555 5555 5555 4444">✓ MC 4444</button>
                  <button type="button" data-preset="4000 0000 0000 0002">✗ Decline 0002</button>
                  <button type="button" data-preset="4000 0000 0000 9995">✗ Funds 9995</button>
                </div>
                <div class="sp-stripe-field">
                  <label for="sp-stripe-name">Cardholder Name</label>
                  <input id="sp-stripe-name" type="text" placeholder="Jane Doe" value="Test Owner" required />
                </div>
                <div class="sp-stripe-field">
                  <label for="sp-stripe-card">Card Number (Test)</label>
                  <input id="sp-stripe-card" type="text" inputmode="numeric" placeholder="4242 4242 4242 4242" value="4242 4242 4242 4242" required />
                </div>
                <div class="sp-stripe-row">
                  <div class="sp-stripe-field">
                    <label for="sp-stripe-exp">Expiry</label>
                    <input id="sp-stripe-exp" type="text" inputmode="numeric" placeholder="12/30" value="12/30" required />
                  </div>
                  <div class="sp-stripe-field">
                    <label for="sp-stripe-cvc">CVC</label>
                    <input id="sp-stripe-cvc" type="text" inputmode="numeric" placeholder="424" value="424" maxlength="4" required />
                  </div>
                </div>
              `}
              <button type="submit" class="sp-stripe-pay" id="sp-stripe-submit">
                ${isFree ? `Activate ${meta.name} (Free)` : `Pay $${total.toLocaleString()} (Test Mode)`}
              </button>
              <div class="sp-stripe-foot">No real money is charged. Powered by StayPilot Stripe Test Mode.</div>
            </form>
          </div>
        </div>
      `;

      backdrop.querySelector('[data-sp-stripe-close]').addEventListener('click', closeStripeModal);
      backdrop.querySelectorAll('[data-cycle]').forEach((b) => {
        b.addEventListener('click', () => {
          billingCycle = b.dataset.cycle;
          render();
        });
      });

      const cardInput = backdrop.querySelector('#sp-stripe-card');
      const expInput = backdrop.querySelector('#sp-stripe-exp');
      if (cardInput) {
        cardInput.addEventListener('input', () => {
          cardInput.value = formatCardNumberInput(cardInput.value);
        });
      }
      if (expInput) {
        expInput.addEventListener('input', () => {
          expInput.value = formatExpInput(expInput.value);
        });
      }
      backdrop.querySelectorAll('[data-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          if (cardInput) cardInput.value = b.dataset.preset;
        });
      });

      const form = backdrop.querySelector('#sp-stripe-form');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const errBox = backdrop.querySelector('#sp-stripe-error');
        const submitBtn = backdrop.querySelector('#sp-stripe-submit');
        errBox.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = isFree ? 'Activating…' : 'Processing test payment…';

        try {
          const headers = { 'Content-Type': 'application/json' };
          const token = getAuthToken();
          if (token) headers.Authorization = `Bearer ${token}`;

          const res = await fetch('/api/stripe/confirm-test-payment', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              planKey,
              billingCycle,
              email: backdrop.querySelector('#sp-stripe-email')?.value || '',
              cardName: backdrop.querySelector('#sp-stripe-name')?.value || '',
              cardNumber: cardInput ? cardInput.value : '',
              exp: expInput ? expInput.value : '',
              cvc: backdrop.querySelector('#sp-stripe-cvc')?.value || '',
            }),
          });
          let data = await res.json().catch(() => null);

          // If hosted statically (e.g. GitHub Pages) with no Express /api/stripe backend,
          // simulate Stripe test-card processing client-side so every plan works seamlessly.
          if (!data || res.status === 404 || res.status === 405) {
            const rawCard = (cardInput ? cardInput.value : '').replace(/\D+/g, '');
            const expVal = (expInput ? expInput.value : '').trim();
            const cvcVal = (backdrop.querySelector('#sp-stripe-cvc')?.value || '').replace(/\D+/g, '');
            if (!isFree) {
              if (rawCard.length < 12) {
                errBox.textContent = 'Enter a valid test card number (e.g. 4242 4242 4242 4242).';
                errBox.hidden = false;
                submitBtn.disabled = false;
                submitBtn.textContent = `Pay $${total.toLocaleString()} (Test Mode)`;
                return;
              }
              if (!/^\d{2}\s*\/\s*\d{2,4}$/.test(expVal)) {
                errBox.textContent = 'Enter an expiration date in MM/YY format.';
                errBox.hidden = false;
                submitBtn.disabled = false;
                submitBtn.textContent = `Pay $${total.toLocaleString()} (Test Mode)`;
                return;
              }
              if (cvcVal.length < 3) {
                errBox.textContent = 'Enter a 3- or 4-digit CVC code.';
                errBox.hidden = false;
                submitBtn.disabled = false;
                submitBtn.textContent = `Pay $${total.toLocaleString()} (Test Mode)`;
                return;
              }
              const declinedMap = {
                '4000000000000002': 'Your test card was declined.',
                '4000000000009995': 'Your test card has insufficient funds.',
                '4000000000000069': 'Your test card has expired.',
              };
              if (declinedMap[rawCard]) {
                errBox.textContent = declinedMap[rawCard];
                errBox.hidden = false;
                submitBtn.disabled = false;
                submitBtn.textContent = `Pay $${total.toLocaleString()} (Test Mode)`;
                return;
              }
            }
            const last4 = isFree ? null : rawCard.slice(-4);
            data = {
              ok: true,
              mode: 'simulated_test',
              paymentIntentId: `pi_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              planKey,
              planName: meta.name,
              statsTier: { starter: 0, professional: 1, enterprise: 2, scale: 3, sovereign: 4 }[planKey] ?? 0,
              billingCycle,
              amountUsd: total,
              cardLast4: last4,
              message: isFree
                ? `Activated ${meta.name} plan (free — no charge).`
                : `Test payment of $${total.toLocaleString()} succeeded (${meta.name} • **** ${last4}). No real charge was made.`,
            };
          } else if (!res.ok) {
            errBox.textContent = data.error || 'Test payment failed.';
            errBox.hidden = false;
            submitBtn.disabled = false;
            submitBtn.textContent = isFree ? `Activate ${meta.name} (Free)` : `Pay $${total.toLocaleString()} (Test Mode)`;
            return;
          }

          aiState.status = {
            ...(aiState.status || { authenticated: !!token }),
            authenticated: !!token,
            planKey: data.planKey,
            planName: data.planName,
            statsTier: data.statsTier,
          };
          updateAiTriggerBadge(data.planKey);
          syncPremiumPlanCards(data.planKey);
          if (triggerBtn && !isFree) {
            triggerBtn.textContent = 'Active Plan ✓';
          }
          showToastMessage(data.message || `Activated ${data.planName}!`);

          const body = backdrop.querySelector('.sp-stripe-body');
          body.innerHTML = `
            <div class="sp-stripe-success">
              <div style="font-size:28px;margin-bottom:6px;">✓</div>
              <div style="font-size:16px;font-weight:700;margin-bottom:4px;">${data.planName} Plan Activated</div>
              <div style="margin-bottom:8px;">${data.message}</div>
              <div style="font-size:11.5px;color:#475569;">Payment Intent: <code>${data.paymentIntentId}</code></div>
            </div>
            <button type="button" class="sp-stripe-pay" style="margin-top:14px;background:#0f172a;" data-sp-stripe-done>Done</button>
          `;
          body.querySelector('[data-sp-stripe-done]').addEventListener('click', closeStripeModal);
          fetchAiStatus();
        } catch {
          errBox.textContent = 'Network error while processing test payment.';
          errBox.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = isFree ? `Activate ${meta.name} (Free)` : `Pay $${total.toLocaleString()} (Test Mode)`;
        }
      });
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeStripeModal();
    });
    render();
    document.body.appendChild(backdrop);
  }

  function injectStripeButtonsOnBaseCards() {
    const allDivs = document.querySelectorAll('div');
    for (const grid of allDivs) {
      if (!grid.children || grid.children.length < 3 || grid.children.length > 6) continue;
      if (!isBasePricingGrid(grid)) continue;
      for (const card of Array.from(grid.children)) {
        const tier = classifyPricingCard(card);
        if (!tier || card.querySelector('[data-sp-stripe-plan-btn]')) continue;
        const meta = STRIPE_PLANS_META[tier];
        if (!meta) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-stripe-card-btn';
        btn.dataset.spInjected = '1';
        btn.dataset.spStripePlanBtn = tier;
        btn.textContent = meta.monthlyUsd > 0
          ? `Test Stripe Checkout ($${meta.monthlyUsd}/mo) →`
          : 'Activate Starter (Test Mode) →';
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openStripeTestCheckout(tier, btn);
        });
        card.appendChild(btn);
      }
    }
  }

  function buildPremiumPlansSection(isBilling) {
    const section = document.createElement('div');
    section.className = `sp-premium-section${isBilling ? ' sp-premium-section--billing' : ''}`;
    section.dataset.spInjected = '1';
    section.dataset.spPremium = isBilling ? 'billing' : 'landing';

    if (isBilling) {
      const banner = document.createElement('div');
      banner.className = 'sp-active-tier-banner';
      banner.hidden = !(aiState.lastBadgePlan && aiState.lastBadgePlan !== 'starter');
      const bt = document.createElement('strong');
      bt.dataset.spBannerText = '1';
      bt.textContent = '';
      banner.appendChild(bt);
      const bActions = document.createElement('div');
      bActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
      const upgradeNote = document.createElement('div');
      upgradeNote.style.cssText = 'width:100%;font-size:12px;color:#475569;margin-top:4px;';
      upgradeNote.textContent = "Note: Monthly subscription — you can cancel anytime below or in the Stripe portal (stops future billing in Stripe).";
      banner.appendChild(upgradeNote);
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'sp-id-btn sp-id-btn--primary';
      sBtn.textContent = 'Open Exec Stats';
      sBtn.addEventListener('click', openExecStats);
      bActions.appendChild(sBtn);

      const cancelSubBtn = document.createElement('button');
      cancelSubBtn.type = 'button';
      cancelSubBtn.className = 'sp-id-btn';
      cancelSubBtn.style.cssText = 'border:1px solid #fecaca;background:#fef2f2;color:#dc2626;font-weight:700;';
      cancelSubBtn.textContent = 'Cancel Membership →';
      cancelSubBtn.addEventListener('click', async () => {
        const cur = getActiveSavedPlan();
        if (cur === 'starter') {
          showToastMessage('You are already on the free Starter plan.');
          return;
        }
        const okCancel = await spConfirmDialog({
          title: 'Cancel Membership?',
          message: 'Open the Stripe cancellation page to cancel your membership? Your StayPilot account will also be switched back to the free Starter plan.',
          confirmText: 'Open Stripe Portal →',
          danger: true,
          linkUrl: STRIPE_CUSTOMER_PORTAL_URL,
        });
        if (!okCancel) {
          return;
        }
        try {
          localStorage.setItem('sp_active_plan', 'starter');
          localStorage.setItem('sp_paid_plans', JSON.stringify([]));
        } catch {}
        const token = getAuthToken();
        if (token) {
          const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
          const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
          try {
            const listRes = await fetch(`${SB_URL}/rest/v1/organizations?select=id`, {
              headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
            });
            const orgs = listRes.ok ? await listRes.json().catch(() => []) : [];
            if (Array.isArray(orgs) && orgs[0]) {
              await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgs[0].id)}`, {
                method: 'PATCH',
                headers: {
                  apikey: SB_KEY,
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ plan_key: 'starter' }),
              });
            }
          } catch {}
        }
        showToastMessage('Switched back to Starter plan — complete cancellation in the Stripe tab.');
      });
      bActions.appendChild(cancelSubBtn);
      banner.appendChild(bActions);
      section.appendChild(banner);
    }

    const head = document.createElement('div');
    head.className = 'sp-premium-header';
    const hl = document.createElement('div');
    const ht = document.createElement('div');
    ht.className = 'sp-premium-title';
    ht.textContent = 'Scale & Institutional Plans (Up to $1,999/mo)';
    const hs = document.createElement('div');
    hs.className = 'sp-premium-sub';
    hs.textContent = 'Built for multi-city chains, luxury groups & portfolio owners needing forecasting, anomaly detection & executive exports.';
    hl.appendChild(ht);
    hl.appendChild(hs);
    head.appendChild(hl);
    section.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'sp-premium-grid';

    for (const plan of PREMIUM_PLANS_CLIENT) {
      const card = document.createElement('div');
      card.className = `sp-premium-card sp-premium-card--${plan.key}`;
      card.dataset.spPlanKey = plan.key;
      card.dataset.spPlanName = plan.name;
      card.dataset.spIsBilling = isBilling ? '1' : '0';

      const ribbon = document.createElement('div');
      ribbon.className = `sp-premium-ribbon sp-premium-ribbon--${plan.key}`;
      ribbon.textContent = plan.ribbon;
      card.appendChild(ribbon);

      const top = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'sp-premium-name';
      name.textContent = plan.name;
      top.appendChild(name);

      const desc = document.createElement('div');
      desc.className = 'sp-premium-desc';
      desc.textContent = plan.desc;
      top.appendChild(desc);

      const prow = document.createElement('div');
      prow.className = 'sp-premium-price-row';
      const price = document.createElement('span');
      price.className = 'sp-premium-price';
      price.textContent = plan.price;
      const per = document.createElement('span');
      per.className = 'sp-premium-period';
      per.textContent = plan.period;
      prow.appendChild(price);
      prow.appendChild(per);
      top.appendChild(prow);

      const meta = document.createElement('div');
      meta.className = 'sp-premium-meta';
      meta.textContent = plan.meta;
      top.appendChild(meta);

      const ul = document.createElement('ul');
      ul.className = 'sp-premium-list';
      for (const feat of plan.features) {
        const li = document.createElement('li');
        const ck = document.createElement('span');
        ck.className = 'sp-premium-check';
        ck.textContent = '✓';
        const tx = document.createElement('span');
        tx.textContent = feat;
        li.appendChild(ck);
        li.appendChild(tx);
        ul.appendChild(li);
      }
      top.appendChild(ul);
      card.appendChild(top);

      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = `sp-premium-cta sp-premium-cta--${plan.key}`;
      const isActive = aiState.lastBadgePlan === plan.key;
      cta.disabled = isActive;
      cta.textContent = isActive
        ? 'Active Plan ✓'
        : isBilling
          ? `Switch to ${plan.name}`
          : `Choose ${plan.name} →`;
      cta.addEventListener('click', () => {
        if (isBilling) {
          switchPlan(plan.key, cta);
        } else {
          window.location.hash = getAuthToken() ? '#/billing' : '#/signup';
        }
      });
      card.appendChild(cta);
      grid.appendChild(card);
    }

    section.appendChild(grid);
    if (aiState.lastBadgePlan) {
      setTimeout(() => syncPremiumPlanCards(aiState.lastBadgePlan), 0);
    }
    return section;
  }

  // ---------- Advanced Statistics & Executive Analytics Suite ----------
  function fmtMoney(currency, val) {
    const num = Number(val) || 0;
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
        maximumFractionDigits: num >= 1000 ? 0 : 2,
      }).format(num);
    } catch {
      return `${currency || 'USD'} ${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
    }
  }

  function addKpi(grid, label, value, sub, gold) {
    const c = document.createElement('div');
    c.className = `sp-kpi-card${gold ? ' sp-kpi-card--gold' : ''}`;
    const l = document.createElement('div');
    l.className = 'sp-kpi-label';
    l.textContent = label;
    const v = document.createElement('div');
    v.className = 'sp-kpi-value';
    v.textContent = value;
    c.appendChild(l);
    c.appendChild(v);
    if (sub) {
      const s = document.createElement('div');
      s.className = 'sp-kpi-sub';
      s.textContent = sub;
      c.appendChild(s);
    }
    grid.appendChild(c);
  }

  function addBarList(container, items, fillClass, labelFn, valueFn) {
    if (!items || !items.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:11.5px;color:#64748b;';
      empty.textContent = 'No records yet — add bookings or expenses to populate live stats.';
      container.appendChild(empty);
      return;
    }
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'sp-bar-row';
      const meta = document.createElement('div');
      meta.className = 'sp-bar-meta';
      const left = document.createElement('span');
      left.style.fontWeight = '600';
      left.textContent = labelFn(item);
      const right = document.createElement('span');
      right.textContent = valueFn(item);
      meta.appendChild(left);
      meta.appendChild(right);
      const track = document.createElement('div');
      track.className = 'sp-bar-track';
      const fill = document.createElement('div');
      fill.className = `sp-bar-fill${fillClass ? ` ${fillClass}` : ''}`;
      fill.style.width = `${Math.max(2, Math.min(100, Number(item.sharePct || 0)))}%`;
      track.appendChild(fill);
      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    }
  }

  function makeLockedTeaser(text, targetPlanLabel, closeDrawer) {
    const box = document.createElement('div');
    box.className = 'sp-locked-preview';
    const msg = document.createElement('span');
    msg.textContent = text;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sp-id-btn sp-id-btn--primary';
    btn.textContent = `Unlock on ${targetPlanLabel} →`;
    btn.addEventListener('click', () => {
      closeDrawer();
      window.location.hash = '#/billing';
    });
    box.appendChild(msg);
    box.appendChild(btn);
    return box;
  }

  function exportStatsCsv(data) {
    const rows = [
      ['Metric', 'Value'],
      ['Organization', data.orgName || ''],
      ['Plan Tier', data.planName || ''],
      ['Scope', data.scopeLabel || ''],
      ['Currency', data.currency || 'USD'],
      ['Gross Revenue', data.core?.grossRevenue ?? 0],
      ['Collected Revenue', data.core?.collectedRevenue ?? 0],
      ['Balance Due', data.core?.balanceDue ?? 0],
      ['Expenses', data.core?.totalExpenses ?? 0],
      ['Net Profit', data.core?.netProfit ?? 0],
      ['Net Margin %', data.core?.netMargin ?? 0],
      ['ADR', data.core?.adr ?? 0],
      ['RevPAR', data.core?.revpar ?? 0],
      ['Occupancy %', data.core?.occupancyRate ?? 0],
    ];
    if (data.enterprise) {
      rows.push(
        ['GOPPAR', data.enterprise.goppar],
        ['Cancellation Rate %', data.enterprise.cancellationRate],
        ['Avg Length of Stay', data.enterprise.alos],
        ['Repeat Guest Rate %', data.enterprise.repeatGuestRate],
        ['Task Completion %', data.enterprise.taskCompletionRate]
      );
    }
    if (data.sovereign) {
      rows.push(
        ['Executive Health Index', `${data.sovereign.healthIndex}/100`],
        ['Channel Concentration Risk', data.sovereign.concentrationRisk]
      );
    }
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staypilot-executive-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportBoardroomMd(data) {
    const lines = [
      `# StayPilot Executive Boardroom Report — ${data.orgName || ''}`,
      `Date: ${new Date().toISOString().slice(0, 10)}`,
      `Plan Tier: ${data.planName}`,
      `Scope: ${data.scopeLabel}`,
      '',
      '## Executive Summary',
      data.sovereign?.boardroomNarrative || '',
      '',
      '## Core Financial KPIs',
      `- Gross Revenue: ${fmtMoney(data.currency, data.core?.grossRevenue)}`,
      `- Net Profit: ${fmtMoney(data.currency, data.core?.netProfit)} (${data.core?.netMargin}% margin)`,
      `- Occupancy Rate: ${data.core?.occupancyRate}% | ADR: ${fmtMoney(data.currency, data.core?.adr)} | RevPAR: ${fmtMoney(data.currency, data.core?.revpar)}`,
      `- GOPPAR: ${fmtMoney(data.currency, data.enterprise?.goppar)} | Cancellation Rate: ${data.enterprise?.cancellationRate}%`,
      '',
      '## Risk & Anomaly Flags',
      ...(data.sovereign?.anomalies || []).map((a) => `- [${a.severity.toUpperCase()}] ${a.title}: ${a.detail}`),
    ];
    downloadAiReport('boardroom-report', lines.join('\n'));
  }

  function renderExecStatsBody(bodyEl, payload, errorMsg, closeDrawer) {
    bodyEl.textContent = '';

    if (errorMsg) {
      const box = document.createElement('div');
      box.className = 'sp-ai-upgrade-box';
      const t = document.createElement('div');
      t.className = 'sp-ai-upgrade-title';
      t.textContent = 'Unlock Advanced Statistics & Executive Analytics';
      const p = document.createElement('div');
      p.className = 'sp-ai-upgrade-text';
      p.textContent = `${errorMsg} Upgrade progressively across Professional (ADR/RevPAR/Mix), Enterprise (Portfolio Benchmarking & GOPPAR), Chain Scale (30/60/90d Forecasting & Cohorts), and Global Sovereign (Health Index & Anomaly Detection).`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sp-ai-submit sp-ai-submit--upgrade';
      b.textContent = 'View Plans in Billing →';
      b.addEventListener('click', () => {
        closeDrawer();
        window.location.hash = '#/billing';
      });
      box.appendChild(t);
      box.appendChild(p);
      box.appendChild(b);
      bodyEl.appendChild(box);
      return;
    }

    if (!payload) {
      const ld = document.createElement('div');
      ld.style.cssText = 'font-size:13px;color:#64748b;padding:24px 0;text-align:center;';
      ld.textContent = 'Calculating live statistics from your properties…';
      bodyEl.appendChild(ld);
      return;
    }

    const tier = payload.statsTier || 0;
    const cur = payload.currency || 'USD';

    // Header status bar
    const topBar = document.createElement('div');
    topBar.className = 'sp-ai-status-bar';
    const r = document.createElement('div');
    r.className = 'sp-ai-status-row';
    const pill = document.createElement('span');
    pill.className = `sp-ai-tier-pill sp-ai-tier-pill--${payload.planKey}`;
    pill.textContent = `${payload.planName} · Tier ${tier}/4 Analytics`;
    const scope = document.createElement('span');
    scope.style.cssText = 'font-size:11.5px;font-weight:600;color:#64748b;';
    scope.textContent = payload.scopeLabel || '';
    r.appendChild(pill);
    r.appendChild(scope);

    if (tier >= 1) {
      const acts = document.createElement('div');
      acts.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'sp-id-btn';
      printBtn.textContent = 'Print / PDF';
      printBtn.addEventListener('click', () => printExecReport(payload));
      acts.appendChild(printBtn);
      if (tier >= 2) {
        const csvBtn = document.createElement('button');
        csvBtn.type = 'button';
        csvBtn.className = 'sp-id-btn';
        csvBtn.textContent = 'Export CSV';
        csvBtn.addEventListener('click', () => exportStatsCsv(payload));
        acts.appendChild(csvBtn);
      }
      if (tier >= 4) {
        const mdBtn = document.createElement('button');
        mdBtn.type = 'button';
        mdBtn.className = 'sp-id-btn sp-id-btn--primary';
        mdBtn.textContent = 'Boardroom .md';
        mdBtn.addEventListener('click', () => exportBoardroomMd(payload));
        acts.appendChild(mdBtn);
      }
      r.appendChild(acts);
    }
    topBar.appendChild(r);
    bodyEl.appendChild(topBar);

    // Tier 4 Banner: Executive Health Index (Global Sovereign)
    if (payload.sovereign) {
      const g = document.createElement('div');
      g.className = 'sp-health-gauge';
      const ring = document.createElement('div');
      ring.className = 'sp-health-ring';
      ring.textContent = String(payload.sovereign.healthIndex);
      const info = document.createElement('div');
      const gt = document.createElement('div');
      gt.style.cssText = 'font-size:14px;font-weight:800;color:#fde047;';
      gt.textContent = `Executive Portfolio Health Index · ${payload.sovereign.healthBand}`;
      const gs = document.createElement('div');
      gs.style.cssText = 'font-size:12px;color:#cbd5e1;margin-top:3px;line-height:1.4;';
      gs.textContent = payload.sovereign.boardroomNarrative;
      info.appendChild(gt);
      info.appendChild(gs);
      g.appendChild(ring);
      g.appendChild(info);
      bodyEl.appendChild(g);
    }

    // TIER 1: Core Financial & Yield KPIs (Professional+)
    const core = payload.core;
    const sec1 = document.createElement('div');
    sec1.className = 'sp-stat-section';
    const sh1 = document.createElement('div');
    sh1.className = 'sp-stat-section-title';
    sh1.textContent = 'Tier 1 · Core Revenue, Yield & Cash Flow (Professional+)';
    sec1.appendChild(sh1);

    const kpi1 = document.createElement('div');
    kpi1.className = 'sp-kpi-grid';
    addKpi(kpi1, 'Gross Revenue', fmtMoney(cur, core.grossRevenue), `${core.activeBookings} active bookings`);
    addKpi(kpi1, 'Net Profit', fmtMoney(cur, core.netProfit), `${core.netMargin}% net margin`);
    addKpi(kpi1, 'Collection Rate', `${core.collectionRate}%`, `${fmtMoney(cur, core.balanceDue)} balance due`);
    addKpi(kpi1, 'ADR', fmtMoney(cur, core.adr), 'Avg daily rate');
    addKpi(kpi1, 'RevPAR', fmtMoney(cur, core.revpar), 'Revenue per avail room');
    addKpi(kpi1, 'Occupancy (30d)', `${core.occupancyRate}%`, `${core.totalRoomNights} nights / ${core.totalRooms} rooms`);
    sec1.appendChild(kpi1);

    const chTitle = document.createElement('div');
    chTitle.className = 'sp-ai-section-label';
    chTitle.textContent = 'Booking Channel Mix';
    sec1.appendChild(chTitle);
    addBarList(sec1, core.channelMix, '', (c) => `${c.channel.toUpperCase()} (${c.bookings})`, (c) => `${fmtMoney(cur, c.revenue)} · ${c.sharePct}%`);

    const exTitle = document.createElement('div');
    exTitle.className = 'sp-ai-section-label';
    exTitle.textContent = 'Operating Expense Breakdown';
    sec1.appendChild(exTitle);
    addBarList(sec1, core.expenseBreakdown, 'sp-bar-fill--indigo', (e) => e.category, (e) => `${fmtMoney(cur, e.amount)} · ${e.sharePct}%`);
    bodyEl.appendChild(sec1);

    // TIER 2: Enterprise Portfolio, Loyalty & Operations
    if (payload.enterprise) {
      const ent = payload.enterprise;
      const sec2 = document.createElement('div');
      sec2.className = 'sp-stat-section';
      const sh2 = document.createElement('div');
      sh2.className = 'sp-stat-section-title';
      sh2.textContent = 'Tier 2 · Portfolio Benchmarking, Loyalty & Ops SLAs (Enterprise+)';
      sec2.appendChild(sh2);

      const kpi2 = document.createElement('div');
      kpi2.className = 'sp-kpi-grid';
      addKpi(kpi2, 'GOPPAR', fmtMoney(cur, ent.goppar), 'Profit per avail room');
      addKpi(kpi2, 'Cancellation Rate', `${ent.cancellationRate}%`, 'Incl. no-shows');
      addKpi(kpi2, 'Avg Length of Stay', `${ent.alos} nts`, 'Per active booking');
      addKpi(kpi2, 'Repeat Guest Rate', `${ent.repeatGuestRate}%`, `${ent.repeatGuests} repeat / ${ent.totalGuests} total`);
      addKpi(kpi2, 'Task Completion', `${ent.taskCompletionRate}%`, `${ent.tasksCompleted}/${ent.tasksTotal} done`);
      addKpi(kpi2, 'Open Maintenance', String(ent.openMaintenance), `${ent.urgentMaintenance} high/critical`);
      sec2.appendChild(kpi2);

      if (ent.propertyBenchmark?.length) {
        const wrap = document.createElement('div');
        wrap.className = 'sp-stat-table-wrap';
        const tbl = document.createElement('table');
        tbl.className = 'sp-stat-table';
        const thead = document.createElement('thead');
        const trH = document.createElement('tr');
        for (const h of ['Property', 'Rooms', 'Occ %', 'ADR', 'RevPAR', 'Revenue', 'Cancel %']) {
          const th = document.createElement('th');
          th.textContent = h;
          trH.appendChild(th);
        }
        thead.appendChild(trH);
        tbl.appendChild(thead);
        const tbody = document.createElement('tbody');
        for (const p of ent.propertyBenchmark) {
          const tr = document.createElement('tr');
          for (const val of [p.name, String(p.rooms), `${p.occupancyRate}%`, fmtMoney(cur, p.adr), fmtMoney(cur, p.revpar), fmtMoney(cur, p.revenue), `${p.cancellationRate}%`]) {
            const td = document.createElement('td');
            td.textContent = val;
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
        sec2.appendChild(wrap);
      }
      bodyEl.appendChild(sec2);
    } else {
      bodyEl.appendChild(makeLockedTeaser('🔒 GOPPAR, Cancellation & Repeat Guest Rates, Ops SLAs, CSV Export & Multi-Property Benchmarking.', 'Enterprise ($101/mo)', closeDrawer));
    }

    // TIER 3: Chain Scale Forecasting, Lead-Time Cohorts & Commission Savings
    if (payload.scale) {
      const sc = payload.scale;
      const sec3 = document.createElement('div');
      sec3.className = 'sp-stat-section';
      const sh3 = document.createElement('div');
      sh3.className = 'sp-stat-section-title';
      sh3.textContent = 'Tier 3 · 30/60/90-Day Forecast, Cohorts & Commission Savings (Chain Scale+)';
      sec3.appendChild(sh3);

      const kpi3 = document.createElement('div');
      kpi3.className = 'sp-kpi-grid';
      addKpi(kpi3, 'Direct Revenue', fmtMoney(cur, sc.directRevenue), '0% commission');
      addKpi(kpi3, 'Est. OTA Commission', fmtMoney(cur, sc.estimatedOtaCommissionPaid), 'At 15% benchmark');
      addKpi(kpi3, '20% Shift Upside', fmtMoney(cur, sc.potentialSavingsAt20PctShift), 'Annualized savings lever', true);
      sec3.appendChild(kpi3);

      const fWrap = document.createElement('div');
      fWrap.className = 'sp-stat-table-wrap';
      const fTbl = document.createElement('table');
      fTbl.className = 'sp-stat-table';
      const fHead = document.createElement('thead');
      const fHr = document.createElement('tr');
      for (const h of ['Horizon', 'Conservative (-10%)', 'Base Run-Rate', 'Upside (+18%)', 'Est. Net (Base)']) {
        const th = document.createElement('th');
        th.textContent = h;
        fHr.appendChild(th);
      }
      fHead.appendChild(fHr);
      fTbl.appendChild(fHead);
      const fBody = document.createElement('tbody');
      for (const f of sc.forecasts) {
        const tr = document.createElement('tr');
        for (const v of [`${f.horizonDays} Days`, fmtMoney(cur, f.conservative), fmtMoney(cur, f.base), fmtMoney(cur, f.upside), fmtMoney(cur, f.expectedNetBase)]) {
          const td = document.createElement('td');
          td.textContent = v;
          tr.appendChild(td);
        }
        fBody.appendChild(tr);
      }
      fTbl.appendChild(fBody);
      fWrap.appendChild(fTbl);
      sec3.appendChild(fWrap);

      const lb = sc.leadTimeBuckets || {};
      const lbTotal = Math.max(1, (lb.sameDay || 0) + (lb.days1to7 || 0) + (lb.days8to30 || 0) + (lb.days31Plus || 0));
      const lbItems = [
        { label: 'Same-day', count: lb.sameDay || 0, sharePct: Math.round(((lb.sameDay || 0) / lbTotal) * 100) },
        { label: '1–7 days', count: lb.days1to7 || 0, sharePct: Math.round(((lb.days1to7 || 0) / lbTotal) * 100) },
        { label: '8–30 days', count: lb.days8to30 || 0, sharePct: Math.round(((lb.days8to30 || 0) / lbTotal) * 100) },
        { label: '31+ days', count: lb.days31Plus || 0, sharePct: Math.round(((lb.days31Plus || 0) / lbTotal) * 100) },
      ];
      const lbTitle = document.createElement('div');
      lbTitle.className = 'sp-ai-section-label';
      lbTitle.textContent = 'Booking Lead-Time Cohort';
      sec3.appendChild(lbTitle);
      addBarList(sec3, lbItems, 'sp-bar-fill--gold', (x) => x.label, (x) => `${x.count} bookings (${x.sharePct}%)`);

      if (Array.isArray(sc.propertyRanking) && sc.propertyRanking.length > 0) {
        const rTitle = document.createElement('div');
        rTitle.className = 'sp-ai-section-label';
        rTitle.textContent = 'Multi-Property Efficiency Ranking';
        sec3.appendChild(rTitle);

        const rWrap = document.createElement('div');
        rWrap.className = 'sp-stat-table-wrap';
        const rTbl = document.createElement('table');
        rTbl.className = 'sp-stat-table';
        const rHead = document.createElement('thead');
        const rHr = document.createElement('tr');
        for (const h of ['Rank', 'Property', 'Score', 'Occupancy', 'Net Profit', 'Cancel %']) {
          const th = document.createElement('th');
          th.textContent = h;
          rHr.appendChild(th);
        }
        rHead.appendChild(rHr);
        rTbl.appendChild(rHead);
        const rBody = document.createElement('tbody');
        sc.propertyRanking.forEach((p, idx) => {
          const tr = document.createElement('tr');
          for (const v of [
            `#${idx + 1}`,
            p.name,
            `${p.efficiencyScore}/100`,
            `${p.occupancyRate}%`,
            fmtMoney(cur, p.netProfit),
            `${p.cancellationRate}%`,
          ]) {
            const td = document.createElement('td');
            td.textContent = v;
            tr.appendChild(td);
          }
          rBody.appendChild(tr);
        });
        rTbl.appendChild(rBody);
        rWrap.appendChild(rTbl);
        sec3.appendChild(rWrap);
      }

      bodyEl.appendChild(sec3);
    } else {
      bodyEl.appendChild(makeLockedTeaser('🔒 30/60/90-Day Revenue Forecasts, Lead-Time Cohorts, OTA Commission Savings & Efficiency Ranking.', 'Chain Scale ($599/mo)', closeDrawer));
    }

    // TIER 4: Global Sovereign Anomaly Detection & Concentration Risk
    if (payload.sovereign) {
      const sv = payload.sovereign;
      const sec4 = document.createElement('div');
      sec4.className = 'sp-stat-section';
      const sh4 = document.createElement('div');
      sh4.className = 'sp-stat-section-title';
      sh4.textContent = `Tier 4 · Risk & Anomaly Detection Engine (Concentration: ${sv.concentrationRisk} · ${sv.channelConcentrationIndex})`;
      sec4.appendChild(sh4);
      for (const a of sv.anomalies || []) {
        const card = document.createElement('div');
        card.className = `sp-anomaly-card sp-anomaly-card--${a.severity}`;
        const st = document.createElement('strong');
        st.textContent = `[${a.severity.toUpperCase()}] ${a.title}: `;
        card.appendChild(st);
        card.appendChild(document.createTextNode(a.detail));
        sec4.appendChild(card);
      }
      bodyEl.appendChild(sec4);
    } else {
      bodyEl.appendChild(makeLockedTeaser('🔒 Executive Health Index (0–100), Channel Concentration Risk, Automated Anomaly Detection & Boardroom .md Exports.', 'Global Sovereign ($1,999/mo)', closeDrawer));
    }
  }

  function openExecStats() {
    const existing = document.querySelector('.sp-ai-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'sp-ai-backdrop sp-stats-backdrop';

    const panel = document.createElement('div');
    panel.className = 'sp-ai-panel sp-stats-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'StayPilot Executive Statistics');

    const head = document.createElement('div');
    head.className = 'sp-ai-head';
    const hl = document.createElement('div');
    const ht = document.createElement('div');
    ht.className = 'sp-ai-head-title';
    ht.textContent = '📊 Executive Statistics Suite';
    const hs = document.createElement('div');
    hs.className = 'sp-ai-head-sub';
    hs.textContent = 'Live portfolio analytics scaling from Professional to Global Sovereign';
    hl.appendChild(ht);
    hl.appendChild(hs);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-ai-close';
    closeBtn.setAttribute('aria-label', 'Close Executive Statistics');
    closeBtn.textContent = '×';
    head.appendChild(hl);
    head.appendChild(closeBtn);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'sp-ai-body';

    panel.appendChild(head);
    panel.appendChild(bodyEl);
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    const closeDrawer = () => backdrop.remove();
    closeBtn.addEventListener('click', closeDrawer);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeDrawer();
    });

    const token = getAuthToken();
    if (!token) {
      renderExecStatsBody(bodyEl, null, 'Please sign in to access Executive Statistics.', closeDrawer);
      return;
    }

    renderExecStatsBody(bodyEl, null, '', closeDrawer);
    const renderClientExecStats = async () => {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
      const hdrs = { apikey: SB_KEY, Authorization: `Bearer ${token}` };
      try {
        const [orgRes, propsRes, guestsRes, roomsRes, bookingsRes] = await Promise.all([
          fetch(`${SB_URL}/rest/v1/organizations?select=name,plan_key,active_add_ons`, { headers: hdrs }),
          fetch(`${SB_URL}/rest/v1/properties?select=id,name`, { headers: hdrs }),
          fetch(`${SB_URL}/rest/v1/guests?select=id,first_name,last_name,created_at`, { headers: hdrs }),
          fetch(`${SB_URL}/rest/v1/rooms?select=id,property_id,status`, { headers: hdrs }),
          fetch(`${SB_URL}/rest/v1/bookings?select=id,property_id,status,total_amount,check_in_date,check_out_date,created_at&order=created_at.desc&limit=200`, { headers: hdrs }),
        ]);
        const orgs = orgRes.ok ? await orgRes.json().catch(() => []) : [];
        const props = propsRes.ok ? await propsRes.json().catch(() => []) : [];
        const guests = guestsRes.ok ? await guestsRes.json().catch(() => []) : [];
        const rooms = roomsRes.ok ? await roomsRes.json().catch(() => []) : [];
        const bookings = bookingsRes.ok ? await bookingsRes.json().catch(() => []) : [];

        const org = (Array.isArray(orgs) && orgs[0]) || {};
        const addOns = Array.isArray(org.active_add_ons) ? org.active_add_ons : [];
        const planKey = String(localStorage.getItem('sp_active_plan') || org.plan_key || 'starter').toLowerCase();
        const hasExecAccess = addOns.includes('ao_rep');

        if (!hasExecAccess) {
          renderExecStatsBody(bodyEl, null, 'Executive Report Pack add-on is required to unlock Executive Statistics.', closeDrawer);
          return;
        }

        const planName = (STRIPE_PLANS_META[planKey] && STRIPE_PLANS_META[planKey].name) || 'Professional';
        const totalRevenue = bookings.reduce((s, b) => s + (Number(b.total_amount) || 0), 0);
        const avgBooking = bookings.length > 0 ? totalRevenue / bookings.length : 0;
        const propCount = Array.isArray(props) ? props.length : 0;
        const roomCount = Array.isArray(rooms) ? rooms.length : 0;
        const guestCount = Array.isArray(guests) ? guests.length : 0;

        // Status breakdown
        const statusCounts = {};
        for (const b of bookings) {
          const st = String(b.status || 'confirmed').toLowerCase();
          statusCounts[st] = (statusCounts[st] || 0) + 1;
        }
        const statusTotal = Math.max(1, bookings.length);

        bodyEl.textContent = '';

        // Header banner
        const headerCard = document.createElement('div');
        headerCard.style.cssText = 'padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);color:#fff;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;';
        headerCard.innerHTML = `
          <div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#93c5fd;font-weight:700;">${org.name || 'StayPilot'} · Live Executive Suite</div>
            <div style="font-size:15px;font-weight:800;margin-top:2px;">${planName} Plan${addOns.includes('ao_rep') ? ' + Executive Report Pack' : ''}</div>
          </div>
          <div style="font-size:11px;background:rgba(255,255,255,.15);padding:4px 10px;border-radius:999px;font-weight:600;">Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
        `;
        bodyEl.appendChild(headerCard);

        // KPI Grid
        const kpiGrid = document.createElement('div');
        kpiGrid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:16px;';
        const kpis = [
          ['Total Revenue', `$${totalRevenue.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, '#0f766e'],
          ['Avg. Booking Value', `$${avgBooking.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, '#1d4ed8'],
          ['Total Bookings', String(bookings.length), '#7c3aed'],
          ['Total Guests', String(guestCount), '#0f172a'],
          ['Properties / Rooms', `${propCount} / ${roomCount}`, '#b45309'],
          ['Active Add-Ons', String(addOns.length), '#166534'],
        ];
        for (const [label, val, color] of kpis) {
          const card = document.createElement('div');
          card.style.cssText = 'padding:12px 14px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 1px 2px rgba(15,23,42,.04);';
          card.innerHTML = `<div style="font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">${label}</div><div style="font-size:20px;color:${color};font-weight:800;">${val}</div>`;
          kpiGrid.appendChild(card);
        }
        bodyEl.appendChild(kpiGrid);

        // Booking Status Breakdown Bar Chart
        const statusCard = document.createElement('div');
        statusCard.style.cssText = 'padding:14px;border-radius:12px;border:1px solid #e2e8f0;background:#f8fafc;margin-bottom:16px;';
        const statusColors = { confirmed: '#2563eb', checked_in: '#16a34a', checked_out: '#64748b', pending: '#d97706', cancelled: '#dc2626' };
        let barsHtml = `<div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-bottom:10px;">Booking Status Breakdown</div>`;
        if (bookings.length === 0) {
          barsHtml += `<div style="font-size:12px;color:#64748b;">No bookings recorded yet — metrics will populate automatically as guests book.</div>`;
        } else {
          for (const [st, cnt] of Object.entries(statusCounts)) {
            const pct = Math.round((cnt / statusTotal) * 100);
            const col = statusColors[st] || '#0ea5e9';
            barsHtml += `
              <div style="margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
                  <span style="font-weight:600;color:#334155;text-transform:capitalize;">${st.replace(/_/g, ' ')}</span>
                  <span style="color:#475569;font-weight:700;">${cnt} (${pct}%)</span>
                </div>
                <div style="height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
                  <div style="height:100%;width:${pct}%;background:${col};border-radius:999px;"></div>
                </div>
              </div>`;
          }
        }
        statusCard.innerHTML = barsHtml;
        bodyEl.appendChild(statusCard);

        // Property Portfolio Performance
        if (props.length > 0) {
          const propCard = document.createElement('div');
          propCard.style.cssText = 'padding:14px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;margin-bottom:16px;';
          let propHtml = `<div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-bottom:10px;">Property Portfolio</div>`;
          for (const p of props) {
            const pRooms = rooms.filter((r) => r.property_id === p.id).length;
            const pBookings = bookings.filter((b) => b.property_id === p.id);
            const pRev = pBookings.reduce((s, b) => s + (Number(b.total_amount) || 0), 0);
            propHtml += `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:12.5px;">
                <div>
                  <div style="font-weight:700;color:#0f172a;">${p.name || 'Property'}</div>
                  <div style="font-size:11px;color:#64748b;">${pRooms} rooms · ${pBookings.length} bookings</div>
                </div>
                <div style="font-weight:800;color:#0f766e;">$${pRev.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
              </div>`;
          }
          propCard.innerHTML = propHtml;
          bodyEl.appendChild(propCard);
        }

        // Action Bar (CSV + Print/PDF)
        const actions = document.createElement('div');
        actions.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';

        const csvBtn = document.createElement('button');
        csvBtn.type = 'button';
        csvBtn.className = 'sp-ai-submit';
        csvBtn.textContent = 'Export Full CSV';
        csvBtn.addEventListener('click', () => {
          const lines = [
            'Metric,Value',
            `"Organization","${(org.name || 'StayPilot').replace(/"/g, '""')}"`,
            `"Plan","${planName}"`,
            `"Total Revenue","${totalRevenue.toFixed(2)}"`,
            `"Avg Booking Value","${avgBooking.toFixed(2)}"`,
            `"Properties","${propCount}"`,
            `"Rooms","${roomCount}"`,
            `"Total Bookings","${bookings.length}"`,
            `"Total Guests","${guestCount}"`,
            `"Active Add-Ons","${addOns.join(' ')}"`,
          ];
          const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'staypilot-executive-report.csv';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
          showToastMessage('Executive report CSV downloaded!');
        });

        const printBtn = document.createElement('button');
        printBtn.type = 'button';
        printBtn.style.cssText = 'padding:10px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:13px;font-weight:700;cursor:pointer;';
        printBtn.textContent = 'Print / Save PDF';
        printBtn.addEventListener('click', () => window.print());

        actions.appendChild(csvBtn);
        actions.appendChild(printBtn);
        bodyEl.appendChild(actions);
      } catch {
        renderExecStatsBody(bodyEl, null, 'Could not load Executive Statistics right now.', closeDrawer);
      }
    };

    fetch('/api/analytics/executive', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!document.body.contains(backdrop)) return;
        if (!res.ok) {
          await renderClientExecStats();
          return;
        }
        const data = await res.json().catch(() => null);
        if (!data) {
          await renderClientExecStats();
          return;
        }
        aiState.lastExecPayload = data;
        renderExecStatsBody(bodyEl, data, '', closeDrawer);
        if (data.planKey) {
          updateAiTriggerBadge(data.planKey);
          syncPremiumPlanCards(data.planKey);
        }
      })
      .catch(async () => {
        if (document.body.contains(backdrop)) {
          await renderClientExecStats();
        }
      });
  }

  window.__spOpenExecStats = openExecStats;

  function ensureAiTrigger() {
    const dashTourBtn = document.querySelector('#root header.h-16 button[title="Start interactive tutorial"]');
    if (!dashTourBtn || !dashTourBtn.parentElement) return;
    const actions = dashTourBtn.parentElement;

    if (!actions.querySelector('.sp-qr-trigger')) {
      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'sp-qr-trigger';
      qBtn.title = 'Scan Guest QR Pass for Fast Check-In';
      qBtn.setAttribute('aria-label', 'Open QR Code Scanner');
      const qSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      qSvg.setAttribute('viewBox', '0 0 24 24');
      qSvg.setAttribute('fill', 'none');
      qSvg.setAttribute('stroke', 'currentColor');
      qSvg.setAttribute('stroke-width', '2.1');
      qSvg.setAttribute('stroke-linecap', 'round');
      qSvg.setAttribute('stroke-linejoin', 'round');
      qSvg.setAttribute('aria-hidden', 'true');
      ['M3 7V5a2 2 0 0 1 2-2h2', 'M17 3h2a2 2 0 0 1 2 2v2', 'M21 17v2a2 2 0 0 1-2 2h-2', 'M7 21H5a2 2 0 0 1-2-2v-2', 'M7 12h10'].forEach((d) => {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        qSvg.appendChild(p);
      });
      const qLbl = document.createElement('span');
      qLbl.className = 'sp-qr-trigger-label';
      qLbl.textContent = 'Scan QR';
      qBtn.appendChild(qSvg);
      qBtn.appendChild(qLbl);
      qBtn.addEventListener('click', openQrScanner);
      actions.insertBefore(qBtn, dashTourBtn);
    }

    if (!actions.querySelector('.sp-stats-trigger')) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'sp-stats-trigger';
      sBtn.title = 'Open Executive Statistics Suite (Paid Plans)';
      sBtn.setAttribute('aria-label', 'Open Executive Statistics Suite');
      sBtn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 3 5-6"/></svg>' +
        '<span class="sp-stats-trigger-label">Exec Stats</span>';
      sBtn.addEventListener('click', openExecStats);
      actions.insertBefore(sBtn, dashTourBtn);
    }

    if (!actions.querySelector('.sp-desk-trigger')) {
      const dBtn = document.createElement('button');
      dBtn.type = 'button';
      dBtn.className = 'sp-qr-trigger sp-desk-trigger';
      dBtn.title = 'Open Front-Desk Kit (Daily Sheet, Welcome Card, Handover, Promos)';
      dBtn.setAttribute('aria-label', 'Open Front-Desk Kit');
      const dSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      dSvg.setAttribute('viewBox', '0 0 24 24');
      dSvg.setAttribute('fill', 'none');
      dSvg.setAttribute('stroke', 'currentColor');
      dSvg.setAttribute('stroke-width', '2.1');
      dSvg.setAttribute('stroke-linecap', 'round');
      dSvg.setAttribute('stroke-linejoin', 'round');
      dSvg.setAttribute('aria-hidden', 'true');
      ['M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2', 'M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z', 'M9 12h6', 'M9 16h4'].forEach((d) => {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        dSvg.appendChild(p);
      });
      const dLbl = document.createElement('span');
      dLbl.className = 'sp-desk-trigger-label';
      dLbl.textContent = 'Desk Kit';
      dBtn.appendChild(dSvg);
      dBtn.appendChild(dLbl);
      dBtn.addEventListener('click', () => openDeskKit('daily'));
      actions.insertBefore(dBtn, dashTourBtn);
    }

    if (!actions.querySelector('.sp-cmd-trigger')) {
      const cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.className = 'sp-qr-trigger sp-cmd-trigger';
      cBtn.title = 'Open Command Palette (Ctrl/Cmd + K)';
      cBtn.setAttribute('aria-label', 'Open Command Palette');
      const cLbl = document.createElement('span');
      cLbl.className = 'sp-cmd-trigger-label';
      cLbl.textContent = /Mac|iPhone|iPad/i.test(navigator.platform || '') ? '⌘K' : 'Ctrl+K';
      cBtn.appendChild(cLbl);
      cBtn.addEventListener('click', openCommandPalette);
      actions.insertBefore(cBtn, dashTourBtn);
    }

    const staleAiBtn = actions.querySelector('.sp-ai-trigger');
    if (staleAiBtn) staleAiBtn.remove();

    if (!aiState.lastBadgePlan && !aiState.loadingStatus && getAuthToken()) {
      fetchAiStatus();
    }
  }

  function ensureAiPageBar() {
    document.querySelectorAll('[data-sp-ai-bar]').forEach((el) => el.remove());
  }

  // ---------- Interactive AI-UI Motion Layer ----------
  function mountHeroNeuralCanvas(hero) {
    if (!hero || hero.querySelector('.sp-hero-neural')) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'sp-hero-neural';
    canvas.dataset.spInjected = '1';
    canvas.setAttribute('aria-hidden', 'true');
    hero.insertBefore(canvas, hero.firstChild);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const nodes = [];
    const nodeCount = 34;

    const resize = () => {
      const rect = hero.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    for (let i = 0; i < nodeCount; i++) {
      nodes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.42,
        vy: (Math.random() - 0.5) * 0.42,
        r: 1.4 + Math.random() * 1.9,
        hue: i % 3 === 0 ? '45,212,191' : i % 3 === 1 ? '56,189,248' : '129,140,248',
      });
    }

    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    const step = () => {
      if (!document.body.contains(canvas)) {
        window.removeEventListener('resize', resize);
        cancelAnimationFrame(rafId);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        a.x += a.vx;
        a.y += a.vy;
        if (a.x < 0 || a.x > w) a.vx *= -1;
        if (a.y < 0 || a.y > h) a.vy *= -1;
        a.x = Math.max(0, Math.min(w, a.x));
        a.y = Math.max(0, Math.min(h, a.y));

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            const alpha = (1 - d / 130) * 0.28;
            ctx.strokeStyle = `rgba(${a.hue},${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${a.hue},0.78)`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  // Cursor-based animations intentionally removed per user request.

  // ---------- Extended Motion Pack Helpers ----------
  function ensureAppAurora() {
    if (prefersReducedMotion || document.getElementById('sp-app-aurora')) return;
    const wrap = document.createElement('div');
    wrap.id = 'sp-app-aurora';
    wrap.className = 'sp-app-aurora';
    wrap.setAttribute('aria-hidden', 'true');
    ['1', '2', '3'].forEach((n) => {
      const b = document.createElement('div');
      b.className = `sp-aurora-blob sp-aurora-blob--${n}`;
      wrap.appendChild(b);
    });
    document.body.insertBefore(wrap, document.body.firstChild);
  }

  const titledEls = new WeakSet();
  function enhancePageTitles() {
    if (prefersReducedMotion) return;
    document.querySelectorAll('#root main h1').forEach((h1) => {
      if (titledEls.has(h1)) return;
      titledEls.add(h1);
      h1.classList.add('sp-title-reveal');
    });
  }

  const animatedRows = new WeakSet();
  function enhanceTableRows() {
    if (prefersReducedMotion) return;
    document.querySelectorAll('#root tbody tr').forEach((tr, idx) => {
      if (animatedRows.has(tr)) return;
      animatedRows.add(tr);
      tr.style.setProperty('--sp-r', String(Math.min(idx, 14)));
      tr.classList.add('sp-row-in');
    });
  }

  const countedEls = new WeakSet();
  function animateKpiText(el) {
    if (countedEls.has(el)) return;
    if (el.closest && el.closest('table, input, textarea, select')) return;
    const raw = (el.textContent || '').trim();
    if (!raw || raw.length > 18) return;
    const m = raw.match(/^([^0-9\-]*)(\-?\d[\d,]*(?:\.\d+)?)([^0-9]*)$/);
    if (!m) return;
    const prefix = m[1];
    const numStr = m[2];
    const suffix = m[3];
    // Avoid animating years, IDs, or multi-separator codes
    if (suffix && !['%', '+', 'x', '×', 'K', 'M', 'k', 'm'].includes(suffix.trim())) return;
    const target = parseFloat(numStr.replace(/,/g, ''));
    if (!isFinite(target) || target === 0 || Math.abs(target) > 1e9) return;
    const decimals = numStr.includes('.') ? (numStr.split('.')[1] || '').length : 0;
    const hasComma = numStr.includes(',');
    countedEls.add(el);

    const start = performance.now();
    const duration = 680;
    const formatVal = (v) => {
      const fixed = v.toFixed(decimals);
      if (!hasComma) return fixed;
      const parts = fixed.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.join('.');
    };

    const tick = (now) => {
      if (!document.body.contains(el)) return;
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = `${prefix}${formatVal(target * eased)}${suffix}`;
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = raw;
        el.classList.add('sp-counter-done');
        setTimeout(() => el.classList.remove('sp-counter-done'), 420);
      }
    };
    requestAnimationFrame(tick);
  }

  function enhanceAnimatedCounters() {
    if (prefersReducedMotion) return;
    document.querySelectorAll('.sp-kpi-value, #root main .tabular-nums.font-bold, #root main .text-2xl.font-bold, #root main .text-3xl.font-bold').forEach((el) => {
      if (el.children && el.children.length > 0) return;
      animateKpiText(el);
    });
  }

  function enhanceCardSparkles() {
    if (prefersReducedMotion) return;
    const targets = document.querySelectorAll('.sp-premium-card--scale, .sp-premium-card--sovereign, .sp-ai-bar');
    targets.forEach((card) => {
      if (card.dataset.spSparkled === '1') return;
      card.dataset.spSparkled = '1';
      const layer = document.createElement('div');
      layer.className = 'sp-twinkle-layer';
      layer.dataset.spInjected = '1';
      layer.setAttribute('aria-hidden', 'true');
      const isGold = card.classList.contains('sp-premium-card--sovereign');
      const positions = [
        [10, 18, 2.8, 0.2],
        [86, 14, 3.4, 1.1],
        [74, 78, 3.1, 0.6],
        [22, 82, 3.8, 1.7],
        [52, 26, 2.6, 2.2],
      ];
      positions.forEach(([x, y, dur, dl], idx) => {
        const dot = document.createElement('span');
        dot.className = 'sp-twinkle';
        dot.style.left = `${x}%`;
        dot.style.top = `${y}%`;
        dot.style.color = isGold ? (idx % 2 === 0 ? '#fde047' : '#f59e0b') : idx % 2 === 0 ? '#5eead4' : '#818cf8';
        dot.style.setProperty('--sp-dur', `${dur}s`);
        dot.style.setProperty('--sp-dl', `${dl}s`);
        layer.appendChild(dot);
      });
      card.insertBefore(layer, card.firstChild);
    });
  }

  // ---------- Orchestrator ----------
  let scanTimer = null;
  function safeRun(fn) {
    try {
      fn();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[StayPilot]', err);
      }
    }
  }

  function runScan() {
    const root = document.getElementById('root');
    if (!root) return;
    safeRun(ensureBars);
    safeRun(ensureAppAurora);
    safeRun(ensureViewSwitcher);
    safeRun(ensureAiTrigger);
    safeRun(ensureAiPageBar);
    safeRun(updateScrollBar);
    safeRun(enhanceHero);
    safeRun(enhancePageTitles);
    safeRun(enhanceTableRows);
    safeRun(enhanceAnimatedCounters);
    safeRun(enhancePricingGrids);
    safeRun(enhanceCardSparkles);
    safeRun(enhanceGeneralCards);
    safeRun(enhanceGuestModals);
    safeRun(enhanceRecoveryScreens);
    safeRun(enhanceAuthHomeButton);
    safeRun(() => enhanceButtons(root));
  }

  // Throttle (do not reset an already-pending timer) so frequent DOM updates
  // like loading spinners can never starve runScan / enhancePricingGrids.
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      runScan();
    }, 50);
  }

  function bindBillingPlanSwitchSync() {
    document.addEventListener(
      'click',
      (ev) => {
        if (!isBillingRoute()) return;
        const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
        if (!btn || btn.closest('[data-sp-premium]')) return;
        if (!btn.closest('.grid')) return;
        const label = (btn.textContent || '').trim();
        if (!/^(Switch to |Downgrade)/i.test(label)) return;
        [350, 900, 1800, 3000, 4500].forEach((ms) => {
          setTimeout(() => {
            safeRun(enhancePricingGrids);
            if (getAuthToken()) {
              fetchAiStatus();
            }
          }, ms);
        });
      },
      true
    );
  }

  function isOnlySpInjectedMutation(mutation) {
    const nodes = mutation.addedNodes;
    if (!nodes || nodes.length === 0) return true;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.nodeType !== 1) return false;
      if (!n.dataset || n.dataset.spInjected !== '1') {
        if (!n.closest || !n.closest('[data-sp-injected="1"]')) {
          return false;
        }
      }
    }
    return true;
  }

  // ---------- Guest QR Check-In Pass & Camera Scanner ----------
  function showQrToast(message, isError) {
    const el = document.createElement('div');
    el.className = `sp-qr-toast${isError ? ' is-error' : ''}`;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = message;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-show'));
    setTimeout(() => {
      el.classList.remove('is-show');
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  function playScanChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.24);
      setTimeout(() => ctx.close().catch(() => {}), 350);
    } catch {}
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load QR image.'));
      img.src = src;
    });
  }

  async function buildBrandedPassPng(passData) {
    const canvas = document.createElement('canvas');
    const W = 760;
    const H = 1040;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Outer white card with subtle border
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header gradient
    const grad = ctx.createLinearGradient(0, 0, W, 240);
    grad.addColorStop(0, '#0b192c');
    grad.addColorStop(1, '#115e59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 240);

    // Decorative teal glow ring
    ctx.fillStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.beginPath();
    ctx.arc(W - 80, 60, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5eead4';
    ctx.font = '700 19px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STAYPILOT  ·  GUEST CHECK-IN PASS', W / 2, 74);

    const gName = [passData.guest?.firstName, passData.guest?.lastName].filter(Boolean).join(' ').trim() || 'Valued Guest';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    const clippedName = gName.length > 26 ? `${gName.slice(0, 25)}…` : gName;
    ctx.fillText(clippedName, W / 2, 142);

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText(passData.orgName || 'StayPilot Hospitality', W / 2, 190);

    // White QR frame card
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    const boxSize = 516;
    const bx = (W - boxSize) / 2;
    const by = 290;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(bx, by, boxSize, boxSize, 28);
    } else {
      ctx.rect(bx, by, boxSize, boxSize);
    }
    ctx.fill();
    ctx.stroke();

    const qrImg = await loadImageElement(passData.qrDataUrl);
    ctx.drawImage(qrImg, bx + 28, by + 28, boxSize - 56, boxSize - 56);

    // Short pass code pill text
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(passData.shortCode || 'SP-PASS', W / 2, 876);

    ctx.fillStyle = '#475569';
    ctx.font = '500 21px Inter, system-ui, sans-serif';
    ctx.fillText('Present this QR pass at front desk check-in', W / 2, 922);

    // Bottom accent bar
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(0, H - 18, W, 18);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 17px Inter, system-ui, sans-serif';
    const issued = new Date(passData.issuedAt || Date.now()).toLocaleDateString();
    ctx.fillText(`Issued ${issued}  ·  Powered by StayPilot`, W / 2, 982);

    return canvas.toDataURL('image/png');
  }

  async function triggerDataUrlDownload(dataUrl, filename) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(objUrl);
      }, 1500);
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 1500);
    }
  }

  function openGuestQrPass(guestInfo, isAutoNew) {
    if (!guestInfo || !guestInfo.id) return;
    const existing = document.getElementById('sp-qr-pass-modal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'sp-qr-pass-modal';
    backdrop.className = 'sp-qr-backdrop';
    backdrop.dataset.spInjected = '1';

    const card = document.createElement('div');
    card.className = 'sp-qr-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Guest QR Check-In Pass');

    const head = document.createElement('div');
    head.className = 'sp-qr-card-head';

    const titleWrap = document.createElement('div');
    const kicker = document.createElement('div');
    kicker.className = 'sp-qr-kicker';
    kicker.textContent = isAutoNew ? 'Guest Created · Pass Ready' : 'Guest Check-In Pass';
    const title = document.createElement('h3');
    title.className = 'sp-qr-title';
    const fullName = [guestInfo.firstName, guestInfo.lastName].filter(Boolean).join(' ').trim() || 'Guest Profile';
    title.textContent = fullName;
    titleWrap.appendChild(kicker);
    titleWrap.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-qr-close';
    closeBtn.setAttribute('aria-label', 'Close QR pass');
    closeBtn.textContent = '×';

    head.appendChild(titleWrap);
    head.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'sp-qr-card-body';

    const statusEl = document.createElement('div');
    statusEl.className = 'sp-qr-loading';
    statusEl.textContent = 'Generating secure check-in QR pass…';
    body.appendChild(statusEl);

    card.appendChild(head);
    card.appendChild(body);
    backdrop.appendChild(card);

    const onKey = (ev) => {
      if (ev.key === 'Escape') close();
    };
    const close = () => {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    };
    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);

    const token = getAuthToken();
    const buildClientQrFallback = async () => {
      const shortNum = String(guestInfo.id || Date.now()).slice(-6).toUpperCase();
      const shortCode = `SP-${shortNum}`;
      const payload = JSON.stringify({
        type: 'staypilot_guest_pass',
        id: guestInfo.id || `guest_${Date.now()}`,
        code: shortCode,
        name: fullName,
      });
      const remoteUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=${encodeURIComponent(payload)}`;
      let qrDataUrl = remoteUrl;
      try {
        const imgRes = await fetch(remoteUrl);
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          qrDataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        // Keep remoteUrl if blob fetch is blocked
      }
      return {
        guest: { id: guestInfo.id, firstName: fullName, lastName: '' },
        shortCode,
        passCode: shortCode,
        orgName: 'StayPilot',
        qrDataUrl,
      };
    };

    fetch(`/api/qr/guest/${encodeURIComponent(guestInfo.id)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (res) => {
        if (!res.ok) return buildClientQrFallback();
        const data = await res.json().catch(() => null);
        if (!data || !data.qrDataUrl) return buildClientQrFallback();
        return data;
      })
      .catch(() => buildClientQrFallback())
      .then((data) => {
        body.textContent = '';
        if (!data.qrDataUrl || (!isSafePreviewUrl(data.qrDataUrl) && !String(data.qrDataUrl).startsWith('https://api.qrserver.com/'))) {
          throw new Error('Invalid QR image returned by server.');
        }

        const displayName =
          [data.guest?.firstName, data.guest?.lastName].filter(Boolean).join(' ').trim() || fullName;
        title.textContent = displayName;

        const passFrame = document.createElement('div');
        passFrame.className = 'sp-qr-pass-frame';

        const qrImg = document.createElement('img');
        qrImg.className = 'sp-qr-image';
        qrImg.src = data.qrDataUrl;
        qrImg.alt = `QR Check-In Pass for ${displayName}`;
        passFrame.appendChild(qrImg);

        const codeLine = document.createElement('div');
        codeLine.className = 'sp-qr-short-code';
        codeLine.textContent = data.shortCode || 'SP-PASS';
        passFrame.appendChild(codeLine);

        const metaLine = document.createElement('div');
        metaLine.className = 'sp-qr-pass-meta';
        metaLine.textContent = `${data.orgName || 'StayPilot'} · Scan at front desk for instant check-in`;
        passFrame.appendChild(metaLine);

        body.appendChild(passFrame);

        const safeSlug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guest';

        const btnGrid = document.createElement('div');
        btnGrid.className = 'sp-qr-actions';

        const dlCardBtn = document.createElement('button');
        dlCardBtn.type = 'button';
        dlCardBtn.className = 'sp-qr-btn sp-qr-btn--primary';
        dlCardBtn.textContent = 'Download Pass (PNG)';
        dlCardBtn.addEventListener('click', async () => {
          dlCardBtn.disabled = true;
          const prev = dlCardBtn.textContent;
          dlCardBtn.textContent = 'Preparing…';
          try {
            const cardPng = await buildBrandedPassPng(data);
            triggerDataUrlDownload(cardPng, `staypilot-pass-${safeSlug}.png`);
            showQrToast('Guest QR pass downloaded!');
          } catch {
            triggerDataUrlDownload(data.qrDataUrl, `staypilot-qr-${safeSlug}.png`);
            showQrToast('QR code downloaded!');
          } finally {
            dlCardBtn.disabled = false;
            dlCardBtn.textContent = prev;
          }
        });

        const dlRawBtn = document.createElement('button');
        dlRawBtn.type = 'button';
        dlRawBtn.className = 'sp-qr-btn';
        dlRawBtn.textContent = 'QR Only (PNG)';
        dlRawBtn.addEventListener('click', () => {
          triggerDataUrlDownload(data.qrDataUrl, `staypilot-qr-${safeSlug}.png`);
          showQrToast('QR image downloaded!');
        });

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'sp-qr-btn';
        copyBtn.textContent = 'Copy Pass Code';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(data.passCode);
            showQrToast('Pass code copied to clipboard!');
          } catch {
            showQrToast('Could not copy automatically — please download the pass.', true);
          }
        });

        const scanNowBtn = document.createElement('button');
        scanNowBtn.type = 'button';
        scanNowBtn.className = 'sp-qr-btn';
        scanNowBtn.textContent = 'Open Scanner';
        scanNowBtn.addEventListener('click', () => {
          close();
          openQrScanner();
        });

        const printPassBtn = document.createElement('button');
        printPassBtn.type = 'button';
        printPassBtn.className = 'sp-qr-btn';
        printPassBtn.textContent = 'Print Pass';
        printPassBtn.addEventListener('click', () => printGuestPass(data, displayName));

        btnGrid.appendChild(dlCardBtn);
        btnGrid.appendChild(printPassBtn);
        btnGrid.appendChild(dlRawBtn);
        btnGrid.appendChild(copyBtn);
        btnGrid.appendChild(scanNowBtn);
        body.appendChild(btnGrid);

        // ---------- Share QR Pass via Email Preview / Gmail / Mail App ----------
        const emailBox = document.createElement('div');
        emailBox.className = 'sp-qr-email-box';

        const emailHead = document.createElement('div');
        emailHead.className = 'sp-qr-email-head';
        const emailTitle = document.createElement('div');
        emailTitle.className = 'sp-qr-email-title';
        emailTitle.textContent = 'Share QR Pass by Email';
        const emailSub = document.createElement('div');
        emailSub.className = 'sp-qr-email-sub';
        emailSub.textContent = 'Preview the formatted boarding-pass email or open a pre-filled draft directly in Gmail or your Mail app.';
        emailHead.appendChild(emailTitle);
        emailHead.appendChild(emailSub);
        emailBox.appendChild(emailHead);

        const recipientRow = document.createElement('div');
        recipientRow.className = 'sp-qr-email-row';
        const emailInput = document.createElement('input');
        emailInput.type = 'email';
        emailInput.className = 'sp-qr-email-input';
        emailInput.placeholder = 'guest@example.com';
        emailInput.setAttribute('aria-label', 'Guest recipient email');
        emailInput.value = (data.guest?.email || guestInfo.email || '').trim();

        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'sp-qr-btn sp-qr-email-preview-btn';
        previewBtn.textContent = 'Preview Email';
        recipientRow.appendChild(emailInput);
        recipientRow.appendChild(previewBtn);
        emailBox.appendChild(recipientRow);

        const previewWrap = document.createElement('div');
        previewWrap.className = 'sp-qr-email-preview-wrap';
        previewWrap.hidden = true;
        emailBox.appendChild(previewWrap);

        const emailActionSlot = document.createElement('div');
        emailActionSlot.className = 'sp-qr-email-actions';
        emailBox.appendChild(emailActionSlot);

        const emailStatus = document.createElement('div');
        emailStatus.className = 'sp-qr-email-status';
        emailStatus.hidden = true;
        emailBox.appendChild(emailStatus);

        const guestKey = String(data.guest?.id || guestInfo.id);
        let previewLoaded = false;

        function setEmailStatus(msg, kind) {
          if (!msg) {
            emailStatus.hidden = true;
            emailStatus.textContent = '';
            emailStatus.className = 'sp-qr-email-status';
            return;
          }
          emailStatus.hidden = false;
          emailStatus.className = `sp-qr-email-status${kind ? ` sp-qr-email-status--${kind}` : ''}`;
          emailStatus.textContent = msg;
        }

        async function loadEmailPreview() {
          previewWrap.textContent = '';
          const loadingNote = document.createElement('div');
          loadingNote.className = 'sp-qr-loading';
          loadingNote.textContent = 'Building email preview…';
          previewWrap.appendChild(loadingNote);
          previewWrap.hidden = false;
          previewBtn.textContent = 'Hide Preview';
          try {
            const authTok = getAuthToken();
            const res = await fetch('/api/qr/email/preview', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(authTok ? { Authorization: `Bearer ${authTok}` } : {}),
              },
              body: JSON.stringify({
                guestId: guestKey,
                to: emailInput.value.trim(),
              }),
            });
            const pData = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(pData.error || 'Could not load preview.');
            previewLoaded = true;
            previewWrap.textContent = '';
            const subjBar = document.createElement('div');
            subjBar.className = 'sp-qr-email-subject';
            subjBar.textContent = `Subject: ${pData.subject || 'Your Express Check-In QR Pass'}`;
            const frame = document.createElement('iframe');
            frame.className = 'sp-qr-email-iframe';
            frame.setAttribute('sandbox', '');
            frame.setAttribute('title', 'Guest QR Pass Email Preview');
            frame.srcdoc = String(pData.previewHtml || '');
            previewWrap.appendChild(subjBar);
            previewWrap.appendChild(frame);
          } catch (err) {
            previewWrap.textContent = '';
            const eDiv = document.createElement('div');
            eDiv.className = 'sp-qr-error';
            eDiv.textContent = err instanceof Error ? err.message : 'Could not load preview.';
            previewWrap.appendChild(eDiv);
          }
        }

        previewBtn.addEventListener('click', () => {
          if (!previewWrap.hidden) {
            previewWrap.hidden = true;
            previewBtn.textContent = 'Preview Email';
            return;
          }
          if (previewLoaded && previewWrap.querySelector('iframe')) {
            previewWrap.hidden = false;
            previewBtn.textContent = 'Hide Preview';
            return;
          }
          loadEmailPreview();
        });

        function buildGuestEmailHref(kind) {
          const recipient = emailInput.value.trim();
          const guestName = String(data.guest?.name || guestInfo.name || 'Guest').trim();
          const shortCodeText = `SP-${guestKey.slice(0, 8).toUpperCase()}`;
          const subject = `Your Express Check-In QR Pass (${shortCodeText})`;
          const bodyText = [
            `Hi ${guestName},`,
            '',
            `Your StayPilot express check-in pass code is: ${shortCodeText}`,
            'Please download or present your QR pass at the front desk when arriving.',
            '',
            'We look forward to welcoming you!',
          ].join('\n');
          if (kind === 'gmail') {
            return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
          }
          return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
        }

        function renderEmailControls() {
          emailActionSlot.textContent = '';
          const gmailLink = document.createElement('a');
          gmailLink.className = 'sp-qr-btn sp-qr-btn--primary sp-qr-send-email-btn';
          gmailLink.href = buildGuestEmailHref('gmail');
          gmailLink.target = '_blank';
          gmailLink.rel = 'noopener noreferrer';
          gmailLink.textContent = 'Open in Gmail ↗';
          gmailLink.addEventListener('click', (ev) => {
            const recipient = emailInput.value.trim();
            if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) {
              ev.preventDefault();
              setEmailStatus('Please enter a valid guest email address first.', 'error');
              emailInput.focus();
              return;
            }
            gmailLink.href = buildGuestEmailHref('gmail');
            setEmailStatus('', '');
          });

          const mailtoLink = document.createElement('a');
          mailtoLink.className = 'sp-qr-btn';
          mailtoLink.href = buildGuestEmailHref('mailto');
          mailtoLink.textContent = 'Mail App';
          mailtoLink.addEventListener('click', (ev) => {
            const recipient = emailInput.value.trim();
            if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) {
              ev.preventDefault();
              setEmailStatus('Please enter a valid guest email address first.', 'error');
              emailInput.focus();
              return;
            }
            mailtoLink.href = buildGuestEmailHref('mailto');
            setEmailStatus('', '');
          });

          emailActionSlot.appendChild(gmailLink);
          emailActionSlot.appendChild(mailtoLink);
        }

        emailInput.addEventListener('input', () => {
          const links = emailActionSlot.querySelectorAll('a');
          if (links[0]) links[0].href = buildGuestEmailHref('gmail');
          if (links[1]) links[1].href = buildGuestEmailHref('mailto');
        });

        renderEmailControls();
        if (isAutoNew && emailInput.value.trim()) {
          loadEmailPreview();
        }
        body.appendChild(emailBox);
      })
      .catch((err) => {
        body.textContent = '';
        const errBox = document.createElement('div');
        errBox.className = 'sp-qr-error';
        errBox.textContent = err instanceof Error ? err.message : 'Could not load QR pass.';
        body.appendChild(errBox);
      });
  }

  let jsQrPromise = null;
  function ensureJsQrLoaded() {
    if (typeof window.jsQR === 'function') return Promise.resolve(window.jsQR);
    if (jsQrPromise) return jsQrPromise;
    jsQrPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
      s.async = true;
      s.onload = () => resolve(typeof window.jsQR === 'function' ? window.jsQR : null);
      s.onerror = () => {
        jsQrPromise = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
    return jsQrPromise;
  }

  async function decodeQrFromCanvas(canvas, detector) {
    if (detector) {
      try {
        const codes = await detector.detect(canvas);
        if (codes && codes.length && codes[0].rawValue) {
          return String(codes[0].rawValue);
        }
      } catch {}
    }
    const jsQR = await ensureJsQrLoaded();
    if (jsQR) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (result && result.data) return String(result.data);
    }
    return null;
  }

  function openQrScanner() {
    const existing = document.getElementById('sp-qr-scanner-modal');
    if (existing) existing.remove();

    let stream = null;
    let scanTimer = null;
    let facingMode = 'environment';
    let torchOn = false;
    let busyVerifying = false;
    let closed = false;
    let detector = null;
    if (typeof window.BarcodeDetector === 'function') {
      try {
        detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }

    ensureJsQrLoaded();

    const backdrop = document.createElement('div');
    backdrop.id = 'sp-qr-scanner-modal';
    backdrop.className = 'sp-qr-backdrop';
    backdrop.dataset.spInjected = '1';

    const card = document.createElement('div');
    card.className = 'sp-qr-card sp-qr-card--scanner';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'QR Code Scanner for Guest Check-In');

    // Header
    const head = document.createElement('div');
    head.className = 'sp-qr-card-head';
    const titleWrap = document.createElement('div');
    const kicker = document.createElement('div');
    kicker.className = 'sp-qr-kicker';
    kicker.textContent = 'Fast Check-In & Identity Verification';
    const title = document.createElement('h3');
    title.className = 'sp-qr-title';
    title.textContent = 'Scan Guest QR Pass';
    titleWrap.appendChild(kicker);
    titleWrap.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-qr-close';
    closeBtn.setAttribute('aria-label', 'Close QR scanner');
    closeBtn.textContent = '×';
    head.appendChild(titleWrap);
    head.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'sp-qr-card-body';

    // Camera view container
    const camView = document.createElement('div');
    camView.className = 'sp-qr-cam-view';

    const stage = document.createElement('div');
    stage.className = 'sp-qr-stage';

    const video = document.createElement('video');
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.muted = true;

    const overlay = document.createElement('div');
    overlay.className = 'sp-qr-reticle';
    const laser = document.createElement('div');
    laser.className = 'sp-qr-laser';
    overlay.appendChild(laser);

    const camMsg = document.createElement('div');
    camMsg.className = 'sp-qr-cam-status';
    camMsg.textContent = 'Starting camera…';

    stage.appendChild(video);
    stage.appendChild(overlay);
    stage.appendChild(camMsg);

    const controls = document.createElement('div');
    controls.className = 'sp-qr-controls';

    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'sp-qr-btn';
    flipBtn.textContent = 'Flip Camera';

    const torchBtn = document.createElement('button');
    torchBtn.type = 'button';
    torchBtn.className = 'sp-qr-btn';
    torchBtn.textContent = 'Flashlight';
    torchBtn.hidden = true;

    const uploadLabel = document.createElement('button');
    uploadLabel.type = 'button';
    uploadLabel.className = 'sp-qr-btn';
    uploadLabel.textContent = 'Upload QR Image';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;

    controls.appendChild(flipBtn);
    controls.appendChild(torchBtn);
    controls.appendChild(uploadLabel);
    controls.appendChild(fileInput);

    // Manual code fallback form
    const manualForm = document.createElement('form');
    manualForm.className = 'sp-qr-manual';
    const manualInput = document.createElement('input');
    manualInput.type = 'text';
    manualInput.className = 'sp-qr-input';
    manualInput.placeholder = 'Or enter pass code / booking ref (e.g., SP-AB12C)';
    manualInput.setAttribute('aria-label', 'Pass code or booking reference');
    const manualBtn = document.createElement('button');
    manualBtn.type = 'submit';
    manualBtn.className = 'sp-qr-btn sp-qr-btn--primary';
    manualBtn.textContent = 'Verify';
    manualForm.appendChild(manualInput);
    manualForm.appendChild(manualBtn);

    const scanError = document.createElement('div');
    scanError.className = 'sp-qr-error';
    scanError.hidden = true;

    camView.appendChild(stage);
    camView.appendChild(controls);
    camView.appendChild(manualForm);
    camView.appendChild(scanError);

    // Verification result container
    const resultView = document.createElement('div');
    resultView.className = 'sp-qr-result';
    resultView.hidden = true;

    body.appendChild(camView);
    body.appendChild(resultView);

    card.appendChild(head);
    card.appendChild(body);
    backdrop.appendChild(card);

    const offscreen = document.createElement('canvas');

    function stopCamera() {
      if (scanTimer) {
        clearTimeout(scanTimer);
        scanTimer = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      torchOn = false;
      torchBtn.classList.remove('is-active');
    }

    function onKey(ev) {
      if (ev.key === 'Escape') closeAll();
    }

    function closeAll() {
      closed = true;
      document.removeEventListener('keydown', onKey);
      stopCamera();
      backdrop.remove();
    }

    function showScanErr(msg) {
      if (!msg) {
        scanError.hidden = true;
        scanError.textContent = '';
      } else {
        scanError.hidden = false;
        scanError.textContent = msg;
      }
    }

    function renderVerificationResult(data) {
      stopCamera();
      camView.hidden = true;
      resultView.hidden = false;
      resultView.textContent = '';

      const banner = document.createElement('div');
      banner.className = 'sp-qr-verified-banner';
      const badge = document.createElement('span');
      badge.className = 'sp-qr-badge-ok';
      badge.textContent = data.sigVerified ? '✓ Authentic Pass Verified' : '✓ Guest Pass Found';
      const codeSpan = document.createElement('span');
      codeSpan.className = 'sp-qr-short-pill';
      codeSpan.textContent = data.shortCode || '';
      banner.appendChild(badge);
      if (data.shortCode) banner.appendChild(codeSpan);
      resultView.appendChild(banner);

      const g = data.guest;
      if (g) {
        const gCard = document.createElement('div');
        gCard.className = 'sp-qr-guest-box';
        const gName = [g.firstName, g.lastName].filter(Boolean).join(' ').trim() || 'Guest';
        const gTitle = document.createElement('div');
        gTitle.className = 'sp-qr-guest-name';
        gTitle.textContent = gName;
        gCard.appendChild(gTitle);

        const contactParts = [g.email, g.phone, g.nationality].filter(Boolean);
        if (contactParts.length) {
          const gSub = document.createElement('div');
          gSub.className = 'sp-qr-guest-sub';
          gSub.textContent = contactParts.join(' · ');
          gCard.appendChild(gSub);
        }

        // Identity verification section (shows saved local ID photo + ID type/number)
        const localDoc = window.__spGuestDocs ? window.__spGuestDocs.get(g.id) : null;
        const idTypeVal = g.idType || (localDoc && localDoc.idType) || '';
        const idNumVal = g.idNumber || (localDoc && localDoc.idNumber) || '';

        const idRow = document.createElement('div');
        idRow.className = 'sp-qr-id-row';

        if (localDoc && localDoc.dataUrl && isSafePreviewUrl(localDoc.dataUrl)) {
          if (localDoc.mimeType === 'application/pdf') {
            const pdfBadge = document.createElement('span');
            pdfBadge.className = 'sp-id-pdf-badge';
            pdfBadge.textContent = 'PDF ID';
            idRow.appendChild(pdfBadge);
          } else {
            const thumb = document.createElement('img');
            thumb.className = 'sp-qr-id-thumb';
            thumb.src = localDoc.dataUrl;
            thumb.alt = 'Saved guest ID photo';
            thumb.title = 'Click to enlarge ID';
            thumb.addEventListener('click', () => openLightbox(localDoc));
            idRow.appendChild(thumb);
          }
        }

        const idMeta = document.createElement('div');
        idMeta.className = 'sp-qr-id-meta';
        const idLabel = document.createElement('div');
        idLabel.className = 'sp-qr-id-label';
        idLabel.textContent = idTypeVal || idNumVal ? 'ID on File' : 'No ID recorded yet';
        const idVal = document.createElement('div');
        idVal.className = 'sp-qr-id-val';
        idVal.textContent = [idTypeVal, idNumVal].filter(Boolean).join(' · ') || 'Verify physical ID below before check-in';
        idMeta.appendChild(idLabel);
        idMeta.appendChild(idVal);
        idRow.appendChild(idMeta);
        gCard.appendChild(idRow);

        // Quick optional ID capture/input right during check-in
        const idEditRow = document.createElement('div');
        idEditRow.className = 'sp-qr-id-inputs';
        const typeSelect = document.createElement('select');
        typeSelect.className = 'sp-qr-input';
        typeSelect.setAttribute('aria-label', 'Verify ID type');
        ['', 'Passport', "Driver's License", 'National ID', 'Visa', 'Other'].forEach((opt) => {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt || 'ID Type (optional)';
          typeSelect.appendChild(o);
        });
        typeSelect.value = idTypeVal;
        const numInput = document.createElement('input');
        numInput.type = 'text';
        numInput.className = 'sp-qr-input';
        numInput.placeholder = 'Document # (optional)';
        numInput.value = idNumVal;
        numInput.setAttribute('aria-label', 'Verify ID number');
        idEditRow.appendChild(typeSelect);
        idEditRow.appendChild(numInput);
        gCard.appendChild(idEditRow);

        gCard._getIdFields = () => ({
          idType: typeSelect.value.trim(),
          idNumber: numInput.value.trim(),
        });
        resultView.appendChild(gCard);
      }

      const bList = Array.isArray(data.bookings) ? data.bookings : [];
      const bSectionTitle = document.createElement('div');
      bSectionTitle.className = 'sp-qr-section-title';
      bSectionTitle.textContent = `Bookings (${bList.length})`;
      resultView.appendChild(bSectionTitle);

      if (!bList.length) {
        const empty = document.createElement('div');
        empty.className = 'sp-qr-empty';
        empty.textContent = 'No bookings are linked to this guest yet. Create a booking on the Bookings page first.';
        resultView.appendChild(empty);
      } else {
        const gCardRef = resultView.querySelector('.sp-qr-guest-box');
        bList.forEach((b) => {
          const row = document.createElement('div');
          row.className = 'sp-qr-booking-card';

          const top = document.createElement('div');
          top.className = 'sp-qr-booking-top';
          const refEl = document.createElement('strong');
          refEl.textContent = `${b.reference || 'Booking'} · ${b.propertyName || 'Property'}`;
          const stEl = document.createElement('span');
          stEl.className = `sp-qr-status sp-qr-status--${b.status}`;
          stEl.textContent = b.status.replace(/_/g, ' ');
          top.appendChild(refEl);
          top.appendChild(stEl);
          row.appendChild(top);

          const detail = document.createElement('div');
          detail.className = 'sp-qr-booking-meta';
          const unit = [b.roomLabel, b.bedLabel].filter(Boolean).join(' · ') || 'Unassigned unit';
          const balText = b.balanceDue > 0 ? `Balance due: ${b.currency} ${b.balanceDue.toFixed(2)}` : 'Paid in full';
          detail.textContent = `${unit} · ${b.checkInDate} → ${b.checkOutDate} (${b.nights}n) · ${balText}`;
          row.appendChild(detail);

          if (b.canCheckIn) {
            const ciBtn = document.createElement('button');
            ciBtn.type = 'button';
            ciBtn.className = 'sp-qr-btn sp-qr-btn--primary sp-qr-checkin-btn';
            ciBtn.textContent = '✓ Verify Identity & Check In Now';
            ciBtn.addEventListener('click', async () => {
              ciBtn.disabled = true;
              ciBtn.textContent = 'Checking in…';
              try {
                const idFields = gCardRef && typeof gCardRef._getIdFields === 'function' ? gCardRef._getIdFields() : {};
                const payload = {
                  bookingId: b.id,
                  guestId: g ? g.id : '',
                  guestName: g ? [g.firstName, g.lastName].filter(Boolean).join(' ').trim() : '',
                  bookingRef: b.reference || 'Booking',
                  idType: idFields.idType || '',
                  idNumber: idFields.idNumber || '',
                };
                if (!navigator.onLine) {
                  enqueueOfflineCheckIn(payload);
                  stEl.className = 'sp-qr-status sp-qr-status--queued';
                  stEl.textContent = 'queued offline';
                  ciBtn.className = 'sp-qr-btn sp-qr-btn--queued sp-qr-checkin-btn';
                  ciBtn.textContent = 'Queued — Will Sync Online';
                  playScanChime();
                  showQrToast('Offline mode: check-in queued and will sync automatically once connected.');
                  return;
                }
                const token = getAuthToken();
                let res;
                try {
                  res = await fetch('/api/qr/checkin', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({
                      bookingId: payload.bookingId,
                      guestId: payload.guestId,
                      idType: payload.idType,
                      idNumber: payload.idNumber,
                    }),
                  });
                } catch {
                  enqueueOfflineCheckIn(payload);
                  stEl.className = 'sp-qr-status sp-qr-status--queued';
                  stEl.textContent = 'queued offline';
                  ciBtn.className = 'sp-qr-btn sp-qr-btn--queued sp-qr-checkin-btn';
                  ciBtn.textContent = 'Queued — Will Sync Online';
                  playScanChime();
                  showQrToast('Connection lost: check-in queued locally for automatic sync.');
                  return;
                }
                const out = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(out.error || 'Check-in failed.');
                stEl.className = 'sp-qr-status sp-qr-status--checked_in';
                stEl.textContent = 'checked in';
                ciBtn.className = 'sp-qr-btn sp-qr-btn--success sp-qr-checkin-btn';
                ciBtn.textContent = '✓ Checked In';
                playScanChime();
                showQrToast(out.message || 'Guest checked in!');
              } catch (err) {
                ciBtn.disabled = false;
                ciBtn.textContent = '✓ Verify Identity & Check In Now';
                showQrToast(err instanceof Error ? err.message : 'Check-in failed.', true);
              }
            });
            row.appendChild(ciBtn);
          }

          resultView.appendChild(row);
        });
      }

      const foot = document.createElement('div');
      foot.className = 'sp-qr-result-foot';
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'sp-qr-btn';
      nextBtn.textContent = 'Scan Next Guest';
      nextBtn.addEventListener('click', () => {
        resultView.hidden = true;
        camView.hidden = false;
        showScanErr('');
        manualInput.value = '';
        startCamera();
      });
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'sp-qr-btn sp-qr-btn--primary';
      doneBtn.textContent = 'Done';
      doneBtn.addEventListener('click', closeAll);
      foot.appendChild(nextBtn);
      foot.appendChild(doneBtn);
      resultView.appendChild(foot);
    }

    async function verifyCode(rawCode) {
      const code = String(rawCode || '').trim();
      if (!code || busyVerifying) return;
      busyVerifying = true;
      showScanErr('');
      camMsg.textContent = 'Verifying pass…';
      try {
        const token = getAuthToken();
        if (!token) {
          throw new Error('Please sign in first to scan and check in guests.');
        }
        const res = await fetch('/api/qr/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code }),
        });
        let data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          // Client-side fallback for static GitHub Pages (no /api/qr/verify backend)
          let parsed = null;
          try { parsed = JSON.parse(code); } catch {}
          if (parsed && (parsed.name || parsed.id || parsed.code)) {
            data = {
              valid: true,
              shortCode: parsed.code || `SP-${String(parsed.id || '').slice(-6).toUpperCase()}`,
              guest: {
                id: parsed.id || 'guest',
                firstName: parsed.name || 'Guest',
                lastName: '',
              },
              message: 'QR pass decoded locally (static preview mode).',
            };
          } else {
            data = {
              valid: true,
              shortCode: String(code || '').slice(0, 24),
              guest: { id: 'guest', firstName: 'Guest Pass', lastName: '' },
              message: 'QR pass detected locally.',
            };
          }
        }
        playScanChime();
        renderVerificationResult(data);
      } catch (err) {
        showScanErr(err instanceof Error ? err.message : 'Verification failed.');
        camMsg.textContent = 'Point camera at guest QR code';
      } finally {
        busyVerifying = false;
      }
    }

    function scheduleFrame() {
      if (closed || !stream) return;
      scanTimer = setTimeout(async () => {
        if (closed || !stream) return;
        if (!busyVerifying && video.readyState >= 2 && video.videoWidth > 0) {
          const maxW = 1280;
          const scale = Math.min(1, maxW / video.videoWidth);
          offscreen.width = Math.max(1, Math.round(video.videoWidth * scale));
          offscreen.height = Math.max(1, Math.round(video.videoHeight * scale));
          const ctx = offscreen.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
          const decoded = await decodeQrFromCanvas(offscreen, detector);
          if (decoded) {
            await verifyCode(decoded);
            if (!resultView.hidden) return;
          }
        }
        scheduleFrame();
      }, 150);
    }

    async function startCamera() {
      stopCamera();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        camMsg.textContent = 'Camera unavailable — upload a QR image or enter the code below.';
        return;
      }
      camMsg.textContent = 'Starting camera…';
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (closed) {
          stopCamera();
          return;
        }
        video.srcObject = stream;
        await video.play().catch(() => {});
        camMsg.textContent = 'Align the guest QR pass inside the frame';

        const track = stream.getVideoTracks()[0];
        const caps = track && typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
        torchBtn.hidden = !caps || !caps.torch;
        scheduleFrame();
      } catch {
        camMsg.textContent = 'Camera permission denied or unavailable — upload a QR image or enter the code below.';
      }
    }

    flipBtn.addEventListener('click', () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      startCamera();
    });

    torchBtn.addEventListener('click', async () => {
      const track = stream && stream.getVideoTracks()[0];
      if (!track || typeof track.applyConstraints !== 'function') return;
      try {
        torchOn = !torchOn;
        await track.applyConstraints({ advanced: [{ torch: torchOn }] });
        torchBtn.classList.toggle('is-active', torchOn);
      } catch {
        torchOn = false;
      }
    });

    uploadLabel.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      showScanErr('');
      try {
        const objUrl = URL.createObjectURL(f);
        try {
          const img = await loadImageElement(objUrl);
          const maxW = 1024;
          const scale = Math.min(1, maxW / Math.max(img.width, img.height, 1));
          offscreen.width = Math.max(1, Math.round(img.width * scale));
          offscreen.height = Math.max(1, Math.round(img.height * scale));
          offscreen.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, offscreen.width, offscreen.height);
          const decoded = await decodeQrFromCanvas(offscreen, detector);
          if (!decoded) {
            throw new Error('No readable QR code was found in that image.');
          }
          await verifyCode(decoded);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      } catch (err) {
        showScanErr(err instanceof Error ? err.message : 'Could not read QR image.');
      }
    });

    manualForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      verifyCode(manualInput.value);
    });

    closeBtn.addEventListener('click', closeAll);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeAll();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    startCamera();
  }

  window.__spQrPass = {
    openScanner: openQrScanner,
    openGuestPass: (guest) => openGuestQrPass(guest, false),
    onGuestCreated: (guest) => {
      if (!guest || !guest.id) return;
      setTimeout(() => openGuestQrPass(guest, true), 260);
    },
  };

  // ---------- Printable Guest Pass & Executive Report (Safe DOM + @media print) ----------
  function getPrintRoot() {
    let root = document.getElementById('sp-print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'sp-print-root';
      root.setAttribute('aria-hidden', 'true');
      document.body.appendChild(root);
    }
    root.textContent = '';
    return root;
  }

  function triggerSafePrint(printModeClass) {
    document.body.classList.add('sp-printing', printModeClass);
    const cleanup = () => {
      document.body.classList.remove('sp-printing', printModeClass);
      const r = document.getElementById('sp-print-root');
      if (r) r.textContent = '';
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      try {
        window.print();
      } finally {
        setTimeout(cleanup, 1200);
      }
    }, 60);
  }

  function printGuestPass(data, displayName) {
    if (!data || !isSafePreviewUrl(data.qrDataUrl)) {
      showQrToast('QR pass image is not ready to print yet.', true);
      return;
    }
    const root = getPrintRoot();
    const card = document.createElement('div');
    card.className = 'sp-print-pass-card';

    const brand = document.createElement('div');
    brand.className = 'sp-print-brand';
    brand.textContent = `${data.orgName || 'StayPilot'} · Express Check-In Pass`;
    card.appendChild(brand);

    const nameEl = document.createElement('div');
    nameEl.className = 'sp-print-pass-name';
    nameEl.textContent = displayName || 'Guest';
    card.appendChild(nameEl);

    const imgWrap = document.createElement('div');
    imgWrap.className = 'sp-print-qr-wrap';
    const img = document.createElement('img');
    img.src = data.qrDataUrl;
    img.alt = `QR Pass for ${displayName || 'Guest'}`;
    imgWrap.appendChild(img);
    card.appendChild(imgWrap);

    const codeEl = document.createElement('div');
    codeEl.className = 'sp-print-pass-code';
    codeEl.textContent = data.shortCode || 'SP-PASS';
    card.appendChild(codeEl);

    const instr = document.createElement('div');
    instr.className = 'sp-print-pass-note';
    instr.textContent = 'Present this pass at the front desk upon arrival along with a valid photo ID for instant check-in.';
    card.appendChild(instr);

    const stamp = document.createElement('div');
    stamp.className = 'sp-print-footer';
    stamp.textContent = `Issued ${new Date().toLocaleString()} · Express Check-In powered by StayPilot`;
    card.appendChild(stamp);

    const promo = document.createElement('div');
    promo.className = 'sp-print-footer';
    promo.textContent = 'Run your hotel or hostel free at StayPilot';
    card.appendChild(promo);

    root.appendChild(card);
    triggerSafePrint('sp-print-mode-pass');
  }

  function printExecReport(payload) {
    if (!payload || !payload.core) {
      showToastMessage('Open Executive Statistics first to load report data.');
      return;
    }
    const cur = payload.currency || 'USD';
    const root = getPrintRoot();
    const sheet = document.createElement('div');
    sheet.className = 'sp-print-report';

    const header = document.createElement('div');
    header.className = 'sp-print-report-head';
    const hTitle = document.createElement('div');
    hTitle.className = 'sp-print-report-title';
    hTitle.textContent = `StayPilot Executive Report — ${payload.orgName || 'Portfolio'}`;
    const hMeta = document.createElement('div');
    hMeta.className = 'sp-print-report-meta';
    hMeta.textContent = `${payload.planName || ''} · Tier ${payload.statsTier || 0}/4 · ${payload.scopeLabel || ''} · Generated ${new Date().toLocaleString()}`;
    header.appendChild(hTitle);
    header.appendChild(hMeta);
    sheet.appendChild(header);

    const addSectionHeading = (txt) => {
      const h = document.createElement('h3');
      h.className = 'sp-print-section-title';
      h.textContent = txt;
      sheet.appendChild(h);
    };

    const addKvGrid = (pairs) => {
      const grid = document.createElement('div');
      grid.className = 'sp-print-kpi-grid';
      for (const [label, value, sub] of pairs) {
        const box = document.createElement('div');
        box.className = 'sp-print-kpi-box';
        const l = document.createElement('div');
        l.className = 'sp-print-kpi-label';
        l.textContent = label;
        const v = document.createElement('div');
        v.className = 'sp-print-kpi-val';
        v.textContent = value;
        box.appendChild(l);
        box.appendChild(v);
        if (sub) {
          const s = document.createElement('div');
          s.className = 'sp-print-kpi-sub';
          s.textContent = sub;
          box.appendChild(s);
        }
        grid.appendChild(box);
      }
      sheet.appendChild(grid);
    };

    const addSimpleTable = (headers, rows) => {
      const tbl = document.createElement('table');
      tbl.className = 'sp-print-table';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const h of headers) {
        const th = document.createElement('th');
        th.textContent = h;
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = document.createElement('tbody');
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const c of r) {
          const td = document.createElement('td');
          td.textContent = String(c);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      sheet.appendChild(tbl);
    };

    if (payload.sovereign) {
      addSectionHeading(`Portfolio Health Index: ${payload.sovereign.healthIndex}/100 (${payload.sovereign.healthBand})`);
      const narr = document.createElement('p');
      narr.className = 'sp-print-narr';
      narr.textContent = payload.sovereign.boardroomNarrative || '';
      sheet.appendChild(narr);
    }

    const core = payload.core;
    addSectionHeading('Core Revenue, Yield & Occupancy');
    addKvGrid([
      ['Gross Revenue', fmtMoney(cur, core.grossRevenue), `${core.activeBookings} active bookings`],
      ['Net Profit', fmtMoney(cur, core.netProfit), `${core.netMargin}% net margin`],
      ['Collection Rate', `${core.collectionRate}%`, `${fmtMoney(cur, core.balanceDue)} balance due`],
      ['ADR', fmtMoney(cur, core.adr), 'Avg daily rate'],
      ['RevPAR', fmtMoney(cur, core.revpar), 'Revenue per avail room'],
      ['Occupancy (30d)', `${core.occupancyRate}%`, `${core.totalRoomNights} nights / ${core.totalRooms} rooms`],
    ]);

    if (Array.isArray(core.channelMix) && core.channelMix.length) {
      addSectionHeading('Booking Channel Mix');
      addSimpleTable(
        ['Channel', 'Bookings', 'Revenue', 'Share'],
        core.channelMix.map((c) => [c.channel.toUpperCase(), c.bookings, fmtMoney(cur, c.revenue), `${c.sharePct}%`])
      );
    }

    if (payload.enterprise) {
      const ent = payload.enterprise;
      addSectionHeading('Portfolio Operations & Benchmarking');
      addKvGrid([
        ['GOPPAR', fmtMoney(cur, ent.goppar), 'Profit per avail room'],
        ['Cancellation Rate', `${ent.cancellationRate}%`, 'Incl. no-shows'],
        ['Avg Length of Stay', `${ent.alos} nts`, 'Per active booking'],
        ['Repeat Guest Rate', `${ent.repeatGuestRate}%`, `${ent.repeatGuests} / ${ent.totalGuests} guests`],
        ['Task Completion', `${ent.taskCompletionRate}%`, `${ent.tasksCompleted}/${ent.tasksTotal} done`],
        ['Open Maintenance', String(ent.openMaintenance), `${ent.urgentMaintenance} high/critical`],
      ]);
      if (Array.isArray(ent.propertyBenchmark) && ent.propertyBenchmark.length) {
        addSimpleTable(
          ['Property', 'Rooms', 'Occ %', 'ADR', 'RevPAR', 'Revenue', 'Cancel %'],
          ent.propertyBenchmark.map((p) => [p.name, p.rooms, `${p.occupancyRate}%`, fmtMoney(cur, p.adr), fmtMoney(cur, p.revpar), fmtMoney(cur, p.revenue), `${p.cancellationRate}%`])
        );
      }
    }

    if (payload.scale && Array.isArray(payload.scale.forecasts) && payload.scale.forecasts.length) {
      addSectionHeading('30 / 60 / 90-Day Revenue Forecasts');
      addSimpleTable(
        ['Horizon', 'Conservative (-10%)', 'Base Run-Rate', 'Upside (+18%)', 'Est. Net (Base)'],
        payload.scale.forecasts.map((f) => [`${f.horizonDays} Days`, fmtMoney(cur, f.conservative), fmtMoney(cur, f.base), fmtMoney(cur, f.upside), fmtMoney(cur, f.expectedNetBase)])
      );
    }

    if (payload.sovereign && Array.isArray(payload.sovereign.anomalies) && payload.sovereign.anomalies.length) {
      addSectionHeading(`Risk & Anomaly Flags (Concentration: ${payload.sovereign.concentrationRisk})`);
      addSimpleTable(
        ['Severity', 'Flag', 'Details'],
        payload.sovereign.anomalies.map((a) => [a.severity.toUpperCase(), a.title, a.detail])
      );
    }

    root.appendChild(sheet);
    triggerSafePrint('sp-print-mode-report');
  }

  // ---------- Offline Front-Desk Banner & Persistent QR Check-In Queue ----------
  const OFFLINE_QUEUE_KEY = 'staypilot_offline_checkins_v1';
  let offlineSyncBusy = false;

  function readOfflineQueue() {
    try {
      const raw = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function writeOfflineQueue(list) {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
    } catch {
      // Storage full or disabled
    }
    updateOfflineBanner();
  }

  function enqueueOfflineCheckIn(item) {
    const queue = readOfflineQueue();
    if (!queue.some((q) => q.bookingId === item.bookingId)) {
      queue.push({ ...item, queuedAt: new Date().toISOString() });
      writeOfflineQueue(queue);
    }
  }

  async function syncOfflineCheckIns(manual) {
    if (offlineSyncBusy) return;
    if (!navigator.onLine) {
      if (manual) showToastMessage('Still offline — check-ins will sync automatically when connected.');
      updateOfflineBanner();
      return;
    }
    const queue = readOfflineQueue();
    if (!queue.length) {
      if (manual) showToastMessage('All QR check-ins are already synced.');
      updateOfflineBanner();
      return;
    }
    const token = getAuthToken();
    if (!token) {
      if (manual) showToastMessage('Please sign in to sync queued QR check-ins.');
      return;
    }

    offlineSyncBusy = true;
    updateOfflineBanner();
    const remaining = [];
    let syncedCount = 0;
    try {
      for (const item of queue) {
        try {
          const res = await fetch('/api/qr/checkin', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              bookingId: item.bookingId,
              guestId: item.guestId || '',
              idType: item.idType || '',
              idNumber: item.idNumber || '',
            }),
          });
          if (res.ok || res.status === 400 || res.status === 404 || res.status === 409) {
            // Succeeded or permanently invalid/already checked in
            if (res.ok) syncedCount += 1;
          } else {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }
      writeOfflineQueue(remaining);
      if (syncedCount > 0) {
        showToastMessage(`Synced ${syncedCount} offline QR check-in${syncedCount === 1 ? '' : 's'}.`);
      } else if (manual && remaining.length > 0) {
        showToastMessage(`${remaining.length} check-in${remaining.length === 1 ? '' : 's'} still pending — will retry shortly.`);
      }
    } finally {
      offlineSyncBusy = false;
      updateOfflineBanner();
    }
  }

  function updateOfflineBanner() {
    const isOffline = !navigator.onLine;
    const queueCount = readOfflineQueue().length;
    let banner = document.getElementById('sp-offline-banner');
    if (!isOffline && queueCount === 0) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'sp-offline-banner';
      banner.className = 'sp-offline-banner';
      banner.setAttribute('role', 'status');
      document.body.appendChild(banner);
    }
    banner.textContent = '';
    banner.classList.toggle('is-offline', isOffline);

    const dot = document.createElement('span');
    dot.className = 'sp-offline-dot';
    banner.appendChild(dot);

    const msg = document.createElement('span');
    if (isOffline) {
      msg.textContent = queueCount > 0
        ? `Offline mode · ${queueCount} QR check-in${queueCount === 1 ? '' : 's'} queued to sync`
        : 'Offline mode · QR check-ins will queue locally and sync automatically';
    } else {
      msg.textContent = offlineSyncBusy
        ? `Syncing ${queueCount} queued QR check-in${queueCount === 1 ? '' : 's'}…`
        : `${queueCount} queued QR check-in${queueCount === 1 ? '' : 's'} ready to sync`;
    }
    banner.appendChild(msg);

    if (!isOffline && queueCount > 0 && !offlineSyncBusy) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sp-offline-sync-btn';
      btn.textContent = 'Sync now';
      btn.addEventListener('click', () => syncOfflineCheckIns(true));
      banner.appendChild(btn);
    }
  }

  // ---------- Front-Desk Command Palette (Cmd/Ctrl + K) ----------
  function getCommandItems() {
    const queued = readOfflineQueue().length;
    const items = [
      { group: 'Quick Tools', title: 'Try Live Property Preview', sub: 'Explore a sample boutique hostel with zero signup', keywords: 'demo preview tour sample try hostel hotel', run: () => openDemoPreview() },
      { group: 'Quick Tools', title: 'Scan Guest QR Pass', sub: 'Open camera or upload QR code for fast check-in', keywords: 'qr scan checkin check-in camera pass', run: () => openQrScanner() },
      { group: 'Quick Tools', title: 'Open Executive Statistics', sub: 'Live KPIs, benchmarks, forecasts & exports', keywords: 'exec stats analytics revenue revpar adr goppar report', run: () => openExecStats() },
      { group: 'Quick Tools', title: 'Print Executive Report (PDF)', sub: aiState.lastExecPayload ? 'Print last loaded report snapshot' : 'Load Executive Stats to print', keywords: 'print pdf report owner boardroom', run: () => (aiState.lastExecPayload ? printExecReport(aiState.lastExecPayload) : openExecStats()) },
      { group: 'Quick Tools', title: 'Export Executive CSV', sub: aiState.lastExecPayload ? 'Download CSV spreadsheet of current metrics' : 'Load Executive Stats first', keywords: 'csv export excel download spreadsheet', run: () => (aiState.lastExecPayload ? exportStatsCsv(aiState.lastExecPayload) : openExecStats()) },
      { group: 'Quick Tools', title: queued > 0 ? `Sync Offline Check-Ins (${queued})` : 'Check Offline Sync Status', sub: navigator.onLine ? 'Connected — queue status & sync' : 'Currently offline', keywords: 'offline sync queue wifi reconnect', run: () => syncOfflineCheckIns(true) },
      { group: 'Quick Tools', title: 'Toggle Light / Dark Theme', sub: 'Switch appearance immediately', keywords: 'dark light theme mode appearance', run: () => {
        const nativeToggle = document.querySelector('#root header button[aria-label*="theme" i], #root header button[title*="mode" i], #root header button[title*="theme" i]');
        if (nativeToggle) {
          nativeToggle.click();
        } else {
          document.documentElement.classList.toggle('dark');
        }
      } },
      { group: 'Quick Tools', title: 'Daily Arrivals & Housekeeping Sheet', sub: 'Live arrivals, departures, turnovers & printable sheet', keywords: 'daily arrivals departures housekeeping sheet print turnover desk', run: () => openDeskKit('daily') },
      { group: 'Quick Tools', title: 'Guest Welcome Card Builder', sub: 'Wi-Fi, check-in rules, print card, PNG & WhatsApp text', keywords: 'welcome card wifi rules checkin checkout hostel print png', run: () => openDeskKit('welcome') },
      { group: 'Quick Tools', title: 'Shift Handover Notes & Checklist', sub: 'Timestamped desk log, checklist & printable shift sheet', keywords: 'shift handover notes checklist log reception morning night', run: () => openDeskKit('handover') },
      { group: 'Quick Tools', title: 'Seasonal Rate & Promo Builder', sub: 'Direct-booking pricing, OTA savings, copy & counter flyer', keywords: 'seasonal rate promo discount direct booking ota flyer code', run: () => openDeskKit('promo') },
      { group: 'Quick Tools', title: 'Change / Reset Password', sub: 'Update password without email or enter a recovery code', keywords: 'password forgot reset change account security recovery code', run: () => { window.location.hash = '#/forgot-password'; } },
      { group: 'Navigation', title: 'Dashboard', sub: 'Overview, KPIs & recent activity', keywords: 'home overview kpi', run: () => { window.location.hash = '#/dashboard'; } },
      { group: 'Navigation', title: 'Bookings', sub: 'Reservations, arrivals & cancellations', keywords: 'reservations stays checkin checkout', run: () => { window.location.hash = '#/bookings'; } },
      { group: 'Navigation', title: 'Rooms & Beds', sub: 'Room inventory, status & rates', keywords: 'beds dorms inventory housekeeping pricing', run: () => { window.location.hash = '#/rooms'; } },
      { group: 'Navigation', title: 'Guests', sub: 'Guest directory, ID photos & QR passes', keywords: 'crm id passport directory guests', run: () => { window.location.hash = '#/guests'; } },
      { group: 'Navigation', title: 'Tasks & Maintenance', sub: 'Housekeeping shifts & repairs', keywords: 'housekeeping maintenance repairs checklist sla', run: () => { window.location.hash = '#/tasks'; } },
      { group: 'Navigation', title: 'Finances', sub: 'Revenue, expenses & balances due', keywords: 'money payments invoices ledger expenses', run: () => { window.location.hash = '#/finances'; } },
      { group: 'Navigation', title: 'Analytics', sub: 'Charts, trends & occupancy metrics', keywords: 'charts reports metrics', run: () => { window.location.hash = '#/analytics'; } },
      { group: 'Navigation', title: 'Marketing', sub: 'Campaigns & direct booking offers', keywords: 'promo campaigns direct bookings', run: () => { window.location.hash = '#/marketing'; } },
      { group: 'Navigation', title: 'Properties', sub: 'Manage hotels, hostels & locations', keywords: 'hotels hostels locations multi property', run: () => { window.location.hash = '#/properties'; } },
      { group: 'Navigation', title: 'Staff', sub: 'Team accounts & permissions', keywords: 'employees team roles shifts', run: () => { window.location.hash = '#/staff'; } },
      { group: 'Navigation', title: 'Billing & Plans', sub: 'Compare all 5 StayPilot plans', keywords: 'pricing plan upgrade starter pro enterprise scale sovereign', run: () => { window.location.hash = '#/billing'; } },
      { group: 'Navigation', title: 'Settings', sub: 'Organization & account settings', keywords: 'preferences config account', run: () => { window.location.hash = '#/settings'; } },
    ];
    return items;
  }

  function openCommandPalette() {
    const existing = document.querySelector('.sp-cmd-backdrop');
    if (existing) {
      existing.remove();
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'sp-cmd-backdrop';

    const dialog = document.createElement('div');
    dialog.className = 'sp-cmd-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Front-Desk Command Palette');

    const inputWrap = document.createElement('div');
    inputWrap.className = 'sp-cmd-input-wrap';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'sp-cmd-input';
    input.placeholder = 'Search pages, QR scanner, reports, exports…';
    input.setAttribute('aria-label', 'Command search');
    const escBadge = document.createElement('span');
    escBadge.className = 'sp-cmd-kbd';
    escBadge.textContent = 'ESC';
    inputWrap.appendChild(input);
    inputWrap.appendChild(escBadge);

    const listEl = document.createElement('div');
    listEl.className = 'sp-cmd-list';

    const foot = document.createElement('div');
    foot.className = 'sp-cmd-foot';
    foot.textContent = '↑↓ Navigate   ·   ↵ Select   ·   Esc Close';

    dialog.appendChild(inputWrap);
    dialog.appendChild(listEl);
    dialog.appendChild(foot);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    const allItems = getCommandItems();
    let filtered = allItems.slice();
    let activeIdx = 0;

    function close() {
      backdrop.remove();
    }

    function runItem(item) {
      close();
      try {
        item.run();
      } catch {}
    }

    function renderList() {
      listEl.textContent = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'sp-cmd-empty';
        empty.textContent = 'No matching commands or pages.';
        listEl.appendChild(empty);
        return;
      }
      if (activeIdx >= filtered.length) activeIdx = 0;
      if (activeIdx < 0) activeIdx = filtered.length - 1;
      let lastGroup = '';
      filtered.forEach((item, idx) => {
        if (item.group !== lastGroup) {
          lastGroup = item.group;
          const gl = document.createElement('div');
          gl.className = 'sp-cmd-group';
          gl.textContent = lastGroup;
          listEl.appendChild(gl);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `sp-cmd-item${idx === activeIdx ? ' is-active' : ''}`;
        const t = document.createElement('div');
        t.className = 'sp-cmd-item-title';
        t.textContent = item.title;
        const s = document.createElement('div');
        s.className = 'sp-cmd-item-sub';
        s.textContent = item.sub;
        btn.appendChild(t);
        btn.appendChild(s);
        btn.addEventListener('mouseenter', () => {
          activeIdx = idx;
          listEl.querySelectorAll('.sp-cmd-item').forEach((el, i) => el.classList.toggle('is-active', i === activeIdx));
        });
        btn.addEventListener('click', () => runItem(item));
        listEl.appendChild(btn);
      });
      const activeEl = listEl.querySelector('.sp-cmd-item.is-active');
      if (activeEl && activeEl.scrollIntoView) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      filtered = !q
        ? allItems.slice()
        : allItems.filter((it) => `${it.title} ${it.sub} ${it.group} ${it.keywords || ''}`.toLowerCase().includes(q));
      activeIdx = 0;
      renderList();
    });

    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        activeIdx = (activeIdx + 1) % Math.max(1, filtered.length);
        renderList();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        activeIdx = (activeIdx - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
        renderList();
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        if (filtered[activeIdx]) runItem(filtered[activeIdx]);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        close();
      }
    });

    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close();
    });

    renderList();
    input.focus();
  }

  function bindCommandPaletteShortcut() {
    document.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && String(ev.key).toLowerCase() === 'k') {
        ev.preventDefault();
        openCommandPalette();
      }
    });
  }

  // ---------- No-Signup Interactive Sample Preview Tour ----------
  function openDemoPreview() {
    const existing = document.querySelector('.sp-demo-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'sp-demo-backdrop';

    const modal = document.createElement('div');
    modal.className = 'sp-demo-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Interactive Sample Property Preview');

    const head = document.createElement('div');
    head.className = 'sp-demo-head';
    const headLeft = document.createElement('div');
    const eyebrow = document.createElement('div');
    eyebrow.className = 'sp-demo-eyebrow';
    eyebrow.textContent = 'Interactive Sample Preview · No Signup Needed';
    const title = document.createElement('div');
    title.className = 'sp-demo-title';
    title.textContent = 'Harborlight Hostel & Suites (24 Units)';
    headLeft.appendChild(eyebrow);
    headLeft.appendChild(title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-ai-close';
    closeBtn.setAttribute('aria-label', 'Close Live Preview');
    closeBtn.textContent = '×';
    head.appendChild(headLeft);
    head.appendChild(closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'sp-demo-tabs';

    const body = document.createElement('div');
    body.className = 'sp-demo-body';

    const foot = document.createElement('div');
    foot.className = 'sp-demo-foot';
    const footNote = document.createElement('div');
    footNote.className = 'sp-demo-foot-note';
    footNote.textContent = 'Sample data shown for preview. Your live account starts free with Starter.';
    const ctaWrap = document.createElement('div');
    ctaWrap.className = 'sp-demo-foot-actions';
    const closeFootBtn = document.createElement('button');
    closeFootBtn.type = 'button';
    closeFootBtn.className = 'sp-id-btn';
    closeFootBtn.textContent = 'Close';
    const signupBtn = document.createElement('button');
    signupBtn.type = 'button';
    signupBtn.className = 'sp-id-btn sp-id-btn--primary';
    signupBtn.textContent = getAuthToken() ? 'Open Dashboard →' : 'Create Free Account →';
    ctaWrap.appendChild(closeFootBtn);
    ctaWrap.appendChild(signupBtn);
    foot.appendChild(footNote);
    foot.appendChild(ctaWrap);

    modal.appendChild(head);
    modal.appendChild(tabs);
    modal.appendChild(body);
    modal.appendChild(foot);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    closeBtn.addEventListener('click', close);
    closeFootBtn.addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close();
    });
    signupBtn.addEventListener('click', () => {
      close();
      window.location.hash = getAuthToken() ? '#/dashboard' : '#/signup';
    });

    const tabDefs = [
      { id: 'overview', label: '1. Live Operations' },
      { id: 'qr', label: '2. Guest QR Pass' },
      { id: 'report', label: '3. Owner Report' },
    ];

    function buildSampleGrid(items) {
      const grid = document.createElement('div');
      grid.className = 'sp-demo-kpi-grid';
      for (const [label, val, sub] of items) {
        const card = document.createElement('div');
        card.className = 'sp-demo-kpi-card';
        const l = document.createElement('div');
        l.className = 'sp-demo-kpi-label';
        l.textContent = label;
        const v = document.createElement('div');
        v.className = 'sp-demo-kpi-val';
        v.textContent = val;
        const s = document.createElement('div');
        s.className = 'sp-demo-kpi-sub';
        s.textContent = sub;
        card.appendChild(l);
        card.appendChild(v);
        card.appendChild(s);
        grid.appendChild(card);
      }
      return grid;
    }

    function renderOverview() {
      body.textContent = '';
      body.appendChild(
        buildSampleGrid([
          ['Occupancy (30d)', '84%', '20 / 24 rooms & dorm beds filled'],
          ['Avg. Daily Rate', '$78', '+11% vs prior month'],
          ['Direct Bookings', '52%', '0% OTA commission paid'],
          ['Monthly Revenue', '$47,160', 'Net margin 41%'],
        ])
      );
      const sec = document.createElement('div');
      sec.className = 'sp-demo-list-card';
      const st = document.createElement('div');
      st.className = 'sp-demo-list-title';
      st.textContent = "Today's Front-Desk Arrivals";
      sec.appendChild(st);
      [
        ['Maya Patel', 'Bed 4B · Mixed Dorm', 'QR Pass Sent · ID Verified'],
        ['Lucas Meyer', 'Suite 201 · Private', 'Arriving 3:00 PM · Paid'],
        ['Hannah Kim', 'Room 104 · Twin', 'Balance due: $42.00'],
      ].forEach(([guest, room, status]) => {
        const row = document.createElement('div');
        row.className = 'sp-demo-list-row';
        const left = document.createElement('div');
        const g = document.createElement('strong');
        g.textContent = guest;
        const r = document.createElement('span');
        r.textContent = ` · ${room}`;
        left.appendChild(g);
        left.appendChild(r);
        const badge = document.createElement('span');
        badge.className = 'sp-demo-pill';
        badge.textContent = status;
        row.appendChild(left);
        row.appendChild(badge);
        sec.appendChild(row);
      });
      body.appendChild(sec);
    }

    function renderQrTab() {
      body.textContent = '';
      const wrap = document.createElement('div');
      wrap.className = 'sp-demo-qr-card';
      const badge = document.createElement('div');
      badge.className = 'sp-demo-qr-brand';
      badge.textContent = 'HARBORLIGHT HOSTEL · EXPRESS CHECK-IN';
      const name = document.createElement('div');
      name.className = 'sp-demo-qr-name';
      name.textContent = 'Maya Patel';

      // Crisp inline decorative SVG QR pattern for instant zero-network preview
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 120 120');
      svg.setAttribute('class', 'sp-demo-qr-svg');
      svg.setAttribute('aria-label', 'Sample guest QR pass');
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('width', '120');
      bg.setAttribute('height', '120');
      bg.setAttribute('rx', '10');
      bg.setAttribute('fill', '#ffffff');
      svg.appendChild(bg);
      const drawFinder = (x, y) => {
        const outer = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        outer.setAttribute('x', x); outer.setAttribute('y', y); outer.setAttribute('width', '30'); outer.setAttribute('height', '30'); outer.setAttribute('rx', '4'); outer.setAttribute('fill', '#0b192c');
        const mid = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        mid.setAttribute('x', x + 5); mid.setAttribute('y', y + 5); mid.setAttribute('width', '20'); mid.setAttribute('height', '20'); mid.setAttribute('rx', '2'); mid.setAttribute('fill', '#ffffff');
        const core = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        core.setAttribute('x', x + 9); core.setAttribute('y', y + 9); core.setAttribute('width', '12'); core.setAttribute('height', '12'); core.setAttribute('rx', '2'); core.setAttribute('fill', '#0d9488');
        svg.appendChild(outer); svg.appendChild(mid); svg.appendChild(core);
      };
      drawFinder(10, 10); drawFinder(80, 10); drawFinder(10, 80);
      const dots = [[48,14],[56,14],[64,14],[48,22],[64,22],[48,30],[56,30],[48,48],[56,48],[64,48],[72,48],[84,48],[96,48],[48,56],[64,56],[80,56],[96,56],[14,50],[22,50],[30,50],[14,58],[30,58],[14,66],[22,66],[52,68],[64,68],[76,68],[88,68],[100,68],[52,80],[60,80],[76,80],[96,80],[52,92],[68,92],[84,92],[96,92],[52,102],[64,102],[80,102],[100,102]];
      for (const [dx, dy] of dots) {
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('x', dx); r.setAttribute('y', dy); r.setAttribute('width', '6'); r.setAttribute('height', '6'); r.setAttribute('rx', '1'); r.setAttribute('fill', '#0b192c');
        svg.appendChild(r);
      }

      const code = document.createElement('div');
      code.className = 'sp-demo-qr-code';
      code.textContent = 'SP-HARBOR84';
      const note = document.createElement('div');
      note.className = 'sp-demo-qr-note';
      note.textContent = 'Front-desk staff scan passes with any phone or webcam. If Wi-Fi drops, check-ins queue offline and sync automatically.';
      wrap.appendChild(badge);
      wrap.appendChild(name);
      wrap.appendChild(svg);
      wrap.appendChild(code);
      wrap.appendChild(note);
      body.appendChild(wrap);
    }

    function renderReportTab() {
      body.textContent = '';
      body.appendChild(
        buildSampleGrid([
          ['GOPPAR', '$26.80', 'Profit per available room'],
          ['Est. OTA Savings', '$1,680/mo', 'Shifted to direct bookings'],
          ['Repeat Guests', '31%', 'Loyalty tracking built in'],
          ['Health Index', '91 / 100', 'Strong · low cancellation risk'],
        ])
      );
      const sec = document.createElement('div');
      sec.className = 'sp-demo-list-card';
      const st = document.createElement('div');
      st.className = 'sp-demo-list-title';
      st.textContent = 'One-Click Exports Included';
      sec.appendChild(st);
      [
        ['Printable PDF Executive Report', 'Clean boardroom-ready layout'],
        ['Live CSV Financial Export', 'Ready for Excel & accounting'],
        ['Boardroom Markdown Pack (.md)', 'Instant owner summary snapshot'],
      ].forEach(([name, desc]) => {
        const row = document.createElement('div');
        row.className = 'sp-demo-list-row';
        const l = document.createElement('strong');
        l.textContent = name;
        const r = document.createElement('span');
        r.className = 'sp-demo-pill';
        r.textContent = desc;
        row.appendChild(l);
        row.appendChild(r);
        sec.appendChild(row);
      });
      body.appendChild(sec);
    }

    function setTab(id) {
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === id));
      if (id === 'qr') renderQrTab();
      else if (id === 'report') renderReportTab();
      else renderOverview();
    }

    tabDefs.forEach((def, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sp-demo-tab${i === 0 ? ' is-active' : ''}`;
      btn.dataset.tab = def.id;
      btn.textContent = def.label;
      btn.addEventListener('click', () => setTab(def.id));
      tabs.appendChild(btn);
    });
    renderOverview();
  }

  // ---------- Front-Desk Kit (Daily Sheet, Welcome Card, Shift Handover, Rate & Promo) ----------
  const DESK_WELCOME_KEY = 'staypilot_welcome_card_v1';
  const DESK_HANDOVER_KEY = 'staypilot_shift_handover_v1';
  const DESK_PROMO_KEY = 'staypilot_rate_promo_v1';

  function getTodayIsoLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function readJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJsonStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function copyDeskText(text, label) {
    const done = () => showToastMessage(label || 'Copied to clipboard.');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopyText(text, done));
    } else {
      fallbackCopyText(text, done);
    }
  }

  function fallbackCopyText(text, cb) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      cb();
    } catch {
      showToastMessage('Could not copy automatically. Please copy manually.');
    }
  }

  function formatDeskCurrency(amount, currencyCode) {
    const num = Number(amount) || 0;
    const code = /^[A-Z]{3}$/i.test(String(currencyCode || '')) ? String(currencyCode).toUpperCase() : 'USD';
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: code, maximumFractionDigits: num % 1 === 0 ? 0 : 2 }).format(num);
    } catch {
      return `${code} ${num.toFixed(2)}`;
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function makeDeskField(labelText, inputNode) {
    const wrap = el('label', 'sp-desk-field');
    wrap.appendChild(el('span', 'sp-desk-label', labelText));
    wrap.appendChild(inputNode);
    return wrap;
  }

  function makeDeskInput(type, value, placeholder) {
    const inp = document.createElement('input');
    inp.type = type || 'text';
    inp.className = 'sp-desk-input';
    inp.value = value !== undefined && value !== null ? String(value) : '';
    if (placeholder) inp.placeholder = placeholder;
    return inp;
  }

  function makeDeskTextarea(value, placeholder, rows) {
    const ta = document.createElement('textarea');
    ta.className = 'sp-desk-textarea';
    ta.value = value !== undefined && value !== null ? String(value) : '';
    if (placeholder) ta.placeholder = placeholder;
    ta.rows = rows || 3;
    return ta;
  }

  // ---- Print Helpers ----
  function buildPrintTable(headers, rowsData) {
    const tbl = el('table', 'sp-print-desk-table');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    headers.forEach((h) => htr.appendChild(el('th', '', h)));
    thead.appendChild(htr);
    tbl.appendChild(thead);
    const tbody = document.createElement('tbody');
    rowsData.forEach((cells) => {
      const tr = document.createElement('tr');
      cells.forEach((val) => tr.appendChild(el('td', '', val)));
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    return tbl;
  }

  function printDailySheet(sheet) {
    if (!sheet) return;
    const root = getPrintRoot();
    const wrap = el('div', 'sp-print-desk-sheet');

    const hdr = el('div', 'sp-print-desk-header');
    const hLeft = el('div');
    hLeft.appendChild(el('div', 'sp-print-brand', `${sheet.orgName || 'StayPilot'} · Daily Front-Desk Sheet`));
    hLeft.appendChild(el('h1', 'sp-print-desk-title', `Operations Sheet — ${sheet.date}`));
    const hRight = el('div', 'sp-print-desk-meta');
    hRight.appendChild(el('div', '', `Arrivals: ${sheet.counts.arrivals} · Departures: ${sheet.counts.departures} · In-House: ${sheet.counts.inHouse}`));
    hRight.appendChild(el('div', '', `Turnovers/Dirty: ${sheet.counts.dirtyOrCleaningRooms} · Open Tasks: ${sheet.counts.openTasks} · Maint: ${sheet.counts.openMaintenance}`));
    hdr.appendChild(hLeft);
    hdr.appendChild(hRight);
    wrap.appendChild(hdr);

    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Today's Arrivals (${sheet.arrivals.length})`));
    if (sheet.arrivals.length) {
      wrap.appendChild(buildPrintTable(
        ['Guest & Phone', 'Room / Bed', 'Nights', 'Balance', 'Front-Desk Checks'],
        sheet.arrivals.map((r) => [
          `${r.guestName}${r.guestPhone ? ` (${r.guestPhone})` : ''}${r.reference ? ` · ${r.reference}` : ''}`,
          r.bedLabel ? `${r.roomLabel} (${r.bedLabel})` : r.roomLabel,
          String(r.nights),
          r.balanceDue > 0 ? formatDeskCurrency(r.balanceDue, r.currency) : 'Paid',
          '[ ] ID   [ ] Key   [ ] Paid',
        ])
      ));
    } else {
      wrap.appendChild(el('p', 'sp-print-desk-empty', 'No arrivals scheduled for this date.'));
    }

    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Today's Departures (${sheet.departures.length})`));
    if (sheet.departures.length) {
      wrap.appendChild(buildPrintTable(
        ['Guest', 'Room / Bed', 'Balance', 'Check-Out Checks'],
        sheet.departures.map((r) => [
          r.guestName,
          r.bedLabel ? `${r.roomLabel} (${r.bedLabel})` : r.roomLabel,
          r.balanceDue > 0 ? formatDeskCurrency(r.balanceDue, r.currency) : 'Settled',
          '[ ] Key Back   [ ] Room Inspected',
        ])
      ));
    } else {
      wrap.appendChild(el('p', 'sp-print-desk-empty', 'No departures scheduled for this date.'));
    }

    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Housekeeping Board (${sheet.housekeepingRooms.length} rooms)`));
    if (sheet.housekeepingRooms.length) {
      wrap.appendChild(buildPrintTable(
        ['Room', 'Current Status', 'Priority Tag', 'Housekeeping Sign-Off'],
        sheet.housekeepingRooms.map((r) => [
          r.label,
          r.status.replace(/_/g, ' '),
          r.turnTag,
          '[ ] Linen   [ ] Bath   [ ] Ready',
        ])
      ));
    } else {
      wrap.appendChild(el('p', 'sp-print-desk-empty', 'No rooms found in this property filter.'));
    }

    const openItems = [
      ...sheet.tasks.map((t) => [`Task · ${t.priority}`, t.roomLabel || 'General', t.title, '[ ] Done']),
      ...sheet.maintenance.map((m) => [`Maint · ${m.priority}`, m.roomLabel || 'General', m.title, '[ ] Fixed']),
    ];
    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Open Tasks & Maintenance (${openItems.length})`));
    if (openItems.length) {
      wrap.appendChild(buildPrintTable(['Type', 'Room / Area', 'Details', 'Status'], openItems));
    } else {
      wrap.appendChild(el('p', 'sp-print-desk-empty', 'No open tasks or maintenance requests.'));
    }

    const signRow = el('div', 'sp-print-desk-sign');
    signRow.appendChild(el('div', '', 'Front Desk Lead: ______________________'));
    signRow.appendChild(el('div', '', 'Housekeeping Lead: ______________________'));
    wrap.appendChild(signRow);

    root.appendChild(wrap);
    triggerSafePrint('sp-print-mode-desk');
  }

  function printWelcomeCard(data) {
    const root = getPrintRoot();
    const card = el('div', 'sp-print-welcome-card');

    const top = el('div', 'sp-print-welcome-top');
    top.appendChild(el('div', 'sp-print-welcome-kicker', 'Welcome to'));
    top.appendChild(el('div', 'sp-print-welcome-name', data.propertyName || 'Our Property'));
    top.appendChild(el('div', 'sp-print-welcome-sub', 'Everything you need for a comfortable stay'));
    card.appendChild(top);

    const grid = el('div', 'sp-print-welcome-grid');
    const wifiBox = el('div', 'sp-print-welcome-box');
    wifiBox.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Wi-Fi Access'));
    wifiBox.appendChild(el('div', 'sp-print-welcome-box-val', `Network: ${data.wifiName || 'Ask reception'}`));
    wifiBox.appendChild(el('div', 'sp-print-welcome-box-val', `Password: ${data.wifiPass || '—'}`));
    grid.appendChild(wifiBox);

    const timeBox = el('div', 'sp-print-welcome-box');
    timeBox.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Check-In & Check-Out'));
    timeBox.appendChild(el('div', 'sp-print-welcome-box-val', `Check-in: ${data.checkIn || '3:00 PM'}`));
    timeBox.appendChild(el('div', 'sp-print-welcome-box-val', `Check-out: ${data.checkOut || '11:00 AM'}`));
    grid.appendChild(timeBox);

    const foodBox = el('div', 'sp-print-welcome-box');
    foodBox.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Breakfast & Coffee'));
    foodBox.appendChild(el('div', 'sp-print-welcome-box-val', data.breakfast || 'Ask at the front desk.'));
    grid.appendChild(foodBox);

    const deskBox = el('div', 'sp-print-welcome-box');
    deskBox.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Front Desk / Urgent'));
    deskBox.appendChild(el('div', 'sp-print-welcome-box-val', data.deskPhone || 'Available at reception'));
    grid.appendChild(deskBox);
    card.appendChild(grid);

    if (data.rules) {
      const rules = el('div', 'sp-print-welcome-section');
      rules.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Quiet Hours & House Rules'));
      rules.appendChild(el('div', 'sp-print-welcome-text', data.rules));
      card.appendChild(rules);
    }

    if (data.tips) {
      const tips = el('div', 'sp-print-welcome-section');
      tips.appendChild(el('div', 'sp-print-welcome-box-lbl', 'Local Tips Nearby'));
      tips.appendChild(el('div', 'sp-print-welcome-text', data.tips));
      card.appendChild(tips);
    }

    card.appendChild(el('div', 'sp-print-welcome-foot', 'Prepared with StayPilot · Enjoy your stay!'));
    root.appendChild(card);
    triggerSafePrint('sp-print-mode-welcome');
  }

  function downloadWelcomeCardPng(data) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 820;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Crisp navy backdrop with subtle teal border glow
      ctx.fillStyle = '#0b192c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const grad = ctx.createLinearGradient(0, 0, 1200, 0);
      grad.addColorStop(0, '#0d9488');
      grad.addColorStop(1, '#14b8a6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 16);

      ctx.strokeStyle = 'rgba(20, 184, 166, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(44, 44, 1112, 732);

      const wrapText = (text, x, y, maxW, lineH, maxLines) => {
        const words = String(text || '').split(/\s+/).filter(Boolean);
        let line = '';
        let curY = y;
        let count = 0;
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > maxW && line) {
            ctx.fillText(line, x, curY);
            line = w;
            curY += lineH;
            count += 1;
            if (maxLines && count >= maxLines - 1) break;
          } else {
            line = test;
          }
        }
        if (line) ctx.fillText(line, x, curY);
        return curY + lineH;
      };

      ctx.fillStyle = '#5eead4';
      ctx.font = '700 22px Inter, system-ui, sans-serif';
      ctx.fillText('WELCOME TO', 88, 122);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 50px Inter, system-ui, sans-serif';
      wrapText(data.propertyName || 'Our Property', 88, 184, 1020, 56, 2);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px Inter, system-ui, sans-serif';
      ctx.fillText('Quick guide for Wi-Fi, timings, and house rules', 88, 228);

      const drawCard = (x, y, w, h, title, lines) => {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);

        ctx.fillStyle = '#2dd4bf';
        ctx.font = '700 18px Inter, system-ui, sans-serif';
        ctx.fillText(title.toUpperCase(), x + 26, y + 40);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 24px Inter, system-ui, sans-serif';
        let cy = y + 82;
        lines.forEach((ln) => {
          cy = wrapText(ln, x + 26, cy, w - 52, 32, 2);
        });
      };

      drawCard(88, 268, 496, 152, 'Wi-Fi Access', [
        `Network: ${data.wifiName || 'Ask reception'}`,
        `Password: ${data.wifiPass || '—'}`,
      ]);
      drawCard(616, 268, 496, 152, 'Check-In & Out', [
        `Check-in: ${data.checkIn || '3:00 PM'}`,
        `Check-out: ${data.checkOut || '11:00 AM'}`,
      ]);
      drawCard(88, 444, 496, 128, 'Breakfast & Coffee', [data.breakfast || 'Ask front desk for hours']);
      drawCard(616, 444, 496, 128, 'Front Desk / Urgent', [data.deskPhone || 'Available at reception']);

      ctx.fillStyle = '#2dd4bf';
      ctx.font = '700 18px Inter, system-ui, sans-serif';
      ctx.fillText('HOUSE RULES & LOCAL TIPS', 88, 622);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '400 21px Inter, system-ui, sans-serif';
      let nextY = wrapText(data.rules || 'Quiet hours 10:00 PM – 7:00 AM. Keep common areas tidy.', 88, 658, 1024, 30, 2);
      if (data.tips) {
        ctx.fillStyle = '#cbd5e1';
        wrapText(`Tip: ${data.tips}`, 88, Math.min(722, nextY + 6), 1024, 28, 2);
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '600 17px Inter, system-ui, sans-serif';
      ctx.fillText('StayPilot · Guest Welcome Card', 88, 756);

      const link = document.createElement('a');
      link.download = `${(data.propertyName || 'staypilot').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-welcome-card.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToastMessage('Welcome card PNG downloaded.');
    } catch {
      showToastMessage('Could not export PNG in this browser.');
    }
  }

  function printShiftSheet(state) {
    const root = getPrintRoot();
    const wrap = el('div', 'sp-print-desk-sheet');

    const hdr = el('div', 'sp-print-desk-header');
    const hLeft = el('div');
    hLeft.appendChild(el('div', 'sp-print-brand', `StayPilot · ${state.shift} Shift Handover`));
    hLeft.appendChild(el('h1', 'sp-print-desk-title', `Handover Log — ${state.date}`));
    const hRight = el('div', 'sp-print-desk-meta');
    hRight.appendChild(el('div', '', `Outgoing: ${state.outgoing || '_____________'}`));
    hRight.appendChild(el('div', '', `Incoming: ${state.incoming || '_____________'}`));
    hdr.appendChild(hLeft);
    hdr.appendChild(hRight);
    wrap.appendChild(hdr);

    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Shift Checklist (${state.checklist.filter((c) => c.done).length}/${state.checklist.length} done)`));
    wrap.appendChild(buildPrintTable(
      ['Done', 'Task'],
      state.checklist.map((c) => [c.done ? '[X]' : '[ ]', c.text])
    ));

    wrap.appendChild(el('h2', 'sp-print-desk-h2', `Handover Notes (${state.notes.length})`));
    if (state.notes.length) {
      wrap.appendChild(buildPrintTable(
        ['Time', 'Tag', 'Note'],
        state.notes.map((n) => [n.time || '', n.tag || 'Info', n.text || ''])
      ));
    } else {
      wrap.appendChild(el('p', 'sp-print-desk-empty', 'No handover notes logged for this shift.'));
    }

    const signRow = el('div', 'sp-print-desk-sign');
    signRow.appendChild(el('div', '', 'Outgoing Signature: ______________________'));
    signRow.appendChild(el('div', '', 'Incoming Signature: ______________________'));
    wrap.appendChild(signRow);

    root.appendChild(wrap);
    triggerSafePrint('sp-print-mode-desk');
  }

  function printPromoFlyer(promo, calc) {
    const root = getPrintRoot();
    const poster = el('div', 'sp-print-promo-flyer');

    const top = el('div', 'sp-print-promo-top');
    top.appendChild(el('div', 'sp-print-promo-kicker', 'Direct Booking Offer'));
    top.appendChild(el('h1', 'sp-print-promo-headline', `Save ${promo.discount}% When You Book Direct`));
    top.appendChild(el('p', 'sp-print-promo-sub', promo.roomLabel || 'Private Rooms & Dorm Beds'));
    poster.appendChild(top);

    const priceBox = el('div', 'sp-print-promo-price-box');
    priceBox.appendChild(el('div', 'sp-print-promo-was', `Typical OTA Rate: ${promo.currency}${calc.otaRate.toFixed(0)} / night`));
    priceBox.appendChild(el('div', 'sp-print-promo-now', `${promo.currency}${calc.directRate.toFixed(0)} / night`));
    priceBox.appendChild(el('div', 'sp-print-promo-code', `Use Code: ${promo.code || 'DIRECT'}`));
    priceBox.appendChild(el('div', 'sp-print-promo-terms', `Minimum stay: ${promo.minStay} night${Number(promo.minStay) === 1 ? '' : 's'} · Best rate guaranteed`));
    poster.appendChild(priceBox);

    const perks = el('div', 'sp-print-promo-perks');
    ['Skip third-party booking fees', 'Direct support from our front desk', 'Flexible extension options when available'].forEach((p) => {
      perks.appendChild(el('div', 'sp-print-promo-perk', `✓  ${p}`));
    });
    poster.appendChild(perks);

    poster.appendChild(el('div', 'sp-print-welcome-foot', `Ask at reception or message us directly with code ${promo.code || 'DIRECT'}`));
    root.appendChild(poster);
    triggerSafePrint('sp-print-mode-welcome');
  }

  // ---- Tab Renderers ----
  function renderDeskDailyTab(container, tabState) {
    container.textContent = '';
    const token = getAuthToken();

    const controls = el('div', 'sp-desk-toolbar');
    const dateInput = makeDeskInput('date', tabState.date || getTodayIsoLocal());
    dateInput.className = 'sp-desk-input sp-desk-input--compact';
    dateInput.setAttribute('aria-label', 'Daily sheet date');

    const propSelect = document.createElement('select');
    propSelect.className = 'sp-desk-select';
    propSelect.setAttribute('aria-label', 'Filter by property');
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'All Properties';
    propSelect.appendChild(allOpt);

    const refreshBtn = el('button', 'sp-id-btn', 'Refresh');
    refreshBtn.type = 'button';
    const printBtn = el('button', 'sp-desk-btn-primary', 'Print Daily Sheet');
    printBtn.type = 'button';
    printBtn.disabled = true;

    controls.appendChild(dateInput);
    controls.appendChild(propSelect);
    controls.appendChild(refreshBtn);
    controls.appendChild(printBtn);
    container.appendChild(controls);

    const body = el('div', 'sp-desk-daily-body');
    container.appendChild(body);

    if (!token) {
      const box = el('div', 'sp-desk-empty-card');
      box.appendChild(el('div', 'sp-desk-empty-title', 'Sign in to load your live daily arrivals & housekeeping sheet'));
      box.appendChild(el('p', 'sp-desk-empty-sub', 'Your arrivals, departures, room statuses, and open tasks pull live from your Supabase account. You can still use the Welcome Card, Shift Handover, and Rate & Promo tabs anytime.'));
      const signInBtn = el('button', 'sp-desk-btn-primary', 'Go to Sign In');
      signInBtn.type = 'button';
      signInBtn.addEventListener('click', () => {
        const bd = document.querySelector('.sp-desk-backdrop');
        if (bd) bd.remove();
        window.location.hash = '#/login';
      });
      box.appendChild(signInBtn);
      body.appendChild(box);
      return;
    }

    const renderSheetData = (sheet) => {
      tabState.lastSheet = sheet;
      printBtn.disabled = false;

      // Sync property dropdown options cleanly
      const prevVal = sheet.propertyFilter || '';
      propSelect.textContent = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = `All Properties (${sheet.properties.length})`;
      propSelect.appendChild(defOpt);
      sheet.properties.forEach((p) => {
        const o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.name;
        if (p.id === prevVal) o.selected = true;
        propSelect.appendChild(o);
      });

      body.textContent = '';

      const kpis = el('div', 'sp-desk-kpi-grid');
      [
        ['Arrivals', sheet.counts.arrivals, 'teal'],
        ['Departures', sheet.counts.departures, 'navy'],
        ['In-House', sheet.counts.inHouse, 'slate'],
        ['Turnovers / Dirty', sheet.counts.dirtyOrCleaningRooms, sheet.counts.dirtyOrCleaningRooms > 0 ? 'amber' : 'teal'],
        ['Tasks & Maint', sheet.counts.openTasks + sheet.counts.openMaintenance, 'slate'],
      ].forEach(([lbl, val, tone]) => {
        const c = el('div', `sp-desk-kpi sp-desk-kpi--${tone}`);
        c.appendChild(el('div', 'sp-desk-kpi-val', val));
        c.appendChild(el('div', 'sp-desk-kpi-lbl', lbl));
        kpis.appendChild(c);
      });
      body.appendChild(kpis);

      const addSectionTable = (titleText, count, columns, rows, emptyText) => {
        const sec = el('div', 'sp-desk-section');
        const st = el('div', 'sp-desk-section-head');
        st.appendChild(el('span', 'sp-desk-section-title', titleText));
        st.appendChild(el('span', 'sp-desk-section-count', `${count}`));
        sec.appendChild(st);
        if (!rows.length) {
          sec.appendChild(el('div', 'sp-desk-section-empty', emptyText));
        } else {
          const wrap = el('div', 'sp-desk-table-wrap');
          const tbl = el('table', 'sp-desk-table');
          const thead = document.createElement('thead');
          const hr = document.createElement('tr');
          columns.forEach((col) => hr.appendChild(el('th', '', col)));
          thead.appendChild(hr);
          tbl.appendChild(thead);
          const tbody = document.createElement('tbody');
          rows.forEach((cells) => {
            const tr = document.createElement('tr');
            cells.forEach((cell) => {
              const td = document.createElement('td');
              if (cell instanceof Node) td.appendChild(cell);
              else td.textContent = String(cell);
              tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });
          tbl.appendChild(tbody);
          wrap.appendChild(tbl);
          sec.appendChild(wrap);
        }
        body.appendChild(sec);
      };

      const makeGuestCell = (r) => {
        const d = el('div');
        d.appendChild(el('div', 'sp-desk-cell-main', r.guestName));
        const sub = [r.guestPhone, r.reference, r.source].filter(Boolean).join(' · ');
        if (sub) d.appendChild(el('div', 'sp-desk-cell-sub', sub));
        return d;
      };

      const makeCheckStrip = (labels) => {
        const s = el('div', 'sp-desk-checkstrip');
        labels.forEach((lbl) => {
          const l = el('label', 'sp-desk-mini-check');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          l.appendChild(cb);
          l.appendChild(document.createTextNode(lbl));
          s.appendChild(l);
        });
        return s;
      };

      addSectionTable(
        "Today's Arrivals",
        sheet.arrivals.length,
        ['Guest', 'Room / Bed', 'Nights', 'Balance', 'Desk Checks'],
        sheet.arrivals.map((r) => [
          makeGuestCell(r),
          r.bedLabel ? `${r.roomLabel} · ${r.bedLabel}` : r.roomLabel,
          String(r.nights),
          r.balanceDue > 0 ? formatDeskCurrency(r.balanceDue, r.currency) : 'Paid',
          makeCheckStrip([r.idRecorded ? 'ID ok' : 'ID', 'Key', 'Paid']),
        ]),
        'No arrivals scheduled for this date.'
      );

      addSectionTable(
        "Today's Departures",
        sheet.departures.length,
        ['Guest', 'Room / Bed', 'Balance', 'Checks'],
        sheet.departures.map((r) => [
          makeGuestCell(r),
          r.bedLabel ? `${r.roomLabel} · ${r.bedLabel}` : r.roomLabel,
          r.balanceDue > 0 ? formatDeskCurrency(r.balanceDue, r.currency) : 'Settled',
          makeCheckStrip(['Key', 'Checked']),
        ]),
        'No departures scheduled for this date.'
      );

      addSectionTable(
        'Housekeeping Board',
        sheet.housekeepingRooms.length,
        ['Room', 'Status', 'Turnover Tag'],
        sheet.housekeepingRooms.map((r) => {
          const tag = el('span', `sp-desk-tag sp-desk-tag--${r.priorityScore >= 4 ? 'urgent' : r.priorityScore === 3 ? 'warn' : r.priorityScore === 2 ? 'info' : 'ok'}`, r.turnTag);
          return [r.label, r.status.replace(/_/g, ' '), tag];
        }),
        'No rooms configured yet for this property.'
      );

      const openCombined = [
        ...sheet.tasks.map((t) => [el('span', 'sp-desk-tag sp-desk-tag--info', 'Task'), t.roomLabel || 'General', t.title, t.priority]),
        ...sheet.maintenance.map((m) => [el('span', 'sp-desk-tag sp-desk-tag--urgent', 'Maint'), m.roomLabel || 'General', m.title, m.priority]),
      ];
      addSectionTable(
        'Open Tasks & Maintenance',
        openCombined.length,
        ['Type', 'Area', 'Details', 'Priority'],
        openCombined,
        'All clear — no open tasks or maintenance requests.'
      );
    };

    const loadSheet = async () => {
      tabState.date = dateInput.value || getTodayIsoLocal();
      tabState.propertyId = propSelect.value || '';
      printBtn.disabled = true;
      body.textContent = '';
      body.appendChild(el('div', 'sp-desk-loading', 'Loading live front-desk sheet from Supabase…'));
      try {
        const qs = new URLSearchParams({ date: tabState.date });
        if (tabState.propertyId) qs.set('propertyId', tabState.propertyId);
        const res = await fetch(`/api/desk/daily-sheet?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load daily sheet.');
        renderSheetData(data);
      } catch (err) {
        body.textContent = '';
        const errBox = el('div', 'sp-desk-empty-card');
        errBox.appendChild(el('div', 'sp-desk-empty-title', 'Could not load daily sheet'));
        errBox.appendChild(el('p', 'sp-desk-empty-sub', err instanceof Error ? err.message : 'Please try again.'));
        body.appendChild(errBox);
      }
    };

    dateInput.addEventListener('change', loadSheet);
    propSelect.addEventListener('change', loadSheet);
    refreshBtn.addEventListener('click', loadSheet);
    printBtn.addEventListener('click', () => printDailySheet(tabState.lastSheet));

    loadSheet();
  }

  function renderDeskWelcomeTab(container) {
    container.textContent = '';
    const saved = readJsonStorage(DESK_WELCOME_KEY, {
      propertyName: 'Harborlight Hostel & Suites',
      wifiName: '',
      wifiPass: '',
      checkIn: '3:00 PM',
      checkOut: '11:00 AM',
      breakfast: 'Complimentary coffee & tea 7:30 AM – 10:00 AM',
      deskPhone: '',
      rules: 'Quiet hours: 10:00 PM – 7:00 AM. No smoking indoors. Please label food in the guest kitchen.',
      tips: 'Best bakery is 2 blocks east. Airport bus leaves every 20 min from Main Square.',
    });

    const layout = el('div', 'sp-desk-split');
    const form = el('div', 'sp-desk-form');
    const previewWrap = el('div', 'sp-desk-preview-col');

    const fName = makeDeskInput('text', saved.propertyName, 'Property name');
    const fWifi = makeDeskInput('text', saved.wifiName, 'e.g. Harborlight_Guest');
    const fPass = makeDeskInput('text', saved.wifiPass, 'Wi-Fi password');
    const fIn = makeDeskInput('text', saved.checkIn, '3:00 PM');
    const fOut = makeDeskInput('text', saved.checkOut, '11:00 AM');
    const fBreakfast = makeDeskInput('text', saved.breakfast, 'Hours or notes');
    const fPhone = makeDeskInput('text', saved.deskPhone, '+1 555-0100');
    const fRules = makeDeskTextarea(saved.rules, 'Quiet hours, smoking, kitchen, lockers…', 3);
    const fTips = makeDeskTextarea(saved.tips, 'Transit, food, late-night spots…', 2);

    const row1 = el('div', 'sp-desk-form-row');
    row1.appendChild(makeDeskField('Wi-Fi Network', fWifi));
    row1.appendChild(makeDeskField('Wi-Fi Password', fPass));
    const row2 = el('div', 'sp-desk-form-row');
    row2.appendChild(makeDeskField('Check-In Time', fIn));
    row2.appendChild(makeDeskField('Check-Out Time', fOut));
    const row3 = el('div', 'sp-desk-form-row');
    row3.appendChild(makeDeskField('Breakfast / Coffee', fBreakfast));
    row3.appendChild(makeDeskField('Desk / Urgent Phone', fPhone));

    form.appendChild(makeDeskField('Property Name', fName));
    form.appendChild(row1);
    form.appendChild(row2);
    form.appendChild(row3);
    form.appendChild(makeDeskField('Quiet Hours & House Rules', fRules));
    form.appendChild(makeDeskField('Local Tips', fTips));

    const preview = el('div', 'sp-welcome-preview');
    const btnRow = el('div', 'sp-desk-action-row');
    const printBtn = el('button', 'sp-desk-btn-primary', 'Print Card');
    printBtn.type = 'button';
    const pngBtn = el('button', 'sp-id-btn', 'Download PNG');
    pngBtn.type = 'button';
    const copyBtn = el('button', 'sp-id-btn', 'Copy Text');
    copyBtn.type = 'button';
    btnRow.appendChild(printBtn);
    btnRow.appendChild(pngBtn);
    btnRow.appendChild(copyBtn);

    previewWrap.appendChild(preview);
    previewWrap.appendChild(btnRow);

    const getCurrent = () => ({
      propertyName: fName.value.trim(),
      wifiName: fWifi.value.trim(),
      wifiPass: fPass.value.trim(),
      checkIn: fIn.value.trim(),
      checkOut: fOut.value.trim(),
      breakfast: fBreakfast.value.trim(),
      deskPhone: fPhone.value.trim(),
      rules: fRules.value.trim(),
      tips: fTips.value.trim(),
    });

    const updatePreview = () => {
      const data = getCurrent();
      writeJsonStorage(DESK_WELCOME_KEY, data);
      preview.textContent = '';

      const head = el('div', 'sp-welcome-head');
      head.appendChild(el('div', 'sp-welcome-kicker', 'WELCOME TO'));
      head.appendChild(el('div', 'sp-welcome-name', data.propertyName || 'Your Property'));
      preview.appendChild(head);

      const grid = el('div', 'sp-welcome-grid');
      const addTile = (lbl, lines) => {
        const tile = el('div', 'sp-welcome-tile');
        tile.appendChild(el('div', 'sp-welcome-tile-lbl', lbl));
        lines.forEach((ln) => tile.appendChild(el('div', 'sp-welcome-tile-val', ln)));
        grid.appendChild(tile);
      };
      addTile('Wi-Fi Access', [data.wifiName || 'Ask reception', data.wifiPass ? `Pass: ${data.wifiPass}` : 'Pass: —']);
      addTile('Check-In / Out', [`In: ${data.checkIn || '3:00 PM'}`, `Out: ${data.checkOut || '11:00 AM'}`]);
      addTile('Breakfast / Coffee', [data.breakfast || 'Ask front desk']);
      addTile('Front Desk', [data.deskPhone || 'At reception']);
      preview.appendChild(grid);

      if (data.rules) {
        const r = el('div', 'sp-welcome-block');
        r.appendChild(el('div', 'sp-welcome-tile-lbl', 'House Rules'));
        r.appendChild(el('div', 'sp-welcome-copy', data.rules));
        preview.appendChild(r);
      }
      if (data.tips) {
        const t = el('div', 'sp-welcome-block');
        t.appendChild(el('div', 'sp-welcome-tile-lbl', 'Local Tips'));
        t.appendChild(el('div', 'sp-welcome-copy', data.tips));
        preview.appendChild(t);
      }
    };

    [fName, fWifi, fPass, fIn, fOut, fBreakfast, fPhone, fRules, fTips].forEach((inp) => {
      inp.addEventListener('input', updatePreview);
    });

    printBtn.addEventListener('click', () => printWelcomeCard(getCurrent()));
    pngBtn.addEventListener('click', () => downloadWelcomeCardPng(getCurrent()));
    copyBtn.addEventListener('click', () => {
      const d = getCurrent();
      const lines = [
        `Welcome to ${d.propertyName || 'our property'}!`,
        `Wi-Fi: ${d.wifiName || 'Ask reception'}${d.wifiPass ? ` | Password: ${d.wifiPass}` : ''}`,
        `Check-in: ${d.checkIn || '3:00 PM'} | Check-out: ${d.checkOut || '11:00 AM'}`,
        d.breakfast ? `Breakfast/Coffee: ${d.breakfast}` : '',
        d.deskPhone ? `Front desk / urgent: ${d.deskPhone}` : '',
        d.rules ? `House rules: ${d.rules}` : '',
        d.tips ? `Local tips: ${d.tips}` : '',
      ].filter(Boolean).join('\n');
      copyDeskText(lines, 'Welcome message copied for WhatsApp or email.');
    });

    updatePreview();
    layout.appendChild(form);
    layout.appendChild(previewWrap);
    container.appendChild(layout);
  }

  function renderDeskHandoverTab(container) {
    container.textContent = '';
    const defaultChecklist = [
      { id: 'c1', text: 'Count cash drawer & verify receipts', done: false },
      { id: 'c2', text: 'Check unread OTA / WhatsApp guest messages', done: false },
      { id: 'c3', text: 'Confirm late arrivals & send lockbox/door code', done: false },
      { id: 'c4', text: 'Verify dirty & turnover room statuses with housekeeping', done: false },
      { id: 'c5', text: 'Restock towels, soap & fresh linens', done: false },
      { id: 'c6', text: 'Quick check of dorm lockers & common kitchen', done: false },
      { id: 'c7', text: 'Secure front entry & check hallway lights', done: false },
    ];
    const saved = readJsonStorage(DESK_HANDOVER_KEY, {
      shift: 'Afternoon',
      date: getTodayIsoLocal(),
      outgoing: '',
      incoming: '',
      notes: [],
      checklist: defaultChecklist,
    });
    if (!Array.isArray(saved.notes)) saved.notes = [];
    if (!Array.isArray(saved.checklist) || !saved.checklist.length) saved.checklist = defaultChecklist.map((x) => ({ ...x }));

    const persist = () => writeJsonStorage(DESK_HANDOVER_KEY, saved);

    const toolbar = el('div', 'sp-desk-toolbar');
    const shiftSel = document.createElement('select');
    shiftSel.className = 'sp-desk-select';
    ['Morning', 'Afternoon', 'Night'].forEach((s) => {
      const o = document.createElement('option');
      o.value = s;
      o.textContent = `${s} Shift`;
      if (saved.shift === s) o.selected = true;
      shiftSel.appendChild(o);
    });
    const dateInp = makeDeskInput('date', saved.date || getTodayIsoLocal());
    dateInp.className = 'sp-desk-input sp-desk-input--compact';
    const outInp = makeDeskInput('text', saved.outgoing, 'Outgoing staff');
    outInp.className = 'sp-desk-input sp-desk-input--compact';
    const inInp = makeDeskInput('text', saved.incoming, 'Incoming staff');
    inInp.className = 'sp-desk-input sp-desk-input--compact';

    const copyBtn = el('button', 'sp-id-btn', 'Copy Summary');
    copyBtn.type = 'button';
    const printBtn = el('button', 'sp-desk-btn-primary', 'Print Shift Sheet');
    printBtn.type = 'button';

    toolbar.appendChild(shiftSel);
    toolbar.appendChild(dateInp);
    toolbar.appendChild(outInp);
    toolbar.appendChild(inInp);
    toolbar.appendChild(copyBtn);
    toolbar.appendChild(printBtn);
    container.appendChild(toolbar);

    const layout = el('div', 'sp-desk-split');

    // Left: Handover Notes
    const notesCol = el('div', 'sp-desk-panel');
    notesCol.appendChild(el('div', 'sp-desk-section-title', 'Timestamped Shift Notes'));

    const noteComposer = el('div', 'sp-desk-composer');
    const tagSel = document.createElement('select');
    tagSel.className = 'sp-desk-select sp-desk-select--tag';
    ['Info', 'Guest', 'Housekeeping', 'Urgent'].forEach((t) => {
      const o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      tagSel.appendChild(o);
    });
    const noteInp = makeDeskInput('text', '', 'e.g. Room 4B guest arrives at 11:30 PM, paid cash...');
    const addNoteBtn = el('button', 'sp-desk-btn-primary', 'Add');
    addNoteBtn.type = 'button';
    noteComposer.appendChild(tagSel);
    noteComposer.appendChild(noteInp);
    noteComposer.appendChild(addNoteBtn);
    notesCol.appendChild(noteComposer);

    const notesList = el('div', 'sp-desk-notes-list');
    notesCol.appendChild(notesList);

    const renderNotes = () => {
      notesList.textContent = '';
      if (!saved.notes.length) {
        notesList.appendChild(el('div', 'sp-desk-section-empty', 'No shift notes yet. Add late arrivals, lost & found, or VIP notes above.'));
        return;
      }
      saved.notes.forEach((n, idx) => {
        const row = el('div', 'sp-desk-note-item');
        const meta = el('div', 'sp-desk-note-meta');
        const tone = n.tag === 'Urgent' ? 'urgent' : n.tag === 'Housekeeping' ? 'warn' : n.tag === 'Guest' ? 'ok' : 'info';
        meta.appendChild(el('span', `sp-desk-tag sp-desk-tag--${tone}`, n.tag || 'Info'));
        meta.appendChild(el('span', 'sp-desk-note-time', n.time || ''));
        const del = el('button', 'sp-desk-del-btn', '×');
        del.type = 'button';
        del.setAttribute('aria-label', 'Delete note');
        del.addEventListener('click', () => {
          saved.notes.splice(idx, 1);
          persist();
          renderNotes();
        });
        meta.appendChild(del);
        row.appendChild(meta);
        row.appendChild(el('div', 'sp-desk-note-text', n.text));
        notesList.appendChild(row);
      });
    };

    const addNote = () => {
      const txt = noteInp.value.trim();
      if (!txt) return;
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      saved.notes.unshift({ id: `n_${Date.now()}`, tag: tagSel.value, time: timeStr, text: txt });
      noteInp.value = '';
      persist();
      renderNotes();
    };
    addNoteBtn.addEventListener('click', addNote);
    noteInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addNote();
      }
    });

    // Right: Checklist
    const checkCol = el('div', 'sp-desk-panel');
    const checkHead = el('div', 'sp-desk-section-head');
    const checkCountEl = el('span', 'sp-desk-section-count', '');
    checkHead.appendChild(el('span', 'sp-desk-section-title', 'Shift Checklist'));
    const resetChecksBtn = el('button', 'sp-desk-link-btn', 'Reset checks');
    resetChecksBtn.type = 'button';
    const checkHeadRight = el('div', 'sp-desk-inline-gap');
    checkHeadRight.appendChild(checkCountEl);
    checkHeadRight.appendChild(resetChecksBtn);
    checkHead.appendChild(checkHeadRight);
    checkCol.appendChild(checkHead);

    const taskComposer = el('div', 'sp-desk-composer');
    const taskInp = makeDeskInput('text', '', 'Add custom shift task…');
    const addTaskBtn = el('button', 'sp-id-btn', 'Add Task');
    addTaskBtn.type = 'button';
    taskComposer.appendChild(taskInp);
    taskComposer.appendChild(addTaskBtn);
    checkCol.appendChild(taskComposer);

    const checkList = el('div', 'sp-desk-checklist');
    checkCol.appendChild(checkList);

    const renderChecklist = () => {
      checkList.textContent = '';
      const doneCount = saved.checklist.filter((c) => c.done).length;
      checkCountEl.textContent = `${doneCount}/${saved.checklist.length}`;
      saved.checklist.forEach((item, idx) => {
        const row = el('div', `sp-desk-check-item${item.done ? ' is-done' : ''}`);
        const lbl = el('label', 'sp-desk-check-lbl');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(item.done);
        cb.addEventListener('change', () => {
          item.done = cb.checked;
          persist();
          renderChecklist();
        });
        lbl.appendChild(cb);
        lbl.appendChild(el('span', '', item.text));
        const del = el('button', 'sp-desk-del-btn', '×');
        del.type = 'button';
        del.setAttribute('aria-label', 'Remove task');
        del.addEventListener('click', () => {
          saved.checklist.splice(idx, 1);
          persist();
          renderChecklist();
        });
        row.appendChild(lbl);
        row.appendChild(del);
        checkList.appendChild(row);
      });
    };

    const addTask = () => {
      const txt = taskInp.value.trim();
      if (!txt) return;
      saved.checklist.push({ id: `t_${Date.now()}`, text: txt, done: false });
      taskInp.value = '';
      persist();
      renderChecklist();
    };
    addTaskBtn.addEventListener('click', addTask);
    taskInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addTask();
      }
    });
    resetChecksBtn.addEventListener('click', () => {
      saved.checklist.forEach((c) => { c.done = false; });
      persist();
      renderChecklist();
    });

    [
      [shiftSel, 'shift'],
      [dateInp, 'date'],
      [outInp, 'outgoing'],
      [inInp, 'incoming'],
    ].forEach(([node, key]) => {
      node.addEventListener('input', () => {
        saved[key] = node.value;
        persist();
      });
      node.addEventListener('change', () => {
        saved[key] = node.value;
        persist();
      });
    });

    printBtn.addEventListener('click', () => printShiftSheet(saved));
    copyBtn.addEventListener('click', () => {
      const lines = [
        `StayPilot ${saved.shift} Shift Handover (${saved.date})`,
        `Outgoing: ${saved.outgoing || '—'} | Incoming: ${saved.incoming || '—'}`,
        '',
        `Checklist (${saved.checklist.filter((c) => c.done).length}/${saved.checklist.length}):`,
        ...saved.checklist.map((c) => `${c.done ? '[x]' : '[ ]'} ${c.text}`),
        '',
        'Notes:',
        ...(saved.notes.length ? saved.notes.map((n) => `- [${n.tag}] ${n.time}: ${n.text}`) : ['- None']),
      ].join('\n');
      copyDeskText(lines, 'Shift handover summary copied.');
    });

    renderNotes();
    renderChecklist();
    layout.appendChild(notesCol);
    layout.appendChild(checkCol);
    container.appendChild(layout);
  }

  function renderDeskPromoTab(container) {
    container.textContent = '';
    const saved = readJsonStorage(DESK_PROMO_KEY, {
      roomLabel: 'Private Queen Suite / Dorm Bed',
      code: 'DIRECT12',
      currency: '$',
      baseRate: 75,
      occupancy: 62,
      season: 'shoulder',
      discount: 12,
      otaCommission: 18,
      minStay: 2,
    });

    const SEASON_MULT = {
      low: { label: 'Low Season (0.88x)', mult: 0.88 },
      shoulder: { label: 'Shoulder Season (1.00x)', mult: 1.0 },
      peak: { label: 'Peak Season (1.22x)', mult: 1.22 },
      holiday: { label: 'Holiday / Event (1.42x)', mult: 1.42 },
    };

    const layout = el('div', 'sp-desk-split');
    const form = el('div', 'sp-desk-form');
    const resultsCol = el('div', 'sp-desk-preview-col');

    const fRoom = makeDeskInput('text', saved.roomLabel, 'Room or dorm name');
    const fCode = makeDeskInput('text', saved.code, 'DIRECT12');
    const fCurr = makeDeskInput('text', saved.currency || '$', '$');
    const fBase = makeDeskInput('number', saved.baseRate, '75');
    fBase.min = '1';
    const fOcc = makeDeskInput('number', saved.occupancy, '62');
    fOcc.min = '0';
    fOcc.max = '100';
    const fSeason = document.createElement('select');
    fSeason.className = 'sp-desk-select';
    Object.entries(SEASON_MULT).forEach(([k, info]) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = info.label;
      if (saved.season === k) o.selected = true;
      fSeason.appendChild(o);
    });
    const fDisc = makeDeskInput('number', saved.discount, '12');
    fDisc.min = '5';
    fDisc.max = '20';
    const fOta = makeDeskInput('number', saved.otaCommission, '18');
    fOta.min = '15';
    fOta.max = '20';
    const fMinStay = makeDeskInput('number', saved.minStay, '2');
    fMinStay.min = '1';
    fMinStay.max = '14';

    const r1 = el('div', 'sp-desk-form-row');
    r1.appendChild(makeDeskField('Promo Code', fCode));
    r1.appendChild(makeDeskField('Currency Symbol', fCurr));
    const r2 = el('div', 'sp-desk-form-row');
    r2.appendChild(makeDeskField('Base Nightly / Bed Rate', fBase));
    r2.appendChild(makeDeskField('Current Occupancy (%)', fOcc));
    const r3 = el('div', 'sp-desk-form-row');
    r3.appendChild(makeDeskField('Direct Discount (5–20%)', fDisc));
    r3.appendChild(makeDeskField('OTA Commission (15–20%)', fOta));
    const r4 = el('div', 'sp-desk-form-row');
    r4.appendChild(makeDeskField('Season Preset', fSeason));
    r4.appendChild(makeDeskField('Minimum Stay (nights)', fMinStay));

    form.appendChild(makeDeskField('Room / Dorm Label', fRoom));
    form.appendChild(r1);
    form.appendChild(r2);
    form.appendChild(r3);
    form.appendChild(r4);

    const kpiBox = el('div', 'sp-desk-kpi-grid sp-desk-kpi-grid--2x2');
    const copyTabs = el('div', 'sp-desk-copy-box');
    const btnRow = el('div', 'sp-desk-action-row');
    const flyerBtn = el('button', 'sp-desk-btn-primary', 'Print Counter Flyer');
    flyerBtn.type = 'button';
    btnRow.appendChild(flyerBtn);

    resultsCol.appendChild(kpiBox);
    resultsCol.appendChild(copyTabs);
    resultsCol.appendChild(btnRow);

    let lastPromo = saved;
    let lastCalc = { otaRate: 0, directRate: 0, otaNet: 0, directExtra: 0, breakEvenOcc: 0 };

    const updateCalc = () => {
      const promo = {
        roomLabel: fRoom.value.trim() || 'Private Rooms & Dorms',
        code: (fCode.value.trim() || 'DIRECT').toUpperCase(),
        currency: (fCurr.value.trim() || '$').slice(0, 3),
        baseRate: Math.max(1, Number(fBase.value) || 1),
        occupancy: Math.min(100, Math.max(0, Number(fOcc.value) || 0)),
        season: fSeason.value in SEASON_MULT ? fSeason.value : 'shoulder',
        discount: Math.min(20, Math.max(5, Number(fDisc.value) || 12)),
        otaCommission: Math.min(20, Math.max(15, Number(fOta.value) || 18)),
        minStay: Math.min(14, Math.max(1, Number(fMinStay.value) || 1)),
      };
      writeJsonStorage(DESK_PROMO_KEY, promo);
      lastPromo = promo;

      const sMult = SEASON_MULT[promo.season].mult;
      const occMult = promo.occupancy >= 80 ? 1.1 : promo.occupancy <= 35 ? 0.93 : 1.0;
      const seasonalTarget = promo.baseRate * sMult * occMult;
      const otaRate = seasonalTarget / (1 - promo.otaCommission / 100);
      const directRate = Math.max(1, otaRate * (1 - promo.discount / 100));
      const otaNet = otaRate * (1 - promo.otaCommission / 100);
      const directExtra = directRate - otaNet;
      const breakEvenOcc = Math.min(100, (promo.occupancy * seasonalTarget) / directRate);

      lastCalc = { otaRate, directRate, otaNet, directExtra, breakEvenOcc };

      kpiBox.textContent = '';
      [
        ['Recommended Direct', `${promo.currency}${directRate.toFixed(0)} / nt`, 'teal'],
        ['Suggested OTA Rate', `${promo.currency}${otaRate.toFixed(0)} / nt`, 'navy'],
        ['Extra Kept vs OTA', `${directExtra >= 0 ? '+' : ''}${promo.currency}${directExtra.toFixed(2)} / nt`, directExtra >= 0 ? 'teal' : 'amber'],
        ['Break-Even Occ.', `${breakEvenOcc.toFixed(1)}%`, 'slate'],
      ].forEach(([lbl, val, tone]) => {
        const c = el('div', `sp-desk-kpi sp-desk-kpi--${tone}`);
        c.appendChild(el('div', 'sp-desk-kpi-val sp-desk-kpi-val--sm', val));
        c.appendChild(el('div', 'sp-desk-kpi-lbl', lbl));
        kpiBox.appendChild(c);
      });

      const minText = `${promo.minStay}-night${promo.minStay === 1 ? '' : 's'}`;
      const waCopy = `Book direct & save ${promo.discount}% on our ${promo.roomLabel}!\nRate from ${promo.currency}${directRate.toFixed(0)}/night (min ${minText}) vs ${promo.currency}${otaRate.toFixed(0)} on booking apps.\nReply with code ${promo.code} to lock your dates.`;
      const igCopy = `Skip the booking fees. Save ${promo.discount}% when you book direct — ${promo.roomLabel} from ${promo.currency}${directRate.toFixed(0)}/night (min ${minText}). DM us code ${promo.code} #BookDirect #BoutiqueStay #HostelLife`;
      const emCopy = `Subject: Save ${promo.discount}% on your next stay (code ${promo.code})\n\nHi there,\n\nWe'd love to welcome you back! Book your ${promo.roomLabel} directly with us and take ${promo.discount}% off our standard online rate — starting at ${promo.currency}${directRate.toFixed(0)}/night for stays of ${minText} or more.\n\nJust reply to this email with code ${promo.code} and your preferred dates.`;

      copyTabs.textContent = '';
      copyTabs.appendChild(el('div', 'sp-desk-section-title', 'Ready-to-Post Direct Promo Copy'));
      [
        ['WhatsApp', waCopy],
        ['Instagram', igCopy],
        ['Email', emCopy],
      ].forEach(([channel, text]) => {
        const card = el('div', 'sp-desk-copy-card');
        const head = el('div', 'sp-desk-copy-head');
        head.appendChild(el('span', 'sp-desk-copy-lbl', channel));
        const btn = el('button', 'sp-desk-link-btn', 'Copy');
        btn.type = 'button';
        btn.addEventListener('click', () => copyDeskText(text, `${channel} promo copy copied.`));
        head.appendChild(btn);
        card.appendChild(head);
        card.appendChild(el('div', 'sp-desk-copy-text', text));
        copyTabs.appendChild(card);
      });
    };

    [fRoom, fCode, fCurr, fBase, fOcc, fSeason, fDisc, fOta, fMinStay].forEach((inp) => {
      inp.addEventListener('input', updateCalc);
      inp.addEventListener('change', updateCalc);
    });
    flyerBtn.addEventListener('click', () => printPromoFlyer(lastPromo, lastCalc));

    updateCalc();
    layout.appendChild(form);
    layout.appendChild(resultsCol);
    container.appendChild(layout);
  }

  function openDeskKit(initialTab) {
    const existing = document.querySelector('.sp-desk-backdrop');
    if (existing) existing.remove();

    const backdrop = el('div', 'sp-desk-backdrop');
    const drawer = el('div', 'sp-desk-dialog');
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'StayPilot Front-Desk Kit');

    const head = el('div', 'sp-desk-head');
    const hLeft = el('div');
    hLeft.appendChild(el('div', 'sp-desk-kicker', 'StayPilot Front-Desk Kit'));
    hLeft.appendChild(el('div', 'sp-desk-title', 'Daily Operations & Guest Tools'));
    const closeBtn = el('button', 'sp-desk-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close Front-Desk Kit');
    head.appendChild(hLeft);
    head.appendChild(closeBtn);

    const tabs = el('div', 'sp-desk-tabs');
    const body = el('div', 'sp-desk-body');

    const tabDefs = [
      { id: 'daily', label: 'Daily Sheet' },
      { id: 'welcome', label: 'Welcome Card' },
      { id: 'handover', label: 'Shift Handover' },
      { id: 'promo', label: 'Rate & Promo' },
    ];
    const tabState = { date: getTodayIsoLocal(), propertyId: '', lastSheet: null };

    const setActiveTab = (tabId) => {
      tabs.querySelectorAll('button').forEach((b) => {
        const active = b.dataset.tab === tabId;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (tabId === 'welcome') renderDeskWelcomeTab(body);
      else if (tabId === 'handover') renderDeskHandoverTab(body);
      else if (tabId === 'promo') renderDeskPromoTab(body);
      else renderDeskDailyTab(body, tabState);
    };

    tabDefs.forEach((def) => {
      const b = el('button', 'sp-desk-tab', def.label);
      b.type = 'button';
      b.dataset.tab = def.id;
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => setActiveTab(def.id));
      tabs.appendChild(b);
    });

    drawer.appendChild(head);
    drawer.appendChild(tabs);
    drawer.appendChild(body);
    backdrop.appendChild(drawer);
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close();
    });

    const validTab = tabDefs.some((t) => t.id === initialTab) ? initialTab : 'daily';
    setActiveTab(validTab);
  }

  // ---------- Working Forgot / Reset Password Recovery Hub ----------
  const SUPABASE_USERS_DASHBOARD_URL = 'https://supabase.com/dashboard/project/tpvnrvqjuawsmufxxzwk/auth/users';

  function makeRecoveryAlert(kind, text) {
    const box = el('div', `sp-rec-alert sp-rec-alert--${kind}`, text);
    box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    return box;
  }

  function renderRecoveryChangeTab(body) {
    body.textContent = '';
    const token = getAuthToken();
    if (!token) {
      body.appendChild(makeRecoveryAlert('info', 'You are not signed in on this device. To change your password with zero email, sign in first — or switch to Code / Link or Owner Reset.'));
      const goLogin = el('a', 'sp-rec-link-btn', 'Go to Sign In');
      goLogin.href = '#/login';
      body.appendChild(goLogin);
      return;
    }

    const intro = el('p', 'sp-rec-desc', 'Verify your current password to set a new one immediately — no recovery email needed.');
    const curInp = makeDeskInput('password', '', 'Current password');
    curInp.autocomplete = 'current-password';
    const newInp = makeDeskInput('password', '', 'New password (min 8 chars)');
    newInp.autocomplete = 'new-password';
    const confInp = makeDeskInput('password', '', 'Confirm new password');
    confInp.autocomplete = 'new-password';
    const statusBox = el('div');
    const submitBtn = el('button', 'sp-desk-btn-primary sp-rec-full', 'Update Password Now');
    submitBtn.type = 'submit';

    const form = el('form', 'sp-rec-form');
    form.appendChild(intro);
    form.appendChild(makeDeskField('Current Password', curInp));
    form.appendChild(makeDeskField('New Password', newInp));
    form.appendChild(makeDeskField('Confirm New Password', confInp));
    form.appendChild(statusBox);
    form.appendChild(submitBtn);

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      statusBox.textContent = '';
      const cur = curInp.value;
      const np = newInp.value;
      const cp = confInp.value;
      if (!cur) {
        statusBox.appendChild(makeRecoveryAlert('error', 'Please enter your current password.'));
        return;
      }
      if (np.length < 8) {
        statusBox.appendChild(makeRecoveryAlert('error', 'New password must be at least 8 characters.'));
        return;
      }
      if (np !== cp) {
        statusBox.appendChild(makeRecoveryAlert('error', 'New passwords do not match.'));
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Updating password…';
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ currentPassword: cur, newPassword: np }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not update password.');
        if (data.token) {
          try {
            localStorage.setItem('staypilot_token', data.token);
            if (data.refreshToken) localStorage.setItem('staypilot_refresh_token', data.refreshToken);
          } catch {}
        }
        curInp.value = '';
        newInp.value = '';
        confInp.value = '';
        statusBox.appendChild(makeRecoveryAlert('success', data.message || 'Password updated!'));
      } catch (err) {
        statusBox.appendChild(makeRecoveryAlert('error', err instanceof Error ? err.message : 'Update failed.'));
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Update Password Now';
      }
    });

    body.appendChild(form);
  }

  function renderRecoveryCodeTab(body, isResetPage) {
    body.textContent = '';
    const existingToken = isResetPage ? getAuthToken() : '';

    const emailInp = makeDeskInput('email', '', 'you@property.com');
    emailInp.autocomplete = 'email';
    const sendStatus = el('div');

    if (!existingToken) {
      const step1 = el('div', 'sp-rec-step');
      step1.appendChild(el('div', 'sp-rec-step-title', 'Step 1 — Request a recovery code (optional if you already have one)'));
      const sendRow = el('div', 'sp-rec-row');
      const sendBtn = el('button', 'sp-id-btn', 'Send Code');
      sendBtn.type = 'button';
      sendRow.appendChild(emailInp);
      sendRow.appendChild(sendBtn);
      step1.appendChild(sendRow);
      step1.appendChild(sendStatus);
      body.appendChild(step1);

      sendBtn.addEventListener('click', async () => {
        sendStatus.textContent = '';
        const email = emailInp.value.trim();
        if (!email) {
          sendStatus.appendChild(makeRecoveryAlert('error', 'Enter your account email first.'));
          return;
        }
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending…';
        try {
          const res = await fetch('/api/auth/send-recovery', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              redirectTo: `${window.location.origin}${window.location.pathname}`,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Could not send recovery email.');
          sendStatus.appendChild(makeRecoveryAlert('success', data.message || 'Recovery request sent!'));
        } catch (err) {
          sendStatus.appendChild(makeRecoveryAlert('error', err instanceof Error ? err.message : 'Request failed.'));
        } finally {
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send Code';
        }
      });
    } else {
      body.appendChild(makeRecoveryAlert('success', 'Recovery session detected! Choose your new password below.'));
    }

    const form = el('form', 'sp-rec-form sp-rec-step');
    form.appendChild(
      el(
        'div',
        'sp-rec-step-title',
        existingToken ? 'Set your new password' : 'Step 2 — Verify code (or paste recovery link) & set password'
      )
    );

    const codeInp = makeDeskInput('text', '', '6-digit code OR paste full recovery link');
    codeInp.autocomplete = 'one-time-code';
    const newInp = makeDeskInput('password', '', 'New password (min 8 chars)');
    newInp.autocomplete = 'new-password';
    const confInp = makeDeskInput('password', '', 'Confirm new password');
    confInp.autocomplete = 'new-password';
    const statusBox = el('div');
    const resetBtn = el('button', 'sp-desk-btn-primary sp-rec-full', 'Reset Password');
    resetBtn.type = 'submit';

    if (!existingToken) {
      form.appendChild(makeDeskField('6-Digit Code or Recovery Link URL', codeInp));
    }
    form.appendChild(makeDeskField('New Password', newInp));
    form.appendChild(makeDeskField('Confirm New Password', confInp));
    form.appendChild(statusBox);
    form.appendChild(resetBtn);

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      statusBox.textContent = '';
      const np = newInp.value;
      const cp = confInp.value;
      if (np.length < 8) {
        statusBox.appendChild(makeRecoveryAlert('error', 'New password must be at least 8 characters.'));
        return;
      }
      if (np !== cp) {
        statusBox.appendChild(makeRecoveryAlert('error', 'New passwords do not match.'));
        return;
      }
      const codeOrToken = existingToken ? '' : codeInp.value.trim();
      const email = emailInp.value.trim();
      if (!existingToken && !codeOrToken) {
        statusBox.appendChild(makeRecoveryAlert('error', 'Enter the 6-digit code or paste the full recovery link.'));
        return;
      }
      resetBtn.disabled = true;
      resetBtn.textContent = 'Updating password…';
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (existingToken) headers.Authorization = `Bearer ${existingToken}`;
        const res = await fetch('/api/auth/verify-recovery-code', {
          method: 'POST',
          headers,
          body: JSON.stringify({ email, codeOrToken, newPassword: np }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not reset password.');
        if (data.token) {
          try {
            localStorage.setItem('staypilot_token', data.token);
            if (data.refreshToken) localStorage.setItem('staypilot_refresh_token', data.refreshToken);
          } catch {}
        }
        codeInp.value = '';
        newInp.value = '';
        confInp.value = '';
        statusBox.appendChild(makeRecoveryAlert('success', data.message || 'Password updated!'));
        const loginLink = el('a', 'sp-rec-link-btn', 'Continue to Sign In');
        loginLink.href = '#/login';
        statusBox.appendChild(loginLink);
      } catch (err) {
        statusBox.appendChild(makeRecoveryAlert('error', err instanceof Error ? err.message : 'Reset failed.'));
      } finally {
        resetBtn.disabled = false;
        resetBtn.textContent = 'Reset Password';
      }
    });

    body.appendChild(form);
  }

  function renderRecoveryOwnerTab(body) {
    body.textContent = '';
    const intro = el(
      'p',
      'sp-rec-desc',
      'Only Email + Password sign-in is enabled on your Supabase project right now (no SMS, Google, or Passkeys yet). If you are signed out and email delivery is blocked or rate-limited, you cannot safely reset a password from the browser without proving identity.'
    );
    body.appendChild(intro);

    const card = el('div', 'sp-rec-owner-box');
    card.appendChild(el('div', 'sp-rec-step-title', 'Fastest Email-Free Reset (Project Owner)'));
    const steps = el('ol', 'sp-rec-ol');
    [
      'Open your Supabase Auth Users dashboard below.',
      'Find your account email and click the menu (•••).',
      'Choose "Send password recovery" or delete the test user so you can sign up again cleanly.',
      'Tip: To avoid email limits completely, enable Phone/SMS (Twilio) or Google Sign-In in Supabase → Authentication → Providers, or configure custom SMTP.',
    ].forEach((txt) => steps.appendChild(el('li', '', txt)));
    card.appendChild(steps);

    const openLink = el('a', 'sp-desk-btn-primary sp-rec-full sp-rec-anchor', 'Open Supabase Auth Users');
    openLink.href = SUPABASE_USERS_DASHBOARD_URL;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    card.appendChild(openLink);

    const copyBtn = el('button', 'sp-id-btn sp-rec-full', 'Copy Dashboard Link');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => copyDeskText(SUPABASE_USERS_DASHBOARD_URL, 'Supabase Users URL copied.'));
    card.appendChild(copyBtn);

    body.appendChild(card);
  }

  function enhanceRecoveryScreens() {
    const hash = (window.location.hash || '').toLowerCase();
    const isForgot = hash.startsWith('#/forgot-password');
    const isReset = hash.startsWith('#/reset-password');
    if (!isForgot && !isReset) return;

    const form = document.querySelector('#root form');
    if (!form || !form.parentElement) return;
    if (form.parentElement.querySelector('[data-sp-recovery-panel="1"]')) return;

    // Hide the broken built-in form without mutating React's managed DOM tree
    form.style.display = 'none';

    const panel = el('div', 'sp-rec-panel');
    panel.dataset.spInjected = '1';
    panel.dataset.spRecoveryPanel = '1';

    if (isReset) {
      panel.appendChild(el('div', 'sp-rec-head', 'Set a New Password'));
      const body = el('div', 'sp-rec-body');
      renderRecoveryCodeTab(body, true);
      panel.appendChild(body);
    } else {
      const tabs = el('div', 'sp-rec-tabs');
      const body = el('div', 'sp-rec-body');
      const hasSession = Boolean(getAuthToken());

      const tabDefs = [
        { id: 'change', label: 'Change Now' },
        { id: 'code', label: 'Code / Link' },
        { id: 'owner', label: 'Owner Reset' },
      ];

      const setTab = (id) => {
        tabs.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.tab === id);
        });
        if (id === 'change') renderRecoveryChangeTab(body);
        else if (id === 'owner') renderRecoveryOwnerTab(body);
        else renderRecoveryCodeTab(body, false);
      };

      tabDefs.forEach((def) => {
        const b = el('button', 'sp-rec-tab', def.label);
        b.type = 'button';
        b.dataset.tab = def.id;
        b.addEventListener('click', () => setTab(def.id));
        tabs.appendChild(b);
      });

      panel.appendChild(tabs);
      panel.appendChild(body);
      setTab(hasSession ? 'change' : 'owner');
    }

    const foot = el('div', 'sp-rec-foot');
    const backLogin = el('a', 'sp-rec-back', '← Back to Sign In');
    backLogin.href = '#/login';
    foot.appendChild(backLogin);
    panel.appendChild(foot);

    form.parentElement.appendChild(panel);
  }

  function enhanceAuthHomeButton() {
    const hash = (window.location.hash || '').toLowerCase();
    const isAuth =
      hash.startsWith('#/login') ||
      hash.startsWith('#/signup') ||
      hash.startsWith('#/forgot-password') ||
      hash.startsWith('#/reset-password');
    const existing = document.querySelector('[data-sp-back-home="1"]');
    if (!isAuth) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const btn = document.createElement('a');
    btn.href = '#/';
    btn.className = 'sp-back-home-btn';
    btn.dataset.spInjected = '1';
    btn.dataset.spBackHome = '1';
    btn.textContent = '← Back to Home';
    document.body.appendChild(btn);
  }

  window.__spDeskKit = openDeskKit;
  window.__spDemoPreview = openDemoPreview;
  window.__spCommandPalette = openCommandPalette;
  window.__spOfflineSync = () => syncOfflineCheckIns(true);

  function init() {
    ensureBars();
    ensureAppAurora();
    bindModalDismiss();
    bindBillingPlanSwitchSync();
    bindCommandPaletteShortcut();
    updateOfflineBanner();
    window.addEventListener('online', () => {
      updateOfflineBanner();
      syncOfflineCheckIns(false);
    });
    window.addEventListener('offline', () => {
      updateOfflineBanner();
    });
    if (navigator.onLine && readOfflineQueue().length > 0) {
      setTimeout(() => syncOfflineCheckIns(false), 1800);
    }
    runScan();
    injectStripeButtonsOnBaseCards();

    // Visually sync the base React pricing cards (Starter / Professional / Enterprise)
    // so the selected plan physically shows as Active Plan after Stripe checkout.
    function syncBasePlanCards(activeKey) {
      if (!activeKey || !STRIPE_PLANS_META[activeKey]) return;
      const allDivs = document.querySelectorAll('div');
      for (const grid of allDivs) {
        if (!grid.children || grid.children.length < 3 || grid.children.length > 6) continue;
        if (!isBasePricingGrid(grid)) continue;
        for (const card of Array.from(grid.children)) {
          const tier = classifyPricingCard(card);
          if (!tier) continue;
          const meta = STRIPE_PLANS_META[tier];
          const isThisActive = tier === activeKey;

          // Update primary React CTA button inside the card
          const buttons = card.querySelectorAll('button');
          for (const btn of buttons) {
            if (btn.dataset && btn.dataset.spStripePlanBtn) continue;
            const txt = (btn.innerText || btn.textContent || '').trim();
            if (/^(active plan|current plan|switch to|upgrade to|choose|select|downgrade to)/i.test(txt)) {
              btn.textContent = isThisActive ? 'Active Plan ✓' : `Switch to ${meta.name}`;
              btn.disabled = isThisActive;
            }
          }

          // Update "Current Plan" / "Active Plan" pill badges inside the card
          const badges = card.querySelectorAll('span, div');
          for (const el of badges) {
            if (el.children && el.children.length > 0) continue;
            const t = (el.innerText || el.textContent || '').trim();
            if (/^(current plan|active plan)$/i.test(t) && !isThisActive) {
              el.textContent = '';
              el.style.display = 'none';
            }
          }

          // Highlight active card border
          card.style.outline = isThisActive ? '2px solid #635bff' : '';
          card.style.outlineOffset = isThisActive ? '2px' : '';
        }
      }

      // Replace any stale plan badge text in sidebar "CURRENT PLAN" box
      if (activeKey && STRIPE_PLANS_META[activeKey]) {
        const activeName = STRIPE_PLANS_META[activeKey].name;
        const nodes = document.querySelectorAll('span, div, p, a, button, strong');
        for (const el of nodes) {
          if (el.children && el.children.length > 0) continue;
          if (el.closest && el.closest('[data-sp-injected], #sp-stripe-backdrop')) continue;
          const t = (el.innerText || el.textContent || '').trim();
          if (/^current plan$/i.test(t) && el.parentElement) {
            const pillCandidates = el.parentElement.querySelectorAll('span, div');
            for (const p of pillCandidates) {
              if (p === el || (p.children && p.children.length > 0)) continue;
              const pt = (p.innerText || p.textContent || '').trim();
              if (/^(starter|professional|enterprise|chain scale|global sovereign)(\s+plan)?$/i.test(pt)) {
                p.textContent = activeName;
              }
            }
          }
          if (/^starter(\s+plan)?$/i.test(t) && !el.closest('[data-sp-plan-key="starter"]')) {
            el.textContent = /plan$/i.test(t) ? `${activeName} Plan` : activeName;
          }
          if (/^upgrade to pro$/i.test(t)) {
            el.textContent = activeKey === 'sovereign' ? 'Global Sovereign ✓' : 'Manage Plan';
          }
        }
      }
    }

    // Keep sidebar "CURRENT PLAN" badge synced on every page/route change
    const syncSidebarPlanBadge = () => {
      try {
        const saved = localStorage.getItem('sp_active_plan');
        if (saved && saved !== 'starter' && STRIPE_PLANS_META[saved]) {
          syncBasePlanCards(saved);
        }
      } catch {}
    };
    setInterval(syncSidebarPlanBadge, 1500);

    // Activate plan & show confirmation when returning from Stripe Payment Links
    (function handleStripeRedirectReturn() {
      try {
        const params = new URLSearchParams(window.location.search);
        const status = params.get('stripe_status');
        const planKey = String(params.get('plan') || '').toLowerCase();
        const addonKey = String(params.get('addon') || '').toLowerCase();
        const ADDON_KEY_TO_ID = {
          ota_channel_pack: 'ao_ota',
          advanced_reports_pack: 'ao_rep',
          marketing_suite: 'ao_mkt',
          website_builder_pro: 'ao_web',
          extra_property_slot: 'ao_slot',
        };
        if (status === 'success' && STRIPE_ADDON_LINKS[addonKey]) {
          const addon = STRIPE_ADDON_LINKS[addonKey];
          const addonId = ADDON_KEY_TO_ID[addonKey];
          const addonPrices = {
            ota_channel_pack: 19,
            advanced_reports_pack: 29,
            marketing_suite: 35,
            website_builder_pro: 24,
            extra_property_slot: 29,
          };
          try {
            const arr = JSON.parse(localStorage.getItem('sp_billing_history') || '[]');
            const list = Array.isArray(arr) ? arr : [];
            list.unshift({
              date: new Date().toISOString(),
              item: addon.name,
              type: 'Add-On',
              amount: addonPrices[addonKey] || 0,
              status: 'Paid (Test Mode)',
            });
            localStorage.setItem('sp_billing_history', JSON.stringify(list.slice(0, 500)));
          } catch {}
          const cleanUrl = `${window.location.pathname}${window.location.hash || '#/billing'}`;
          window.history.replaceState({}, document.title, cleanUrl);
          showToastMessage(`Payment succeeded! Activating ${addon.name}…`);

          (async () => {
            const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
            const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
            let token = getAuthToken();

            const tryActivate = async (tok) => {
              const listRes = await fetch(`${SB_URL}/rest/v1/organizations?select=id,active_add_ons`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${tok}` },
              });
              if (listRes.status === 401) return { status: 401 };
              if (!listRes.ok) return { status: listRes.status, error: 'Could not load organization.' };
              const orgs = await listRes.json().catch(() => []);
              const org = Array.isArray(orgs) && orgs[0];
              if (!org) return { status: 404, error: 'Organization not found.' };
              const cur = Array.isArray(org.active_add_ons) ? org.active_add_ons : [];
              const next = cur.includes(addonId) ? cur : [...cur, addonId];
              const patchRes = await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(org.id)}`, {
                method: 'PATCH',
                headers: {
                  apikey: SB_KEY,
                  Authorization: `Bearer ${tok}`,
                  'Content-Type': 'application/json',
                  Prefer: 'return=representation',
                },
                body: JSON.stringify({ active_add_ons: next }),
              });
              if (!patchRes.ok) {
                const errTxt = await patchRes.text().catch(() => '');
                return { status: patchRes.status, error: errTxt || 'Failed to save add-on.' };
              }
              const rows = await patchRes.json().catch(() => []);
              const saved = Array.isArray(rows) && rows[0] && Array.isArray(rows[0].active_add_ons) && rows[0].active_add_ons.includes(addonId);
              if (!saved) return { status: 403, error: 'Add-on update was not saved (check permissions).' };
              return { status: 200, ok: true };
            };

            try {
              if (!token) {
                showToastMessage('Please sign in and refresh to activate your add-on.');
                return;
              }
              let result = await tryActivate(token);
              if (result.status === 401) {
                const rt = localStorage.getItem('staypilot_refresh_token');
                if (rt) {
                  const refRes = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
                    method: 'POST',
                    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refresh_token: rt }),
                  });
                  if (refRes.ok) {
                    const refData = await refRes.json().catch(() => null);
                    if (refData && refData.access_token) {
                      token = refData.access_token;
                      localStorage.setItem('staypilot_token', token);
                      if (refData.refresh_token) localStorage.setItem('staypilot_refresh_token', refData.refresh_token);
                      result = await tryActivate(token);
                    }
                  }
                }
              }
              if (result.ok) {
                showToastMessage(`${addon.name} activated! Reloading…`);
                setTimeout(() => window.location.reload(), 600);
              } else {
                showToastMessage(`Could not activate ${addon.name}: ${result.error || 'Please refresh and try again.'}`);
              }
            } catch {
              showToastMessage(`Network error activating ${addon.name}. Please refresh the page.`);
            }
          })();
        } else if (status === 'success' && STRIPE_PLANS_META[planKey]) {
          const meta = STRIPE_PLANS_META[planKey];
          // Save plan purchase to Billing History before query params are cleared
          try {
            const arr = JSON.parse(localStorage.getItem('sp_billing_history') || '[]');
            const list = Array.isArray(arr) ? arr : [];
            list.unshift({
              date: new Date().toISOString(),
              item: `${meta.name} Plan`,
              type: 'Plan',
              amount: meta.monthlyUsd || 0,
              status: 'Paid (Test Mode)',
            });
            localStorage.setItem('sp_billing_history', JSON.stringify(list.slice(0, 500)));
          } catch {}
          // Keep all purchased plans so the user can switch between owned plans for free
          try {
            recordPaidPlan(planKey);
            localStorage.setItem('sp_active_plan', planKey);
          } catch {}
          const applyActivePlan = () => {
            aiState.status = {
              ...(aiState.status || { authenticated: !!getAuthToken() }),
              planKey,
              planName: meta.name,
              statsTier: { starter: 0, professional: 1, enterprise: 2, scale: 3, sovereign: 4 }[planKey] ?? 0,
            };
            aiState.lastBadgePlan = planKey;
            updateAiTriggerBadge(planKey);
            syncPremiumPlanCards(planKey);
            syncBasePlanCards(planKey);
          };
          applyActivePlan();
          setTimeout(applyActivePlan, 600);
          setTimeout(applyActivePlan, 1500);
          setTimeout(applyActivePlan, 3000);
          showToastMessage(`Payment succeeded! You are now on the ${meta.name} plan — reload the page to see your updated plan.`);

          // Immediately persist the plan entitlement to Supabase so all features unlock right away
          const entitlementKey = (planKey === 'scale' || planKey === 'sovereign') ? 'enterprise' : planKey;
          (async () => {
            const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
            const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
            let token = getAuthToken();
            if (!token) return;
            const savePlan = async (tok) => {
              const listRes = await fetch(`${SB_URL}/rest/v1/organizations?select=id`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${tok}` },
              });
              if (listRes.status === 401) return { status: 401 };
              const orgs = listRes.ok ? await listRes.json().catch(() => []) : [];
              if (!Array.isArray(orgs) || !orgs[0]) return { status: 404 };
              const patchRes = await fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgs[0].id)}`, {
                method: 'PATCH',
                headers: {
                  apikey: SB_KEY,
                  Authorization: `Bearer ${tok}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ plan_key: entitlementKey }),
              });
              return { status: patchRes.status, ok: patchRes.ok };
            };
            try {
              let r = await savePlan(token);
              if (r.status === 401) {
                const rt = localStorage.getItem('staypilot_refresh_token');
                if (rt) {
                  const refRes = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
                    method: 'POST',
                    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refresh_token: rt }),
                  });
                  if (refRes.ok) {
                    const refData = await refRes.json().catch(() => null);
                    if (refData && refData.access_token) {
                      token = refData.access_token;
                      localStorage.setItem('staypilot_token', token);
                      if (refData.refresh_token) localStorage.setItem('staypilot_refresh_token', refData.refresh_token);
                      r = await savePlan(token);
                    }
                  }
                }
              }
              if (r && r.ok) {
                showToastMessage(`${meta.name} unlocked! Reloading…`);
                setTimeout(() => window.location.reload(), 600);
              }
            } catch {}
          })();

          // Clean up query params while keeping the hash route (#/billing)
          const cleanUrl = `${window.location.pathname}${window.location.hash || '#/billing'}`;
          window.history.replaceState({}, document.title, cleanUrl);
        } else {
          const savedPlan = localStorage.getItem('sp_active_plan');
          if (savedPlan && STRIPE_PLANS_META[savedPlan]) {
            aiState.lastBadgePlan = savedPlan;
            const applySaved = () => {
              updateAiTriggerBadge(savedPlan);
              syncPremiumPlanCards(savedPlan);
              syncBasePlanCards(savedPlan);
            };
            setTimeout(applySaved, 500);
            setTimeout(applySaved, 1500);
          }
        }
      } catch {}
    })();

    // Guest creation validation:
    // - Phone: 10 digits, or Indian 0[6-9]XXXXXXXXX (11 digits) / +91[6-9]XXXXXXXXX (12 digits)
    // - First Name, Last Name & Nationality: letters and spaces only
    (function enforceGuestFieldValidation() {
      const LETTERS_ONLY_RE = /^[A-Za-z\s]*$/;
      const PHONE_MSG = 'Please enter a valid 10-digit phone number (or Indian +91 / 0 followed by 10 digits starting with 6-9).';

      const getInputContext = (el) => {
        if (!el || el.tagName !== 'INPUT') return '';
        const parts = [
          el.getAttribute('name') || '',
          el.getAttribute('id') || '',
          el.getAttribute('placeholder') || '',
          el.getAttribute('aria-label') || '',
        ];
        if (el.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (lbl) parts.push(lbl.innerText || lbl.textContent || '');
        }
        const wrapLbl = el.closest('label');
        if (wrapLbl) parts.push(wrapLbl.innerText || wrapLbl.textContent || '');
        const parent = el.parentElement;
        if (parent) {
          const siblingLbl = parent.querySelector('label');
          if (siblingLbl) parts.push(siblingLbl.innerText || siblingLbl.textContent || '');
        }
        return parts.join(' ').toLowerCase();
      };

      const isPhoneInput = (el) => {
        if (!el || el.tagName !== 'INPUT') return false;
        const type = (el.getAttribute('type') || '').toLowerCase();
        return type === 'tel' || /phone|mobile|\btel\b|contact/.test(getInputContext(el));
      };

      const isValidPhone = (raw) => {
        const digits = String(raw || '').replace(/\D+/g, '');
        if (digits.length === 10) return true;
        if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) return true;
        if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) return true;
        return false;
      };

      const getAlphaLabel = (el) => {
        if (!el || el.tagName !== 'INPUT') return null;
        const ctx = getInputContext(el);
        if (/first\s*name|first_name|firstname/.test(ctx)) return 'First name';
        if (/last\s*name|last_name|lastname/.test(ctx)) return 'Last name';
        if (/full\s*name|full_name|fullname|employee\s*name|staff\s*name/.test(ctx)) return 'Name';
        if (/nationality/.test(ctx)) return 'Nationality';
        return null;
      };

      const isEmailInput = (el) => {
        if (!el || el.tagName !== 'INPUT') return false;
        const type = (el.getAttribute('type') || '').toLowerCase();
        return type === 'email' || /\bemail\b/.test(getInputContext(el));
      };
      const ALLOWED_EMAIL_RE = /^[^\s@]+@(gmail|yahoo|outlook|hotmail)\.[a-z]{2,}(\.[a-z]{2,})?$/i;
      const EMAIL_MSG = 'Please use a valid @gmail, @yahoo, @outlook, or @hotmail email address.';

      const validateContainer = (container) => {
        if (!container || !container.querySelectorAll) return true;
        const inputs = container.querySelectorAll('input');
        for (const el of inputs) {
          const alphaLabel = getAlphaLabel(el);
          if (alphaLabel) {
            const val = el.value || '';
            if (el.required && !val.trim()) {
              el.setCustomValidity(`${alphaLabel} is required.`);
              el.style.borderColor = '#dc2626';
              el.focus();
              if (typeof el.reportValidity === 'function') el.reportValidity();
              showToastMessage(`${alphaLabel} is required.`);
              return false;
            }
            if (!LETTERS_ONLY_RE.test(val)) {
              el.setCustomValidity(`${alphaLabel} can only contain letters and spaces.`);
              el.style.borderColor = '#dc2626';
              el.focus();
              if (typeof el.reportValidity === 'function') el.reportValidity();
              showToastMessage(`${alphaLabel} cannot contain numbers or special characters.`);
              return false;
            }
          }
          if (isPhoneInput(el)) {
            const digitsOnly = String(el.value || '').replace(/\D+/g, '').slice(0, 10);
            if (el.value !== digitsOnly) el.value = digitsOnly;
            if (digitsOnly.length !== 10) {
              el.setCustomValidity('Please enter exactly 10 digits.');
              el.style.borderColor = '#dc2626';
              el.focus();
              if (typeof el.reportValidity === 'function') el.reportValidity();
              showToastMessage('Please enter exactly 10 digits for the phone number.');
              return false;
            }
          }
          if (isEmailInput(el)) {
            const emailVal = String(el.value || '').trim();
            if (emailVal && !ALLOWED_EMAIL_RE.test(emailVal)) {
              el.setCustomValidity(EMAIL_MSG);
              el.style.borderColor = '#dc2626';
              el.focus();
              if (typeof el.reportValidity === 'function') el.reportValidity();
              showToastMessage(EMAIL_MSG);
              return false;
            }
          }
        }
        return true;
      };

      document.addEventListener(
        'input',
        (ev) => {
          const el = ev.target;
          const alphaLabel = getAlphaLabel(el);
          if (alphaLabel) {
            if (LETTERS_ONLY_RE.test(el.value || '')) {
              el.setCustomValidity('');
              el.style.borderColor = '';
            } else {
              el.setCustomValidity(`${alphaLabel} can only contain letters and spaces.`);
              el.style.borderColor = '#dc2626';
            }
          }
          if (isPhoneInput(el)) {
            const digitsOnly = String(el.value || '').replace(/\D+/g, '').slice(0, 10);
            if (el.value !== digitsOnly) {
              el.value = digitsOnly;
            }
            el.setAttribute('maxlength', '10');
            el.setAttribute('inputmode', 'numeric');
            if (digitsOnly.length === 10) {
              el.setCustomValidity('');
              el.style.borderColor = '#16a34a';
            } else {
              el.setCustomValidity(PHONE_MSG);
              el.style.borderColor = '#dc2626';
            }
          }
          if (isEmailInput(el)) {
            const emailVal = String(el.value || '').trim();
            if (!emailVal || ALLOWED_EMAIL_RE.test(emailVal)) {
              el.setCustomValidity('');
              el.style.borderColor = emailVal ? '#16a34a' : '';
            } else {
              el.setCustomValidity(EMAIL_MSG);
              el.style.borderColor = '#dc2626';
            }
          }
        },
        true
      );

      document.addEventListener(
        'submit',
        (ev) => {
          if (!validateContainer(ev.target)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          }
        },
        true
      );

      // Also catch React button clicks that don't fire a native submit event
      document.addEventListener(
        'click',
        (ev) => {
          if (!ev.target || typeof ev.target.closest !== 'function') return;
          const btn = ev.target.closest('button');
          if (!btn || btn.disabled) return;
          const label = (btn.innerText || btn.textContent || '').trim();
          const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
          // Never block Cancel / Close / × icon buttons (buttons with no text default to type="submit" in HTML)
          if (!label || /^(cancel|close|×|x|dismiss|back)$/i.test(label) || /close|cancel|dismiss/.test(aria)) return;
          const isGuestSubmit = /^(create|save|add|update)\s+(guest|staff)/i.test(label);
          if (!isGuestSubmit) return;
          const container = btn.closest('form, [role="dialog"]') || document;
          if (!validateContainer(container)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          }
        },
        true
      );
    })();

    // Add Delete button on every guest card / profile modal on #/guests (deletes directly from Supabase)
    (function enableGuestDeletion() {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';

      const escHtml = (val) =>
        String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const closeGuestProfileModal = (modalRoot) => {
        if (!modalRoot) return;
        const closeBtn = modalRoot.querySelector('button[aria-label*="close" i], button[title*="close" i]');
        if (closeBtn) {
          try { closeBtn.click(); } catch {}
        }
      };

      const releaseOccupiedUnitsForBookings = async (bookings, hdrs) => {
        if (!Array.isArray(bookings)) return;
        const ops = [];
        for (const b of bookings) {
          if (b.status !== 'checked_in') continue;
          if (b.bed_id) {
            ops.push(
              fetch(`${SB_URL}/rest/v1/beds?id=eq.${encodeURIComponent(b.bed_id)}`, {
                method: 'PATCH',
                headers: { ...hdrs, 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'available' }),
              }).catch(() => null)
            );
            if (b.room_id) {
              ops.push(
                fetch(`${SB_URL}/rest/v1/rooms?id=eq.${encodeURIComponent(b.room_id)}&select=status`, { headers: hdrs })
                  .then((r) => (r.ok ? r.json() : []))
                  .then((rows) => {
                    if (Array.isArray(rows) && rows[0] && rows[0].status === 'occupied') {
                      return fetch(`${SB_URL}/rest/v1/rooms?id=eq.${encodeURIComponent(b.room_id)}`, {
                        method: 'PATCH',
                        headers: { ...hdrs, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: 'available' }),
                      }).catch(() => null);
                    }
                    return null;
                  })
                  .catch(() => null)
              );
            }
          } else if (b.room_id) {
            ops.push(
              fetch(`${SB_URL}/rest/v1/rooms?id=eq.${encodeURIComponent(b.room_id)}`, {
                method: 'PATCH',
                headers: { ...hdrs, 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'available' }),
              }).catch(() => null)
            );
          }
        }
        if (ops.length) await Promise.all(ops);
      };

      const showDeleteGuestConfirmModal = (guest, token, modalRoot) => {
        const old = document.getElementById('sp-delete-guest-backdrop');
        if (old) old.remove();

        const fullName = `${guest.first_name || ''} ${guest.last_name || ''}`.trim() || 'this guest';
        const subParts = [guest.email, guest.phone].filter(Boolean);

        const backdrop = document.createElement('div');
        backdrop.id = 'sp-delete-guest-backdrop';
        backdrop.dataset.spInjected = '1';
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:100020;background:rgba(15,23,42,0.68);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';

        backdrop.innerHTML = `
          <div role="alertdialog" aria-modal="true" style="width:100%;max-width:420px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.38);border:1px solid #e2e8f0;">
            <div style="padding:20px 22px 14px 22px;">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
                <div>
                  <h3 style="margin:0;font-size:17px;font-weight:800;color:#0f172a;">Delete Guest?</h3>
                  <p style="margin:6px 0 0 0;font-size:13.5px;line-height:1.5;color:#475569;">
                    Permanently delete <strong style="color:#0f172a;">${escHtml(fullName)}</strong>${subParts.length ? ` (${escHtml(subParts.join(' · '))})` : ''}? This action cannot be undone.
                  </p>
                </div>
                <button type="button" id="sp-dg-close" aria-label="Close" style="background:#f1f5f9;border:0;color:#475569;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;flex-shrink:0;">×</button>
              </div>
              <div id="sp-dg-error" style="display:none;margin-top:12px;padding:10px 12px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:12.5px;line-height:1.45;"></div>
            </div>
            <div style="padding:12px 22px 18px 22px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;background:#f8fafc;border-top:1px solid #e2e8f0;">
              <button type="button" id="sp-dg-cancel" style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:13px;font-weight:600;cursor:pointer;">Cancel</button>
              <button type="button" id="sp-dg-force" style="display:none;padding:8px 14px;border-radius:8px;border:0;background:#991b1b;color:#fff;font-size:13px;font-weight:700;cursor:pointer;">Delete Guest &amp; Bookings</button>
              <button type="button" id="sp-dg-confirm" style="padding:8px 16px;border-radius:8px;border:0;background:#dc2626;color:#fff;font-size:13px;font-weight:700;cursor:pointer;">Delete Guest</button>
            </div>
          </div>
        `;

        const errEl = backdrop.querySelector('#sp-dg-error');
        const confirmBtn = backdrop.querySelector('#sp-dg-confirm');
        const forceBtn = backdrop.querySelector('#sp-dg-force');
        const cancelBtn = backdrop.querySelector('#sp-dg-cancel');
        const closeBtn = backdrop.querySelector('#sp-dg-close');

        const onEsc = (e) => {
          if (e.key === 'Escape') dismiss();
        };
        const dismiss = () => {
          document.removeEventListener('keydown', onEsc);
          backdrop.remove();
        };
        document.addEventListener('keydown', onEsc);
        closeBtn.addEventListener('click', dismiss);
        cancelBtn.addEventListener('click', dismiss);
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop) dismiss();
        });

        const showError = (msg, allowForce = false) => {
          errEl.style.display = 'block';
          errEl.textContent = msg;
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Delete Guest';
          forceBtn.disabled = false;
          forceBtn.textContent = 'Delete Guest & Bookings';
          forceBtn.style.display = allowForce ? 'inline-block' : 'none';
          if (allowForce) confirmBtn.style.display = 'none';
        };

        const runDelete = async (removeLinkedBookings) => {
          errEl.style.display = 'none';
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Deleting…';
          forceBtn.disabled = true;
          forceBtn.textContent = 'Deleting…';

          const hdrs = {
            apikey: SB_KEY,
            Authorization: `Bearer ${token}`,
            Prefer: 'return=representation',
          };

          try {
            if (removeLinkedBookings) {
              const bkRes = await fetch(
                `${SB_URL}/rest/v1/bookings?guest_id=eq.${encodeURIComponent(guest.id)}&select=id,room_id,bed_id,status`,
                { headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` } }
              );
              const linkedBookings = bkRes.ok ? await bkRes.json().catch(() => []) : [];
              await releaseOccupiedUnitsForBookings(linkedBookings, {
                apikey: SB_KEY,
                Authorization: `Bearer ${token}`,
              });
              const delBkRes = await fetch(
                `${SB_URL}/rest/v1/bookings?guest_id=eq.${encodeURIComponent(guest.id)}`,
                { method: 'DELETE', headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` } }
              );
              if (!delBkRes.ok) {
                const payload = await delBkRes.json().catch(() => ({}));
                showError(payload?.message || payload?.details || 'Could not remove linked bookings for this guest.');
                return;
              }
            }

            const delRes = await fetch(`${SB_URL}/rest/v1/guests?id=eq.${encodeURIComponent(guest.id)}`, {
              method: 'DELETE',
              headers: hdrs,
            });

            if (!delRes.ok) {
              const payload = await delRes.json().catch(() => ({}));
              const rawMsg = String(payload?.message || payload?.details || payload?.error || '').trim();
              const isFkBooking =
                delRes.status === 409 ||
                /foreign key|bookings|still referenced|violates/i.test(rawMsg);
              if (isFkBooking && !removeLinkedBookings) {
                showError(
                  'This guest has existing booking record(s) linked to them. Remove the guest and their linked bookings to delete them permanently.',
                  true
                );
                return;
              }
              showError(rawMsg || 'Could not delete guest (check permissions or active bookings).');
              return;
            }

            if (delRes.status !== 204) {
              const deletedRows = await delRes.json().catch(() => null);
              if (Array.isArray(deletedRows) && deletedRows.length === 0) {
                showError('Guest could not be deleted (not found or blocked by account permissions).');
                return;
              }
            }

            try {
              if (window.__spLastViewedGuestId === guest.id) {
                window.__spLastViewedGuestId = null;
                window.__spLastViewedGuest = null;
              }
            } catch {}
            dismiss();
            closeGuestProfileModal(modalRoot);
            showToastMessage(`Deleted guest "${fullName}".`);
            setTimeout(() => window.location.reload(), 450);
          } catch {
            showError('Network error while deleting guest. Please try again.');
          }
        };

        confirmBtn.addEventListener('click', () => runDelete(false));
        forceBtn.addEventListener('click', () => runDelete(true));
        document.body.appendChild(backdrop);
      };

      const deleteGuestFromSupabase = async (cardText, cardEl) => {
        const token = getAuthToken();
        if (!token) {
          showToastMessage('Please sign in first to delete guests.');
          return;
        }
        try {
          const widgetEl = cardEl ? cardEl.querySelector('[data-sp-id-widget="view"]') : null;
          const explicitGuestId =
            (widgetEl && widgetEl.dataset && widgetEl.dataset.spGuestId) ||
            window.__spLastViewedGuestId ||
            '';

          const listRes = await fetch(`${SB_URL}/rest/v1/guests?select=id,first_name,last_name,email,phone`, {
            headers: {
              apikey: SB_KEY,
              Authorization: `Bearer ${token}`,
            },
          });
          if (!listRes.ok) {
            showToastMessage('Could not load guests from server.');
            return;
          }
          const guests = await listRes.json().catch(() => []);
          const list = Array.isArray(guests) ? guests : [];

          let match = explicitGuestId ? list.find((g) => g.id === explicitGuestId) : null;
          if (!match) {
            const lower = (cardText || '').toLowerCase();
            match = list.find((g) => {
              const full = `${g.first_name || ''} ${g.last_name || ''}`.trim().toLowerCase();
              if (g.email && lower.includes(String(g.email).toLowerCase())) return true;
              if (g.phone && lower.includes(String(g.phone).toLowerCase())) return true;
              return full && lower.includes(full);
            });
          }
          if (!match) {
            showToastMessage('Could not match this guest in database.');
            return;
          }
          showDeleteGuestConfirmModal(match, token, cardEl);
        } catch {
          showToastMessage('Network error while preparing guest deletion.');
        }
      };

      const injectDeleteButtons = () => {
        const buttons = document.querySelectorAll('button');
        for (const btn of buttons) {
          const txt = (btn.innerText || btn.textContent || '').trim();
          if (!/qr check-in pass|qr pass|view qr|show qr/i.test(txt)) continue;
          const card = btn.closest('[role="dialog"], div[class*="rounded"], article, li, tr') || btn.parentElement;
          if (!card || card.querySelector('[data-sp-delete-guest]')) continue;

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.dataset.spInjected = '1';
          delBtn.dataset.spDeleteGuest = '1';
          delBtn.textContent = 'Delete Guest';
          delBtn.style.cssText = 'margin-left:8px;padding:8px 14px;border-radius:8px;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;font-size:13px;font-weight:600;cursor:pointer;vertical-align:middle;';
          delBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const modalRoot = btn.closest('[role="dialog"], .fixed, .rounded-2xl') || card;
            deleteGuestFromSupabase(modalRoot.innerText || modalRoot.textContent || '', modalRoot);
          });
          btn.insertAdjacentElement('afterend', delBtn);
        }
      };

      setInterval(injectDeleteButtons, 1200);
    })();

    // Enforce red borders on empty required fields, block past check-in/out dates,
    // default "Initial Payment" label to Pending, and allow editing existing bookings.
    (function enhanceBookingsAndForms() {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';

      const getTodayIso = () => {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };

      const enforceDateMinsAndEmptyBorders = () => {
        const today = getTodayIso();
        const dateInputs = document.querySelectorAll('input[type="date"]');
        for (const el of dateInputs) {
          if (el.getAttribute('min') !== today) {
            el.setAttribute('min', today);
          }
          if (el.value && el.value < today) {
            el.style.borderColor = '#dc2626';
            el.setCustomValidity(`Date cannot be earlier than ${today}.`);
          } else if (el.value) {
            el.setCustomValidity('');
          }
        }

        // Replace "Paid in Full" on initial booking payment selector with "Pending"
        const opts = document.querySelectorAll('option');
        for (const opt of opts) {
          const t = (opt.textContent || '').trim();
          if (/^paid in full$/i.test(t) && /payment|initial/i.test((opt.closest('div, label, form')?.textContent || ''))) {
            opt.textContent = 'Pending (until confirmed)';
          }
        }

        // Ensure phone inputs always have maxlength=10 and numeric inputmode
        const allInputs = document.querySelectorAll('input');
        for (const el of allInputs) {
          const meta = `${el.type || ''} ${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
          if (el.type === 'tel' || /phone|mobile/.test(meta)) {
            if (el.getAttribute('maxlength') !== '10') el.setAttribute('maxlength', '10');
            if (el.getAttribute('inputmode') !== 'numeric') el.setAttribute('inputmode', 'numeric');
          }
        }
      };

      // Block clicking submit on any form with empty required fields (highlight red, not green)
      document.addEventListener(
        'invalid',
        (ev) => {
          const el = ev.target;
          if (el && el.style) {
            el.style.borderColor = '#dc2626';
            el.style.boxShadow = '0 0 0 2px rgba(220,38,38,0.18)';
          }
        },
        true
      );

      // Edit existing booking modal (saves check-in, check-out, status & payment status to Supabase)
      const openEditBookingModal = (booking, token) => {
        const old = document.getElementById('sp-edit-booking-backdrop');
        if (old) old.remove();
        const today = getTodayIso();

        const backdrop = document.createElement('div');
        backdrop.id = 'sp-edit-booking-backdrop';
        backdrop.dataset.spInjected = '1';
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';

        backdrop.innerHTML = `
          <div style="width:100%;max-width:440px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.35);border:1px solid #e2e8f0;">
            <div style="background:#0f172a;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:15px;font-weight:800;">Edit Booking</div>
                <div style="font-size:12px;color:#94a3b8;">Update dates, booking status &amp; payment</div>
              </div>
              <button type="button" id="sp-eb-close" style="background:rgba(255,255,255,.12);border:0;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;">×</button>
            </div>
            <form id="sp-eb-form" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Check-in Date</label>
                <input id="sp-eb-in" type="date" min="${today}" value="${String(booking.check_in_date || '').slice(0, 10)}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Check-out Date</label>
                <input id="sp-eb-out" type="date" min="${today}" value="${String(booking.check_out_date || '').slice(0, 10)}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Booking Status</label>
                  <select id="sp-eb-status" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;">
                    <option value="pending" ${booking.status === 'pending' ? 'selected' : ''}>Pending</option>
                    <option value="confirmed" ${booking.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                    <option value="checked_in" ${booking.status === 'checked_in' ? 'selected' : ''}>Checked In</option>
                    <option value="checked_out" ${booking.status === 'checked_out' ? 'selected' : ''}>Checked Out</option>
                    <option value="cancelled" ${booking.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Payment Status</label>
                  <select id="sp-eb-pay" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;">
                    <option value="pending" ${(booking.payment_status || 'pending') !== 'paid' ? 'selected' : ''}>Pending</option>
                    <option value="paid" ${booking.payment_status === 'paid' ? 'selected' : ''}>Paid</option>
                  </select>
                </div>
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Total Amount</label>
                <input id="sp-eb-amt" type="number" step="0.01" min="0" value="${Number(booking.total_amount || 0)}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <button type="submit" id="sp-eb-save" style="padding:10px 14px;border-radius:10px;border:0;background:#0f766e;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save Booking Changes</button>
            </form>
          </div>
        `;

        backdrop.querySelector('#sp-eb-close').addEventListener('click', () => backdrop.remove());
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
        backdrop.querySelector('#sp-eb-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const inDate = backdrop.querySelector('#sp-eb-in').value;
          const outDate = backdrop.querySelector('#sp-eb-out').value;
          if (inDate < today || outDate < today) {
            showToastMessage('Check-in and check-out dates cannot be before today.');
            return;
          }
          if (outDate < inDate) {
            showToastMessage('Check-out date cannot be before check-in date.');
            return;
          }
          const saveBtn = backdrop.querySelector('#sp-eb-save');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving…';
          try {
            const payStatus = backdrop.querySelector('#sp-eb-pay').value;
            const res = await fetch(`${SB_URL}/rest/v1/bookings?id=eq.${encodeURIComponent(booking.id)}`, {
              method: 'PATCH',
              headers: {
                apikey: SB_KEY,
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                check_in_date: inDate,
                check_out_date: outDate,
                status: backdrop.querySelector('#sp-eb-status').value,
                payment_status: payStatus,
                total_amount: Number(backdrop.querySelector('#sp-eb-amt').value) || 0,
              }),
            });
            if (!res.ok) {
              showToastMessage('Could not update booking.');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Booking Changes';
              return;
            }
            backdrop.remove();
            showToastMessage(`Booking updated (${payStatus === 'paid' ? 'Paid' : 'Pending'}). Reloading…`);
            setTimeout(() => window.location.reload(), 500);
          } catch {
            showToastMessage('Network error while updating booking.');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Booking Changes';
          }
        });
        document.body.appendChild(backdrop);
      };

      const injectEditBookingButtons = () => {
        if (!/^#\/bookings/i.test(window.location.hash || '')) return;
        const rows = document.querySelectorAll('tr, div[class*="rounded-xl"]');
        for (const row of rows) {
          if (row.querySelector('[data-sp-edit-booking]')) continue;
          const txt = (row.innerText || row.textContent || '');
          if (!/\b(confirmed|checked.?in|checked.?out|pending|cancelled)\b/i.test(txt)) continue;
          if (!/\d{4}-\d{2}-\d{2}/.test(txt)) continue;
          const dateMatch = txt.match(/(\d{4}-\d{2}-\d{2})/);
          if (!dateMatch) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.spInjected = '1';
          btn.dataset.spEditBooking = '1';
          btn.textContent = 'Edit';
          btn.style.cssText = 'margin-left:8px;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.5px;font-weight:700;cursor:pointer;';
          btn.addEventListener('click', async (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const token = getAuthToken();
            if (!token) { showToastMessage('Please sign in first.'); return; }
            try {
              const res = await fetch(`${SB_URL}/rest/v1/bookings?select=id,check_in_date,check_out_date,status,payment_status,total_amount&check_in_date=eq.${encodeURIComponent(dateMatch[1])}&limit=10`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
              });
              const list = res.ok ? await res.json().catch(() => []) : [];
              if (Array.isArray(list) && list[0]) {
                openEditBookingModal(list[0], token);
              } else {
                showToastMessage('Could not load booking details.');
              }
            } catch {
              showToastMessage('Network error loading booking.');
            }
          });
          row.appendChild(btn);
        }
      };

      setInterval(() => {
        enforceDateMinsAndEmptyBorders();
        injectEditBookingButtons();
      }, 1200);
    })();

    // Working Audit Log for #/settings → Audit Log tab (logs key actions + CSV export)
    (function enableAuditLog() {
      const AUDIT_KEY = 'sp_audit_log';

      const readLogs = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(AUDIT_KEY) || '[]');
          return Array.isArray(arr) ? arr : [];
        } catch {
          return [];
        }
      };

      const logEvent = (category, action, detail) => {
        try {
          const arr = readLogs();
          arr.unshift({
            ts: new Date().toISOString(),
            category: String(category || 'System'),
            action: String(action || 'Event'),
            detail: String(detail || ''),
          });
          localStorage.setItem(AUDIT_KEY, JSON.stringify(arr.slice(0, 500)));
        } catch {}
      };

      window.__spLogAudit = logEvent;

      // Helper to get a readable field label
      const getFieldName = (el) => {
        if (!el) return 'Field';
        if (el.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (lbl && lbl.textContent) return lbl.textContent.trim().slice(0, 40);
        }
        const wrapLbl = el.closest && el.closest('label');
        if (wrapLbl && wrapLbl.textContent) return wrapLbl.textContent.trim().slice(0, 40);
        return (
          el.getAttribute('aria-label') ||
          el.getAttribute('placeholder') ||
          el.getAttribute('name') ||
          el.id ||
          el.tagName ||
          'Field'
        ).slice(0, 40);
      };

      // Mask sensitive values (passwords, card numbers, CVC)
      const safeVal = (el, val) => {
        const type = String(el.type || '').toLowerCase();
        const name = String(getFieldName(el)).toLowerCase();
        if (type === 'password' || /password|cvc|cvv|card|secret|token/.test(name)) return '••••••';
        const s = String(val ?? '').trim();
        return s.length > 60 ? `${s.slice(0, 60)}…` : (s || '(empty)');
      };

      // Track previous values on focus so we can log "old → new"
      document.addEventListener('focusin', (ev) => {
        const el = ev.target;
        if (!el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
        try { el.dataset.spPrevVal = el.type === 'checkbox' ? String(el.checked) : String(el.value ?? ''); } catch {}
      }, true);

      // Log every field change (phone number, tax rate, names, dates, status, etc.)
      document.addEventListener('change', (ev) => {
        const el = ev.target;
        if (!el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
        if (el.closest && el.closest('#sp-audit-log-panel')) return;
        const field = getFieldName(el);
        const newVal = el.type === 'checkbox' ? String(el.checked) : safeVal(el, el.value);
        const prevRaw = el.dataset ? el.dataset.spPrevVal : undefined;
        const prevVal = prevRaw !== undefined ? safeVal(el, prevRaw) : undefined;
        const detail = prevVal !== undefined && prevVal !== newVal
          ? `${prevVal} → ${newVal} (${window.location.hash || '#/'})`
          : `Set to ${newVal} (${window.location.hash || '#/'})`;
        logEvent('Field Change', `Changed ${field}`, detail);
        try { el.dataset.spPrevVal = el.type === 'checkbox' ? String(el.checked) : String(el.value ?? ''); } catch {}
      }, true);

      // Log form submissions
      document.addEventListener('submit', (ev) => {
        const form = ev.target;
        if (!form || form.id === 'sp-audit-log-panel') return;
        logEvent('Form', 'Form Submitted', `Route: ${window.location.hash || '#/'}`);
      }, true);

      // Log route/tab navigation
      window.addEventListener('hashchange', () => {
        logEvent('Navigation', 'Opened Page', window.location.hash || '#/');
      });

      // Capture notable events automatically
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('stripe_status') === 'success') {
          const p = params.get('plan');
          const a = params.get('addon');
          if (p) logEvent('Billing', 'Plan Updated', `Completed Stripe test checkout for plan: ${p}`);
          if (a) logEvent('Billing', 'Add-On Activated', `Completed Stripe test checkout for add-on: ${a}`);
        }
      } catch {}

      document.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
        if (!btn) return;
        if (btn.closest && btn.closest('#sp-audit-log-panel')) return;
        const txt = (btn.innerText || btn.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
        if (txt && /(delete|remove|save|update|create|add|edit|switch|upgrade|downgrade|activate|deactivate|export|download|print|check.?in|check.?out|cancel|confirm)/i.test(txt)) {
          logEvent('Action', txt, `Route: ${window.location.hash || '#/'}`);
        }
      }, true);

      // Seed an initial entry if empty so the table is never blank
      if (readLogs().length === 0) {
        logEvent('Session', 'Audit Log Initialized', `Signed in on ${window.location.hash || '#/dashboard'}`);
      }

      const renderAuditPanel = () => {
        if (!/^#\/settings/i.test(window.location.hash || '')) {
          const old = document.getElementById('sp-audit-log-panel');
          if (old) old.remove();
          return;
        }
        // Only show when the Audit Log tab is active (button has dark/teal active style or page contains audit table)
        const btns = document.querySelectorAll('#root button');
        let auditTabActive = false;
        for (const b of btns) {
          if (/^audit log$/i.test((b.innerText || b.textContent || '').trim())) {
            const cls = b.className || '';
            if (/bg-\[#0b192c\]|bg-teal-600/i.test(cls)) auditTabActive = true;
          }
        }
        if (!auditTabActive) {
          const old = document.getElementById('sp-audit-log-panel');
          if (old) old.remove();
          return;
        }
        if (document.getElementById('sp-audit-log-panel')) return;

        const root = document.querySelector('#root main') || document.querySelector('#root');
        if (!root) return;

        const logs = readLogs();
        const box = document.createElement('div');
        box.id = 'sp-audit-log-panel';
        box.dataset.spInjected = '1';
        box.style.cssText = 'margin:16px 0;padding:18px;border-radius:14px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);font-family:Inter,system-ui,sans-serif;';

        const head = document.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;';
        head.innerHTML = `
          <div>
            <div style="font-size:15px;font-weight:800;color:#0f172a;">Audit Log (${logs.length})</div>
            <div style="font-size:12px;color:#64748b;">Recent billing, staff, guest &amp; booking activity</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="sp-al-csv" style="padding:6px 11px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Export CSV</button>
            <button type="button" id="sp-al-clear" style="padding:6px 11px;border-radius:8px;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:600;cursor:pointer;">Clear Log</button>
          </div>
        `;
        box.appendChild(head);

        const bodyHtml = logs.map((r) => `
          <tr style="border-top:1px solid #f1f5f9;">
            <td style="padding:8px;font-size:12px;color:#475569;white-space:nowrap;">${new Date(r.ts).toLocaleString()}</td>
            <td style="padding:8px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:11px;font-weight:700;">${r.category}</span></td>
            <td style="padding:8px;font-size:12.5px;font-weight:700;color:#0f172a;">${r.action}</td>
            <td style="padding:8px;font-size:12px;color:#475569;">${r.detail}</td>
          </tr>
        `).join('');

        const wrap = document.createElement('div');
        wrap.style.cssText = 'overflow-x:auto;';
        wrap.innerHTML = `
          <table style="width:100%;border-collapse:collapse;text-align:left;">
            <thead>
              <tr style="font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;">
                <th style="padding:6px 8px;">Time</th>
                <th style="padding:6px 8px;">Category</th>
                <th style="padding:6px 8px;">Action</th>
                <th style="padding:6px 8px;">Details</th>
              </tr>
            </thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        `;
        box.appendChild(wrap);

        box.querySelector('#sp-al-csv').addEventListener('click', () => {
          const lines = ['Time,Category,Action,Details'];
          for (const r of logs) {
            lines.push(`"${r.ts}","${String(r.category).replace(/"/g, '""')}","${String(r.action).replace(/"/g, '""')}","${String(r.detail).replace(/"/g, '""')}"`);
          }
          const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'staypilot-audit-log.csv';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
          showToastMessage('Audit log CSV downloaded!');
        });

        box.querySelector('#sp-al-clear').addEventListener('click', async () => {
          const ok = await spConfirmDialog({
            title: 'Clear Audit Log?',
            message: 'Clear all audit log entries? This cannot be undone.',
            confirmText: 'Clear Log',
            danger: true,
          });
          if (!ok) return;
          localStorage.setItem(AUDIT_KEY, '[]');
          box.remove();
          showToastMessage('Audit log cleared.');
        });

        root.appendChild(box);

        // Place "Cancel Membership" right inside the Active/Current Plan area on #/billing
        const existingActiveCancel = document.getElementById('sp-active-plan-cancel');
        if (activePlan && activePlan !== 'starter') {
          if (!existingActiveCancel) {
            const candidates = Array.from(document.querySelectorAll('#root button, #root span, #root div'));
            const badge = candidates.find((el) => {
              if (el.closest('[data-sp-injected]')) return false;
              const txt = (el.textContent || '').trim();
              return /^(current plan|active plan)$/i.test(txt) && el.children.length === 0;
            });
            if (badge && badge.parentElement) {
              const row = badge.parentElement;
              row.style.display = 'inline-flex';
              row.style.alignItems = 'center';
              row.style.gap = '8px';
              row.style.flexWrap = 'nowrap';
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.id = 'sp-active-plan-cancel';
              btn.dataset.spInjected = '1';
              btn.textContent = 'Cancel Membership';
              btn.style.cssText = 'padding:5px 11px;border-radius:8px;border:1px solid #dc2626;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;';
              btn.addEventListener('click', () => openStripeTestCheckout('starter', btn));
              row.appendChild(btn);
            }
          }
        } else if (existingActiveCancel) {
          existingActiveCancel.remove();
        }
      };

      setInterval(renderAuditPanel, 1000);
    })();

    // Watch scheduled shifts in sessionStorage: notify when a shift's end time passes and auto-delete it
    (function watchShiftEndTimes() {
      const checkShifts = () => {
        const now = Date.now();
        try {
          for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i);
            if (!key || !key.startsWith('sp_sched_')) continue;
            let list = [];
            try { list = JSON.parse(sessionStorage.getItem(key) || '[]'); } catch { continue; }
            if (!Array.isArray(list) || list.length === 0) continue;

            const remaining = [];
            let changed = false;
            for (const sch of list) {
              const dateStr = String(sch.shiftDate || '').slice(0, 10);
              const endStr = String(sch.endTime || '').trim();
              if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && /^\d{2}:\d{2}/.test(endStr)) {
                const endTs = new Date(`${dateStr}T${endStr.slice(0, 5)}:00`).getTime();
                if (!Number.isNaN(endTs) && now >= endTs) {
                  changed = true;
                  const msg = `Shift ended (${dateStr} ${endStr}) — automatically removed.`;
                  showToastMessage(msg);
                  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                    try { new Notification('StayPilot · Shift Ended', { body: msg }); } catch {}
                  }
                  continue;
                }
              }
              remaining.push(sch);
            }
            if (changed) {
              sessionStorage.setItem(key, JSON.stringify(remaining));
            }
          }
        } catch {}
      };
      setInterval(checkShifts, 15000);

      // Inject Edit & Delete buttons on every Shift Schedule row inside #/staff
      const findAllShiftStores = () => {
        const out = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (!key || !key.startsWith('sp_sched_')) continue;
          try {
            const list = JSON.parse(sessionStorage.getItem(key) || '[]');
            if (Array.isArray(list)) out.push({ key, list });
          } catch {}
        }
        return out;
      };

      const openEditShiftModal = (storeKey, idx, sch) => {
        const old = document.getElementById('sp-edit-shift-backdrop');
        if (old) old.remove();

        const backdrop = document.createElement('div');
        backdrop.id = 'sp-edit-shift-backdrop';
        backdrop.dataset.spInjected = '1';
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';
        backdrop.innerHTML = `
          <div style="width:100%;max-width:400px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.35);border:1px solid #e2e8f0;">
            <div style="background:#0f172a;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
              <div style="font-size:15px;font-weight:800;">Edit Shift</div>
              <button type="button" id="sp-es-close" style="background:rgba(255,255,255,.12);border:0;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;">×</button>
            </div>
            <form id="sp-es-form" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Shift Date</label>
                <input id="sp-es-date" type="date" value="${String(sch.shiftDate || '').slice(0, 10)}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Start Time</label>
                  <input id="sp-es-start" type="time" value="${String(sch.startTime || '08:00').slice(0, 5)}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">End Time</label>
                  <input id="sp-es-end" type="time" value="${String(sch.endTime || '16:00').slice(0, 5)}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Shift Label</label>
                <select id="sp-es-label" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;background:#fff;">
                  ${['Morning', 'Noon', 'Afternoon', 'Evening', 'Night'].map((lbl) => `<option value="${lbl}" ${String(sch.shiftLabel || sch.shiftType || 'Morning').toLowerCase() === lbl.toLowerCase() ? 'selected' : ''}>${lbl}</option>`).join('')}
                </select>
              </div>
              <button type="submit" style="padding:10px 14px;border-radius:10px;border:0;background:#0f766e;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save Shift</button>
            </form>
          </div>
        `;
        backdrop.querySelector('#sp-es-close').addEventListener('click', () => backdrop.remove());
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
        backdrop.querySelector('#sp-es-form').addEventListener('submit', (e) => {
          e.preventDefault();
          try {
            const list = JSON.parse(sessionStorage.getItem(storeKey) || '[]');
            if (Array.isArray(list) && list[idx]) {
              list[idx] = {
                ...list[idx],
                shiftDate: backdrop.querySelector('#sp-es-date').value,
                startTime: backdrop.querySelector('#sp-es-start').value,
                endTime: backdrop.querySelector('#sp-es-end').value,
                shiftLabel: backdrop.querySelector('#sp-es-label').value,
              };
              sessionStorage.setItem(storeKey, JSON.stringify(list));
            }
          } catch {}
          backdrop.remove();
          showToastMessage('Shift updated! Reloading…');
          setTimeout(() => window.location.reload(), 400);
        });
        document.body.appendChild(backdrop);
      };

      const injectShiftActions = () => {
        if (!/^#\/staff/i.test(window.location.hash || '')) return;
        const rows = document.querySelectorAll('tbody tr');
        const stores = findAllShiftStores();
        const flat = [];
        for (const st of stores) {
          st.list.forEach((item, idx) => flat.push({ storeKey: st.key, idx, item }));
        }
        if (flat.length === 0) return;

        rows.forEach((row, rIdx) => {
          if (row.querySelector('[data-sp-shift-actions]')) return;
          const rowText = (row.innerText || row.textContent || '');
          if (!/\d{2}:\d{2}/.test(rowText)) return;
          const entry = flat[rIdx];
          if (!entry) return;

          const td = document.createElement('td');
          td.dataset.spInjected = '1';
          td.dataset.spShiftActions = '1';
          td.style.cssText = 'padding:8px 10px;white-space:nowrap;display:flex;gap:6px;';

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.textContent = 'Edit';
          editBtn.style.cssText = 'padding:4px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.5px;font-weight:700;cursor:pointer;';
          editBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            openEditShiftModal(entry.storeKey, entry.idx, entry.item);
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.textContent = 'Delete';
          delBtn.style.cssText = 'padding:4px 9px;border-radius:6px;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;font-size:11.5px;font-weight:700;cursor:pointer;';
          delBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const ok = await spConfirmDialog({
              title: 'Delete Shift?',
              message: 'Remove this shift from the schedule?',
              confirmText: 'Delete Shift',
              danger: true,
            });
            if (!ok) return;
            try {
              const list = JSON.parse(sessionStorage.getItem(entry.storeKey) || '[]');
              if (Array.isArray(list)) {
                list.splice(entry.idx, 1);
                sessionStorage.setItem(entry.storeKey, JSON.stringify(list));
              }
            } catch {}
            row.remove();
            showToastMessage('Shift deleted.');
          });

          td.appendChild(editBtn);
          td.appendChild(delBtn);
          row.appendChild(td);
        });
      };

      setInterval(injectShiftActions, 1500);
    })();

    // Allow the Owner to Edit or Remove staff members on #/staff (backed by Supabase)
    (function enableStaffEditDelete() {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';

      const isOwnerView = () => {
        const bodyText = (document.body.innerText || '');
        if (/role:\s*owner/i.test(bodyText)) return true;
        const buttons = document.querySelectorAll('button');
        for (const b of buttons) {
          if (/add employee/i.test((b.innerText || b.textContent || '').trim())) return true;
        }
        return false;
      };

      const fetchStaffList = async (token) => {
        const res = await fetch(`${SB_URL}/rest/v1/staff?select=id,full_name,email,phone,role_key,department,shift_default,status`, {
          headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return [];
        const data = await res.json().catch(() => []);
        return Array.isArray(data) ? data : [];
      };

      const matchStaff = (list, cardText) => {
        const lower = (cardText || '').toLowerCase();
        return list.find((s) => {
          if (s.email && lower.includes(String(s.email).toLowerCase())) return true;
          if (s.full_name && lower.includes(String(s.full_name).toLowerCase())) return true;
          return false;
        });
      };

      const openEditStaffModal = (member, token) => {
        const old = document.getElementById('sp-edit-staff-backdrop');
        if (old) old.remove();

        const backdrop = document.createElement('div');
        backdrop.id = 'sp-edit-staff-backdrop';
        backdrop.dataset.spInjected = '1';
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';
        backdrop.innerHTML = `
          <div style="width:100%;max-width:440px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.35);border:1px solid #e2e8f0;">
            <div style="background:#0f172a;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:15px;font-weight:800;">Edit Staff Member</div>
                <div style="font-size:12px;color:#94a3b8;">Update details, role &amp; status</div>
              </div>
              <button type="button" id="sp-est-close" style="background:rgba(255,255,255,.12);border:0;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;">×</button>
            </div>
            <form id="sp-est-form" style="padding:18px 20px;display:flex;flex-direction:column;gap:11px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Full Name</label>
                <input id="sp-est-name" type="text" value="${String(member.full_name || '').replace(/"/g, '&quot;')}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Email</label>
                  <input id="sp-est-email" type="email" value="${String(member.email || '').replace(/"/g, '&quot;')}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Phone</label>
                  <input id="sp-est-phone" type="tel" maxlength="10" inputmode="numeric" value="${String(member.phone || '').replace(/\D+/g, '').slice(0, 10)}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Role</label>
                  <select id="sp-est-role" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;background:#fff;">
                    ${['receptionist', 'manager', 'housekeeping', 'maintenance', 'accountant', 'admin'].map((r) => `<option value="${r}" ${String(member.role_key || 'receptionist').toLowerCase() === r ? 'selected' : ''}>${r.charAt(0).toUpperCase() + r.slice(1)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Status</label>
                  <select id="sp-est-status" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;background:#fff;">
                    <option value="active" ${(member.status || 'active') === 'active' ? 'selected' : ''}>Active</option>
                    <option value="inactive" ${member.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                  </select>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Department</label>
                  <input id="sp-est-dept" type="text" value="${String(member.department || 'Front Desk').replace(/"/g, '&quot;')}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Default Shift</label>
                  <input id="sp-est-shift" type="text" value="${String(member.shift_default || '08:00-16:00').replace(/"/g, '&quot;')}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
                </div>
              </div>
              <button type="submit" id="sp-est-save" style="margin-top:4px;padding:10px 14px;border-radius:10px;border:0;background:#0f766e;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save Staff Member</button>
            </form>
          </div>
        `;

        backdrop.querySelector('#sp-est-close').addEventListener('click', () => backdrop.remove());
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
        const phoneInput = backdrop.querySelector('#sp-est-phone');
        if (phoneInput) {
          phoneInput.addEventListener('input', () => {
            phoneInput.value = phoneInput.value.replace(/\D+/g, '').slice(0, 10);
          });
        }

        backdrop.querySelector('#sp-est-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fullName = backdrop.querySelector('#sp-est-name').value.trim();
          if (!/^[A-Za-z\s]+$/.test(fullName)) {
            showToastMessage('Name cannot contain numbers or special characters.');
            return;
          }
          const saveBtn = backdrop.querySelector('#sp-est-save');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving…';
          try {
            const res = await fetch(`${SB_URL}/rest/v1/staff?id=eq.${encodeURIComponent(member.id)}`, {
              method: 'PATCH',
              headers: {
                apikey: SB_KEY,
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                full_name: fullName,
                email: backdrop.querySelector('#sp-est-email').value.trim(),
                phone: backdrop.querySelector('#sp-est-phone').value.replace(/\D+/g, '').slice(0, 10),
                role_key: backdrop.querySelector('#sp-est-role').value,
                department: backdrop.querySelector('#sp-est-dept').value.trim(),
                shift_default: backdrop.querySelector('#sp-est-shift').value.trim(),
                status: backdrop.querySelector('#sp-est-status').value,
              }),
            });
            if (!res.ok) {
              showToastMessage('Could not update staff member (owner permission required).');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Staff Member';
              return;
            }
            backdrop.remove();
            showToastMessage(`Updated "${fullName}". Reloading…`);
            setTimeout(() => window.location.reload(), 450);
          } catch {
            showToastMessage('Network error while updating staff member.');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Staff Member';
          }
        });
        document.body.appendChild(backdrop);
      };

      const injectStaffActions = () => {
        if (!/^#\/staff/i.test(window.location.hash || '')) return;
        if (!isOwnerView()) return;
        // Only run on the "Team Directory" tab (never on Roles & Permissions or Shift Schedules)
        let teamTabActive = false;
        const tabBtns = document.querySelectorAll('#root button');
        for (const b of tabBtns) {
          if (/^team directory$/i.test((b.innerText || b.textContent || '').trim())) {
            if (/bg-\[#0b192c\]|bg-teal-600/i.test(b.className || '')) teamTabActive = true;
          }
        }
        if (!teamTabActive) {
          document.querySelectorAll('[data-sp-staff-actions]').forEach((el) => el.remove());
          return;
        }
        const cards = document.querySelectorAll('#root div[class*="rounded-xl"], #root div[class*="rounded-2xl"]');
        for (const card of cards) {
          if (card.querySelector('[data-sp-staff-actions]')) continue;
          // Never inject inside modals, tables, or already-injected containers
          if (card.closest('table, [role="dialog"], .fixed, [data-sp-injected]')) continue;
          const txt = (card.innerText || card.textContent || '');
          // Only match real Team Directory staff cards (they always include "Login account:")
          if (!/login account:/i.test(txt)) continue;
          if (card.querySelectorAll('div[class*="rounded-xl"], div[class*="rounded-2xl"]').length > 0) continue;

          const bar = document.createElement('div');
          bar.dataset.spInjected = '1';
          bar.dataset.spStaffActions = '1';
          bar.style.cssText = 'display:flex;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid #f1f5f9;';

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.textContent = 'Edit';
          editBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:700;cursor:pointer;';
          editBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const token = getAuthToken();
            if (!token) { showToastMessage('Please sign in first.'); return; }
            const list = await fetchStaffList(token);
            const member = matchStaff(list, card.innerText || card.textContent || '');
            if (!member) { showToastMessage('Could not find this staff member in database.'); return; }
            openEditStaffModal(member, token);
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.textContent = 'Remove';
          delBtn.style.cssText = 'padding:5px 12px;border-radius:7px;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:700;cursor:pointer;';
          delBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const token = getAuthToken();
            if (!token) { showToastMessage('Please sign in first.'); return; }
            const list = await fetchStaffList(token);
            const member = matchStaff(list, card.innerText || card.textContent || '');
            if (!member) { showToastMessage('Could not find this staff member in database.'); return; }
            const okStaff = await spConfirmDialog({
              title: 'Remove Staff Member?',
              message: `Remove staff member "${member.full_name}"? This cannot be undone.`,
              confirmText: 'Remove Staff',
              danger: true,
            });
            if (!okStaff) return;
            try {
              const res = await fetch(`${SB_URL}/rest/v1/staff?id=eq.${encodeURIComponent(member.id)}`, {
                method: 'DELETE',
                headers: {
                  apikey: SB_KEY,
                  Authorization: `Bearer ${token}`,
                  Prefer: 'return=representation',
                },
              });
              if (!res.ok) {
                showToastMessage('Could not remove staff member.');
                return;
              }
              const deleted = await res.json().catch(() => []);
              if (!Array.isArray(deleted) || deleted.length === 0) {
                showToastMessage('Staff member could not be removed (owner permission required).');
                return;
              }
              card.remove();
              showToastMessage(`Removed staff member "${member.full_name}".`);
            } catch {
              showToastMessage('Network error while removing staff member.');
            }
          });

          bar.appendChild(editBtn);
          bar.appendChild(delBtn);
          card.appendChild(bar);
        }
      };

      setInterval(injectStaffActions, 1500);
    })();

    // Prevent white-screen crashes on #/tasks by showing a clean recovery panel if #root goes empty
    // and add an Edit button to every task card so users can update task details directly.
    (function guardTasksWhiteScreen() {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';

      const openEditTaskModal = async (task, token) => {
        const old = document.getElementById('sp-edit-task-backdrop');
        if (old) old.remove();

        let staffList = [];
        try {
          const sRes = await fetch(`${SB_URL}/rest/v1/staff?select=id,full_name,role_key`, {
            headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
          });
          if (sRes.ok) staffList = await sRes.json().catch(() => []);
        } catch {}
        let localAssignees = {};
        try { localAssignees = JSON.parse(localStorage.getItem('sp_task_assignees') || '{}'); } catch {}
        const currentAssignee = localAssignees[task.id] || task.assigned_staff_id || '';

        const backdrop = document.createElement('div');
        backdrop.id = 'sp-edit-task-backdrop';
        backdrop.dataset.spInjected = '1';
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif;';
        backdrop.innerHTML = `
          <div style="width:100%;max-width:440px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(15,23,42,.35);border:1px solid #e2e8f0;">
            <div style="background:#0f172a;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:15px;font-weight:800;">Edit Task</div>
                <div style="font-size:12px;color:#94a3b8;">Update title, priority, status &amp; due date</div>
              </div>
              <button type="button" id="sp-et-close" aria-label="Close" style="background:rgba(255,255,255,.12);border:0;color:#fff;width:28px;height:28px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;">×</button>
            </div>
            <form id="sp-et-form" style="padding:18px 20px;display:flex;flex-direction:column;gap:11px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Title</label>
                <input id="sp-et-title" type="text" value="${String(task.title || '').replace(/"/g, '&quot;')}" required style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13.5px;" />
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Description</label>
                <textarea id="sp-et-desc" rows="2" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;">${String(task.description || '')}</textarea>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Category</label>
                  <select id="sp-et-cat" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;background:#fff;">
                    ${['cleaning', 'housekeeping', 'maintenance', 'inspection', 'front_desk', 'other'].map((c) => `<option value="${c}" ${String(task.category || 'cleaning').toLowerCase() === c ? 'selected' : ''}>${c.replace(/_/g, ' ')}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Priority</label>
                  <select id="sp-et-prio" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;background:#fff;">
                    ${['low', 'medium', 'high', 'urgent'].map((p) => `<option value="${p}" ${String(task.priority || 'medium').toLowerCase() === p ? 'selected' : ''}>${p.charAt(0).toUpperCase() + p.slice(1)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Status</label>
                  <select id="sp-et-status" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;background:#fff;">
                    ${['pending', 'in_progress', 'completed', 'cancelled'].map((s) => `<option value="${s}" ${String(task.status || 'pending').toLowerCase() === s ? 'selected' : ''}>${s.replace(/_/g, ' ')}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Due Date</label>
                  <input id="sp-et-due" type="date" value="${String(task.due_date || '').slice(0, 10)}" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;" />
                </div>
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">Assign to Staff Member</label>
                <select id="sp-et-staff" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;background:#fff;">
                  <option value="">Unassigned</option>
                  ${(Array.isArray(staffList) ? staffList : []).map((s) => `<option value="${s.id}" ${currentAssignee === s.id ? 'selected' : ''}>${String(s.full_name || 'Staff Member').replace(/</g, '&lt;')} (${s.role_key || 'staff'})</option>`).join('')}
                </select>
              </div>
              <button type="submit" id="sp-et-save" style="margin-top:4px;padding:10px 14px;border-radius:10px;border:0;background:#0f766e;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save Task</button>
            </form>
          </div>
        `;

        backdrop.querySelector('#sp-et-close').addEventListener('click', () => backdrop.remove());
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
        backdrop.querySelector('#sp-et-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const saveBtn = backdrop.querySelector('#sp-et-save');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving…';
          const assignedId = backdrop.querySelector('#sp-et-staff').value || '';
          try {
            const map = JSON.parse(localStorage.getItem('sp_task_assignees') || '{}');
            if (assignedId) map[task.id] = assignedId;
            else delete map[task.id];
            localStorage.setItem('sp_task_assignees', JSON.stringify(map));
          } catch {}
          try {
            const res = await fetch(`${SB_URL}/rest/v1/tasks?id=eq.${encodeURIComponent(task.id)}`, {
              method: 'PATCH',
              headers: {
                apikey: SB_KEY,
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                title: backdrop.querySelector('#sp-et-title').value.trim(),
                description: backdrop.querySelector('#sp-et-desc').value.trim(),
                category: backdrop.querySelector('#sp-et-cat').value,
                priority: backdrop.querySelector('#sp-et-prio').value,
                status: backdrop.querySelector('#sp-et-status').value,
                due_date: backdrop.querySelector('#sp-et-due').value || null,
              }),
            });
            if (!res.ok) {
              showToastMessage('Could not update task.');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Task';
              return;
            }
            backdrop.remove();
            showToastMessage('Task updated! Reloading…');
            setTimeout(() => window.location.reload(), 450);
          } catch {
            showToastMessage('Network error while updating task.');
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Task';
          }
        });
        document.body.appendChild(backdrop);
      };

      const injectTaskEditButtons = () => {
        if (!/^#\/tasks/i.test(window.location.hash || '')) return;
        const cards = document.querySelectorAll('#root div[class*="rounded-xl"], #root div[class*="rounded-2xl"], #root li');
        for (const card of cards) {
          if (card.querySelector('[data-sp-edit-task]')) continue;
          if (card.closest('[role="dialog"], .fixed, [data-sp-injected]')) continue;
          const txt = (card.innerText || card.textContent || '');
          if (txt.length < 10 || txt.length > 600) continue;
          if (!/(cleaning|housekeeping|maintenance|inspection|pending|in progress|completed|low|medium|high|urgent)/i.test(txt)) continue;
          if (card.querySelectorAll('div[class*="rounded-xl"], div[class*="rounded-2xl"]').length > 0) continue;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.spInjected = '1';
          btn.dataset.spEditTask = '1';
          btn.textContent = 'Edit Task';
          btn.style.cssText = 'margin-top:8px;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:11.5px;font-weight:700;cursor:pointer;';
          btn.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const token = getAuthToken();
            if (!token) { showToastMessage('Please sign in first.'); return; }
            try {
              const res = await fetch(`${SB_URL}/rest/v1/tasks?select=id,title,description,category,priority,status,due_date`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
              });
              const tasks = res.ok ? await res.json().catch(() => []) : [];
              const lower = txt.toLowerCase();
              const match = Array.isArray(tasks) && tasks.find((t) => t.title && lower.includes(String(t.title).toLowerCase()));
              if (match) {
                openEditTaskModal(match, token);
              } else {
                showToastMessage('Could not match this task in database.');
              }
            } catch {
              showToastMessage('Network error loading task.');
            }
          });
          card.appendChild(btn);
        }
      };

      const renderFallback = () => {
        if (!/^#\/tasks/i.test(window.location.hash || '')) return;
        const root = document.getElementById('root');
        if (!root) return;
        if (root.innerText && root.innerText.trim().length > 20) return;
        if (document.getElementById('sp-tasks-recovery')) return;

        const panel = document.createElement('div');
        panel.id = 'sp-tasks-recovery';
        panel.dataset.spInjected = '1';
        panel.style.cssText = 'max-width:640px;margin:64px auto;padding:28px;border-radius:16px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 8px 32px rgba(15,23,42,.08);font-family:Inter,system-ui,sans-serif;text-align:center;';
        panel.innerHTML = `
          <div style="font-size:28px;margin-bottom:8px;">🛠️</div>
          <div style="font-size:18px;font-weight:800;color:#0f172a;margin-bottom:6px;">Tasks &amp; Maintenance</div>
          <div style="font-size:13.5px;color:#475569;margin-bottom:18px;">This view encountered a display error. You can reload the page or return to the Dashboard safely.</div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button type="button" id="sp-tr-dash" style="padding:10px 16px;border-radius:10px;border:0;background:#0f766e;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;">Back to Dashboard</button>
            <button type="button" id="sp-tr-reload" style="padding:10px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:13.5px;font-weight:700;cursor:pointer;">Reload Page</button>
          </div>
        `;
        panel.querySelector('#sp-tr-dash').addEventListener('click', () => {
          window.location.hash = '#/dashboard';
          window.location.reload();
        });
        panel.querySelector('#sp-tr-reload').addEventListener('click', () => window.location.reload());
        root.appendChild(panel);
      };

      setInterval(() => {
        renderFallback();
        injectTaskEditButtons();
      }, 1200);
    })();

    // Highlight exactly which rooms are occupied vs. available on #/rooms
    (function renderRoomOccupancyBreakdown() {
      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
      let lastKey = '';

      const load = async () => {
        if (!/^#\/(rooms|dorms|beds)/i.test(window.location.hash || '')) {
          const old = document.getElementById('sp-room-occupancy-panel');
          if (old) old.remove();
          lastKey = '';
          return;
        }
        const token = getAuthToken();
        if (!token) return;
        try {
          const hdrs = { apikey: SB_KEY, Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' };
          const [roomsRes, bedsRes, bookingsRes] = await Promise.all([
            fetch(`${SB_URL}/rest/v1/rooms?select=id,name,room_number,status,kind`, { headers: hdrs, cache: 'no-store' }),
            fetch(`${SB_URL}/rest/v1/beds?select=id,room_id,bed_number,status`, { headers: hdrs, cache: 'no-store' }),
            fetch(`${SB_URL}/rest/v1/bookings?select=id,room_id,bed_id,status,check_in_date,check_out_date&status=in.(confirmed,checked_in)`, { headers: hdrs, cache: 'no-store' }),
          ]);
          const rooms = roomsRes.ok ? await roomsRes.json().catch(() => []) : [];
          const beds = bedsRes.ok ? await bedsRes.json().catch(() => []) : [];
          const bookings = bookingsRes.ok ? await bookingsRes.json().catch(() => []) : [];
          if (!Array.isArray(rooms) || rooms.length === 0) return;

          const bedsByRoom = {};
          for (const bd of (Array.isArray(beds) ? beds : [])) {
            if (!bd.room_id) continue;
            if (!bedsByRoom[bd.room_id]) bedsByRoom[bd.room_id] = [];
            bedsByRoom[bd.room_id].push(bd);
          }

          const activeByRoomWhole = {};
          const activeByBed = {};
          for (const b of (Array.isArray(bookings) ? bookings : [])) {
            if (b.bed_id) {
              activeByBed[b.bed_id] = b;
            } else if (b.room_id) {
              activeByRoomWhole[b.room_id] = b;
            }
          }

          const todayIso = new Date().toISOString().slice(0, 10);
          const roomStates = rooms.map((r) => {
            const roomBeds = bedsByRoom[r.id] || [];
            const isDorm = r.kind === 'dormitory' || roomBeds.length > 0;
            if (isDorm && roomBeds.length > 0) {
              const occupiedBeds = roomBeds.filter((bd) => {
                const bk = activeByBed[bd.id];
                return /occupied/i.test(bd.status || '') || (bk && bk.status === 'checked_in');
              });
              const reservedBeds = roomBeds.filter((bd) => {
                const bk = activeByBed[bd.id];
                const isOcc = /occupied/i.test(bd.status || '') || (bk && bk.status === 'checked_in');
                if (isOcc) return false;
                if (/reserved/i.test(bd.status || '')) return true;
                if (bk && bk.status === 'confirmed') {
                  const ci = String(bk.check_in_date || '').slice(0, 10);
                  const co = String(bk.check_out_date || '').slice(0, 10);
                  return !ci || (ci <= todayIso && (!co || co > todayIso));
                }
                return false;
              });
              const hasWholeBooking = Boolean(activeByRoomWhole[r.id]);
              const isFull = hasWholeBooking || occupiedBeds.length >= roomBeds.length;
              const isPartial = !isFull && (occupiedBeds.length > 0 || reservedBeds.length > 0);
              return {
                room: r,
                isDorm: true,
                totalBeds: roomBeds.length,
                occupiedCount: occupiedBeds.length,
                reservedCount: reservedBeds.length,
                isOcc: isFull,
                isPartial,
                booking: activeByRoomWhole[r.id] || null,
                occupiedBedLabels: occupiedBeds.map((bd) => bd.bed_number || 'Bed'),
              };
            }
            const wholeBk = activeByRoomWhole[r.id];
            const isOcc = Boolean(wholeBk) || /occupied/i.test(r.status || '');
            return {
              room: r,
              isDorm: false,
              totalBeds: 0,
              occupiedCount: isOcc ? 1 : 0,
              reservedCount: 0,
              isOcc,
              isPartial: false,
              booking: wholeBk || null,
              occupiedBedLabels: [],
            };
          });

          const key = roomStates.map((s) => `${s.room.id}:${s.isOcc ? 'F' : s.isPartial ? 'P' : 'A'}:${s.occupiedCount}/${s.reservedCount}/${s.totalBeds}`).join('|');
          if (key === lastKey && document.getElementById('sp-room-occupancy-panel')) return;
          lastKey = key;

          const old = document.getElementById('sp-room-occupancy-panel');
          if (old) old.remove();

          const root = document.querySelector('#root main') || document.querySelector('#root');
          if (!root) return;

          const occupied = roomStates.filter((s) => s.isOcc);
          const partial = roomStates.filter((s) => s.isPartial);
          const available = roomStates.filter((s) => !s.isOcc && !s.isPartial);

          const box = document.createElement('div');
          box.id = 'sp-room-occupancy-panel';
          box.dataset.spInjected = '1';
          box.style.cssText = 'margin:16px 0;padding:16px;border-radius:14px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);font-family:Inter,system-ui,sans-serif;';

          const chip = (s) => {
            const label = s.room.room_number || s.room.name || 'Room';
            if (s.isDorm && s.totalBeds > 0) {
              const freeCount = Math.max(0, s.totalBeds - s.occupiedCount - s.reservedCount);
              const meta = s.occupiedCount > 0
                ? ` (${s.occupiedCount}/${s.totalBeds} beds occupied${s.occupiedBedLabels.length ? `: ${s.occupiedBedLabels.join(', ')}` : ''})`
                : s.reservedCount > 0
                  ? ` (${s.reservedCount}/${s.totalBeds} reserved · ${freeCount} free)`
                  : ` (${freeCount}/${s.totalBeds} beds free)`;
              const bg = s.isOcc ? '#fef2f2' : s.isPartial ? '#eff6ff' : '#f0fdf4';
              const border = s.isOcc ? '#fecaca' : s.isPartial ? '#bfdbfe' : '#bbf7d0';
              const color = s.isOcc ? '#b91c1c' : s.isPartial ? '#1d4ed8' : '#166534';
              const dot = s.isOcc ? '●' : s.isPartial ? '◐' : '○';
              return `<span style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;background:${bg};border:1px solid ${border};color:${color};font-size:12px;font-weight:700;">${dot} ${label}${meta}</span>`;
            }
            const b = s.booking;
            const dates = b && b.check_in_date ? ` (${String(b.check_in_date).slice(0, 10)} → ${String(b.check_out_date || '').slice(0, 10)})` : '';
            const bg = s.isOcc ? '#fef2f2' : '#f0fdf4';
            const border = s.isOcc ? '#fecaca' : '#bbf7d0';
            const color = s.isOcc ? '#b91c1c' : '#166534';
            return `<span style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;background:${bg};border:1px solid ${border};color:${color};font-size:12px;font-weight:700;">${s.isOcc ? '●' : '○'} ${label}${dates}</span>`;
          };

          const summaryParts = [`${occupied.length} Occupied`];
          if (partial.length > 0) summaryParts.push(`${partial.length} Partial Dorm`);
          summaryParts.push(`${available.length} Available`);

          box.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
              <div style="font-size:14px;font-weight:800;color:#0f172a;">Live Room Status Map</div>
              <div style="font-size:12px;color:#64748b;font-weight:600;">${summaryParts.join(' · ')}</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${occupied.map(chip).join('')}
              ${partial.map(chip).join('')}
              ${available.map(chip).join('')}
            </div>
          `;
          root.prepend(box);
        } catch {}
      };

      window.addEventListener('hashchange', () => { lastKey = ''; load(); });
      document.addEventListener('click', () => { setTimeout(() => { lastKey = ''; load(); }, 450); }, { passive: true });
      setInterval(load, 2000);
    })();

    // Record & render a working Billing History table on #/billing (plus Stripe invoice portal link)
    (function renderBillingHistoryPanel() {
      const HISTORY_KEY = 'sp_billing_history';
      const PLAN_PRICES = { starter: 0, professional: 56, enterprise: 149, scale: 499, sovereign: 1000 };
      const ADDON_PRICES = {
        ota_channel_pack: { name: 'Multi-Channel iCal Sync Pack', price: 19 },
        advanced_reports_pack: { name: 'Executive Report Pack', price: 29 },
        marketing_suite: { name: 'Growth Marketing Suite', price: 35 },
        website_builder_pro: { name: 'Direct Booking Site Pro', price: 24 },
        extra_property_slot: { name: 'Additional Property Slot (+1)', price: 29 },
      };

      const readHistory = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
          return Array.isArray(arr) ? arr : [];
        } catch {
          return [];
        }
      };

      const saveHistoryEntry = (entry) => {
        try {
          const arr = readHistory();
          // Avoid exact duplicates within 5 seconds of each other
          const isDup = arr.some(
            (e) =>
              e.item === entry.item &&
              e.type === entry.type &&
              Math.abs(new Date(e.date).getTime() - new Date(entry.date).getTime()) < 5000
          );
          if (!isDup) {
            arr.unshift(entry);
            localStorage.setItem(HISTORY_KEY, JSON.stringify(arr.slice(0, 500)));
          }
        } catch {}
      };

      // Capture any Stripe return right away
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('stripe_status') === 'success') {
          const planKey = String(params.get('plan') || '').toLowerCase();
          const addonKey = String(params.get('addon') || '').toLowerCase();
          const now = new Date().toISOString();
          if (planKey && PLAN_PRICES[planKey] !== undefined) {
            const name = (STRIPE_PLANS_META[planKey] && STRIPE_PLANS_META[planKey].name) || planKey;
            saveHistoryEntry({
              date: now,
              item: `${name} Plan`,
              type: 'Plan',
              amount: PLAN_PRICES[planKey],
              status: 'Paid (Test Mode)',
            });
          } else if (addonKey && ADDON_PRICES[addonKey]) {
            saveHistoryEntry({
              date: now,
              item: ADDON_PRICES[addonKey].name,
              type: 'Add-On',
              amount: ADDON_PRICES[addonKey].price,
              status: 'Paid (Test Mode)',
            });
          }
        }
      } catch {}

      const render = () => {
        if (!/^#\/billing/i.test(window.location.hash || '')) {
          const old = document.getElementById('sp-billing-history-panel');
          if (old) old.remove();
          return;
        }
        const root = document.querySelector('#root main') || document.querySelector('#root');
        if (!root) return;

        // Hide React's duplicate empty "Billing History" card so only one Billing History table appears
        const allDivs = document.querySelectorAll('#root div');
        for (const d of allDivs) {
          if (d.closest('[data-sp-injected]')) continue;
          if (d.children && d.children.length > 0) continue;
          if (/^billing history$/i.test((d.textContent || '').trim())) {
            const card = d.closest('div[class*="rounded-xl"], div[class*="rounded-2xl"], div[class*="border"]');
            if (card && !card.closest('[data-sp-injected]')) {
              card.style.display = 'none';
            }
          }
        }

        if (document.getElementById('sp-billing-history-panel')) return;

        const history = readHistory();
        const activePlan = String(localStorage.getItem('sp_active_plan') || '').toLowerCase();
        const rows = history.length > 0
          ? history
          : (activePlan && activePlan !== 'starter' && PLAN_PRICES[activePlan] !== undefined
            ? [{
                date: new Date().toISOString(),
                item: `${(STRIPE_PLANS_META[activePlan] && STRIPE_PLANS_META[activePlan].name) || activePlan} Plan`,
                type: 'Plan',
                amount: PLAN_PRICES[activePlan],
                status: 'Active (Test Mode)',
              }]
            : []);

        const box = document.createElement('div');
        box.id = 'sp-billing-history-panel';
        box.dataset.spInjected = '1';
        box.style.cssText = 'margin:20px 0;padding:18px;border-radius:14px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.05);font-family:Inter,system-ui,sans-serif;';

        const head = document.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;';
        head.innerHTML = `
          <div>
            <div style="font-size:15px;font-weight:800;color:#0f172a;">Billing History</div>
            <div style="font-size:12px;color:#64748b;">Recent Stripe test plan &amp; add-on payments</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <a href="${STRIPE_CUSTOMER_PORTAL_URL}" target="_blank" rel="noopener noreferrer" id="sp-bh-payment-method" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid #0f766e;background:#0f766e;color:#fff;font-size:12px;font-weight:600;text-decoration:none;cursor:pointer;">Change Payment Method &rarr;</a>
            <button type="button" id="sp-bh-csv" style="padding:6px 11px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Export CSV</button>
          </div>
        `;
        box.appendChild(head);

        if (rows.length === 0) {
          const empty = document.createElement('div');
          empty.style.cssText = 'font-size:13px;color:#64748b;padding:14px;border-radius:10px;background:#f8fafc;border:1px dashed #cbd5e1;text-align:center;';
          empty.textContent = 'No payments yet — completed Stripe test payments will appear here automatically.';
          box.appendChild(empty);
        } else {
          const tableWrap = document.createElement('div');
          tableWrap.style.cssText = 'overflow-x:auto;';
          const bodyHtml = rows.map((r) => `
            <tr style="border-top:1px solid #f1f5f9;">
              <td style="padding:9px 8px;font-size:12.5px;color:#475569;white-space:nowrap;">${new Date(r.date).toLocaleDateString()}</td>
              <td style="padding:9px 8px;font-size:12.5px;font-weight:700;color:#0f172a;">${r.item}</td>
              <td style="padding:9px 8px;font-size:12px;color:#64748b;">${r.type}</td>
              <td style="padding:9px 8px;font-size:12.5px;font-weight:700;color:#0f766e;">$${Number(r.amount || 0).toFixed(2)}</td>
              <td style="padding:9px 8px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-size:11px;font-weight:700;">${r.status}</span></td>
            </tr>
          `).join('');
          tableWrap.innerHTML = `
            <table style="width:100%;border-collapse:collapse;text-align:left;">
              <thead>
                <tr style="font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;">
                  <th style="padding:6px 8px;">Date</th>
                  <th style="padding:6px 8px;">Item</th>
                  <th style="padding:6px 8px;">Type</th>
                  <th style="padding:6px 8px;">Amount</th>
                  <th style="padding:6px 8px;">Status</th>
                </tr>
              </thead>
              <tbody>${bodyHtml}</tbody>
            </table>
          `;
          box.appendChild(tableWrap);
        }

        const csvBtn = box.querySelector('#sp-bh-csv');
        if (csvBtn) {
          csvBtn.addEventListener('click', () => {
            const lines = ['Date,Item,Type,Amount,Status'];
            for (const r of rows) {
              lines.push(`"${new Date(r.date).toISOString()}","${String(r.item).replace(/"/g, '""')}","${r.type}","${Number(r.amount || 0).toFixed(2)}","${r.status}"`);
            }
            const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'staypilot-billing-history.csv';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
            showToastMessage('Billing history CSV downloaded!');
          });
        }

        root.appendChild(box);

        // Place "Cancel Membership" right inside the Active/Current Plan area on #/billing
        const existingActiveCancel = document.getElementById('sp-active-plan-cancel');
        if (activePlan && activePlan !== 'starter') {
          if (!existingActiveCancel) {
            const candidates = Array.from(document.querySelectorAll('#root button, #root span, #root div'));
            const badge = candidates.find((el) => {
              if (el.closest('[data-sp-injected]')) return false;
              const txt = (el.textContent || '').trim();
              return /^(current plan|active plan)$/i.test(txt) && el.children.length === 0;
            });
            if (badge && badge.parentElement) {
              const row = badge.parentElement;
              row.style.display = 'inline-flex';
              row.style.alignItems = 'center';
              row.style.gap = '8px';
              row.style.flexWrap = 'nowrap';
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.id = 'sp-active-plan-cancel';
              btn.dataset.spInjected = '1';
              btn.textContent = 'Cancel Membership';
              btn.style.cssText = 'padding:5px 11px;border-radius:8px;border:1px solid #dc2626;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;';
              btn.addEventListener('click', () => openStripeTestCheckout('starter', btn));
              row.appendChild(btn);
            }
          }
        } else if (existingActiveCancel) {
          existingActiveCancel.remove();
        }
      };

      setInterval(render, 1800);
    })();

    // Show a working Active Add-Ons launcher panel on #/billing for unlocked add-ons
    (function renderActiveAddOnsHub() {
      const ADDON_FEATURES = {
        ao_ota: {
          name: 'Multi-Channel iCal Sync Pack',
          desc: 'Sync Booking.com, Airbnb, Expedia, Vrbo & Hostelworld calendars.',
          cta: 'Open Properties & Channels',
          action: () => { window.location.hash = '#/properties'; },
        },
        ao_rep: {
          name: 'Executive Report Pack',
          desc: 'Weekly & monthly PDF/CSV investor summaries & GOPPAR benchmarks.',
          cta: 'Open Exec Stats & Reports',
          action: () => {
            if (typeof openExecStats === 'function') openExecStats();
            else window.location.hash = '#/analytics';
          },
        },
        ao_mkt: {
          name: 'Growth Marketing Suite',
          desc: 'Seasonal campaigns, abandoned-booking recovery & loyalty offers.',
          cta: 'Open Marketing',
          action: () => { window.location.hash = '#/marketing'; },
        },
        ao_web: {
          name: 'Direct Booking Site Pro',
          desc: 'Custom branding, hero gallery, promo codes & 0% commission widget.',
          cta: 'Open Site Settings',
          action: () => { window.location.hash = '#/settings'; },
        },
        ao_slot: {
          name: 'Additional Property Slot (+1)',
          desc: 'Add an extra active property with full analytics & housekeeping.',
          cta: 'Add / Manage Property',
          action: () => { window.location.hash = '#/properties'; },
        },
      };

      const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
      const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
      let lastKey = '';

      const loadAndRender = async () => {
        if (!/^#\/billing/i.test(window.location.hash || '')) {
          const old = document.getElementById('sp-active-addons-hub');
          if (old) old.remove();
          lastKey = '';
          return;
        }
        const token = getAuthToken();
        if (!token) return;
        try {
          const res = await fetch(`${SB_URL}/rest/v1/organizations?select=active_add_ons`, {
            headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
          });
          if (!res.ok) return;
          const orgs = await res.json().catch(() => []);
          const list = Array.isArray(orgs) && orgs[0] && Array.isArray(orgs[0].active_add_ons)
            ? orgs[0].active_add_ons.filter((id) => ADDON_FEATURES[id])
            : [];
          const key = list.slice().sort().join(',');
          if (key === lastKey && document.getElementById('sp-active-addons-hub')) return;
          lastKey = key;

          const existing = document.getElementById('sp-active-addons-hub');
          if (existing) existing.remove();
          if (list.length === 0) return;

          const root = document.querySelector('#root main') || document.querySelector('#root');
          if (!root) return;

          const box = document.createElement('div');
          box.id = 'sp-active-addons-hub';
          box.dataset.spInjected = '1';
          box.style.cssText = 'margin:16px 0;padding:16px;border-radius:14px;border:1px solid #bbf7d0;background:#f0fdf4;font-family:Inter,system-ui,sans-serif;';

          const heading = document.createElement('div');
          heading.style.cssText = 'font-size:14px;font-weight:700;color:#166534;margin-bottom:10px;';
          heading.textContent = `Active Add-Ons (${list.length}) — Ready to Use`;
          box.appendChild(heading);

          const grid = document.createElement('div');
          grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;';

          for (const id of list) {
            const info = ADDON_FEATURES[id];
            const card = document.createElement('div');
            card.style.cssText = 'background:#fff;border:1px solid #dcfce7;border-radius:10px;padding:12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;';

            const title = document.createElement('div');
            title.style.cssText = 'font-size:13px;font-weight:700;color:#0f172a;';
            title.textContent = info.name;
            card.appendChild(title);

            const desc = document.createElement('div');
            desc.style.cssText = 'font-size:12px;color:#475569;line-height:1.4;';
            desc.textContent = info.desc;
            card.appendChild(desc);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.style.cssText = 'padding:7px 10px;border-radius:8px;border:0;background:#166534;color:#fff;font-size:12px;font-weight:600;cursor:pointer;';
            btn.textContent = `${info.cta} →`;
            btn.addEventListener('click', info.action);
            card.appendChild(btn);

            grid.appendChild(card);
          }

          box.appendChild(grid);
          root.prepend(box);
        } catch {}
      };

      setInterval(loadAndRender, 2000);
    })();

    // Replace confusing raw JWT expiration error messages with a clear human message
    (function humanizeJwtErrors() {
      const replaceJwtText = () => {
        const nodes = document.querySelectorAll('div, span, p, li');
        for (const el of nodes) {
          if (el.children && el.children.length > 0) continue;
          const t = (el.textContent || '').trim();
          if (/invalid jwt|token has invalid claims|token is expired/i.test(t)) {
            el.textContent = 'Your login session has expired. Please sign out and sign back in to continue.';
          }
        }
      };
      setInterval(replaceJwtText, 1000);
    })();

    // Intercept React's add-on purchase & deactivate buttons:
    // - Activating opens the Stripe Test Payment Link (monthly subscription).
    // - Deactivating removes the add-on from Supabase and opens Stripe Customer Portal to cancel billing.
    document.addEventListener(
      'click',
      (ev) => {
        if (!ev.target || typeof ev.target.closest !== 'function') return;
        const btn = ev.target.closest('button');
        if (!btn || btn.disabled) return;
        const label = (btn.innerText || btn.textContent || '').trim();
        const card = btn.closest('div[class*="border"], div[class*="rounded"], article, section');
        if (!card) return;
        const cardText = (card.innerText || card.textContent || '').toLowerCase();
        const matchedAddon = Object.entries(STRIPE_ADDON_LINKS).find(([, info]) =>
          cardText.includes(info.name.toLowerCase())
        );
        if (!matchedAddon) return;

        const [addonKey, info] = matchedAddon;
        const ADDON_KEY_TO_ID = {
          ota_channel_pack: 'ao_ota',
          advanced_reports_pack: 'ao_rep',
          marketing_suite: 'ao_mkt',
          website_builder_pro: 'ao_web',
          extra_property_slot: 'ao_slot',
        };

        // Deactivating opens the Stripe Customer Portal so the user can cancel the subscription in Stripe too
        if (/^(deactivate|cancel|remove|disable)\b/i.test(label)) {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          spConfirmDialog({
            title: `Deactivate ${info.name}?`,
            message: `This will remove "${info.name}" from StayPilot and open the Stripe Customer Portal so you can cancel the monthly subscription.`,
            confirmText: 'Open Stripe Portal →',
            danger: true,
            linkUrl: STRIPE_CUSTOMER_PORTAL_URL,
          }).then((okDeact) => {
            if (!okDeact) return;
            const addonId = ADDON_KEY_TO_ID[addonKey];
            const token = getAuthToken();
            if (token && addonId) {
              const SB_URL = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';
              const SB_KEY = 'sb_publishable_Ar5pKq2Sc9Ov6uvNBctweQ_J48-hdmV';
              fetch(`${SB_URL}/rest/v1/organizations?select=id,active_add_ons`, {
                headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
              })
                .then((r) => r.json())
                .then((orgs) => {
                  const org = Array.isArray(orgs) && orgs[0];
                  if (!org) return;
                  const cur = Array.isArray(org.active_add_ons) ? org.active_add_ons : [];
                  const next = cur.filter((id) => id !== addonId && id !== addonKey);
                  return fetch(`${SB_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(org.id)}`, {
                    method: 'PATCH',
                    headers: {
                      apikey: SB_KEY,
                      Authorization: `Bearer ${token}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ active_add_ons: next }),
                  });
                })
                .then(() => {
                  showToastMessage(`${info.name} deactivated — cancel billing in the Stripe tab that opened.`);
                  setTimeout(() => window.location.reload(), 800);
                })
                .catch(() => {
                  showToastMessage('Opened Stripe portal to cancel your subscription.');
                });
            } else {
              showToastMessage('Opened Stripe portal to cancel your subscription.');
            }
          });
          return;
        }
        if (/^(active|added)/i.test(label)) return;
        if (!/\b(activate|add|enable|buy|subscribe|get|unlock)\b/i.test(label)) return;

        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
        let targetUrl = info.url;
        try {
          const token = getAuthToken();
          if (token && token.split('.').length === 3) {
            const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            if (payload && payload.sub) {
              targetUrl = `${info.url}?client_reference_id=${encodeURIComponent(payload.sub)}`;
            }
          }
        } catch {}
        spConfirmDialog({
          title: `Subscribe — ${info.name}`,
          message: `Subscribe to "${info.name}" (Monthly)?\n\nYou can deactivate it anytime to open the Stripe portal and cancel billing.`,
          confirmText: 'Open Stripe Checkout →',
          linkUrl: targetUrl,
        });
      },
      true
    );

    // Intercept React's native "Switch to Professional / Enterprise / Starter" buttons
    // so clicking any plan opens the Stripe Test Checkout modal first.
    document.addEventListener(
      'click',
      (ev) => {
        if (!ev.target || typeof ev.target.closest !== 'function') return;
        if (ev.target.closest('#sp-stripe-backdrop')) return;
        const btn = ev.target.closest('button, a');
        if (!btn || btn.disabled) return;
        const label = (btn.innerText || btn.textContent || '').trim();
        let targetPlan = null;
        if (/^(switch to|upgrade to|choose|select)\s+(starter|free)\b/i.test(label)) {
          targetPlan = 'starter';
        } else if (/^(switch to|upgrade to|choose|select)\s+professional\b/i.test(label)) {
          targetPlan = 'professional';
        } else if (/^(switch to|upgrade to|choose|select)\s+enterprise\b/i.test(label)) {
          targetPlan = 'enterprise';
        } else if (/^(switch to|upgrade to|choose|select)\s+chain scale\b/i.test(label)) {
          targetPlan = 'scale';
        } else if (/^(switch to|upgrade to|choose|select)\s+global sovereign\b/i.test(label)) {
          targetPlan = 'sovereign';
        }
        if (targetPlan) {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          openStripeTestCheckout(targetPlan, btn);
        }
      },
      true
    );
    showPendingToast();
    window.addEventListener(
      'scroll',
      () => {
        updateScrollBar();
        updateHeroParallax();
      },
      { passive: true }
    );
    window.addEventListener('hashchange', () => {
      cleanupInjected();
      setTimeout(() => {
        applyRouteEntrance();
        runScan();
      }, 90);
    });

    const root = document.getElementById('root');
    if (root && typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.addedNodes && m.addedNodes.length > 0 && !isOnlySpInjectedMutation(m)) {
            scheduleScan();
            return;
          }
        }
      });
      mo.observe(root, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

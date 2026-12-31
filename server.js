import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');

// Baseline security headers (keep framing allowed for preview embeds; allow same-origin camera for ID capture)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Helper: clamp HTTP status codes and check same-origin on browser state-changing requests
function safeHttpStatus(status, fallback = 500) {
  const n = Number(status);
  return Number.isInteger(n) && n >= 400 && n < 600 ? n : fallback;
}

function enforceSameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const origin = req.get('origin');
  if (!origin) return next();
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (!host) return next();
  try {
    const originHost = new URL(origin).host.toLowerCase();
    if (originHost === host) return next();
  } catch {
    // Invalid Origin header falls through to 403
  }
  return res.status(403).json({ error: 'Cross-origin request blocked.', code: 'FORBIDDEN_ORIGIN' });
}

// Lightweight sliding-window rate limiter for AI & plan mutation endpoints
const apiRateStore = new Map();
function createRateLimiter({ maxRequests, windowMs, prefix }) {
  return (req, res, next) => {
    const auth = req.get('authorization') || '';
    const keyPart = auth ? auth.slice(-24) : (req.ip || req.socket?.remoteAddress || 'anon');
    const key = `${prefix}:${keyPart}`;
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = apiRateStore.get(key) || [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests in a short window. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
    }
    recent.push(now);
    apiRateStore.set(key, recent);
    if (apiRateStore.size > 5000) {
      for (const [k, list] of apiRateStore.entries()) {
        if (!list.length || list[list.length - 1] <= cutoff) {
          apiRateStore.delete(k);
        }
      }
    }
    return next();
  };
}

const aiRateLimiter = createRateLimiter({ maxRequests: 30, windowMs: 60_000, prefix: 'ai' });
const planRateLimiter = createRateLimiter({ maxRequests: 15, windowMs: 60_000, prefix: 'plan' });

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Fixed Supabase project origin (prevents SSRF)
const SUPABASE_ORIGIN = 'https://tpvnrvqjuawsmufxxzwk.supabase.co';

function loadSupabasePublishableKey() {
  if (process.env.SUPABASE_PUBLISHABLE_KEY) {
    return process.env.SUPABASE_PUBLISHABLE_KEY.trim();
  }
  try {
    const assetsDir = path.join(__dirname, 'assets');
    const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
    for (const f of files) {
      const src = fs.readFileSync(path.join(assetsDir, f), 'utf8');
      const m = src.match(/sb_publishable_[A-Za-z0-9_-]+/);
      if (m) return m[0];
    }
  } catch {
    // Ignore read error — auth verification will report unavailable cleanly
  }
  return '';
}

const SUPABASE_PUBLISHABLE_KEY = loadSupabasePublishableKey();

// Analytics tier & capability definitions across all 5 StayPilot plans
const PLAN_LIMITS = {
  starter: { name: 'Starter', priceUsd: 0, multiProperty: false, statsTier: 0 },
  professional: { name: 'Professional', priceUsd: 19, multiProperty: false, statsTier: 1 },
  enterprise: { name: 'Enterprise', priceUsd: 101, multiProperty: true, statsTier: 2 },
  scale: { name: 'Chain Scale', priceUsd: 599, multiProperty: true, statsTier: 3 },
  sovereign: { name: 'Global Sovereign', priceUsd: 1999, multiProperty: true, statsTier: 4 },
};

const RUNTIME_DATA_DIR = path.join(__dirname, '.staypilot-data');
const QR_SECRET_FILE = path.join(RUNTIME_DATA_DIR, 'qr-secret.key');

function ensureRuntimeDataDir() {
  try {
    fs.mkdirSync(RUNTIME_DATA_DIR, { recursive: true, mode: 0o700 });
  } catch {
    // Non-fatal: falls back to in-memory only if filesystem is read-only
  }
}

const PREMIUM_PLANS = [
  {
    key: 'scale',
    name: 'Chain Scale',
    badge: 'Regional Chains & Groups',
    monthlyPriceUsd: 599,
    annualPriceUsd: 479,
    monthlyPriceInr: 49999,
    statsLabel: 'Forecasting & Cohort Analytics',
    description: 'High-volume revenue & operations suite for hotel chains, resort groups & 25–100+ property operators.',
    features: [
      'Everything in Enterprise (unlimited properties, rooms & staff)',
      'Tier 3/4 Analytics: 30/60/90-day scenario forecasting (Conservative / Base / Upside)',
      'Booking lead-time distribution & channel commission savings analytics',
      'Multi-property performance ranking & efficiency scoring',
      'Printable PDF reports, CSV exports & offline-ready QR check-in queue',
      'Automated OTA rate-parity monitoring & group P&L consolidation',
      'Bi-directional ERP / accounting sync & dedicated webhooks cluster',
      'Dedicated onboarding engineer & 10-minute priority SLA',
    ],
  },
  {
    key: 'sovereign',
    name: 'Global Sovereign',
    badge: 'Institutional & Luxury Flagships',
    monthlyPriceUsd: 1999,
    annualPriceUsd: 1599,
    monthlyPriceInr: 165999,
    statsLabel: 'Boardroom & Anomaly Intelligence',
    description: 'Flagship global hospitality suite with health scoring, anomaly detection & executive boardroom reporting.',
    features: [
      'Everything in Chain Scale (full portfolio governance & scale)',
      'Executive Portfolio Health Index (0–100 composite score) & concentration risk',
      'Automated Risk & Anomaly Detection Engine (expense spikes, AR, cancellations)',
      'One-click Owner & Investor Boardroom report exports (.md, .csv & Print PDF)',
      'Printable guest QR welcome passes & verified ID capture workflows',
      'White-label native guest experience & multi-entity treasury waterfall payouts',
      'Custom SSO/SAML 2.0, SOC-2 audit log packs & data-residency support',
      'Dedicated solutions architect & 5-minute 24/7 war-room SLA',
    ],
  },
];

function assertSafeUpstreamPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) {
    const err = new Error('Invalid upstream request path.');
    err.status = 400;
    throw err;
  }
}

async function supabaseFetch(pathname, accessToken) {
  assertSafeUpstreamPath(pathname);
  const url = `${SUPABASE_ORIGIN}${pathname}`;
  const res = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('[Supabase GET Error]', res.status, pathname.split('?')[0], errText.slice(0, 200));
    const err = new Error(
      res.status === 401 || res.status === 403
        ? 'Session expired or access denied.'
        : `Account service request failed (${res.status}).`
    );
    err.status = safeHttpStatus(res.status, 502);
    throw err;
  }
  return res.json();
}

async function supabasePatch(pathname, accessToken, body) {
  assertSafeUpstreamPath(pathname);
  const url = `${SUPABASE_ORIGIN}${pathname}`;
  const res = await fetch(url, {
    method: 'PATCH',
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = new Error(
      res.status === 401 || res.status === 403
        ? 'You do not have permission to make this change.'
        : 'Could not save the update right now. Please try again.'
    );
    err.status = safeHttpStatus(res.status, 502);
    throw err;
  }
  return res.json();
}

function extractBearerToken(req) {
  const header = req.get('authorization') || '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

async function resolveCallerContext(req) {
  const token = extractBearerToken(req);
  if (!token) {
    const err = new Error('Please sign in to continue.');
    err.status = 401;
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  if (!SUPABASE_PUBLISHABLE_KEY) {
    const err = new Error('Account verification service is unavailable.');
    err.status = 503;
    err.code = 'AUTH_UNAVAILABLE';
    throw err;
  }

  let user;
  try {
    user = await supabaseFetch('/auth/v1/user', token);
  } catch (e) {
    const err = new Error('Your session expired. Please sign in again.');
    err.status = 401;
    err.code = 'SESSION_EXPIRED';
    throw err;
  }

  const userId = user?.id;
  if (!userId) {
    const err = new Error('Invalid user session.');
    err.status = 401;
    err.code = 'UNAUTHORIZED';
    throw err;
  }

  async function fetchSupabaseWithRetry(pathname) {
    try {
      return await supabaseFetch(pathname, token);
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403 || err.status === 400)) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 180));
      return supabaseFetch(pathname, token);
    }
  }

  let profile = null;
  let orgLookupFailed = false;
  try {
    const profiles = await fetchSupabaseWithRetry(
      `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`
    );
    profile = Array.isArray(profiles) ? profiles[0] : null;
  } catch (err) {
    if (err && (err.status === 401 || err.status === 403)) throw err;
    orgLookupFailed = true;
  }

  let org = null;
  if (profile?.organization_id) {
    try {
      const orgs = await fetchSupabaseWithRetry(
        `/rest/v1/organizations?id=eq.${encodeURIComponent(profile.organization_id)}&select=*`
      );
      org = Array.isArray(orgs) ? orgs[0] : null;
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) throw err;
      orgLookupFailed = true;
    }
  }
  if (!org) {
    try {
      const owned = await fetchSupabaseWithRetry(
        `/rest/v1/organizations?owner_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
      );
      org = Array.isArray(owned) ? owned[0] : null;
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) throw err;
      orgLookupFailed = true;
    }
  }

  if (!org && orgLookupFailed) {
    const err = new Error('Could not verify your organization plan right now. Please try again.');
    err.status = 503;
    err.code = 'ORG_LOOKUP_FAILED';
    throw err;
  }

  const rawPlan = String(org?.plan_key || 'starter').toLowerCase();
  const planKey = Object.prototype.hasOwnProperty.call(PLAN_LIMITS, rawPlan) ? rawPlan : 'starter';
  const orgId = org?.id || `user:${userId}`;

  return {
    token,
    userId,
    orgId,
    orgName: org?.name || 'Your Organization',
    isOwner: Boolean(org && org.owner_id && org.owner_id === userId),
    planKey,
    limits: PLAN_LIMITS[planKey],
  };
}

function summarizeStatusCounts(items) {
  const counts = {};
  if (!Array.isArray(items)) return counts;
  for (const item of items) {
    const key = String(item?.status || 'unknown').toLowerCase();
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

async function fetchOperationalSnapshot(ctx, preferredPropertyName) {
  if (!ctx.orgId || ctx.orgId.startsWith('user:')) return null;
  const encodedOrg = encodeURIComponent(ctx.orgId);

  const [properties, rooms, bookings, staff, expenses, tasks, maintenance] = await Promise.all([
    supabaseFetch(`/rest/v1/properties?organization_id=eq.${encodedOrg}&select=id,name,property_type,city,country,currency`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/rooms?organization_id=eq.${encodedOrg}&select=id,property_id,status`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/bookings?organization_id=eq.${encodedOrg}&select=id,property_id,status,nights,total_price,paid_amount,source,check_in_date`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/staff?organization_id=eq.${encodedOrg}&select=id,property_id`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/expenses?organization_id=eq.${encodedOrg}&select=id,property_id,category_name,amount`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/tasks?organization_id=eq.${encodedOrg}&select=id,property_id,status,priority`, ctx.token).catch(() => []),
    supabaseFetch(`/rest/v1/maintenance_requests?organization_id=eq.${encodedOrg}&select=id,property_id,status,priority`, ctx.token).catch(() => []),
  ]);

  const props = Array.isArray(properties) ? properties : [];
  if (!props.length) return { propertyCount: 0, summary: 'No properties added yet.' };

  const calcMetrics = (rList, bList, eList, tList, mList) => {
    const active = bList.filter((b) => !['cancelled', 'no_show'].includes(String(b.status || '').toLowerCase()));
    const cancelled = bList.length - active.length;
    const grossRev = active.reduce((s, b) => s + (Number(b.total_price) || 0), 0);
    const collected = active.reduce((s, b) => s + (Number(b.paid_amount) || 0), 0);
    const totalNights = active.reduce((s, b) => s + Math.max(1, Number(b.nights) || 1), 0);
    const totalExp = eList.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const roomDays = Math.max(1, rList.length * 30);
    const occPct = Math.min(100, Math.round((totalNights / roomDays) * 100));
    const adr = totalNights > 0 ? Math.round((grossRev / totalNights) * 100) / 100 : 0;
    const revpar = Math.round((grossRev / roomDays) * 100) / 100;
    const openTasks = tList.filter((t) => String(t.status || '').toLowerCase() !== 'completed').length;
    const openMaint = mList.filter((m) => String(m.status || '').toLowerCase() !== 'resolved').length;
    const channels = {};
    for (const b of active) {
      const ch = String(b.source || 'direct').toLowerCase();
      channels[ch] = (channels[ch] || 0) + 1;
    }
    return {
      activeCount: active.length,
      cancelled,
      grossRev: Math.round(grossRev * 100) / 100,
      collected: Math.round(collected * 100) / 100,
      balanceDue: Math.max(0, Math.round((grossRev - collected) * 100) / 100),
      totalExp: Math.round(totalExp * 100) / 100,
      netProfit: Math.round((grossRev - totalExp) * 100) / 100,
      totalNights,
      occPct,
      adr,
      revpar,
      openTasks,
      openMaint,
      channels,
    };
  };

  const allRooms = Array.isArray(rooms) ? rooms : [];
  const allBookings = Array.isArray(bookings) ? bookings : [];
  const allStaff = Array.isArray(staff) ? staff : [];
  const allExpenses = Array.isArray(expenses) ? expenses : [];
  const allTasks = Array.isArray(tasks) ? tasks : [];
  const allMaint = Array.isArray(maintenance) ? maintenance : [];

  if (!ctx.limits.multiProperty) {
    const chosen =
      (preferredPropertyName && props.find((p) => p.name?.toLowerCase() === preferredPropertyName.toLowerCase())) ||
      props[0];
    const pRooms = allRooms.filter((r) => r.property_id === chosen.id);
    const pBookings = allBookings.filter((b) => b.property_id === chosen.id);
    const pStaff = allStaff.filter((s) => s.property_id === chosen.id);
    const pExp = allExpenses.filter((e) => e.property_id === chosen.id);
    const pTasks = allTasks.filter((t) => t.property_id === chosen.id);
    const pMaint = allMaint.filter((m) => m.property_id === chosen.id);
    const m = calcMetrics(pRooms, pBookings, pExp, pTasks, pMaint);
    const cur = chosen.currency || 'USD';
    return {
      propertyCount: 1,
      summary: [
        `Scope: Single property (${ctx.limits.name} plan)`,
        `Property: ${chosen.name || 'Unnamed'} (${chosen.property_type || 'accommodation'}, ${chosen.city || 'N/A'} ${chosen.country || ''}, ${cur})`,
        `Rooms: ${pRooms.length} total | Statuses: ${JSON.stringify(summarizeStatusCounts(pRooms))}`,
        `Bookings: ${pBookings.length} total (${m.activeCount} active, ${m.cancelled} cancelled) | Channels: ${JSON.stringify(m.channels)}`,
        `Financials (${cur}): Gross ${m.grossRev}, Collected ${m.collected}, Balance Due ${m.balanceDue}, Expenses ${m.totalExp}, Net ${m.netProfit}`,
        `KPIs: Occupancy ~${m.occPct}%, ADR ${cur} ${m.adr}, RevPAR ${cur} ${m.revpar}, Booked Nights ${m.totalNights}`,
        `Operations: ${pStaff.length} staff, ${m.openTasks} open tasks, ${m.openMaint} open maintenance issues`,
      ].join('\n'),
    };
  }

  const mAll = calcMetrics(allRooms, allBookings, allExpenses, allTasks, allMaint);
  const baseCur = props[0]?.currency || 'USD';
  const lines = [
    `Scope: Full Multi-Property Portfolio (${props.length} properties, ${ctx.limits.name} plan)`,
    `Portfolio Rooms: ${allRooms.length} | Statuses: ${JSON.stringify(summarizeStatusCounts(allRooms))}`,
    `Portfolio Bookings: ${allBookings.length} (${mAll.activeCount} active, ${mAll.cancelled} cancelled) | Channels: ${JSON.stringify(mAll.channels)}`,
    `Portfolio Financials (${baseCur}): Gross ${mAll.grossRev}, Collected ${mAll.collected}, Balance Due ${mAll.balanceDue}, Expenses ${mAll.totalExp}, Net ${mAll.netProfit}`,
    `Portfolio KPIs: Occupancy ~${mAll.occPct}%, ADR ${baseCur} ${mAll.adr}, RevPAR ${baseCur} ${mAll.revpar}`,
    `Portfolio Ops: ${allStaff.length} staff, ${mAll.openTasks} open tasks, ${mAll.openMaint} open maintenance issues`,
    'Per-property breakdown:',
  ];

  for (const p of props.slice(0, 20)) {
    const pRooms = allRooms.filter((r) => r.property_id === p.id);
    const pBookings = allBookings.filter((b) => b.property_id === p.id);
    const pExp = allExpenses.filter((e) => e.property_id === p.id);
    const pTasks = allTasks.filter((t) => t.property_id === p.id);
    const pMaint = allMaint.filter((m) => m.property_id === p.id);
    const mp = calcMetrics(pRooms, pBookings, pExp, pTasks, pMaint);
    lines.push(
      `- ${p.name || 'Unnamed'} (${p.property_type || 'accommodation'}, ${p.city || 'N/A'}, ${p.currency || 'USD'}): ${pRooms.length} rooms, ${mp.activeCount} active bookings, rev ${mp.grossRev}, exp ${mp.totalExp}, net ${mp.netProfit}, occ ~${mp.occPct}%, ${mp.openTasks} open tasks, ${mp.openMaint} open maint`
    );
  }

  return {
    propertyCount: props.length,
    summary: lines.join('\n'),
  };
}

// ---------- Account Plan & Status Route (No external API required) ----------
app.use('/api/ai', enforceSameOrigin, aiRateLimiter, express.json({ limit: '16kb' }));

app.get('/api/ai/status', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    let propertyCount = 0;
    try {
      const snap = await fetchOperationalSnapshot(ctx, '');
      propertyCount = snap?.propertyCount || 0;
    } catch {
      propertyCount = 0;
    }
    return res.json({
      authenticated: true,
      orgName: ctx.orgName,
      planKey: ctx.planKey,
      planName: ctx.limits.name,
      statsTier: ctx.limits.statsTier,
      multiPropertyContext: ctx.limits.multiProperty,
      propertyCount,
      premiumPlans: PREMIUM_PLANS,
    });
  } catch (err) {
    return res.status(err.status || 401).json({
      authenticated: false,
      error: err.message,
      code: err.code || 'UNAUTHORIZED',
      premiumPlans: PREMIUM_PLANS,
    });
  }
});

// ---------- Stripe Test Payment System (All 5 StayPilot Plans) ----------
// Supports real Stripe Checkout (test mode) when STRIPE_SECRET_KEY is set,
// and falls back cleanly to a built-in simulated Stripe test-card checkout.
const STRIPE_SECRET_KEY = String(process.env.STRIPE_SECRET_KEY || '').trim();
const STRIPE_PUBLISHABLE_KEY = String(process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
const STRIPE_TEST_CARDS = {
  '4242424242424242': { status: 'succeeded', brand: 'Visa', last4: '4242', label: 'Success (Visa)' },
  '4000002500003155': { status: 'succeeded', brand: 'Visa', last4: '3155', label: 'Success (3DS / Visa)' },
  '5555555555554444': { status: 'succeeded', brand: 'Mastercard', last4: '4444', label: 'Success (Mastercard)' },
  '4000000000000002': { status: 'declined', brand: 'Visa', last4: '0002', declineCode: 'generic_decline', label: 'Card Declined' },
  '4000000000009995': { status: 'declined', brand: 'Visa', last4: '9995', declineCode: 'insufficient_funds', label: 'Insufficient Funds' },
  '4000000000000069': { status: 'declined', brand: 'Visa', last4: '0069', declineCode: 'expired_card', label: 'Expired Card' },
};

app.use('/api/stripe', enforceSameOrigin, planRateLimiter, express.json({ limit: '16kb' }));

app.get('/api/stripe/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const liveStripeConfigured = /^sk_(test|live)_/.test(STRIPE_SECRET_KEY);
  return res.json({
    mode: liveStripeConfigured ? (STRIPE_SECRET_KEY.startsWith('sk_live_') ? 'live' : 'stripe_test') : 'simulated_test',
    publishableKey: STRIPE_PUBLISHABLE_KEY || null,
    plans: Object.entries(PLAN_LIMITS).map(([key, plan]) => ({
      key,
      name: plan.name,
      priceUsd: plan.priceUsd,
      statsTier: plan.statsTier,
      multiProperty: plan.multiProperty,
    })),
    testCards: [
      { number: '4242 4242 4242 4242', result: 'Succeeds (Visa)' },
      { number: '5555 5555 5555 4444', result: 'Succeeds (Mastercard)' },
      { number: '4000 0000 0000 0002', result: 'Declined (generic)' },
      { number: '4000 0000 0000 9995', result: 'Declined (insufficient funds)' },
    ],
  });
});

app.post('/api/stripe/create-checkout-session', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const planKey = String(req.body?.planKey || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'monthly').trim().toLowerCase() === 'annual' ? 'annual' : 'monthly';
    if (!Object.prototype.hasOwnProperty.call(PLAN_LIMITS, planKey)) {
      return res.status(400).json({ error: 'Invalid plan selected.' });
    }
    const plan = PLAN_LIMITS[planKey];
    const monthlyUsd = plan.priceUsd;
    const unitAmountUsd = billingCycle === 'annual' ? Math.round(monthlyUsd * 0.8) : monthlyUsd;

    // Free Starter plan activates immediately without payment
    if (monthlyUsd <= 0) {
      return res.json({
        mode: 'free',
        planKey,
        planName: plan.name,
        billingCycle,
        amountUsd: 0,
        sessionId: `cs_test_free_${Date.now()}`,
        message: 'Starter plan is free — no card required.',
      });
    }

    // If a real Stripe secret key is configured, create a genuine Stripe Checkout Session via REST API
    if (/^sk_(test|live)_/.test(STRIPE_SECRET_KEY)) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const params = new URLSearchParams({
        mode: 'subscription',
        'payment_method_types[0]': 'card',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(unitAmountUsd * 100),
        'line_items[0][price_data][recurring][interval]': billingCycle === 'annual' ? 'year' : 'month',
        'line_items[0][price_data][product_data][name]': `StayPilot ${plan.name} Plan`,
        'line_items[0][price_data][product_data][description]': `Monthly equivalent $${unitAmountUsd}/mo (${billingCycle} billing)`,
        'line_items[0][quantity]': '1',
        success_url: `${origin}/?stripe_status=success&plan=${encodeURIComponent(planKey)}&session_id={CHECKOUT_SESSION_ID}#/billing`,
        cancel_url: `${origin}/?stripe_status=cancelled&plan=${encodeURIComponent(planKey)}#/billing`,
        'metadata[planKey]': planKey,
        'metadata[billingCycle]': billingCycle,
      });

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const stripeData = await stripeRes.json().catch(() => ({}));
      if (!stripeRes.ok) {
        return res.status(stripeRes.status).json({
          error: stripeData?.error?.message || 'Stripe Checkout session creation failed.',
          code: 'STRIPE_SESSION_FAILED',
        });
      }
      return res.json({
        mode: 'stripe_redirect',
        sessionId: stripeData.id,
        url: stripeData.url,
        planKey,
        planName: plan.name,
        billingCycle,
        amountUsd: unitAmountUsd,
      });
    }

    // Built-in simulated Stripe Test Checkout session (works immediately with no API key)
    return res.json({
      mode: 'simulated_test',
      sessionId: `cs_test_sim_${planKey}_${Date.now()}`,
      planKey,
      planName: plan.name,
      billingCycle,
      amountUsd: billingCycle === 'annual' ? unitAmountUsd * 12 : unitAmountUsd,
      monthlyEquivalentUsd: unitAmountUsd,
      currency: 'usd',
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 500)).json({
      error: err.message || 'Could not start Stripe test checkout.',
      code: 'STRIPE_CHECKOUT_ERROR',
    });
  }
});

app.post('/api/stripe/confirm-test-payment', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const planKey = String(req.body?.planKey || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'monthly').trim().toLowerCase() === 'annual' ? 'annual' : 'monthly';
    const rawCard = String(req.body?.cardNumber || '').replace(/\D+/g, '');
    const email = String(req.body?.email || '').trim();
    const cardName = String(req.body?.cardName || '').trim();
    const exp = String(req.body?.exp || '').trim();
    const cvc = String(req.body?.cvc || '').replace(/\D+/g, '');

    if (!Object.prototype.hasOwnProperty.call(PLAN_LIMITS, planKey)) {
      return res.status(400).json({ error: 'Invalid plan selected.' });
    }
    const plan = PLAN_LIMITS[planKey];

    if (plan.priceUsd > 0) {
      if (rawCard.length < 12) {
        return res.status(400).json({ error: 'Enter a valid test card number (e.g. 4242 4242 4242 4242).', code: 'INVALID_CARD' });
      }
      if (!/^\d{2}\s*\/\s*\d{2,4}$/.test(exp)) {
        return res.status(400).json({ error: 'Enter an expiration date in MM/YY format.', code: 'INVALID_EXP' });
      }
      if (cvc.length < 3) {
        return res.status(400).json({ error: 'Enter a 3- or 4-digit CVC code.', code: 'INVALID_CVC' });
      }

      const known = STRIPE_TEST_CARDS[rawCard];
      if (known && known.status === 'declined') {
        const declineMessages = {
          generic_decline: 'Your test card was declined.',
          insufficient_funds: 'Your test card has insufficient funds.',
          expired_card: 'Your test card has expired.',
        };
        return res.status(402).json({
          error: declineMessages[known.declineCode] || 'Your test card was declined.',
          code: known.declineCode || 'CARD_DECLINED',
        });
      }
    }

    // Attempt to persist the plan change to Supabase if the caller has an authenticated session
    let persisted = false;
    try {
      const ctx = await resolveCallerContext(req);
      if (ctx && !ctx.orgId.startsWith('user:') && ctx.isOwner) {
        await supabasePatch(
          `/rest/v1/organizations?id=eq.${encodeURIComponent(ctx.orgId)}`,
          ctx.token,
          { plan_key: planKey }
        );
        persisted = true;
      }
    } catch {
      // Allow test-mode checkout preview even without an owner Supabase session
    }

    const monthlyEquivalent = billingCycle === 'annual' ? Math.round(plan.priceUsd * 0.8) : plan.priceUsd;
    const chargedUsd = billingCycle === 'annual' ? monthlyEquivalent * 12 : monthlyEquivalent;
    const last4 = plan.priceUsd > 0 ? rawCard.slice(-4) : null;
    const paymentIntentId = `pi_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    return res.json({
      ok: true,
      mode: 'simulated_test',
      paymentIntentId,
      planKey,
      planName: plan.name,
      statsTier: plan.statsTier,
      billingCycle,
      amountUsd: chargedUsd,
      monthlyEquivalentUsd: monthlyEquivalent,
      cardLast4: last4,
      cardholderName: cardName || null,
      receiptEmail: email || null,
      persisted,
      message: plan.priceUsd > 0
        ? `Test payment of $${chargedUsd.toLocaleString()} succeeded (${plan.name} • **** ${last4}). No real charge was made.`
        : `Activated ${plan.name} plan (free — no charge).`,
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 500)).json({
      error: err.message || 'Could not process test payment.',
      code: err.code || 'PAYMENT_FAILED',
    });
  }
});

// ---------- Plans API (Includes Chain Scale $599/mo & Global Sovereign $1,999/mo) ----------
app.use('/api/plans', enforceSameOrigin, planRateLimiter, express.json({ limit: '16kb' }));

app.get('/api/plans', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ premiumPlans: PREMIUM_PLANS, limits: PLAN_LIMITS });
});

app.post('/api/plans/switch', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    const planKey = String(req.body?.planKey || '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PLAN_LIMITS, planKey)) {
      return res.status(400).json({ error: 'Invalid plan selected.' });
    }
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    if (!ctx.isOwner) {
      return res.status(403).json({
        error: 'Only the organization owner can change the billing plan.',
        code: 'OWNER_REQUIRED',
      });
    }

    await supabasePatch(
      `/rest/v1/organizations?id=eq.${encodeURIComponent(ctx.orgId)}`,
      ctx.token,
      { plan_key: planKey }
    );

    const plan = PLAN_LIMITS[planKey];
    return res.json({
      ok: true,
      planKey,
      planName: plan.name,
      priceUsd: plan.priceUsd,
      statsTier: plan.statsTier,
      message: `Switched to ${plan.name} plan (test mode — no real charge).`,
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({
      error: err.message || 'Could not update your plan.',
      code: err.code || 'PLAN_SWITCH_FAILED',
    });
  }
});

// ---------- Front-Desk Daily Arrivals & Housekeeping Sheet API ----------
function normalizeIsoDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isClosedStatus(status) {
  const s = String(status || '').toLowerCase().trim();
  return ['completed', 'resolved', 'done', 'cancelled', 'closed'].includes(s);
}

app.get('/api/desk/daily-sheet', enforceSameOrigin, planRateLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    const targetDate = normalizeIsoDate(req.query.date);
    const requestedProp = String(req.query.propertyId || '').trim();

    if (ctx.orgId.startsWith('user:')) {
      return res.json({
        date: targetDate,
        orgName: ctx.orgName || 'StayPilot Property',
        currency: 'USD',
        propertyFilter: '',
        properties: [],
        counts: {
          arrivals: 0,
          departures: 0,
          inHouse: 0,
          openTasks: 0,
          openMaintenance: 0,
          dirtyOrCleaningRooms: 0,
        },
        arrivals: [],
        departures: [],
        inHouse: [],
        housekeepingRooms: [],
        tasks: [],
        maintenance: [],
      });
    }

    const encOrg = encodeURIComponent(ctx.orgId);
    const fetchGuestsSafe = async () => {
      try {
        return await supabaseFetch(
          `/rest/v1/guests?organization_id=eq.${encOrg}&select=id,first_name,last_name,phone,email,id_type,id_number`,
          ctx.token
        );
      } catch {
        return await supabaseFetch(
          `/rest/v1/guests?organization_id=eq.${encOrg}&select=id,first_name,last_name,phone,email`,
          ctx.token
        ).catch(() => []);
      }
    };

    const [propertiesRaw, roomsRaw, bedsRaw, guestsRaw, bookingsRaw, tasksRaw, maintRaw] = await Promise.all([
      supabaseFetch(`/rest/v1/properties?organization_id=eq.${encOrg}&select=id,name,property_type,city,country,currency`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/rooms?organization_id=eq.${encOrg}&select=id,property_id,room_number,name,status`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/beds?organization_id=eq.${encOrg}&select=id,room_id,bed_number,bunk_label,status`, ctx.token).catch(() => []),
      fetchGuestsSafe(),
      supabaseFetch(`/rest/v1/bookings?organization_id=eq.${encOrg}&order=check_in_date.asc&limit=500`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/tasks?organization_id=eq.${encOrg}&limit=200`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/maintenance_requests?organization_id=eq.${encOrg}&limit=200`, ctx.token).catch(() => []),
    ]);

    const properties = Array.isArray(propertiesRaw) ? propertiesRaw : [];
    const activeProp = requestedProp && properties.some((p) => p.id === requestedProp) ? requestedProp : '';
    const matchProp = (item) => !activeProp || !item || item.property_id === activeProp;

    const allRooms = (Array.isArray(roomsRaw) ? roomsRaw : []).filter(matchProp);
    const allBeds = Array.isArray(bedsRaw) ? bedsRaw : [];
    const allGuests = Array.isArray(guestsRaw) ? guestsRaw : [];
    const allBookings = (Array.isArray(bookingsRaw) ? bookingsRaw : []).filter(matchProp);
    const allTasks = (Array.isArray(tasksRaw) ? tasksRaw : []).filter(matchProp);
    const allMaint = (Array.isArray(maintRaw) ? maintRaw : []).filter(matchProp);

    const propMap = new Map(properties.map((p) => [p.id, p]));
    const roomMap = new Map(allRooms.map((r) => [r.id, r]));
    const bedMap = new Map(allBeds.map((b) => [b.id, b]));
    const guestMap = new Map(allGuests.map((g) => [g.id, g]));

    const selectedPropObj = activeProp ? propMap.get(activeProp) : properties[0];
    const defaultCurrency = (selectedPropObj && selectedPropObj.currency) || 'USD';

    const formatRoomLabel = (roomId) => {
      const r = roomMap.get(roomId);
      if (!r) return 'Unassigned';
      if (r.room_number && r.name) return `${r.room_number} · ${r.name}`;
      return String(r.room_number || r.name || 'Room');
    };

    const formatBedLabel = (bedId) => {
      if (!bedId) return '';
      const b = bedMap.get(bedId);
      if (!b) return '';
      return String(b.bunk_label || b.bed_number || '');
    };

    const mapBookingRow = (b) => {
      const g = guestMap.get(b.guest_id) || {};
      const guestName =
        [g.first_name, g.last_name].filter(Boolean).join(' ').trim() ||
        String(b.guest_name || 'Guest');
      const total = round2(b.total_price || 0);
      const paid = round2(b.paid_amount || 0);
      const balance = round2(Math.max(0, total - paid));
      const p = propMap.get(b.property_id);
      return {
        id: b.id,
        reference: String(b.reference || '').trim(),
        guestName,
        guestPhone: String(g.phone || ''),
        idRecorded: Boolean(g.id_number || g.id_type),
        roomId: b.room_id || '',
        roomLabel: formatRoomLabel(b.room_id),
        bedLabel: formatBedLabel(b.bed_id),
        propertyName: p ? String(p.name || '') : '',
        checkInDate: String(b.check_in_date || '').slice(0, 10),
        checkOutDate: String(b.check_out_date || '').slice(0, 10),
        nights: Math.max(1, Number(b.nights || 1)),
        status: String(b.status || 'confirmed'),
        source: String(b.source || 'direct'),
        totalPrice: total,
        paidAmount: paid,
        balanceDue: balance,
        currency: (p && p.currency) || defaultCurrency,
        notes: String(b.notes || b.special_requests || '').slice(0, 180),
      };
    };

    const activeBookings = allBookings.filter(
      (b) => !['cancelled', 'no_show'].includes(String(b.status || '').toLowerCase())
    );

    const arrivals = [];
    const departures = [];
    const inHouse = [];
    const arrivalRooms = new Set();
    const departureRooms = new Set();
    const occupiedRooms = new Set();

    for (const b of activeBookings) {
      const ci = String(b.check_in_date || '').slice(0, 10);
      const co = String(b.check_out_date || '').slice(0, 10);
      const status = String(b.status || '').toLowerCase();
      const row = mapBookingRow(b);

      if (ci === targetDate) {
        arrivals.push(row);
        if (b.room_id) arrivalRooms.add(b.room_id);
      }
      if (co === targetDate) {
        departures.push(row);
        if (b.room_id) departureRooms.add(b.room_id);
      }
      if ((ci && co && ci < targetDate && co > targetDate) || (status === 'checked_in' && co !== targetDate && ci <= targetDate)) {
        inHouse.push(row);
        if (b.room_id) occupiedRooms.add(b.room_id);
      }
    }

    const dirtyStatuses = new Set(['dirty', 'cleaning', 'vacant_dirty', 'turnover', 'maintenance', 'out_of_order', 'inspecting']);
    const housekeepingRooms = allRooms
      .map((r) => {
        const st = String(r.status || 'available').toLowerCase();
        const isDep = departureRooms.has(r.id);
        const isArr = arrivalRooms.has(r.id);
        const isOcc = occupiedRooms.has(r.id);
        let turnTag = 'Ready';
        let priorityScore = 1;
        if (st === 'maintenance' || st === 'out_of_order') {
          turnTag = 'Out of Order';
          priorityScore = 5;
        } else if (isDep && isArr) {
          turnTag = 'Same-Day Turnover';
          priorityScore = 4;
        } else if (isDep) {
          turnTag = 'Check-Out Clean';
          priorityScore = 3;
        } else if (dirtyStatuses.has(st)) {
          turnTag = 'Needs Clean';
          priorityScore = 3;
        } else if (isArr) {
          turnTag = 'Arrival Prep';
          priorityScore = 2;
        } else if (isOcc) {
          turnTag = 'Stayover';
          priorityScore = 2;
        }
        return {
          id: r.id,
          label: formatRoomLabel(r.id),
          propertyName: (propMap.get(r.property_id) || {}).name || '',
          status: st,
          turnTag,
          priorityScore,
          needsAttention: priorityScore >= 3 || dirtyStatuses.has(st),
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore || a.label.localeCompare(b.label));

    const openTasks = allTasks
      .filter((t) => !isClosedStatus(t.status))
      .map((t) => ({
        id: t.id,
        title: String(t.title || t.name || t.description || 'Task').slice(0, 120),
        roomLabel: t.room_id ? formatRoomLabel(t.room_id) : '',
        status: String(t.status || 'pending'),
        priority: String(t.priority || 'normal'),
        dueDate: String(t.due_date || t.due_at || '').slice(0, 10),
      }))
      .slice(0, 40);

    const openMaintenance = allMaint
      .filter((m) => !isClosedStatus(m.status))
      .map((m) => ({
        id: m.id,
        title: String(m.title || m.issue || m.description || 'Maintenance issue').slice(0, 120),
        roomLabel: m.room_id ? formatRoomLabel(m.room_id) : '',
        status: String(m.status || 'open'),
        priority: String(m.priority || 'normal'),
      }))
      .slice(0, 40);

    return res.json({
      date: targetDate,
      orgName: ctx.orgName || 'StayPilot Property',
      currency: defaultCurrency,
      propertyFilter: activeProp,
      properties: properties.map((p) => ({
        id: p.id,
        name: String(p.name || 'Property'),
        propertyType: String(p.property_type || ''),
        currency: String(p.currency || 'USD'),
      })),
      counts: {
        arrivals: arrivals.length,
        departures: departures.length,
        inHouse: inHouse.length,
        openTasks: openTasks.length,
        openMaintenance: openMaintenance.length,
        dirtyOrCleaningRooms: housekeepingRooms.filter((r) => r.needsAttention).length,
      },
      arrivals,
      departures,
      inHouse,
      housekeepingRooms,
      tasks: openTasks,
      maintenance: openMaintenance,
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({
      error: err.message || 'Could not load the daily front-desk sheet.',
      code: err.code || 'DAILY_SHEET_FAILED',
    });
  }
});

// ---------- Advanced Statistics & Executive Analytics API (Tier-Gated) ----------
function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function safePct(num, den) {
  if (!den || den <= 0) return 0;
  return round2((num / den) * 100);
}

app.get('/api/analytics/executive', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    const tier = ctx.limits.statsTier;

    if (tier < 1) {
      return res.status(403).json({
        code: 'PLAN_REQUIRED',
        planKey: ctx.planKey,
        planName: ctx.limits.name,
        statsTier: 0,
        error: 'Advanced Statistics & Executive Analytics is unlocked on Professional and higher plans.',
      });
    }

    if (ctx.orgId.startsWith('user:')) {
      return res.json({
        planKey: ctx.planKey,
        planName: ctx.limits.name,
        statsTier: tier,
        currency: 'USD',
        propertyCount: 0,
        core: {
          grossRevenue: 0, collectedRevenue: 0, balanceDue: 0, collectionRate: 0,
          totalExpenses: 0, netProfit: 0, netMargin: 0, adr: 0, revpar: 0, occupancyRate: 0,
          activeBookings: 0, totalRooms: 0, totalRoomNights: 0,
          channelMix: [], expenseBreakdown: [],
        },
      });
    }

    const encodedOrg = encodeURIComponent(ctx.orgId);
    const [propertiesRaw, roomsRaw, bookingsRaw, expensesRaw, tasksRaw, maintRaw, guestsRaw] = await Promise.all([
      supabaseFetch(`/rest/v1/properties?organization_id=eq.${encodedOrg}&select=id,name,property_type,city,currency`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/rooms?organization_id=eq.${encodedOrg}&select=id,property_id,status`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/bookings?organization_id=eq.${encodedOrg}&select=id,property_id,guest_id,status,nights,nightly_rate,total_price,paid_amount,source,check_in_date,created_at`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/expenses?organization_id=eq.${encodedOrg}&select=id,property_id,category_name,amount,incurred_at`, ctx.token).catch(() => []),
      tier >= 2 ? supabaseFetch(`/rest/v1/tasks?organization_id=eq.${encodedOrg}&select=id,property_id,status,priority`, ctx.token).catch(() => []) : Promise.resolve([]),
      tier >= 2 ? supabaseFetch(`/rest/v1/maintenance_requests?organization_id=eq.${encodedOrg}&select=id,property_id,status,priority`, ctx.token).catch(() => []) : Promise.resolve([]),
      tier >= 2 ? supabaseFetch(`/rest/v1/guests?organization_id=eq.${encodedOrg}&select=id`, ctx.token).catch(() => []) : Promise.resolve([]),
    ]);

    const properties = Array.isArray(propertiesRaw) ? propertiesRaw : [];
    const allRooms = Array.isArray(roomsRaw) ? roomsRaw : [];
    const allBookings = Array.isArray(bookingsRaw) ? bookingsRaw : [];
    const allExpenses = Array.isArray(expensesRaw) ? expensesRaw : [];
    const allTasks = Array.isArray(tasksRaw) ? tasksRaw : [];
    const allMaint = Array.isArray(maintRaw) ? maintRaw : [];
    const allGuests = Array.isArray(guestsRaw) ? guestsRaw : [];

    // Single-property scope for Professional; full portfolio for Enterprise+
    const requestedProp = String(req.query.propertyId || '').trim();
    const scopedProps = tier >= 2
      ? properties
      : properties.length
        ? [properties.find((p) => p.id === requestedProp) || properties[0]]
        : [];
    const propIds = new Set(scopedProps.map((p) => p.id));
    const filterByScope = (arr) => (tier >= 2 ? arr : arr.filter((item) => !item.property_id || propIds.has(item.property_id)));

    const rooms = filterByScope(allRooms);
    const bookings = filterByScope(allBookings);
    const expenses = filterByScope(allExpenses);
    const currency = scopedProps[0]?.currency || 'USD';

    const activeBookings = bookings.filter((b) => !['cancelled', 'no_show'].includes(String(b.status || '').toLowerCase()));
    const cancelledBookings = bookings.filter((b) => ['cancelled', 'no_show'].includes(String(b.status || '').toLowerCase()));

    const grossRevenue = round2(activeBookings.reduce((s, b) => s + Number(b.total_price || 0), 0));
    const collectedRevenue = round2(activeBookings.reduce((s, b) => s + Number(b.paid_amount || 0), 0));
    const balanceDue = round2(Math.max(0, grossRevenue - collectedRevenue));
    const totalExpenses = round2(expenses.reduce((s, e) => s + Number(e.amount || 0), 0));
    const netProfit = round2(grossRevenue - totalExpenses);
    const totalRoomNights = activeBookings.reduce((s, b) => s + Math.max(1, Number(b.nights || 1)), 0);
    const availableRoomNights = Math.max(1, rooms.length * 30);
    const adr = round2(totalRoomNights > 0 ? grossRevenue / totalRoomNights : 0);
    const revpar = round2(grossRevenue / availableRoomNights);
    const occupancyRate = Math.min(100, safePct(totalRoomNights, availableRoomNights));
    const netMargin = safePct(netProfit, grossRevenue);
    const collectionRate = safePct(collectedRevenue, grossRevenue);

    const channelMap = new Map();
    for (const b of activeBookings) {
      const src = String(b.source || 'direct').toLowerCase();
      const prev = channelMap.get(src) || { channel: src, bookings: 0, revenue: 0 };
      prev.bookings += 1;
      prev.revenue = round2(prev.revenue + Number(b.total_price || 0));
      channelMap.set(src, prev);
    }
    const channelMix = [...channelMap.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .map((c) => ({ ...c, sharePct: safePct(c.revenue, grossRevenue) }));

    const expMap = new Map();
    for (const e of expenses) {
      const cat = String(e.category_name || 'Operations');
      expMap.set(cat, round2((expMap.get(cat) || 0) + Number(e.amount || 0)));
    }
    const expenseBreakdown = [...expMap.entries()]
      .map(([category, amount]) => ({ category, amount, sharePct: safePct(amount, totalExpenses) }))
      .sort((a, b) => b.amount - a.amount);

    const payload = {
      planKey: ctx.planKey,
      planName: ctx.limits.name,
      statsTier: tier,
      orgName: ctx.orgName,
      currency,
      propertyCount: scopedProps.length,
      scopeLabel: tier >= 2 ? `Portfolio-wide (${scopedProps.length} properties)` : `Single Property (${scopedProps[0]?.name || 'Active'})`,
      core: {
        grossRevenue,
        collectedRevenue,
        balanceDue,
        collectionRate,
        totalExpenses,
        netProfit,
        netMargin,
        adr,
        revpar,
        occupancyRate,
        activeBookings: activeBookings.length,
        totalRooms: rooms.length,
        totalRoomNights,
        channelMix,
        expenseBreakdown,
      },
    };

    // Tier 2+: Enterprise Portfolio, Operations & Loyalty Metrics
    if (tier >= 2) {
      const goppar = round2(netProfit / availableRoomNights);
      const cancellationRate = safePct(cancelledBookings.length, bookings.length);
      const alos = round2(activeBookings.length > 0 ? totalRoomNights / activeBookings.length : 0);

      const guestBookings = new Map();
      for (const b of activeBookings) {
        if (!b.guest_id) continue;
        guestBookings.set(b.guest_id, (guestBookings.get(b.guest_id) || 0) + 1);
      }
      const uniqueGuestsWithStays = guestBookings.size;
      const repeatGuests = [...guestBookings.values()].filter((cnt) => cnt >= 2).length;
      const repeatGuestRate = safePct(repeatGuests, uniqueGuestsWithStays);

      const doneTasks = allTasks.filter((t) => ['completed', 'done', 'resolved'].includes(String(t.status || '').toLowerCase())).length;
      const openMaint = allMaint.filter((m) => !['completed', 'done', 'resolved', 'closed'].includes(String(m.status || '').toLowerCase())).length;
      const urgentMaint = allMaint.filter((m) => !['completed', 'done', 'resolved', 'closed'].includes(String(m.status || '').toLowerCase()) && ['high', 'urgent', 'critical'].includes(String(m.priority || '').toLowerCase())).length;

      const propertyBenchmark = properties.map((p) => {
        const pRooms = allRooms.filter((r) => r.property_id === p.id);
        const pBk = activeBookings.filter((b) => b.property_id === p.id);
        const pAllBk = allBookings.filter((b) => b.property_id === p.id);
        const pCancel = pAllBk.filter((b) => ['cancelled', 'no_show'].includes(String(b.status || '').toLowerCase())).length;
        const pExp = allExpenses.filter((e) => e.property_id === p.id).reduce((s, e) => s + Number(e.amount || 0), 0);
        const pRev = pBk.reduce((s, b) => s + Number(b.total_price || 0), 0);
        const pNights = pBk.reduce((s, b) => s + Math.max(1, Number(b.nights || 1)), 0);
        const pAvail = Math.max(1, pRooms.length * 30);
        return {
          id: p.id,
          name: p.name || 'Unnamed',
          city: p.city || '—',
          rooms: pRooms.length,
          bookings: pBk.length,
          revenue: round2(pRev),
          expenses: round2(pExp),
          netProfit: round2(pRev - pExp),
          occupancyRate: Math.min(100, safePct(pNights, pAvail)),
          adr: round2(pNights > 0 ? pRev / pNights : 0),
          revpar: round2(pRev / pAvail),
          cancellationRate: safePct(pCancel, pAllBk.length),
        };
      }).sort((a, b) => b.revpar - a.revpar);

      payload.enterprise = {
        goppar,
        cancellationRate,
        alos,
        totalGuests: allGuests.length,
        repeatGuests,
        repeatGuestRate,
        taskCompletionRate: safePct(doneTasks, allTasks.length),
        tasksTotal: allTasks.length,
        tasksCompleted: doneTasks,
        openMaintenance: openMaint,
        urgentMaintenance: urgentMaint,
        propertyBenchmark,
      };
    }

    // Tier 3+: Chain Scale 30/60/90-Day Forecasts, Lead-Time Cohorts, Commission Savings & Ranking
    if (tier >= 3) {
      const monthlyRunRate = Math.max(grossRevenue, revpar * availableRoomNights);
      const forecasts = [30, 60, 90].map((days) => {
        const factor = days / 30;
        const baseRev = round2(monthlyRunRate * factor);
        return {
          horizonDays: days,
          conservative: round2(baseRev * 0.9),
          base: baseRev,
          upside: round2(baseRev * 1.18),
          expectedNetBase: round2(baseRev * (netMargin > 0 ? netMargin / 100 : 0.28)),
        };
      });

      const leadBuckets = { sameDay: 0, days1to7: 0, days8to30: 0, days31Plus: 0 };
      for (const b of activeBookings) {
        if (!b.check_in_date || !b.created_at) continue;
        const diffDays = Math.round((new Date(b.check_in_date).getTime() - new Date(b.created_at).getTime()) / 86400000);
        if (diffDays <= 0) leadBuckets.sameDay += 1;
        else if (diffDays <= 7) leadBuckets.days1to7 += 1;
        else if (diffDays <= 30) leadBuckets.days8to30 += 1;
        else leadBuckets.days31Plus += 1;
      }

      const directRev = channelMix
        .filter((c) => c.channel === 'direct' || c.channel === 'website' || c.channel === 'walk_in')
        .reduce((sum, c) => sum + (Number(c.revenue) || 0), 0);
      const otaRev = Math.max(0, grossRevenue - directRev);
      const estimatedOtaCommissionPaid = round2(otaRev * 0.15);
      const potentialSavingsAt20PctShift = round2(otaRev * 0.2 * 0.15);

      const ranking = (payload.enterprise?.propertyBenchmark || []).map((p) => {
        const score = Math.round(
          Math.min(40, p.occupancyRate * 0.45) +
          Math.min(35, p.revenue > 0 ? ((p.netProfit / p.revenue) * 50) : 0) +
          Math.max(0, 25 - p.cancellationRate)
        );
        return { ...p, efficiencyScore: Math.max(0, Math.min(100, score)) };
      }).sort((a, b) => b.efficiencyScore - a.efficiencyScore);

      payload.scale = {
        forecasts,
        leadTimeBuckets: leadBuckets,
        directRevenue: round2(directRev),
        otaRevenue: round2(otaRev),
        estimatedOtaCommissionPaid,
        potentialSavingsAt20PctShift,
        propertyRanking: ranking,
      };
    }

    // Tier 4: Global Sovereign Boardroom Health Index, Risk & Anomaly Detection Engine
    if (tier >= 4) {
      const anomalies = [];
      if (grossRevenue > 0 && balanceDue / grossRevenue > 0.25) {
        anomalies.push({
          severity: 'high',
          title: 'Elevated Uncollected Receivables',
          detail: `${safePct(balanceDue, grossRevenue)}% of booked revenue (${currency} ${balanceDue.toLocaleString()}) remains uncollected.`,
        });
      }
      if ((payload.enterprise?.cancellationRate || 0) >= 15) {
        anomalies.push({
          severity: 'high',
          title: 'High Cancellation Rate',
          detail: `${payload.enterprise.cancellationRate}% of reservations are cancelled or no-show — consider deposit/flexible-tier rules.`,
        });
      }
      if (grossRevenue > 0 && totalExpenses / grossRevenue > 0.72) {
        anomalies.push({
          severity: 'medium',
          title: 'Operating Cost Pressure',
          detail: `Expenses consume ${safePct(totalExpenses, grossRevenue)}% of gross revenue, compressing net margin to ${netMargin}%.`,
        });
      }
      if ((payload.enterprise?.urgentMaintenance || 0) > 0) {
        anomalies.push({
          severity: 'high',
          title: 'Urgent Maintenance Backlog',
          detail: `${payload.enterprise.urgentMaintenance} high/critical maintenance request(s) remain open across your portfolio.`,
        });
      }
      const topChannelShare = channelMix[0]?.sharePct || 0;
      if (topChannelShare >= 65 && channelMix[0]?.channel !== 'direct') {
        anomalies.push({
          severity: 'medium',
          title: 'OTA Channel Concentration Risk',
          detail: `${topChannelShare}% of revenue depends on "${channelMix[0].channel}". Shifting share to direct lowers commission exposure.`,
        });
      }
      if (anomalies.length === 0) {
        anomalies.push({
          severity: 'low',
          title: 'Portfolio Operating Within Target Guardrails',
          detail: 'No critical financial, collection, cancellation, or maintenance anomalies detected in the current snapshot.',
        });
      }

      const healthIndex = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            Math.min(30, occupancyRate * 0.35) +
            Math.min(25, Math.max(0, netMargin * 0.55)) +
            Math.min(20, collectionRate * 0.2) +
            Math.max(0, 15 - (payload.enterprise?.cancellationRate || 0) * 0.75) +
            Math.min(10, (payload.enterprise?.taskCompletionRate || 100) * 0.1)
          )
        )
      );

      const channelConcentrationIndex = round2(
        channelMix.reduce((sum, c) => sum + Math.pow(c.sharePct / 100, 2), 0) * 100
      );

      payload.sovereign = {
        healthIndex,
        healthBand: healthIndex >= 80 ? 'Institutional Strong' : healthIndex >= 60 ? 'Healthy · Monitor' : 'Action Required',
        channelConcentrationIndex,
        concentrationRisk: channelConcentrationIndex >= 55 ? 'High' : channelConcentrationIndex >= 35 ? 'Moderate' : 'Diversified',
        anomalies,
        boardroomNarrative: `Portfolio Health Index ${healthIndex}/100 across ${scopedProps.length} property(ies) with ${currency} ${grossRevenue.toLocaleString()} gross revenue, ${netMargin}% net margin, ${occupancyRate}% occupancy, and ${currency} ${payload.enterprise?.goppar || 0} GOPPAR.`,
      };
    }

    return res.json(payload);
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({
      error: err.message || 'Could not compute executive analytics.',
      code: err.code || 'ANALYTICS_ERROR',
    });
  }
});

// Finances CSV export (paid plans only, formula-safe)
app.get('/api/finances/export.csv', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    if (ctx.planKey === 'starter') {
      return res.status(403).json({ error: 'CSV export requires Professional plan or higher.' });
    }
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    const propertyId = String(req.query.propertyId || '').trim();
    if (propertyId && !/^[A-Za-z0-9_-]{1,64}$/.test(propertyId)) {
      return res.status(400).json({ error: 'Invalid property filter.' });
    }
    const filter = propertyId ? `&property_id=eq.${encodeURIComponent(propertyId)}` : '';
    const [bookings, expenses] = await Promise.all([
      supabaseFetch(
        `/rest/v1/bookings?organization_id=eq.${encodeURIComponent(ctx.orgId)}${filter}&select=reference,status,check_in_date,check_out_date,nights,total_price,paid_amount,source`,
        ctx.token
      ).catch(() => []),
      supabaseFetch(
        `/rest/v1/expenses?organization_id=eq.${encodeURIComponent(ctx.orgId)}${filter}&select=title,category_name,amount,incurred_at,notes`,
        ctx.token
      ).catch(() => []),
    ]);
    const safeCell = (val) => {
      let s = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['Type', 'Date', 'Reference/Title', 'Category/Source', 'Status', 'Total', 'Paid'],
      ...(Array.isArray(bookings) ? bookings : []).map((b) => [
        'Booking',
        b.check_in_date || '',
        b.reference || '',
        b.source || 'direct',
        b.status || '',
        b.total_price ?? 0,
        b.paid_amount ?? 0,
      ]),
      ...(Array.isArray(expenses) ? expenses : []).map((e) => [
        'Expense',
        e.incurred_at || '',
        e.title || '',
        e.category_name || 'Operations',
        'paid',
        e.amount ?? 0,
        e.amount ?? 0,
      ]),
    ];
    const csv = rows.map((r) => r.map(safeCell).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="staypilot-finances.csv"');
    return res.send(csv);
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({ error: err.message || 'Export failed.' });
  }
});

// ---------- Guest QR Pass Generation, Verification & Fast Check-In API ----------
function loadOrCreateQrSecret() {
  if (process.env.QR_SIGNING_SECRET && String(process.env.QR_SIGNING_SECRET).trim()) {
    return String(process.env.QR_SIGNING_SECRET).trim();
  }
  try {
    if (fs.existsSync(QR_SECRET_FILE)) {
      const saved = fs.readFileSync(QR_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    ensureRuntimeDataDir();
    fs.writeFileSync(QR_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32);
  }
}
const QR_SIGNING_SECRET = loadOrCreateQrSecret();
const qrRateLimiter = createRateLimiter({ maxRequests: 60, windowMs: 60_000, prefix: 'qr' });

function signQrPayload(payloadB64) {
  return crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url')
    .slice(0, 16);
}

function createGuestPassCode(guestId, orgId) {
  const payloadB64 = Buffer.from(
    JSON.stringify({ v: 1, gid: String(guestId), oid: String(orgId) }),
    'utf8'
  ).toString('base64url');
  return `SP1.${payloadB64}.${signQrPayload(payloadB64)}`;
}

function parsePassCode(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (text.startsWith('SP1.')) {
    const parts = text.split('.');
    if (parts.length !== 3) return null;
    const [, payloadB64, sig] = parts;
    if (!payloadB64 || !sig || payloadB64.length > 512) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!parsed || parsed.v !== 1 || typeof parsed.gid !== 'string' || typeof parsed.oid !== 'string') {
        return null;
      }
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(parsed.gid) || !/^[A-Za-z0-9_-]{1,64}$/.test(parsed.oid)) {
        return null;
      }
      const expected = signQrPayload(payloadB64);
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expected);
      const sigValid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
      return { kind: 'guest_pass', guestId: parsed.gid, orgId: parsed.oid, sigValid };
    } catch {
      return null;
    }
  }
  // Allow scanning or manually entering a booking reference like SP-AB12C
  if (/^SP-[A-Z0-9]{4,12}$/i.test(text)) {
    return { kind: 'booking_ref', reference: text.toUpperCase() };
  }
  // Also allow raw guest UUID if a valid ID format was scanned
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
    return { kind: 'guest_id', guestId: text.toLowerCase() };
  }
  return null;
}

async function fetchGuestById(encOrg, guestId, token, includeNotes = false) {
  const encodedGuest = encodeURIComponent(guestId);
  const notesSuffix = includeNotes ? ',notes' : '';
  const selectAttempts = [
    `id,first_name,last_name,email,phone,nationality,id_type,id_number${notesSuffix}`,
    `id,first_name,last_name,email,phone,nationality${notesSuffix}`,
    '*',
  ];
  let lastErr = null;
  for (const sel of selectAttempts) {
    try {
      const rows = await supabaseFetch(
        `/rest/v1/guests?organization_id=eq.${encOrg}&id=eq.${encodedGuest}&select=${sel}&limit=1`,
        token
      );
      return Array.isArray(rows) ? rows[0] || null : null;
    } catch (err) {
      lastErr = err;
      if (err?.status !== 400) throw err;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

app.use('/api/qr', enforceSameOrigin, qrRateLimiter, express.json({ limit: '32kb' }));

app.get('/api/qr/guest/:guestId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    const guestId = String(req.params.guestId || '').trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(guestId)) {
      return res.status(400).json({ error: 'Invalid guest identifier.' });
    }

    const guest = await fetchGuestById(encodeURIComponent(ctx.orgId), guestId, ctx.token, false);
    if (!guest) {
      return res.status(404).json({ error: 'Guest not found in your organization.' });
    }

    const passCode = createGuestPassCode(guest.id, ctx.orgId);
    const qrDataUrl = await QRCode.toDataURL(passCode, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0b192c', light: '#ffffff' },
    });

    return res.json({
      passCode,
      shortCode: `SP-${String(guest.id).slice(0, 8).toUpperCase()}`,
      qrDataUrl,
      orgName: ctx.orgName,
      issuedAt: new Date().toISOString(),
      guest: {
        id: guest.id,
        firstName: guest.first_name || '',
        lastName: guest.last_name || '',
        email: guest.email || '',
        phone: guest.phone || '',
        nationality: guest.nationality || '',
        idType: guest.id_type || '',
        idNumber: guest.id_number || '',
      },
    });
  } catch (err) {
    console.error('[QR Generate Error]', err?.status, err?.code, err?.message);
    return res.status(safeHttpStatus(err.status, 500)).json({
      error: err.message || 'Could not generate QR pass.',
      code: err.code || 'QR_GENERATE_ERROR',
    });
  }
});

app.post('/api/qr/verify', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    const rawCode = String(req.body?.code || '').trim();
    if (!rawCode || rawCode.length > 600) {
      return res.status(400).json({ error: 'Please scan or enter a valid StayPilot QR pass or booking reference.' });
    }

    const parsed = parsePassCode(rawCode);
    if (!parsed) {
      return res.status(400).json({
        error: 'Unrecognized QR code. Scan a StayPilot Guest Check-In Pass or enter a booking reference (e.g., SP-AB12C).',
        code: 'INVALID_QR',
      });
    }

    let guest = null;
    let bookings = [];
    let sigVerified = false;
    const encOrg = encodeURIComponent(ctx.orgId);

    if (parsed.kind === 'guest_pass') {
      if (parsed.orgId !== ctx.orgId) {
        return res.status(403).json({
          error: 'This QR pass belongs to a different property organization.',
          code: 'WRONG_ORGANIZATION',
        });
      }
      sigVerified = parsed.sigValid;
      const [gRow, bRows] = await Promise.all([
        fetchGuestById(encOrg, parsed.guestId, ctx.token, true).catch(() => null),
        supabaseFetch(
          `/rest/v1/bookings?organization_id=eq.${encOrg}&guest_id=eq.${encodeURIComponent(parsed.guestId)}&order=check_in_date.desc&limit=10`,
          ctx.token
        ).catch(() => []),
      ]);
      guest = gRow;
      bookings = Array.isArray(bRows) ? bRows : [];
    } else if (parsed.kind === 'guest_id') {
      const [gRow, bRows] = await Promise.all([
        fetchGuestById(encOrg, parsed.guestId, ctx.token, true).catch(() => null),
        supabaseFetch(
          `/rest/v1/bookings?organization_id=eq.${encOrg}&guest_id=eq.${encodeURIComponent(parsed.guestId)}&order=check_in_date.desc&limit=10`,
          ctx.token
        ).catch(() => []),
      ]);
      guest = gRow;
      bookings = Array.isArray(bRows) ? bRows : [];
    } else if (parsed.kind === 'booking_ref') {
      const bRows = await supabaseFetch(
        `/rest/v1/bookings?organization_id=eq.${encOrg}&reference=eq.${encodeURIComponent(parsed.reference)}&limit=5`,
        ctx.token
      ).catch(() => []);
      bookings = Array.isArray(bRows) ? bRows : [];
      const firstGuestId = bookings[0]?.guest_id;
      if (firstGuestId) {
        guest = await fetchGuestById(encOrg, firstGuestId, ctx.token, true).catch(() => null);
      }
    }

    if (!guest && bookings.length === 0) {
      return res.status(404).json({
        error: 'No matching guest or booking was found in your organization.',
        code: 'PASS_NOT_FOUND',
      });
    }

    // Fetch property, room, and bed labels for clear front-desk display
    const [propsRaw, roomsRaw, bedsRaw] = await Promise.all([
      supabaseFetch(`/rest/v1/properties?organization_id=eq.${encOrg}&select=id,name,currency`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/rooms?organization_id=eq.${encOrg}&select=id,room_number,name,status`, ctx.token).catch(() => []),
      supabaseFetch(`/rest/v1/beds?organization_id=eq.${encOrg}&select=id,bed_number,bunk_label,status`, ctx.token).catch(() => []),
    ]);
    const propMap = new Map((Array.isArray(propsRaw) ? propsRaw : []).map((p) => [p.id, p]));
    const roomMap = new Map((Array.isArray(roomsRaw) ? roomsRaw : []).map((r) => [r.id, r]));
    const bedMap = new Map((Array.isArray(bedsRaw) ? bedsRaw : []).map((b) => [b.id, b]));

    const mappedBookings = bookings.map((b) => {
      const prop = propMap.get(b.property_id);
      const room = roomMap.get(b.room_id);
      const bed = bedMap.get(b.bed_id);
      const total = Number(b.total_price) || 0;
      const paid = Number(b.paid_amount) || 0;
      return {
        id: b.id,
        reference: b.reference || '',
        status: String(b.status || 'pending').toLowerCase(),
        checkInDate: b.check_in_date || '',
        checkOutDate: b.check_out_date || '',
        nights: Number(b.nights) || 1,
        propertyName: prop?.name || 'Property',
        currency: prop?.currency || 'USD',
        roomLabel: room ? (room.room_number ? `Room ${room.room_number}` : room.name || 'Room') : '',
        bedLabel: bed ? [bed.bed_number, bed.bunk_label].filter(Boolean).join(' · ') || 'Bed' : '',
        totalPrice: total,
        paidAmount: paid,
        balanceDue: Math.max(0, round2(total - paid)),
        canCheckIn: ['pending', 'confirmed'].includes(String(b.status || '').toLowerCase()),
      };
    });

    return res.json({
      verified: true,
      sigVerified,
      matchKind: parsed.kind,
      shortCode: guest ? `SP-${String(guest.id).slice(0, 8).toUpperCase()}` : parsed.reference || '',
      guest: guest
        ? {
            id: guest.id,
            firstName: guest.first_name || '',
            lastName: guest.last_name || '',
            email: guest.email || '',
            phone: guest.phone || '',
            nationality: guest.nationality || '',
            idType: guest.id_type || '',
            idNumber: guest.id_number || '',
          }
        : null,
      bookings: mappedBookings,
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({
      error: err.message || 'Could not verify QR pass.',
      code: err.code || 'QR_VERIFY_ERROR',
    });
  }
});

app.post('/api/qr/checkin', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    const bookingId = String(req.body?.bookingId || '').trim();
    const guestId = String(req.body?.guestId || '').trim();
    const idType = String(req.body?.idType || '').trim().slice(0, 60);
    const idNumber = String(req.body?.idNumber || '').trim().slice(0, 80);

    if (!bookingId || !/^[A-Za-z0-9_-]{1,64}$/.test(bookingId)) {
      return res.status(400).json({ error: 'Invalid booking identifier.' });
    }
    if (guestId && !/^[A-Za-z0-9_-]{1,64}$/.test(guestId)) {
      return res.status(400).json({ error: 'Invalid guest identifier.' });
    }

    const encOrg = encodeURIComponent(ctx.orgId);
    const bRows = await supabaseFetch(
      `/rest/v1/bookings?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(bookingId)}&limit=1`,
      ctx.token
    );
    const booking = Array.isArray(bRows) ? bRows[0] : null;
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found in your organization.' });
    }
    if (guestId && booking.guest_id && booking.guest_id !== guestId) {
      return res.status(403).json({ error: 'This booking does not match the scanned guest pass.' });
    }
    const currentStatus = String(booking.status || '').toLowerCase();
    if (currentStatus === 'checked_in') {
      return res.json({
        ok: true,
        alreadyCheckedIn: true,
        bookingId: booking.id,
        reference: booking.reference || '',
        status: 'checked_in',
        message: 'This guest is already checked in.',
      });
    }
    if (!['pending', 'confirmed'].includes(currentStatus)) {
      return res.status(409).json({
        error: `Cannot check in a booking with status "${currentStatus}".`,
      });
    }

    await supabasePatch(
      `/rest/v1/bookings?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(booking.id)}`,
      ctx.token,
      { status: 'checked_in' }
    );

    const sideUpdates = [];
    if (booking.bed_id) {
      sideUpdates.push(
        supabasePatch(
          `/rest/v1/beds?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(booking.bed_id)}`,
          ctx.token,
          { status: 'occupied' }
        ).catch(() => null)
      );
      if (booking.room_id) {
        sideUpdates.push(
          supabaseFetch(
            `/rest/v1/beds?organization_id=eq.${encOrg}&room_id=eq.${encodeURIComponent(booking.room_id)}&select=id,status`,
            ctx.token
          )
            .then((siblingBeds) => {
              const list = Array.isArray(siblingBeds) ? siblingBeds : [];
              if (!list.length) return null;
              const allOccupied = list.every((bd) => bd.id === booking.bed_id || bd.status === 'occupied');
              return supabasePatch(
                `/rest/v1/rooms?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(booking.room_id)}`,
                ctx.token,
                { status: allOccupied ? 'occupied' : 'available' }
              ).catch(() => null);
            })
            .catch(() => null)
        );
      }
    } else if (booking.room_id) {
      sideUpdates.push(
        supabasePatch(
          `/rest/v1/rooms?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(booking.room_id)}`,
          ctx.token,
          { status: 'occupied' }
        ).catch(() => null)
      );
    }
    if (booking.guest_id && (idType || idNumber)) {
      const idPatch = {};
      if (idType) idPatch.id_type = idType;
      if (idNumber) idPatch.id_number = idNumber;
      sideUpdates.push(
        supabasePatch(
          `/rest/v1/guests?organization_id=eq.${encOrg}&id=eq.${encodeURIComponent(booking.guest_id)}`,
          ctx.token,
          idPatch
        ).catch(() => null)
      );
    }
    await Promise.all(sideUpdates);

    return res.json({
      ok: true,
      alreadyCheckedIn: false,
      bookingId: booking.id,
      reference: booking.reference || '',
      status: 'checked_in',
      message: `Checked in ${booking.reference || 'booking'} successfully!`,
    });
  } catch (err) {
    return res.status(safeHttpStatus(err.status, 401)).json({
      error: err.message || 'Check-in failed. Please try again.',
      code: err.code || 'QR_CHECKIN_ERROR',
    });
  }
});

// ---------- Guest QR Pass Branded Email Preview & Gmail Send API ----------
const EMAIL_RATE_LIMITER = createRateLimiter({ maxRequests: 25, windowMs: 60_000, prefix: 'qr-email' });

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderValue(value, maxLen = 160) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isValidEmailAddress(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]{2,}$/.test(trimmed);
}

function formatFriendlyDate(raw) {
  if (!raw) return '';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00Z` : raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

async function fetchUpcomingGuestBooking(encOrg, guestId, token) {
  const rows = await supabaseFetch(
    `/rest/v1/bookings?organization_id=eq.${encOrg}&guest_id=eq.${encodeURIComponent(guestId)}&order=check_in_date.desc&limit=5`,
    token
  ).catch(() => []);
  const bookings = Array.isArray(rows) ? rows : [];
  if (!bookings.length) return null;

  const preferred =
    bookings.find((b) => ['confirmed', 'pending', 'checked_in'].includes(String(b.status || '').toLowerCase())) ||
    bookings[0];

  const [propsRaw, roomsRaw, bedsRaw] = await Promise.all([
    supabaseFetch(`/rest/v1/properties?organization_id=eq.${encOrg}&select=id,name,city,country,currency`, token).catch(() => []),
    supabaseFetch(`/rest/v1/rooms?organization_id=eq.${encOrg}&select=id,room_number,name`, token).catch(() => []),
    supabaseFetch(`/rest/v1/beds?organization_id=eq.${encOrg}&select=id,bed_number,bunk_label`, token).catch(() => []),
  ]);
  const prop = (Array.isArray(propsRaw) ? propsRaw : []).find((p) => p.id === preferred.property_id);
  const room = (Array.isArray(roomsRaw) ? roomsRaw : []).find((r) => r.id === preferred.room_id);
  const bed = (Array.isArray(bedsRaw) ? bedsRaw : []).find((b) => b.id === preferred.bed_id);

  return {
    reference: preferred.reference || '',
    status: String(preferred.status || 'confirmed').toLowerCase(),
    checkInDate: preferred.check_in_date || '',
    checkOutDate: preferred.check_out_date || '',
    nights: Number(preferred.nights) || 1,
    propertyName: prop?.name || '',
    propertyLocation: [prop?.city, prop?.country].filter(Boolean).join(', '),
    roomLabel: room ? (room.room_number ? `Room ${room.room_number}` : room.name || '') : '',
    bedLabel: bed ? [bed.bed_number, bed.bunk_label].filter(Boolean).join(' · ') : '',
  };
}

function buildGuestPassEmailContent({ guest, orgName, shortCode, qrSrc, booking }) {
  const firstName = String(guest.first_name || '').trim();
  const fullName = [guest.first_name, guest.last_name].filter(Boolean).join(' ').trim() || 'Valued Guest';
  const greetingName = firstName || fullName;
  const safeOrg = escapeHtml(orgName || 'StayPilot');
  const safeGuestName = escapeHtml(fullName);
  const safeGreetingName = escapeHtml(greetingName);
  const safeShortCode = escapeHtml(shortCode);
  const safeProperty = escapeHtml(booking?.propertyName || orgName || 'StayPilot');
  const safeLocation = escapeHtml(booking?.propertyLocation || '');
  const safeRef = escapeHtml(booking?.reference || '');
  const safeCheckIn = escapeHtml(formatFriendlyDate(booking?.checkInDate));
  const safeCheckOut = escapeHtml(formatFriendlyDate(booking?.checkOutDate));
  const safeNights = booking?.nights ? `${booking.nights} ${booking.nights === 1 ? 'Night' : 'Nights'}` : '';
  const unitLabel = [booking?.roomLabel, booking?.bedLabel].filter(Boolean).join(' · ');
  const safeUnit = escapeHtml(unitLabel);
  const subject = booking?.propertyName
    ? `Your Check-In QR Pass · ${booking.propertyName}${booking.reference ? ` (${booking.reference})` : ''}`
    : `Your Express Check-In QR Pass · ${orgName || 'StayPilot'}`;

  const stayDetailsHtml = booking
    ? `
      <tr>
        <td style="padding:0 28px 24px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
            <tr>
              <td colspan="2" style="padding:12px 18px;border-bottom:1px solid #e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#475569;">
                Reservation Details
              </td>
            </tr>
            <tr>
              <td style="padding:14px 18px 8px 18px;width:50%;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:3px;">Property</div>
                <div style="font-size:14px;font-weight:700;color:#0f172a;">${safeProperty}</div>
                ${safeLocation ? `<div style="font-size:12px;color:#64748b;margin-top:2px;">${safeLocation}</div>` : ''}
              </td>
              <td style="padding:14px 18px 8px 18px;width:50%;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:3px;">Confirmation</div>
                <div style="font-size:14px;font-weight:700;color:#0f766e;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">${safeRef || safeShortCode}</div>
                ${safeUnit ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${safeUnit}</div>` : ''}
              </td>
            </tr>
            ${
              safeCheckIn || safeCheckOut
                ? `<tr>
              <td style="padding:8px 18px 16px 18px;width:50%;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:3px;">Check-in</div>
                <div style="font-size:14px;font-weight:600;color:#0f172a;">${safeCheckIn || '—'}</div>
              </td>
              <td style="padding:8px 18px 16px 18px;width:50%;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:3px;">Check-out${safeNights ? ` · ${escapeHtml(safeNights)}` : ''}</div>
                <div style="font-size:14px;font-weight:600;color:#0f172a;">${safeCheckOut || '—'}</div>
              </td>
            </tr>`
                : ''
            }
          </table>
        </td>
      </tr>`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef2f7;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef2f7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:22px;overflow:hidden;border:1px solid #dde4ee;box-shadow:0 20px 50px -24px rgba(11,25,44,0.28);">
          <!-- Luxury accent ribbon -->
          <tr>
            <td style="height:5px;line-height:5px;font-size:0;background:#0d9488;background-image:linear-gradient(90deg,#0d9488 0%,#0284c7 52%,#6366f1 100%);">&nbsp;</td>
          </tr>
          <!-- Deep navy header -->
          <tr>
            <td style="background:#0b192c;background-image:linear-gradient(145deg,#0b192c 0%,#122b4a 65%,#0f3554 100%);padding:30px 28px 26px 28px;text-align:center;">
              <div style="display:inline-block;padding:5px 14px;border-radius:999px;background:rgba(45,212,191,0.14);border:1px solid rgba(45,212,191,0.34);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#5eead4;margin-bottom:12px;">
                Express Check-In Pass
              </div>
              <h1 style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">
                ${safeOrg}
              </h1>
              <p style="margin:8px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#cbd5e1;">
                Your personalized digital arrival pass is ready
              </p>
            </td>
          </tr>
          <!-- Greeting -->
          <tr>
            <td style="padding:28px 28px 18px 28px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <h2 style="margin:0 0 8px 0;font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.015em;">
                We look forward to welcoming you, ${safeGreetingName}
              </h2>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
                Present the QR pass below at the front desk when you arrive for smooth, instant check-in.
              </p>
            </td>
          </tr>
          <!-- Digital Boarding Pass QR Card -->
          <tr>
            <td style="padding:0 28px 24px 28px;" align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:340px;background:#ffffff;border:1.5px dashed #cbd5e1;border-radius:20px;">
                <tr>
                  <td style="padding:22px 22px 18px 22px;text-align:center;">
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#0f766e;margin-bottom:14px;">
                      Scan at Front Desk
                    </div>
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:10px;margin:0 auto;">
                      <tr>
                        <td align="center" style="line-height:0;">
                          <img src="${qrSrc}" width="212" height="212" alt="Check-In QR Code for ${safeGuestName}" style="display:block;width:212px;height:212px;border:0;border-radius:10px;" />
                        </td>
                      </tr>
                    </table>
                    <div style="margin-top:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#0f172a;">
                      ${safeGuestName}
                    </div>
                    <div style="margin-top:10px;display:inline-block;padding:6px 14px;border-radius:999px;background:#0b192c;color:#5eead4;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:13px;font-weight:700;letter-spacing:0.12em;">
                      ${safeShortCode}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${stayDetailsHtml}
          <!-- 3-step arrival guide -->
          <tr>
            <td style="padding:0 28px 28px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #e2e8f0;padding-top:20px;">
                <tr>
                  <td style="padding-top:18px;width:33.33%;text-align:center;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding-right:6px;">
                    <div style="display:inline-block;width:26px;height:26px;line-height:26px;border-radius:999px;background:#ccfbf1;color:#0f766e;font-size:12px;font-weight:800;margin-bottom:6px;">1</div>
                    <div style="font-size:12px;font-weight:700;color:#0f172a;">Save this pass</div>
                    <div style="font-size:11px;color:#64748b;margin-top:2px;line-height:1.4;">Keep this email handy or screenshot the code</div>
                  </td>
                  <td style="padding-top:18px;width:33.33%;text-align:center;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding-left:3px;padding-right:3px;">
                    <div style="display:inline-block;width:26px;height:26px;line-height:26px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:12px;font-weight:800;margin-bottom:6px;">2</div>
                    <div style="font-size:12px;font-weight:700;color:#0f172a;">Show on arrival</div>
                    <div style="font-size:11px;color:#64748b;margin-top:2px;line-height:1.4;">Our desk team scans it in seconds</div>
                  </td>
                  <td style="padding-top:18px;width:33.33%;text-align:center;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding-left:6px;">
                    <div style="display:inline-block;width:26px;height:26px;line-height:26px;border-radius:999px;background:#e0e7ff;color:#4338ca;font-size:12px;font-weight:800;margin-bottom:6px;">3</div>
                    <div style="font-size:12px;font-weight:700;color:#0f172a;">Enjoy your stay</div>
                    <div style="font-size:11px;color:#64748b;margin-top:2px;line-height:1.4;">Head straight to your room or bed</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <p style="margin:0;font-size:11.5px;line-height:1.5;color:#64748b;">
                Sent by <strong style="color:#334155;">${safeOrg}</strong> via StayPilot.<br />
                Please keep this pass private — it is linked to your guest profile.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${orgName || 'StayPilot'} — Express Check-In Pass`,
    '',
    `Hi ${greetingName},`,
    '',
    'Your digital check-in QR pass is attached and displayed above. Present it at the front desk when you arrive for express check-in.',
    '',
    `Pass Code: ${shortCode}`,
  ];
  if (booking) {
    textLines.push('');
    textLines.push('Reservation Details:');
    if (booking.propertyName) textLines.push(`- Property: ${booking.propertyName}`);
    if (booking.reference) textLines.push(`- Reference: ${booking.reference}`);
    if (booking.checkInDate) textLines.push(`- Check-in: ${formatFriendlyDate(booking.checkInDate)}`);
    if (booking.checkOutDate) textLines.push(`- Check-out: ${formatFriendlyDate(booking.checkOutDate)}`);
    if (unitLabel) textLines.push(`- Room/Bed: ${unitLabel}`);
  }
  textLines.push('', 'We look forward to welcoming you!');

  return { subject, html, text: textLines.join('\n') };
}

// Local HTML preview only — no external email API required.

app.post('/api/qr/email/preview', EMAIL_RATE_LIMITER, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ctx = await resolveCallerContext(req);
    if (ctx.orgId.startsWith('user:')) {
      return res.status(400).json({ error: 'No organization found for this account yet.' });
    }
    const guestId = String(req.body?.guestId || '').trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(guestId)) {
      return res.status(400).json({ error: 'Invalid guest identifier.' });
    }
    const encOrg = encodeURIComponent(ctx.orgId);
    const guest = await fetchGuestById(encOrg, guestId, ctx.token, false);
    if (!guest) {
      return res.status(404).json({ error: 'Guest not found in your organization.' });
    }
    const passCode = createGuestPassCode(guest.id, ctx.orgId);
    const shortCode = `SP-${String(guest.id).slice(0, 8).toUpperCase()}`;
    const [qrDataUrl, booking] = await Promise.all([
      QRCode.toDataURL(passCode, {
        width: 512,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#0b192c', light: '#ffffff' },
      }),
      fetchUpcomingGuestBooking(encOrg, guest.id, ctx.token),
    ]);
    const emailContent = buildGuestPassEmailContent({
      guest,
      orgName: ctx.orgName,
      shortCode,
      qrSrc: qrDataUrl,
      booking,
    });
    return res.json({
      to: String(req.body?.to || guest.email || '').trim(),
      subject: emailContent.subject,
      previewHtml: emailContent.html,
      shortCode,
      hasBooking: Boolean(booking),
    });
  } catch (err) {
    console.error('[QR Email Preview Error]', err?.status, err?.code, err?.message);
    return res.status(safeHttpStatus(err.status, 500)).json({
      error: err.message || 'Could not build email preview.',
    });
  }
});



// Serve local jsQR browser bundle (zero external CDN dependency)
app.get('/vendor/jsqr.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(path.join(__dirname, 'node_modules', 'jsqr', 'dist', 'jsQR.js'));
});

// ---------- Secure Account Password Change & Recovery Endpoints (Supabase Auth) ----------
const authRecoveryRateLimiter = createRateLimiter({ maxRequests: 12, windowMs: 60_000, prefix: 'auth-recovery' });

function extractRecoveryTokenFromInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return { accessToken: '', code: '' };
  if (/^\d{6,8}$/.test(s)) return { accessToken: '', code: s };
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s)) {
    return { accessToken: s, code: '' };
  }
  const m = s.match(/[#?&]access_token=([^&\s#]+)/);
  if (m && m[1]) {
    try {
      return { accessToken: decodeURIComponent(m[1]), code: '' };
    } catch {
      return { accessToken: m[1], code: '' };
    }
  }
  const tm = s.match(/[#?&]token=([^&\s#]+)/);
  if (tm && tm[1]) {
    try {
      const dec = decodeURIComponent(tm[1]);
      if (/^\d{6,8}$/.test(dec)) return { accessToken: '', code: dec };
    } catch {}
  }
  return { accessToken: '', code: '' };
}

function formatSupabaseAuthError(payload, fallback) {
  const rawMsg = String(
    (payload && (payload.msg || payload.error_description || payload.error || payload.message)) || ''
  ).trim();
  const code = String((payload && (payload.error_code || payload.code)) || '').toLowerCase();
  const lower = `${code} ${rawMsg}`.toLowerCase();
  if (lower.includes('rate limit') || lower.includes('over_email_send_rate_limit') || lower.includes('security purposes')) {
    return 'Supabase temporarily rate-limited recovery emails. Wait a moment, use your signed-in Change Password tab, or reset the user directly in Supabase Dashboard.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Your current password is incorrect.';
  }
  if (lower.includes('expired') || lower.includes('invalid') && lower.includes('otp')) {
    return 'That recovery code or link is invalid or has expired. Request a new code or use Owner Direct Reset.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'Please choose a new password that is different from your current password.';
  }
  return rawMsg || fallback;
}

app.use('/api/auth', enforceSameOrigin, authRecoveryRateLimiter, express.json({ limit: '16kb' }));

app.post('/api/auth/change-password', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!SUPABASE_PUBLISHABLE_KEY) {
    return res.status(503).json({ error: 'Authentication service is not configured.' });
  }
  const token = extractBearerToken(req);
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (!token) {
    return res.status(401).json({ error: 'Please sign in first to change your password without email.' });
  }
  if (!currentPassword) {
    return res.status(400).json({ error: 'Please enter your current password.' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
  }

  try {
    // 1. Identify signed-in user email from the caller's token
    const userRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/user`, {
      signal: AbortSignal.timeout(8000),
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
    });
    const userJson = await userRes.json().catch(() => ({}));
    if (!userRes.ok || !userJson.email) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }

    // 2. Re-authenticate with current password so an unlocked desk device cannot silently change the password
    const reauthRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: userJson.email, password: currentPassword }),
    });
    const reauthJson = await reauthRes.json().catch(() => ({}));
    if (!reauthRes.ok || !reauthJson.access_token) {
      return res.status(403).json({ error: formatSupabaseAuthError(reauthJson, 'Current password is incorrect.') });
    }

    // 3. Update the password in Supabase Auth using the freshly verified session
    const updRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/user`, {
      method: 'PUT',
      signal: AbortSignal.timeout(8000),
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${reauthJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: newPassword }),
    });
    const updJson = await updRes.json().catch(() => ({}));
    if (!updRes.ok) {
      return res.status(safeHttpStatus(updRes.status, 400)).json({
        error: formatSupabaseAuthError(updJson, 'Could not update your password.'),
      });
    }

    return res.json({
      ok: true,
      token: reauthJson.access_token,
      refreshToken: reauthJson.refresh_token || '',
      message: 'Password updated! Your new password is active immediately.',
    });
  } catch {
    return res.status(502).json({ error: 'Could not reach Supabase Auth. Please try again.' });
  }
});

app.post('/api/auth/send-recovery', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!SUPABASE_PUBLISHABLE_KEY) {
    return res.status(503).json({ error: 'Authentication service is not configured.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    return res.status(400).json({ error: 'Please enter a valid account email address.' });
  }

  let query = '';
  const rawRedirect = String(req.body?.redirectTo || '').trim();
  if (rawRedirect) {
    try {
      const u = new URL(rawRedirect);
      const reqHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      if ((u.protocol === 'https:' || u.protocol === 'http:') && u.host === reqHost) {
        query = `?redirect_to=${encodeURIComponent(u.origin + u.pathname)}`;
      }
    } catch {}
  }

  try {
    const supaRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/recover${query}`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    const supaJson = await supaRes.json().catch(() => ({}));
    if (!supaRes.ok) {
      return res.status(safeHttpStatus(supaRes.status, 400)).json({
        error: formatSupabaseAuthError(supaJson, 'Could not send a recovery code right now.'),
      });
    }
    return res.json({
      ok: true,
      message: 'Recovery request sent! Check your inbox/spam for a 6-digit code or link, then enter it below to set your new password.',
    });
  } catch {
    return res.status(502).json({ error: 'Could not reach Supabase Auth. Please try again.' });
  }
});

app.post('/api/auth/verify-recovery-code', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!SUPABASE_PUBLISHABLE_KEY) {
    return res.status(503).json({ error: 'Authentication service is not configured.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const codeOrToken = String(req.body?.codeOrToken || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  const headerToken = extractBearerToken(req);

  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
  }

  try {
    let recoveryAccessToken = '';
    let refreshToken = '';

    if (codeOrToken) {
      const parsed = extractRecoveryTokenFromInput(codeOrToken);
      if (parsed.accessToken) {
        recoveryAccessToken = parsed.accessToken;
      } else if (parsed.code) {
        if (!isValidEmailAddress(email)) {
          return res.status(400).json({ error: 'Please enter the account email associated with that 6-digit code.' });
        }
        const verifyRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/verify`, {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ type: 'recovery', email, token: parsed.code }),
        });
        const verifyJson = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyJson.access_token) {
          return res.status(safeHttpStatus(verifyRes.status, 400)).json({
            error: formatSupabaseAuthError(verifyJson, 'Invalid or expired recovery code.'),
          });
        }
        recoveryAccessToken = verifyJson.access_token;
        refreshToken = verifyJson.refresh_token || '';
      } else {
        return res.status(400).json({
          error: 'Paste either the 6–8 digit code from your email or the full recovery link URL.',
        });
      }
    } else if (headerToken) {
      recoveryAccessToken = headerToken;
    } else {
      return res.status(400).json({
        error: 'Enter your 6-digit recovery code (or paste your recovery link) to reset your password.',
      });
    }

    const updRes = await fetch(`${SUPABASE_ORIGIN}/auth/v1/user`, {
      method: 'PUT',
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${recoveryAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: newPassword }),
    });
    const updJson = await updRes.json().catch(() => ({}));
    if (!updRes.ok) {
      return res.status(safeHttpStatus(updRes.status, 400)).json({
        error: formatSupabaseAuthError(updJson, 'Could not update your password. Your recovery session may have expired.'),
      });
    }

    return res.json({
      ok: true,
      token: recoveryAccessToken,
      refreshToken,
      message: 'Your password has been updated! You can now sign in with your new password.',
    });
  } catch {
    return res.status(502).json({ error: 'Could not reach Supabase Auth. Please try again.' });
  }
});

// Unknown API routes return JSON 404 instead of index.html
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    maxAge: 0,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store');
    },
  })
);

const publicFiles = [
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'og-card.jpg',
  'sw.js',
  '404.html',
  'enhancements.css',
  'enhancements.js',
];

for (const file of publicFiles) {
  app.get(`/${file}`, (_req, res) => {
    if (file === 'sw.js' || file === 'enhancements.css' || file === 'enhancements.js' || file === '404.html') {
      res.setHeader('Cache-Control', 'no-store');
    } else if (file === 'og-card.jpg' || file === 'icon-192.png' || file === 'icon-512.png') {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    res.sendFile(path.join(__dirname, file));
  });
}

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Clean JSON error handler (prevents leaking HTML stack traces on malformed JSON or runtime errors)
app.use((err, req, res, _next) => {
  const status = err && Number.isInteger(err.status) ? err.status : 500;
  if (req.path.startsWith('/api/')) {
    const message =
      err instanceof SyntaxError && status === 400
        ? 'Invalid JSON request body.'
        : status >= 500
          ? 'Internal server error.'
          : err.message || 'Request failed.';
    return res.status(status).json({ error: message });
  }
  return res.status(status).type('text/plain').send(status >= 500 ? 'Internal server error.' : 'Bad request.');
});

app.listen(PORT, HOST, () => {
  console.log(`StayPilot running at http://${HOST}:${PORT}`);
});

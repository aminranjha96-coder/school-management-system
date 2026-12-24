const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';

const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const supabase =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : null;

const ALLOWED_TABLES = new Set([
  'students',
  'classes',
  'attendance',
  'staff',
  'leave_requests',
  'fee_ledger',
  'timetables',
  'results'
]);

function formatDateDDMMYYYY(inputDate = new Date()) {
  const d = inputDate instanceof Date ? inputDate : new Date(inputDate);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

async function fetchTableRows(table) {
  if (!ALLOWED_TABLES.has(table)) {
    return { data: [], error: `Unsupported table: ${table}` };
  }
  if (!supabase) {
    return {
      data: [],
      error: 'Supabase environment variables are not configured in Vercel.'
    };
  }
  const { data, error } = await supabase.from(table).select('*');
  if (error) {
    return { data: [], error: error.message };
  }
  return { data: data || [], error: null };
}

const DEFAULT_SETTINGS = {
  school_name: 'The Learning Zone',
  system_label: 'Enterprise School OS',
  campus_location: 'Adda 143 Murad, Hasilpur',
  phone: '',
  email: '',
  session_year: '2026-2027',
  logo_url: '',
  date_format: 'DD-MM-YYYY',
  theme_color: '#0f172a',
  accent_color: '#1d4ed8'
};

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(supabase),
    date: formatDateDDMMYYYY()
  });
});

app.get('/api/settings', async (req, res) => {
  try {
    if (!supabase) {
      return res.json({ settings: { ...DEFAULT_SETTINGS } });
    }
    const { data, error } = await supabase
      .from('school_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) {
      return res.json({
        settings: { ...DEFAULT_SETTINGS },
        warning: error.message
      });
    }
    return res.json({
      settings: { ...DEFAULT_SETTINGS, ...(data || {}) }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ error: 'Supabase client is not configured.' });
    }
    const payload = {
      id: 1,
      school_name: String(req.body.school_name || 'The Learning Zone').trim(),
      system_label: String(req.body.system_label || 'Enterprise School OS').trim(),
      campus_location: String(req.body.campus_location || '').trim(),
      phone: String(req.body.phone || '').trim(),
      email: String(req.body.email || '').trim(),
      session_year: String(req.body.session_year || '').trim(),
      logo_url: String(req.body.logo_url || '').trim(),
      date_format: String(req.body.date_format || 'DD-MM-YYYY').trim(),
      theme_color: String(req.body.theme_color || '#0f172a').trim(),
      accent_color: String(req.body.accent_color || '#1d4ed8').trim(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('school_settings')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ ok: true, settings: { ...DEFAULT_SETTINGS, ...data } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Generic Table CRUD API (/?api=data|save|delete)
app.use(async (req, res, next) => {
  if (req.path !== '/' || !req.query.api) {
    return next();
  }
  try {
    const apiMode = String(req.query.api || '').trim();

    if (apiMode === 'data') {
      const table = String(req.query.table || '').trim();
      const result = await fetchTableRows(table);
      if (result.error) {
        return res.status(400).json({ ok: false, error: result.error, rows: [] });
      }
      return res.json({ ok: true, table, rows: result.data });
    }

    if (apiMode === 'save' && req.method === 'POST') {
      const table = String(req.body?.table || req.query.table || '').trim();
      const payload = req.body?.payload;

      if (!ALLOWED_TABLES.has(table)) {
        return res.status(400).json({ ok: false, error: `Unsupported table: ${table}` });
      }
      if (!supabase) {
        return res.status(500).json({ ok: false, error: 'Supabase is not configured.' });
      }
      if (!payload || (typeof payload !== 'object' && !Array.isArray(payload))) {
        return res.status(400).json({ ok: false, error: 'Invalid payload data.' });
      }

      const { data, error } = await supabase.from(table).upsert(payload).select();
      if (error) {
        return res.status(400).json({ ok: false, error: error.message });
      }
      return res.json({ ok: true, table, data: data || [] });
    }

    if (apiMode === 'delete' && req.method === 'POST') {
      const table = String(req.body?.table || req.query.table || '').trim();
      const id = req.body?.id;

      if (!ALLOWED_TABLES.has(table)) {
        return res.status(400).json({ ok: false, error: `Unsupported table: ${table}` });
      }
      if (!supabase) {
        return res.status(500).json({ ok: false, error: 'Supabase is not configured.' });
      }
      if (!id) {
        return res.status(400).json({ ok: false, error: 'Record id is required.' });
      }

      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) {
        return res.status(400).json({ ok: false, error: error.message });
      }
      return res.json({ ok: true, table, deletedId: id });
    }

    return res.status(404).json({ ok: false, error: `Unknown api mode: ${apiMode}` });
  } catch (err) {
    console.error('API Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Unexpected server error' });
  }
});

const CLIENT_JS = `
const state = {
  activeKey: 'dashboard',
  attSelectedClass: '',
  attSelectedDate: new Date().toISOString().slice(0, 10)
};

function todayDDMMYYYY() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return dd + '-' + mm + '-' + yyyy;
}

window.applySchoolBranding = function applySchoolBranding(s) {
  if (!s) return;
  const schoolName = (s.school_name || 'The Learning Zone').trim();
  const systemLabel = (s.system_label || 'Enterprise School OS').trim();
  const fullTitle = schoolName + ' — ' + systemLabel;
  const themeColor = (s.theme_color || '#0f172a').trim();
  const accentColor = (s.accent_color || '#1d4ed8').trim();
  const logoUrl = (s.logo_url || '').trim();

  document.documentElement.style.setProperty('--topbar-bg', themeColor);
  document.documentElement.style.setProperty('--accent-color', accentColor);

  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.style.background = themeColor;

  const headerTitle = document.querySelector('#brandText, header .brand, .topbar .brand');
  if (headerTitle) headerTitle.textContent = fullTitle;

  const logoImg = document.getElementById('headerLogoImg');
  if (logoImg) {
    if (logoUrl) {
      logoImg.src = logoUrl;
      logoImg.style.display = 'inline-block';
    } else {
      logoImg.removeAttribute('src');
      logoImg.style.display = 'none';
    }
  }
  document.title = fullTitle;
};

async function fetchJsonRows(table) {
  const res = await fetch('/?api=data&table=' + encodeURIComponent(table));
  const json = await res.json();
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || ('Failed to load ' + table));
  }
  return Array.isArray(json.rows) ? json.rows : [];
}

async function renderActiveModule(key) {
  state.activeKey = key || 'dashboard';
  const container = document.getElementById('moduleContainer');
  const metaEl = document.getElementById('headerMeta');
  if (metaEl) {
    metaEl.textContent = 'Date: ' + todayDDMMYYYY() + ' | Active: ' + state.activeKey;
  }
  if (!container) return;

  container.innerHTML = '<div class="card">Loading module data...</div>';

  try {
    if (typeof window.renderSchoolModule === 'function') {
      await window.renderSchoolModule(state.activeKey, container, state);
    } else {
      container.innerHTML = '<div class="card">Module renderer ready.</div>';
    }
  } catch (err) {
    container.innerHTML =
      '<div class="card error-box"><strong>Error:</strong> ' +
      String(err && err.message ? err.message : err) +
      '</div>';
  }
}

(async function syncSavedSchoolBranding() {
  try {
    const res = await fetch('/api/settings');
    if (!res.ok) return;
    const json = await res.json();
    if (json && json.settings) {
      window.applySchoolBranding(json.settings);
    }
  } catch (_) {}
})();

function initPortal() {
  const navEl = document.getElementById('navButtons');
  if (navEl) {
    navEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-key]');
      if (!btn) return;
      const key = btn.getAttribute('data-key');
      navEl.querySelectorAll('button[data-key]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderActiveModule(key);
    });
  }
  renderActiveModule(state.activeKey);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPortal);
} else {
  initPortal();
}
`;

app.get('/app.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(CLIENT_JS);
});

app.get('/', (req, res) => {
  const navItems = [
    { key: 'dashboard', name: '1. Dashboard' },
    { key: 'admission', name: '2. Admission' },
    { key: 'attendance', name: '3. Attendance' },
    { key: 'fee_collection', name: '4. Fee Collection' },
    { key: 'exam', name: '5. Exam' },
    { key: 'hrm', name: '6. HRM' },
    { key: 'timetable', name: '7. Time Table' },
    { key: 'accounts', name: '8. Accounts' },
    { key: 'staff_allocation', name: '9. Staff Allocation' },
    { key: 'whatsapp', name: '10. WhatsApp' },
    { key: 'sms_template', name: '11. SMS Template' },
    { key: 'setting', name: '12. Setting' }
  ];

  const navHtml = navItems
    .map(
      (m, idx) =>
        `<button type="button" data-key="${m.key}" class="${idx === 0 ? 'active' : ''}">${m.name}</button>`
    )
    .join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone — Enterprise School OS</title>
  <style>
    :root { --topbar-bg: #0f172a; --accent-color: #1d4ed8; }
    *, *::before, *::after { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; }
    .topbar { background: var(--topbar-bg); color: #fff; padding: 14px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; transition: background 0.2s ease; }
    .brand-wrap { display: flex; align-items: center; gap: 10px; }
    .brand-logo { width: 38px; height: 38px; border-radius: 8px; object-fit: cover; background: #fff; padding: 2px; display: none; }
    .brand { font-size: 18px; font-weight: 700; }
    .meta { font-size: 13px; color: rgba(255,255,255,0.85); }
    .nav { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 20px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .nav button { padding: 8px 14px; border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 600; transition: all 0.15s ease; }
    .nav button.active { background: var(--accent-color); color: #fff; border-color: var(--accent-color); }
    .wrap { max-width: 1200px; margin: 20px auto; padding: 0 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 16px; }
    .error-box { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; }

    /* Approved Colorful Student Fee Ledger & Receipt Styles */
    .tlz-ledger-sheet { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06); margin-top: 12px; }
    .tlz-ledger-banner { background: linear-gradient(90deg, #1e3a8a 0%, #0f766e 100%); color: #ffffff; padding: 20px 24px; text-align: center; border-bottom: 4px solid #eab308; }
    .tlz-ledger-banner h3 { margin: 0; font-size: 22px; letter-spacing: 0.4px; font-weight: 800; }
    .tlz-ledger-banner p { margin: 4px 0 0; font-size: 13px; opacity: 0.92; }
    .tlz-ledger-body { padding: 20px 24px 24px; }
    .tlz-ledger-pill-wrap { display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: 16px; }
    .tlz-ledger-pill-wrap::before, .tlz-ledger-pill-wrap::after { content: ''; height: 2px; flex: 1; background: linear-gradient(90deg, #1d4ed8, #0d9488); border-radius: 2px; }
    .tlz-ledger-pill { padding: 8px 22px; border-radius: 10px; border: 2px solid #1d4ed8; border-right-color: #0d9488; border-bottom-color: #0d9488; font-size: 15px; font-weight: 800; color: #0f172a; background: #f8fafc; }
    .tlz-ledger-meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 16px; border: 1.5px solid #3b82f6; border-radius: 10px; background: #f8fafc; margin-bottom: 16px; font-size: 13px; }
    .tlz-ledger-fn-badge { background: #0f766e; color: #fff; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 5px; margin-right: 6px; }
    .tlz-ledger-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 18px; }
    .tlz-ledger-card { position: relative; border-radius: 12px; padding: 16px 14px 14px; text-align: center; background: #ffffff; }
    .tlz-ledger-card.dues { border: 2px solid #2563eb; }
    .tlz-ledger-card.dues::before { content: ''; position: absolute; top: -6px; left: 50%; transform: translateX(-50%); width: 48%; height: 6px; background: #2563eb; border-radius: 6px 6px 0 0; }
    .tlz-ledger-card.paid { border: 2px solid #10b981; }
    .tlz-ledger-card.paid::before { content: ''; position: absolute; top: -6px; left: 50%; transform: translateX(-50%); width: 48%; height: 6px; background: #10b981; border-radius: 6px 6px 0 0; }
    .tlz-ledger-card.balance { border: 2px solid #f59e0b; }
    .tlz-ledger-card.balance::before { content: ''; position: absolute; top: -6px; left: 50%; transform: translateX(-50%); width: 48%; height: 6px; background: #f59e0b; border-radius: 6px 6px 0 0; }
    .tlz-ledger-card-label { font-size: 12px; font-weight: 800; letter-spacing: 0.4px; }
    .tlz-ledger-card.dues .tlz-ledger-card-label { color: #1d4ed8; }
    .tlz-ledger-card.paid .tlz-ledger-card-label { color: #059669; }
    .tlz-ledger-card.balance .tlz-ledger-card-label { color: #d97706; }
    .tlz-ledger-card-val { font-size: 23px; font-weight: 900; color: #0f172a; margin-top: 6px; }
    .tlz-settled-pill { display: inline-block; margin-top: 6px; padding: 2px 12px; border-radius: 999px; background: #16a34a; color: #fff; font-size: 11px; font-weight: 800; letter-spacing: 0.5px; }
    .tlz-ledger-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 0; }
    .tlz-ledger-table thead th { background: #1e3a8a; color: #fff; font-weight: 700; padding: 10px 10px; border: 1px solid #1e40af; }
    .tlz-ledger-table tbody tr:nth-child(even) { background: #f8fafc; }
    .tlz-ledger-table tbody td { padding: 9px 10px; border: 1px solid #e2e8f0; }
    .tlz-ledger-footer-bars { display: grid; grid-template-columns: 1.5fr 1fr 0.7fr; gap: 8px; margin: 18px 0 14px; }
    .tlz-ledger-footer-bars span:nth-child(1) { height: 5px; background: #1e3a8a; border-radius: 4px; }
    .tlz-ledger-footer-bars span:nth-child(2) { height: 5px; background: #0d9488; border-radius: 4px; }
    .tlz-ledger-footer-bars span:nth-child(3) { height: 5px; background: #eab308; border-radius: 4px; }
    .tlz-ledger-sign-row { display: flex; justify-content: space-between; align-items: flex-end; font-size: 13px; padding-top: 6px; }
    .tlz-ledger-sign-line { min-width: 160px; border-bottom: 1.5px solid #475569; padding-bottom: 3px; text-align: center; font-weight: 700; }
    .tlz-ledger-bottom-tag { margin: 16px auto 0; width: fit-content; padding: 5px 18px; border-radius: 999px; background: #e2e8f0; color: #334155; font-size: 12px; font-weight: 600; }
    #tlz-receipt-sheet { border-top: 6px solid #1e3a8a !important; border-bottom: 4px solid #0f766e !important; box-shadow: 0 16px 36px rgba(15, 23, 42, 0.22); }

    @media (max-width: 700px) { .tlz-ledger-cards { grid-template-columns: 1fr; } }

    /* Fixed @media print CSS */
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; }
      .topbar, .nav, #navButtons, .no-print, #feeTabPanel strong.no-print, #feeTabPanel .no-print,
      #feeActionMsg, #collectFeeForm, .card > div:first-child, .card > div:nth-child(2),
      .card > div:nth-child(5), .card > h4, .card > table {
        display: none !important;
      }
      #feePrintableArea, #feeLedgerPrintableArea, #startMonthSlipWrap, #startMonthSlipPrintable,
      #classBatchSlipWrap, #studentSingleSlipWrap, #familyChallanWrap {
        display: block !important;
        visibility: visible !important;
        position: static !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        box-shadow: none !important;
      }
      #feePrintableArea *, #feeLedgerPrintableArea *, #startMonthSlipWrap *, #startMonthSlipPrintable *,
      #classBatchSlipWrap *, #studentSingleSlipWrap *, #familyChallanWrap * {
        visibility: visible !important;
      }
      #tlz-receipt-modal[style*="display: flex"], #tlz-receipt-modal[style*="display: block"] {
        display: block !important;
        visibility: visible !important;
        position: fixed !important;
        inset: 0 !important;
        background: #fff !important;
      }
      #tlz-receipt-modal[style*="display: flex"] *, #tlz-receipt-modal[style*="display: block"] * {
        visibility: visible !important;
      }
    }
  </style>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    .tlz-urdu-slip {
      font-family: 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', Tahoma, Arial, sans-serif;
      direction: rtl;
      text-align: right;
      line-height: 2.1;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand-wrap">
      <img id="headerLogoImg" class="brand-logo" alt="School Logo" />
      <div id="brandText" class="brand">The Learning Zone — Enterprise School OS</div>
    </div>
    <div id="headerMeta" class="meta">Loading...</div>
  </header>
  <nav id="navButtons" class="nav">${navHtml}</nav>
  <main class="wrap">
    <div id="moduleContainer"></div>
  </main>
  <script src="/app.js"></script>
  <script src="/module-renderer.js"></script>
</body>
</html>`);
});
const MODULE_RENDERER_JS = `
const PRESET_CLASSES = [
  { class_name: 'Play Group', section_name: 'Butterfly' },
  { class_name: 'Play Group', section_name: 'Rainbow' },
  { class_name: 'Play Group', section_name: 'Dolphin' },
  { class_name: 'Nursery', section_name: 'Butterfly' },
  { class_name: 'Nursery', section_name: 'Rainbow' },
  { class_name: 'Nursery', section_name: 'Dolphin' },
  { class_name: 'KG', section_name: 'Butterfly' },
  { class_name: 'KG', section_name: 'Rainbow' },
  { class_name: 'KG', section_name: 'Dolphin' },
  { class_name: 'Class 1', section_name: 'Rose' },
  { class_name: 'Class 1', section_name: 'Tulip' },
  { class_name: 'Class 1', section_name: 'Marigold' },
  { class_name: 'Class 2', section_name: 'Rose' },
  { class_name: 'Class 2', section_name: 'Tulip' },
  { class_name: 'Class 2', section_name: 'Marigold' },
  { class_name: 'Class 3', section_name: 'Rose' },
  { class_name: 'Class 3', section_name: 'Tulip' },
  { class_name: 'Class 3', section_name: 'Marigold' },
  { class_name: 'Class 4', section_name: 'Rose' },
  { class_name: 'Class 4', section_name: 'Tulip' },
  { class_name: 'Class 4', section_name: 'Marigold' },
  { class_name: 'Class 5', section_name: 'Limelight' },
  { class_name: 'Class 5', section_name: 'Sapphire' },
  { class_name: 'Class 6', section_name: 'Limelight' },
  { class_name: 'Class 6', section_name: 'Sapphire' },
  { class_name: 'Class 7', section_name: 'Limelight' },
  { class_name: 'Class 7', section_name: 'Sapphire' },
  { class_name: 'Class 8', section_name: 'Limelight' },
  { class_name: 'Class 8', section_name: 'Sapphire' },
  { class_name: 'Class 9', section_name: 'Biology' },
  { class_name: 'Class 9', section_name: 'Computer' },
  { class_name: 'Class 10', section_name: 'Biology' },
  { class_name: 'Class 10', section_name: 'Computer' }
];

function buildClassOptions(dbClasses) {
  const baseList = Array.isArray(dbClasses) && dbClasses.length ? dbClasses : PRESET_CLASSES;
  const fallbackSectionsByKey = {
    'prep': ['Butterfly', 'Rainbow', 'Dolphin'],
    'grade 1': ['Rose', 'Tulip', 'Marigold'],
    'class 1': ['Rose', 'Tulip', 'Marigold'],
    'grade 2': ['Rose', 'Tulip', 'Marigold'],
    'class 2': ['Rose', 'Tulip', 'Marigold'],
    'grade 3': ['Rose', 'Tulip', 'Marigold'],
    'class 3': ['Rose', 'Tulip', 'Marigold'],
    'grade 4': ['Rose', 'Tulip', 'Marigold'],
    'class 4': ['Rose', 'Tulip', 'Marigold'],
    'grade 5': ['Limelight', 'Sapphire'],
    'class 5': ['Limelight', 'Sapphire'],
    'grade 6': ['Limelight', 'Sapphire'],
    'class 6': ['Limelight', 'Sapphire'],
    'grade 7': ['Limelight', 'Sapphire'],
    'class 7': ['Limelight', 'Sapphire'],
    'pre-9th': ['Biology', 'Computer'],
    '9th': ['Biology', 'Computer'],
    '10th': ['Biology', 'Computer']
  };

  const normalizeClassKey = (val) =>
    String(val || '').trim().toLowerCase().replace(/\\s+/g, ' ');

  const formatted = baseList.flatMap((c) => {
    if (typeof c === 'string') {
      const s = c.trim();
      return s && s !== '-' ? [s] : [];
    }
    const clsRaw = String(c.class_name || c.class || c.grade || c.name || c.title || '').trim();
    const secRaw = String(c.section_name || c.section || c.sec || c.section_title || '').trim();

    if (!clsRaw || clsRaw === '-') return [];
    if (secRaw && secRaw !== '-' && secRaw.toLowerCase() !== 'undefined' && secRaw.toLowerCase() !== 'null') {
      return [clsRaw + ' - ' + secRaw];
    }

    const normCls = normalizeClassKey(clsRaw);
    const extraSecs = fallbackSectionsByKey[normCls];
    if (extraSecs && extraSecs.length) {
      return extraSecs.map((sec) => clsRaw + ' - ' + sec);
    }

    const altKey = normCls.startsWith('grade ')
      ? normCls.replace(/^grade\\s+/, 'class ')
      : normCls.replace(/^class\\s+/, 'grade ');
    const altSecs = fallbackSectionsByKey[altKey];
    if (altSecs && altSecs.length) {
      return altSecs.map((sec) => clsRaw + ' - ' + sec);
    }

    const matchedPresets = PRESET_CLASSES.filter((p) => {
      const pCls = normalizeClassKey(p.class_name);
      return pCls === normCls || pCls === altKey;
    });

    if (matchedPresets.length) {
      return matchedPresets
        .map((p) => String(p.section_name || '').trim())
        .filter(Boolean)
        .map((sec) => clsRaw + ' - ' + sec);
    }
    return [clsRaw];
  });

  const uniqueOptions = [...new Set(formatted)];
  return uniqueOptions
    .map((label) => '<option value="' + label.replace(/"/g, '&quot;') + '">' + label + '</option>')
    .join('');
}

// Global Fee Receipt & Report Helpers
window.tlzPrintCollectionReport = function () {
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  window.print();
};
var escapeHtml = window.escapeHtml = function (v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};
var pkr = window.pkr = function (n) {
  var num = Number(n || 0);
  return 'PKR ' + num.toLocaleString('en-US', { maximumFractionDigits: 0 });
};

window.tlzPrintStudentLedger = function () {
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  document.body.classList.remove('tlz-print-report-mode');
  document.body.classList.add('tlz-print-ledger-mode');
  window.print();
  setTimeout(function () {
    document.body.classList.remove('tlz-print-ledger-mode');
  }, 500);
};

window.tlzBuildStartMonthSlip = function (studentId, onlyParent) {
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var rawList = (typeof students !== 'undefined' && students) || ctx.students || [];
  var list = Array.isArray(rawList) ? rawList : Object.values(rawList || {});
  var stMap = (typeof studentById !== 'undefined' && studentById) || {};
  var famMap = (typeof familyById !== 'undefined' && familyById) || {};
  var rawBills = (typeof safeBills !== 'undefined' && safeBills) || ctx.bills || [];
  var billsList = Array.isArray(rawBills) ? rawBills : Object.values(rawBills || {});
  var rawPays = (typeof safePayments !== 'undefined' && safePayments) || ctx.payments || [];
  var payList = Array.isArray(rawPays) ? rawPays : Object.values(rawPays || {});

  var st = stMap[studentId] || list.find(function (x) { return String(x.id) === String(studentId); }) || list[0] || {};
  var selEl = document.getElementById('slipStudentSelect');
  var stName = st.full_name || st.name || (selEl && selEl.selectedOptions[0] ? selEl.selectedOptions[0].text.split(' (')[0] : '-');
  var stClass = st.class_name || st.class || (selEl && selEl.selectedOptions[0] && selEl.selectedOptions[0].text.match(/\\(([^)]+)\\)/) ? selEl.selectedOptions[0].text.match(/\\(([^)]+)\\)/)[1] : '-');
  var fam = famMap[st.family_id] || {};
  var fn = fam.family_number || st.family_number || st.fn || '-';

  var stBills = billsList.filter(function (b) { return String(b.student_id) === String(st.id); });
  var latestBill = stBills[0] || {};
  var monthlyFee = Number(latestBill._net || latestBill.net_amount || st.monthly_fee || 1500);
  var arrears = Math.max(0, Number(latestBill._balance || 0));
  var totalPayable = monthlyFee + (stBills.length > 1 ? arrears : 0);

  var stPays = payList
    .filter(function (p) { return String(p.student_id) === String(st.id); })
    .sort(function (a, b) {
      return String(b.payment_date || b.created_at || '').localeCompare(String(a.payment_date || a.created_at || ''));
    });
  var lastPay = stPays[0] || null;

  var dNow = new Date();
  var dd = String(dNow.getDate()).padStart(2, '0');
  var mm = String(dNow.getMonth() + 1).padStart(2, '0');
  var yyyy = String(dNow.getFullYear());
  var curDisplayDate = (typeof displayDate !== 'undefined' && displayDate) ? displayDate : (dd + '-' + mm + '-' + yyyy);
  var monthLabel = latestBill.billing_month || (yyyy + '-' + mm);
  var slipNo = 'SLIP-' + String(fn).replace(/[^A-Za-z0-9]/g, '') + '-' + String(monthLabel).replace(/[^0-9]/g, '');
  var mMatch = String(monthLabel || '').match(/^(\\d{4})[-/](\\d{2})$/);
  var dueYm = mMatch ? (mMatch[2] + '-' + mMatch[1]) : String(monthLabel || (mm + '-' + yyyy));

  function fmtDate(raw) {
    if (!raw) return '-';
    var s = String(raw).slice(0, 10);
    if (/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return s.slice(8, 10) + '-' + s.slice(5, 7) + '-' + s.slice(0, 4);
    return escapeHtml(s);
  }

  var payAmt = Number(lastPay && (lastPay.amount || lastPay.paid_amount || lastPay.fee_amount || 0));
  var lastDepositText = (lastPay && payAmt > 0)
    ? (pkr(payAmt) + ' on ' + fmtDate(lastPay.payment_date || lastPay.created_at))
    : 'No prior deposit recorded';

  function copyCard(copyTitle) {
    return (
      '<div style="border:1px solid #1e3a8a;border-radius:8px;overflow:hidden;background:#fff;font-family:Segoe UI,Arial,sans-serif;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;background:linear-gradient(90deg,#1e3a8a 0%,#312e81 100%);color:#fff;padding:9px 14px;gap:10px;">' +
          '<div style="width:92px;"></div>' +
          '<div style="flex:1;text-align:center;">' +
            '<div style="font-size:14px;font-weight:700;letter-spacing:0.4px;">THE LEARNING ZONE SYSTEM OF EDUCATION</div>' +
            '<div style="font-size:11px;color:#fde68a;">Adda 143 Murad, Hasilpur &bull; Monthly Fee Slip/Challan</div>' +
          '</div>' +
          '<div style="text-align:right;min-width:92px;">' +
            '<span style="display:inline-block;background:#eab308;color:#0f172a;font-size:10px;font-weight:800;padding:2px 8px;border-radius:4px;">' + copyTitle + '</span>' +
            '<div style="font-size:10px;color:#e2e8f0;margin-top:2px;">' + escapeHtml(slipNo) + '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 12px;padding:9px 14px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:12px;">' +
          '<div><span style="color:#64748b;">Student:</span> <strong>' + escapeHtml(stName) + '</strong></div>' +
          '<div><span style="color:#64748b;">Class:</span> <strong>' + escapeHtml(stClass) + '</strong></div>' +
          '<div><span style="color:#64748b;">Family No (FN):</span> <strong>' + escapeHtml(fn) + '</strong></div>' +
          '<div><span style="color:#64748b;">Billing Month:</span> <strong>' + escapeHtml(monthLabel) + '</strong></div>' +
          '<div><span style="color:#64748b;">Issue Date:</span> <strong>' + curDisplayDate + '</strong></div>' +
          '<div><span style="color:#64748b;">Due Date:</span> <strong style="color:#b91c1c;">10-' + escapeHtml(dueYm) + '</strong></div>' +
        '</div>' +
        '<div style="padding:10px 14px;">' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
            '<thead>' +
              '<tr style="background:#eef2ff;color:#1e3a8a;">' +
                '<th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Fee Particulars</th>' +
                '<th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;width:150px;">Amount (PKR)</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' +
              '<tr><td style="border:1px solid #cbd5e1;padding:6px 8px;">Monthly Tuition Fee</td><td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">' + pkr(monthlyFee) + '</td></tr>' +
              '<tr><td style="border:1px solid #cbd5e1;padding:6px 8px;">Previous Arrears / Late Fine</td><td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">' + pkr(stBills.length > 1 ? arrears : 0) + '</td></tr>' +
              '<tr style="background:#f1f5f9;"><td style="border:1px solid #cbd5e1;padding:7px 8px;font-weight:700;color:#0f172a;">Total Payable Within Due Date</td><td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:right;font-weight:800;color:#1e3a8a;">' + pkr(totalPayable) + '</td></tr>' +
            '</tbody>' +
          '</table>' +
          '<div style="margin-top:8px;padding:6px 10px;background:#ecfdf5;border-left:3px solid #0f766e;font-size:11.5px;color:#065f46;">' +
            '<strong>Last Fee Deposited:</strong> ' + escapeHtml(lastDepositText) +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-top:14px;">' +
            '<span class="tlz-urdu-slip" style="flex:1;min-width:0;">\\u0645\\u062d\\u062a\\u0631\\u0645 \\u0648\\u0627\\u0644\\u062f\\u06cc\\u0646 \\u0627\\u0644\\u0633\\u0644\\u0627\\u0645 \\u0639\\u0644\\u06cc\\u06a9\\u0645\\u060c \\u0622\\u067e \\u0633\\u06d2 \\u06af\\u0632\\u0627\\u0631\\u0634 \\u06c1\\u06d2 \\u06a9\\u0647 \\u0627\\u067e\\u0646\\u06d2 \\u0628\\u0686\\u0648\\u06ba \\u06a9\\u06cc \\u0641\\u06cc\\u0633 \\u0627\\u0648\\u0631 \\u0628\\u0642\\u0627\\u06cc\\u0627 \\u062c\\u0627\\u062a 10 \\u062a\\u0627\\u0631\\u06cc\\u062e \\u0633\\u06d2 \\u067e\\u06c1\\u0644\\u06d2 \\u0627\\u062f\\u0627 \\u06a9\\u0631\\u06cc\\u06ba \\u0627\\u0648\\u0631 \\u0627\\u067e\\u0646\\u06d2 \\u0627\\u062d\\u0633\\u0627\\u0633\\u0650 \\u0630\\u0645\\u06c1 \\u062f\\u0627\\u0631\\u06cc \\u06a9\\u0627 \\u062b\\u0628\\u0648\\u062a \\u062f\\u06cc\\u06ba\\u060c \\u0622\\u067e \\u06a9\\u06cc \\u062a\\u0648\\u062c\\u06c1 \\u06a9\\u0627 \\u0628\\u06c1\\u062a \\u0634\\u06a9\\u0631\\u06cc\\u06c1\\u06d4</span>' +
            '<span style="white-space:nowrap;border-top:1px solid #64748b;padding-top:3px;min-width:150px;text-align:center;font-size:11px;color:#475569;">Accountant / Principal</span>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  if (onlyParent) {
    return (
      '<div id="startMonthSlipPrintable" style="display:grid;grid-template-columns:1fr;gap:10px;width:100%;">' +
        copyCard('PARENT COPY') +
      '</div>'
    );
  }

  return (
    '<div id="startMonthSlipPrintable" style="display:grid;grid-template-columns:1fr;gap:10px;width:100%;">' +
      copyCard('PARENT COPY') +
      '<div style="border-top:1px dashed #64748b;text-align:center;font-size:11px;color:#475569;padding-top:2px;">&#9986; Tear Here</div>' +
      copyCard('SCHOOL COPY') +
    '</div>'
  );
};

window.tlzPrintStartMonthSlip = function (studentId, onlyParent) {
  var sel = document.getElementById('slipStudentSelect');
  var wrap = document.getElementById('startMonthSlipWrap');
  var targetId = (studentId !== undefined && studentId !== null && studentId !== '')
    ? studentId
    : (sel ? sel.value : '');
  if (wrap) {
    wrap.innerHTML = window.tlzBuildStartMonthSlip(targetId, !!onlyParent);
  }
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  window.print();
};

window.tlzPrintParentOnlySlip = function () {
  window.tlzPrintStartMonthSlip(null, true);
};

window.tlzFilterSlipCopy = function (html, copyMode) {
  if (!copyMode || copyMode === 'both') return html;
  var tmp = document.createElement('div');
  tmp.innerHTML = html;
  var targetLabel = copyMode === 'school' ? 'SCHOOL COPY' : 'PARENT COPY';
  var blocks = Array.from(tmp.children || []);
  var matched = blocks.filter(function (el) {
    return (el.textContent || '').toUpperCase().indexOf(targetLabel) !== -1;
  });
  return matched.length ? matched.map(function (el) { return el.outerHTML; }).join('') : html;
};

window.tlzPrintBatchClassSlips = function (copyMode) {
  var mode = copyMode || 'both';
  var cls = (document.getElementById('classPrintClassSelect') || {}).value || 'ALL';
  var sec = (document.getElementById('classPrintSectionSelect') || {}).value || 'ALL';
  var wrap = document.getElementById('classBatchSlipWrap');
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var list = Array.isArray(ctx.students) ? ctx.students : Object.values(ctx.students || {});

  var matched = list.filter(function (s) {
    var okCls = (cls === 'ALL') || String(s.class_name || '').trim() === cls;
    var okSec = (sec === 'ALL') || String(s.section_name || '').trim() === sec;
    return okCls && okSec;
  });
  if (!matched.length) matched = list.slice(0, 1);

  if (wrap) {
    wrap.innerHTML = matched.map(function (st, i) {
      var slipHtml = window.tlzFilterSlipCopy(window.tlzBuildStartMonthSlip(st.id, mode === 'parent'), mode);
      return (
        '<div style="' + (i > 0 ? 'page-break-before:always;margin-top:12px;' : '') + '">' +
          slipHtml +
        '</div>'
      );
    }).join('');
  }
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  window.print();
};

window.tlzPrintSingleStudentSlip = function (copyMode) {
  var mode = copyMode || 'both';
  var sid = (document.getElementById('stuPrintSelect') || {}).value || '';
  var wrap = document.getElementById('studentSingleSlipWrap');
  if (wrap) {
    var raw = window.tlzBuildStartMonthSlip(sid, mode === 'parent');
    wrap.innerHTML = window.tlzFilterSlipCopy(raw, mode);
  }
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  window.print();
};

window.tlzFilterStudentPrintList = function () {
  var q = ((document.getElementById('stuPrintSearchInput') || {}).value || '').trim().toLowerCase();
  var sel = document.getElementById('stuPrintSelect');
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var list = Array.isArray(ctx.students) ? ctx.students : Object.values(ctx.students || {});
  if (!sel) return;

  var filtered = list.filter(function (s) {
    if (!q) return true;
    var hay = [s.full_name, s.class_name, s.section_name, s.family_number, s.family_code, s.admission_no]
      .filter(Boolean).join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  var pool = filtered.length ? filtered : list;

  sel.innerHTML = pool.map(function (s) {
    var meta = (s.class_name || '') + (s.section_name ? ' - ' + s.section_name : '');
    return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.full_name) + (meta ? ' (' + escapeHtml(meta) + ')' : '') + '</option>';
  }).join('');

  var wrap = document.getElementById('studentSingleSlipWrap');
  if (wrap && pool[0]) {
    wrap.innerHTML = window.tlzBuildStartMonthSlip(pool[0].id, false);
  }
};

document.addEventListener('change', function (e) {
  if (e.target && e.target.id === 'stuPrintSelect') {
    var w = document.getElementById('studentSingleSlipWrap');
    if (w && window.tlzBuildStartMonthSlip) {
      w.innerHTML = window.tlzBuildStartMonthSlip(e.target.value, false);
    }
  }
});

window.tlzPrintFamilyChallan = function () {
  var fnVal = (document.getElementById('famPrintSelect') || {}).value || '';
  var wrap = document.getElementById('familyChallanWrap');
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var list = Array.isArray(ctx.students) ? ctx.students : Object.values(ctx.students || {});
  var famMap = ctx.families || {};
  var siblings = list.filter(function (s) {
    var fn = (famMap[s.family_id] && famMap[s.family_id].family_number) || s.family_number || s.family_code || '';
    return String(fn) === String(fnVal);
  });
  if (!siblings.length) siblings = list.slice(0, 1);

  var totalAmt = siblings.reduce(function (sum, st) {
    var bills = (ctx.bills || []).filter(function (b) { return String(b.student_id) === String(st.id); });
    var b0 = bills[0] || {};
    return sum + Number(b0._balance != null ? b0._balance : (b0._net || b0.net_amount || st.monthly_fee || 1500));
  }, 0);

  var rowsHtml = siblings.map(function (st, idx) {
    var bills = (ctx.bills || []).filter(function (b) { return String(b.student_id) === String(st.id); });
    var b0 = bills[0] || {};
    var amt = Number(b0._balance != null ? b0._balance : (b0._net || b0.net_amount || st.monthly_fee || 1500));
    return (
      '<tr>' +
        '<td style="border:1px solid #cbd5e1;padding:6px 8px;">' + (idx + 1) + '</td>' +
        '<td style="border:1px solid #cbd5e1;padding:6px 8px;"><strong>' + escapeHtml(st.full_name || '-') + '</strong></td>' +
        '<td style="border:1px solid #cbd5e1;padding:6px 8px;">' + escapeHtml((st.class_name || '') + (st.section_name ? ' - ' + st.section_name : '')) + '</td>' +
        '<td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">' + pkr(amt) + '</td>' +
      '</tr>'
    );
  }).join('');

  if (wrap) {
    wrap.innerHTML =
      '<div style="border:1px solid #1e3a8a;border-radius:8px;overflow:hidden;background:#fff;font-family:Segoe UI,Arial,sans-serif;">' +
        '<div style="background:linear-gradient(90deg,#1e3a8a 0%,#312e81 100%);color:#fff;padding:10px 14px;text-align:center;">' +
          '<div style="font-size:14px;font-weight:700;">THE LEARNING ZONE SYSTEM OF EDUCATION</div>' +
          '<div style="font-size:11px;color:#fde68a;">Adda 143 Murad, Hasilpur &bull; Combined Family (FN) Challan</div>' +
        '</div>' +
        '<div style="padding:10px 14px;font-size:12px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">' +
          '<strong>Family Number (FN):</strong> ' + escapeHtml(fnVal || '-') + ' &nbsp;|&nbsp; <strong>Siblings:</strong> ' + siblings.length +
        '</div>' +
        '<div style="padding:12px 14px;">' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
            '<thead><tr style="background:#eef2ff;color:#1e3a8a;"><th>#</th><th>Student</th><th>Class</th><th style="text-align:right;">Fee / Balance</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
          '<div style="margin-top:10px;text-align:right;font-size:14px;font-weight:800;color:#1e3a8a;">Combined Payable: ' + pkr(totalAmt) + '</div>' +
        '</div>' +
      '</div>';
  }
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  window.print();
};

window.tlzQuickFillBill = function (sid, bn, bal) {
  var s = document.getElementById('spStudentSelect');
  if (s && sid) s.value = sid;
  var b = document.getElementById('spBillNo');
  if (b) b.value = bn || '';
  var a = document.getElementById('spAmount');
  if (a) a.value = bal > 0 ? bal : '';
};

window.tlzOpenReceipt = function (pid, ov) {
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var p = ov || (ctx.payments || []).find(function (x) { return String(x.id) === String(pid); }) || {};
  var b = (ctx.bills || []).find(function (x) {
    return (p.bill_id && x.id === p.bill_id) || (p.bill_no && x.bill_no === p.bill_no) || (!p.bill_no && x.student_id === p.student_id);
  }) || {};
  var st = (ctx.students || {})[p.student_id || b.student_id] || {};
  var fn = (ctx.families || {})[b.family_id || st.family_id] || {};
  var net = Number(b._net != null ? b._net : (b.net_payable != null ? b.net_payable : (b.net_amount || 0)));
  var paid = Number(p.amount_received != null ? p.amount_received : (p.amount_paid || b._paid || b.paid_amount || 0));
  var bal = ov && (ov.amount_received != null || ov.amount_paid != null) && net > 0
    ? Math.max(0, net - paid)
    : Math.max(0, Number(b._balance != null ? b._balance : (b.balance_amount != null ? b.balance_amount : (net - paid))));
  var todayIso = ctx.todayIso || new Date().toISOString().slice(0, 10);
  var rawDate = String(p.payment_date || todayIso).slice(0, 10);
  var dmy = rawDate.split('-').reverse().join('-');

  var setTxt = function (id, val) {
    var el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('rcptNo', p.receipt_no || 'RCP-AUTO');
  setTxt('rcptDate', dmy);
  setTxt('rcptStudent', st.full_name || 'Student');
  setTxt('rcptFn', fn.family_number || '-');
  setTxt('rcptBill', b.bill_no || p.bill_no || '-');
  setTxt('rcptMethod', p.payment_method || 'Cash');
  setTxt('rcptNet', 'PKR ' + net.toLocaleString('en-PK'));
  setTxt('rcptPaid', 'PKR ' + paid.toLocaleString('en-PK'));
  setTxt('rcptBal', 'PKR ' + bal.toLocaleString('en-PK'));

  var modal = document.getElementById('tlz-receipt-modal');
  if (modal) modal.style.display = 'flex';
};

window.tlzCopyWhatsAppReceipt = function () {
  var getTxt = function (id) {
    var el = document.getElementById(id);
    return el ? el.textContent : '';
  };
  var t = [
    'The Learning Zone System of Education — Fee Receipt',
    'Receipt: ' + getTxt('rcptNo'),
    'Date: ' + getTxt('rcptDate'),
    'Student: ' + getTxt('rcptStudent') + ' (' + getTxt('rcptFn') + ')',
    'Bill: ' + getTxt('rcptBill'),
    'Received: ' + getTxt('rcptPaid'),
    'Balance: ' + getTxt('rcptBal')
  ].join('\\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () {
      alert('WhatsApp receipt text copied!');
    });
  } else {
    alert(t);
  }
};

window.tlzExportReportsCsv = function () {
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var rows = (ctx.payments || []).map(function (p) {
    return [
      p.receipt_no || '',
      p.payment_date || '',
      p.student_id || '',
      p.payment_method || 'Cash',
      p.amount_received != null ? p.amount_received : (p.amount_paid || 0)
    ];
  });
  var csv = ['receipt_no,payment_date,student_id,payment_method,amount']
    .concat(rows.map(function (r) { return r.join(','); }))
    .join('\\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'fee-collection-report.csv';
  a.click();
};

window.tlzSubmitStudentPay = async function () {
  var student_id = (document.getElementById('spStudentSelect') || {}).value || '';
  var bill_no = ((document.getElementById('spBillNo') || {}).value || '').trim();
  var amount_received = Number((document.getElementById('spAmount') || {}).value || 0);
  var payment_method = (document.getElementById('spMethod') || {}).value || 'Cash';
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  if (!student_id || amount_received <= 0) {
    alert('Student aur valid amount darj karein.');
    return;
  }
  var res = await fetch('/api/fee/collect_payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-role': ctx.feeRole || 'Accountant' },
    body: JSON.stringify({
      student_id: student_id,
      bill_no: bill_no,
      amount_received: amount_received,
      payment_method: payment_method,
      payment_date: ctx.todayIso || new Date().toISOString().slice(0, 10)
    })
  });
  var data = await res.json().catch(function () { return {}; });
  if (!res.ok || data.ok === false) {
    alert(data.error || 'Payment failed');
    return;
  }
  window.tlzOpenReceipt(data.payment && data.payment.id ? data.payment.id : '', {
    student_id: student_id,
    bill_no: bill_no,
    amount_received: amount_received,
    payment_method: payment_method,
    receipt_no: data.payment && data.payment.receipt_no ? data.payment.receipt_no : data.receipt_no
  });
};
window.renderSchoolModule = async function renderSchoolModule(key, container, appState) {
  // ==========================================================================
  // 3. ATTENDANCE MODULE
  // ==========================================================================
  if (key === 'attendance') {
    const activeDate = appState.attSelectedDate || new Date().toISOString().slice(0, 10);
    const bundleRes = await fetch('/api/attendance/bundle?date=' + encodeURIComponent(activeDate))
      .then((r) => r.json())
      .catch(() => ({ ok: false }));

    const allStudents = bundleRes.students || (await fetchJsonRows('students'));
    const dbClasses = await fetchJsonRows('classes').catch(() => []);
    const allAttendance = bundleRes.studentAttendance || [];
    const recentAtt = bundleRes.recentAttendance || [];
    const allStaff = bundleRes.staff || (await fetchJsonRows('staff'));
    const allLeaves = bundleRes.leaves || (await fetchJsonRows('leave_requests'));

    const classList = Array.isArray(dbClasses) && dbClasses.length ? dbClasses : PRESET_CLASSES;
    if (!appState.attSelectedClass && classList.length) {
      appState.attSelectedClass = classList[0].class_name + ' - ' + classList[0].section_name;
    }

    const classOptions = buildClassOptions(dbClasses);
    const staffOptions =
      Array.isArray(allStaff) && allStaff.length
        ? allStaff
            .map(
              (s) =>
                '<option value="' +
                String(s.full_name || '').replace(/"/g, '&quot;') +
                '">' +
                (s.full_name || '') +
                (s.designation ? ' (' + s.designation + ')' : '') +
                '</option>'
            )
            .join('')
        : '<option value="Ms. Uzma Amin">Ms. Uzma Amin</option><option value="Mr. Muhammad Amin">Mr. Muhammad Amin</option>';

    const attTabs = [
      { id: 'student_att', label: '1. Section-Wise Student Attendance' },
      { id: 'absent_tracker', label: '2. Daily & Weekly Absent Tracker' },
      { id: 'staff_att', label: '3. Teacher & Staff Attendance' },
      { id: 'student_leave', label: '4. Student Leave Requests' },
      { id: 'staff_leave', label: '5. Staff Leave Requests' },
      { id: 'daily_summary', label: '6. Daily Class/Section Summary' },
      { id: 'age_list', label: '7. Age-Wise Student List' },
      { id: 'strength_report', label: '8. Student Strength Report' }
    ];

    const selectedClassLabel = appState.attSelectedClass || '';
    const safeClassLabel =
      selectedClassLabel && !String(selectedClassLabel).includes('undefined')
        ? selectedClassLabel
        : 'All Classes';

    const classStudents = selectedClassLabel
      ? allStudents.filter(
          (st) => (st.class_name || '') + ' - ' + (st.section_name || '') === selectedClassLabel
        )
      : allStudents;

    let presentCount = 0;
    let absentCount = 0;
    let leaveStatusCount = 0;
    let lateCount = 0;

    const cleanRowsHtml = classStudents.length
      ? classStudents
          .map((st, idx) => {
            const matched = allAttendance.find(
              (a) =>
                String(a.student_id || '') === String(st.id || '') &&
                String(a.attendance_date || a.att_date || '').slice(0, 10) === activeDate
            );
            const statusVal = matched && matched.status ? matched.status : 'Present';
            const lowerStatus = statusVal.toLowerCase();
            if (lowerStatus === 'present') presentCount++;
            else if (lowerStatus === 'absent') absentCount++;
            else if (lowerStatus === 'leave') leaveStatusCount++;
            else if (lowerStatus === 'late') lateCount++;

            return (
              '<tr data-student-id="' + st.id + '">' +
              '<td style="padding:8px;">' + (idx + 1) + '</td>' +
              '<td style="padding:8px;">' + (st.admission_no || st.student_code || '-') + '</td>' +
              '<td style="padding:8px;"><strong>' + (st.full_name || st.name || '-') + '</strong></td>' +
              '<td style="padding:8px;">' + (st.family_code || '-') + '</td>' +
              '<td style="padding:8px;">' +
                '<select class="att-status-select" style="padding:4px 8px;border-radius:6px;border:1px solid #cbd5e1;font-weight:600;">' +
                  '<option value="Present"' + (lowerStatus === 'present' ? ' selected' : '') + '>Present</option>' +
                  '<option value="Absent"' + (lowerStatus === 'absent' ? ' selected' : '') + '>Absent</option>' +
                  '<option value="Leave"' + (lowerStatus === 'leave' ? ' selected' : '') + '>Leave</option>' +
                  '<option value="Late"' + (lowerStatus === 'late' ? ' selected' : '') + '>Late</option>' +
                '</select>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('')
      : '<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">No students found for ' + safeClassLabel + '.</td></tr>';

    const activeSubTab = typeof appState.attActiveTab !== 'undefined' ? String(appState.attActiveTab) : 'dash';
    const activeStaff = appState.attSelectedStaff || 'All Staff';
    const leaveCount = Array.isArray(allLeaves) ? allLeaves.length : 0;
    const loadedStudentCount = classStudents.length;

    const absentStreakList = [];
    allStudents.forEach((st) => {
      const stAbs = recentAtt.filter(
        (r) => String(r.student_id) === String(st.id) && String(r.status || '').toLowerCase() === 'absent'
      );
      if (stAbs.length >= 2) {
        absentStreakList.push({
          student_name: st.full_name || st.name || 'Student',
          class_name: [st.class_name, st.section_name].filter(Boolean).join(' - '),
          absent_days: stAbs.length,
          absent_dates: stAbs.map((x) => x.attendance_date),
          phone: st.phone || st.father_mobile || ''
        });
      }
    });

    const twoPlusRowsHtml = absentStreakList.length
      ? absentStreakList
          .map((st, idx) => {
            const absentHistory = st.absent_dates.join(', ');
            const rawPhone = String(st.phone || '').replace(/[^\\d]/g, '');
            const waPhone = rawPhone.startsWith('03') ? '92' + rawPhone.slice(1) : rawPhone;
            const rawText =
              'Assalam-o-Alaikum, ' + st.student_name + ' (' + st.class_name + ') has been absent for ' +
              st.absent_days + ' days (' + absentHistory + '). Please contact the school. — The Learning Zone School';
            const alertLogMeta = encodeURIComponent(
              JSON.stringify({
                student: st.student_name,
                className: st.class_name,
                days: st.absent_days,
                history: absentHistory,
                phone: rawPhone || 'N/A'
              })
            );
            const waUrl = waPhone ? 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(rawText) : '#';
            const smsUrl = rawPhone ? 'sms:' + rawPhone + '?body=' + encodeURIComponent(rawText) : '#';

            return (
              '<tr style="background:#fef2f2;">' +
              '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' + (idx + 1) + '</td>' +
              '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;"><strong>' + st.student_name + '</strong></td>' +
              '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' + st.class_name + '</td>' +
              '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' +
                '<span style="background:#dc2626;color:#fff;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;">' + st.absent_days + ' Days</span>' +
                '<div style="font-size:11px;color:#475569;margin-top:2px;">Dates: ' + absentHistory + '</div>' +
              '</td>' +
              '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;white-space:nowrap;">' +
                '<a href="' + waUrl + '" target="_blank" rel="noopener" class="tlz-alert-log-trigger" data-channel="WhatsApp" data-meta="' + alertLogMeta + '" style="display:inline-block;background:#16a34a;color:#fff;padding:4px 8px;border-radius:5px;text-decoration:none;font-size:11px;font-weight:700;margin-right:4px;">WhatsApp</a>' +
                '<a href="' + smsUrl + '" class="tlz-alert-log-trigger" data-channel="SMS" data-meta="' + alertLogMeta + '" style="display:inline-block;background:#0284c7;color:#fff;padding:4px 8px;border-radius:5px;text-decoration:none;font-size:11px;font-weight:700;">SMS</a>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('')
      : '<tr><td colspan="5" style="padding:10px;text-align:center;color:#64748b;">No students with 2+ days absent for ' + activeDate + '.</td></tr>';

    const savedAlertLogs = (() => {
      try {
        return JSON.parse(localStorage.getItem('tlz_absent_alert_logs') || '[]');
      } catch (_) {
        return [];
      }
    })();

    const alertLogRowsHtml =
      savedAlertLogs
        .slice(0, 15)
        .map(
          (lg, i) =>
            '<tr>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (i + 1) + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (lg.time || '-') + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;"><strong>' + (lg.student || '-') + '</strong> <small>(' + (lg.className || '') + ')</small></td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;"><span style="background:#e2e8f0;padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;">' + (lg.channel || 'Alert') + '</span></td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (lg.phone || '-') + '</td>' +
            '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + (lg.days || 2) + 'd (' + (lg.history || '') + ')</td>' +
            '</tr>'
        )
        .join('') || '<tr><td colspan="6" style="padding:8px;text-align:center;color:#64748b;">Abhi tak koi WhatsApp/SMS alert log nahi hua.</td></tr>';

    const dashboardHtml =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;">' +
        '<div style="padding:12px 14px;border-radius:10px;background:#15803d;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">PRESENT TODAY</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' + presentCount + '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">Loaded: ' + loadedStudentCount + '</div></div>' +
        '<div style="padding:12px 14px;border-radius:10px;background:#b91c1c;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">ABSENT TODAY</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' + absentCount + '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">2+ Days Flagged: ' + absentStreakList.length + '</div></div>' +
        '<div style="padding:12px 14px;border-radius:10px;background:#d97706;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">LEAVE / LATE</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' + leaveStatusCount + ' / ' + lateCount + '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">Leave Records: ' + leaveCount + '</div></div>' +
        '<div style="padding:12px 14px;border-radius:10px;background:' + (absentStreakList.length > 0 ? '#991b1b' : '#1e3a8a') + ';color:#fff;"><div style="font-size:11px;font-weight:700;">2+ DAYS ABSENT ALERT</div><div style="font-size:18px;font-weight:800;margin-top:3px;">' + absentStreakList.length + ' Students</div><div style="font-size:11px;margin-top:2px;">Scope: ' + safeClassLabel + '</div></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">' +
        '<span style="font-size:12px;font-weight:700;color:#334155;margin-right:4px;">Quick Jump:</span>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="0" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Mark Student Attendance</button>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="monthly" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Monthly Attendance Report</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-bottom:12px;align-items:start;">' +
        '<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
          '<div style="font-weight:700;font-size:14px;color:#0f172a;margin-bottom:8px;">Absent 2+ Days — WhatsApp / SMS Alert</div>' +
          '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:6px;">#</th><th style="padding:6px;">Student</th><th style="padding:6px;">Class</th><th style="padding:6px;">Absent</th><th style="padding:6px;">Action</th></tr></thead><tbody>' + twoPlusRowsHtml + '</tbody></table></div>' +
        '</div>' +
        '<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
          '<div style="font-weight:700;font-size:14px;margin-bottom:8px;color:#0f172a;">Daily Summary Snapshot</div>' +
          '<div style="font-size:12px;color:#475569;margin-bottom:8px;">Staff: <strong>' + activeStaff + '</strong> | Session: <strong>2026-2027</strong></div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="color:#475569;text-align:left;"><th style="padding:6px;">Date</th><th style="padding:6px;">Class</th><th style="padding:6px;">Present / Absent</th><th style="padding:6px;">Leaves</th></tr></thead><tbody><tr><td style="padding:6px;font-weight:700;">' + activeDate + '</td><td style="padding:6px;">' + safeClassLabel + '</td><td style="padding:6px;font-weight:700;"><span style="color:#16a34a;">' + presentCount + '</span> / <span style="color:#dc2626;">' + absentCount + '</span></td><td style="padding:6px;font-weight:700;color:#d97706;">' + leaveCount + '</td></tr></tbody></table>' +
        '</div>' +
      '</div>' +
      '<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;margin-top:12px;">' +
        '<div style="font-weight:700;font-size:14px;color:#0f172a;margin-bottom:6px;">WhatsApp / SMS Alert Log History</div>' +
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:6px 8px;">#</th><th style="padding:6px 8px;">Date/Time</th><th style="padding:6px 8px;">Student</th><th style="padding:6px 8px;">Channel</th><th style="padding:6px 8px;">Phone</th><th style="padding:6px 8px;">Absent Info</th></tr></thead><tbody>' + alertLogRowsHtml + '</tbody></table></div>' +
      '</div>';

    const defaultFromDate = activeDate.slice(0, 8) + '01';
    const rangeFromClean = String(appState.attRangeFrom || defaultFromDate).slice(0, 10);
    const rangeToClean = String(appState.attRangeTo || activeDate).slice(0, 10);
    const searchVal = String(appState.attMonthlySearch || '').trim().toLowerCase();

    const toDisplayDate = (isoStr) => {
      const clean = String(isoStr || '').slice(0, 10);
      const parts = clean.split('-');
      return parts.length === 3 ? parts[2] + '-' + parts[1] + '-' + parts[0] : clean;
    };

    const rangeRecords = recentAtt.filter((rec) => {
      const dt = String(rec.attendance_date || '');
      return (!rangeFromClean || dt >= rangeFromClean) && (!rangeToClean || dt <= rangeToClean);
    });

    const filteredMonthlyStudents = classStudents.filter((st) => {
      if (!searchVal) return true;
      const hay = [st.full_name, st.admission_no, st.student_code, st.class_name, st.section_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(searchVal);
    });

    let sumAttPct = 0;
    let markedStudentsCount = 0;
    let lowAttCount = 0;

    const computedStudentRows = filteredMonthlyStudents.map((st, idx) => {
      const stId = String(st.id || '');
      const stRecs = rangeRecords.filter((rec) => String(rec.student_id || '') === stId);
      const pDays = stRecs.filter((rec) => String(rec.status || '').toLowerCase() === 'present').length;
      const aDays = stRecs.filter((rec) => String(rec.status || '').toLowerCase() === 'absent').length;
      const lDays = stRecs.filter((rec) => ['leave', 'late'].includes(String(rec.status || '').toLowerCase())).length;
      const markedTotal = pDays + aDays + lDays;
      const attPct = markedTotal > 0 ? Math.round((pDays / markedTotal) * 100) : 0;

      if (markedTotal > 0) {
        sumAttPct += attPct;
        markedStudentsCount += 1;
        if (attPct < 75) lowAttCount += 1;
      }

      const isLow = markedTotal > 0 && attPct < 75;
      const rowBg = isLow ? '#fef2f2' : '#ffffff';
      const pctBadge = isLow
        ? '<span style="padding:2px 8px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-weight:700;">' + attPct + '%</span>'
        : '<span style="padding:2px 8px;border-radius:999px;background:#dcfce7;color:#15803d;font-weight:700;">' + attPct + '%</span>';

      return {
        serial: idx + 1,
        admNo: st.admission_no || st.student_code || '-',
        name: st.full_name || '-',
        classLabel: [st.class_name, st.section_name].filter(Boolean).join(' - ') || '-',
        pDays,
        aDays,
        lDays,
        attPct,
        html:
          '<tr style="background:' + rowBg + ';">' +
          '<td style="padding:7px 8px;">' + (idx + 1) + '</td>' +
          '<td style="padding:7px 8px;">' + (st.admission_no || st.student_code || '-') + '</td>' +
          '<td style="padding:7px 8px;"><strong>' + (st.full_name || '-') + '</strong></td>' +
          '<td style="padding:7px 8px;">' + ([st.class_name, st.section_name].filter(Boolean).join(' - ') || '-') + '</td>' +
          '<td style="padding:7px 8px;color:#15803d;font-weight:700;">' + pDays + '</td>' +
          '<td style="padding:7px 8px;color:#b91c1c;font-weight:700;">' + aDays + '</td>' +
          '<td style="padding:7px 8px;color:#b45309;font-weight:700;">' + lDays + '</td>' +
          '<td style="padding:7px 8px;">' + pctBadge + '</td>' +
          '</tr>'
      };
    });

    window.__tlzMonthlyExportRows = computedStudentRows;
    const avgAttPct = markedStudentsCount > 0 ? Math.round(sumAttPct / markedStudentsCount) : 0;
    const monthlyRowsHtml =
      computedStudentRows.map((r) => r.html).join('') ||
      '<tr><td colspan="8" style="padding:10px;text-align:center;color:#64748b;">Selected date range ya search ke mutabiq koi record nahi mila.</td></tr>';

    const monthlyReportHtml =
      '<div id="tlzMonthlyReportWrap" style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">' +
          '<div>' +
            '<div style="font-weight:700;font-size:15px;color:#0f172a;">Monthly Attendance Report (' + toDisplayDate(rangeFromClean) + ' to ' + toDisplayDate(rangeToClean) + ')</div>' +
            '<div style="font-size:11px;color:#64748b;">The Learning Zone School — Adda 143 Murad, Hasilpur</div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="att-preset-btn" data-preset="this_month" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:11px;font-weight:600;cursor:pointer;">This Month</button>' +
            '<button type="button" class="att-preset-btn" data-preset="last_month" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:11px;font-weight:600;cursor:pointer;">Last Month</button>' +
            '<button type="button" class="att-preset-btn" data-preset="last_7_days" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:11px;font-weight:600;cursor:pointer;">Last 7 Days</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px;">' +
          '<div style="padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;"><div style="font-size:11px;color:#64748b;">Students Shown</div><div style="font-size:18px;font-weight:700;">' + computedStudentRows.length + '</div></div>' +
          '<div style="padding:10px;border-radius:8px;background:#f0fdf4;border:1px solid #bbf7d0;"><div style="font-size:11px;color:#15803d;">Average Attendance</div><div style="font-size:18px;font-weight:700;color:#15803d;">' + avgAttPct + '%</div></div>' +
          '<div style="padding:10px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;"><div style="font-size:11px;color:#b91c1c;">Below 75%</div><div style="font-size:18px;font-weight:700;color:#b91c1c;">' + lowAttCount + '</div></div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;margin-bottom:12px;">' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
            '<label style="font-size:12px;font-weight:600;">From: <input type="date" id="attRangeFromInput" value="' + rangeFromClean + '" style="padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
            '<label style="font-size:12px;font-weight:600;">To: <input type="date" id="attRangeToInput" value="' + rangeToClean + '" style="padding:4px 8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
            '<button type="button" id="attApplyRangeBtn" style="padding:5px 12px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Apply Range</button>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
            '<input type="text" id="attMonthlySearchInput" value="' + (appState.attMonthlySearch || '') + '" placeholder="Search student / adm no..." style="padding:5px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" />' +
            '<button type="button" id="attExportCsvBtn" style="padding:5px 10px;border:1px solid #0f766e;border-radius:6px;background:#f0fdfa;color:#0f766e;font-size:12px;font-weight:700;cursor:pointer;">Export CSV</button>' +
            '<button type="button" id="attPrintReportBtn" style="padding:5px 10px;border:1px solid #334155;border-radius:6px;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:700;cursor:pointer;">Print</button>' +
          '</div>' +
        '</div>' +
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;">' +
          '<thead><tr style="background:#1e3548;color:#fff;text-align:left;"><th style="padding:8px;">#</th><th style="padding:8px;">Adm No</th><th style="padding:8px;">Student</th><th style="padding:8px;">Class</th><th style="padding:8px;">Present</th><th style="padding:8px;">Absent</th><th style="padding:8px;">Leave/Late</th><th style="padding:8px;">Attendance %</th></tr></thead>' +
          '<tbody>' + monthlyRowsHtml + '</tbody>' +
        '</table></div>' +
      '</div>';

    const tabButtonsHtml =
      '<button type="button" class="att-subtab-btn" data-att-idx="dash" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' + (activeSubTab === 'dash' ? '#2563eb' : '#cbd5e1') + ';background:' + (activeSubTab === 'dash' ? '#2563eb' : '#f8fafc') + ';color:' + (activeSubTab === 'dash' ? '#fff' : '#334155') + ';">0. Dashboard</button>' +
      attTabs
        .map((t, idx) => {
          const isAct = activeSubTab === String(idx);
          return (
            '<button type="button" class="att-subtab-btn" data-att-idx="' + idx + '" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' + (isAct ? '#2563eb' : '#cbd5e1') + ';background:' + (isAct ? '#2563eb' : '#f8fafc') + ';color:' + (isAct ? '#fff' : '#334155') + ';">' + t.label + '</button>'
          );
        })
        .join('') +
      '<button type="button" class="att-subtab-btn" data-att-idx="monthly" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' + (activeSubTab === 'monthly' ? '#2563eb' : '#cbd5e1') + ';background:' + (activeSubTab === 'monthly' ? '#2563eb' : '#f8fafc') + ';color:' + (activeSubTab === 'monthly' ? '#fff' : '#334155') + ';">Monthly Attendance Report</button>';

    container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">3. Attendance & Reports Module</h2><div style="font-size:12px;color:#64748b;">The Learning Zone School — Adda 143 Murad, Hasilpur</div></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" id="attMarkAllBtn" style="padding:7px 12px;border-radius:7px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;cursor:pointer;">Mark All Present</button>' +
            '<button type="button" id="attSaveBtn" style="padding:7px 14px;border-radius:7px;border:none;background:#1e3548;color:#fff;font-weight:600;cursor:pointer;">Save Attendance</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' + tabButtonsHtml + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;padding:10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">' +
          '<label>Class & Section: <select id="attClassSel" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Classes</option>' + classOptions + '</select></label>' +
          '<label>Date: <input type="date" id="attDateSel" value="' + activeDate + '" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Staff: <select id="attStaffSel" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">' + staffOptions + '</select></label>' +
        '</div>' +
        (activeSubTab === 'dash'
          ? dashboardHtml
          : activeSubTab === 'monthly'
          ? monthlyReportHtml
          : '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background:#1e3548;color:#fff;"><th style="padding:9px;text-align:left;">#</th><th style="padding:9px;text-align:left;">Adm No</th><th style="padding:9px;text-align:left;">Student Name</th><th style="padding:9px;text-align:left;">Family Code</th><th style="padding:9px;text-align:left;">Status</th></tr></thead><tbody>' + cleanRowsHtml + '</tbody></table></div>') +
        '<p style="margin-top:10px;font-size:12px;color:#475569;">Leave records loaded: ' + leaveCount + '</p>' +
      '</div>';

    const reRenderAtt = () => window.renderSchoolModule('attendance', container, appState);

    document.getElementById('attApplyRangeBtn')?.addEventListener('click', () => {
      appState.attRangeFrom = document.getElementById('attRangeFromInput')?.value || '';
      appState.attRangeTo = document.getElementById('attRangeToInput')?.value || '';
      appState.attActiveTab = 'monthly';
      reRenderAtt();
    });

    container.querySelectorAll('.att-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-preset');
        const baseDate = new Date((rangeToClean || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
        const fmt = (d) => d.toISOString().slice(0, 10);

        if (preset === 'this_month') {
          appState.attRangeFrom = fmt(new Date(baseDate.getFullYear(), baseDate.getMonth(), 1));
          appState.attRangeTo = fmt(baseDate);
        } else if (preset === 'last_month') {
          appState.attRangeFrom = fmt(new Date(baseDate.getFullYear(), baseDate.getMonth() - 1, 1));
          appState.attRangeTo = fmt(new Date(baseDate.getFullYear(), baseDate.getMonth(), 0));
        } else if (preset === 'last_7_days') {
          const start = new Date(baseDate);
          start.setDate(baseDate.getDate() - 6);
          appState.attRangeFrom = fmt(start);
          appState.attRangeTo = fmt(baseDate);
        }
        appState.attActiveTab = 'monthly';
        reRenderAtt();
      });
    });

    const monthlySearchInput = document.getElementById('attMonthlySearchInput');
    if (monthlySearchInput) {
      monthlySearchInput.addEventListener('input', (e) => {
        appState.attMonthlySearch = e.target.value || '';
        appState.attActiveTab = 'monthly';
        reRenderAtt();
        const restored = document.getElementById('attMonthlySearchInput');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(restored.value.length, restored.value.length);
        }
      });
    }

    document.getElementById('attExportCsvBtn')?.addEventListener('click', () => {
      const rows = Array.isArray(window.__tlzMonthlyExportRows) ? window.__tlzMonthlyExportRows : [];
      const csvLines = [
        ['#', 'Adm No', 'Student', 'Class', 'Present', 'Absent', 'Leave/Late', 'Attendance %'].join(','),
        ...rows.map((r) =>
          [
            r.serial,
            r.admNo,
            '"' + String(r.name).replace(/"/g, '""') + '"',
            '"' + String(r.classLabel).replace(/"/g, '""') + '"',
            r.pDays,
            r.aDays,
            r.lDays,
            r.attPct + '%'
          ].join(',')
        )
      ];
      const blob = new Blob([csvLines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'monthly-attendance-' + rangeFromClean + '-to-' + rangeToClean + '.csv';
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('attPrintReportBtn')?.addEventListener('click', () => {
      const wrap = document.getElementById('tlzMonthlyReportWrap');
      if (!wrap) return;
      const win = window.open('', '_blank', 'width=900,height=650');
      if (!win) return;
      win.document.write(
        '<html><head><title>Monthly Attendance Report</title><style>body{font-family:sans-serif;padding:16px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #cbd5e1;padding:6px 8px;font-size:12px;}</style></head><body>' +
          wrap.innerHTML +
          '</body></html>'
      );
      win.document.close();
      win.focus();
      win.print();
    });

    const classSel = document.getElementById('attClassSel');
    if (classSel) {
      if (selectedClassLabel && !String(selectedClassLabel).includes('undefined')) {
        classSel.value = selectedClassLabel;
      }
      classSel.addEventListener('change', (e) => {
        appState.attSelectedClass = e.target.value;
        reRenderAtt();
      });
    }

    container.querySelectorAll('.att-subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.attActiveTab = btn.getAttribute('data-att-idx') || 'dash';
        reRenderAtt();
      });
    });

    container.querySelectorAll('.tlz-alert-log-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const meta = JSON.parse(decodeURIComponent(btn.getAttribute('data-meta') || '{}'));
          const logItem = Object.assign({}, meta, {
            channel: btn.getAttribute('data-channel') || 'Alert',
            time: new Date().toLocaleString('en-GB')
          });
          const existing = JSON.parse(localStorage.getItem('tlz_absent_alert_logs') || '[]');
          existing.unshift(logItem);
          localStorage.setItem('tlz_absent_alert_logs', JSON.stringify(existing.slice(0, 100)));
        } catch (_) {}
      });
    });

    document.getElementById('attMarkAllBtn')?.addEventListener('click', () => {
      container.querySelectorAll('.att-status-select').forEach((sel) => {
        sel.value = 'Present';
      });
    });

    document.getElementById('attSaveBtn')?.addEventListener('click', async () => {
      const dateVal = document.getElementById('attDateSel')?.value || activeDate;
      const markedBy = document.getElementById('attStaffSel')?.value || 'Staff';
      const [clsPart, secPart] = safeClassLabel.includes(' - ') ? safeClassLabel.split(' - ') : [safeClassLabel, ''];

      const records = [...container.querySelectorAll('tbody tr[data-student-id]')].map((tr) => {
        const sel = tr.querySelector('.att-status-select');
        return {
          student_id: tr.getAttribute('data-student-id'),
          class_name: clsPart || '',
          section_name: secPart || '',
          status: sel ? sel.value : 'Present'
        };
      });

      const resp = await fetch('/api/attendance/save_student_attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: dateVal, marked_by: markedBy, records })
      });
      const out = await resp.json();
      alert(out.ok ? out.message : 'Save error: ' + (out.error || 'Failed'));
    });

    document.getElementById('attDateSel')?.addEventListener('change', (e) => {
      appState.attSelectedDate = e.target.value;
      reRenderAtt();
    });
    return;
  }

  // ==========================================================================
  // 1. DASHBOARD MODULE
  // ==========================================================================
  if (key === 'dashboard') {
    const [studentsRes, classesRes, attendanceRes, staffRes, feesRes, leavesRes] = await Promise.all([
      fetch('/?api=data&table=students').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=classes').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=attendance').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=staff').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=fee_ledger').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=leave_requests').then((r) => r.json()).catch(() => ({ rows: [] }))
    ]);

    const students = Array.isArray(studentsRes.rows) ? studentsRes.rows : [];
    const classes = Array.isArray(classesRes.rows) ? classesRes.rows : [];
    const attendance = Array.isArray(attendanceRes.rows) ? attendanceRes.rows : [];
    const staff = Array.isArray(staffRes.rows) ? staffRes.rows : [];
    const fees = Array.isArray(feesRes.rows) ? feesRes.rows : [];
    const leaves = Array.isArray(leavesRes.rows) ? leavesRes.rows : [];

    const totalStudents = students.length;
    const boysCount = students.filter((s) => ['male', 'boy'].includes(String(s.gender || '').toLowerCase())).length;
    const girlsCount = students.filter((s) => ['female', 'girl'].includes(String(s.gender || '').toLowerCase())).length;
    const boysPct = totalStudents ? Math.round((boysCount / totalStudents) * 100) : 0;
    const girlsPct = totalStudents ? Math.max(0, 100 - boysPct) : 0;

    const todayStr = todayDDMMYYYY();
    const todayAtt = attendance.filter((a) => String(a.date || a.attendance_date || a.att_date || '').trim() === todayStr);
    const attSource = todayAtt.length ? todayAtt : attendance;
    const presentCount = attSource.filter((a) => ['present', 'p'].includes(String(a.status || '').toLowerCase())).length;
    const absentCount = attSource.filter((a) => ['absent', 'a'].includes(String(a.status || '').toLowerCase())).length;
    const attTotal = Math.max(presentCount + absentCount, attSource.length, 1);
    const presentPct = presentCount ? Math.round((presentCount / attTotal) * 100) : 0;
    const ringCircumference = 2 * Math.PI * 34;
    const ringDash = ((presentPct / 100) * ringCircumference).toFixed(1);

    const totalStaff = staff.length;
    const activeStaff = staff.filter((st) => String(st.status || 'active').toLowerCase() !== 'inactive').length;
    const collectedFee = fees.reduce((sum, f) => sum + (Number(f.paid_amount || f.amount_paid || f.paid || 0) || 0), 0);
    const totalFeeTarget = fees.reduce((sum, f) => sum + (Number(f.total_amount || f.amount || f.fee_amount || f.paid_amount || 0) || 0), 0);
    const pendingFee = Math.max(0, totalFeeTarget - collectedFee);
    const feePct = totalFeeTarget > 0 ? Math.min(100, Math.round((collectedFee / totalFeeTarget) * 100)) : collectedFee > 0 ? 100 : 0;
    const pendingLeaves = leaves.filter((l) => String(l.status || 'pending').toLowerCase() === 'pending').length;

    const palette = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#e11d48', '#0284c7', '#16a34a', '#9333ea'];
    const classCountsMap = {};
    students.forEach((st) => {
      const clsName = String(st.class_name || st.class || st.grade || 'Unassigned').trim() || 'Unassigned';
      classCountsMap[clsName] = (classCountsMap[clsName] || 0) + 1;
    });
    if (!Object.keys(classCountsMap).length && classes.length) {
      classes.forEach((c) => {
        const label = ((c.class_name || '') + (c.section_name ? ' - ' + c.section_name : '')).trim() || 'Class';
        classCountsMap[label] = 0;
      });
    }
    const classEntries = Object.entries(classCountsMap).slice(0, 8);
    const maxClassCount = Math.max(1, ...classEntries.map(([, cnt]) => cnt));

    const classBarsHtml = classEntries.length
      ? classEntries
          .map(([clsLabel, cnt], idx) => {
            const barColor = palette[idx % palette.length];
            const widthPct = Math.round((cnt / maxClassCount) * 100);
            return (
              '<div style="margin-bottom:10px;">' +
              '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:4px;"><span>' + clsLabel + '</span><span style="color:' + barColor + ';">' + cnt + '</span></div>' +
              '<div style="height:10px;background:#f1f5f9;border-radius:999px;overflow:hidden;"><div style="width:' + widthPct + '%;height:100%;background:' + barColor + ';"></div></div>' +
              '</div>'
            );
          })
          .join('')
      : '<p style="color:#64748b;font-size:13px;">Students ya classes add honay par class-wise graph yahan show hoga.</p>';

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayColors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];
    const weeklyBarsHtml = dayLabels
      .map((dayName, i) => {
        const sampleVal = attSource.length ? Math.max(20, Math.min(100, presentPct - (i % 3) * 4)) : 65 + ((i * 5) % 28);
        return (
          '<div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:36px;">' +
          '<span style="font-size:11px;font-weight:700;color:' + dayColors[i] + ';margin-bottom:4px;">' + sampleVal + '%</span>' +
          '<div style="width:100%;max-width:34px;height:110px;background:#f8fafc;border-radius:8px;display:flex;align-items:flex-end;padding:3px;border:1px solid #e2e8f0;"><div style="width:100%;height:' + sampleVal + '%;background:' + dayColors[i] + ';border-radius:6px;"></div></div>' +
          '<span style="font-size:12px;font-weight:600;color:#475569;margin-top:6px;">' + dayName + '</span>' +
          '</div>'
        );
      })
      .join('');

    container.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:16px;">' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">' +
          '<div style="background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">TOTAL STUDENTS</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + totalStudents + '</div><div style="font-size:12px;margin-bottom:8px;">Boys: ' + boysCount + ' (' + boysPct + '%) • Girls: ' + girlsCount + ' (' + girlsPct + '%)</div><div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;display:flex;"><div style="width:' + boysPct + '%;background:#93c5fd;"></div><div style="width:' + girlsPct + '%;background:#fbcfe8;"></div></div></div>' +
          '<div style="background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:16px;border-radius:12px;display:flex;justify-content:space-between;align-items:center;"><div><div style="font-size:12px;font-weight:600;">ATTENDANCE (' + todayStr + ')</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + presentPct + '%</div><div style="font-size:12px;">Present: ' + presentCount + ' • Absent: ' + absentCount + '</div></div><svg width="78" height="78" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="8"></circle><circle cx="40" cy="40" r="34" fill="none" stroke="#a7f3d0" stroke-width="8" stroke-dasharray="' + ringDash + ' ' + ringCircumference.toFixed(1) + '" transform="rotate(-90 40 40)" stroke-linecap="round"></circle></svg></div>' +
          '<div style="background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">STAFF & FACULTY</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + totalStaff + '</div><div style="font-size:12px;margin-bottom:8px;">Active Staff: ' + activeStaff + ' • Pending Leaves: ' + pendingLeaves + '</div><div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;"><div style="width:' + (totalStaff ? Math.round((activeStaff / totalStaff) * 100) : 0) + '%;height:100%;background:#ddd6fe;"></div></div></div>' +
          '<div style="background:linear-gradient(135deg,#b45309,#f59e0b);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">FEE COLLECTION (' + feePct + '%)</div><div style="font-size:26px;font-weight:800;margin:6px 0;">PKR ' + collectedFee.toLocaleString() + '</div><div style="font-size:12px;margin-bottom:8px;">Pending Dues: PKR ' + pendingFee.toLocaleString() + '</div><div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;"><div style="width:' + feePct + '%;height:100%;background:#fef08a;"></div></div></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<div class="card" style="margin:0;"><h3 style="margin-top:0;">Class-Wise Student Distribution</h3>' + classBarsHtml + '</div>' +
          '<div class="card" style="margin:0;"><h3 style="margin-top:0;">Weekly Attendance Trend</h3><div style="display:flex;align-items:flex-end;gap:10px;padding-top:10px;">' + weeklyBarsHtml + '</div></div>' +
        '</div>' +
        '<div class="card" style="margin:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div style="font-size:13px;font-weight:600;">Quick Module Shortcuts:</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
            '<button type="button" data-dash-nav="admission" style="background:#2563eb;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:600;cursor:pointer;">+ New Admission</button>' +
            '<button type="button" data-dash-nav="attendance" style="background:#059669;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Mark Attendance</button>' +
            '<button type="button" data-dash-nav="fee_collection" style="background:#d97706;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Collect Fee</button>' +
            '<button type="button" data-dash-nav="setting" style="background:#475569;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:600;cursor:pointer;">School Settings</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    container.querySelectorAll('[data-dash-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetKey = btn.getAttribute('data-dash-nav');
        const navBtn = document.querySelector('#navButtons button[data-key="' + targetKey + '"]');
        if (navBtn) navBtn.click();
        else window.renderSchoolModule(targetKey, container, appState);
      });
    });
    return;
  }
  // ==========================================================================
  // 2. ADMISSION MODULE
  // ==========================================================================
  if (key === 'admission') {
    const ADMISSION_ROLES = ['Admin', 'Principal', 'Admission Officer', 'Accountant', 'Teacher'];
    appState.admSubTab = appState.admSubTab || 'new_admission';
    appState.admRole = appState.admRole || 'Admin';
    appState.admFnSearch = appState.admFnSearch || 'FN-001';
    appState.admFeeAmount = appState.admFeeAmount || 3000;
    appState.admWaStudent = appState.admWaStudent || null;

    const normalizeAndValidateWhatsApp = (rawVal) => {
      const cleaned = String(rawVal || '').trim().replace(/[\\s()\\-]/g, '');
      let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
      if (/^03[0-9]{9}$/.test(digits)) {
        digits = '92' + digits.slice(1);
      }
      return {
        isValid: /^923[0-9]{9}$/.test(digits),
        normalized: digits
      };
    };
    window.normalizeAndValidateWhatsApp = normalizeAndValidateWhatsApp;

    const transliterateEnglishToUrdu = (engName) => {
      const text = String(engName || '').trim();
      if (!text) return '';
      const words = text.split(/\\s+/);
      const tokenMap = [
        ['muhammad', 'محمد'], ['mohammad', 'محمد'], ['ahmad', 'احمد'], ['ahmed', 'احمد'],
        ['ali', 'علی'], ['fatima', 'فاطمہ'], ['ayesha', 'عائشہ'], ['aisha', 'عائشہ'],
        ['zainab', 'زینب'], ['hassan', 'حسن'], ['husain', 'حسین'], ['hussain', 'حسین'],
        ['umar', 'عمر'], ['usman', 'عثمان'], ['bilal', 'بلال'], ['hamza', 'حمزہ'],
        ['abdullah', 'عبداللہ'], ['abdul', 'عبد'], ['khan', 'خان'], ['amin', 'امین'],
        ['uzma', 'عظمیٰ'], ['malik', 'ملک'], ['sheikh', 'شیخ'], ['butt', 'بٹ'],
        ['rao', 'راؤ'], ['ch', 'چ'], ['sh', 'ش'], ['kh', 'خ'], ['gh', 'غ'],
        ['ph', 'ف'], ['th', 'تھ'], ['aa', 'آ'], ['ee', 'ی'], ['oo', 'و'],
        ['a', 'ا'], ['b', 'ب'], ['c', 'ک'], ['d', 'د'], ['e', 'اے'], ['f', 'ف'],
        ['g', 'گ'], ['h', 'ہ'], ['i', 'اے'], ['j', 'ج'], ['k', 'ک'], ['l', 'ل'],
        ['m', 'م'], ['n', 'ن'], ['o', 'او'], ['p', 'پ'], ['q', 'ق'], ['r', 'ر'],
        ['s', 'س'], ['t', 'ت'], ['u', 'یو'], ['v', 'و'], ['w', 'و'], ['x', 'ایکس'],
        ['y', 'ی'], ['z', 'ز']
      ];

      return words
        .map((w) => {
          const lower = w.toLowerCase();
          let out = '';
          let i = 0;
          while (i < lower.length) {
            let matched = null;
            for (const [keyToken, urToken] of tokenMap) {
              if (lower.startsWith(keyToken, i)) {
                matched = { keyToken, urToken };
                break;
              }
            }
            if (matched) {
              out += matched.urToken;
              i += matched.keyToken.length;
            } else {
              out += lower[i];
              i += 1;
            }
          }
          return out;
        })
        .join(' ');
    };

    const formatToDDMMYYYY = (val) => {
      if (!val) return todayDDMMYYYY();
      const s = String(val).slice(0, 10);
      const parts = s.split('-');
      return parts.length === 3 && parts[0].length === 4
        ? parts[2] + '-' + parts[1] + '-' + parts[0]
        : s;
    };

    const buildBilingualWhatsAppText = (info) => {
      const stName = info.student_name || 'Student';
      const stUrdu = info.student_urdu_name ? ' (' + info.student_urdu_name + ')' : '';
      const cls = info.class_name || 'Class';
      const sec = info.section_name || 'Section';
      const dob = formatToDDMMYYYY(info.dob);
      const doa = formatToDDMMYYYY(info.doa || new Date().toISOString().slice(0, 10));

      return [
        'Welcome to The Learning Zone School (Adda 143 Murad, Hasilpur)!',
        'Admission Confirmation:',
        '• Student Name: ' + stName + stUrdu,
        '• Class: ' + cls + ' | Section: ' + sec,
        '• Date of Birth (DOB): ' + dob,
        '• Date of Admission (DOA): ' + doa,
        '',
        'دی لرننگ زون سکول (اڈہ 143 مراد، حاصل پور) میں خوش آمدید!',
        'داخلے کی تصدیق:',
        '• طالب علم کا نام: ' + (info.student_urdu_name || stName) + ' (' + stName + ')',
        '• کلاس: ' + cls + ' | سیکشن: ' + sec,
        '• تاریخِ پیدائش (DOB): ' + dob,
        '• تاریخِ داخلہ (DOA): ' + doa
      ].join('\\n');
    };

    const ovRes = await fetch('/api/admission/overview', {
      headers: { 'x-user-role': appState.admRole, 'x-user-name': appState.admRole }
    });
    const ov = await ovRes.json();

    if (!ovRes.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Admission Module Setup Notice:</strong> ' +
        (ov.error || 'Please run the Admission SQL schema in Supabase first.') +
        '</div>';
      return;
    }

    const { sessions = [], seats = [], families = [], students = [], parentage = [], applications = [], tests = [], interviews = [], feeRecords = [] } = ov;
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const intByAppId = Object.fromEntries((interviews || []).map((iv) => [iv.application_id, iv]));

    const subTabs = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'new_admission', label: '1-New Admission' },
      { id: 'fee_challan', label: '2-Admission Fee and Challan' },
      { id: 'family_reg', label: '3-Family(FN) registeration' },
      { id: 'sessions_seats', label: '4-Session and Seats' },
      { id: 'family_profile', label: '5-Family Profile' },
      { id: 'test_interview', label: '6-Test and Interview' },
      { id: 'reports_print_id', label: '7-Report Print, ID' }
    ];

    const classNamesList = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const sectionNamesList = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];

    const famSelectOpts = families
      .map((f) => '<option value="' + f.id + '">' + f.family_number + ' — ' + f.household_head_name + ' (' + f.primary_contact + ')</option>')
      .join('');

    const waInfo = appState.admWaStudent || {
      student_name: students[0]?.full_name || applications[0]?.student_full_name || 'Sample Student',
      student_urdu_name: students[0]?.urdu_name || applications[0]?.student_urdu_name || '',
      class_name: students[0]?.class_name || applications[0]?.applying_class || 'Play Group',
      section_name: students[0]?.section_name || applications[0]?.applying_section || 'Butterfly',
      dob: students[0]?.dob || applications[0]?.dob || new Date().toISOString().slice(0, 10),
      doa: students[0]?.admission_date || new Date().toISOString().slice(0, 10),
      phone: parentage[0]?.father_whatsapp || parentage[0]?.father_mobile || applications[0]?.father_whatsapp || ''
    };
    const waMsgPreview = buildBilingualWhatsAppText(waInfo);
    const waCleanDigits = normalizeAndValidateWhatsApp(waInfo.phone).normalized;
    const waSendHref = waCleanDigits ? 'https://wa.me/' + waCleanDigits + '?text=' + encodeURIComponent(waMsgPreview) : '#';

    const feeAndChallanBlockHtml =
      '<div id="admFeeChallanPanel" style="margin-top:18px;border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#f8fafc;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<h4 style="margin:0;color:#0f172a;">2-Admission Fee & Challan (Same Page)</h4>' +
          '<button type="button" id="admPrintChallanBtn" style="background:#0f172a;color:#fff;border:none;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Print Challan</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:10px;">' +
          '<label style="font-size:12px;">1. Admission Fee<input id="admChallanFeeInput" type="number" value="' + Number(appState.admFeeAmount || 3000) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">2. Monthly Fee<input id="admMonthlyFeeInput" type="number" value="' + Number(appState.admMonthlyFee || 0) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">3. Annual Charges<input id="admAnnualChargesInput" type="number" value="' + Number(appState.admAnnualCharges || 0) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">4. Stationary Charges<input id="admStationaryChargesInput" type="number" value="' + Number(appState.admStationaryCharges || 0) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">5. Discount<input id="admDiscountInput" type="number" value="' + Number(appState.admDiscount || 0) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">6. Auto Total (PKR)<input id="admAutoTotalInput" type="text" readonly value="PKR 3,000" style="width:100%;padding:7px;border:1px solid #94a3b8;border-radius:6px;background:#e2e8f0;font-weight:700;color:#0f172a;" /></label>' +
        '</div>' +
        '<div id="admPrintableArea" style="background:#fff;border:1px dashed #64748b;border-radius:8px;padding:12px;font-size:13px;">' +
          '<strong>The Learning Zone School — Admission Fee Challan</strong><br>' +
          'Student: <span id="challanStName">' + waInfo.student_name + '</span> | Class: <span id="challanStClass">' + waInfo.class_name + ' - ' + waInfo.section_name + '</span><br>' +
          'Admission: <span id="challanBreakdownAdm">PKR 3,000</span> | Monthly: <span id="challanBreakdownMon">PKR 0</span> | Annual: <span id="challanBreakdownAnn">PKR 0</span> | Stationary: <span id="challanBreakdownStat">PKR 0</span> | Discount: <span id="challanBreakdownDisc">PKR 0</span><br>' +
          'Net Total Payable: <strong id="challanFeeAmt">PKR 3,000</strong>' +
        '</div>' +
      '</div>';

    const whatsAppBilingualBoxHtml =
      '<div style="margin-top:16px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:10px;padding:14px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
          '<strong style="color:#15803d;">WhatsApp Welcome & Admission Confirmation (Urdu + English)</strong>' +
          '<a id="admWaDirectLink" href="' + waSendHref + '" target="_blank" rel="noopener" style="background:#16a34a;color:#fff;padding:6px 12px;border-radius:6px;text-decoration:none;font-size:12px;font-weight:700;">Send on WhatsApp</a>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:8px;">' +
          '<input id="waEditName" value="' + String(waInfo.student_name || '').replace(/"/g, '&quot;') + '" placeholder="Student Name" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditUrdu" value="' + String(waInfo.student_urdu_name || '').replace(/"/g, '&quot;') + '" placeholder="Urdu Name" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditClass" value="' + String(waInfo.class_name || '').replace(/"/g, '&quot;') + '" placeholder="Class" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditSection" value="' + String(waInfo.section_name || '').replace(/"/g, '&quot;') + '" placeholder="Section" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditDob" type="date" value="' + String(waInfo.dob || '').slice(0, 10) + '" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditDoa" type="date" value="' + String(waInfo.doa || '').slice(0, 10) + '" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditPhone" value="' + String(waInfo.phone || '').replace(/"/g, '&quot;') + '" placeholder="03XXXXXXXXX" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
        '</div>' +
        '<textarea id="admWaMessageText" rows="8" style="width:100%;padding:8px;border:1px solid #86efac;border-radius:6px;font-size:12px;background:#fff;">' + waMsgPreview + '</textarea>' +
      '</div>';

    let bodyHtml = '';
    if (appState.admSubTab === 'dashboard') {
      const pendingApps = applications.filter((a) => !['Approved', 'Admission Confirmed', 'Rejected', 'Cancelled'].includes(a.status)).length;
      const approvedApps = applications.filter((a) => ['Approved', 'Admission Confirmed'].includes(a.status)).length;
      const collectedAdmFee = feeRecords.reduce((acc, r) => acc + (Number(r.amount_paid || 0) || 0), 0);
      const totalSeatCap = seats.reduce((acc, s) => acc + (Number(s.total_seats || 0) || 0), 0);

      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px;">' +
          '<div style="background:#1d4ed8;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">ADMITTED STUDENTS</div><div style="font-size:26px;font-weight:800;">' + students.length + '</div></div>' +
          '<div style="background:#0f766e;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL APPLICATIONS</div><div style="font-size:26px;font-weight:800;">' + applications.length + '</div></div>' +
          '<div style="background:#d97706;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">PENDING / REVIEW</div><div style="font-size:26px;font-weight:800;">' + pendingApps + '</div></div>' +
          '<div style="background:#047857;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">APPROVED / CONFIRMED</div><div style="font-size:26px;font-weight:800;">' + approvedApps + '</div></div>' +
          '<div style="background:#6d28d9;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">FAMILIES (FN)</div><div style="font-size:26px;font-weight:800;">' + families.length + '</div></div>' +
          '<div style="background:#b45309;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">ADM. FEE COLLECTED</div><div style="font-size:22px;font-weight:800;">PKR ' + collectedAdmFee.toLocaleString() + '</div></div>' +
          '<div style="background:#334155;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">AVAILABLE SEATS</div><div style="font-size:26px;font-weight:800;">' + Math.max(0, totalSeatCap - students.length) + '</div></div>' +
        '</div>' +
        '<h4>Recent Applications (' + applications.length + ')</h4>' +
        '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Class</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        (applications.slice(0, 15).map((a) => {
          const fnCode = familyById[a.family_id]?.family_number || '-';
          return (
            '<tr>' +
            '<td>' + a.application_no + '</td>' +
            '<td><strong>' + a.student_full_name + '</strong> ' + (a.student_urdu_name ? '(' + a.student_urdu_name + ')' : '') + '</td>' +
            '<td>' + fnCode + '</td>' +
            '<td>' + a.applying_class + ' - ' + a.applying_section + '</td>' +
            '<td>' + a.status + '</td>' +
            '<td>' +
              (a.status !== 'Admission Confirmed'
                ? '<button type="button" class="adm-confirm-btn" data-appid="' + a.id + '" data-cls="' + a.applying_class + '" data-sec="' + a.applying_section + '" style="background:#1d4ed8;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Confirm Admission</button>'
                : '<span style="color:#059669;font-size:12px;font-weight:700;">Confirmed</span>') +
            '</td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="6">No applications yet.</td></tr>') +
        '</tbody></table>' +
        whatsAppBilingualBoxHtml;
    } else if (appState.admSubTab === 'new_admission') {
      bodyHtml =
        '<form id="newAdmissionForm" style="display:flex;flex-direction:column;gap:14px;">' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#1d4ed8;">A. Student Personal & Family (FN) Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<label style="font-size:12px;">Session *<select name="session_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select></label>' +
              '<label style="font-size:12px;">Family (FN)<select name="family_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">-- Create New Family (FN-XXX) --</option>' + famSelectOpts + '</select></label>' +
              '<input id="admEngNameInput" name="student_full_name" placeholder="Student Full Name (English) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="admUrduNameInput" name="student_urdu_name" placeholder="Student Name in Urdu (Auto)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;direction:rtl;" />' +
              '<select name="gender" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Male">Male</option><option value="Female">Female</option></select>' +
              '<label style="font-size:12px;">Date of Birth (DOB) *<input id="admDobInput" type="date" name="dob" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '<label style="font-size:12px;">Date of Admission (DOA)<input id="admDoaInput" type="date" name="doa" value="' + new Date().toISOString().slice(0, 10) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '<input name="b_form_number" placeholder="B-Form Number" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="present_address" placeholder="Present Address (Adda 143 Murad, Hasilpur) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#047857;">B. Parentage & Guardian Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<input name="father_name" placeholder="Father Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="father_cnic" placeholder="Father CNIC (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="father_mobile" placeholder="Father Mobile (03XXXXXXXXX) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<div style="display:flex;flex-direction:column;gap:4px;">' +
          '<input id="admFatherWaInput" name="father_whatsapp" placeholder="Father WhatsApp (03XXXXXXXXX)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<small id="admFatherWaStatus" style="font-size:11px;color:#475569;">Optional: if empty, Father Mobile will be used for WhatsApp.</small>' +
        '</div>' +
        '<input name="mother_name" placeholder="Mother Name (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input name="mother_mobile" placeholder="Mother Mobile (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
      '</div>' +
    '</div>' +
    '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
      '<h4 style="margin-top:0;color:#7c3aed;">C. Class & Emergency Contact (Optional)</h4>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
        '<select id="admClassSelect" name="applying_class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>').join('') + '</select>' +
        '<select id="admSectionSelect" name="applying_section" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + escapeHtml(sec) + '">' + escapeHtml(sec) + '</option>').join('') + '</select>' +
        '<input name="emergency_contact_name" placeholder="Emergency Contact Person (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input name="emergency_relation" placeholder="Emergency Relationship (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input name="emergency_phone" placeholder="Emergency Phone (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
      '</div>' +
    '</div>' +
    '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:11px 22px;border-radius:8px;font-weight:700;cursor:pointer;max-width:260px;">Submit Admission Application</button>' +
  '</form>' +
  feeAndChallanBlockHtml +
  whatsAppBilingualBoxHtml;
} else if (appState.admSubTab === 'fee_challan') {
  bodyHtml = feeAndChallanBlockHtml + whatsAppBilingualBoxHtml;
} else if (appState.admSubTab === 'family_reg') {
  bodyHtml =
    '<table><thead><tr><th>FN</th><th>Head of Family</th><th>Primary Contact</th><th>WhatsApp</th><th>Address</th></tr></thead><tbody>' +
    (families.map((f) => '<tr><td><strong>' + escapeHtml(f.family_number) + '</strong></td><td>' + escapeHtml(f.household_head_name) + '</td><td>' + escapeHtml(f.primary_contact) + '</td><td>' + escapeHtml(f.whatsapp_number) + '</td><td>' + escapeHtml(f.household_address) + '</td></tr>').join('') || '<tr><td colspan="5">No families registered yet.</td></tr>') +
    '</tbody></table>';
} else if (appState.admSubTab === 'sessions_seats') {
  bodyHtml =
    '<h4>Academic Sessions</h4><table><thead><tr><th>Code</th><th>Opening</th><th>Closing</th><th>Current</th></tr></thead><tbody>' +
    (sessions.map((s) => '<tr><td><strong>' + escapeHtml(s.session_code) + '</strong></td><td>' + escapeHtml(formatToDDMMYYYY(s.opening_date)) + '</td><td>' + escapeHtml(formatToDDMMYYYY(s.closing_date)) + '</td><td>' + (s.is_current ? 'Yes' : 'No') + '</td></tr>').join('') || '<tr><td colspan="4">No sessions found.</td></tr>') +
    '</tbody></table>' +
    '<h4>Class Seat Capacity</h4><table><thead><tr><th>Class</th><th>Section</th><th>Total Seats</th></tr></thead><tbody>' +
    (seats.map((sc) => '<tr><td>' + escapeHtml(sc.class_name) + '</td><td>' + escapeHtml(sc.section_name) + '</td><td>' + escapeHtml(sc.total_seats) + '</td></tr>').join('') || '<tr><td colspan="3">No seat capacity rows found.</td></tr>') +
    '</tbody></table>';
}        '<h4>Academic Sessions</h4><table><thead><tr><th>Code</th><th>Opening</th><th>Closing</th><th>Current</th></tr></thead><tbody>' +
        (sessions.map((s) => '<tr><td><strong>' + s.session_code + '</strong></td><td>' + formatToDDMMYYYY(s.opening_date) + '</td><td>' + formatToDDMMYYYY(s.closing_date) + '</td><td>' + (s.is_current ? 'Yes' : 'No') + '</td></tr>').join('') || '<tr><td colspan="4">No sessions found.</td></tr>') +
        '</tbody></table>' +
        '<h4>Class Seat Capacity</h4><table><thead><tr><th>Class</th><th>Section</th><th>Total Seats</th></tr></thead><tbody>' +
        (seats.map((sc) => '<tr><td>' + sc.class_name + '</td><td>' + sc.section_name + '</td><td>' + sc.total_seats + '</td></tr>').join('') || '<tr><td colspan="3">No seat capacity rows found.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'family_profile') {
      const targetFn = String(appState.admFnSearch || 'FN-001').trim().toUpperCase();
      const famObj = families.find((f) => String(f.family_number || '').toUpperCase() === targetFn) || families[0] || null;
      const linkedStudents = famObj ? students.filter((st) => st.family_id === famObj.id) : [];

      bodyHtml =
        '<div style="display:flex;gap:8px;margin-bottom:14px;"><input id="fnProfileInput" value="' + targetFn + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" /><button type="button" id="fnProfileSearchBtn" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Search FN</button></div>' +
        (famObj ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;"><strong>' + famObj.family_number + ' — ' + famObj.household_head_name + '</strong><br><small>WhatsApp: ' + famObj.whatsapp_number + ' | Address: ' + famObj.household_address + '</small></div>' : '') +
        '<table><thead><tr><th>Student ID</th><th>Student Name</th><th>Class</th><th>DOB</th><th>DOA</th></tr></thead><tbody>' +
        (linkedStudents.map((st) => '<tr><td><strong>' + st.student_code + '</strong></td><td><strong>' + st.full_name + '</strong> ' + (st.urdu_name ? '(' + st.urdu_name + ')' : '') + '</td><td>' + st.class_name + ' - ' + st.section_name + '</td><td>' + formatToDDMMYYYY(st.dob) + '</td><td>' + formatToDDMMYYYY(st.admission_date) + '</td></tr>').join('') || '<tr><td colspan="5">No students linked to this FN.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'test_interview') {
      bodyHtml =
        '<table><thead><tr><th>Application ID</th><th>Test Score / Status</th><th>Interview Remarks</th></tr></thead><tbody>' +
        (tests.map((t) => {
          const iv = intByAppId[t.application_id] || {};
          return '<tr><td>' + t.application_id + '</td><td>' + (t.marks_obtained ?? '-') + ' / ' + (t.total_marks ?? '-') + ' (' + (t.status || '-') + ')</td><td>' + (iv.remarks || '-') + '</td></tr>';
        }).join('') || '<tr><td colspan="3">No test or interview records yet.</td></tr>') +
        '</tbody></table>';
    } else {
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h4 style="margin:0;">Admitted Students & ID / Report Print</h4><button type="button" id="admPrintIdBtn" style="background:#1d4ed8;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print List / IDs</button></div>' +
        '<div id="admPrintableArea"><table><thead><tr><th>ID</th><th>Student Name</th><th>Class</th><th>DOB</th><th>DOA</th></tr></thead><tbody>' +
        (students.map((st) => '<tr><td><strong>' + st.student_code + '</strong></td><td><strong>' + st.full_name + '</strong> ' + (st.urdu_name ? '(' + st.urdu_name + ')' : '') + '</td><td>' + st.class_name + ' - ' + st.section_name + '</td><td>' + formatToDDMMYYYY(st.dob) + '</td><td>' + formatToDDMMYYYY(st.admission_date) + '</td></tr>').join('') || '<tr><td colspan="5">No admitted students yet.</td></tr>') +
        '</tbody></table></div>' +
        whatsAppBilingualBoxHtml;
    }

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">2. Admission Management Module</h2><small style="color:#475569;">The Learning Zone School — Adda 143 Murad, Hasilpur</small></div>' +
          '<select id="admRoleSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + ADMISSION_ROLES.map((r) => '<option value="' + r + '"' + (appState.admRole === r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;margin-bottom:14px;">' +
          subTabs.map((t) => '<button type="button" class="adm-subtab-btn" data-subtab="' + t.id + '" style="padding:7px 11px;border-radius:7px;border:1px solid ' + (appState.admSubTab === t.id ? '#1d4ed8' : '#cbd5e1') + ';background:' + (appState.admSubTab === t.id ? '#1d4ed8' : '#f8fafc') + ';color:' + (appState.admSubTab === t.id ? '#fff' : '#0f172a') + ';font-weight:600;font-size:12px;cursor:pointer;">' + t.label + '</button>').join('') +
        '</div>' +
        '<div id="admActionMsg" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#1d4ed8;"></div>' +
        bodyHtml +
      '</div>';

    const rerenderAdmission = () => window.renderSchoolModule('admission', container, appState);
    const msgEl = document.getElementById('admActionMsg');

    document.getElementById('admRoleSel')?.addEventListener('change', (e) => { appState.admRole = e.target.value; rerenderAdmission(); });
    container.querySelectorAll('.adm-subtab-btn').forEach((btn) => btn.addEventListener('click', () => { appState.admSubTab = btn.getAttribute('data-subtab'); rerenderAdmission(); }));

    const engInput = document.getElementById('admEngNameInput');
    const urduInput = document.getElementById('admUrduNameInput');
    if (engInput && urduInput) {
      engInput.addEventListener('input', () => {
        urduInput.value = transliterateEnglishToUrdu(engInput.value);
        const stNameSpan = document.getElementById('challanStName');
        if (stNameSpan) stNameSpan.textContent = engInput.value || 'Student';
      });
    }

    const recalculateChallan = () => {
      const adm = Number(document.getElementById('admChallanFeeInput')?.value || 0) || 0;
      const mon = Number(document.getElementById('admMonthlyFeeInput')?.value || 0) || 0;
      const ann = Number(document.getElementById('admAnnualChargesInput')?.value || 0) || 0;
      const stat = Number(document.getElementById('admStationaryChargesInput')?.value || 0) || 0;
      const disc = Number(document.getElementById('admDiscountInput')?.value || 0) || 0;
      const total = Math.max(0, adm + mon + ann + stat - disc);

      appState.admFeeAmount = adm;
      appState.admMonthlyFee = mon;
      appState.admAnnualCharges = ann;
      appState.admStationaryCharges = stat;
      appState.admDiscount = disc;

      const totalFormatted = 'PKR ' + total.toLocaleString();
      const autoTotalEl = document.getElementById('admAutoTotalInput');
      if (autoTotalEl) autoTotalEl.value = totalFormatted;

      const amtSpan = document.getElementById('challanFeeAmt');
      if (amtSpan) amtSpan.textContent = totalFormatted;

      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = 'PKR ' + Number(val || 0).toLocaleString();
      };
      setTxt('challanBreakdownAdm', adm);
      setTxt('challanBreakdownMon', mon);
      setTxt('challanBreakdownAnn', ann);
      setTxt('challanBreakdownStat', stat);
      setTxt('challanBreakdownDisc', disc);
    };

    ['admChallanFeeInput', 'admMonthlyFeeInput', 'admAnnualChargesInput', 'admStationaryChargesInput', 'admDiscountInput'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', recalculateChallan);
    });
    recalculateChallan();

    document.getElementById('admPrintChallanBtn')?.addEventListener('click', () => window.print());
    document.getElementById('admPrintIdBtn')?.addEventListener('click', () => window.print());

    const syncWhatsAppComposer = () => {
      const updated = {
        student_name: document.getElementById('waEditName')?.value || '',
        student_urdu_name: document.getElementById('waEditUrdu')?.value || '',
        class_name: document.getElementById('waEditClass')?.value || '',
        section_name: document.getElementById('waEditSection')?.value || '',
        dob: document.getElementById('waEditDob')?.value || '',
        doa: document.getElementById('waEditDoa')?.value || '',
        phone: document.getElementById('waEditPhone')?.value || ''
      };
      const ta = document.getElementById('admWaMessageText');
      const link = document.getElementById('admWaDirectLink');
      const msgTxt = buildBilingualWhatsAppText(updated);
      if (ta) ta.value = msgTxt;
      if (link) {
        const dig = normalizeAndValidateWhatsApp(updated.phone).normalized;
        link.href = dig ? 'https://wa.me/' + dig + '?text=' + encodeURIComponent(msgTxt) : '#';
      }
    };

    ['waEditName', 'waEditUrdu', 'waEditClass', 'waEditSection', 'waEditDob', 'waEditDoa', 'waEditPhone'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', syncWhatsAppComposer);
    });

    const postAdmission = async (endpoint, payload) => {
      if (msgEl) msgEl.textContent = 'Processing...';
      const r = await fetch('/api/admission/' + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.admRole, 'x-user-name': appState.admRole },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Error: ' + (j.error || 'Request failed'); }
        return null;
      }
      return j;
    };

    const validateFatherWaField = () => {
      const waInputEl = document.getElementById('admFatherWaInput');
      const waStatus = document.getElementById('admFatherWaStatus');
      if (!waInputEl || !waStatus) return true;
      const raw = String(waInputEl.value || '').trim();
      if (!raw) {
        waInputEl.style.borderColor = '#cbd5e1';
        waStatus.style.color = '#475569';
        waStatus.textContent = 'Optional: if empty, Father Mobile will be used for WhatsApp.';
        return true;
      }
      const chk = normalizeAndValidateWhatsApp(raw);
      if (chk.isValid) {
        waInputEl.style.borderColor = '#16a34a';
        waStatus.style.color = '#15803d';
        waStatus.textContent = 'Valid WhatsApp: +' + chk.normalized;
        return true;
      }
      waInputEl.style.borderColor = '#dc2626';
      waStatus.style.color = '#dc2626';
      waStatus.textContent = 'Invalid WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.';
      return false;
    };

    document.getElementById('admFatherWaInput')?.addEventListener('input', validateFatherWaField);

    const waEditPhoneEl = document.getElementById('waEditPhone');
    const validateComposerPhone = () => {
      if (!waEditPhoneEl) return true;
      const chk = normalizeAndValidateWhatsApp(waEditPhoneEl.value);
      waEditPhoneEl.style.borderColor = chk.isValid ? '#16a34a' : '#dc2626';
      return chk.isValid;
    };
    waEditPhoneEl?.addEventListener('input', () => {
      validateComposerPhone();
      syncWhatsAppComposer();
    });

    document.getElementById('admWaDirectLink')?.addEventListener('click', (e) => {
      if (!validateComposerPhone()) {
        e.preventDefault();
        alert('Invalid WhatsApp number in message box. Use 03XXXXXXXXX or 923XXXXXXXXX.');
      }
    });

    document.getElementById('newAdmissionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dataObj = Object.fromEntries(new FormData(e.target).entries());
      const mobChk = normalizeAndValidateWhatsApp(dataObj.father_mobile);
      if (!mobChk.isValid) {
        alert('Invalid Father Mobile number. Use 03XXXXXXXXX or 923XXXXXXXXX.');
        return;
      }
      if (!validateFatherWaField()) {
        alert('Invalid Father WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.');
        return;
      }
      dataObj.father_mobile = mobChk.normalized;
      const waSrc = String(dataObj.father_whatsapp || '').trim()
        ? normalizeAndValidateWhatsApp(dataObj.father_whatsapp)
        : mobChk;
      dataObj.father_whatsapp = waSrc.normalized;
      if (!dataObj.student_urdu_name) {
        dataObj.student_urdu_name = transliterateEnglishToUrdu(dataObj.student_full_name);
      }

      const saved = await postAdmission('submit_application', dataObj);
      if (saved && saved.ok) {
        appState.admWaStudent = {
          student_name: dataObj.student_full_name,
          student_urdu_name: dataObj.student_urdu_name,
          class_name: dataObj.applying_class,
          section_name: dataObj.applying_section,
          dob: dataObj.dob,
          doa: dataObj.doa || new Date().toISOString().slice(0, 10),
          phone: dataObj.father_whatsapp
        };
        await rerenderAdmission();
        const doneEl = document.getElementById('admActionMsg');
        if (doneEl) {
          doneEl.style.color = '#15803d';
          doneEl.textContent = 'Application saved! WhatsApp Welcome & Confirmation message is ready below.';
        }
      }
    });

    container.querySelectorAll('.adm-confirm-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const resConfirm = await postAdmission('confirm_admission', {
          application_id: btn.getAttribute('data-appid'),
          class_name: btn.getAttribute('data-cls'),
          section_name: btn.getAttribute('data-sec')
        });
        if (resConfirm && resConfirm.ok && resConfirm.student) {
          const st = resConfirm.student;
          appState.admWaStudent = {
            student_name: st.full_name,
            student_urdu_name: st.urdu_name || transliterateEnglishToUrdu(st.full_name),
            class_name: st.class_name,
            section_name: st.section_name,
            dob: st.dob,
            doa: st.admission_date || new Date().toISOString().slice(0, 10),
            phone: waInfo.phone
          };
          await rerenderAdmission();
        }
      });
    });

    document.getElementById('fnProfileSearchBtn')?.addEventListener('click', () => {
      appState.admFnSearch = document.getElementById('fnProfileInput')?.value || 'FN-001';
      rerenderAdmission();
    });
    return;
  }
  // ==========================================================================
  // 4. FEE COLLECTION MODULE
  // ==========================================================================
  if (key === 'fee_collection') {
    const FEE_ROLES = ['Admin', 'Principal', 'Accountant', 'Fee Clerk', 'Teacher'];
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'collect';
    appState.feeFilterClass = appState.feeFilterClass || 'ALL';
    appState.feeFilterFn = appState.feeFilterFn || '';
    appState.feeSearch = appState.feeSearch || '';
    appState.feeLedgerStudentId = appState.feeLedgerStudentId || '';
    appState.feeRptFrom = appState.feeRptFrom || new Date().toISOString().slice(0, 8) + '01';
    appState.feeRptTo = appState.feeRptTo || new Date().toISOString().slice(0, 10);

    const todayIso = new Date().toISOString().slice(0, 10);
    const displayDate = todayDDMMYYYY();

    const ovRes = await fetch('/api/fee/overview', {
      headers: { 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole }
    });
    const ov = await ovRes.json().catch(() => ({ ok: false }));

    if (!ovRes.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Fee Collection Setup Notice:</strong> ' +
        (ov.error || 'Unable to load Fee Collection data.') +
        '</div>';
      return;
    }

    const students = Array.isArray(ov.students) ? ov.students : [];
    const families = Array.isArray(ov.families) ? ov.families : [];
    const bills = Array.isArray(ov.bills) ? ov.bills : [];
    const payments = Array.isArray(ov.payments) ? ov.payments : [];
    const structures = Array.isArray(ov.structures) ? ov.structures : [];
    const concessions = Array.isArray(ov.concessions) ? ov.concessions : [];
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const studentById = Object.fromEntries(students.map((s) => [s.id, s]));

    const paidByBill = {};
    payments.forEach((p) => {
      const k = p.bill_id || p.bill_no || '';
      if (k) paidByBill[k] = (paidByBill[k] || 0) + (Number(p.amount_received ?? p.amount_paid ?? 0) || 0);
    });

    const safeBills = bills.map((b) => {
      const net = Number(b.net_payable ?? b.net_amount ?? b.total_amount ?? 0) || 0;
      const paid = Math.max(Number(b.paid_amount || 0) || 0, paidByBill[b.id] || paidByBill[b.bill_no] || 0);
      const bal = Math.max(0, Number(b.balance_amount != null ? b.balance_amount : net - paid) || 0);
      return Object.assign({}, b, { _net: net, _paid: paid, _balance: bal });
    });

    window.__TLZ_RECEIPT_CTX = {
      payments,
      bills: safeBills,
      students: studentById,
      families: familyById,
      todayIso,
      feeRole: appState.feeRole
    };

    const totalBilled = safeBills.reduce((a, b) => a + b._net, 0);
    const totalPaid = safeBills.reduce((a, b) => a + b._paid, 0);
    const totalBalance = safeBills.reduce((a, b) => a + b._balance, 0);
    const todayCollected = payments
      .filter((p) => String(p.payment_date || p.created_at || '').slice(0, 10) === todayIso)
      .reduce((a, p) => a + (Number(p.amount_received ?? p.amount_paid ?? 0) || 0), 0);

    const activeStudentId = appState.feeLedgerStudentId || (students[0] && students[0].id) || '';
    const activeStudent = studentById[activeStudentId] || students[0] || null;
    const activeStudentBills = activeStudent
      ? safeBills.filter((b) => String(b.student_id) === String(activeStudent.id))
      : [];
    const activeStudentPays = activeStudent
      ? payments.filter((p) => String(p.student_id) === String(activeStudent.id))
      : [];
    const stTotalDues = activeStudentBills.reduce((a, b) => a + b._net, 0);
    const stTotalPaid = activeStudentPays.reduce((a, p) => a + (Number(p.amount_received ?? p.amount_paid ?? 0) || 0), 0);
    const stTotalBal = Math.max(0, stTotalDues - stTotalPaid);
    const activeFamily = activeStudent ? familyById[activeStudent.family_id] || {} : {};

    const classList = [...new Set(students.map((s) => s.class_name).filter(Boolean))];
    const studentOpts = students
      .map((s) => {
        const fn = familyById[s.family_id]?.family_number || '';
        return (
          '<option value="' + s.id + '"' + (String(s.id) === String(activeStudentId) ? ' selected' : '') + '>' +
          s.full_name + ' (' + (s.class_name || '') + (fn ? ' • ' + fn : '') + ')' +
          '</option>'
        );
      })
      .join('');

    const feeTabs = [
      { id: 'collect', label: '1. Collect Fee' },
      { id: 'ledger', label: '2. Student Ledger' },
      { id: 'challans', label: '3. Challan / Slips' },
      { id: 'reports', label: '4. Reports' },
      { id: 'setup', label: '5. Fee Setup' }
    ];

    const collectHtml =
      '<form id="collectFeeForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px;background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0;">' +
        '<select id="feeStudentSelect" name="student_id" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select>' +
        '<input name="bill_no" placeholder="Bill No (optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input name="amount_received" type="number" min="1" step="1" placeholder="Amount (PKR) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<select name="payment_method" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="JazzCash">JazzCash</option><option value="EasyPaisa">EasyPaisa</option><option value="Cheque">Cheque</option></select>' +
        '<input name="payment_date" type="date" value="' + todayIso + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<button type="submit" style="background:#059669;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Collect & Print Receipt</button>' +
      '</form>' +
      '<div style="overflow-x:auto;"><table><thead><tr><th>Bill No</th><th>Student</th><th>FN</th><th>Class</th><th>Month</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
      (safeBills
        .filter((b) => {
          const st = studentById[b.student_id] || {};
          const fn = (familyById[b.family_id || st.family_id]?.family_number || '').toLowerCase();
          const okCls = appState.feeFilterClass === 'ALL' || st.class_name === appState.feeFilterClass;
          const okFn = !appState.feeFilterFn || fn.includes(appState.feeFilterFn.toLowerCase());
          const q = (appState.feeSearch || '').toLowerCase();
          const okQ = !q || String(st.full_name || '').toLowerCase().includes(q) || String(b.bill_no || '').toLowerCase().includes(q);
          return okCls && okFn && okQ;
        })
        .slice(0, 60)
        .map((b) => {
          const st = studentById[b.student_id] || {};
          const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
          const status = b._balance <= 0 ? 'Paid' : b._paid > 0 ? 'Partial' : 'Unpaid';
          return (
            '<tr>' +
            '<td><strong>' + (b.bill_no || '-') + '</strong></td>' +
            '<td>' + (st.full_name || '-') + '</td>' +
            '<td>' + fn + '</td>' +
            '<td>' + (st.class_name || '-') + '</td>' +
            '<td>' + (b.billing_month || '-') + '</td>' +
            '<td>PKR ' + b._net.toLocaleString() + '</td>' +
            '<td style="color:#059669;font-weight:700;">PKR ' + b._paid.toLocaleString() + '</td>' +
            '<td style="color:#b45309;font-weight:700;">PKR ' + b._balance.toLocaleString() + '</td>' +
            '<td>' + status + '</td>' +
            '<td style="white-space:nowrap;">' +
              '<button type="button" class="fee-open-ledger-btn" data-sid="' + b.student_id + '" style="background:#1e3a8a;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;margin-right:4px;">Ledger</button>' +
              '<button type="button" class="fee-quick-rcpt-btn" data-sid="' + b.student_id + '" data-billno="' + (b.bill_no || '') + '" data-bal="' + b._balance + '" style="background:#0f766e;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;">Receipt</button>' +
            '</td>' +
            '</tr>'
          );
        })
        .join('') || '<tr><td colspan="10">No fee bills match the current filter.</td></tr>') +
      '</tbody></table></div>';

    const ledgerRowsHtml =
      activeStudentBills
        .map((b, idx) => {
          const stText = b._balance <= 0 ? 'PAID' : b._paid > 0 ? 'PARTIAL' : 'PENDING';
          const stColor = b._balance <= 0 ? '#15803d' : b._paid > 0 ? '#b45309' : '#dc2626';
          return (
            '<tr>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td><strong>' + (b.bill_no || '-') + '</strong></td>' +
            '<td>' + (b.billing_month || '-') + '</td>' +
            '<td>PKR ' + b._net.toLocaleString() + '</td>' +
            '<td style="color:#15803d;font-weight:700;">PKR ' + b._paid.toLocaleString() + '</td>' +
            '<td style="color:#b45309;font-weight:700;">PKR ' + b._balance.toLocaleString() + '</td>' +
            '<td style="color:' + stColor + ';font-weight:700;">' + stText + '</td>' +
            '</tr>'
          );
        })
        .join('') || '<tr><td colspan="7">No bills recorded for this student yet.</td></tr>';

    const ledgerHtml =
      '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;">' +
        '<select id="ledgerStudentSelect" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;min-width:260px;">' + studentOpts + '</select>' +
        '<button type="button" onclick="window.tlzPrintStudentLedger()" style="background:#1e3a8a;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print Student Ledger</button>' +
      '</div>' +
      '<div id="feeLedgerPrintableArea" class="tlz-ledger-sheet">' +
        '<div class="tlz-ledger-banner">' +
          '<h3>THE LEARNING ZONE SYSTEM OF EDUCATION</h3>' +
          '<p>Adda 143 Murad, Hasilpur &bull; Student Fee Ledger Statement</p>' +
        '</div>' +
        '<div class="tlz-ledger-body">' +
          '<div class="tlz-ledger-pill-wrap"><div class="tlz-ledger-pill">' + (activeStudent?.full_name || 'Student') + '</div></div>' +
          '<div class="tlz-ledger-meta">' +
            '<div><span class="tlz-ledger-fn-badge">FN</span><strong>' + (activeFamily.family_number || '-') + '</strong></div>' +
            '<div>Class: <strong>' + (activeStudent?.class_name || '-') + (activeStudent?.section_name ? ' - ' + activeStudent.section_name : '') + '</strong></div>' +
            '<div>Date: <strong>' + displayDate + '</strong></div>' +
          '</div>' +
          '<div class="tlz-ledger-cards">' +
            '<div class="tlz-ledger-card dues"><div class="tlz-ledger-card-label">TOTAL DUES</div><div class="tlz-ledger-card-val">PKR ' + stTotalDues.toLocaleString() + '</div></div>' +
            '<div class="tlz-ledger-card paid"><div class="tlz-ledger-card-label">TOTAL PAID</div><div class="tlz-ledger-card-val">PKR ' + stTotalPaid.toLocaleString() + '</div></div>' +
            '<div class="tlz-ledger-card balance"><div class="tlz-ledger-card-label">BALANCE</div><div class="tlz-ledger-card-val">PKR ' + stTotalBal.toLocaleString() + '</div>' + (stTotalBal <= 0 ? '<div class="tlz-settled-pill">SETTLED</div>' : '') + '</div>' +
          '</div>' +
          '<table class="tlz-ledger-table"><thead><tr><th>#</th><th>Bill No</th><th>Month</th><th>Net Dues</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' + ledgerRowsHtml + '</tbody></table>' +
          '<div class="tlz-ledger-footer-bars"><span></span><span></span><span></span></div>' +
          '<div class="tlz-ledger-sign-row"><div class="tlz-ledger-sign-line">Accountant</div><div class="tlz-ledger-sign-line">Principal / Director</div></div>' +
          '<div class="tlz-ledger-bottom-tag">System Generated Fee Ledger &bull; ' + displayDate + '</div>' +
        '</div>' +
      '</div>';

    const uniqueClasses = ['ALL', ...new Set(students.map((s) => String(s.class_name || '').trim()).filter(Boolean))];
    const uniqueSections = ['ALL', ...new Set(students.map((s) => String(s.section_name || '').trim()).filter(Boolean))];
    const uniqueFNs = [...new Set(students.map((s) => (familyById[s.family_id] && familyById[s.family_id].family_number) || s.family_number || s.family_code || '').filter(Boolean))];

    const challansHtml =
      '<div class="no-print" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:16px;">' +
        '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;">' +
          '<strong style="color:#1e3a8a;">Class Batch Challan Print</strong>' +
          '<div style="display:flex;gap:6px;margin-top:8px;">' +
            '<select id="classPrintClassSelect" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:6px;">' + uniqueClasses.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
            '<select id="classPrintSectionSelect" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:6px;">' + uniqueSections.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
          '</div>' +
          '<div style="display:flex;gap:6px;margin-top:8px;">' +
            '<button type="button" onclick="window.tlzPrintBatchClassSlips(\'both\')" style="flex:1;background:#1e3a8a;color:#fff;border:none;padding:6px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Print Both</button>' +
            '<button type="button" onclick="window.tlzPrintBatchClassSlips(\'parent\')" style="flex:1;background:#0f766e;color:#fff;border:none;padding:6px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Parent Copy</button>' +
          '</div>' +
        '</div>' +
        '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;">' +
          '<strong style="color:#1e3a8a;">Single Student Challan</strong>' +
          '<input id="stuPrintSearchInput" oninput="window.tlzFilterStudentPrintList()" placeholder="Search student / FN..." style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;margin-top:8px;" />' +
          '<select id="stuPrintSelect" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;margin-top:6px;">' + studentOpts + '</select>' +
          '<div style="display:flex;gap:6px;margin-top:8px;">' +
            '<button type="button" onclick="window.tlzPrintSingleStudentSlip(\'both\')" style="flex:1;background:#1e3a8a;color:#fff;border:none;padding:6px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Print Both</button>' +
            '<button type="button" onclick="window.tlzPrintSingleStudentSlip(\'parent\')" style="flex:1;background:#0f766e;color:#fff;border:none;padding:6px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Parent Copy</button>' +
          '</div>' +
        '</div>' +
        '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;">' +
          '<strong style="color:#1e3a8a;">Combined Family (FN) Challan</strong>' +
          '<select id="famPrintSelect" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;margin-top:8px;">' + (uniqueFNs.map((fn) => '<option value="' + fn + '">' + fn + '</option>').join('') || '<option value="">No FN</option>') + '</select>' +
          '<button type="button" onclick="window.tlzPrintFamilyChallan()" style="width:100%;margin-top:14px;background:#d97706;color:#fff;border:none;padding:7px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">Print Family Challan</button>' +
        '</div>' +
      '</div>' +
      '<div id="startMonthSlipWrap">' + (window.tlzBuildStartMonthSlip ? window.tlzBuildStartMonthSlip(activeStudentId, false) : '') + '</div>' +
      '<div id="classBatchSlipWrap"></div>' +
      '<div id="studentSingleSlipWrap"></div>' +
      '<div id="familyChallanWrap"></div>';

    const rptPayments = payments.filter((p) => {
      const dt = String(p.payment_date || p.created_at || '').slice(0, 10);
      return (!appState.feeRptFrom || dt >= appState.feeRptFrom) && (!appState.feeRptTo || dt <= appState.feeRptTo);
    });
    const rptSum = rptPayments.reduce((a, p) => a + (Number(p.amount_received ?? p.amount_paid ?? 0) || 0), 0);

    const reportsHtml =
      '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;">' +
        '<label style="font-size:12px;">From: <input id="feeRptFromInput" type="date" value="' + appState.feeRptFrom + '" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
        '<label style="font-size:12px;">To: <input id="feeRptToInput" type="date" value="' + appState.feeRptTo + '" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
        '<button type="button" id="feeRptApplyBtn" style="background:#1e3a8a;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:700;cursor:pointer;">Apply</button>' +
        '<button type="button" onclick="window.tlzExportReportsCsv()" style="background:#0f766e;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:700;cursor:pointer;">Export CSV</button>' +
        '<button type="button" onclick="window.tlzPrintCollectionReport()" style="background:#0f172a;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:700;cursor:pointer;">Print Report</button>' +
      '</div>' +
      '<div id="feePrintableArea" class="card" style="margin:0;">' +
        '<strong>Fee Collection Report</strong> — Total Collected: <span style="color:#059669;font-weight:800;">PKR ' + rptSum.toLocaleString() + '</span> (' + rptPayments.length + ' receipts)' +
        '<table><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Method</th><th>Amount</th></tr></thead><tbody>' +
        (rptPayments.slice(0, 100).map((p) => {
          const st = studentById[p.student_id] || {};
          const amt = Number(p.amount_received ?? p.amount_paid ?? 0) || 0;
          return '<tr><td>' + (p.receipt_no || '-') + '</td><td>' + String(p.payment_date || '').slice(0, 10).split('-').reverse().join('-') + '</td><td>' + (st.full_name || '-') + '</td><td>' + (p.payment_method || 'Cash') + '</td><td style="font-weight:700;">PKR ' + amt.toLocaleString() + '</td></tr>';
        }).join('') || '<tr><td colspan="5">No receipts in selected range.</td></tr>') +
        '</tbody></table>' +
      '</div>';

    const setupHtml =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
        '<div class="card" style="margin:0;"><h4 style="margin-top:0;">Fee Structures (' + structures.length + ')</h4><table><thead><tr><th>Class</th><th>Monthly Fee</th><th>Admission Fee</th></tr></thead><tbody>' +
        (structures.map((s) => '<tr><td>' + (s.class_name || '-') + '</td><td>PKR ' + Number(s.monthly_fee || 0).toLocaleString() + '</td><td>PKR ' + Number(s.admission_fee || 0).toLocaleString() + '</td></tr>').join('') || '<tr><td colspan="3">No fee structures configured.</td></tr>') +
        '</tbody></table></div>' +
        '<div class="card" style="margin:0;"><h4 style="margin-top:0;">Active Concessions (' + concessions.length + ')</h4><table><thead><tr><th>Student</th><th>Type</th><th>Value</th></tr></thead><tbody>' +
        (concessions.map((c) => '<tr><td>' + (studentById[c.student_id]?.full_name || c.student_id || '-') + '</td><td>' + (c.concession_type || '-') + '</td><td>' + (c.amount_or_percent || 0) + '</td></tr>').join('') || '<tr><td colspan="3">No concessions recorded.</td></tr>') +
        '</tbody></table></div>' +
      '</div>';

    const activeTabHtml =
      appState.feeTab === 'ledger' ? ledgerHtml
      : appState.feeTab === 'challans' ? challansHtml
      : appState.feeTab === 'reports' ? reportsHtml
      : appState.feeTab === 'setup' ? setupHtml
      : collectHtml;

    const receiptModalHtml =
      '<div id="tlz-receipt-modal" class="no-print" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,0.6);z-index:9999;align-items:center;justify-content:center;padding:16px;">' +
        '<div id="tlz-receipt-sheet" style="background:#fff;border-radius:12px;max-width:460px;width:100%;padding:20px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px;">' +
            '<div><strong style="font-size:16px;color:#1e3a8a;">Fee Payment Receipt</strong><div style="font-size:11px;color:#64748b;">The Learning Zone System of Education</div></div>' +
            '<button type="button" onclick="document.getElementById(\'tlz-receipt-modal\').style.display=\'none\'" style="border:none;background:#f1f5f9;padding:4px 10px;border-radius:6px;cursor:pointer;font-weight:700;">✕</button>' +
          '</div>' +
          '<div style="font-size:13px;display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;">' +
            '<div>Receipt: <strong id="rcptNo">-</strong></div><div>Date: <strong id="rcptDate">-</strong></div>' +
            '<div>Student: <strong id="rcptStudent">-</strong></div><div>FN: <strong id="rcptFn">-</strong></div>' +
            '<div>Bill: <strong id="rcptBill">-</strong></div><div>Method: <strong id="rcptMethod">-</strong></div>' +
          '</div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;font-size:13px;margin-bottom:14px;">' +
            '<div>Net Bill: <strong id="rcptNet">PKR 0</strong></div>' +
            '<div style="color:#059669;">Received: <strong id="rcptPaid">PKR 0</strong></div>' +
            '<div style="color:#b45309;">Remaining Balance: <strong id="rcptBal">PKR 0</strong></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" onclick="window.print()" style="flex:1;background:#1e3a8a;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:700;cursor:pointer;">Print</button>' +
            '<button type="button" onclick="window.tlzCopyWhatsAppReceipt()" style="flex:1;background:#16a34a;color:#fff;border:none;padding:8px;border-radius:6px;font-weight:700;cursor:pointer;">Copy WhatsApp</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">4. Fee Collection & Ledger Module</h2><small style="color:#475569;">The Learning Zone School — Adda 143 Murad, Hasilpur</small></div>' +
          '<select id="feeRoleSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + FEE_ROLES.map((r) => '<option value="' + r + '"' + (appState.feeRole === r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select>' +
        '</div>' +
        '<div class="no-print" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px;">' +
          '<div style="background:#1e3a8a;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;">TOTAL BILLED</div><div style="font-size:20px;font-weight:800;">PKR ' + totalBilled.toLocaleString() + '</div></div>' +
          '<div style="background:#059669;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;">TOTAL PAID</div><div style="font-size:20px;font-weight:800;">PKR ' + totalPaid.toLocaleString() + '</div></div>' +
          '<div style="background:#d97706;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;">BALANCE DUES</div><div style="font-size:20px;font-weight:800;">PKR ' + totalBalance.toLocaleString() + '</div></div>' +
          '<div style="background:#0f766e;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;">TODAY (' + displayDate + ')</div><div style="font-size:20px;font-weight:800;">PKR ' + todayCollected.toLocaleString() + '</div></div>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:14px;">' +
          feeTabs.map((t) => '<button type="button" class="fee-tab-btn" data-feetab="' + t.id + '" style="padding:7px 12px;border-radius:7px;border:1px solid ' + (appState.feeTab === t.id ? '#1e3a8a' : '#cbd5e1') + ';background:' + (appState.feeTab === t.id ? '#1e3a8a' : '#f8fafc') + ';color:' + (appState.feeTab === t.id ? '#fff' : '#0f172a') + ';font-weight:600;font-size:12px;cursor:pointer;">' + t.label + '</button>').join('') +
        '</div>' +
        '<div id="feeTabPanel">' +
          '<div id="feeActionMsg" class="no-print" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#1e3a8a;"></div>' +
          (appState.feeTab === 'collect'
            ? '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
                '<select id="feeFilterClass" style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;">' + classList.map((c) => '<option value="' + c + '"' + (appState.feeFilterClass === c ? ' selected' : '') + '>' + c + '</option>').join('') + '<option value="ALL"' + (appState.feeFilterClass === 'ALL' ? ' selected' : '') + '>All Classes</option></select>' +
                '<input id="feeFilterFn" value="' + (appState.feeFilterFn || '') + '" placeholder="Filter FN..." style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
                '<input id="feeSearchInput" value="' + (appState.feeSearch || '') + '" placeholder="Search student / bill..." style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '</div>'
            : '') +
          activeTabHtml +
        '</div>' +
      '</div>' +
      receiptModalHtml;

    const rerenderFee = () => window.renderSchoolModule('fee_collection', container, appState);
    document.getElementById('feeRoleSel')?.addEventListener('change', (e) => { appState.feeRole = e.target.value; rerenderFee(); });
    container.querySelectorAll('.fee-tab-btn').forEach((btn) => btn.addEventListener('click', () => { appState.feeTab = btn.getAttribute('data-feetab'); rerenderFee(); }));
    document.getElementById('feeFilterClass')?.addEventListener('change', (e) => { appState.feeFilterClass = e.target.value; rerenderFee(); });
    document.getElementById('feeFilterFn')?.addEventListener('input', (e) => { appState.feeFilterFn = e.target.value; rerenderFee(); });
    document.getElementById('feeSearchInput')?.addEventListener('input', (e) => { appState.feeSearch = e.target.value; rerenderFee(); });
    document.getElementById('ledgerStudentSelect')?.addEventListener('change', (e) => { appState.feeLedgerStudentId = e.target.value; rerenderFee(); });

    document.getElementById('feeRptApplyBtn')?.addEventListener('click', () => {
      appState.feeRptFrom = document.getElementById('feeRptFromInput')?.value || appState.feeRptFrom;
      appState.feeRptTo = document.getElementById('feeRptToInput')?.value || appState.feeRptTo;
      rerenderFee();
    });

    container.querySelectorAll('.fee-open-ledger-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.feeLedgerStudentId = btn.getAttribute('data-sid') || '';
        appState.feeTab = 'ledger';
        rerenderFee();
      });
    });

    container.querySelectorAll('.fee-quick-rcpt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.tlzOpenReceipt('', {
          student_id: btn.getAttribute('data-sid') || '',
          bill_no: btn.getAttribute('data-billno') || '',
          amount_received: Number(btn.getAttribute('data-bal') || 0)
        });
      });
    });

    document.getElementById('collectFeeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const msgEl = document.getElementById('feeActionMsg');
      if (msgEl) msgEl.textContent = 'Saving payment...';
      const res = await fetch('/api/fee/collect_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole },
        body: JSON.stringify(fd)
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) {
        if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = out.error || 'Payment failed'; }
        return;
      }
      await rerenderFee();
      window.tlzOpenReceipt(out.payment?.id || '', {
        student_id: fd.student_id,
        bill_no: fd.bill_no,
        amount_received: Number(fd.amount_received || 0),
        payment_method: fd.payment_method,
        payment_date: fd.payment_date,
        receipt_no: out.payment?.receipt_no || out.receipt_no
      });
    });
    return;
  }

  // ==========================================================================
  // 12. SETTING MODULE
  // ==========================================================================
  if (key === 'setting') {
    let settings = {
      school_name: 'The Learning Zone',
      system_label: 'Enterprise School OS',
      campus_location: 'Adda 143 Murad, Hasilpur',
      phone: '',
      email: '',
      session_year: '2026-2027',
      logo_url: '',
      date_format: 'DD-MM-YYYY',
      theme_color: '#0f172a',
      accent_color: '#1d4ed8'
    };

    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        if (data && data.settings) settings = Object.assign({}, settings, data.settings);
      }
    } catch (_) {}

    const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    container.innerHTML =
      '<div class="card" style="max-width:820px;">' +
        '<h2 style="margin-top:0;">12. School Settings & Branding</h2>' +
        '<p style="color:#64748b;font-size:13px;margin-top:-6px;">Changes save to Supabase and immediately update the header, colors, logo, and browser title.</p>' +
        '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">School Name<input name="school_name" value="' + esc(settings.school_name) + '" required style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">System Label<input name="system_label" value="' + esc(settings.system_label) + '" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Campus Location<input name="campus_location" value="' + esc(settings.campus_location) + '" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Session Year<input name="session_year" value="' + esc(settings.session_year) + '" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Phone<input name="phone" value="' + esc(settings.phone) + '" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Email<input name="email" value="' + esc(settings.email) + '" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Date Format<select name="date_format" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;"><option value="DD-MM-YYYY"' + (settings.date_format === 'DD-MM-YYYY' ? ' selected' : '') + '>DD-MM-YYYY</option><option value="MM-DD-YYYY"' + (settings.date_format === 'MM-DD-YYYY' ? ' selected' : '') + '>MM-DD-YYYY</option><option value="YYYY-MM-DD"' + (settings.date_format === 'YYYY-MM-DD' ? ' selected' : '') + '>YYYY-MM-DD</option></select></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Header Color<input type="color" name="theme_color" value="' + esc(settings.theme_color || '#0f172a') + '" style="height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:2px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;">Active Button Color<input type="color" name="accent_color" value="' + esc(settings.accent_color || '#1d4ed8') + '" style="height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:2px;" /></label>' +
          '<label style="display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;grid-column:1/-1;">Logo URL or Upload<input id="logoUrlInput" name="logo_url" value="' + esc(settings.logo_url) + '" placeholder="https://... or upload image below" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" /><input id="logoFileInput" type="file" accept="image/*" style="margin-top:4px;" /></label>' +
          '<div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;"><img id="logoPreviewImg" src="' + esc(settings.logo_url) + '" alt="Logo Preview" style="width:56px;height:56px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;' + (settings.logo_url ? '' : 'display:none;') + '" /><span style="font-size:12px;color:#64748b;">Live Logo Preview</span></div>' +
          '<div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap;"><button type="submit" style="background:var(--accent-color,#1d4ed8);color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Save Settings</button><button type="button" id="resetSettingsBtn" style="background:#e2e8f0;color:#0f172a;border:none;padding:10px 16px;border-radius:8px;font-weight:600;cursor:pointer;">Reset Defaults</button></div>' +
        '</form>' +
        '<div id="settingsStatusMsg" style="margin-top:12px;font-size:13px;font-weight:600;"></div>' +
      '</div>';

    const form = document.getElementById('schoolSettingsForm');
    const logoUrlInput = document.getElementById('logoUrlInput');
    const logoFileInput = document.getElementById('logoFileInput');
    const logoPreviewImg = document.getElementById('logoPreviewImg');
    const statusMsg = document.getElementById('settingsStatusMsg');

    logoFileInput?.addEventListener('change', () => {
      const file = logoFileInput.files && logoFileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (logoUrlInput) logoUrlInput.value = dataUrl;
        if (logoPreviewImg) { logoPreviewImg.src = dataUrl; logoPreviewImg.style.display = 'inline-block'; }
      };
      reader.readAsDataURL(file);
    });

    logoUrlInput?.addEventListener('input', () => {
      const val = logoUrlInput.value.trim();
      if (!logoPreviewImg) return;
      if (val) { logoPreviewImg.src = val; logoPreviewImg.style.display = 'inline-block'; }
      else { logoPreviewImg.removeAttribute('src'); logoPreviewImg.style.display = 'none'; }
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(form).entries());
      statusMsg.style.color = '#334155';
      statusMsg.textContent = 'Saving settings...';
      try {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || 'Failed to save settings');
        if (typeof window.applySchoolBranding === 'function') window.applySchoolBranding(data.settings || payload);
        statusMsg.style.color = '#15803d';
        statusMsg.textContent = 'Settings saved and applied across the portal!';
      } catch (err) {
        statusMsg.style.color = '#b91c1c';
        statusMsg.textContent = 'Error: ' + err.message;
      }
    });

    document.getElementById('resetSettingsBtn')?.addEventListener('click', () => {
      form.school_name.value = 'The Learning Zone';
      form.system_label.value = 'Enterprise School OS';
      form.campus_location.value = 'Adda 143 Murad, Hasilpur';
      form.session_year.value = '2026-2027';
      form.phone.value = '';
      form.email.value = '';
      form.date_format.value = 'DD-MM-YYYY';
      form.theme_color.value = '#0f172a';
      form.accent_color.value = '#1d4ed8';
      form.logo_url.value = '';
      if (logoPreviewImg) { logoPreviewImg.removeAttribute('src'); logoPreviewImg.style.display = 'none'; }
    });
    return;
  }

  // Fallback for remaining modules (5. Exam, 6. HRM, 7. Time Table, 8. Accounts, 9. Staff Allocation, 10. WhatsApp, 11. SMS Template)
  const rows = await fetchJsonRows(key).catch(() => []);
  container.innerHTML =
    '<div class="card"><h2 style="margin-top:0;">Module: ' + key + '</h2><p style="color:#64748b;font-size:13px;">Records loaded: ' + rows.length + '</p>' +
    (rows.length ? '<pre style="background:#f8fafc;padding:12px;border-radius:8px;overflow:auto;font-size:12px;">' + JSON.stringify(rows.slice(0, 20), null, 2) + '</pre>' : '<p>No records found for this module yet.</p>') +
    '</div>';
};
`;

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});
// ============================================================================
// ATTENDANCE API ROUTES
// ============================================================================
app.get('/api/attendance/bundle', async (req, res) => {
  try {
    if (!supabase) {
      return res.json({
        ok: true,
        students: [],
        studentAttendance: [],
        recentAttendance: [],
        staff: [],
        leaves: []
      });
    }

    const activeDate = String(req.query.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const dObj = new Date(activeDate + 'T00:00:00');
    const lookback = new Date(dObj);
    lookback.setDate(dObj.getDate() - 35);
    const lookbackIso = lookback.toISOString().slice(0, 10);

    const [studentsRes, attRecentRes, staffRes, leavesRes] = await Promise.all([
      supabase.from('students').select('*'),
      supabase
        .from('attendance')
        .select('*')
        .gte('attendance_date', lookbackIso)
        .lte('attendance_date', activeDate),
      supabase.from('staff').select('*'),
      supabase.from('leave_requests').select('*')
    ]);

    const recentAttendance = Array.isArray(attRecentRes.data) ? attRecentRes.data : [];
    const studentAttendance = recentAttendance.filter(
      (r) => String(r.attendance_date || r.att_date || '').slice(0, 10) === activeDate
    );

    return res.json({
      ok: true,
      students: studentsRes.data || [],
      studentAttendance,
      recentAttendance,
      staff: staffRes.data || [],
      leaves: leavesRes.data || []
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/attendance/save_student_attendance', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ ok: false, error: 'Supabase is not configured.' });
    }
    const { date, marked_by, records } = req.body || {};
    const attDate = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const list = Array.isArray(records) ? records : [];

    if (!list.length) {
      return res.status(400).json({ ok: false, error: 'No attendance records provided.' });
    }

    const rows = list.map((rec) => ({
      student_id: rec.student_id,
      class_name: rec.class_name || '',
      section_name: rec.section_name || '',
      attendance_date: attDate,
      status: rec.status || 'Present',
      marked_by: marked_by || 'Staff',
      updated_at: new Date().toISOString()
    }));

    const { error } = await supabase
      .from('attendance')
      .upsert(rows, { onConflict: 'student_id,attendance_date' });

    if (error) {
      // Fallback insert if composite unique constraint is not present
      const { error: insErr } = await supabase.from('attendance').insert(rows);
      if (insErr) {
        return res.status(400).json({ ok: false, error: insErr.message });
      }
    }

    return res.json({
      ok: true,
      message: `Attendance saved for ${rows.length} students on ${formatDateDDMMYYYY(attDate)}.`
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// ADMISSION API ROUTES
// ============================================================================
app.get('/api/admission/overview', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({
        ok: false,
        error: 'Supabase environment variables are missing.'
      });
    }

    const safeSelect = async (table) => {
      const { data, error } = await supabase.from(table).select('*');
      if (error) return [];
      return data || [];
    };

    const [
      sessions,
      seats,
      families,
      students,
      parentage,
      applications,
      tests,
      interviews,
      feeRecords
    ] = await Promise.all([
      safeSelect('admission_sessions'),
      safeSelect('class_seat_capacity'),
      safeSelect('families'),
      safeSelect('students'),
      safeSelect('student_parentage'),
      safeSelect('admission_applications'),
      safeSelect('admission_tests'),
      safeSelect('admission_interviews'),
      safeSelect('admission_fee_records')
    ]);

    return res.json({
      ok: true,
      sessions: sessions.length
        ? sessions
        : [{ id: '2026-2027', session_code: '2026-2027', opening_date: '2026-04-01', closing_date: '2027-03-31', is_current: true }],
      seats,
      families,
      students,
      parentage,
      applications,
      tests,
      interviews,
      feeRecords
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/admission/submit_application', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ ok: false, error: 'Supabase is not configured.' });
    }
    const body = req.body || {};
    const appNo = 'APP-' + Date.now().toString().slice(-6);

    let familyId = body.family_id || null;
    if (!familyId && body.father_name) {
      const fnCode = 'FN-' + String(Math.floor(100 + Math.random() * 899));
      const { data: famData } = await supabase
        .from('families')
        .insert({
          family_number: fnCode,
          household_head_name: body.father_name,
          primary_contact: body.father_mobile || '',
          whatsapp_number: body.father_whatsapp || body.father_mobile || '',
          household_address: body.present_address || 'Adda 143 Murad, Hasilpur'
        })
        .select()
        .maybeSingle();
      if (famData) familyId = famData.id;
    }

    const { data, error } = await supabase
      .from('admission_applications')
      .insert({
        application_no: appNo,
        session_id: body.session_id || '2026-2027',
        family_id: familyId,
        student_full_name: body.student_full_name,
        student_urdu_name: body.student_urdu_name || '',
        gender: body.gender || 'Male',
        dob: body.dob || null,
        b_form_number: body.b_form_number || '',
        present_address: body.present_address || '',
        father_name: body.father_name || '',
        father_cnic: body.father_cnic || '',
        father_mobile: body.father_mobile || '',
        father_whatsapp: body.father_whatsapp || body.father_mobile || '',
        mother_name: body.mother_name || '',
        mother_mobile: body.mother_mobile || '',
        applying_class: body.applying_class || 'Play Group',
        applying_section: body.applying_section || 'Butterfly',
        emergency_contact_name: body.emergency_contact_name || '',
        emergency_relation: body.emergency_relation || '',
        emergency_phone: body.emergency_phone || '',
        status: 'Submitted'
      })
      .select()
      .single();

    if (error) {
      return res.status(400).json({ ok: false, error: error.message });
    }

    return res.json({ ok: true, application: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/admission/confirm_admission', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ ok: false, error: 'Supabase is not configured.' });
    }
    const { application_id, class_name, section_name } = req.body || {};
    if (!application_id) {
      return res.status(400).json({ ok: false, error: 'application_id is required.' });
    }

    const { data: appRow, error: appErr } = await supabase
      .from('admission_applications')
      .select('*')
      .eq('id', application_id)
      .single();

    if (appErr || !appRow) {
      return res.status(404).json({ ok: false, error: 'Application not found.' });
    }

    const studentCode = 'TLZ-' + Date.now().toString().slice(-5);
    const { data: studentRow, error: stErr } = await supabase
      .from('students')
      .insert({
        student_code: studentCode,
        admission_no: studentCode,
        family_id: appRow.family_id || null,
        full_name: appRow.student_full_name,
        urdu_name: appRow.student_urdu_name || '',
        gender: appRow.gender || 'Male',
        dob: appRow.dob || null,
        admission_date: new Date().toISOString().slice(0, 10),
        class_name: class_name || appRow.applying_class || 'Play Group',
        section_name: section_name || appRow.applying_section || 'Butterfly',
        phone: appRow.father_whatsapp || appRow.father_mobile || '',
        address: appRow.present_address || ''
      })
      .select()
      .single();

    if (stErr) {
      return res.status(400).json({ ok: false, error: stErr.message });
    }

    await supabase
      .from('admission_applications')
      .update({ status: 'Admission Confirmed' })
      .eq('id', application_id);

    return res.json({ ok: true, student: studentRow });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// FEE COLLECTION API ROUTES
// ============================================================================
app.get('/api/fee/overview', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ ok: false, error: 'Supabase is not configured.' });
    }

    const safeSelect = async (table) => {
      const { data, error } = await supabase.from(table).select('*');
      if (error) return [];
      return data || [];
    };

    const [students, families, bills, payments, structures, concessions] = await Promise.all([
      safeSelect('students'),
      safeSelect('families'),
      safeSelect('fee_ledger'),
      safeSelect('fee_payments'),
      safeSelect('fee_structures'),
      safeSelect('fee_concessions')
    ]);

    return res.json({
      ok: true,
      students,
      families,
      bills,
      payments,
      structures,
      concessions
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/fee/collect_payment', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(400).json({ ok: false, error: 'Supabase is not configured.' });
    }
    const body = req.body || {};
    const studentId = body.student_id;
    const amountReceived = Number(body.amount_received || 0);

    if (!studentId || amountReceived <= 0) {
      return res.status(400).json({ ok: false, error: 'Valid student_id and amount_received are required.' });
    }

    const receiptNo = 'RCP-' + Date.now().toString().slice(-6);
    const paymentDate = String(body.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);

    const { data: paymentRow, error: payErr } = await supabase
      .from('fee_payments')
      .insert({
        receipt_no: receiptNo,
        student_id: studentId,
        bill_no: body.bill_no || '',
        amount_received: amountReceived,
        payment_method: body.payment_method || 'Cash',
        payment_date: paymentDate,
        received_by: req.headers['x-user-name'] || 'Accountant'
      })
      .select()
      .single();

    if (payErr) {
      return res.status(400).json({ ok: false, error: payErr.message });
    }

    return res.json({
      ok: true,
      receipt_no: receiptNo,
      payment: paymentRow || { receipt_no: receiptNo, amount_received: amountReceived }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// SERVER STARTUP & VERCEL EXPORT
// ============================================================================
const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Enterprise School OS running on http://localhost:${PORT}`);
  });
}

module.exports = app;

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
    .tlz-ledger-sheet {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06);
      margin-top: 12px;
    }
    .tlz-ledger-banner {
      background: linear-gradient(90deg, #1e3a8a 0%, #0f766e 100%);
      color: #ffffff;
      padding: 20px 24px;
      text-align: center;
      border-bottom: 4px solid #eab308;
    }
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

    /* Receipt Modal Colorful Accent */
    #tlz-receipt-sheet {
      border-top: 6px solid #1e3a8a !important;
      border-bottom: 4px solid #0f766e !important;
      box-shadow: 0 16px 36px rgba(15, 23, 42, 0.22);
    }

    @media (max-width: 700px) { .tlz-ledger-cards { grid-template-columns: 1fr; } }
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; }
      .topbar, .nav, #navButtons, .no-print, #feeTabPanel > div > strong, #feeActionMsg, #collectFeeForm,
      .card > div:first-child, .card > div:nth-child(2), .card > div:nth-child(5), .card > h4, .card > table {
        display: none !important;
      }
      #feePrintableArea, #feeLedgerPrintableArea, #startMonthSlipWrap, #startMonthSlipPrintable, #classBatchSlipWrap, #studentSingleSlipWrap, #familyChallanWrap {
        display: block !important;
        visibility: visible !important;
        position: static !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        box-shadow: none !important;
      }
      #feePrintableArea *, #feeLedgerPrintableArea *, #startMonthSlipWrap *, #startMonthSlipPrintable *, #classBatchSlipWrap *, #studentSingleSlipWrap *, #familyChallanWrap * {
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
 <script src="/exam-module-inline.js"></script>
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
  var rawList = ctx.students || [];
  var list = Array.isArray(rawList) ? rawList : Object.values(rawList || {});
  var famMap = ctx.families || {};
  var billsList = Array.isArray(ctx.bills) ? ctx.bills : Object.values(ctx.bills || {});
  var payList = Array.isArray(ctx.payments) ? ctx.payments : Object.values(ctx.payments || {});

  var st = list.find(function (x) { return String(x.id) === String(studentId); }) || list[0] || {};
  var selEl = document.getElementById('slipStudentSelect');
  var stName = st.full_name || st.name || (selEl && selEl.selectedOptions[0] ? selEl.selectedOptions[0].text.split(' (')[0] : '-');
  var stClass = st.class_name || st.class || '-';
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
  var curDisplayDate = ctx.displayDate || (dd + '-' + mm + '-' + yyyy);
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
            '<span class="tlz-urdu-slip" style="flex:1;min-width:0;">محترم والدین السلام علیکم، آپ سے گزارش ہے کہ اپنے بچوں کی فیس اور بقایا جات 10 تاریخ سے پہلے ادا کریں اور اپنے احساسِ ذمہ داری کا ثبوت دیں، آپ کی توجہ کا بہت شکریہ۔</span>' +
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

window.tlzPrintBillReceipt = function (billId, billNo, studentId) {
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var bills = ctx.bills || [];
  var payments = ctx.payments || [];
  var b = bills.find(function (x) {
    return (billId && String(x.id) === String(billId)) || (billNo && String(x.bill_no) === String(billNo));
  }) || {};
  var p = payments.find(function (x) {
    return (b.id && String(x.bill_id) === String(b.id)) || (b.bill_no && String(x.bill_no) === String(b.bill_no)) || (studentId && String(x.student_id) === String(studentId));
  }) || {};

  var paidVal = Number(p.amount_received != null ? p.amount_received : (p.amount_paid != null ? p.amount_paid : (b._paid || 0)));
  window.tlzOpenReceipt(p.id || '', {
    id: p.id || '',
    bill_id: b.id || billId || '',
    bill_no: b.bill_no || billNo || '',
    student_id: b.student_id || studentId || '',
    receipt_no: p.receipt_no || ('RCP-' + (b.bill_no || 'AUTO')),
    payment_date: p.payment_date || ctx.todayIso || new Date().toISOString().slice(0, 10),
    payment_method: p.payment_method || 'Cash',
    amount_received: paidVal
  });
  setTimeout(function () {
    window.print();
  }, 150);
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

  var noteEl = document.getElementById('rcptNote');
  if (noteEl) {
    if (net > 0 && bal === 0) {
      noteEl.textContent = 'محترم والدین!\\n\\nآپ کے تعاون، اعتماد اور بروقت فیس کی ادائیگی کا تہہ دل سے شکریہ۔';
      noteEl.style.background = '#ecfdf5';
      noteEl.style.borderRightColor = '#059669';
      noteEl.style.color = '#065f46';
    } else if (paid > 0 && bal > 0) {
      noteEl.textContent = 'محترم والدین!\\n\\nآپ کی جانب سے فیس کی جزوی ادائیگی کا شکریہ۔ آپ کی ادا کردہ رقم وصول کر لی گئی ہے، تاہم کچھ فیس ابھی بقایا ہے۔\\n\\nآپ سے گزارش ہے کہ بقایا رقم بھی جلد از جلد جمع کروا دیں تاکہ اسکول کے مالی معاملات باقاعدگی سے جاری رہ سکیں۔\\n\\nآپ کے تعاون کا شکریہ!';
      noteEl.style.background = '#fffbeb';
      noteEl.style.borderRightColor = '#d97706';
      noteEl.style.color = '#92400e';
    } else {
      noteEl.textContent = 'والدین/سرپرست: فیس کی وصولی موصول ہو گئی ہے۔ بقایا رقم مقررہ تاریخ تک ادا فرما دیں، شکریہ۔';
      noteEl.style.background = '#f8fafc';
      noteEl.style.borderRightColor = '#0f766e';
      noteEl.style.color = '#1e293b';
    }
  }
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
window.TLZ_DEFAULT_SMS_TEMPLATES = {
  general: [
    { id: 'gen_holiday', title: 'Holiday / Notice', body: 'محترم والدین! دی لرننگ زون اسکول (اڈہ 143 مراد، حاصل پور) میں {due_date} کو چھٹی ہے۔' },
    { id: 'gen_diary', title: 'Diary & Attendance', body: 'السلام علیکم {student_name} ({class_name} | FN: {fn}) کے والدین، ڈائری اور حاضری کا خیال رکھیں۔' }
  ],
  admission: [
    { id: 'adm_confirm', title: 'Admission Confirmed', body: 'خوش آمدید! {student_name} کا داخلہ {class_name} میں منظور ہو گیا ہے (FN: {fn})۔ رابطہ: 03018559907۔' },
    { id: 'adm_test', title: 'Test / Interview', body: 'محترم والدین! {student_name} کے ٹیسٹ/انٹرویو کے لیے {due_date} کو تشریف لائیں۔' }
  ],
  ptm: [
    { id: 'ptm_invite', title: 'PTM Invitation', body: 'محترم والدین! {due_date} کو {class_name} کی پیرنٹس میٹنگ ہے؛ {student_name} (FN: {fn}) کے لیے ضرور آئیں۔' },
    { id: 'ptm_thanks', title: 'PTM Follow-up', body: 'PTM میں شرکت کا شکریہ۔ {student_name} کی تعلیمی بہتری کے لیے رابطے میں رہیں۔' }
  ],
  fee: [
    { id: 'fee_soft', title: 'Soft Reminder', body: 'محترم والدین! {student_name} ({class_name} | FN: {fn}) کے بل {bill_no} کی فیس {balance} {due_date} تک ادا کریں۔' },
    { id: 'fee_empathetic', title: 'Empathetic / Flexible', body: 'محترم والدین! بقایا {balance} ({due_date}) درکار ہے؛ مجبوری کی صورت میں آفس سے رابطہ کریں۔' },
    { id: 'fee_firm', title: 'Overdue Notice', body: 'فوری نوٹس: {student_name} (FN: {fn}) کے بل {bill_no} پر بقایا {balance} باقی ہے۔' },
    { id: 'fee_partial', title: 'Partial Paid', body: 'جزوی ادائیگی {paid} موصول ہوئی؛ {student_name} کا بقایا {balance} جلد جمع کروائیں۔' },
    { id: 'fee_paid', title: 'Full Receipt', body: 'فیس {paid} مکمل وصول ہو گئی ({student_name} | رسید: {bill_no})۔ شکریہ۔' }
  ]
};

window.tlzGetSmsTemplates = function () {
  try {
    var raw = localStorage.getItem('tlz_sms_templates_v1');
    var parsed = raw ? JSON.parse(raw) : null;
    return Object.assign({}, window.TLZ_DEFAULT_SMS_TEMPLATES, parsed || {});
  } catch (_) {
    return Object.assign({}, window.TLZ_DEFAULT_SMS_TEMPLATES);
  }
};

window.tlzApplySmsPlaceholders = function (tpl, data) {
  var d = data || {};
  return String(tpl || '')
    .replace(/\{student_name\}/g, d.student_name || '-')
    .replace(/\{class_name\}/g, d.class_name || '-')
    .replace(/\{fn\}/g, d.fn || '-')
    .replace(/\{bill_no\}/g, d.bill_no || '-')
    .replace(/\{due_date\}/g, d.due_date || '-')
    .replace(/\{paid\}/g, d.paid || 'PKR 0')
    .replace(/\{balance\}/g, d.balance || 'PKR 0');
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
              '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:4px;"><span>' + escapeHtml(clsLabel) + '</span><span style="color:' + barColor + ';">' + cnt + '</span></div>' +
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
        escapeHtml(ov.error || 'Please run the Admission SQL schema in Supabase first.') +
        '</div>';
      return;
    }

    const { sessions = [], seats = [], families = [], students = [], applications = [], tests = [], interviews = [], feeRecords = [] } = ov;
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
      .map((f) => '<option value="' + escapeHtml(f.id) + '">' + escapeHtml(f.family_number) + ' — ' + escapeHtml(f.household_head_name) + ' (' + escapeHtml(f.primary_contact) + ')</option>')
      .join('');

    const waInfo = appState.admWaStudent || {
      student_name: students[0]?.full_name || applications[0]?.student_full_name || 'Sample Student',
      student_urdu_name: students[0]?.urdu_name || applications[0]?.student_urdu_name || '',
      class_name: students[0]?.class_name || applications[0]?.applying_class || 'Play Group',
      section_name: students[0]?.section_name || applications[0]?.applying_section || 'Butterfly',
      dob: students[0]?.dob || applications[0]?.dob || new Date().toISOString().slice(0, 10),
      doa: students[0]?.admission_date || new Date().toISOString().slice(0, 10),
      phone: applications[0]?.father_whatsapp || applications[0]?.father_mobile || ''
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
          'Student: <span id="challanStName">' + escapeHtml(waInfo.student_name) + '</span> | Class: <span id="challanStClass">' + escapeHtml(waInfo.class_name + ' - ' + waInfo.section_name) + '</span><br>' +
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
          '<input id="waEditName" value="' + escapeHtml(waInfo.student_name || '') + '" placeholder="Student Name" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditUrdu" value="' + escapeHtml(waInfo.student_urdu_name || '') + '" placeholder="Urdu Name" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditClass" value="' + escapeHtml(waInfo.class_name || '') + '" placeholder="Class" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditSection" value="' + escapeHtml(waInfo.section_name || '') + '" placeholder="Section" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditDob" type="date" value="' + escapeHtml(String(waInfo.dob || '').slice(0, 10)) + '" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditDoa" type="date" value="' + escapeHtml(String(waInfo.doa || '').slice(0, 10)) + '" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
          '<input id="waEditPhone" value="' + escapeHtml(waInfo.phone || '') + '" placeholder="03XXXXXXXXX" style="padding:6px;border:1px solid #86efac;border-radius:6px;font-size:12px;" />' +
        '</div>' +
        '<textarea id="admWaMessageText" rows="8" style="width:100%;padding:8px;border:1px solid #86efac;border-radius:6px;font-size:12px;background:#fff;">' + escapeHtml(waMsgPreview) + '</textarea>' +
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
            '<td>' + escapeHtml(a.application_no) + '</td>' +
            '<td><strong>' + escapeHtml(a.student_full_name) + '</strong> ' + (a.student_urdu_name ? '(' + escapeHtml(a.student_urdu_name) + ')' : '') + '</td>' +
            '<td>' + escapeHtml(fnCode) + '</td>' +
            '<td>' + escapeHtml(a.applying_class + ' - ' + a.applying_section) + '</td>' +
            '<td>' + escapeHtml(a.status) + '</td>' +
            '<td>' +
              (a.status !== 'Admission Confirmed'
                ? '<button type="button" class="adm-confirm-btn" data-appid="' + escapeHtml(a.id) + '" data-cls="' + escapeHtml(a.applying_class) + '" data-sec="' + escapeHtml(a.applying_section) + '" style="background:#1d4ed8;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Confirm Admission</button>'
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
              '<label style="font-size:12px;">Session *<select name="session_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.session_code) + '</option>').join('') + '</select></label>' +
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
              '<select id="admClassSelect" name="applying_class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
              '<select id="admSectionSelect" name="applying_section" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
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
        (sessions.map((s) => '<tr><td><strong>' + escapeHtml(s.session_code) + '</strong></td><td>' + formatToDDMMYYYY(s.opening_date) + '</td><td>' + formatToDDMMYYYY(s.closing_date) + '</td><td>' + (s.is_current ? 'Yes' : 'No') + '</td></tr>').join('') || '<tr><td colspan="4">No sessions found.</td></tr>') +
        '</tbody></table>' +
        '<h4>Class Seat Capacity</h4><table><thead><tr><th>Class</th><th>Section</th><th>Total Seats</th></tr></thead><tbody>' +
        (seats.map((sc) => '<tr><td>' + escapeHtml(sc.class_name) + '</td><td>' + escapeHtml(sc.section_name) + '</td><td>' + escapeHtml(sc.total_seats) + '</td></tr>').join('') || '<tr><td colspan="3">No seat capacity rows found.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'family_profile') {
      const targetFn = String(appState.admFnSearch || 'FN-001').trim().toUpperCase();
      const famObj = families.find((f) => String(f.family_number || '').toUpperCase() === targetFn) || families[0] || null;
      const linkedStudents = famObj ? students.filter((st) => st.family_id === famObj.id) : [];

      bodyHtml =
        '<div style="display:flex;gap:8px;margin-bottom:14px;"><input id="fnProfileInput" value="' + escapeHtml(targetFn) + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" /><button type="button" id="fnProfileSearchBtn" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Search FN</button></div>' +
        (famObj ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;"><strong>' + escapeHtml(famObj.family_number) + ' — ' + escapeHtml(famObj.household_head_name) + '</strong><br><small>WhatsApp: ' + escapeHtml(famObj.whatsapp_number) + ' | Address: ' + escapeHtml(famObj.household_address) + '</small></div>' : '') +
        '<table><thead><tr><th>Student ID</th><th>Student Name</th><th>Class</th><th>DOB</th><th>DOA</th></tr></thead><tbody>' +
        (linkedStudents.map((st) => '<tr><td><strong>' + escapeHtml(st.student_code) + '</strong></td><td><strong>' + escapeHtml(st.full_name) + '</strong> ' + (st.urdu_name ? '(' + escapeHtml(st.urdu_name) + ')' : '') + '</td><td>' + escapeHtml(st.class_name + ' - ' + st.section_name) + '</td><td>' + formatToDDMMYYYY(st.dob) + '</td><td>' + formatToDDMMYYYY(st.admission_date) + '</td></tr>').join('') || '<tr><td colspan="5">No students linked to this FN.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'test_interview') {
      bodyHtml =
        '<table><thead><tr><th>Application ID</th><th>Test Score / Status</th><th>Interview Remarks</th></tr></thead><tbody>' +
        (tests.map((t) => {
          const iv = intByAppId[t.application_id] || {};
          return '<tr><td>' + escapeHtml(t.application_id) + '</td><td>' + escapeHtml((t.marks_obtained ?? '-') + ' / ' + (t.total_marks ?? '-') + ' (' + (t.status || '-') + ')') + '</td><td>' + escapeHtml(iv.remarks || '-') + '</td></tr>';
        }).join('') || '<tr><td colspan="3">No test or interview records yet.</td></tr>') +
        '</tbody></table>';
    } else {
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h4 style="margin:0;">Admitted Students & ID / Report Print</h4><button type="button" id="admPrintIdBtn" style="background:#1d4ed8;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print List / IDs</button></div>' +
        '<div id="admPrintableArea"><table><thead><tr><th>ID</th><th>Student Name</th><th>Class</th><th>DOB</th><th>DOA</th></tr></thead><tbody>' +
        (students.map((st) => '<tr><td><strong>' + escapeHtml(st.student_code) + '</strong></td><td><strong>' + escapeHtml(st.full_name) + '</strong> ' + (st.urdu_name ? '(' + escapeHtml(st.urdu_name) + ')' : '') + '</td><td>' + escapeHtml(st.class_name + ' - ' + st.section_name) + '</td><td>' + formatToDDMMYYYY(st.dob) + '</td><td>' + formatToDDMMYYYY(st.admission_date) + '</td></tr>').join('') || '<tr><td colspan="5">No admitted students yet.</td></tr>') +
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
  // 4. FEE COLLECTION MODULE (with Student Fee Ledger & History)
  // ==========================================================================
  if (key === 'fee_collection') {
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'dashboard';
    appState.feeSelectedStudentId = appState.feeSelectedStudentId || '';
    appState.feeLedgerStudentId = appState.feeLedgerStudentId || '';

    const FEE_TABS = [
      ['dashboard', '0-Dashboard'],
      ['generate', '1-Challan Generate'],
      ['pay_print', '2-Pay & Print Challan'],
      ['class_print', '3-Class / Section Print Challan'],
      ['student_print', '4-Student Wise Print Challan'],
      ['family_print', '5-Family Wise Print Challan'],
      ['student_pay', '6-Student Wise Payment'],
      ['family_pay', '7-Family Wise Payment'],
      ['def_total', '8-Defaulter Total'],
      ['def_month', '9-Defaulter Month Wise'],
      ['def_family', '10-Defaulter Family Wise'],
      ['reports', '11-Collection Reports'],
      ['whatsapp', '12-WhatsApp Reminder & Receipt'],
      ['student_ledger', '13-Student Fee Ledger & History']
    ];

    const todayIso = new Date().toISOString().slice(0, 10);

    const fmtDmy = (val) => {
      if (!val) return todayIso.split('-').reverse().join('-');
      const s = String(val).slice(0, 10);
      const p = s.split('-');
      return p.length === 3 ? (p[0].length === 4 ? p[2] + '-' + p[1] + '-' + p[0] : s) : s;
    };

    const computeFeeStatus = (net, paid) => {
      const n = Number(net || 0);
      const p = Number(paid || 0);
      const bal = Math.max(0, n - p);
      if (n > 0 && bal === 0) return { balance: 0, status: 'Paid' };
      if (p > 0 && bal > 0) return { balance: bal, status: 'Partial' };
      return { balance: bal, status: n === 0 ? 'Draft' : 'Unpaid' };
    };

    const res = await fetch('/api/fee/overview', {
      headers: { 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole }
    });
    const ov = await res.json();
    if (!res.ok || !ov.ok) {
      container.innerHTML = '<div class="card error-box"><strong>Fee Module Notice:</strong> ' + escapeHtml(ov.error || 'Error loading fee data') + '</div>';
      return;
    }

    const pkrLocal = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');
    const { students = [], families = [], bills = [], payments = [] } = ov;
    const safePayments = Array.isArray(payments) ? payments : [];
    const studentById = Object.fromEntries(students.map((s) => [s.id, s]));
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    if (!appState.feeSelectedStudentId && students.length) appState.feeSelectedStudentId = students[0].id;
    if (!appState.feeLedgerStudentId && students.length) appState.feeLedgerStudentId = students[0].id;

    const safeBills = (bills || []).map((b) => {
      const net = Number(b.net_payable ?? b.net_amount ?? b.total_amount ?? 0);
      const paidDirect = Number(b.paid_amount ?? b.amount_paid ?? 0);
      const paidFromPayments = safePayments
        .filter((p) => p.bill_id === b.id && p.status !== 'Cancelled')
        .reduce((s, p) => s + Number(p.amount_received ?? p.amount_paid ?? p.amount ?? 0), 0);
      const paid = Math.max(paidDirect, paidFromPayments);
      const st = computeFeeStatus(net, paid);
      return { ...b, _net: net, _paid: paid, _balance: st.balance, _status: st.status };
    });

    const displayDate = fmtDmy(todayIso);

    window.__TLZ_RECEIPT_CTX = {
      bills: safeBills,
      payments: safePayments,
      students: studentById,
      families: familyById,
      todayIso: todayIso,
      displayDate: displayDate,
      feeRole: appState.feeRole
    };

    const totalExpected = safeBills.reduce((s, b) => s + b._net, 0);
    const totalCollected = safeBills.reduce((s, b) => s + b._paid, 0);
    const totalOutstanding = safeBills.reduce((s, b) => s + b._balance, 0);

    const studentOpts = students
      .map((s) => '<option value="' + escapeHtml(s.id) + '"' + (appState.feeSelectedStudentId === s.id ? ' selected' : '') + '>' + escapeHtml(s.full_name) + ' (' + escapeHtml(s.class_name || '') + ')</option>')
      .join('');

    const buildStudentLedgerHtml = (targetStudentId) => {
      const stObj = studentById[targetStudentId] || students[0] || null;
      if (!stObj) {
        return '<div style="padding:12px;color:#64748b;">No students found.</div>';
      }
      const famObj = familyById[stObj.family_id] || {};
      const stBills = safeBills.filter((b) => String(b.student_id) === String(stObj.id));
      const stPays = safePayments.filter(
        (p) => String(p.student_id) === String(stObj.id) && p.status !== 'Cancelled'
      );

      const entries = [];
      stBills.forEach((b) => {
        entries.push({
          date: String(b.created_at || b.due_date || todayIso).slice(0, 10),
          ref: b.bill_no || '-',
          type: 'Bill Generated (' + (b.billing_month || '') + ')',
          debit: b._net,
          credit: 0
        });
      });
      stPays.forEach((p) => {
        entries.push({
          date: String(p.payment_date || p.created_at || todayIso).slice(0, 10),
          ref: p.receipt_no || '-',
          type: 'Payment Received (' + (p.payment_method || 'Cash') + ')',
          debit: 0,
          credit: Number(p.amount_received != null ? p.amount_received : p.amount_paid || 0)
        });
      });
      entries.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

      let running = 0;
      const totalDues = entries.reduce((s, e) => s + e.debit, 0);
      const totalCredit = entries.reduce((s, e) => s + e.credit, 0);
      const outstandingBalance = Math.max(0, totalDues - totalCredit);
      const isSettled = outstandingBalance === 0;

      const rowsHtml = entries.length
        ? entries
            .map((e) => {
              running += e.debit - e.credit;
              const balColor = running <= 0 ? '#0d9488' : '#0f172a';
              return (
                '<tr>' +
                  '<td>' + fmtDmy(e.date) + '</td>' +
                  '<td><strong>' + escapeHtml(e.ref) + '</strong></td>' +
                  '<td>' + escapeHtml(e.type) + '</td>' +
                  '<td>' + (e.debit > 0 ? pkrLocal(e.debit) : '-') + '</td>' +
                  '<td style="color:#059669;font-weight:600;">' + (e.credit > 0 ? pkrLocal(e.credit) : '-') + '</td>' +
                  '<td style="color:' + balColor + ';font-weight:700;">' + pkrLocal(running) + '</td>' +
                '</tr>'
              );
            })
            .join('')
        : '<tr><td colspan="6" style="padding:12px;text-align:center;color:#64748b;">No fee history found for this student.</td></tr>';

      const ledgerSelectOpts = students
        .map(
          (s) =>
            '<option value="' + escapeHtml(s.id) + '"' + (String(s.id) === String(stObj.id) ? ' selected' : '') + '>' +
            escapeHtml(s.full_name) + ' (' + escapeHtml(s.class_name || '') + ')</option>'
        )
        .join('');

      return (
        '<div id="feeLedgerPrintableArea" style="margin-top:12px;">' +
          '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">' +
            '<label style="font-size:13px;font-weight:600;">Select Student: <select id="ledgerStudentSelect" class="input" style="width:auto;display:inline-block;margin-left:6px;">' + ledgerSelectOpts + '</select></label>' +
            '<button type="button" onclick="window.tlzPrintStudentLedger()" style="padding:7px 14px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Print Fee Ledger</button>' +
          '</div>' +
          '<div class="tlz-ledger-sheet">' +
            '<div class="tlz-ledger-banner"><h3>THE LEARNING ZONE SYSTEM OF EDUCATION</h3><p>Adda 143 Murad, Hasilpur</p></div>' +
            '<div class="tlz-ledger-body">' +
              '<div class="tlz-ledger-pill-wrap"><div class="tlz-ledger-pill">STUDENT FEE LEDGER &amp; FEE HISTORY</div></div>' +
              '<div class="tlz-ledger-meta">' +
                '<div><strong>Student:</strong> ' + escapeHtml(stObj.full_name || '-') + '</div>' +
                '<div><strong>Class:</strong> ' + escapeHtml(stObj.class_name || '-') + (stObj.section_name ? ' - ' + escapeHtml(stObj.section_name) : '') + '</div>' +
                '<div><span class="tlz-ledger-fn-badge">FN</span><strong>' + escapeHtml(famObj.family_number || stObj.family_number || '-') + '</strong></div>' +
              '</div>' +
              '<div class="tlz-ledger-cards">' +
                '<div class="tlz-ledger-card dues"><div class="tlz-ledger-card-label">TOTAL DUES</div><div class="tlz-ledger-card-val">' + pkrLocal(totalDues) + '</div></div>' +
                '<div class="tlz-ledger-card paid"><div class="tlz-ledger-card-label">TOTAL PAID</div><div class="tlz-ledger-card-val">' + pkrLocal(totalCredit) + '</div></div>' +
                '<div class="tlz-ledger-card balance"><div class="tlz-ledger-card-label">OUTSTANDING BALANCE</div><div class="tlz-ledger-card-val">' + pkrLocal(outstandingBalance) + '</div>' + (isSettled ? '<div class="tlz-settled-pill">SETTLED</div>' : '') + '</div>' +
              '</div>' +
              '<table class="tlz-ledger-table"><thead><tr><th>Date</th><th>Ref #</th><th>Description</th><th>Billed (Debit)</th><th>Paid (Credit)</th><th>Balance</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
              '<div class="tlz-ledger-footer-bars"><span></span><span></span><span></span></div>' +
              '<div class="tlz-ledger-sign-row"><div><strong>Date:</strong> <span class="tlz-ledger-sign-line">' + displayDate + '</span></div><div class="tlz-ledger-sign-line">Principal</div></div>' +
              '<div class="tlz-ledger-bottom-tag">The Learning Zone System of Education — Student Ledger</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    };

    const feeBody =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">' +
        '<div style="background:#1e3a8a;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">EXPECTED FEE</div><div style="font-size:22px;font-weight:800;">' + pkrLocal(totalExpected) + '</div></div>' +
        '<div style="background:#047857;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">COLLECTED FEE</div><div style="font-size:22px;font-weight:800;">' + pkrLocal(totalCollected) + '</div></div>' +
        '<div style="background:#b91c1c;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">OUTSTANDING DUES</div><div style="font-size:22px;font-weight:800;">' + pkrLocal(totalOutstanding) + '</div></div>' +
      '</div>' +
      '<form id="collectFeeForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px;">' +
        '<div style="grid-column:1/-1;"><h4 style="margin:0;">Quick Fee Collection</h4></div>' +
        '<select name="student_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select>' +
        '<input type="date" name="payment_date" value="' + todayIso + '" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input type="number" name="amount_received" placeholder="Amount Received (PKR) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<select name="payment_method" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="JazzCash">JazzCash</option></select>' +
        '<button type="submit" style="background:#059669;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:700;cursor:pointer;">Save Payment & Receipt</button>' +
      '</form>' +
      '<h4>Recent Fee Bills</h4>' +
      '<table><thead><tr><th>Bill No</th><th>Month</th><th>Student</th><th>FN</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
      (safeBills.slice(0, 30).map((b) => {
        const st = studentById[b.student_id] || {};
        const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
        return '<tr><td><strong>' + escapeHtml(b.bill_no) + '</strong></td><td>' + escapeHtml(b.billing_month) + '</td><td>' + escapeHtml(st.full_name || '-') + '</td><td>' + escapeHtml(fn) + '</td><td>' + pkrLocal(b._net) + '</td><td style="color:#059669;">' + pkrLocal(b._paid) + '</td><td style="color:#dc2626;">' + pkrLocal(b._balance) + '</td><td>' + escapeHtml(b._status) + '</td></tr>';
      }).join('') || '<tr><td colspan="8">No bills found.</td></tr>') +
      '</tbody></table>';

    const reportsPanelHtml =
      '<div id="feePrintableArea" style="margin-top:14px;border:1px solid #cbd5e1;border-radius:8px;padding:14px;background:#fff;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
          '<strong>Collection Reports (' + displayDate + ')</strong>' +
          '<div class="no-print" style="display:flex;gap:8px;">' +
            '<button type="button" class="no-print" onclick="window.tlzExportReportsCsv()" style="padding:6px 12px;border:none;border-radius:6px;background:#0f172a;color:#fff;font-weight:600;cursor:pointer;">Export CSV</button>' +
            '<button type="button" class="no-print" onclick="window.tlzPrintCollectionReport()" style="padding:6px 12px;border:none;border-radius:6px;background:#059669;color:#fff;font-weight:600;cursor:pointer;">Print Report</button>' +
          '</div>' +
        '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="background:#f1f5f9;text-align:left;"><th style="padding:8px;">Receipt</th><th style="padding:8px;">Date</th><th style="padding:8px;">Student</th><th style="padding:8px;">Method</th><th style="padding:8px;">Amount</th><th class="no-print" style="padding:8px;">Print</th></tr></thead>' +
          '<tbody>' +
            (safePayments.slice(0, 40).map(function (p) {
              var st = studentById[p.student_id] || {};
              var amt = Number(p.amount_received != null ? p.amount_received : (p.amount_paid || 0));
              var pDate = fmtDmy(p.payment_date);
              return '<tr>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;"><strong>' + escapeHtml(p.receipt_no || '-') + '</strong></td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(pDate || '-') + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(st.full_name || p.student_id || '-') + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(p.payment_method || 'Cash') + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#059669;font-weight:600;">' + pkrLocal(amt) + '</td>' +
                '<td class="no-print" style="padding:8px;border-bottom:1px solid #e2e8f0;"><button type="button" onclick="window.tlzOpenReceipt(\\'' + escapeHtml(String(p.id || '')) + '\\')" style="padding:4px 9px;border:1px solid #0f172a;background:#fff;border-radius:5px;cursor:pointer;">Receipt</button></td>' +
              '</tr>';
            }).join('') || '<tr><td colspan="6" style="padding:10px;">No payments recorded yet.</td></tr>') +
          '</tbody>' +
        '</table>' +
      '</div>';

    const studentPayPanelHtml =
      '<div style="margin-top:14px;border:1px solid #cbd5e1;border-radius:8px;padding:14px;background:#fff;">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<select id="spStudentSelect" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;min-width:210px;">' + studentOpts + '</select>' +
          '<input id="spBillNo" type="text" placeholder="Bill No (e.g. BILL-202612-LZ1001)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;min-width:210px;" />' +
          '<input id="spAmount" type="number" min="1" placeholder="Amount (PKR)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;width:140px;" />' +
          '<select id="spMethod" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="JazzCash">JazzCash</option></select>' +
          '<button type="button" onclick="window.tlzSubmitStudentPay()" style="padding:8px 14px;border:none;border-radius:6px;background:#059669;color:#fff;font-weight:700;cursor:pointer;">Post & Print Receipt</button>' +
        '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="background:#f1f5f9;text-align:left;"><th style="padding:8px;">Bill No</th><th style="padding:8px;">Student</th><th style="padding:8px;">Net</th><th style="padding:8px;">Paid</th><th style="padding:8px;">Balance</th><th style="padding:8px;">Action</th></tr></thead>' +
          '<tbody>' +
            (safeBills.map(function (b) {
              var st = studentById[b.student_id] || {};
              return '<tr>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;"><strong>' + escapeHtml(b.bill_no) + '</strong></td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(st.full_name || '-') + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;">' + pkrLocal(b._net) + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#059669;">' + pkrLocal(b._paid) + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#dc2626;">' + pkrLocal(b._balance) + '</td>' +
                '<td style="padding:8px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">' +
                  '<button type="button" onclick="window.tlzQuickFillBill(\\'' + escapeHtml(String(b.student_id || '')) + '\\',\\'' + escapeHtml(String(b.bill_no || '')) + '\\',' + b._balance + ')" style="padding:4px 9px;border:1px solid #059669;background:#ecfdf5;color:#065f46;border-radius:5px;cursor:pointer;margin-right:6px;">Pay Balance</button>' +
                  '<button type="button" onclick="window.tlzPrintBillReceipt(\\'' + escapeHtml(String(b.id || '')) + '\\',\\'' + escapeHtml(String(b.bill_no || '')) + '\\',\\'' + escapeHtml(String(b.student_id || '')) + '\\')" style="padding:4px 9px;border:1px solid #1e3a8a;background:#eff6ff;color:#1e3a8a;border-radius:5px;font-weight:600;cursor:pointer;">Print Receipt</button>' +
                '</td>' +
              '</tr>';
            }).join('') || '<tr><td colspan="6" style="padding:10px;">No bills found.</td></tr>') +
          '</tbody>' +
        '</table>' +
      '</div>';

    const receiptPrintModalHtml =
      '<div id="tlz-receipt-modal" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,.62);z-index:9999;align-items:center;justify-content:center;padding:16px;">' +
        '<div id="tlz-receipt-sheet" style="width:100%;max-width:600px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #cbd5e1;border-top:6px solid #1e3a8a;border-bottom:4px solid #0f766e;box-shadow:0 20px 45px rgba(15,23,42,.28);font-family:system-ui,-apple-system,sans-serif;">' +
          '<div style="background:linear-gradient(90deg,#1e3a8a 0%,#0f766e 100%);color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;">' +
            '<div>' +
              '<div style="font-size:17px;font-weight:800;letter-spacing:.3px;">The Learning Zone System of Education</div>' +
              '<div style="font-size:12px;color:#e2e8f0;margin-top:2px;">Adda 143 Murad, Hasilpur &bull; Official Fee Payment Receipt</div>' +
            '</div>' +
            '<div style="text-align:right;background:rgba(255,255,255,.14);padding:7px 11px;border-radius:8px;font-size:11.5px;line-height:1.45;">' +
              '<div><strong>Receipt:</strong> <span id="rcptNo">-</span></div>' +
              '<div><strong>Date:</strong> <span id="rcptDate">' + displayDate + '</span></div>' +
            '</div>' +
          '</div>' +
          '<div style="padding:18px 20px;">' +
            '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:11px 14px;margin-bottom:14px;font-size:13px;">' +
              '<div><span style="color:#64748b;">Student:</span> <strong id="rcptStudent">-</strong></div>' +
              '<div><span style="color:#64748b;">Family No (FN):</span> <strong id="rcptFn">-</strong></div>' +
              '<div><span style="color:#64748b;">Bill No:</span> <strong id="rcptBill">-</strong></div>' +
              '<div><span style="color:#64748b;">Payment Mode:</span> <strong id="rcptMethod">Cash</strong></div>' +
            '</div>' +
            '<table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px;">' +
              '<thead><tr style="background:#eef2ff;color:#1e3a8a;"><th style="padding:8px 10px;border:1px solid #cbd5e1;text-align:left;">Fee Summary</th><th style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;width:160px;">Amount</th></tr></thead>' +
              '<tbody>' +
                '<tr><td style="padding:8px 10px;border:1px solid #cbd5e1;">Net Fee Payable</td><td id="rcptNet" style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-weight:600;">PKR 0</td></tr>' +
                '<tr style="background:#f0fdf4;"><td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#065f46;">Amount Received</td><td id="rcptPaid" style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;color:#059669;font-weight:800;">PKR 0</td></tr>' +
                '<tr><td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;">Remaining Balance</td><td id="rcptBal" style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;color:#b91c1c;font-weight:800;">PKR 0</td></tr>' +
              '</tbody>' +
            '</table>' +
            '<div id="rcptNote" dir="rtl" style="font-size:12.5px;color:#1e293b;background:#f8fafc;border-right:4px solid #0f766e;padding:9px 12px;border-radius:6px;margin-bottom:16px;white-space:pre-line;">والدین/سرپرست: فیس کی وصولی موصول ہو گئی ہے۔ بقایا رقم مقررہ تاریخ تک ادا فرما دیں، شکریہ۔</div>' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-top:6px;margin-bottom:14px;font-size:12px;color:#475569;">' +
              '<div>System Generated Official Receipt &bull; Valid with Stamp</div>' +
              '<div style="min-width:165px;text-align:center;border-top:1.5px solid #334155;padding-top:4px;font-weight:700;color:#0f172a;">Accountant / Principal</div>' +
            '</div>' +
            '<div class="no-print" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;border-top:1px solid #e2e8f0;padding-top:12px;">' +
              '<button type="button" onclick="window.tlzCopyWhatsAppReceipt()" style="padding:8px 13px;border:1px solid #16a34a;background:#f0fdf4;color:#15803d;border-radius:7px;font-weight:700;cursor:pointer;">Copy WhatsApp</button>' +
              '<button type="button" onclick="window.print()" style="padding:8px 15px;border:none;background:#1e3a8a;color:#fff;border-radius:7px;font-weight:700;cursor:pointer;">Print Receipt</button>' +
              '<button type="button" onclick="document.getElementById(\\'tlz-receipt-modal\\').style.display=\\'none\\'" style="padding:8px 13px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:7px;font-weight:600;cursor:pointer;">Close</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const activeFeeTab = appState.feeTab || 'dashboard';
    const feeTabsHtml = FEE_TABS.map(([id, label]) => {
      const isAct = activeFeeTab === id;
      return (
        '<button type="button" data-feetab="' + id + '" ' +
        'style="padding:7px 11px;border-radius:6px;border:1px solid ' + (isAct ? '#1d4ed8' : '#cbd5e1') + ';' +
        'background:' + (isAct ? '#1d4ed8' : '#f8fafc') + ';color:' + (isAct ? '#fff' : '#0f172a') + ';' +
        'font-size:12px;font-weight:600;cursor:pointer;">' + label + '</button>'
      );
    }).join('');

    container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<h2 style="margin:0;">4. Fee Management Module</h2>' +
          '<span id="feeActiveTabLabel" style="font-size:12px;color:#475569;">Date: ' + displayDate + ' | Active: ' + activeFeeTab + '</span>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' + feeTabsHtml + '</div>' +
        '<div id="feeActionMsg" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#059669;"></div>' +
        '<div id="feeTabPanel"></div>' +
        '<div id="feeBodyWrap">' + feeBody + '</div>' +
        receiptPrintModalHtml +
      '</div>';

    const renderFeeSubPanel = (tabKey) => {
      const panel = container.querySelector('#feeTabPanel');
      if (!panel) return;
      const feeBodyWrap = container.querySelector('#feeBodyWrap');
      if (feeBodyWrap) {
        feeBodyWrap.style.display = tabKey === 'dashboard' ? '' : 'none';
      }
      const titles = {
        dashboard: '0-Dashboard — Expected / Collected / Outstanding Overview',
        generate:
          '<div style="display:grid;gap:10px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
              '<strong>1-Challan Generate — The Learning Zone System Of Education</strong>' +
              '<span style="font-size:12px;color:#475569;">Issue Date: ' + displayDate + '</span>' +
            '</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
              '<label style="font-size:12px;">Month <input id="chgMonth" value="2026-12" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;width:105px;" /></label>' +
              '<label style="font-size:12px;">Due Date <input id="chgDue" value="10-12-2026" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;width:115px;" /></label>' +
              '<label style="font-size:12px;">Class <input id="chgClass" value="All" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;width:105px;" /></label>' +
              '<label style="font-size:12px;">Section <input id="chgSection" value="All" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;width:105px;" /></label>' +
              '<label style="font-size:12px;"><input type="checkbox" id="chgFirst" /> First Time Payable</label>' +
              '<label style="font-size:12px;"><input type="checkbox" id="chgArrears" /> Generate Arrears</label>' +
              '<button type="button" id="chgRunBtn" style="padding:7px 14px;background:#1d4ed8;color:#fff;border:none;border-radius:6px;font-weight:600;cursor:pointer;">Generate Challan</button>' +
            '</div>' +
            '<div id="chgStatusMsg" style="font-size:12px;font-weight:600;color:#0f766e;"></div>' +
          '</div>',
        pay_print:
          '<div style="display:grid;gap:12px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
              '<strong class="no-print">2-Pay &amp; Print Challan — Start-of-Month Student Fee Slip</strong>' +
              '<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
                '<select id="slipStudentSelect" class="input" style="width:auto;padding:6px 10px;">' +
                  students.map(function (s) {
                    return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.full_name) + ' (' + escapeHtml(s.class_name || '') + ')</option>';
                  }).join('') +
                '</select>' +
                '<button type="button" onclick="window.tlzPrintStartMonthSlip()" style="padding:7px 14px;border:none;border-radius:7px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print Start-of-Month Slip</button>' +
                '<button type="button" onclick="window.tlzPrintParentOnlySlip()" style="padding:7px 14px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Print Parent Copy Only</button>' +
              '</div>' +
            '</div>' +
            '<div id="startMonthSlipWrap">' + window.tlzBuildStartMonthSlip(students[0] ? students[0].id : '') + '</div>' +
          '</div>',
        class_print: (function () {
          var defaultClasses = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
          var defaultSections = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];
          var classes = [...new Set(defaultClasses.concat(students.map(function (s) { return (s.class_name || '').trim(); }).filter(Boolean)))];
          var sections = [...new Set(defaultSections.concat(students.map(function (s) { return (s.section_name || '').trim(); }).filter(Boolean)))];

          var clsOpts = '<option value="ALL">All Classes</option>' + classes.map(function (c) {
            return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>';
          }).join('');
          var secOpts = '<option value="ALL">All Sections</option>' + sections.map(function (sc) {
            return '<option value="' + escapeHtml(sc) + '">' + escapeHtml(sc) + '</option>';
          }).join('');

          return (
            '<div style="display:grid;gap:12px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
                '<strong class="no-print">3-Class / Section Print — Batch Challan Print</strong>' +
                '<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
                  '<select id="classPrintClassSelect" class="input" style="width:auto;padding:6px 10px;">' + clsOpts + '</select>' +
                  '<select id="classPrintSectionSelect" class="input" style="width:auto;padding:6px 10px;">' + secOpts + '</select>' +
                  '<button type="button" onclick="window.tlzPrintBatchClassSlips()" style="padding:7px 12px;border:none;border-radius:7px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print Batch</button>' +
                  '<button type="button" onclick="window.tlzPrintBatchClassSlips(&quot;parent&quot;)" style="padding:7px 12px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Parent Copy</button>' +
                  '<button type="button" onclick="window.tlzPrintBatchClassSlips(&quot;school&quot;)" style="padding:7px 12px;border:none;border-radius:7px;background:#b45309;color:#fff;font-weight:700;cursor:pointer;">School Copy</button>' +
                '</div>' +
              '</div>' +
              '<div id="classBatchSlipWrap">' + window.tlzBuildStartMonthSlip(students[0] ? students[0].id : '') + '</div>' +
            '</div>'
          );
        })(),
        student_print: (function () {
          var opts = students.map(function (s) {
            var meta = (s.class_name || '') + (s.section_name ? ' - ' + s.section_name : '');
            return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.full_name) + (meta ? ' (' + escapeHtml(meta) + ')' : '') + '</option>';
          }).join('');
          return (
            '<div style="display:grid;gap:12px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
                '<strong class="no-print">4-Student Wise Print — Single Student Challan &amp; History</strong>' +
                '<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
                  '<input id="stuPrintSearchInput" type="text" placeholder="Search student / class / FN..." class="input" style="width:190px;padding:6px 10px;" />' +
                  '<button type="button" onclick="window.tlzFilterStudentPrintList()" style="padding:7px 12px;border:none;border-radius:7px;background:#334155;color:#fff;font-weight:700;cursor:pointer;">Search</button>' +
                  '<select id="stuPrintSelect" class="input" style="width:auto;padding:6px 10px;">' + opts + '</select>' +
                  '<button type="button" onclick="window.tlzPrintSingleStudentSlip()" style="padding:7px 12px;border:none;border-radius:7px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print Slip</button>' +
                  '<button type="button" onclick="window.tlzPrintSingleStudentSlip(&quot;parent&quot;)" style="padding:7px 12px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Parent Copy</button>' +
                  '<button type="button" onclick="window.tlzPrintSingleStudentSlip(&quot;school&quot;)" style="padding:7px 12px;border:none;border-radius:7px;background:#b45309;color:#fff;font-weight:700;cursor:pointer;">School Copy</button>' +
                '</div>' +
              '</div>' +
              '<div id="studentSingleSlipWrap">' + window.tlzBuildStartMonthSlip(students[0] ? students[0].id : '') + '</div>' +
            '</div>'
          );
        })(),
        family_print: (function () {
          var fnList = [...new Set(families.map(function (f) { return f.family_number; }).filter(Boolean))];
          if (!fnList.length) {
            fnList = [...new Set(students.map(function (s) { return s.family_number || s.family_code; }).filter(Boolean))];
          }
          var opts = fnList.map(function (fn) {
            return '<option value="' + escapeHtml(fn) + '">' + escapeHtml(fn) + '</option>';
          }).join('');
          return (
            '<div style="display:grid;gap:12px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
                '<strong class="no-print">5-Family Wise Print — Combined Sibling (FN) Challan</strong>' +
                '<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">' +
                  '<select id="famPrintSelect" class="input" style="width:auto;padding:6px 10px;">' + opts + '</select>' +
                  '<button type="button" onclick="window.tlzPrintFamilyChallan()" style="padding:7px 14px;border:none;border-radius:7px;background:#312e81;color:#fff;font-weight:700;cursor:pointer;">Print Family Challan</button>' +
                '</div>' +
              '</div>' +
              '<div id="familyChallanWrap">Select FN and click Print Family Challan.</div>' +
            '</div>'
          );
        })(),
        student_pay: '6-Student Wise Payment — Partial / Full Payment' + studentPayPanelHtml,
        family_pay: '7-Family Wise Payment — Sibling Dues Allocation',
        def_total: '8-Defaulter Total — Total Unpaid / Partial Balance',
        def_month: '9-Defaulter Month Wise — Month-wise Aging',
        def_family: '10-Defaulter Family Wise — Family (FN) Arrears',
        reports: '11-Collection Reports — Daily & Monthly Collection' + reportsPanelHtml,
     whatsapp: (function () {
  var ctx = window.__TLZ_RECEIPT_CTX || {};
  var studentsList = Array.isArray(ctx.students) ? ctx.students : Object.values(ctx.students || {});
  var famMap = ctx.families || {};
  var billsList = Array.isArray(ctx.bills) ? ctx.bills : Object.values(ctx.bills || {});
  var payList = Array.isArray(ctx.payments) ? ctx.payments : Object.values(ctx.payments || {});
  var defDate = ctx.displayDate || todayDDMMYYYY();

  var opts = studentsList.map(function (s) {
    var fam = famMap[s.family_id] || {};
    var fn = fam.family_number || s.family_number || s.family_code || '';
    var cls = [s.class_name, s.section_name].filter(Boolean).join(' - ');
    return (
      '<option value="' + escapeHtml(s.id) + '">' +
      escapeHtml(s.full_name || 'Student') +
      (cls ? ' (' + escapeHtml(cls) + ')' : '') +
      (fn ? ' [' + escapeHtml(fn) + ']' : '') +
      '</option>'
    );
  }).join('');

  var firstId = studentsList[0] ? studentsList[0].id : '';
  var firstBill = billsList.find(function (b) { return String(b.student_id) === String(firstId); }) || {};
  var firstPay = payList.find(function (p) { return String(p.student_id) === String(firstId); }) || {};

  return (
    '<div style="display:grid;gap:12px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div>' +
          '<strong>12-WhatsApp Reminder &amp; Receipt</strong>' +
          '<div style="font-size:12px;color:#64748b;">The Learning Zone System of Education — Adda 143 Murad, Hasilpur</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" id="waCopyMsgBtn" style="padding:7px 12px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:7px;font-weight:700;cursor:pointer;">Copy Message</button>' +
          '<a id="waOpenLinkBtn" href="#" target="_blank" rel="noopener" style="padding:7px 14px;background:#16a34a;color:#fff;border-radius:7px;text-decoration:none;font-weight:700;font-size:13px;">Send on WhatsApp</a>' +
          '<button type="button" onclick="window.print()" style="padding:7px 12px;border:1px solid #1e3a8a;background:#eff6ff;color:#1e3a8a;border-radius:7px;font-weight:700;cursor:pointer;">Print Slip</button>' +
        '</div>' +'<button type="button" id="waQueueDefaultersBtn" style="padding:7px 12px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:7px;font-weight:700;cursor:pointer;">Queue Defaulters</button>' +
      '<button type="button" id="waNextQueueBtn" style="padding:7px 12px;border:1px solid #1d4ed8;background:#eff6ff;color:#1d4ed8;border-radius:7px;font-weight:700;cursor:pointer;">Next in Queue</button>' +
      '<button type="button" id="waQueueAllBtn" style="padding:7px 12px;border:1px solid #475569;background:#f8fafc;color:#0f172a;border-radius:7px;font-weight:700;cursor:pointer;">Queue All</button>' +
      '</div>' +

      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:12px;">' +
        '<label style="font-size:12px;font-weight:600;">Student' +
          '<select id="waFeeStudentSel" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' + opts + '</select>' +
        '</label>' +
        '<label style="font-size:12px;font-weight:600;">Message Type' +
          '<select id="waFeeModeSel" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
            '<option value="reminder">Fee Reminder (بقایا یاد دہانی)</option>' +
            '<option value="receipt">Payment Receipt (رسیدِ ادائیگی)</option>' +
          '</select>' +
        '</label>' +
        '<label style="font-size:12px;font-weight:600;">Template Folder' +
        '<select id="waTplFolderSel" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<option value="fee">Fee</option>' +
          '<option value="general">General</option>' +
          '<option value="admission">Admission</option>' +
          '<option value="ptm">Parents Meeting</option>' +
        '</select>' +
      '</label>' +
      '<label style="font-size:12px;font-weight:600;">Saved SMS Template' +
        '<select id="waTplItemSel" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;"></select>' +
      '</label>' +
        '<label style="font-size:12px;font-weight:600;">WhatsApp Number' +
          '<input id="waFeePhoneInp" type="text" placeholder="03XXXXXXXXX" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '</label>' +
        '<label style="font-size:12px;font-weight:600;">Due / Payment Date' +
          '<input id="waFeeDateInp" type="text" value="' + escapeHtml(fmtDmy(firstPay.payment_date || firstBill.due_date || defDate)) + '" style="width:100%;margin-top:4px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '</label>' +
      '</div>' +

      '<textarea id="waFeeMessageBox" rows="10" style="width:100%;padding:10px;border:1px solid #86efac;border-radius:8px;font-size:12.5px;line-height:1.6;background:#f0fdf4;"></textarea>' +

      '<div id="feePrintableArea" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:12px;font-size:12.5px;">' +
        '<div style="display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:8px;">' +
          '<strong>Payment / Reminder Slip Preview</strong>' +
          '<span id="waSlipRefTag" style="color:#1e3a8a;font-weight:700;">' + escapeHtml(firstPay.receipt_no || firstBill.bill_no || 'SLIP') + '</span>' +
        '</div>' +
        '<div id="waSlipSummaryText">Select a student to preview slip details.</div>' +
      '</div>' +
      '<div id="waQueueBar" style="margin-top:10px;padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;display:none;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<strong id="waQueueStatus" style="font-size:13px;color:#0f172a;">Queue: 0</strong>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" id="waMarkSentBtn" style="padding:5px 10px;border:none;background:#16a34a;color:#fff;border-radius:6px;font-size:12px;cursor:pointer;">Mark Sent & Next</button>' +
            '<button type="button" id="waSkipQueueBtn" style="padding:5px 10px;border:1px solid #94a3b8;background:#fff;color:#334155;border-radius:6px;font-size:12px;cursor:pointer;">Skip</button>' +
            '<button type="button" id="waClearQueueBtn" style="padding:5px 10px;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;border-radius:6px;font-size:12px;cursor:pointer;">Clear</button>' +
          '</div>' +
        '</div>' +
        '<div id="waQueueList" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;font-size:12px;"></div>' +
      '</div>' +
    '</div>'
  );
})(),
        student_ledger: buildStudentLedgerHtml(appState.feeLedgerStudentId)
      };
      panel.innerHTML =
        '<div style="padding:10px 12px;margin:10px 0;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">' +
          (titles[tabKey] || ('<strong>' + tabKey + '</strong>')) +
        '</div>';

      const ledgerSel = panel.querySelector('#ledgerStudentSelect');
      if (ledgerSel) {
        ledgerSel.addEventListener('change', (e) => {
          appState.feeLedgerStudentId = e.target.value;
          renderFeeSubPanel('student_ledger');
        });
      }
if (tabKey === 'whatsapp') {
  var ctxW = window.__TLZ_RECEIPT_CTX || {};
  var stMap = ctxW.students || {};
  var famMapW = ctxW.families || {};
  var billsW = ctxW.bills || [];
  var paysW = ctxW.payments || [];

  var normWa = function (raw) {
    var d = String(raw || '').replace(/[^\d]/g, '');
    if (/^03\d{9}$/.test(d)) return '92' + d.slice(1);
    return /^923\d{9}$/.test(d) ? d : '';
  };

  var selSt = panel.querySelector('#waFeeStudentSel');
  var selMode = panel.querySelector('#waFeeModeSel');
  var inpPhone = panel.querySelector('#waFeePhoneInp');
  var inpDate = panel.querySelector('#waFeeDateInp');
  var boxMsg = panel.querySelector('#waFeeMessageBox');
  var linkBtn = panel.querySelector('#waOpenLinkBtn');
  var copyBtn = panel.querySelector('#waCopyMsgBtn');
  var refTag = panel.querySelector('#waSlipRefTag');
  var sumBox = panel.querySelector('#waSlipSummaryText');
var tplFolderSel = panel.querySelector('#waTplFolderSel');
var tplItemSel = panel.querySelector('#waTplItemSel');

var populateWaTemplates = function () {
  var store = window.tlzGetSmsTemplates ? window.tlzGetSmsTemplates() : {};
  var fKey = (tplFolderSel && tplFolderSel.value) || 'fee';
  var items = Array.isArray(store[fKey]) ? store[fKey] : [];
  if (tplItemSel) {
    tplItemSel.innerHTML =
      '<option value="">-- Default Mode Text --</option>' +
      items.map(function (t, i) {
        return '<option value="' + fKey + ':' + i + '">' + escapeHtml(t.title || ('Template ' + (i + 1))) + '</option>';
      }).join('');
  }
};
  var syncWaPanel = function (seedPhone) {
    var sid = selSt ? selSt.value : '';
    var st = stMap[sid] || {};
    var fam = famMapW[st.family_id] || {};
    var fn = fam.family_number || st.family_number || st.family_code || '-';
    var stBills = billsW.filter(function (b) { return String(b.student_id) === String(sid); });
    var stPays = paysW.filter(function (p) { return String(p.student_id) === String(sid); });
    var b0 = stBills[0] || {};
    var p0 = stPays[0] || {};

    if (typeof seedPhone === 'string') {
      inpPhone.value = st.father_whatsapp || st.father_mobile || fam.whatsapp_number || fam.primary_contact || '';
    }

    var net = Number(b0._net != null ? b0._net : (b0.net_payable || b0.net_amount || 0));
    var paid = Number(p0.amount_received != null ? p0.amount_received : (p0.amount_paid || b0._paid || 0));
    var bal = Math.max(0, Number(b0._balance != null ? b0._balance : (net - paid)));
    var mode = selMode ? selMode.value : 'reminder';
    var dt = (inpDate && inpDate.value) || ctxW.displayDate || todayDDMMYYYY();
    var cls = [st.class_name, st.section_name].filter(Boolean).join(' - ') || '-';
var fmtPkr = typeof pkrLocal === 'function' ? pkrLocal : (window.pkr || function (n) { return 'PKR ' + Number(n || 0).toLocaleString('en-PK'); });
    var text = mode === 'receipt'
      ? [
          'The Learning Zone System of Education (Adda 143 Murad, Hasilpur)',
          'Fee Payment Receipt (' + (p0.receipt_no || 'RCP-AUTO') + ')',
          'Student: ' + (st.full_name || '-') + ' | Class: ' + cls + ' | FN: ' + fn,
          'Date: ' + dt + ' | Paid: ' + fmtPkr(paid) + ' | Balance: ' + fmtPkr(bal),
          'محترم والدین! فیس کی وصولی کا شکریہ۔'
       ].join('\\n')
      : [
          'The Learning Zone System of Education (Adda 143 Murad, Hasilpur)',
          'Fee Reminder (' + (b0.bill_no || b0.billing_month || 'Current') + ')',
          'Student: ' + (st.full_name || '-') + ' | Class: ' + cls + ' | FN: ' + fn,
          'Due Date: ' + dt + ' | Payable Balance: ' + fmtPkr(bal),
          'محترم والدین! گزارش ہے کہ بقایا فیس مقررہ تاریخ تک ادا فرما دیں۔'
       ].join('\\n');
var chosenTpl = tplItemSel ? tplItemSel.value : '';
if (chosenTpl && window.tlzApplySmsPlaceholders) {
  var parts = chosenTpl.split(':');
  var store = window.tlzGetSmsTemplates ? window.tlzGetSmsTemplates() : {};
  var tplObj = (store[parts[0]] || [])[Number(parts[1])];
  if (tplObj && tplObj.body) {
    text = window.tlzApplySmsPlaceholders(tplObj.body, {
      student_name: st.full_name || '-',
      class_name: cls,
      fn: fn,
      bill_no: (b0 && b0.bill_no) || (p0 && p0.receipt_no) || '-',
      due_date: dt,
      paid: fmtPkr(paid),
      balance: fmtPkr(bal)
    });
  }
}
    if (boxMsg) boxMsg.value = text;
    if (refTag) refTag.textContent = mode === 'receipt' ? (p0.receipt_no || 'RCP-AUTO') : (b0.bill_no || 'BILL');
    if (sumBox) {
      sumBox.innerHTML =
        '<strong>Student:</strong> ' + escapeHtml(st.full_name || '-') +
        ' &nbsp;|&nbsp; <strong>Class:</strong> ' + escapeHtml(cls) +
        ' &nbsp;|&nbsp; <strong>FN:</strong> ' + escapeHtml(fn) +
        ' &nbsp;|&nbsp; <strong>Paid:</strong> ' + fmtPkr(paid) +
        ' &nbsp;|&nbsp; <strong>Balance:</strong> ' + fmtPkr(bal);
    }

    var clean = normWa(inpPhone ? inpPhone.value : '');
    if (linkBtn) {
      linkBtn.href = clean ? 'https://wa.me/' + clean + '?text=' + encodeURIComponent(text) : '#';
      linkBtn.style.opacity = clean ? '1' : '0.55';
    }
  };
populateWaTemplates();
syncWaPanel('');
tplFolderSel && tplFolderSel.addEventListener('change', function () {
  populateWaTemplates();
  syncWaPanel();
});
tplItemSel && tplItemSel.addEventListener('change', function () {
  syncWaPanel();
});
  selSt && selSt.addEventListener('change', function () { syncWaPanel(''); });
  selMode && selMode.addEventListener('change', function () { syncWaPanel(); });
  inpPhone && inpPhone.addEventListener('input', function () { syncWaPanel(); });
  inpDate && inpDate.addEventListener('input', function () { syncWaPanel(); });
  boxMsg && boxMsg.addEventListener('input', function () {
    var clean = normWa(inpPhone ? inpPhone.value : '');
    if (linkBtn) linkBtn.href = clean ? 'https://wa.me/' + clean + '?text=' + encodeURIComponent(boxMsg.value) : '#';
  });
  copyBtn && copyBtn.addEventListener('click', function () {
    var val = boxMsg ? boxMsg.value : '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(function () { alert('WhatsApp message copied!'); });
    } else {
      alert(val);
    }
  });
  var qBar = document.getElementById('waQueueBar');
  var qStatus = document.getElementById('waQueueStatus');
  var qList = document.getElementById('waQueueList');
  var mBtn = document.getElementById('waMarkSentBtn');
  var sBtn = document.getElementById('waSkipQueueBtn');
  var cBtn = document.getElementById('waClearQueueBtn');
  var qDefBtn = document.getElementById('waQueueDefaultersBtn');
  var qAllBtn = document.getElementById('waQueueAllBtn');
  var nBtn = document.getElementById('waNextQueueBtn');

  window.__TLZ_WA_QUEUE = Array.isArray(window.__TLZ_WA_QUEUE) ? window.__TLZ_WA_QUEUE : [];
  window.__TLZ_WA_QIDX = typeof window.__TLZ_WA_QIDX === 'number' ? window.__TLZ_WA_QIDX : 0;

  function paintQueue() {
    var q = window.__TLZ_WA_QUEUE;
    if (!qBar) return;
    if (!q.length) { qBar.style.display = 'none'; return; }
    qBar.style.display = 'block';
    var idx = Math.min(Math.max(window.__TLZ_WA_QIDX, 0), q.length - 1);
    var sent = q.filter(function (x) { return x.status === 'sent'; }).length;
    if (qStatus) qStatus.textContent = 'Queue: ' + (idx + 1) + ' / ' + q.length + ' (Sent: ' + sent + ')';
    if (qList) {
      qList.innerHTML = q.map(function (it, i) {
        var bg = it.status === 'sent' ? '#dcfce7' : (i === idx ? '#dbeafe' : '#fff');
        return '<button type="button" data-qi="' + i + '" style="padding:4px 8px;border:1px solid #cbd5e1;background:' + bg + ';border-radius:999px;cursor:pointer;">' +
          escapeHtml(it.label) + (it.status === 'sent' ? ' ✓' : '') + '</button>';
      }).join('');
      qList.querySelectorAll('[data-qi]').forEach(function (el) {
        el.onclick = function () { pickQueue(Number(el.getAttribute('data-qi')) || 0); };
      });
    }
  }

  function pickQueue(idx) {
    var it = window.__TLZ_WA_QUEUE[idx];
    if (!it) return;
    window.__TLZ_WA_QIDX = idx;
    if (selSt) {
      selSt.value = it.student_id;
      selSt.dispatchEvent(new Event('change'));
    }
    paintQueue();
  }

  function buildQueue(onlyDefaulters) {
    var ctx = window.__TLZ_RECEIPT_CTX || {};
    var bills = ctx.bills || [];
    var students = ctx.students || {};
    var families = ctx.families || {};
    var sums = {};

    bills.forEach(function (b) {
      var sid = String(b.student_id || '');
      if (!sid) return;
      var net = Number(b.net_amount != null ? b.net_amount : (b.amount || 0));
      var paid = Number(b.paid_amount || 0);
      var bal = Math.max(0, Number(b._balance != null ? b._balance : (net - paid)));
      if (!onlyDefaulters || bal > 0) {
        sums[sid] = (sums[sid] || 0) + bal;
      }
    });

    var ids = onlyDefaulters ? Object.keys(sums) : Object.keys(students);
    if (!ids.length && !onlyDefaulters) ids = Object.keys(sums);

    var list = ids.map(function (sid) {
      var st = students[sid] || {};
      var fam = families[st.family_id] || {};
      var rawPhone = st.whatsapp_number || st.phone || fam.whatsapp_number || fam.phone || '';
      var bal = sums[sid] || 0;
      return {
        student_id: sid,
        label: (st.full_name || sid) + (bal > 0 ? ' (' + bal + ')' : ' (Paid)'),
        phone: typeof normWa === 'function' ? normWa(rawPhone) : rawPhone,
        status: 'pending'
      };
    });

    window.__TLZ_WA_QUEUE = list;
    window.__TLZ_WA_QIDX = 0;
    paintQueue();
    if (list.length) pickQueue(0);
    else alert(onlyDefaulters ? 'No pending defaulters found.' : 'No students found in queue.');
  }

  if (qDefBtn) qDefBtn.onclick = function () { buildQueue(true); };
  if (qAllBtn) qAllBtn.onclick = function () { buildQueue(false); };
  if (nBtn) nBtn.onclick = function () {
    if (!window.__TLZ_WA_QUEUE.length) return;
    pickQueue((window.__TLZ_WA_QIDX + 1) % window.__TLZ_WA_QUEUE.length);
  };
 if (mBtn) mBtn.onclick = function () {
    var q = window.__TLZ_WA_QUEUE;
    if (!q || !q.length) return;
    var curIdx = Math.min(Math.max(Number(window.__TLZ_WA_QIDX) || 0, 0), q.length - 1);
    if (q[curIdx]) q[curIdx].status = 'sent';
    var next = q.findIndex(function (x, i) { return i > curIdx && x.status !== 'sent'; });
    if (next === -1) next = q.findIndex(function (x) { return x.status !== 'sent'; });
    if (next !== -1) {
      pickQueue(next);
    } else {
      window.__TLZ_WA_QIDX = curIdx;
      paintQueue();
      setTimeout(function () {
        alert('All queued reminders marked as sent.');
      }, 30);
    }
  };
  if (sBtn) sBtn.onclick = function () {
    if (!window.__TLZ_WA_QUEUE.length) return;
    pickQueue((window.__TLZ_WA_QIDX + 1) % window.__TLZ_WA_QUEUE.length);
  };
  if (cBtn) cBtn.onclick = function () {
    window.__TLZ_WA_QUEUE = [];
    window.__TLZ_WA_QIDX = 0;
    paintQueue();
  };
document.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('#waQueueAllBtn') : null;
    if (!btn) return;
    var ctx = window.__TLZ_RECEIPT_CTX || {};
    var students = ctx.students || {};
    var families = ctx.families || {};
    var bills = ctx.bills || [];
    var sums = {};

    bills.forEach(function (b) {
      var sid = String(b.student_id || '');
      if (!sid) return;
      var net = Number(b.net_amount != null ? b.net_amount : (b.amount || 0));
      var paid = Number(b.paid_amount || 0);
      sums[sid] = (sums[sid] || 0) + Math.max(0, Number(b._balance != null ? b._balance : (net - paid)));
    });

    var list = Object.keys(students).map(function (sid) {
      var st = students[sid] || {};
      var fam = families[st.family_id] || {};
      var rawPhone = st.whatsapp_number || st.phone || fam.whatsapp_number || fam.phone || '';
      var bal = sums[sid] || 0;
      return {
        student_id: sid,
        label: (st.full_name || sid) + (bal > 0 ? ' (' + bal + ')' : ' (Paid)'),
        phone: typeof normWa === 'function' ? normWa(rawPhone) : rawPhone,
        status: 'pending'
      };
    });

    if (!list.length && selSt) {
      list = Array.prototype.slice.call(selSt.options || []).filter(function (o) { return o.value; }).map(function (o) {
        return { student_id: o.value, label: o.textContent.trim(), phone: '', status: 'pending' };
      });
    }

    window.__TLZ_WA_QUEUE = list;
    window.__TLZ_WA_QIDX = 0;
    if (typeof paintQueue === 'function') paintQueue();
    var bar = document.getElementById('waQueueBar');
    if (bar && list.length) bar.style.display = 'block';
    if (list.length && typeof pickQueue === 'function') pickQueue(0);
    else if (!list.length) alert('No students found in queue.');
  });
  paintQueue();
}
      const slipSel = document.getElementById('slipStudentSelect');
      if (slipSel) {
        slipSel.addEventListener('change', (e) => {
          const wrap = document.getElementById('startMonthSlipWrap');
          if (wrap) wrap.innerHTML = window.tlzBuildStartMonthSlip(e.target.value);
        });
      }

      function upgradeChallanGenerateControls(targetPanel, stCtx) {
        if (!targetPanel) return;
        const monthEl = targetPanel.querySelector('#chgMonth');
        if (monthEl) {
          const curVal = String(monthEl.value || '2026-12').trim();
          const isoMonth = /^\\d{4}-\\d{2}$/.test(curVal) ? curVal : '2026-12';
          if (monthEl.type !== 'month') monthEl.type = 'month';
          monthEl.value = isoMonth;
          monthEl.style.minWidth = '135px';
          monthEl.style.cursor = 'pointer';
          monthEl.onclick = () => {
            if (typeof monthEl.showPicker === 'function') {
              try { monthEl.showPicker(); } catch (_) {}
            }
          };
        }

        const dueEl = targetPanel.querySelector('#chgDue');
        if (dueEl) {
          const rawDue = String(dueEl.value || '10-12-2026').trim();
          let isoDue = '2026-12-10';
          if (/^\\d{4}-\\d{2}-\\d{2}$/.test(rawDue)) {
            isoDue = rawDue;
          } else if (/^\\d{2}-\\d{2}-\\d{4}$/.test(rawDue)) {
            const parts = rawDue.split('-');
            isoDue = parts[2] + '-' + parts[1] + '-' + parts[0];
          }
          if (dueEl.type !== 'date') dueEl.type = 'date';
          dueEl.value = isoDue;
          dueEl.style.minWidth = '145px';
          dueEl.style.cursor = 'pointer';
          dueEl.onclick = () => {
            if (typeof dueEl.showPicker === 'function') {
              try { dueEl.showPicker(); } catch (_) {}
            }
          };
        }

        const defaultClassSections = {
          'Play Group': ['Butterfly', 'Rainbow', 'Dolphin'],
          'Nursery': ['Butterfly', 'Rainbow', 'Dolphin'],
          'KG': ['Butterfly', 'Rainbow', 'Dolphin'],
          'Class 1': ['Rose', 'Tulip', 'Marigold'],
          'Class 2': ['Rose', 'Tulip', 'Marigold'],
          'Class 3': ['Rose', 'Tulip', 'Marigold'],
          'Class 4': ['Rose', 'Tulip', 'Marigold'],
          'Class 5': ['Limelight', 'Sapphire'],
          'Class 6': ['Limelight', 'Sapphire'],
          'Class 7': ['Limelight', 'Sapphire'],
          'Class 8': ['Limelight', 'Sapphire'],
          'Class 9': ['Biology', 'Computer'],
          'Class 10': ['Biology', 'Computer']
        };

        const classMap = new Map();
        Object.entries(defaultClassSections).forEach(([cls, secs]) => {
          classMap.set(cls, new Set(secs));
        });

        const rows = [
          ...(Array.isArray(stCtx.classes) ? stCtx.classes : []),
          ...(Array.isArray(stCtx.students) ? stCtx.students : [])
        ];
        rows.forEach((r) => {
          const cls = String(r.class_name || r.name || '').trim();
          const sec = String(r.section_name || r.section || '').trim();
          if (!cls) return;
          if (!classMap.has(cls)) classMap.set(cls, new Set());
          if (sec) classMap.get(cls).add(sec);
        });

        const allClasses = Array.from(classMap.keys());
        const allSections = Array.from(
          new Set(Array.from(classMap.values()).flatMap((set) => Array.from(set)))
        );

        const ensureSelect = (oldEl, id, options, selectedVal) => {
          if (!oldEl) return null;
          let sel = oldEl;
          if (oldEl.tagName !== 'SELECT') {
            sel = document.createElement('select');
            sel.id = id;
            sel.className = oldEl.className || '';
            sel.style.cssText = oldEl.style.cssText || '';
            sel.style.minWidth = '115px';
            oldEl.replaceWith(sel);
          }
          const prev = selectedVal || sel.value || 'All';
          sel.innerHTML = '';
          const optAll = document.createElement('option');
          optAll.value = 'All';
          optAll.textContent = 'All';
          sel.appendChild(optAll);

          options.forEach((item) => {
            const opt = document.createElement('option');
            opt.value = item;
            opt.textContent = item;
            sel.appendChild(opt);
          });
          sel.value = options.includes(prev) ? prev : 'All';
          return sel;
        };

        const oldClassEl = targetPanel.querySelector('#chgClass');
        const oldSecEl = targetPanel.querySelector('#chgSection');
        const classSelect = ensureSelect(oldClassEl, 'chgClass', allClasses, oldClassEl?.value);

        const syncSections = () => {
          const chosenCls = classSelect ? classSelect.value : 'All';
          const secList =
            chosenCls && chosenCls !== 'All' && classMap.has(chosenCls)
              ? Array.from(classMap.get(chosenCls))
              : allSections;
          const currentSecEl = targetPanel.querySelector('#chgSection');
          ensureSelect(currentSecEl, 'chgSection', secList, currentSecEl?.value);
        };

        if (oldSecEl) syncSections();
        if (classSelect && !classSelect.dataset.boundSecSync) {
          classSelect.dataset.boundSecSync = '1';
          classSelect.addEventListener('change', syncSections);
        }
      }

      upgradeChallanGenerateControls(panel, {
        classes: appState?.classes || [],
        students: students || []
      });

      const runBtn = panel.querySelector('#chgRunBtn');
      if (runBtn) {
        runBtn.addEventListener('click', async () => {
          const msgEl = panel.querySelector('#chgStatusMsg');
          const payload = {
            action: 'generate_challans',
            month_key: (panel.querySelector('#chgMonth')?.value || '2026-12').trim(),
            due_date: (panel.querySelector('#chgDue')?.value || '10-12-2026').trim(),
            class_name: (panel.querySelector('#chgClass')?.value || 'All').trim(),
            section_name: (panel.querySelector('#chgSection')?.value || 'All').trim(),
            include_first_time: !!panel.querySelector('#chgFirst')?.checked,
            include_arrears: !!panel.querySelector('#chgArrears')?.checked
          };
          if (msgEl) msgEl.textContent = 'Generating challans...';
          try {
            const resp = await fetch('/api/fee', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-user-role': appState.feeRole || 'Accountant',
                'x-user-name': appState.feeRole || 'Accountant'
              },
              body: JSON.stringify(payload)
            });
            const data = await resp.json();
            if (!resp.ok || !data.ok) {
              if (msgEl) msgEl.textContent = data.error || 'Challan generation failed.';
              return;
            }
            if (msgEl) msgEl.textContent = 'Generated ' + (data.created ?? 0) + ' challans for ' + payload.month_key + '. Refreshing...';
            await window.renderSchoolModule('fee_collection', container, appState);
          } catch (_) {
            if (msgEl) msgEl.textContent = 'Network error while generating challans.';
          }
        });
      }
    };

    renderFeeSubPanel(activeFeeTab);

    container.querySelectorAll('[data-feetab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-feetab') || 'dashboard';
        appState.feeTab = nextTab;

        container.querySelectorAll('[data-feetab]').forEach((b) => {
          const active = b.getAttribute('data-feetab') === nextTab;
          b.style.background = active ? '#1d4ed8' : '#f8fafc';
          b.style.color = active ? '#fff' : '#0f172a';
          b.style.borderColor = active ? '#1d4ed8' : '#cbd5e1';
        });

        const activeLabel = container.querySelector('#feeActiveTabLabel');
        if (activeLabel) activeLabel.textContent = 'Date: ' + displayDate + ' | Active: ' + nextTab;
        renderFeeSubPanel(nextTab);
      });
    });

    document.getElementById('collectFeeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = Object.fromEntries(new FormData(e.target).entries());
      obj.family_id = studentById[obj.student_id]?.family_id || null;
      const r = await fetch('/api/fee/collect_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.feeRole },
        body: JSON.stringify(obj)
      });
      const j = await r.json();
      if (j.ok) {
        await window.renderSchoolModule('fee_collection', container, appState);
        window.tlzOpenReceipt(j.payment?.id || '', j.payment || obj);
      } else {
        alert(j.error || 'Payment failed');
      }
    });
    return;
  }
if (key === 'sms_template') {
    var folder = appState.smsFolder || 'fee';
    var store = window.tlzGetSmsTemplates();
    var list = Array.isArray(store[folder]) ? store[folder] : [];
    var folderLabels = { general: 'General', admission: 'Admission', ptm: 'Parents Meeting', fee: 'Fee' };

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">11. SMS Template Folders</h3>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
          Object.keys(folderLabels).map(function (k) {
            var active = k === folder;
            return '<button type="button" data-sms-folder="' + k + '" style="padding:7px 14px;border-radius:7px;border:1px solid #1d4ed8;background:' + (active ? '#1d4ed8' : '#fff') + ';color:' + (active ? '#fff' : '#0f172a') + ';font-weight:700;cursor:pointer;">' + folderLabels[k] + '</button>';
          }).join('') +
        '</div>' +
        '<form id="smsTplForm" style="display:grid;gap:10px;margin-bottom:16px;">' +
          '<input name="title" placeholder="Template Title (e.g. 10th Reminder)" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<textarea name="body" rows="3" required placeholder="Use {student_name}, {class_name}, {fn}, {bill_no}, {due_date}, {paid}, {balance}" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;direction:rtl;"></textarea>' +
          '<button type="submit" style="width:fit-content;padding:8px 16px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Save in ' + folderLabels[folder] + '</button>' +
        '</form>' +
        list.map(function (t) {
          return '<div style="padding:10px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:8px;background:#f8fafc;"><strong>' + escapeHtml(t.title) + '</strong><div style="margin-top:4px;direction:rtl;font-size:13px;">' + escapeHtml(t.body) + '</div></div>';
        }).join('') +
      '</div>';

    container.querySelectorAll('[data-sms-folder]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.smsFolder = btn.getAttribute('data-sms-folder');
        window.renderSchoolModule('sms_template', container, appState);
      });
    });

    container.querySelector('#smsTplForm')?.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var nextStore = window.tlzGetSmsTemplates();
      nextStore[folder] = nextStore[folder] || [];
      nextStore[folder].unshift({
        id: 'custom_' + Date.now(),
        title: String(fd.get('title') || '').trim(),
        body: String(fd.get('body') || '').trim()
      });
      localStorage.setItem('tlz_sms_templates_v1', JSON.stringify(nextStore));
      window.renderSchoolModule('sms_template', container, appState);
    });
    return;
  }
  // ==========================================================================
  // 12. SETTINGS MODULE
  // ==========================================================================
  if (key === 'setting') {
    const res = await fetch('/api/settings').then((r) => r.json()).catch(() => ({ settings: {} }));
    const s = res.settings || {};
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">12. Setting — School Branding & Theme</h3>' +
        '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">' +
          '<label style="font-size:12px;">School Name<input name="school_name" value="' + escapeHtml(s.school_name || 'The Learning Zone') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">System Label<input name="system_label" value="' + escapeHtml(s.system_label || 'Enterprise School OS') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Campus Location<input name="campus_location" value="' + escapeHtml(s.campus_location || 'Adda 143 Murad, Hasilpur') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Topbar Color<input type="color" name="theme_color" value="' + escapeHtml(s.theme_color || '#0f172a') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Accent Color<input type="color" name="accent_color" value="' + escapeHtml(s.accent_color || '#1d4ed8') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;">' +
            '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Save Settings</button>' +
            '<span id="settingsStatusMsg" style="font-size:13px;font-weight:600;"></span>' +
          '</div>' +
        '</form>' +
      '</div>';

    document.getElementById('schoolSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('settingsStatusMsg');
      const payload = Object.fromEntries(new FormData(e.target).entries());
      const resp = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const saveJson = await resp.json();
      if (resp.ok && saveJson.ok) {
        if (window.applySchoolBranding) window.applySchoolBranding(saveJson.settings);
        if (statusEl) { statusEl.style.color = '#16a34a'; statusEl.textContent = 'Saved successfully!'; }
      } else if (statusEl) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = saveJson.error || 'Error saving settings';
      }
    });
    return;
  }
if (key === 'exam') {
      if (typeof window.renderExamModule === 'function') {
        window.renderExamModule(container);
        return;
      }
      const st = (window.__TLZ_EXAM_SUITE = window.__TLZ_EXAM_SUITE || {
        tab: 'dashboard',
        sessionCode: '2026-2027',
        termName: 'First Term Exam',
        examDate: '26-12-2026',
        className: 'Class 5',
        sectionName: 'Limelight',
        subjects: [
          { name: 'English', max: 100 },
          { name: 'Urdu', max: 100 },
          { name: 'Mathematics', max: 100 },
          { name: 'Science / Physics', max: 100 }
        ],
        records: []
      });
      const esc = (v) => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      const grade = (p) => p>=80?'A+':p>=70?'A':p>=60?'B':p>=50?'C':p>=40?'D':'F';
      const ranked = [...st.records].sort((a,b)=>b.percentage-a.percentage).map((r,i)=>({...r,pos:i+1}));
      const avg = ranked.length ? (ranked.reduce((s,r)=>s+r.percentage,0)/ranked.length).toFixed(1) : '0.0';
      const tabs = [['dashboard','0-Dashboard'],['subjects','2-Subjects'],['entry','3-Marks Entry'],['gazette','4-Gazette'],['dmc','5-DMC Print']];
      let body = '';
      if (st.tab === 'dashboard') {
        body = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px;"><div style="background:#1e3a8a;color:#fff;padding:12px;border-radius:8px;">EXAMINED<br><b>'+ranked.length+'</b></div><div style="background:#0f766e;color:#fff;padding:12px;border-radius:8px;">AVG %<br><b>'+avg+'%</b></div><div style="background:#b45309;color:#fff;padding:12px;border-radius:8px;">TOPPER<br><b>'+esc(ranked[0]?ranked[0].student_name:'N/A')+'</b></div></div>';
      } else if (st.tab === 'subjects') {
        body = '<form id="exSubF" style="display:flex;gap:8px;margin-bottom:10px;"><input name="n" placeholder="Subject" required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><input name="m" type="number" value="100" style="width:90px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><button style="padding:7px 12px;background:#1d4ed8;color:#fff;border:0;border-radius:6px;">Add</button></form><ul>'+st.subjects.map(s=>'<li>'+esc(s.name)+' ('+s.max+')</li>').join('')+'</ul>';
      } else if (st.tab === 'entry') {
        body = '<form id="exEntF" style="display:grid;gap:8px;"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;"><input name="roll" placeholder="Roll" required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><input name="name" placeholder="Student Name" required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><input name="fn" placeholder="FN (e.g. LZ0001)" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">'+st.subjects.map((s,i)=>'<label>'+esc(s.name)+' ('+s.max+')<input type="number" name="s'+i+'" min="0" max="'+s.max+'" required style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;"></label>').join('')+'</div><button style="width:fit-content;padding:8px 14px;background:#1d4ed8;color:#fff;border:0;border-radius:6px;font-weight:700;">Save Result</button></form>';
      } else if (st.tab === 'gazette') {
        body = '<button type="button" id="exPr" style="margin-bottom:8px;padding:6px 12px;background:#1e3a8a;color:#fff;border:0;border-radius:6px;">Print</button><table><thead><tr><th>#</th><th>Roll</th><th>Student</th><th>FN</th><th>Marks</th><th>%</th><th>Grade</th></tr></thead><tbody>'+(ranked.map(r=>'<tr><td>'+r.pos+'</td><td>'+esc(r.roll)+'</td><td>'+esc(r.student_name)+'</td><td>'+esc(r.fn||'-')+'</td><td>'+r.obtained+'/'+r.total+'</td><td>'+r.percentage+'%</td><td>'+r.grade+'</td></tr>').join('')||'<tr><td colspan="7">No records</td></tr>')+'</tbody></table>';
      } else {
        const r = ranked[0];
        body = r ? '<button type="button" id="exPr" style="margin-bottom:8px;padding:6px 12px;background:#1e3a8a;color:#fff;border:0;border-radius:6px;">Print DMC</button><div class="card"><h3>The Learning Zone School — DMC</h3><p><b>Student:</b> '+esc(r.student_name)+' | <b>FN:</b> '+esc(r.fn||'-')+' | <b>Class:</b> '+esc(st.className+' - '+st.sectionName)+'</p><p><b>Marks:</b> '+r.obtained+'/'+r.total+' ('+r.percentage+'%, Grade '+r.grade+', Pos #'+r.pos+')</p></div>' : '<p>Pehle marks add karein.</p>';
      }
      container.innerHTML = '<div class="card"><h2>5. Exam Module</h2><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">'+tabs.map(([id,l])=>'<button type="button" data-ext="'+id+'" style="padding:6px 10px;border-radius:6px;border:1px solid #cbd5e1;background:'+(st.tab===id?'#1d4ed8':'#f8fafc')+';color:'+(st.tab===id?'#fff':'#0f172a')+';">'+l+'</button>').join('')+'</div>'+body+'</div>';
      const rer = () => renderModule(container, 'exam');
      container.querySelectorAll('[data-ext]').forEach(b=>b.onclick=()=>{st.tab=b.dataset.ext;rer();});
      document.getElementById('exPr')?.addEventListener('click',()=>window.print());
      document.getElementById('exSubF')?.addEventListener('submit',(e)=>{e.preventDefault();const fd=new FormData(e.target);st.subjects.push({name:fd.get('n'),max:Number(fd.get('m'))||100});rer();});
      document.getElementById('exEntF')?.addEventListener('submit',async(e)=>{e.preventDefault();const fd=new FormData(e.target);const subs=st.subjects.map((s,i)=>({name:s.name,max:s.max,obtained:Number(fd.get('s'+i))||0}));const obtained=subs.reduce((a,b)=>a+b.obtained,0);const total=subs.reduce((a,b)=>a+b.max,0)||100;const percentage=Number(((obtained/total)*100).toFixed(1));const row={id:Date.now(),roll:fd.get('roll'),student_name:fd.get('name'),fn:fd.get('fn'),obtained,total,percentage,grade:grade(percentage)};st.records.unshift(row);try{await fetch('/?api=save&table=results',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({table:'results',payload:{student_name:row.student_name,class_name:st.className,marks:obtained,total,grade:row.grade}})});}catch(_){}st.tab='gazette';rer();});
      return;
    }  container.innerHTML =
    '<div class="card">' +
    '<h3>' + escapeHtml(key.toUpperCase().replace(/_/g, ' ')) + '</h3>' +
    '<p>Module ready - iske forms aur Supabase CRUD actions agle step mein add kiye jayenge.</p>' +
    '</div>';
};
`;
const EXAM_MODULE_JS = `
(function () {
  const EXAM_KEY = 'tlz_exam_suite_v3';
  const PRESET_SECTIONS = {
    'Play Group': ['Butterfly', 'Rainbow', 'Dolphin'],
    'Nursery': ['Butterfly', 'Rainbow', 'Dolphin'],
    'KG': ['Butterfly', 'Rainbow', 'Dolphin'],
    'Class 1': ['Rose', 'Tulip', 'Marigold'],
    'Class 2': ['Rose', 'Tulip', 'Marigold'],
    'Class 3': ['Rose', 'Tulip', 'Marigold'],
    'Class 4': ['Rose', 'Tulip', 'Marigold'],
    'Class 5': ['Limelight', 'Sapphire'],
    'Class 6': ['Limelight', 'Sapphire'],
    'Class 7': ['Limelight', 'Sapphire'],
    'Class 8': ['Limelight', 'Sapphire'],
    'Class 9': ['Biology', 'Computer'],
    'Class 10': ['Biology', 'Computer']
  };

  function todayDMY() {
    if (typeof todayDDMMYYYY === 'function') return todayDDMMYYYY();
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  function gradeOf(pct) {
    if (pct >= 80) return 'A+';
    if (pct >= 70) return 'A';
    if (pct >= 60) return 'B';
    if (pct >= 50) return 'C';
    if (pct >= 40) return 'D';
    return 'F';
  }
  function badge(status) {
    const s = String(status || '').toUpperCase();
    const map = {
      'PASS': 'background:#dcfce7;color:#166534;',
      'FAIL': 'background:#fee2e2;color:#991b1b;',
      'ABSENT': 'background:#fef3c7;color:#92400e;',
      'ACTIVE': 'background:#dbeafe;color:#1e40af;',
      'LOCKED': 'background:#fee2e2;color:#991b1b;',
      'DRAFT': 'background:#f1f5f9;color:#475569;'
    };
    return '<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;' + (map[s] || map.DRAFT) + '">' + esc(s) + '</span>';
  }

  function defaultState() {
    const d = todayDMY();
    return {
      tab: 'dashboard',
      term: 'First Term',
      className: 'Class 4',
      sectionName: 'Rose',
      subjectName: 'English',
      awardView: 'single_subject', // single_subject | combine_subject | single_class_section | class_all_sections
      awardEmpty: false,
      reportMode: 'first_term', // first_term | second_term | final_term | complete_award
      selectedStudentId: '',
      search: '',
      adminOverride: false,
      showAllStudents: false,
      waPhone: '03018559907',
      terms: [
        { id: 't1', name: 'First Term', start: d, end: d, status: 'Active' },
        { id: 't2', name: 'Second Term', start: d, end: d, status: 'Draft' },
        { id: 't3', name: 'Final Term', start: d, end: d, status: 'Draft' }
      ],
      subjects: [
        { className: 'Class 4', name: 'English', total: 100, pass: 40, duration: '2 Hours' },
        { className: 'Class 4', name: 'Urdu', total: 100, pass: 40, duration: '2 Hours' },
        { className: 'Class 4', name: 'Mathematics', total: 100, pass: 40, duration: '2 Hours' },
        { className: 'Class 4', name: 'Science', total: 100, pass: 40, duration: '2 Hours' }
      ],
      datesheet: [
        { term: 'First Term', className: 'Class 4', date: d, day: 'Saturday', time: '09:00 AM', subject: 'English', room: 'Room 01 / Morning' },
        { term: 'First Term', className: 'Class 4', date: d, day: 'Monday', time: '09:00 AM', subject: 'Urdu', room: 'Room 01 / Morning' },
        { term: 'First Term', className: 'Class 4', date: d, day: 'Tuesday', time: '09:00 AM', subject: 'Mathematics', room: 'Room 01 / Morning' }
      ],
      // marks[i] = { id, term, className, sectionName, rollNo, studentName, fatherName, fn, subject, obtained, total, absent, remarks, locked, audit: [] }
      marks: []
    };
  }

  function loadState() {
    try {
      if (window.__TLZ_EXAM_V3) return Object.assign(defaultState(), window.__TLZ_EXAM_V3);
      const raw = window.localStorage ? window.localStorage.getItem(EXAM_KEY) : null;
      if (raw) {
        const merged = Object.assign(defaultState(), JSON.parse(raw) || {});
        window.__TLZ_EXAM_V3 = merged;
        return merged;
      }
    } catch (_) {}
    const def = defaultState();
    window.__TLZ_EXAM_V3 = def;
    return def;
  }
  function saveState(st) {
    window.__TLZ_EXAM_V3 = st;
    try {
      if (window.localStorage) window.localStorage.setItem(EXAM_KEY, JSON.stringify(st));
    } catch (_) {}
    return st;
  }

  async function syncStudents(st) {
    try {
      const res = await fetch('/?api=data&table=students');
      const json = await res.json();
      if (res.ok && Array.isArray(json.rows)) st._students = json.rows;
    } catch (_) {}
    if (!Array.isArray(st._students)) st._students = [];
  }

 function normToken(v) {
    return String(v || '')
      .toLowerCase()
      .replace(/\b(class|grade|section|group)\b/g, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
  }

  function studentsFor(st, includeAllSections) {
    const all = Array.isArray(st._students) ? st._students : [];
    const targetCls = normToken(st.className);
    const targetSec = normToken(st.sectionName);
    const filtered = all.filter((s) => {
      const rawCls = s.class_name || s.class || s.grade || s.className || '';
      const rawSec = s.section_name || s.section || s.sectionName || '';
      const clsMatch = !targetCls || !normToken(rawCls) || normToken(rawCls) === targetCls;
      const secMatch =
        includeAllSections ||
        !targetSec ||
        !normToken(rawSec) ||
        normToken(rawSec) === targetSec;
      return clsMatch && secMatch;
    });
    return st.showAllStudents ? all : filtered;
  }

  function classSubjects(st) {
    const list = (st.subjects || []).filter((s) => s.className === st.className);
    return list.length ? list : [{ className: st.className, name: 'English', total: 100, pass: 40, duration: '2 Hours' }];
  }

  function schoolHeaderHtml(subtitle) {
    return (
      '<div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:12px;">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
          '<div style="width:50px;height:50px;border-radius:10px;background:#1e3a8a;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;">TLZ</div>' +
          '<div>' +
            '<div style="font-size:18px;font-weight:900;color:#1e3a8a;">THE LEARNING ZONE SCHOOL</div>' +
            '<div style="font-size:12px;color:#475569;">Adda 143 Murad, Hasilpur &bull; Strong To Achieve Excellence Together</div>' +
          '</div>' +
        '</div>' +
        '<div style="text-align:right;font-size:12px;color:#0f172a;">' +
          '<div style="font-weight:800;">' + esc(subtitle) + '</div>' +
          '<div>Date: ' + esc(todayDMY()) + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function buildStudentSummaries(st, termFilter, includeAllSections) {
    const subs = classSubjects(st);
    const map = {};
    (st.marks || []).forEach((m) => {
      if (termFilter && m.term !== termFilter) return;
      if (m.className !== st.className) return;
      if (!includeAllSections && m.sectionName !== st.sectionName) return;
      const key = m.rollNo + '|' + m.studentName;
      if (!map[key]) {
        map[key] = {
          rollNo: m.rollNo, studentName: m.studentName, fatherName: m.fatherName || '',
          fn: m.fn || '', className: m.className, sectionName: m.sectionName,
          bySub: {}, obtained: 0, total: 0, absentCount: 0, remarks: m.remarks || ''
        };
      }
      map[key].bySub[m.subject] = m;
      map[key].obtained += m.absent ? 0 : num(m.obtained);
      map[key].total += num(m.total);
      if (m.absent) map[key].absentCount += 1;
      if (m.remarks) map[key].remarks = m.remarks;
    });
    const list = Object.values(map).map((r) => {
      const pct = r.total ? Number(((r.obtained / r.total) * 100).toFixed(1)) : 0;
      const status = r.absentCount > 0 && r.obtained === 0 ? 'Absent' : (pct >= 40 ? 'Pass' : 'Fail');
      return Object.assign(r, { pct, grade: gradeOf(pct), status });
    });
    list.sort((a, b) => b.pct - a.pct);
    return list.map((r, i) => Object.assign(r, { rank: i + 1 }));
  }

  window.renderExamModule = async function renderExamModule(container) {
    const st = loadState();
    await syncStudents(st);
    const subs = classSubjects(st);
    if (!subs.some((s) => s.name === st.subjectName)) st.subjectName = subs[0].name;

    const termObj = st.terms.find((t) => t.name === st.term) || st.terms[0];
    const isLocked = termObj && termObj.status === 'Locked' && !st.adminOverride;

    const tabs = [
      ['dashboard', '0-Dashboard'],
      ['schedule', '1-Exam Schedule'],
      ['datesheet', '2-Date Sheet'],
      ['slip', '3-Roll Number Slip'],
      ['award', '4-Award List'],
      ['add', '5-Add Marks'],
      ['update', '6-Update Marks'],
      ['view', '7-View Marks'],
      ['reports', '8-Reports']
    ];

    const classOpts = Object.keys(PRESET_SECTIONS).map((c) => '<option value="' + esc(c) + '"' + (st.className === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    const secs = PRESET_SECTIONS[st.className] || ['General'];
    if (!secs.includes(st.sectionName)) st.sectionName = secs[0];
    const secOpts = secs.map((s) => '<option value="' + esc(s) + '"' + (st.sectionName === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('');
    const termOpts = st.terms.map((t) => '<option value="' + esc(t.name) + '"' + (st.term === t.name ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
    const subOpts = subs.map((s) => '<option value="' + esc(s.name) + '"' + (st.subjectName === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');

    const termMarks = (st.marks || []).filter((m) => m.term === st.term);
    const termPapers = (st.datesheet || []).filter((d) => d.term === st.term && d.className === st.className);
    const summaries = buildStudentSummaries(st, st.term, false);
    const expectedEntries = Math.max(summaries.length || studentsFor(st, false).length, 1) * subs.length;
    const enteredCount = termMarks.filter((m) => m.className === st.className && m.sectionName === st.sectionName).length;
    const enteredPct = Math.min(100, Math.round((enteredCount / expectedEntries) * 100));
    const pendingEntries = Math.max(0, expectedEntries - enteredCount);
    const passCount = summaries.filter((r) => r.status === 'Pass').length;
    const passPct = summaries.length ? Math.round((passCount / summaries.length) * 100) : 0;
    const distCount = summaries.filter((r) => r.grade === 'A+').length;
    const absentCount = termMarks.filter((m) => m.absent).length;

    let body = '';

    // 0-DASHBOARD
    if (st.tab === 'dashboard') {
      body =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px;">' +
          '<div style="background:#1e3a8a;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">TOTAL EXAMS / TERMS</div><div style="font-size:24px;font-weight:800;">' + st.terms.length + '</div></div>' +
          '<div style="background:#0369a1;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">SCHEDULED PAPERS</div><div style="font-size:24px;font-weight:800;">' + termPapers.length + '</div></div>' +
          '<div style="background:#0f766e;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">MARKS ENTERED</div><div style="font-size:24px;font-weight:800;">' + enteredPct + '%</div></div>' +
          '<div style="background:#b45309;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">PENDING ENTRIES</div><div style="font-size:24px;font-weight:800;">' + pendingEntries + '</div></div>' +
          '<div style="background:#15803d;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">OVERALL PASS %</div><div style="font-size:24px;font-weight:800;">' + passPct + '%</div></div>' +
          '<div style="background:#6d28d9;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">A+ / DISTINCTION</div><div style="font-size:24px;font-weight:800;">' + distCount + '</div></div>' +
          '<div style="background:#b91c1c;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;opacity:.85;">ABSENTEE COUNT</div><div style="font-size:24px;font-weight:800;">' + absentCount + '</div></div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">' +
          '<strong style="margin-right:6px;">Quick Actions:</strong>' +
          '<button type="button" data-extab="add" style="padding:7px 12px;border:none;border-radius:7px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">+ Add Marks</button>' +
          '<button type="button" data-extab="datesheet" style="padding:7px 12px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Print Date Sheet</button>' +
          '<button type="button" data-extab="slip" style="padding:7px 12px;border:none;border-radius:7px;background:#6d28d9;color:#fff;font-weight:700;cursor:pointer;">Print Roll Number Slip</button>' +
          '<button type="button" data-extab="award" style="padding:7px 12px;border:none;border-radius:7px;background:#b45309;color:#fff;font-weight:700;cursor:pointer;">Complete Award List</button>' +
        '</div>';

    // 1-EXAM SCHEDULE
    } else if (st.tab === 'schedule') {
      body =
        '<div style="display:grid;gap:14px;">' +
          '<form id="exTermForm" style="display:flex;flex-wrap:wrap;gap:8px;align-items:end;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">' +
            '<label style="font-size:12px;">Term<input name="name" placeholder="e.g. First Term" required style="display:block;padding:7px;border:1px solid #cbd5e1;border-radius:6px;"></label>' +
            '<label style="font-size:12px;">Start (DD-MM-YYYY)<input name="start" value="' + esc(todayDMY()) + '" style="display:block;padding:7px;border:1px solid #cbd5e1;border-radius:6px;width:130px;"></label>' +
            '<label style="font-size:12px;">End (DD-MM-YYYY)<input name="end" value="' + esc(todayDMY()) + '" style="display:block;padding:7px;border:1px solid #cbd5e1;border-radius:6px;width:130px;"></label>' +
            '<label style="font-size:12px;">Status<select name="status" style="display:block;padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option>Draft</option><option selected>Active</option><option>Locked</option></select></label>' +
            '<button type="submit" style="padding:8px 14px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Save Term</button>' +
          '</form>' +
          '<table><thead><tr><th>Term Name</th><th>Start Date</th><th>End Date</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
            st.terms.map((t, i) => '<tr><td><strong>' + esc(t.name) + '</strong></td><td>' + esc(t.start) + '</td><td>' + esc(t.end) + '</td><td>' + badge(t.status) + '</td><td><button type="button" data-tlock="' + i + '" style="padding:4px 8px;border:1px solid #cbd5e1;border-radius:5px;cursor:pointer;">Toggle Lock</button></td></tr>').join('') +
          '</tbody></table>' +
          '<h4>Subjects & Marks Policy (' + esc(st.className) + ')</h4>' +
          '<form id="exSubForm" style="display:flex;flex-wrap:wrap;gap:8px;">' +
            '<input name="name" placeholder="Subject Name" required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
            '<input name="total" type="number" value="100" required style="width:95px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" title="Total Marks">' +
            '<input name="pass" type="number" value="40" required style="width:95px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" title="Passing Marks">' +
            '<input name="duration" value="2 Hours" style="width:110px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" placeholder="Duration">' +
            '<button type="submit" style="padding:7px 14px;border:none;border-radius:6px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">+ Add Subject</button>' +
          '</form>' +
          '<table><thead><tr><th>Subject</th><th>Total Marks</th><th>Passing Marks</th><th>Duration</th></tr></thead><tbody>' +
            subs.map((s) => '<tr><td><strong>' + esc(s.name) + '</strong></td><td>' + s.total + '</td><td>' + s.pass + '</td><td>' + esc(s.duration || '2 Hours') + '</td></tr>').join('') +
          '</tbody></table>' +
        '</div>';

    // 2-DATE SHEET
    } else if (st.tab === 'datesheet') {
      const ds = (st.datesheet || []).filter((d) => d.term === st.term && d.className === st.className);
      const waText = [
        'The Learning Zone School — Date Sheet (' + st.term + ')',
        'Class: ' + st.className,
        ...ds.map((d) => d.date + ' (' + d.day + ') | ' + d.time + ' | ' + d.subject + ' | ' + d.room)
      ].join('\\n');
      body =
        '<form id="exDsForm" class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<input name="date" value="' + esc(todayDMY()) + '" placeholder="DD-MM-YYYY" required style="width:120px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<input name="day" placeholder="Day" value="Monday" required style="width:105px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<input name="time" value="09:00 AM" required style="width:105px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<input name="subject" placeholder="Subject" required style="width:140px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<input name="room" value="Room 01 / Morning" style="width:150px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
          '<button type="submit" style="padding:7px 12px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">+ Add Paper</button>' +
          '<button type="button" id="exPrintBtn" style="padding:7px 12px;border:none;border-radius:6px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print A4 Date Sheet</button>' +
          '<a href="https://wa.me/?text=' + encodeURIComponent(waText) + '" target="_blank" style="padding:7px 12px;border-radius:6px;background:#16a34a;color:#fff;font-weight:700;text-decoration:none;">WhatsApp Share</a>' +
        '</form>' +
        '<div id="examPrintableArea" class="card">' +
          schoolHeaderHtml('DATE SHEET — ' + st.term.toUpperCase() + ' (' + st.className + ')') +
          '<table><thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Subject</th><th>Room / Shift</th></tr></thead><tbody>' +
            (ds.map((d) => '<tr><td>' + esc(d.date) + '</td><td>' + esc(d.day) + '</td><td>' + esc(d.time) + '</td><td><strong>' + esc(d.subject) + '</strong></td><td>' + esc(d.room) + '</td></tr>').join('') || '<tr><td colspan="5" style="text-align:center;">No papers scheduled yet.</td></tr>') +
          '</tbody></table>' +
          '<div style="display:flex;justify-content:space-between;margin-top:34px;font-size:12.5px;"><div>Controller Examinations</div><div style="border-top:1px solid #0f172a;padding-top:4px;min-width:170px;text-align:center;"><strong>Muhammad Amin</strong><br>Principal Signature</div></div>' +
        '</div>';

    // 3-ROLL NUMBER SLIP
    } else if (st.tab === 'slip') {
      const ds = (st.datesheet || []).filter((d) => d.term === st.term && d.className === st.className);
      const stuList = studentsFor(st, false);
      const slipStudents = stuList.length
        ? stuList.map((s, i) => ({ rollNo: s.roll_no || (st.className.replace(/\\D/g, '') + '-' + String(i + 1).padStart(2, '0')), name: s.student_name || s.name || 'Student', father: s.father_name || '-' }))
        : [{ rollNo: '4-01', name: 'Sample Student', father: 'Father Name' }];
      const chosen = st.selectedStudentId ? slipStudents.filter((s) => s.rollNo === st.selectedStudentId) : slipStudents;
      body =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<select id="exSlipSel" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Class Students (Batch Print)</option>' + slipStudents.map((s) => '<option value="' + esc(s.rollNo) + '"' + (st.selectedStudentId === s.rollNo ? ' selected' : '') + '>' + esc(s.rollNo + ' — ' + s.name) + '</option>').join('') + '</select>' +
          '<button type="button" id="exPrintBtn" style="padding:7px 14px;border:none;border-radius:6px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print Roll Number Slip(s)</button>' +
        '</div>' +
        '<div id="examPrintableArea" style="display:grid;gap:14px;">' +
          chosen.map((s) =>
            '<div style="border:2px solid #1e3a8a;border-radius:10px;padding:14px;page-break-inside:avoid;">' +
              schoolHeaderHtml('ROLL NUMBER SLIP — ' + st.term.toUpperCase()) +
              '<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:10px;">' +
                '<div style="font-size:13px;line-height:1.7;"><strong>Roll No:</strong> ' + esc(s.rollNo) + '<br><strong>Student Name:</strong> ' + esc(s.name) + '<br><strong>Father Name:</strong> ' + esc(s.father) + '<br><strong>Class / Section:</strong> ' + esc(st.className + ' — ' + st.sectionName) + '</div>' +
                '<div style="width:92px;height:105px;border:1px dashed #64748b;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;">Photo</div>' +
              '</div>' +
              '<table><thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Subject</th><th>Room</th></tr></thead><tbody>' +
                (ds.map((d) => '<tr><td>' + esc(d.date) + '</td><td>' + esc(d.day) + '</td><td>' + esc(d.time) + '</td><td>' + esc(d.subject) + '</td><td>' + esc(d.room) + '</td></tr>').join('') || '<tr><td colspan="5">Date sheet pending</td></tr>') +
              '</tbody></table>' +
              '<div style="font-size:11.5px;color:#334155;margin-top:8px;"><strong>Instructions:</strong> Reach examination hall 15 minutes before time. Bring your own stationery &amp; this slip daily.</div>' +
            '</div>'
          ).join('') +
        '</div>';

    // 4-AWARD LIST (4 SUB-VIEWS)
    } else if (st.tab === 'award') {
      const av = st.awardView;
      const includeAll = av === 'class_all_sections';
      const rows = buildStudentSummaries(st, st.term, includeAll);
      let tableHtml = '';
      if (av === 'single_subject') {
        tableHtml = '<table><thead><tr><th>Roll</th><th>Student Name</th><th>Total</th><th>Obtained</th><th>Status</th><th>Signature</th></tr></thead><tbody>' +
          (rows.map((r) => {
            const sm = r.bySub[st.subjectName] || {};
            const val = st.awardEmpty ? '' : (sm.absent ? 'A' : (sm.obtained != null ? sm.obtained : ''));
            return '<tr><td>' + esc(r.rollNo) + '</td><td><strong>' + esc(r.studentName) + '</strong></td><td>' + (sm.total || 100) + '</td><td>' + esc(val) + '</td><td>' + (st.awardEmpty ? '' : (sm.absent ? badge('Absent') : '')) + '</td><td style="width:110px;"></td></tr>';
          }).join('') || '<tr><td colspan="6" style="text-align:center;">No records found.</td></tr>') +
        '</tbody></table>';
      } else {
        tableHtml = '<table><thead><tr><th>Pos</th><th>Roll</th><th>Student Name</th>' + (includeAll ? '<th>Section</th>' : '') + subs.map((s) => '<th>' + esc(s.name) + '</th>').join('') + '<th>Total</th><th>%</th><th>Grade</th></tr></thead><tbody>' +
          (rows.map((r) =>
            '<tr><td>#' + r.rank + '</td><td>' + esc(r.rollNo) + '</td><td><strong>' + esc(r.studentName) + '</strong></td>' +
            (includeAll ? '<td>' + esc(r.sectionName) + '</td>' : '') +
            subs.map((s) => { const sm = r.bySub[s.name]; return '<td>' + (st.awardEmpty ? '' : (sm ? (sm.absent ? 'A' : sm.obtained) : '-')) + '</td>'; }).join('') +
            '<td><strong>' + (st.awardEmpty ? '' : r.obtained + '/' + r.total) + '</strong></td><td>' + (st.awardEmpty ? '' : r.pct + '%') + '</td><td>' + (st.awardEmpty ? '' : r.grade) + '</td></tr>'
          ).join('') || '<tr><td colspan="' + (subs.length + (includeAll ? 7 : 6)) + '" style="text-align:center;">No records found.</td></tr>') +
        '</tbody></table>';
      }
      body =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;align-items:center;">' +
          [['single_subject','1. Single Subject'],['combine_subject','2. Combine Subject'],['single_class_section','3. Single Class & Section'],['class_all_sections','4. Single Class (All Sections)']].map(([id,l]) => '<button type="button" data-av="' + id + '" style="padding:6px 10px;border-radius:6px;border:1px solid #cbd5e1;background:' + (av===id?'#0f766e':'#f8fafc') + ';color:' + (av===id?'#fff':'#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + l + '</button>').join('') +
          '<label style="margin-left:8px;font-size:12px;font-weight:600;"><input type="checkbox" id="exAwEmpty"' + (st.awardEmpty ? ' checked' : '') + '> Empty Marking Sheet</label>' +
          '<button type="button" id="exPrintBtn" style="margin-left:auto;padding:7px 14px;border:none;border-radius:6px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print A4 Award List</button>' +
        '</div>' +
        '<div id="examPrintableArea" class="card">' +
          schoolHeaderHtml('AWARD LIST — ' + st.term.toUpperCase() + ' | ' + st.className + (includeAll ? ' (All Sections)' : ' - ' + st.sectionName)) +
          tableHtml +
        '</div>';

 // 5-ADD MARKS (BULK AUTO-FILL GRID + DRAFT/LOCK)
    } else if (st.tab === 'add') {
      const subObj = subs.find((s) => s.name === st.subjectName) || subs[0];
      const maxMarks = num(subObj.total) || 100;
      const roster = studentsFor(st, false);
      const gridRows = roster.length
        ? roster.map((s, idx) => {
            const roll = String(s.roll_no || s.rollNo || (st.className.replace(/\D/g, '') + '-' + String(idx + 1).padStart(2, '0')));
            const name = String(s.student_name || s.name || 'Student');
            const father = String(s.father_name || s.fatherName || '');
            const fn = String(s.family_code || s.fn || '');
            const existing = (st.marks || []).find((m) =>
              m.term === st.term && m.className === st.className && m.sectionName === st.sectionName &&
              m.subject === subObj.name && String(m.rollNo) === roll
            );
            return {
              roll, name, father, fn,
              obtained: existing ? num(existing.obtained) : '',
              absent: existing ? Boolean(existing.absent) : false,
              remarks: existing ? String(existing.remarks || '') : '',
              locked: existing ? Boolean(existing.locked) : false
            };
          })
        : [
            { roll: '4-01', name: '', father: '', fn: 'LZ0001', obtained: '', absent: false, remarks: '', locked: false }
          ];

      body =
        (isLocked ? '<div style="padding:10px;background:#fee2e2;color:#991b1b;border-radius:8px;margin-bottom:10px;"><strong>Term Locked!</strong> Enable Admin Override in 6-Update Marks or switch Term.</div>' : '') +
        '<form id="exBulkForm" style="display:grid;gap:10px;">' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">' +
            '<div><strong>Subject:</strong> ' + esc(subObj.name) + ' &bull; <strong>Max:</strong> ' + maxMarks + ' &bull; <strong>Students:</strong> ' + gridRows.length + (roster.length ? ' (auto-filled from Supabase)' : ' (manual row)') + '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<label style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:600;cursor:pointer;"><input type="checkbox" id="exShowAllStu"' + (st.showAllStudents ? ' checked' : '') + '> All Roster</label>' +
              '<button type="button" id="exAddManualRow" style="padding:6px 11px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;font-weight:600;cursor:pointer;">+ Add Student Row</button>' +
              '<button type="submit" data-mode="draft" ' + (isLocked ? 'disabled' : '') + ' style="padding:7px 14px;border:none;border-radius:6px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Save Draft</button>' +
              '<button type="submit" data-mode="lock" ' + (isLocked ? 'disabled' : '') + ' style="padding:7px 14px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Save &amp; Lock Marks</button>' +
            '</div>' +
          '</div>' +
          '<div style="overflow-x:auto;"><table><thead><tr><th>Roll</th><th>Student Name *</th><th>Father</th><th>FN</th><th>Obtained (Max ' + maxMarks + ')</th><th>Absent (A)</th><th>Remarks</th><th>Status</th></tr></thead><tbody id="exBulkBody">' +
            gridRows.map((r, i) =>
              '<tr data-row="' + i + '">' +
                '<td><input name="roll_' + i + '" value="' + esc(r.roll) + '" required style="width:74px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td><input name="name_' + i + '" value="' + esc(r.name) + '" placeholder="Student Name" required style="min-width:150px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td><input name="father_' + i + '" value="' + esc(r.father) + '" placeholder="Father" style="width:120px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td><input name="fn_' + i + '" value="' + esc(r.fn) + '" placeholder="LZ0001" style="width:84px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td><input type="number" name="obt_' + i + '" min="0" max="' + maxMarks + '" step="any" value="' + esc(r.obtained) + '" ' + (r.absent ? 'disabled' : '') + ' style="width:86px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td style="text-align:center;"><input type="checkbox" name="abs_' + i + '"' + (r.absent ? ' checked' : '') + '></td>' +
                '<td><input name="rem_' + i + '" value="' + esc(r.remarks) + '" placeholder="Remarks" style="width:130px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
                '<td>' + badge(r.locked ? 'LOCKED' : 'DRAFT') + '</td>' +
              '</tr>'
            ).join('') +
          '</tbody></table></div>' +
        '</form>';
    // 6-UPDATE MARKS
    } else if (st.tab === 'update') {
      const q = String(st.search || '').toLowerCase();
      const list = (st.marks || []).filter((m) => m.term === st.term && (!q || (m.studentName + ' ' + m.rollNo + ' ' + m.subject).toLowerCase().includes(q)));
      body =
        '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:10px;align-items:center;">' +
          '<input id="exSearch" value="' + esc(st.search) + '" placeholder="Search Roll / Student / Subject..." style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;min-width:240px;">' +
          '<label style="font-size:12px;font-weight:700;color:#b91c1c;"><input type="checkbox" id="exOverride"' + (st.adminOverride ? ' checked' : '') + '> Admin Override (for Locked Term)</label>' +
        '</div>' +
        '<table><thead><tr><th>Roll</th><th>Student</th><th>Subject</th><th>Obtained</th><th>Absent</th><th>Audit Note</th><th>Save</th></tr></thead><tbody>' +
          (list.map((m) =>
            '<tr><td>' + esc(m.rollNo) + '</td><td><strong>' + esc(m.studentName) + '</strong></td><td>' + esc(m.subject) + '</td>' +
            '<td><input type="number" id="upd_obt_' + m.id + '" value="' + m.obtained + '" max="' + m.total + '" style="width:72px;padding:4px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
            '<td><input type="checkbox" id="upd_abs_' + m.id + '"' + (m.absent ? ' checked' : '') + '></td>' +
            '<td><input type="text" id="upd_note_' + m.id + '" placeholder="Reason (DD-MM-YYYY)" style="padding:4px;border:1px solid #cbd5e1;border-radius:5px;width:150px;"></td>' +
            '<td><button type="button" data-upd="' + m.id + '" style="padding:5px 10px;background:#0f766e;color:#fff;border:0;border-radius:5px;cursor:pointer;">Update</button></td></tr>'
          ).join('') || '<tr><td colspan="7" style="text-align:center;">No saved marks found.</td></tr>') +
        '</tbody></table>';

    // 7-VIEW MARKS
    } else if (st.tab === 'view') {
      const q = String(st.search || '').toLowerCase();
      const rows = (st.marks || []).filter((m) => m.term === st.term && (!q || (m.studentName + ' ' + m.rollNo + ' ' + m.subject).toLowerCase().includes(q)));
      body =
        '<input id="exSearch" value="' + esc(st.search) + '" placeholder="Filter by student, roll, or subject..." style="margin-bottom:10px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;min-width:240px;">' +
        '<table><thead><tr><th>Roll</th><th>Student</th><th>Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
          (rows.map((m) => {
            const pct = m.total ? Number(((m.absent ? 0 : num(m.obtained)) / num(m.total) * 100).toFixed(1)) : 0;
            const status = m.absent ? 'Absent' : (pct >= 40 ? 'Pass' : 'Fail');
            return '<tr><td>' + esc(m.rollNo) + '</td><td><strong>' + esc(m.studentName) + '</strong></td><td>' + esc(m.subject) + '</td><td>' + (m.absent ? 'A' : m.obtained + '/' + m.total) + '</td><td>' + pct + '%</td><td>' + gradeOf(pct) + '</td><td>' + badge(status) + '</td><td><button type="button" data-extab="update" style="padding:3px 7px;border:1px solid #cbd5e1;border-radius:5px;cursor:pointer;">Edit</button></td></tr>';
          }).join('') || '<tr><td colspan="8" style="text-align:center;">No records found.</td></tr>') +
        '</tbody></table>';

    // 8-REPORTS (4 MODES)
    } else if (st.tab === 'reports') {
      const rm = st.reportMode;
      const termForReport = rm === 'first_term' ? 'First Term' : (rm === 'second_term' ? 'Second Term' : st.term);
      const list = buildStudentSummaries(st, rm === 'complete_award' ? st.term : termForReport, false);
      const rec = list.find((r) => r.rollNo === st.selectedStudentId) || list[0] || null;
      body =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;align-items:center;">' +
          [['first_term','1. First Term Card'],['second_term','2. Second Term Card'],['final_term','3. Final Result Card'],['complete_award','4. Complete Award List']].map(([id,l]) => '<button type="button" data-rm="' + id + '" style="padding:6px 10px;border-radius:6px;border:1px solid #cbd5e1;background:' + (rm===id?'#1d4ed8':'#f8fafc') + ';color:' + (rm===id?'#fff':'#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + l + '</button>').join('') +
          (rm !== 'complete_award' && list.length ? '<select id="exRepStu" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + list.map((r) => '<option value="' + esc(r.rollNo) + '"' + (rec && r.rollNo===rec.rollNo?' selected':'') + '>' + esc(r.rollNo + ' — ' + r.studentName) + '</option>').join('') + '</select>' : '') +
          '<button type="button" id="exPrintBtn" style="margin-left:auto;padding:7px 14px;border:none;border-radius:6px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print A4 Report</button>' +
        '</div>' +(function () {
            const cleanPhone = String(st.waPhone || '03018559907').replace(/\D/g, '');
            const intlPhone = cleanPhone.startsWith('0') ? '92' + cleanPhone.slice(1) : cleanPhone;
            const summaryLines =
              rm === 'complete_award'
                ? [
                    'The Learning Zone School — Complete Award List',
                    'Term: ' + st.term + ' | ' + st.className + ' - ' + st.sectionName,
                    'Date: ' + todayDMY(),
                    ...list.slice(0, 15).map((r) => '#' + r.rank + ' ' + r.rollNo + ' ' + r.studentName + ': ' + r.obtained + '/' + r.total + ' (' + r.pct + '%, ' + r.grade + ')')
                  ]
                : rec
                  ? [
                      'The Learning Zone School — Result Card',
                      'Term: ' + termForReport + ' | Date: ' + todayDMY(),
                      'Student: ' + rec.studentName + ' (Roll ' + rec.rollNo + ')',
                      'Class: ' + rec.className + ' - ' + rec.sectionName,
                      'Total: ' + rec.obtained + '/' + rec.total + ' (' + rec.pct + '%, Grade ' + rec.grade + ', Rank #' + rec.rank + ')',
                      'Status: ' + rec.status
                    ]
                  : ['The Learning Zone School — Result update pending for ' + st.term];
           const waUrl = 'https://wa.me/' + (intlPhone || '923018559907') + '?text=' + encodeURIComponent(summaryLines.join('\n'));
            return (
              '<input id="exWaPhone" value="' + esc(st.waPhone || '03018559907') + '" placeholder="03018559907" style="width:130px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">' +
              '<a id="exWaShare" href="' + waUrl + '" target="_blank" rel="noopener" style="padding:7px 12px;border-radius:6px;background:#16a34a;color:#fff;font-weight:700;font-size:12px;text-decoration:none;">WhatsApp Result Share</a>'
            );
          })() +
          '<div id="examPrintableArea" class="card">' +
          (rm === 'complete_award'
            ? schoolHeaderHtml('COMPLETE AWARD LIST — ' + st.term.toUpperCase() + ' (' + st.className + ' - ' + st.sectionName + ')') +
              '<table><thead><tr><th>Rank</th><th>Roll</th><th>Student</th>' + subs.map((s) => '<th>' + esc(s.name) + '</th>').join('') + '<th>Total</th><th>%</th><th>Grade</th><th>Status</th></tr></thead><tbody>' +
              (list.map((r) => '<tr><td>#' + r.rank + '</td><td>' + esc(r.rollNo) + '</td><td><strong>' + esc(r.studentName) + '</strong></td>' + subs.map((s) => '<td>' + (r.bySub[s.name] ? (r.bySub[s.name].absent ? 'A' : r.bySub[s.name].obtained) : '-') + '</td>').join('') + '<td><strong>' + r.obtained + '/' + r.total + '</strong></td><td>' + r.pct + '%</td><td>' + r.grade + '</td><td>' + badge(r.status) + '</td></tr>').join('') || '<tr><td colspan="' + (subs.length + 7) + '">No records.</td></tr>') + '</tbody></table>'
            : (rec
              ? schoolHeaderHtml((rm==='first_term'?'FIRST TERM':rm==='second_term'?'SECOND TERM':'FINAL TERM') + ' RESULT CARD') +
                '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:13px;margin-bottom:12px;">' +
                  '<div><strong>Student:</strong> ' + esc(rec.studentName) + '</div><div><strong>Roll No:</strong> ' + esc(rec.rollNo) + '</div><div><strong>FN:</strong> ' + esc(rec.fn || '-') + '</div>' +
                  '<div><strong>Father:</strong> ' + esc(rec.fatherName || '-') + '</div><div><strong>Class:</strong> ' + esc(rec.className + ' - ' + rec.sectionName) + '</div><div><strong>Position:</strong> #' + rec.rank + '</div>' +
                '</div>' +
                '<table><thead><tr><th>Subject</th><th>Total Marks</th><th>Obtained</th><th>Status</th></tr></thead><tbody>' +
                  subs.map((s) => { const m = rec.bySub[s.name]; return '<tr><td>' + esc(s.name) + '</td><td>' + s.total + '</td><td><strong>' + (m ? (m.absent ? 'A' : m.obtained) : '-') + '</strong></td><td>' + (m ? badge(m.absent ? 'Absent' : (num(m.obtained)>=s.pass?'Pass':'Fail')) : '-') + '</td></tr>'; }).join('') +
                '</tbody></table>' +
                '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px;text-align:center;">' +
                  '<div style="padding:10px;background:#f1f5f9;border-radius:8px;"><div style="font-size:11px;">TOTAL</div><div style="font-size:18px;font-weight:800;">' + rec.obtained + ' / ' + rec.total + '</div></div>' +
                  '<div style="padding:10px;background:#f1f5f9;border-radius:8px;"><div style="font-size:11px;">PERCENTAGE & GRADE</div><div style="font-size:18px;font-weight:800;">' + rec.pct + '% (' + rec.grade + ')</div></div>' +
                  '<div style="padding:10px;background:#f1f5f9;border-radius:8px;"><div style="font-size:11px;">STATUS</div><div style="margin-top:4px;">' + badge(rec.status) + '</div></div>' +
                '</div>' +
                '<div style="margin-top:12px;font-size:12.5px;"><strong>Remarks:</strong> ' + esc(rec.remarks || 'Good effort. Keep working hard! — اچھی کارکردگی، مزید محنت جاری رکھیں۔') + '</div>' +
                '<div style="display:flex;justify-content:space-between;margin-top:40px;font-size:12.5px;">' +
                  '<div style="border-top:1px solid #0f172a;padding-top:4px;min-width:160px;text-align:center;">Class Teacher</div>' +
                  '<div style="border-top:1px solid #0f172a;padding-top:4px;min-width:170px;text-align:center;"><strong>Muhammad Amin</strong><br>Principal Signature</div>' +
                '</div>'
              : '<p>Is term ke liye abhi koi result data mojood nahi.</p>')
          ) +
        '</div>';
    }

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<div><h2 style="margin:0;">5. Exam &amp; Result Management Module</h2><small style="color:#64748b;">' + esc(st.term) + ' &bull; ' + esc(st.className + ' — ' + st.sectionName) + ' &bull; ' + esc(todayDMY()) + '</small></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<select id="exTermSel" style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:6px;">' + termOpts + '</select>' +
            '<select id="exClsSel" style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:6px;">' + classOpts + '</select>' +
            '<select id="exSecSel" style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:6px;">' + secOpts + '</select>' +
            '<select id="exSubSel" style="padding:6px 9px;border:1px solid #cbd5e1;border-radius:6px;">' + subOpts + '</select>' +
          '</div>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px;">' +
          tabs.map(([id, l]) => '<button type="button" data-extab="' + id + '" style="padding:6px 10px;border-radius:6px;border:1px solid ' + (st.tab===id?'#1d4ed8':'#cbd5e1') + ';background:' + (st.tab===id?'#1d4ed8':'#f8fafc') + ';color:' + (st.tab===id?'#fff':'#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + l + '</button>').join('') +
        '</div>' +
        body +
      '</div>';

    const rer = () => window.renderExamModule(container);
    container.querySelectorAll('[data-extab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.extab; saveState(st); rer(); });
    container.querySelectorAll('[data-av]').forEach((b) => b.onclick = () => { st.awardView = b.dataset.av; saveState(st); rer(); });
    container.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { st.reportMode = b.dataset.rm; saveState(st); rer(); });
    container.querySelectorAll('[data-tlock]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.tlock);
      st.terms[idx].status = st.terms[idx].status === 'Locked' ? 'Active' : 'Locked';
      saveState(st); rer();
    });
    document.getElementById('exTermSel')?.addEventListener('change', (e) => { st.term = e.target.value; saveState(st); rer(); });
    document.getElementById('exClsSel')?.addEventListener('change', (e) => { st.className = e.target.value; st.sectionName = (PRESET_SECTIONS[st.className] || ['General'])[0]; saveState(st); rer(); });
    document.getElementById('exSecSel')?.addEventListener('change', (e) => { st.sectionName = e.target.value; saveState(st); rer(); });
    document.getElementById('exSubSel')?.addEventListener('change', (e) => { st.subjectName = e.target.value; saveState(st); rer(); });
    document.getElementById('exPrintBtn')?.addEventListener('click', () => window.print());
    document.getElementById('exAwEmpty')?.addEventListener('change', (e) => { st.awardEmpty = e.target.checked; saveState(st); rer(); });
    document.getElementById('exSlipSel')?.addEventListener('change', (e) => { st.selectedStudentId = e.target.value; saveState(st); rer(); });
    document.getElementById('exRepStu')?.addEventListener('change', (e) => { st.selectedStudentId = e.target.value; saveState(st); rer(); });
    document.getElementById('exSearch')?.addEventListener('input', (e) => { st.search = e.target.value; saveState(st); rer(); });
    document.getElementById('exOverride')?.addEventListener('change', (e) => { st.adminOverride = e.target.checked; saveState(st); rer(); });
'exShowAllStu'?.addEventListener('change', (e) => { st.showAllStudents = e.target.checked; saveState(st); rer(); });
    'exWaPhone'?.addEventListener('input', (e) => { st.waPhone = e.target.value; saveState(st); });
    document.getElementById('exTermForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      st.terms.push({ id: 't_' + Date.now(), name: String(fd.get('name')).trim(), start: String(fd.get('start')).trim(), end: String(fd.get('end')).trim(), status: String(fd.get('status')) });
      saveState(st); rer();
    });
    document.getElementById('exSubForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      st.subjects.push({ className: st.className, name: String(fd.get('name')).trim(), total: num(fd.get('total')) || 100, pass: num(fd.get('pass')) || 40, duration: String(fd.get('duration') || '2 Hours') });
      saveState(st); rer();
    });
    document.getElementById('exDsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      st.datesheet.push({ term: st.term, className: st.className, date: String(fd.get('date')), day: String(fd.get('day')), time: String(fd.get('time')), subject: String(fd.get('subject')), room: String(fd.get('room')) });
      saveState(st); rer();
    });
   document.getElementById('exAddManualRow')?.addEventListener('click', () => {
      const tbody = document.getElementById('exBulkBody');
      if (!tbody) return;
      const i = tbody.querySelectorAll('tr').length;
      const tr = document.createElement('tr');
      tr.setAttribute('data-row', String(i));
      tr.innerHTML =
        '<td><input name="roll_' + i + '" value="' + esc(st.className.replace(/\D/g, '') + '-' + String(i + 1).padStart(2, '0')) + '" required style="width:74px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td><input name="name_' + i + '" placeholder="Student Name" required style="min-width:150px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td><input name="father_' + i + '" placeholder="Father" style="width:120px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td><input name="fn_' + i + '" placeholder="LZ0001" style="width:84px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td><input type="number" name="obt_' + i + '" min="0" max="' + (num(subObj.total) || 100) + '" step="any" style="width:86px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td style="text-align:center;"><input type="checkbox" name="abs_' + i + '"></td>' +
        '<td><input name="rem_' + i + '" placeholder="Remarks" style="width:130px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;"></td>' +
        '<td>' + badge('DRAFT') + '</td>';
      tbody.appendChild(tr);
    });

    document.getElementById('exBulkForm')?.querySelectorAll('input[type="checkbox"][name^="abs_"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const tr = cb.closest('tr');
        const obtInp = tr ? tr.querySelector('input[type="number"]') : null;
        if (obtInp) {
          obtInp.disabled = cb.checked;
          if (cb.checked) obtInp.value = '';
        }
      });
    });

    document.getElementById('exBulkForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isLocked) return;
      const mode = (e.submitter && e.submitter.dataset.mode) || 'draft';
      const lockMarks = mode === 'lock';
      const subObj = subs.find((s) => s.name === st.subjectName) || subs[0];
      const maxMarks = num(subObj.total) || 100;
      const rows = Array.from(document.querySelectorAll('#exBulkBody tr'));

      for (const tr of rows) {
        const i = tr.getAttribute('data-row');
        const abs = Boolean(tr.querySelector('[name="abs_' + i + '"]')?.checked);
        const rawObt = tr.querySelector('[name="obt_' + i + '"]')?.value;
        if (!abs && rawObt !== '' && num(rawObt) > maxMarks) {
          alert('Obtained marks cannot exceed ' + maxMarks + ' for ' + subObj.name + '.');
          return;
        }
      }

      const savedBatch = [];
      for (const tr of rows) {
        const i = tr.getAttribute('data-row');
        const rollNo = String(tr.querySelector('[name="roll_' + i + '"]')?.value || '').trim();
        const studentName = String(tr.querySelector('[name="name_' + i + '"]')?.value || '').trim();
        if (!studentName) continue;
        const fatherName = String(tr.querySelector('[name="father_' + i + '"]')?.value || '').trim();
        const fn = String(tr.querySelector('[name="fn_' + i + '"]')?.value || '').trim();
        const absent = Boolean(tr.querySelector('[name="abs_' + i + '"]')?.checked);
        const obtained = absent ? 0 : Math.min(num(tr.querySelector('[name="obt_' + i + '"]')?.value), maxMarks);
        const remarks = String(tr.querySelector('[name="rem_' + i + '"]')?.value || '').trim();

        const idxExisting = (st.marks || []).findIndex((m) =>
          m.term === st.term && m.className === st.className && m.sectionName === st.sectionName &&
          m.subject === subObj.name && String(m.rollNo) === rollNo
        );
        const prevAudit = idxExisting >= 0 ? (st.marks[idxExisting].audit || []) : [];
        const record = {
          id: idxExisting >= 0 ? st.marks[idxExisting].id : ('m_' + Date.now() + '_' + i),
          term: st.term, className: st.className, sectionName: st.sectionName,
          rollNo, studentName, fatherName, fn,
          subject: subObj.name, obtained, total: maxMarks, absent, remarks,
          locked: lockMarks,
          audit: prevAudit.concat([(lockMarks ? 'Locked' : 'Draft saved') + ' on ' + todayDMY()])
        };
        if (idxExisting >= 0) st.marks[idxExisting] = record;
        else st.marks.unshift(record);
        savedBatch.push(record);
      }

      saveState(st);
      for (const row of savedBatch) {
        try {
          await fetch('/?api=save&table=results', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              table: 'results',
              payload: {
                student_name: row.studentName,
                class_name: row.className,
                marks: row.obtained,
                total: row.total,
                grade: gradeOf(row.total ? (row.obtained / row.total) * 100 : 0)
              }
            })
          });
        } catch (_) {}
      }
      st.tab = 'view';
      saveState(st);
      rer();
    });    container.querySelectorAll('[data-upd]').forEach((b) => b.onclick = () => {
      const id = b.dataset.upd;
      const m = st.marks.find((x) => String(x.id) === String(id));
      if (!m) return;
      if (isLocked) { alert('Term locked hai! Pehle Admin Override ON karein.'); return; }
      const newObt = num(document.getElementById('upd_obt_' + id)?.value);
      const newAbs = Boolean(document.getElementById('upd_abs_' + id)?.checked);
      const note = document.getElementById('upd_note_' + id)?.value || ('Updated on ' + todayDMY());
      m.obtained = newAbs ? 0 : Math.min(newObt, num(m.total));
      m.absent = newAbs;
      m.audit = (m.audit || []).concat([note + ' (' + todayDMY() + ')']);
      saveState(st); rer();
    });
  };
})();
`;
app.use((req, res, next) => {
  if (req.path === '/exam-module-inline.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    return res.send(EXAM_MODULE_JS);
  };
  next();
});

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});

// ============================================================================
// ATTENDANCE & REPORTS BACKEND API (/api/attendance/:action)
// ============================================================================
app.all('/api/attendance/:action', async (req, res) => {
  const action = String(req.params.action || '').trim();
  if (!supabase) {
    return res.status(500).json({ ok: false, error: 'Supabase is not configured.' });
  }

  try {
    if (action === 'bundle' && req.method === 'GET') {
      const targetDate = req.query.date || new Date().toISOString().slice(0, 10);
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

      const [studentsRes, familiesRes, staffRes, stuAttRes, staffAttRes, leavesRes, recentRes] = await Promise.all([
        supabase.from('students').select('*').eq('is_deleted', false).order('full_name', { ascending: true }),
        supabase.from('families').select('*').eq('is_deleted', false),
        supabase.from('staff').select('*').order('full_name', { ascending: true }),
        supabase.from('student_attendance').select('*').eq('attendance_date', targetDate),
        supabase.from('staff_attendance').select('*').eq('attendance_date', targetDate),
        supabase.from('leave_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('student_attendance').select('*').gte('attendance_date', sevenDaysAgo).lte('attendance_date', targetDate)
      ]);

      return res.json({
        ok: true,
        date: targetDate,
        students: studentsRes.data || [],
        families: familiesRes.data || [],
        staff: staffRes.data || [],
        studentAttendance: stuAttRes.data || [],
        staffAttendance: staffAttRes.data || [],
        leaves: leavesRes.data || [],
        recentAttendance: recentRes.data || []
      });
    }

    if (action === 'save_student_attendance' && req.method === 'POST') {
      const { date, records, marked_by } = req.body || {};
      if (!date || !Array.isArray(records)) {
        return res.status(400).json({ ok: false, error: 'Date and records array are required.' });
      }

      const rows = records.map((r) => ({
        student_id: r.student_id,
        class_name: r.class_name || '',
        section_name: r.section_name || '',
        attendance_date: date,
        status: r.status || 'Present',
        remarks: r.remarks || '',
        marked_by: marked_by || 'Admin',
        updated_at: new Date().toISOString()
      }));

      const { error } = await supabase
        .from('student_attendance')
        .upsert(rows, { onConflict: 'student_id,attendance_date' });

      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, message: `Saved attendance for ${rows.length} students.` });
    }

    return res.status(404).json({ ok: false, error: `Unknown attendance action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Attendance server error' });
  }
});

// ============================================================================
// ADMISSION MANAGEMENT BACKEND API (/api/admission/:action)
// ============================================================================
const normalizePkWhatsApp = (raw) => {
  const cleaned = String(raw || '').trim().replace(/[\s()\-]/g, '');
  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (/^03\d{9}$/.test(digits)) digits = '92' + digits.slice(1);
  return { valid: /^923\d{9}$/.test(digits), value: digits };
};

app.all('/api/admission/:action', async (req, res) => {
  const action = String(req.params.action || '').trim();
  const actorRole = String(req.headers['x-user-role'] || 'Admin').trim();
  const actorName = String(req.headers['x-user-name'] || actorRole).trim();

  if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });

  try {
    if (action === 'overview' && req.method === 'GET') {
      const [sessionsRes, seatsRes, familiesRes, studentsRes, parentageRes, appsRes, testsRes, interviewsRes, docsRes, feesRes] = await Promise.all([
        supabase.from('academic_sessions').select('*').order('opening_date', { ascending: false }),
        supabase.from('class_seat_capacity').select('*').order('class_name', { ascending: true }),
        supabase.from('families').select('*').eq('is_deleted', false).order('family_number', { ascending: true }),
        supabase.from('students').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
        supabase.from('student_parentage').select('*'),
        supabase.from('admission_applications').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
        supabase.from('admission_tests').select('*'),
        supabase.from('admission_interviews').select('*'),
        supabase.from('admission_documents').select('*'),
        supabase.from('admission_fee_records').select('*').order('created_at', { ascending: false })
      ]);

      return res.json({
        ok: true,
        sessions: sessionsRes.data || [],
        seats: seatsRes.data || [],
        families: familiesRes.data || [],
        students: studentsRes.data || [],
        parentage: parentageRes.data || [],
        applications: appsRes.data || [],
        tests: testsRes.data || [],
        interviews: interviewsRes.data || [],
        documents: docsRes.data || [],
        feeRecords: feesRes.data || []
      });
    }

    if (action === 'submit_application' && req.method === 'POST') {
      const b = req.body || {};
      const fMobCheck = normalizePkWhatsApp(b.father_mobile);
      if (!fMobCheck.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid Father Mobile. Use 03XXXXXXXXX or 923XXXXXXXXX.' });
      }

      let familyId = b.family_id || null;
      if (!familyId) {
        const { data: allFams } = await supabase.from('families').select('family_number');
        let maxNum = 0;
        (allFams || []).forEach((f) => {
          const m = /^FN-(\d+)$/i.exec(String(f.family_number || '').trim());
          if (m && parseInt(m[1], 10) > maxNum) maxNum = parseInt(m[1], 10);
        });
        const newFn = 'FN-' + String(maxNum + 1).padStart(3, '0');
        const { data: createdFam, error: famErr } = await supabase
          .from('families')
          .insert({
            family_number: newFn,
            household_head_name: String(b.father_name).trim(),
            primary_contact: fMobCheck.value,
            whatsapp_number: fMobCheck.value,
            household_address: String(b.present_address).trim(),
            created_by: actorName
          })
          .select()
          .single();
        if (famErr) return res.status(400).json({ ok: false, error: famErr.message });
        familyId = createdFam.id;
      }

      const appNo = 'ADM-' + new Date().getFullYear() + '-' + String(Math.floor(1000 + Math.random() * 9000));
      const { data: appRow, error: appErr } = await supabase
        .from('admission_applications')
        .insert({
          application_no: appNo,
          session_id: b.session_id || null,
          family_id: familyId,
          student_full_name: String(b.student_full_name).trim(),
          student_urdu_name: String(b.student_urdu_name || '').trim(),
          gender: b.gender || 'Male',
          dob: b.dob,
          b_form_number: String(b.b_form_number || '').trim(),
          present_address: String(b.present_address).trim(),
          father_name: String(b.father_name).trim(),
          father_cnic: String(b.father_cnic || '').trim(),
          father_mobile: fMobCheck.value,
          father_whatsapp: fMobCheck.value,
          mother_name: String(b.mother_name || '').trim(),
          mother_mobile: String(b.mother_mobile || '').trim(),
          applying_class: String(b.applying_class || 'Play Group').trim(),
          applying_section: String(b.applying_section || 'Butterfly').trim(),
          emergency_contact_name: String(b.emergency_contact_name || '').trim(),
          emergency_relation: String(b.emergency_relation || '').trim(),
          emergency_phone: String(b.emergency_phone || '').trim(),
          status: 'Application Submitted',
          created_by: actorName
        })
        .select()
        .single();

      if (appErr) return res.status(400).json({ ok: false, error: appErr.message });
      return res.json({ ok: true, application: appRow });
    }

    if (action === 'update_status' && req.method === 'POST') {
      const { application_id, status } = req.body || {};
      const { data, error } = await supabase
        .from('admission_applications')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', application_id)
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, application: data });
    }

    if (action === 'confirm_admission' && req.method === 'POST') {
      const { application_id, class_name, section_name } = req.body || {};
      const { data: appObj } = await supabase.from('admission_applications').select('*').eq('id', application_id).single();
      if (!appObj) return res.status(404).json({ ok: false, error: 'Application not found.' });
      if (appObj.student_id) return res.json({ ok: true, student_id: appObj.student_id });

      const { data: allSt } = await supabase.from('students').select('student_code');
      let maxCode = 0;
      (allSt || []).forEach((s) => {
        const m = /^STU-(\d+)$/i.exec(String(s.student_code || '').trim());
        if (m && parseInt(m[1], 10) > maxCode) maxCode = parseInt(m[1], 10);
      });
      const studentCode = 'STU-' + String(maxCode + 1).padStart(4, '0');
      const admNo = 'TLZ-' + new Date().getFullYear() + '-' + String(maxCode + 1).padStart(4, '0');

      const { data: createdStudent, error: stErr } = await supabase
        .from('students')
        .insert({
          student_code: studentCode,
          admission_no: admNo,
          family_id: appObj.family_id,
          full_name: appObj.student_full_name,
          urdu_name: appObj.student_urdu_name,
          gender: appObj.gender,
          dob: appObj.dob,
          b_form_number: appObj.b_form_number,
          class_name: class_name || appObj.applying_class,
          section_name: section_name || appObj.applying_section,
          address: appObj.present_address,
          status: 'Active',
          admission_date: new Date().toISOString().slice(0, 10),
          created_by: actorName
        })
        .select()
        .single();

      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      await supabase.from('student_parentage').insert({
        student_id: createdStudent.id,
        family_id: appObj.family_id,
        father_name: appObj.father_name,
        father_cnic: appObj.father_cnic,
        father_mobile: appObj.father_mobile,
        father_whatsapp: appObj.father_whatsapp,
        mother_name: appObj.mother_name,
        mother_mobile: appObj.mother_mobile,
        emergency_contact_name: appObj.emergency_contact_name,
        emergency_relation: appObj.emergency_relation,
        emergency_phone: appObj.emergency_phone
      });

      await supabase
        .from('admission_applications')
        .update({ student_id: createdStudent.id, status: 'Admission Confirmed', confirmed_at: new Date().toISOString() })
        .eq('id', appObj.id);

      return res.json({ ok: true, student: createdStudent });
    }

    return res.status(404).json({ ok: false, error: `Unknown admission action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Admission server error' });
  }
});

// ============================================================================
// FEE MANAGEMENT BACKEND API (/api/fee & /api/fee/:action)
// ============================================================================
async function recalculateStudentFeeAccount(studentId) {
  if (!supabase || !studentId) return;
  const { data: stBills } = await supabase.from('fee_bills').select('*').eq('student_id', studentId).neq('status', 'Cancelled');
  const list = stBills || [];
  const totalBilled = list.reduce((s, b) => s + Number(b.gross_amount || 0), 0);
  const totalDiscount = list.reduce((s, b) => s + Number(b.discount_amount || 0), 0);
  const totalNet = list.reduce((s, b) => s + Number(b.net_payable || 0), 0);
  const totalPaid = list.reduce((s, b) => s + Number(b.paid_amount || 0), 0);
  const totalBalance = list.reduce((s, b) => s + Number(b.balance_amount || 0), 0);

  const status = totalBalance <= 0 && totalNet > 0 ? 'Paid' : totalPaid > 0 ? 'Partially Paid' : 'Unpaid';
  await supabase.from('student_fee_accounts').upsert(
    {
      student_id: studentId,
      total_billed: totalBilled,
      total_discount: totalDiscount,
      total_net_payable: totalNet,
      total_paid: totalPaid,
      outstanding_balance: totalBalance,
      status,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'student_id' }
  );
}

app.post('/api/fee', async (req, res) => {
  if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });
  try {
    const b = req.body || {};
    if (b.action === 'generate_challans') {
      const monthKey = String(b.month_key || new Date().toISOString().slice(0, 7)).trim();
      const dueDate = String(b.due_date || '').trim();
      const classFilter = String(b.class_name || 'All').trim();
      const sectionFilter = String(b.section_name || 'All').trim();
      const includeFirstTime = Boolean(b.include_first_time);
      const includeArrears = Boolean(b.include_arrears);

      const [{ data: classesRows }, { data: feeHeadsRows }, { data: structsRows }] = await Promise.all([
        supabase.from('classes').select('*'),
        supabase.from('fee_heads').select('*'),
        supabase.from('class_fee_structures').select('*')
      ]);

      const classById = new Map((classesRows || []).map((c) => [String(c.id), c]));
      const headTypeById = new Map(
        (feeHeadsRows || []).map((h) => [
          String(h.id),
          String(h.head_type || h.category || h.name || '').toLowerCase()
        ])
      );

      const classFeeMap = new Map();
      (structsRows || []).forEach((row) => {
        const cid = String(row.class_id || '');
        const amt = Number(row.amount || 0);
        if (!cid || amt <= 0) return;

        const headDesc = headTypeById.get(String(row.fee_head_id || '')) || '';
        const isOneTime =
          headDesc.includes('admission') ||
          headDesc.includes('registration') ||
          headDesc.includes('security');

        if (isOneTime && !includeFirstTime) return;
        classFeeMap.set(cid, (classFeeMap.get(cid) || 0) + amt);
      });

      let q = supabase.from('students').select('*').eq('is_deleted', false);
      if (classFilter && classFilter.toLowerCase() !== 'all') q = q.eq('class_name', classFilter);
      if (sectionFilter && sectionFilter.toLowerCase() !== 'all') q = q.eq('section_name', sectionFilter);

      const { data: targetStudents, error: stErr } = await q;
      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      const billsToInsert = [];
      for (let i = 0; i < (targetStudents || []).length; i++) {
        const st = targetStudents[i];
        let matchedClassId = st.class_id ? String(st.class_id) : '';

        if (!matchedClassId && (classesRows || []).length) {
          const foundCls = (classesRows || []).find((c) => {
            const cName = String(c.class_name || c.name || '').trim().toLowerCase();
            const sName = String(c.section_name || c.section || '').trim().toLowerCase();
            const stCls = String(st.class_name || '').trim().toLowerCase();
            const stSec = String(st.section_name || '').trim().toLowerCase();
            return cName === stCls && (!sName || !stSec || sName === stSec);
          });
          if (foundCls) matchedClassId = String(foundCls.id);
        }

        let baseAmt = matchedClassId ? classFeeMap.get(matchedClassId) || 0 : 0;
        if (!baseAmt && (structsRows || []).length) {
          const clsInfo = classById.get(matchedClassId);
          if (clsInfo?.id && classFeeMap.has(String(clsInfo.id))) {
            baseAmt = classFeeMap.get(String(clsInfo.id)) || 0;
          }
        }

        let arrearsAmt = 0;
        if (includeArrears) {
          const { data: prevUnpaid } = await supabase
            .from('fee_bills')
            .select('balance_amount')
            .eq('student_id', st.id)
            .gt('balance_amount', 0);
          arrearsAmt = (prevUnpaid || []).reduce((s, r) => s + Number(r.balance_amount || 0), 0);
        }

        const feeAmt = baseAmt + arrearsAmt;
        if (feeAmt <= 0) continue;

        billsToInsert.push({
          bill_no: `CHL-${monthKey.replace('-', '')}-${String(st.id).slice(0, 6)}-${i + 1}`,
          student_id: st.id,
          family_id: st.family_id || null,
          billing_month: monthKey,
          due_date: dueDate || null,
          gross_amount: feeAmt,
          discount_amount: 0,
          net_payable: feeAmt,
          paid_amount: 0,
          balance_amount: feeAmt,
          status: 'Unpaid'
        });
      }

      if (!billsToInsert.length) {
        return res.json({ ok: true, created: 0, message: 'No matching students found.' });
      }

      const { data: inserted, error: insErr } = await supabase.from('fee_bills').insert(billsToInsert).select();
      if (insErr) return res.status(400).json({ ok: false, error: insErr.message });

      for (const st of targetStudents || []) {
        await recalculateStudentFeeAccount(st.id);
      }

      return res.json({ ok: true, created: (inserted || []).length });
    }

    return res.status(400).json({ ok: false, error: 'Unsupported fee action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Fee API error' });
  }
});

app.all('/api/fee/:action', async (req, res) => {
  const action = String(req.params.action || '').trim();
  const actorRole = String(req.headers['x-user-role'] || 'Accountant').trim();
  if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });

  try {
    if (action === 'overview' && req.method === 'GET') {
      const [sessionsRes, familiesRes, studentsRes, parentageRes, headsRes, structRes, accRes, billsRes, payRes, allocRes] = await Promise.all([
        supabase.from('academic_sessions').select('*').order('opening_date', { ascending: false }),
        supabase.from('families').select('*').eq('is_deleted', false).order('family_number', { ascending: true }),
        supabase.from('students').select('*').eq('is_deleted', false).order('full_name', { ascending: true }),
        supabase.from('student_parentage').select('*'),
        supabase.from('fee_heads').select('*').eq('is_active', true),
        supabase.from('class_fee_structures').select('*'),
        supabase.from('student_fee_accounts').select('*'),
        supabase.from('fee_bills').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_payments').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_payment_allocations').select('*')
      ]);

      return res.json({
        ok: true,
        sessions: sessionsRes.data || [],
        families: familiesRes.data || [],
        students: studentsRes.data || [],
        parentage: parentageRes.data || [],
        feeHeads: headsRes.data || [],
        feeStructures: structRes.data || [],
        accounts: accRes.data || [],
        bills: billsRes.data || [],
        payments: payRes.data || [],
        allocations: allocRes.data || []
      });
    }

    if (action === 'collect_payment' && req.method === 'POST') {
      const b = req.body || {};
      const amtReceived = Number(b.amount_received ?? b.amount_paid ?? 0);
      if (amtReceived <= 0) return res.status(400).json({ ok: false, error: 'Amount must be > 0.' });

      let studentId = b.student_id || b.studentId || null;
      let familyId = b.family_id || b.familyId || null;
      const billId = b.bill_id || b.billId || null;
      const billNo = b.bill_no || b.billNo || null;

      if (!studentId && (billId || billNo)) {
        let q = supabase.from('fee_bills').select('student_id, family_id');
        q = billId ? q.eq('id', billId) : q.eq('bill_no', billNo);
        const { data: billRow } = await q.maybeSingle();
        if (billRow?.student_id) studentId = billRow.student_id;
        if (!familyId && billRow?.family_id) familyId = billRow.family_id;
      }

      if (!studentId) {
        return res.status(400).json({ ok: false, error: 'student_id is required.' });
      }

      const receiptNo = 'RCP-' + new Date().getFullYear() + '-' + String(Math.floor(100000 + Math.random() * 900000));
      const { data: payRow, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_no: receiptNo,
          student_id: studentId,
          family_id: familyId,
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          amount_paid: amtReceived,
          amount_received: amtReceived,
          payment_method: b.payment_method || 'Cash',
          status: 'Posted',
          received_by: actorRole
        })
        .select()
        .single();

      if (pErr) return res.status(400).json({ ok: false, error: pErr.message });

      if (studentId) {
        let rem = amtReceived;
        const { data: openBills } = await supabase
          .from('fee_bills')
          .select('*')
          .eq('student_id', studentId)
          .gt('balance_amount', 0)
          .order('billing_month', { ascending: true });

        for (const ob of openBills || []) {
          if (rem <= 0) break;
          const take = Math.min(rem, Number(ob.balance_amount || 0));
          const newPaid = Number(ob.paid_amount || 0) + take;
          const newBal = Math.max(0, Number(ob.net_payable || 0) - newPaid);
          await supabase
            .from('fee_bills')
            .update({ paid_amount: newPaid, balance_amount: newBal, status: newBal <= 0 ? 'Paid' : 'Partially Paid' })
            .eq('id', ob.id);

          await supabase.from('fee_payment_allocations').insert({
            payment_id: payRow.id,
            student_id: studentId,
            bill_id: ob.id,
            allocated_amount: take,
            allocation_type: 'bill_payment'
          });
          rem -= take;
        }
        await recalculateStudentFeeAccount(studentId);
      }

      return res.json({ ok: true, payment: payRow, receipt_no: receiptNo });
    }

    return res.status(404).json({ ok: false, error: `Unknown fee action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Fee server error' });
  }
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;

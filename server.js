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
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; }
      .topbar, .nav, #navButtons, .no-print, #feeTabPanel > div > strong, #feeActionMsg, #collectFeeForm,
      .card > div:first-child, .card > div:nth-child(2), .card > div:nth-child(5), .card > h4, .card > table { display: none !important; }
      #feePrintableArea, #feeLedgerPrintableArea, #startMonthSlipWrap, #startMonthSlipPrintable, #classBatchSlipWrap, #studentSingleSlipWrap, #familyChallanWrap {
        display: block !important; visibility: visible !important; position: static !important; width: 100% !important; margin: 0 !important; padding: 0 !important; border: none !important; box-shadow: none !important;
      }
      #feePrintableArea *, #feeLedgerPrintableArea *, #startMonthSlipWrap *, #startMonthSlipPrintable *, #classBatchSlipWrap *, #studentSingleSlipWrap *, #familyChallanWrap * { visibility: visible !important; }
      #tlz-receipt-modal[style*="display: flex"], #tlz-receipt-modal[style*="display: block"] { display: block !important; visibility: visible !important; position: fixed !important; inset: 0 !important; background: #fff !important; }
      #tlz-receipt-modal[style*="display: flex"] *, #tlz-receipt-modal[style*="display: block"] * { visibility: visible !important; }
    }
  </style>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    .tlz-urdu-slip { font-family: 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', Tahoma, Arial, sans-serif; direction: rtl; text-align: right; line-height: 2.1; font-size: 13px; }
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
  <script src="/exam-module.js"></script>
</body>
</html>`);
});
const MODULE_RENDERER_JS = `
(function () {
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtDate(val) {
    if (!val) return todayDDMMYYYY();
    const s = String(val).trim();
    if (/^\\d{2}-\\d{2}-\\d{4}$/.test(s)) return s;
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return dd + '-' + mm + '-' + yyyy;
  }

  async function saveRows(table, payload) {
    const res = await fetch('/?api=save&table=' + encodeURIComponent(table), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table, payload })
    });
    const json = await res.json();
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || ('Failed to save ' + table));
    }
    return json;
  }

  async function deleteRow(table, id) {
    const res = await fetch('/?api=delete&table=' + encodeURIComponent(table), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table, id })
    });
    const json = await res.json();
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || ('Failed to delete from ' + table));
    }
    return json;
  }

  async function loadSettings() {
    const res = await fetch('/api/settings');
    const json = await res.json();
    return (json && json.settings) || {};
  }

  function renderDashboard(container, students, staff, fees, attendance) {
    const totalStudents = students.length;
    const totalStaff = staff.length;
    const totalFee = fees.reduce((acc, r) => acc + num(r.amount || r.fee_amount || r.total_fee), 0);
    const presentCount = attendance.filter((r) => String(r.status || '').toLowerCase() === 'present').length;

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Dashboard Overview</h3>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">' +
          '<div class="card" style="margin:0"><strong>Total Students</strong><div style="font-size:24px;font-weight:800">' + totalStudents + '</div></div>' +
          '<div class="card" style="margin:0"><strong>Total Staff</strong><div style="font-size:24px;font-weight:800">' + totalStaff + '</div></div>' +
          '<div class="card" style="margin:0"><strong>Fee Records Sum</strong><div style="font-size:24px;font-weight:800">Rs. ' + totalFee.toLocaleString() + '</div></div>' +
          '<div class="card" style="margin:0"><strong>Present Entries</strong><div style="font-size:24px;font-weight:800">' + presentCount + '</div></div>' +
        '</div>' +
      '</div>';
  }

  function renderAdmission(container, students, appState) {
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Student Admission & Directory</h3>' +
        '<form id="admForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px">' +
          '<input name="name" placeholder="Student Name" required />' +
          '<input name="father_name" placeholder="Father Name" />' +
          '<input name="class_name" placeholder="Class (e.g. Class 5)" required />' +
          '<input name="family_code" placeholder="Family ID (e.g. LZ0001)" />' +
          '<input name="phone" placeholder="WhatsApp / Phone" />' +
          '<button type="submit">Save Student</button>' +
        '</form>' +
        '<div id="admMsg"></div>' +
        '<table><thead><tr><th>Name</th><th>Father</th><th>Class</th><th>Family ID</th><th>Phone</th><th>Action</th></tr></thead><tbody>' +
          students.map((s) =>
            '<tr>' +
              '<td>' + esc(s.name || s.student_name || '') + '</td>' +
              '<td>' + esc(s.father_name || '') + '</td>' +
              '<td>' + esc(s.class_name || s.class || '') + '</td>' +
              '<td>' + esc(s.family_code || s.family_id || '') + '</td>' +
              '<td>' + esc(s.phone || s.whatsapp || '') + '</td>' +
              '<td><button type="button" data-del-student="' + esc(s.id) + '">Delete</button></td>' +
            '</tr>'
          ).join('') +
        '</tbody></table>' +
      '</div>';

    const form = document.getElementById('admForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const row = {
          name: String(fd.get('name') || '').trim(),
          father_name: String(fd.get('father_name') || '').trim(),
          class_name: String(fd.get('class_name') || '').trim(),
          family_code: String(fd.get('family_code') || '').trim(),
          phone: String(fd.get('phone') || '').trim()
        };
        await saveRows('students', row);
        document.getElementById('admMsg').textContent = 'Saved.';
        renderActiveModule(appState.activeKey);
      });
    }

    container.querySelectorAll('[data-del-student]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteRow('students', btn.getAttribute('data-del-student'));
        renderActiveModule(appState.activeKey);
      });
    });
  }

  function renderAttendance(container, students, attendance, appState) {
    const classes = Array.from(new Set(students.map((s) => s.class_name || s.class || '').filter(Boolean)));
    if (!appState.attSelectedClass && classes.length) appState.attSelectedClass = classes[0];
    const dateVal = appState.attSelectedDate || new Date().toISOString().slice(0, 10);

    const filtered = students.filter((s) => {
      const cls = s.class_name || s.class || '';
      return !appState.attSelectedClass || cls === appState.attSelectedClass;
    });

    const statusMap = {};
    attendance.forEach((a) => {
      if (String(a.date || '').slice(0, 10) === dateVal) {
        statusMap[String(a.student_id || '')] = a.status || 'Present';
      }
    });

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Daily Attendance</h3>' +
        '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
          '<select id="attClassSel">' +
            '<option value="">All Classes</option>' +
            classes.map((c) => '<option value="' + esc(c) + '"' + (c === appState.attSelectedClass ? ' selected' : '') + '>' + esc(c) + '</option>').join('') +
          '</select>' +
          '<input id="attDateInp" type="date" value="' + esc(dateVal) + '" />' +
          '<button type="button" id="attSaveBtn">Save Attendance</button>' +
        '</div>' +
        '<div id="attMsg"></div>' +
        '<table><thead><tr><th>Student</th><th>Class</th><th>Status</th></tr></thead><tbody>' +
          filtered.map((s) => {
            const cur = statusMap[String(s.id)] || 'Present';
            return '<tr>' +
              '<td>' + esc(s.name || s.student_name || '') + '</td>' +
              '<td>' + esc(s.class_name || s.class || '') + '</td>' +
              '<td>' +
                '<select class="att-status" data-sid="' + esc(s.id) + '">' +
                  ['Present', 'Absent', 'Leave'].map((st) => '<option value="' + st + '"' + (cur === st ? ' selected' : '') + '>' + st + '</option>').join('') +
                '</select>' +
              '</td>' +
            '</tr>';
          }).join('') +
        '</tbody></table>' +
      '</div>';

    document.getElementById('attClassSel').addEventListener('change', (e) => {
      appState.attSelectedClass = e.target.value;
      renderActiveModule('attendance');
    });
    document.getElementById('attDateInp').addEventListener('change', (e) => {
      appState.attSelectedDate = e.target.value;
      renderActiveModule('attendance');
    });
    document.getElementById('attSaveBtn').addEventListener('click', async () => {
      const rows = Array.from(container.querySelectorAll('.att-status')).map((sel) => ({
        student_id: sel.getAttribute('data-sid'),
        class_name: appState.attSelectedClass || '',
        date: dateVal,
        status: sel.value
      }));
      if (!rows.length) return;
      await saveRows('attendance', rows);
      document.getElementById('attMsg').textContent = 'Attendance saved (' + fmtDate(dateVal) + ').';
    });
  }

  function renderFeeCollection(container, students, fees, appState) {
    const totalDues = fees.reduce((acc, r) => acc + num(r.amount || r.fee_amount), 0);
    const totalPaid = fees.reduce((acc, r) => acc + num(r.paid_amount), 0);
    const balance = Math.max(0, totalDues - totalPaid);

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Fee Collection & Ledger</h3>' +
        '<div id="feeTabPanel" class="tlz-ledger-sheet">' +
          '<div class="tlz-ledger-banner">' +
            '<h3>The Learning Zone School</h3>' +
            '<p>Student Fee Ledger & Summary — Date: ' + esc(todayDDMMYYYY()) + '</p>' +
          '</div>' +
          '<div class="tlz-ledger-body">' +
            '<div class="tlz-ledger-cards">' +
              '<div class="tlz-ledger-card dues"><div class="tlz-ledger-card-label">TOTAL DUES</div><div class="tlz-ledger-card-val">Rs. ' + totalDues.toLocaleString() + '</div></div>' +
              '<div class="tlz-ledger-card paid"><div class="tlz-ledger-card-label">TOTAL PAID</div><div class="tlz-ledger-card-val">Rs. ' + totalPaid.toLocaleString() + '</div></div>' +
              '<div class="tlz-ledger-card balance"><div class="tlz-ledger-card-label">BALANCE</div><div class="tlz-ledger-card-val">Rs. ' + balance.toLocaleString() + '</div>' + (balance === 0 ? '<div class="tlz-settled-pill">SETTLED</div>' : '') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<form id="collectFeeForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:16px">' +
          '<select name="student_id" required>' +
            '<option value="">Select Student</option>' +
            students.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name || s.student_name || s.id) + '</option>').join('') +
          '</select>' +
          '<input name="month_label" placeholder="Month (e.g. Dec 2026)" required />' +
          '<input name="amount" type="number" placeholder="Fee Amount" required />' +
          '<input name="paid_amount" type="number" placeholder="Paid Amount" required />' +
          '<button type="submit">Record Fee</button>' +
        '</form>' +
        '<div id="feeActionMsg"></div>' +
        '<div id="feePrintableArea">' +
          '<table class="tlz-ledger-table" style="margin-top:14px"><thead><tr><th>Student</th><th>Month</th><th>Amount</th><th>Paid</th><th>Date</th></tr></thead><tbody>' +
            fees.map((f) =>
              '<tr>' +
                '<td>' + esc(f.student_name || f.student_id || '') + '</td>' +
                '<td>' + esc(f.month_label || f.month || '') + '</td>' +
                '<td>' + num(f.amount) + '</td>' +
                '<td>' + num(f.paid_amount) + '</td>' +
                '<td>' + esc(fmtDate(f.created_at || f.date)) + '</td>' +
              '</tr>'
            ).join('') +
          '</tbody></table>' +
        '</div>' +
      '</div>';

    const form = document.getElementById('collectFeeForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const sid = String(fd.get('student_id') || '');
        const st = students.find((x) => String(x.id) === sid);
        await saveRows('fee_ledger', {
          student_id: sid,
          student_name: st ? (st.name || st.student_name || '') : sid,
          month_label: String(fd.get('month_label') || '').trim(),
          amount: num(fd.get('amount')),
          paid_amount: num(fd.get('paid_amount')),
          date: new Date().toISOString().slice(0, 10)
        });
        document.getElementById('feeActionMsg').textContent = 'Fee recorded.';
        renderActiveModule('fee_collection');
      });
    }
  }

  function renderSimpleTableModule(container, title, table, rows, fields, appState) {
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">' + esc(title) + '</h3>' +
        '<form id="genericForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px">' +
          fields.map((f) => '<input name="' + esc(f) + '" placeholder="' + esc(f) + '" required />').join('') +
          '<button type="submit">Add Record</button>' +
        '</form>' +
        '<table><thead><tr>' + fields.map((f) => '<th>' + esc(f) + '</th>').join('') + '<th>Action</th></tr></thead><tbody>' +
          rows.map((r) =>
            '<tr>' +
              fields.map((f) => '<td>' + esc(r[f] || '') + '</td>').join('') +
              '<td><button type="button" data-del="' + esc(r.id) + '">Delete</button></td>' +
            '</tr>'
          ).join('') +
        '</tbody></table>' +
      '</div>';

    const form = document.getElementById('genericForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const obj = {};
        fields.forEach((f) => { obj[f] = String(fd.get(f) || '').trim(); });
        await saveRows(table, obj);
        renderActiveModule(appState.activeKey);
      });
    }
    container.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteRow(table, btn.getAttribute('data-del'));
        renderActiveModule(appState.activeKey);
      });
    });
  }

  function renderSettings(container, settings) {
    const s = Object.assign({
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
    }, settings || {});

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">School Settings & Branding</h3>' +
        '<form id="settingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">' +
          '<input name="school_name" value="' + esc(s.school_name) + '" placeholder="School Name" />' +
          '<input name="system_label" value="' + esc(s.system_label) + '" placeholder="System Label" />' +
          '<input name="campus_location" value="' + esc(s.campus_location) + '" placeholder="Campus Location" />' +
          '<input name="phone" value="' + esc(s.phone) + '" placeholder="Phone" />' +
          '<input name="email" value="' + esc(s.email) + '" placeholder="Email" />' +
          '<input name="session_year" value="' + esc(s.session_year) + '" placeholder="Session Year" />' +
          '<input name="logo_url" value="' + esc(s.logo_url) + '" placeholder="Logo URL" />' +
          '<input name="theme_color" type="color" value="' + esc(s.theme_color) + '" />' +
          '<input name="accent_color" type="color" value="' + esc(s.accent_color) + '" />' +
          '<button type="submit">Save Settings</button>' +
        '</form>' +
        '<div id="settingsMsg" style="margin-top:10px"></div>' +
      '</div>';

    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (json.settings && typeof window.applySchoolBranding === 'function') {
        window.applySchoolBranding(json.settings);
      }
      document.getElementById('settingsMsg').textContent = res.ok ? 'Settings saved.' : (json.error || 'Error');
    });
  }

  window.renderSchoolModule = async function renderSchoolModule(key, container, appState) {
    if (key === 'exam') {
      if (typeof window.renderExamModule === 'function') {
        await window.renderExamModule(container, appState);
      } else {
        container.innerHTML = '<div class="card error-box">Exam module script not loaded.</div>';
      }
      return;
    }

    if (key === 'setting') {
      const s = await loadSettings();
      renderSettings(container, s);
      return;
    }

    const [students, staff, fees, attendance, timetables, results] = await Promise.all([
      fetchJsonRows('students').catch(() => []),
      fetchJsonRows('staff').catch(() => []),
      fetchJsonRows('fee_ledger').catch(() => []),
      fetchJsonRows('attendance').catch(() => []),
      fetchJsonRows('timetables').catch(() => []),
      fetchJsonRows('results').catch(() => [])
    ]);

    if (key === 'dashboard') return renderDashboard(container, students, staff, fees, attendance);
    if (key === 'admission') return renderAdmission(container, students, appState);
    if (key === 'attendance') return renderAttendance(container, students, attendance, appState);
    if (key === 'fee_collection') return renderFeeCollection(container, students, fees, appState);
    if (key === 'hrm') return renderSimpleTableModule(container, 'HRM & Staff', 'staff', staff, ['name', 'role', 'phone'], appState);
    if (key === 'timetable') return renderSimpleTableModule(container, 'Time Table', 'timetables', timetables, ['class_name', 'day', 'subject'], appState);
    if (key === 'accounts') return renderSimpleTableModule(container, 'Accounts & Results Ledger', 'results', results, ['student_name', 'exam_title', 'marks'], appState);
    if (key === 'staff_allocation') return renderSimpleTableModule(container, 'Staff Allocation', 'timetables', timetables, ['class_name', 'subject', 'teacher_name'], appState);
    if (key === 'whatsapp') {
      container.innerHTML = '<div class="card"><h3 style="margin-top:0">WhatsApp Parent Portal</h3><p>Total registered contacts: ' + students.filter((s) => s.phone || s.whatsapp).length + '</p></div>';
      return;
    }
    if (key === 'sms_template') {
      container.innerHTML = '<div class="card"><h3 style="margin-top:0">SMS & Notice Templates</h3><textarea rows="5" style="width:100%">Dear Parents, monthly fee reminder for The Learning Zone School.</textarea></div>';
      return;
    }
    renderDashboard(container, students, staff, fees, attendance);
  };
})();
`;

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});
const EXAM_CLIENT_JS = `
(function () {
  const STORAGE_KEY = 'tlz_exam_module_state_v1';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function getDefaultExamState() {
    return {
      examTitle: 'Annual Term Examination',
      className: 'Class 5',
      template: 'classic',
      records: []
    };
  }

  function loadExamState() {
    try {
      if (window.__TLZ_EXAM_STATE && typeof window.__TLZ_EXAM_STATE === 'object') {
        return Object.assign(getDefaultExamState(), window.__TLZ_EXAM_STATE);
      }
      const raw = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = Object.assign(getDefaultExamState(), parsed || {});
        window.__TLZ_EXAM_STATE = merged;
        return merged;
      }
    } catch (_) {}
    const def = getDefaultExamState();
    window.__TLZ_EXAM_STATE = def;
    return def;
  }

  function saveExamState(nextState) {
    const normalized = Object.assign(getDefaultExamState(), nextState || {});
    window.__TLZ_EXAM_STATE = normalized;
    try {
      if (window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      }
    } catch (_) {}
    return normalized;
  }

  function calcGrade(pct) {
    if (pct >= 80) return 'A+';
    if (pct >= 70) return 'A';
    if (pct >= 60) return 'B';
    if (pct >= 50) return 'C';
    return 'D';
  }

  async function syncResultsFromServer() {
    try {
      const res = await fetch('/?api=data&table=results');
      const json = await res.json();
      if (res.ok && Array.isArray(json.rows) && json.rows.length) {
        const st = loadExamState();
        if (!st.records.length) {
          st.records = json.rows.map((r, idx) => ({
            id: r.id || ('srv_' + idx),
            student_name: r.student_name || r.name || 'Student',
            class_name: r.class_name || st.className,
            exam_title: r.exam_title || st.examTitle,
            obtained: num(r.marks || r.obtained),
            total: num(r.total || 100) || 100
          }));
          saveExamState(st);
        }
      }
    } catch (_) {}
  }

  window.renderExamModule = async function renderExamModule(container, appState) {
    await syncResultsFromServer();
    const state = loadExamState();

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Exam Module & Result Cards</h3>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px">' +
          '<input id="examTitleInp" value="' + esc(state.examTitle) + '" placeholder="Exam Title" />' +
          '<input id="examClassInp" value="' + esc(state.className) + '" placeholder="Class" />' +
          '<select id="examTplSel">' +
            ['classic', 'urdu_noor', 'modern_a4'].map((t) =>
              '<option value="' + t + '"' + (state.template === t ? ' selected' : '') + '>' + t + '</option>'
            ).join('') +
          '</select>' +
          '<button type="button" id="examSaveMetaBtn">Save Exam Setup</button>' +
        '</div>' +
        '<form id="examMarkForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px">' +
          '<input name="student_name" placeholder="Student Name" required />' +
          '<input name="obtained" type="number" placeholder="Obtained Marks" required />' +
          '<input name="total" type="number" value="100" placeholder="Total Marks" required />' +
          '<button type="submit">Add Marks & Sync</button>' +
          '<button type="button" id="examPrintBtn">Print A4 Result Sheet</button>' +
        '</form>' +
        '<div id="examStatusMsg" style="margin-bottom:10px;font-weight:600"></div>' +
        '<div id="examPrintableArea" class="tlz-ledger-sheet">' +
          '<div class="tlz-ledger-banner">' +
            '<h3>The Learning Zone School</h3>' +
            '<p>' + esc(state.examTitle) + ' — ' + esc(state.className) + ' (' + esc(todayDDMMYYYY()) + ')</p>' +
          '</div>' +
          '<div class="tlz-ledger-body">' +
            '<table class="tlz-ledger-table">' +
              '<thead><tr><th>#</th><th>Student</th><th>Class</th><th>Obtained</th><th>Total</th><th>%</th><th>Grade</th><th>Action</th></tr></thead>' +
              '<tbody>' +
                (state.records.length
                  ? state.records.map((r, i) => {
                      const tot = num(r.total) || 100;
                      const obt = num(r.obtained);
                      const pct = ((obt / tot) * 100).toFixed(1);
                      return '<tr>' +
                        '<td>' + (i + 1) + '</td>' +
                        '<td>' + esc(r.student_name) + '</td>' +
                        '<td>' + esc(r.class_name || state.className) + '</td>' +
                        '<td>' + obt + '</td>' +
                        '<td>' + tot + '</td>' +
                        '<td>' + pct + '%</td>' +
                        '<td>' + calcGrade(Number(pct)) + '</td>' +
                        '<td><button type="button" data-rm-exam="' + esc(r.id) + '">Remove</button></td>' +
                      '</tr>';
                    }).join('')
                  : '<tr><td colspan="8" style="text-align:center">No exam records added yet.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('examSaveMetaBtn').addEventListener('click', () => {
      const next = saveExamState(Object.assign({}, loadExamState(), {
        examTitle: document.getElementById('examTitleInp').value.trim() || 'Annual Term Examination',
        className: document.getElementById('examClassInp').value.trim() || 'Class 5',
        template: document.getElementById('examTplSel').value
      }));
      document.getElementById('examStatusMsg').textContent = 'Exam setup saved (' + next.template + ').';
      window.renderExamModule(container, appState);
    });

    document.getElementById('examMarkForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const cur = loadExamState();
      const row = {
        id: 'ex_' + Date.now(),
        student_name: String(fd.get('student_name') || '').trim(),
        class_name: cur.className,
        exam_title: cur.examTitle,
        obtained: num(fd.get('obtained')),
        total: num(fd.get('total')) || 100
      };
      cur.records = [row].concat(cur.records || []);
      saveExamState(cur);

      try {
        await fetch('/?api=save&table=results', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: 'results',
            payload: {
              student_name: row.student_name,
              class_name: row.class_name,
              exam_title: row.exam_title,
              marks: row.obtained,
              total: row.total
            }
          })
        });
      } catch (_) {}

      document.getElementById('examStatusMsg').textContent = 'Marks saved locally & synced.';
      window.renderExamModule(container, appState);
    });

    container.querySelectorAll('[data-rm-exam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rm-exam');
        const cur = loadExamState();
        cur.records = (cur.records || []).filter((r) => String(r.id) !== String(id));
        saveExamState(cur);
        window.renderExamModule(container, appState);
      });
    });

    document.getElementById('examPrintBtn').addEventListener('click', () => {
      window.print();
    });
  };
})();
`;

app.get('/exam-module.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(EXAM_CLIENT_JS);
});

app.use((err, req, res, next) => {
  console.error('Unhandled Express Error:', err);
  res.status(500).json({ ok: false, error: err?.message || 'Internal Server Error' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;

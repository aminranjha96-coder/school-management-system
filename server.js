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
  'results',
  'exams',
  'accounts_ledger',
  'staff_allocations',
  'whatsapp_logs',
  'sms_templates',
  'families'
]);

const DEFAULT_SETTINGS = {
  school_name: 'The Learning Zone System of Education',
  system_label: 'Enterprise School OS',
  campus_location: 'Adda 143 Murad, Hasilpur',
  phone: '+92 301 8559907',
  email: '',
  session_year: '2026-2027',
  logo_url: '',
  date_format: 'DD-MM-YYYY',
  theme_color: '#0f172a',
  accent_color: '#1d4ed8'
};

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
      school_name: String(req.body.school_name || DEFAULT_SETTINGS.school_name).trim(),
      system_label: String(req.body.system_label || DEFAULT_SETTINGS.system_label).trim(),
      campus_location: String(req.body.campus_location || DEFAULT_SETTINGS.campus_location).trim(),
      phone: String(req.body.phone || DEFAULT_SETTINGS.phone).trim(),
      email: String(req.body.email || '').trim(),
      session_year: String(req.body.session_year || DEFAULT_SETTINGS.session_year).trim(),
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

// Dedicated Admission API
app.post('/api/admission/create', async (req, res) => {
  try {
    if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });
    const b = req.body || {};
    const fullName = String(b.full_name || '').trim();
    if (!fullName) return res.status(400).json({ ok: false, error: 'Student full name is required.' });

    const familyNumber = String(b.family_number || '').trim() || 'LZ' + String(Math.floor(1000 + Math.random() * 9000));
    let familyId = b.family_id || null;

    if (!familyId) {
      const { data: existingFam } = await supabase
        .from('families')
        .select('id, family_number')
        .eq('family_number', familyNumber)
        .maybeSingle();

      if (existingFam?.id) {
        familyId = existingFam.id;
      } else {
        const { data: newFam, error: fErr } = await supabase
          .from('families')
          .insert({
            family_number: familyNumber,
            father_name: String(b.father_name || '').trim(),
            whatsapp_phone: String(b.whatsapp_phone || '').trim(),
            is_deleted: false
          })
          .select()
          .single();
        if (fErr) return res.status(400).json({ ok: false, error: fErr.message });
        familyId = newFam.id;
      }
    }

    const { data: studentRow, error: sErr } = await supabase
      .from('students')
      .insert({
        full_name: fullName,
        father_name: String(b.father_name || '').trim(),
        class_name: String(b.class_name || 'Class 1').trim(),
        section_name: String(b.section_name || '').trim(),
        family_id: familyId,
        family_number: familyNumber,
        whatsapp_phone: String(b.whatsapp_phone || '').trim(),
        admission_date: b.admission_date || new Date().toISOString().slice(0, 10),
        status: 'Active',
        is_deleted: false
      })
      .select()
      .single();

    if (sErr) return res.status(400).json({ ok: false, error: sErr.message });
    return res.json({ ok: true, student: studentRow, family_number: familyNumber });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Admission failed' });
  }
});

// Dedicated Attendance API
app.post('/api/attendance/save', async (req, res) => {
  try {
    if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    if (!records.length) return res.status(400).json({ ok: false, error: 'No attendance records provided.' });

    const { data, error } = await supabase.from('attendance').upsert(records).select();
    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.json({ ok: true, saved: (data || []).length, rows: data || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Attendance save failed' });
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
  const schoolName = (s.school_name || 'The Learning Zone System of Education').trim();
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

window.jumpToModule = function jumpToModule(key) {
  const navEl = document.getElementById('navButtons');
  if (navEl) {
    navEl.querySelectorAll('button[data-key]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-key') === key);
    });
  }
  renderActiveModule(key);
};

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
  <title>The Learning Zone System of Education — Enterprise School OS</title>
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
    .btn { padding: 8px 14px; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; }
    .btn-primary { background: #1d4ed8; color: #fff; }
    .btn-success { background: #059669; color: #fff; }
    .btn-muted { background: #e2e8f0; color: #0f172a; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
    .input { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 13px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
    .badge-ok { background: #dcfce7; color: #166534; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .badge-bad { background: #fee2e2; color: #991b1b; }

    /* Approved Colorful Student Fee Ledger Styles */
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

    @media (max-width: 700px) { .tlz-ledger-cards { grid-template-columns: 1fr; } }

    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      html, body { height: auto !important; overflow: visible !important; background: #fff !important; margin: 0 !important; padding: 0 !important; }
      .topbar, .nav, #navButtons, .no-print, #feeTabPanel > div > strong, #feeActionMsg, #collectFeeForm,
      .card > div:first-child, .card > div:nth-child(2), .card > div:nth-child(5), .card > h4, .card > table {
        display: none !important;
      }
      body.tlz-print-ledger-mode #feePrintableArea { display: none !important; }
      body.tlz-print-report-mode #feeLedgerPrintableArea { display: none !important; }
      #feePrintableArea, #feeLedgerPrintableArea {
        display: block !important; visibility: visible !important; position: static !important;
        width: 100% !important; margin: 0 !important; padding: 0 !important; border: none !important; box-shadow: none !important;
      }
      #feePrintableArea *, #feeLedgerPrintableArea * { visibility: visible !important; }
      .tlz-ledger-sheet { box-shadow: none !important; border-color: #94a3b8 !important; }
      #tlz-receipt-modal[style*="display: flex"], #tlz-receipt-modal[style*="display: block"] {
        display: block !important; visibility: visible !important; position: fixed !important; inset: 0 !important; background: #fff !important;
      }
      #tlz-receipt-modal[style*="display: flex"] *, #tlz-receipt-modal[style*="display: block"] * { visibility: visible !important; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand-wrap">
      <img id="headerLogoImg" class="brand-logo" alt="School Logo" />
      <div id="brandText" class="brand">The Learning Zone System of Education — Enterprise School OS</div>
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

const DEFAULT_SMS_TEMPLATES = [
  { id: 'fee_reminder', title: 'Monthly Fee Reminder', body: 'Assalam-o-Alaikum, please submit the monthly fee for {student} (FN: {fn}) by the due date.' },
  { id: 'absent_alert', title: 'Absent Alert', body: 'Dear Parent, {student} ({class}) was marked absent on {date}.' },
  { id: 'fee_receipt', title: 'Fee Receipt Confirmation', body: 'Payment of {amount} received for {student}. Receipt: {receipt}.' }
];

function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildClassOptions(dbClasses, selectedValue) {
  const baseList = Array.isArray(dbClasses) && dbClasses.length ? dbClasses : PRESET_CLASSES;
  const formatted = baseList.flatMap((c) => {
    if (typeof c === 'string') return c.trim() ? [c.trim()] : [];
    const clsRaw = String(c.class_name || c.class || c.grade || c.name || '').trim();
    const secRaw = String(c.section_name || c.section || c.sec || '').trim();
    if (!clsRaw) return [];
    return secRaw ? [clsRaw + ' - ' + secRaw] : [clsRaw];
  });
  return [...new Set(formatted)]
    .map((label) => '<option value="' + escapeHtml(label) + '"' + (label === selectedValue ? ' selected' : '') + '>' + escapeHtml(label) + '</option>')
    .join('');
}

window.tlzPrintCollectionReport = function () {
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  document.body.classList.remove('tlz-print-ledger-mode');
  document.body.classList.add('tlz-print-report-mode');
  window.print();
  setTimeout(function () { document.body.classList.remove('tlz-print-report-mode'); }, 500);
};

window.tlzPrintStudentLedger = function () {
  var m = document.getElementById('tlz-receipt-modal');
  if (m) m.style.display = 'none';
  document.body.classList.remove('tlz-print-report-mode');
  document.body.classList.add('tlz-print-ledger-mode');
  window.print();
  setTimeout(function () { document.body.classList.remove('tlz-print-ledger-mode'); }, 500);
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
  setTxt('rcptFn', fn.family_number || st.family_number || '-');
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
    navigator.clipboard.writeText(t).then(function () { alert('WhatsApp receipt text copied!'); });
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

async function saveGenericRow(table, payload) {
  const res = await fetch('/?api=save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ table, payload })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) throw new Error(json.error || 'Failed to save record');
  return json;
}

window.renderSchoolModule = async function renderSchoolModule(key, container, appState) {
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
    const attendance = Array.isArray(attendanceRes.rows) ? attendanceRes.rows : [];
    const staff = Array.isArray(staffRes.rows) ? staffRes.rows : [];
    const fees = Array.isArray(feesRes.rows) ? feesRes.rows : [];
    const leaves = Array.isArray(leavesRes.rows) ? leavesRes.rows : [];
    const collectedFee = fees.reduce((sum, f) => sum + (Number(f.paid_amount || f.amount_paid || f.paid || 0) || 0), 0);
    const presentCount = attendance.filter((a) => String(a.status || '').toLowerCase() === 'present').length;
    const attPct = attendance.length ? Math.round((presentCount / attendance.length) * 100) : 0;

    const classCounts = {};
    students.forEach((s) => {
      const c = s.class_name || 'Unassigned';
      classCounts[c] = (classCounts[c] || 0) + 1;
    });
    const classRows = Object.entries(classCounts)
      .map(([cls, cnt]) => '<tr><td>' + escapeHtml(cls) + '</td><td><strong>' + cnt + '</strong></td></tr>')
      .join('') || '<tr><td colspan="2">No student records yet.</td></tr>';

    container.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px;">' +
        '<div style="background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">TOTAL STUDENTS</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + students.length + '</div></div>' +
        '<div style="background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">STAFF & FACULTY</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + staff.length + '</div></div>' +
        '<div style="background:linear-gradient(135deg,#b45309,#f59e0b);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">FEE COLLECTION</div><div style="font-size:26px;font-weight:800;margin:6px 0;">PKR ' + collectedFee.toLocaleString() + '</div></div>' +
        '<div style="background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:16px;border-radius:12px;"><div style="font-size:12px;font-weight:600;">ATTENDANCE RATE</div><div style="font-size:30px;font-weight:800;margin:6px 0;">' + attPct + '%</div><div style="font-size:11px;opacity:0.9;">Leaves: ' + leaves.length + '</div></div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="card"><h3 style="margin-top:0;">Quick Actions</h3><div style="display:flex;flex-wrap:wrap;gap:8px;">' +
          '<button class="btn btn-primary" onclick="window.jumpToModule(\\'admission\\')">New Admission</button>' +
          '<button class="btn btn-success" onclick="window.jumpToModule(\\'attendance\\')">Mark Attendance</button>' +
          '<button class="btn btn-muted" onclick="window.jumpToModule(\\'fee_collection\\')">Fee Ledger &amp; Reports</button>' +
          '<button class="btn btn-muted" onclick="window.jumpToModule(\\'exam\\')">Exam Results</button>' +
        '</div></div>' +
        '<div class="card"><h3 style="margin-top:0;">Class-wise Student Distribution</h3><table><thead><tr><th>Class</th><th>Students</th></tr></thead><tbody>' + classRows + '</tbody></table></div>' +
      '</div>';
    return;
  }

  if (key === 'admission') {
    const [studentsRes, classesRes] = await Promise.all([
      fetch('/?api=data&table=students').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=classes').then((r) => r.json()).catch(() => ({ rows: [] }))
    ]);
    const students = Array.isArray(studentsRes.rows) ? studentsRes.rows : [];
    const classOpts = buildClassOptions(classesRes.rows, 'Class 4 - Rose');
    const rowsHtml = students.slice(0, 50).map((s) =>
      '<tr>' +
        '<td><strong>' + escapeHtml(s.full_name || '-') + '</strong></td>' +
        '<td>' + escapeHtml(s.father_name || '-') + '</td>' +
        '<td>' + escapeHtml(s.class_name || '-') + (s.section_name ? ' - ' + escapeHtml(s.section_name) : '') + '</td>' +
        '<td><span class="badge badge-ok">' + escapeHtml(s.family_number || 'LZ0001') + '</span></td>' +
        '<td>' + escapeHtml(s.whatsapp_phone || '-') + '</td>' +
      '</tr>'
    ).join('') || '<tr><td colspan="5">No admissions found.</td></tr>';

    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">2. Admission — Student Enrollment &amp; Family ID</h3>' +
        '<form id="admissionForm" class="form-grid">' +
          '<input class="input" name="full_name" placeholder="Student Full Name *" required />' +
          '<input class="input" name="father_name" placeholder="Father Name *" required />' +
          '<select class="input" name="class_name">' + classOpts + '</select>' +
          '<input class="input" name="family_number" placeholder="Family No (e.g. LZ0001)" />' +
          '<input class="input" name="whatsapp_phone" placeholder="WhatsApp (e.g. 03018559907)" />' +
          '<button type="submit" class="btn btn-primary">Save Admission</button>' +
        '</form>' +
        '<div id="admissionMsg" style="margin-top:8px;font-size:13px;"></div>' +
        '<table><thead><tr><th>Student</th><th>Father</th><th>Class</th><th>Family ID</th><th>WhatsApp</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';

    document.getElementById('admissionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const parts = String(fd.class_name || '').split(' - ');
      fd.class_name = parts[0] || 'Class 1';
      fd.section_name = parts[1] || '';
      const r = await fetch('/api/admission/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fd)
      });
      const j = await r.json();
      if (j.ok) {
        await window.renderSchoolModule('admission', container, appState);
      } else {
        document.getElementById('admissionMsg').innerHTML = '<span style="color:#b91c1c;">' + escapeHtml(j.error || 'Error') + '</span>';
      }
    });
    return;
  }

  if (key === 'attendance') {
    const [studentsRes, attRes] = await Promise.all([
      fetch('/?api=data&table=students').then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch('/?api=data&table=attendance').then((r) => r.json()).catch(() => ({ rows: [] }))
    ]);
    const students = Array.isArray(studentsRes.rows) ? studentsRes.rows : [];
    const attRows = Array.isArray(attRes.rows) ? attRes.rows : [];
    const attDate = appState.attSelectedDate || new Date().toISOString().slice(0, 10);
    const mapByStudent = {};
    attRows.filter((a) => String(a.attendance_date || '').slice(0, 10) === attDate).forEach((a) => {
      mapByStudent[a.student_id] = a.status || 'Present';
    });

    const rowsHtml = students.map((s) => {
      const st = mapByStudent[s.id] || 'Present';
      return (
        '<tr data-sid="' + escapeHtml(s.id) + '">' +
          '<td><strong>' + escapeHtml(s.full_name || '-') + '</strong></td>' +
          '<td>' + escapeHtml(s.class_name || '-') + '</td>' +
          '<td><select class="input att-status" style="width:auto;">' +
            '<option value="Present"' + (st === 'Present' ? ' selected' : '') + '>Present</option>' +
            '<option value="Absent"' + (st === 'Absent' ? ' selected' : '') + '>Absent</option>' +
            '<option value="Leave"' + (st === 'Leave' ? ' selected' : '') + '>Leave</option>' +
          '</select></td>' +
        '</tr>'
      );
    }).join('') || '<tr><td colspan="3">No students found.</td></tr>';

    container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
          '<h3 style="margin:0;">3. Attendance — Daily Register</h3>' +
          '<div style="display:flex;gap:8px;align-items:center;">' +
            '<input id="attDateInput" type="date" class="input" style="width:auto;" value="' + escapeHtml(attDate) + '" />' +
            '<button id="saveAttendanceBtn" class="btn btn-success">Save Attendance</button>' +
          '</div>' +
        '</div>' +
        '<table><thead><tr><th>Student</th><th>Class</th><th>Status</th></tr></thead><tbody id="attBody">' + rowsHtml + '</tbody></table>' +
      '</div>';

    document.getElementById('attDateInput')?.addEventListener('change', (e) => {
      appState.attSelectedDate = e.target.value;
      window.renderSchoolModule('attendance', container, appState);
    });
    document.getElementById('saveAttendanceBtn')?.addEventListener('click', async () => {
      const dateVal = document.getElementById('attDateInput')?.value || attDate;
      const records = [...container.querySelectorAll('#attBody tr[data-sid]')].map((tr) => ({
        student_id: tr.getAttribute('data-sid'),
        attendance_date: dateVal,
        status: tr.querySelector('.att-status')?.value || 'Present'
      }));
      const r = await fetch('/api/attendance/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records })
      });
      const j = await r.json();
      alert(j.ok ? 'Attendance saved (' + j.saved + ' records)!' : (j.error || 'Error'));
    });
    return;
  }

  if (key === 'fee_collection') {
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'student_ledger';
    appState.feeSelectedStudentId = appState.feeSelectedStudentId || '';
    appState.feeLedgerStudentId = appState.feeLedgerStudentId || '';

    const FEE_TABS = [
      ['dashboard', '0-Dashboard'],
      ['generate', '1-Challan Generate'],
      ['pay_print', '2-Pay & Print Challan'],
      ['class_print', '3-Class / Section Print'],
      ['student_print', '4-Student Wise Print'],
      ['family_print', '5-Family Wise Print'],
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

    const pkr = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');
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

    window.__TLZ_RECEIPT_CTX = {
      bills: safeBills,
      payments: safePayments,
      students: studentById,
      families: familyById,
      todayIso: todayIso,
      feeRole: appState.feeRole
    };

    const totalExpected = safeBills.reduce((s, b) => s + b._net, 0);
    const totalCollected = safeBills.reduce((s, b) => s + b._paid, 0);
    const totalOutstanding = safeBills.reduce((s, b) => s + b._balance, 0);
    const displayDate = fmtDmy(todayIso);

    const studentOpts = students
      .map((s) => '<option value="' + escapeHtml(s.id) + '"' + (appState.feeSelectedStudentId === s.id ? ' selected' : '') + '>' + escapeHtml(s.full_name) + ' (' + escapeHtml(s.class_name || '') + ')</option>')
      .join('');

    const buildStudentLedgerHtml = (targetStudentId) => {
      const stObj = studentById[targetStudentId] || students[0] || null;
      if (!stObj) return '<div style="padding:12px;color:#64748b;">No students found.</div>';
      const famObj = familyById[stObj.family_id] || {};
      const stBills = safeBills.filter((b) => String(b.student_id) === String(stObj.id));
      const stPays = safePayments.filter((p) => String(p.student_id) === String(stObj.id) && p.status !== 'Cancelled');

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
          credit: Number(p.amount_received != null ? p.amount_received : (p.amount_paid || 0))
        });
      });
      entries.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

      let running = 0;
      const totalDues = entries.reduce((s, e) => s + e.debit, 0);
      const totalCredit = entries.reduce((s, e) => s + e.credit, 0);
      const outstandingBalance = Math.max(0, totalDues - totalCredit);
      const isSettled = outstandingBalance === 0;

      const rowsHtml = entries.length
        ? entries.map((e) => {
            running += e.debit - e.credit;
            const balColor = running <= 0 ? '#0d9488' : '#0f172a';
            return (
              '<tr>' +
                '<td>' + fmtDmy(e.date) + '</td>' +
                '<td><strong>' + escapeHtml(e.ref) + '</strong></td>' +
                '<td>' + escapeHtml(e.type) + '</td>' +
                '<td>' + (e.debit > 0 ? pkr(e.debit) : '-') + '</td>' +
                '<td style="color:#059669;font-weight:600;">' + (e.credit > 0 ? pkr(e.credit) : '-') + '</td>' +
                '<td style="color:' + balColor + ';font-weight:700;">' + pkr(running) + '</td>' +
              '</tr>'
            );
          }).join('')
        : '<tr><td colspan="6" style="padding:12px;text-align:center;color:#64748b;">No fee history found for this student.</td></tr>';

      const ledgerSelectOpts = students
        .map((s) => '<option value="' + escapeHtml(s.id) + '"' + (String(s.id) === String(stObj.id) ? ' selected' : '') + '>' + escapeHtml(s.full_name) + ' (' + escapeHtml(s.class_name || '') + ')</option>')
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
                '<div class="tlz-ledger-card dues"><div class="tlz-ledger-card-label">TOTAL DUES</div><div class="tlz-ledger-card-val">' + pkr(totalDues) + '</div></div>' +
                '<div class="tlz-ledger-card paid"><div class="tlz-ledger-card-label">TOTAL PAID</div><div class="tlz-ledger-card-val">' + pkr(totalCredit) + '</div></div>' +
                '<div class="tlz-ledger-card balance"><div class="tlz-ledger-card-label">OUTSTANDING BALANCE</div><div class="tlz-ledger-card-val">' + pkr(outstandingBalance) + '</div>' + (isSettled ? '<div class="tlz-settled-pill">SETTLED</div>' : '') + '</div>' +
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

    const reportsPanelHtml =
      '<div id="feePrintableArea" style="margin-top:14px;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#fff;">' +
        '<div style="background:linear-gradient(90deg,#0f172a 0%,#1e3a8a 100%);color:#fff;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
          '<div><div style="font-size:16px;font-weight:800;">The Learning Zone System of Education</div><div style="font-size:12px;opacity:0.9;">11-Collection Reports — Daily &amp; Monthly Collection (' + displayDate + ')</div></div>' +
          '<div class="no-print" style="display:flex;gap:8px;">' +
            '<button type="button" onclick="window.tlzExportReportsCsv()" style="padding:6px 12px;border:none;border-radius:6px;background:#eab308;color:#0f172a;font-weight:700;cursor:pointer;">Export CSV</button>' +
            '<button type="button" onclick="window.tlzPrintCollectionReport()" style="padding:6px 12px;border:none;border-radius:6px;background:#10b981;color:#fff;font-weight:700;cursor:pointer;">Print Report</button>' +
          '</div>' +
        '</div>' +
        '<div style="padding:14px;"><table class="tlz-ledger-table"><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Method</th><th>Amount</th><th class="no-print">Print</th></tr></thead><tbody>' +
          (safePayments.slice(0, 40).map((p) => {
            const st = studentById[p.student_id] || {};
            const amt = Number(p.amount_received != null ? p.amount_received : (p.amount_paid || 0));
            return '<tr><td><strong>' + escapeHtml(p.receipt_no || '-') + '</strong></td><td>' + fmtDmy(p.payment_date) + '</td><td>' + escapeHtml(st.full_name || p.student_id || '-') + '</td><td>' + escapeHtml(p.payment_method || 'Cash') + '</td><td style="color:#059669;font-weight:700;">' + pkr(amt) + '</td><td class="no-print"><button type="button" onclick="window.tlzOpenReceipt(\\'' + escapeHtml(p.id || '') + '\\')" style="padding:4px 9px;border:1px solid #0f172a;background:#fff;border-radius:5px;cursor:pointer;">Receipt</button></td></tr>';
          }).join('') || '<tr><td colspan="6" style="padding:10px;">No payments recorded yet.</td></tr>') +
        '</tbody></table></div>' +
      '</div>';

    const feeBody =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">' +
        '<div style="background:#1e3a8a;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL DUES</div><div style="font-size:22px;font-weight:800;">' + pkr(totalExpected) + '</div></div>' +
        '<div style="background:#047857;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL PAID</div><div style="font-size:22px;font-weight:800;">' + pkr(totalCollected) + '</div></div>' +
        '<div style="background:#b91c1c;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">OUTSTANDING BALANCE</div><div style="font-size:22px;font-weight:800;">' + pkr(totalOutstanding) + '</div></div>' +
      '</div>' +
      '<form id="collectFeeForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px;">' +
        '<div style="grid-column:1/-1;"><h4 style="margin:0;">Quick Fee Collection</h4></div>' +
        '<select name="student_id" class="input">' + studentOpts + '</select>' +
        '<input type="date" name="payment_date" value="' + todayIso + '" required class="input" />' +
        '<input type="number" name="amount_received" placeholder="Amount Received (PKR) *" required class="input" />' +
        '<select name="payment_method" class="input"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="JazzCash">JazzCash</option></select>' +
        '<button type="submit" class="btn btn-success">Save Payment &amp; Receipt</button>' +
      '</form>';

    const receiptPrintModalHtml =
      '<div id="tlz-receipt-modal" style="display:none;position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9999;align-items:center;justify-content:center;padding:16px;">' +
        '<div id="tlz-receipt-sheet" style="width:100%;max-width:560px;background:#fff;border-radius:10px;padding:22px;border:1px solid #cbd5e1;">' +
          '<div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:10px;">' +
            '<div><div style="font-size:18px;font-weight:800;">The Learning Zone System of Education</div><div style="font-size:12px;color:#475569;">Adda 143 Murad, Hasilpur &bull; Fee Receipt</div></div>' +
            '<div style="text-align:right;font-size:12px;"><div><strong>Receipt:</strong> <span id="rcptNo">-</span></div><div><strong>Date:</strong> <span id="rcptDate">' + displayDate + '</span></div></div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0;font-size:13px;">' +
            '<div><strong>Student:</strong> <span id="rcptStudent">-</span></div>' +
            '<div><strong>Family No:</strong> <span id="rcptFn">-</span></div>' +
            '<div><strong>Bill No:</strong> <span id="rcptBill">-</span></div>' +
            '<div><strong>Method:</strong> <span id="rcptMethod">Cash</span></div>' +
          '</div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">' +
            '<tr><td style="padding:7px;border:1px solid #cbd5e1;">Total Dues</td><td id="rcptNet" style="padding:7px;border:1px solid #cbd5e1;text-align:right;">PKR 0</td></tr>' +
            '<tr><td style="padding:7px;border:1px solid #cbd5e1;">Total Paid</td><td id="rcptPaid" style="padding:7px;border:1px solid #cbd5e1;text-align:right;color:#059669;font-weight:700;">PKR 0</td></tr>' +
            '<tr><td style="padding:7px;border:1px solid #cbd5e1;">Outstanding Balance</td><td id="rcptBal" style="padding:7px;border:1px solid #cbd5e1;text-align:right;color:#dc2626;font-weight:700;">PKR 0</td></tr>' +
          '</table>' +
          '<div class="no-print" style="display:flex;gap:8px;justify-content:flex-end;">' +
            '<button type="button" onclick="window.tlzCopyWhatsAppReceipt()" style="padding:8px 12px;border:1px solid #16a34a;background:#f0fdf4;color:#15803d;border-radius:6px;font-weight:600;cursor:pointer;">Copy WhatsApp</button>' +
            '<button type="button" onclick="window.print()" style="padding:8px 14px;border:none;background:#0f172a;color:#fff;border-radius:6px;font-weight:600;cursor:pointer;">Print Receipt</button>' +
            '<button type="button" onclick="document.getElementById(\\'tlz-receipt-modal\\').style.display=\\'none\\'" style="padding:8px 12px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;cursor:pointer;">Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const activeFeeTab = appState.feeTab || 'student_ledger';
    const feeTabsHtml = FEE_TABS.map(([id, label]) => {
      const isAct = activeFeeTab === id;
      return '<button type="button" data-feetab="' + id + '" style="padding:7px 11px;border-radius:6px;border:1px solid ' + (isAct ? '#1d4ed8' : '#cbd5e1') + ';background:' + (isAct ? '#1d4ed8' : '#f8fafc') + ';color:' + (isAct ? '#fff' : '#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + label + '</button>';
    }).join('');

    container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<h2 style="margin:0;">4. Fee Management Module</h2>' +
          '<span id="feeActiveTabLabel" style="font-size:12px;color:#475569;">Date: ' + displayDate + ' | Active: ' + activeFeeTab + '</span>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' + feeTabsHtml + '</div>' +
        '<div id="feeTabPanel"></div>' +
        feeBody +
        receiptPrintModalHtml +
      '</div>';

    const renderFeeSubPanel = (tabKey) => {
      const panel = container.querySelector('#feeTabPanel');
      if (!panel) return;
      if (tabKey === 'reports') {
        panel.innerHTML = reportsPanelHtml;
        return;
      }
      if (tabKey === 'student_ledger') {
        panel.innerHTML = buildStudentLedgerHtml(appState.feeLedgerStudentId);
        const ledgerSel = panel.querySelector('#ledgerStudentSelect');
        if (ledgerSel) {
          ledgerSel.addEventListener('change', (e) => {
            appState.feeLedgerStudentId = e.target.value;
            renderFeeSubPanel('student_ledger');
          });
        }
        return;
      }
      if (tabKey === 'def_total' || tabKey === 'def_month' || tabKey === 'def_family') {
        const defRows = safeBills.filter((b) => b._balance > 0).map((b) => {
          const st = studentById[b.student_id] || {};
          return '<tr><td>' + escapeHtml(st.full_name || '-') + '</td><td>' + escapeHtml(st.class_name || '-') + '</td><td>' + escapeHtml(b.bill_no || '-') + '</td><td style="color:#b91c1c;font-weight:700;">' + pkr(b._balance) + '</td></tr>';
        }).join('') || '<tr><td colspan="4">No defaulters found.</td></tr>';
        panel.innerHTML = '<div style="margin:10px 0;"><strong>' + tabKey + '</strong><table><thead><tr><th>Student</th><th>Class</th><th>Bill #</th><th>Balance</th></tr></thead><tbody>' + defRows + '</tbody></table></div>';
        return;
      }
      panel.innerHTML = '<div style="padding:10px 12px;margin:10px 0;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;"><strong>' + tabKey + '</strong> — Ready for operations.</div>';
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

  if (key === 'exam') {
    const res = await fetch('/?api=data&table=results').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td>' + escapeHtml(r.student_name || r.student_id || '-') + '</td><td>' + escapeHtml(r.exam_name || '-') + '</td><td>' + escapeHtml(r.subject || '-') + '</td><td><strong>' + escapeHtml(r.marks || '-') + '</strong></td></tr>'
    ).join('') || '<tr><td colspan="4">No exam results recorded yet.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">5. Exam — Marks &amp; Results</h3>' +
        '<form id="examForm" class="form-grid">' +
          '<input class="input" name="student_name" placeholder="Student Name *" required />' +
          '<input class="input" name="exam_name" placeholder="Exam (e.g. Monthly Test)" required />' +
          '<input class="input" name="subject" placeholder="Subject (e.g. Physics)" required />' +
          '<input class="input" name="marks" placeholder="Marks (e.g. 85/100)" required />' +
          '<button type="submit" class="btn btn-primary">Save Result</button>' +
        '</form>' +
        '<table><thead><tr><th>Student</th><th>Exam</th><th>Subject</th><th>Marks</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('examForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveGenericRow('results', Object.fromEntries(new FormData(e.target).entries()));
      await window.renderSchoolModule('exam', container, appState);
    });
    return;
  }

  if (key === 'hrm') {
    const res = await fetch('/?api=data&table=staff').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td><strong>' + escapeHtml(r.full_name || r.name || '-') + '</strong></td><td>' + escapeHtml(r.role || '-') + '</td><td>' + escapeHtml(r.phone || '-') + '</td><td>' + escapeHtml(r.status || 'Active') + '</td></tr>'
    ).join('') || '<tr><td colspan="4">No staff records found.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">6. HRM — Staff &amp; Faculty</h3>' +
        '<form id="hrmForm" class="form-grid">' +
          '<input class="input" name="full_name" placeholder="Staff Name *" required />' +
          '<input class="input" name="role" placeholder="Role (e.g. STEAM Educator)" required />' +
          '<input class="input" name="phone" placeholder="Phone Number" />' +
          '<button type="submit" class="btn btn-primary">Add Staff</button>' +
        '</form>' +
        '<table><thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Status</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('hrmForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = Object.fromEntries(new FormData(e.target).entries());
      obj.status = 'Active';
      await saveGenericRow('staff', obj);
      await window.renderSchoolModule('hrm', container, appState);
    });
    return;
  }

  if (key === 'timetable') {
    const res = await fetch('/?api=data&table=timetables').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td>' + escapeHtml(r.day || '-') + '</td><td>' + escapeHtml(r.class_name || '-') + '</td><td>' + escapeHtml(r.period || '-') + '</td><td>' + escapeHtml(r.subject || '-') + '</td></tr>'
    ).join('') || '<tr><td colspan="4">No timetable entries yet.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">7. Time Table — Class &amp; Friday Schedules</h3>' +
        '<form id="ttForm" class="form-grid">' +
          '<input class="input" name="day" placeholder="Day (e.g. Friday)" required />' +
          '<input class="input" name="class_name" placeholder="Class (e.g. Class 4 - Rose)" required />' +
          '<input class="input" name="period" placeholder="Time (e.g. 08:15 - 08:45)" required />' +
          '<input class="input" name="subject" placeholder="Subject (e.g. Physics)" required />' +
          '<button type="submit" class="btn btn-primary">Save Period</button>' +
        '</form>' +
        '<table><thead><tr><th>Day</th><th>Class</th><th>Period</th><th>Subject</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('ttForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveGenericRow('timetables', Object.fromEntries(new FormData(e.target).entries()));
      await window.renderSchoolModule('timetable', container, appState);
    });
    return;
  }

  if (key === 'accounts') {
    const res = await fetch('/?api=data&table=accounts_ledger').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td>' + escapeHtml(r.entry_date || '-') + '</td><td>' + escapeHtml(r.title || '-') + '</td><td>' + escapeHtml(r.entry_type || 'Expense') + '</td><td>PKR ' + Number(r.amount || 0).toLocaleString('en-PK') + '</td></tr>'
    ).join('') || '<tr><td colspan="4">No accounts entries yet.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">8. Accounts — Income &amp; Expense Ledger</h3>' +
        '<form id="accForm" class="form-grid">' +
          '<input type="date" class="input" name="entry_date" value="' + new Date().toISOString().slice(0, 10) + '" required />' +
          '<input class="input" name="title" placeholder="Description *" required />' +
          '<select class="input" name="entry_type"><option value="Income">Income</option><option value="Expense">Expense</option></select>' +
          '<input type="number" class="input" name="amount" placeholder="Amount (PKR) *" required />' +
          '<button type="submit" class="btn btn-success">Record Entry</button>' +
        '</form>' +
        '<table><thead><tr><th>Date</th><th>Description</th><th>Type</th><th>Amount</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('accForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveGenericRow('accounts_ledger', Object.fromEntries(new FormData(e.target).entries()));
      await window.renderSchoolModule('accounts', container, appState);
    });
    return;
  }

  if (key === 'staff_allocation') {
    const res = await fetch('/?api=data&table=staff_allocations').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td>' + escapeHtml(r.teacher_name || '-') + '</td><td>' + escapeHtml(r.class_name || '-') + '</td><td>' + escapeHtml(r.subject || '-') + '</td></tr>'
    ).join('') || '<tr><td colspan="3">No allocations yet.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">9. Staff Allocation — Subject &amp; Class Assignment</h3>' +
        '<form id="allocForm" class="form-grid">' +
          '<input class="input" name="teacher_name" placeholder="Teacher Name *" required />' +
          '<input class="input" name="class_name" placeholder="Class / Section *" required />' +
          '<input class="input" name="subject" placeholder="Subject *" required />' +
          '<button type="submit" class="btn btn-primary">Assign</button>' +
        '</form>' +
        '<table><thead><tr><th>Teacher</th><th>Class / Section</th><th>Subject</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('allocForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveGenericRow('staff_allocations', Object.fromEntries(new FormData(e.target).entries()));
      await window.renderSchoolModule('staff_allocation', container, appState);
    });
    return;
  }

  if (key === 'whatsapp') {
    const res = await fetch('/?api=data&table=whatsapp_logs').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = Array.isArray(res.rows) ? res.rows : [];
    const rowsHtml = rows.map((r) =>
      '<tr><td>' + escapeHtml(r.phone || '-') + '</td><td>' + escapeHtml(r.message || '-') + '</td><td><span class="badge badge-ok">' + escapeHtml(r.status || 'Queued') + '</span></td></tr>'
    ).join('') || '<tr><td colspan="3">No WhatsApp messages logged yet.</td></tr>';
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">10. WhatsApp — Parent Alerts &amp; Queue</h3>' +
        '<form id="waForm" class="form-grid">' +
          '<input class="input" name="phone" placeholder="Phone (e.g. +923018559907) *" required />' +
          '<input class="input" name="message" placeholder="Message text *" required />' +
          '<button type="submit" class="btn btn-success">Queue WhatsApp</button>' +
        '</form>' +
        '<table><thead><tr><th>Phone</th><th>Message</th><th>Status</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('waForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = Object.fromEntries(new FormData(e.target).entries());
      obj.status = 'Queued';
      await saveGenericRow('whatsapp_logs', obj);
      await window.renderSchoolModule('whatsapp', container, appState);
    });
    return;
  }

  if (key === 'sms_template') {
    const res = await fetch('/?api=data&table=sms_templates').then((r) => r.json()).catch(() => ({ rows: [] }));
    const rows = (Array.isArray(res.rows) && res.rows.length) ? res.rows : DEFAULT_SMS_TEMPLATES;
    const rowsHtml = rows.map((r) =>
      '<tr><td><strong>' + escapeHtml(r.title || '-') + '</strong></td><td>' + escapeHtml(r.body || '-') + '</td></tr>'
    ).join('');
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">11. SMS Template — Fee &amp; Attendance Notices</h3>' +
        '<form id="smsForm" class="form-grid">' +
          '<input class="input" name="title" placeholder="Template Title *" required />' +
          '<input class="input" name="body" placeholder="Message body with {student}, {amount} *" required />' +
          '<button type="submit" class="btn btn-primary">Save Template</button>' +
        '</form>' +
        '<table><thead><tr><th>Title</th><th>Template</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>';
    document.getElementById('smsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveGenericRow('sms_templates', Object.fromEntries(new FormData(e.target).entries()));
      await window.renderSchoolModule('sms_template', container, appState);
    });
    return;
  }

  if (key === 'setting') {
    const res = await fetch('/api/settings').then((r) => r.json()).catch(() => ({ settings: {} }));
    const s = res.settings || {};
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">12. Setting — School Branding &amp; Theme</h3>' +
        '<form id="schoolSettingsForm" class="form-grid">' +
          '<label style="font-size:12px;">School Name<input name="school_name" class="input" value="' + escapeHtml(s.school_name || 'The Learning Zone System of Education') + '" /></label>' +
          '<label style="font-size:12px;">Campus Location<input name="campus_location" class="input" value="' + escapeHtml(s.campus_location || 'Adda 143 Murad, Hasilpur') + '" /></label>' +
          '<label style="font-size:12px;">Official WhatsApp<input name="phone" class="input" value="' + escapeHtml(s.phone || '+92 301 8559907') + '" /></label>' +
          '<label style="font-size:12px;">Topbar Color<input type="color" name="theme_color" value="' + (s.theme_color || '#0f172a') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Accent Color<input type="color" name="accent_color" value="' + (s.accent_color || '#1d4ed8') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<div style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Save Settings</button></div>' +
        '</form>' +
      '</div>';
    document.getElementById('schoolSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      const resp = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const saveJson = await resp.json();
      if (resp.ok && saveJson.ok && window.applySchoolBranding) {
        window.applySchoolBranding(saveJson.settings);
        alert('Settings saved!');
      }
    });
    return;
  }

  container.innerHTML = '<div class="card"><h3>' + escapeHtml(key.toUpperCase().replace(/_/g, ' ')) + '</h3><p>Module ready.</p></div>';
};
`;

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});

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

      if (!studentId) return res.status(400).json({ ok: false, error: 'student_id is required.' });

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

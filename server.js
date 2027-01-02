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
app.get('/api/admission/overview', async (req, res) => {
  try {
    const [studentsRes, classesRes, feeLedgerRes] = await Promise.all([
      fetchTableRows('students'),
      fetchTableRows('classes'),
      fetchTableRows('fee_ledger')
    ]);

    const students = Array.isArray(studentsRes.data) ? studentsRes.data : [];
    const classes = Array.isArray(classesRes.data) ? classesRes.data : [];
    const feeLedger = Array.isArray(feeLedgerRes.data) ? feeLedgerRes.data : [];

    return res.json({
      ok: true,
      students,
      classes,
      fee_ledger: feeLedger,
      total_students: students.length,
      total_classes: classes.length
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to load admission overview'
    });
  }
});
app.get('/api/fee/overview', async (req, res) => {
  try {
    const [studentsRes, classesRes, feeLedgerRes] = await Promise.all([
      fetchTableRows('students'),
      fetchTableRows('classes'),
      fetchTableRows('fee_ledger')
    ]);

    const students = Array.isArray(studentsRes.data) ? studentsRes.data : [];
    const classes = Array.isArray(classesRes.data) ? classesRes.data : [];
    const bills = Array.isArray(feeLedgerRes.data) ? feeLedgerRes.data : [];

    const familyMap = new Map();
    for (const s of students) {
      const code = String(s.family_code || s.admission_no || s.id || '').trim();
      if (!code) continue;
      if (!familyMap.has(code)) {
        familyMap.set(code, {
          family_code: code,
          father_name: s.father_name || s.parent_name || '',
          phone: s.phone || s.whatsapp || ''
        });
      }
    }

    const payments = bills
      .filter((b) => Number(b.paid_amount || 0) > 0)
      .map((b) => ({
        id: b.id,
        student_id: b.student_id,
        family_code: b.family_code,
        amount: Number(b.paid_amount || 0),
        payment_method: b.payment_method || 'Cash',
        receipt_no: b.receipt_no || '',
        paid_at: b.updated_at || b.created_at || ''
      }));

    return res.json({
      ok: true,
      students,
      families: Array.from(familyMap.values()),
      classes,
      bills,
      payments,
      fee_ledger: bills
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to load fee overview'
    });
  }
});
app.get('/api/exam/results', async (req, res) => {
  try {
    if (!supabase) return res.json({ ok: true, rows: [], offline: true });
    const examId = String(req.query.exam_id || '').trim();
    let q = supabase.from('results').select('*');
    if (examId) q = q.eq('exam_id', examId);
    const { data, error } = await q;
    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.json({ ok: true, rows: data || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/exam/save_marks', async (req, res) => {
  try {
    if (!supabase) return res.status(400).json({ ok: false, error: 'Supabase not configured' });
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ ok: false, error: 'No marks rows provided' });

    const { data, error } = await supabase
      .from('results')
      .upsert(rows, { onConflict: 'exam_id,student_id,subject_id' })
      .select();

    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.json({ ok: true, saved: (data || []).length });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});
app.get('/api/exam/award_lists', async (req, res) => {
  try {
    if (!supabase) return res.json({ ok: true, rows: [], offline: true });
    const { data, error } = await supabase
      .from('award_lists')
      .select('*')
      .order('id', { ascending: false });

    if (error) {
      return res.json({ ok: true, rows: [], warning: error.message });
    }
    return res.json({ ok: true, rows: data || [] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/exam/award_lists', async (req, res) => {
  try {
    if (!supabase) return res.status(400).json({ ok: false, error: 'Supabase not configured' });
    const body = req.body || {};
    const record = {
      list_type: String(body.list_type || 'Single').trim(),
      campus: String(body.campus || 'Main Campus').trim(),
      class_name: String(body.class_name || '').trim(),
      sections: Array.isArray(body.sections) ? body.sections.join(', ') : String(body.sections || ''),
      group_name: String(body.group_name || 'N/A').trim(),
      exam_type: String(body.exam_type || 'Mid Term Exam 2026').trim(),
      teacher_name: String(body.teacher_name || '').trim(),
      subjects_json: JSON.stringify(Array.isArray(body.subjects) ? body.subjects : []),
      exam_dates: String(body.exam_dates || formatDateDDMMYYYY()).trim(),
      total_marks_summary: String(body.total_marks_summary || '').trim(),
      status: String(body.status || 'Pending Marks').trim(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('award_lists')
      .insert(record)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ ok: false, error: error.message });
    }
    return res.json({ ok: true, row: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/exam/award_lists/:id', async (req, res) => {
  try {
    if (!supabase) return res.status(400).json({ ok: false, error: 'Supabase not configured' });
    const id = req.params.id;
    const { error } = await supabase.from('award_lists').delete().eq('id', id);
    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.json({ ok: true, deletedId: id });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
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
  const raw = await res.text();
  let json = null;
  try {
    json = JSON.parse(raw);
  } catch (_) {
    throw new Error(
      'HTTP ' + res.status + ' for ' + table + ': ' + raw.replace(/\\s+/g, ' ').slice(0, 120)
    );
  }
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || ('Failed to load ' + table + ' (HTTP ' + res.status + ')'));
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
    .replace(/\\{student_name\\}/g, d.student_name || '-')
    .replace(/\\{class_name\\}/g, d.class_name || '-')
    .replace(/\\{fn\\}/g, d.fn || '-')
    .replace(/\\{bill_no\\}/g, d.bill_no || '-')
    .replace(/\\{due_date\\}/g, d.due_date || '-')
    .replace(/\\{paid\\}/g, d.paid || 'PKR 0')
    .replace(/\\{balance\\}/g, d.balance || 'PKR 0');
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
                  '<button type="button" id="waQueueDefaultersBtn" style="padding:7px 12px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:7px;font-weight:700;cursor:pointer;">Queue Defaulters</button>' +
                  '<button type="button" id="waNextQueueBtn" style="padding:7px 12px;border:1px solid #1d4ed8;background:#eff6ff;color:#1d4ed8;border-radius:7px;font-weight:700;cursor:pointer;">Next in Queue</button>' +
                  '<button type="button" id="waQueueAllBtn" style="padding:7px 12px;border:1px solid #475569;background:#f8fafc;color:#0f172a;border-radius:7px;font-weight:700;cursor:pointer;">Queue All</button>' +
                '</div>' +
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
          var d = String(raw || '').replace(/[^\\d]/g, '');
          if (/^03\\d{9}$/.test(d)) return '92' + d.slice(1);
          return /^923\\d{9}$/.test(d) ? d : '';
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

          if (typeof seedPhone === 'string' && inpPhone) {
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
        tplItemSel && tplItemSel.addEventListener('change', function () { syncWaPanel(); });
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
            setTimeout(function () { alert('All queued reminders marked as sent.'); }, 30);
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
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole },
        body: JSON.stringify(obj)
      });
      const j = await r.json();
      const msg = document.getElementById('feeActionMsg');
      if (j.ok) {
        if (msg) msg.textContent = 'Payment saved! Receipt: ' + (j.payment?.receipt_no || 'Generated');
        await window.renderSchoolModule('fee_collection', container, appState);
      } else if (msg) {
        msg.style.color = '#dc2626';
        msg.textContent = 'Error: ' + (j.error || 'Failed');
      }
    });
    return;
  }

  // ==========================================================================
  // 5. EXAM MODULE (Fallback if inline script not loaded yet)
  // ==========================================================================
  if (key === 'exam') {
    if (typeof window.tlzRenderExamV3 === 'function') {
      return window.tlzRenderExamV3(container, appState);
    }
    container.innerHTML = '<div class="card">Exam module is loading... Please refresh if it does not appear.</div>';
    return;
  }

  // ==========================================================================
  // 11. SMS TEMPLATE MODULE
  // ==========================================================================
  if (key === 'sms_template') {
    var storeSms = window.tlzGetSmsTemplates ? window.tlzGetSmsTemplates() : {};
    var foldersSms = [
      { key: 'general', label: 'General' },
      { key: 'admission', label: 'Admission' },
      { key: 'ptm', label: 'Parents Meeting' },
      { key: 'fee', label: 'Fee (5 Templates)' }
    ];
    var activeSmsFolder = appState.smsFolder || 'general';
    var itemsSms = Array.isArray(storeSms[activeSmsFolder]) ? storeSms[activeSmsFolder] : [];

    var tabsHtmlSms = foldersSms.map(function (f) {
      var act = f.key === activeSmsFolder;
      return '<button type="button" data-smsf="' + f.key + '" style="padding:7px 14px;border-radius:8px;border:1px solid ' + (act ? '#1d4ed8' : '#cbd5e1') + ';background:' + (act ? '#1d4ed8' : '#fff') + ';color:' + (act ? '#fff' : '#0f172a') + ';font-weight:700;cursor:pointer;">' + f.label + '</button>';
    }).join('');

    var rowsHtmlSms = itemsSms.map(function (t, idx) {
      return '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:12px;background:#fff;margin-bottom:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">' +
          '<strong>' + escapeHtml(t.title || ('Template ' + (idx + 1))) + '</strong>' +
          '<button type="button" data-sms-copy="' + idx + '" style="padding:4px 10px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:6px;font-size:12px;cursor:pointer;">Copy</button>' +
        '</div>' +
        '<div style="font-size:13px;line-height:1.7;color:#1e293b;direction:rtl;text-align:right;margin-bottom:6px;">' + escapeHtml(t.body || '') + '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" data-sms-edit="' + idx + '" style="padding:4px 10px;border:1px solid #2563eb;background:#eff6ff;color:#1d4ed8;border-radius:6px;font-size:12px;cursor:pointer;">Edit</button>' +
          '<button type="button" data-sms-del="' + idx + '" style="padding:4px 10px;border:1px solid #dc2626;background:#fef2f2;color:#b91c1c;border-radius:6px;font-size:12px;cursor:pointer;">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('') || '<div style="color:#64748b;padding:12px;">Is folder mein koi template nahi hai.</div>';

    container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">11. SMS Templates</h2><div style="font-size:12px;color:#64748b;">Variables: {student_name}, {class_name}, {fn}, {bill_no}, {due_date}, {paid}, {balance}</div></div>' +
          '<button type="button" id="smsResetDefaultsBtn" style="padding:6px 12px;border:1px solid #94a3b8;background:#f8fafc;border-radius:6px;font-size:12px;cursor:pointer;">Reset Defaults</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' + tabsHtmlSms + '</div>' +
        '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:14px;">' +
          '<input id="smsTplTitleInp" type="text" placeholder="Template Title (e.g. Monthly Reminder)" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;" />' +
          '<textarea id="smsTplBodyInp" rows="3" placeholder="Urdu/English SMS text likhein..." style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;direction:rtl;"></textarea>' +
          '<button type="button" id="smsTplSaveBtn" style="padding:8px 16px;border:none;background:#16a34a;color:#fff;border-radius:7px;font-weight:700;cursor:pointer;">+ Save Template</button>' +
        '</div>' +
        rowsHtmlSms +
      '</div>';

    var editIdxSms = -1;
    container.querySelectorAll('[data-smsf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.smsFolder = btn.getAttribute('data-smsf');
        window.renderSchoolModule('sms_template', container, appState);
      });
    });

    var saveSmsStore = function (next) {
      try { localStorage.setItem('tlz_sms_templates_v1', JSON.stringify(next)); } catch (_) {}
      window.renderSchoolModule('sms_template', container, appState);
    };

    var saveBtnSms = container.querySelector('#smsTplSaveBtn');
    if (saveBtnSms) {
      saveBtnSms.addEventListener('click', function () {
        var title = (container.querySelector('#smsTplTitleInp').value || '').trim();
        var body = (container.querySelector('#smsTplBodyInp').value || '').trim();
        if (!title || !body) { alert('Title aur text dono darj karein.'); return; }
        var cur = window.tlzGetSmsTemplates();
        cur[activeSmsFolder] = Array.isArray(cur[activeSmsFolder]) ? cur[activeSmsFolder].slice() : [];
        if (editIdxSms >= 0 && cur[activeSmsFolder][editIdxSms]) {
          cur[activeSmsFolder][editIdxSms] = { id: cur[activeSmsFolder][editIdxSms].id || ('tpl_' + Date.now()), title: title, body: body };
        } else {
          cur[activeSmsFolder].push({ id: 'tpl_' + Date.now(), title: title, body: body });
        }
        saveSmsStore(cur);
      });
    }

    container.querySelectorAll('[data-sms-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = itemsSms[Number(btn.getAttribute('data-sms-copy'))];
        if (!item) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(item.body || '').then(function () { alert('Template copied!'); });
        } else { alert(item.body || ''); }
      });
    });

    container.querySelectorAll('[data-sms-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-sms-edit'));
        var item = itemsSms[i];
        if (!item) return;
        editIdxSms = i;
        container.querySelector('#smsTplTitleInp').value = item.title || '';
        container.querySelector('#smsTplBodyInp').value = item.body || '';
        if (saveBtnSms) saveBtnSms.textContent = 'Update Template';
      });
    });

    container.querySelectorAll('[data-sms-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-sms-del'));
        if (!confirm('Yeh template delete karein?')) return;
        var cur = window.tlzGetSmsTemplates();
        cur[activeSmsFolder] = (cur[activeSmsFolder] || []).filter(function (_, idx) { return idx !== i; });
        saveSmsStore(cur);
      });
    });

    var resetBtnSms = container.querySelector('#smsResetDefaultsBtn');
    if (resetBtnSms) {
      resetBtnSms.addEventListener('click', function () {
        if (!confirm('Tamam default SMS templates restore karein?')) return;
        try { localStorage.removeItem('tlz_sms_templates_v1'); } catch (_) {}
        window.renderSchoolModule('sms_template', container, appState);
      });
    }
    return;
  }

  // ==========================================================================
  // 12. SETTING MODULE
  // ==========================================================================
  if (key === 'setting') {
    const res = await fetch('/api/settings').then((r) => r.json()).catch(() => ({}));
    const s = res.settings || {};
    container.innerHTML =
      '<div class="card">' +
        '<h2 style="margin-top:0;">12. School Settings & Branding</h2>' +
        '<form id="settingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">' +
          '<label>School Name<input name="school_name" value="' + escapeHtml(s.school_name || 'The Learning Zone') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>System Label<input name="system_label" value="' + escapeHtml(s.system_label || 'Enterprise School OS') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Campus Location<input name="campus_location" value="' + escapeHtml(s.campus_location || 'Adda 143 Murad, Hasilpur') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Phone<input name="phone" value="' + escapeHtml(s.phone || '') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Email<input name="email" value="' + escapeHtml(s.email || '') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Session Year<input name="session_year" value="' + escapeHtml(s.session_year || '2026-2027') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Logo URL<input name="logo_url" value="' + escapeHtml(s.logo_url || '') + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Topbar Color<input type="color" name="theme_color" value="' + escapeHtml(s.theme_color || '#0f172a') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label>Accent Color<input type="color" name="accent_color" value="' + escapeHtml(s.accent_color || '#1d4ed8') + '" style="width:100%;height:38px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<div style="grid-column:1/-1;"><button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:10px 20px;border-radius:8px;font-weight:700;cursor:pointer;">Save Settings</button></div>' +
        '</form>' +
        '<div id="settingsMsg" style="margin-top:10px;font-weight:700;"></div>' +
      '</div>';

    document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      const r = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const j = await r.json();
      const msg = document.getElementById('settingsMsg');
      if (j.ok && j.settings) {
        if (window.applySchoolBranding) window.applySchoolBranding(j.settings);
        if (msg) { msg.style.color = '#059669'; msg.textContent = 'Settings saved successfully!'; }
      } else if (msg) {
        msg.style.color = '#dc2626';
        msg.textContent = 'Error: ' + (j.error || 'Failed to save settings');
      }
    });
    return;
  }

  // Fallback for remaining modules
  container.innerHTML = '<div class="card"><h2 style="margin-top:0;">' + escapeHtml(String(key || 'Module').toUpperCase()) + '</h2><p>Module connected and ready.</p></div>';
};
`;

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});

const EXAM_MODULE_JS = `
(function () {
  var LS_KEY = 'tlz_exam_module_v3';
  var DEFAULT_EXAM_STATE = {
    tab: 'dashboard',
    activeExamId: 'ex_mid_2026',
    activeClass: 'Class 5',
    activeSection: 'All',
    activeSubjectId: 'sub_eng',
    activeStudentId: 'st_1',
    exams: [
      { id: 'ex_mid_2026', name: 'Mid Term Exam 2026', term: 'Mid Term', session: '2026-2027', start_date: '2026-10-12', end_date: '2026-10-20', status: 'Published' },
      { id: 'ex_fin_2027', name: 'Final Term Exam 2027', term: 'Final Term', session: '2026-2027', start_date: '2027-03-01', end_date: '2027-03-12', status: 'Scheduled' }
    ],
    subjects: [
      { id: 'sub_eng', name: 'English', total: 100, passing: 40, theory: 80, practical: 20 },
      { id: 'sub_urd', name: 'Urdu', total: 100, passing: 40, theory: 100, practical: 0 },
      { id: 'sub_mth', name: 'Mathematics', total: 100, passing: 40, theory: 100, practical: 0 },
      { id: 'sub_sci', name: 'General Science', total: 100, passing: 40, theory: 75, practical: 25 },
      { id: 'sub_isl', name: 'Islamiat', total: 50, passing: 20, theory: 50, practical: 0 }
    ],
    gradingRules: [
      { grade: 'A+', min: 90, gpa: 4.0, remarks: 'Outstanding' },
      { grade: 'A', min: 80, gpa: 3.7, remarks: 'Excellent' },
      { grade: 'B', min: 70, gpa: 3.0, remarks: 'Very Good' },
      { grade: 'C', min: 60, gpa: 2.3, remarks: 'Good' },
      { grade: 'D', min: 50, gpa: 1.7, remarks: 'Fair' },
      { grade: 'E', min: 40, gpa: 1.0, remarks: 'Pass' },
      { grade: 'F', min: 0, gpa: 0.0, remarks: 'Needs Improvement' }
    ],
    datesheet: [
      { id: 'ds_1', exam_id: 'ex_mid_2026', class_name: 'Class 5', subject: 'English', date: '2026-10-12', day: 'Monday', time: '08:30 AM - 11:00 AM', room: 'Room 101' },
      { id: 'ds_2', exam_id: 'ex_mid_2026', class_name: 'Class 5', subject: 'Mathematics', date: '2026-10-14', day: 'Wednesday', time: '08:30 AM - 11:00 AM', room: 'Room 101' },
      { id: 'ds_3', exam_id: 'ex_mid_2026', class_name: 'Class 5', subject: 'Urdu', date: '2026-10-16', day: 'Friday', time: '08:30 AM - 11:00 AM', room: 'Room 101' }
    ],
    marks: {
      ex_mid_2026: {
        st_1: { sub_eng: { theory: 72, practical: 18, absent: false }, sub_urd: { theory: 84, practical: 0, absent: false }, sub_mth: { theory: 88, practical: 0, absent: false }, sub_sci: { theory: 64, practical: 22, absent: false }, sub_isl: { theory: 45, practical: 0, absent: false } },
        st_2: { sub_eng: { theory: 62, practical: 16, absent: false }, sub_urd: { theory: 76, practical: 0, absent: false }, sub_mth: { theory: 69, practical: 0, absent: false }, sub_sci: { theory: 58, practical: 19, absent: false }, sub_isl: { theory: 41, practical: 0, absent: false } },
        st_3: { sub_eng: { theory: 28, practical: 8, absent: false }, sub_urd: { theory: 52, practical: 0, absent: false }, sub_mth: { theory: 34, practical: 0, absent: false }, sub_sci: { theory: 31, practical: 10, absent: false }, sub_isl: { theory: 24, practical: 0, absent: false } }
      }
    },
    manualStudents: [
      { id: 'st_1', full_name: 'Ali Raza', father_name: 'Muhammad Akram', class_name: 'Class 5', section_name: 'Limelight', roll_no: '501', family_number: 'FN-001', phone: '03001234567' },
      { id: 'st_2', full_name: 'Ayesha Fatima', father_name: 'Tariq Mahmood', class_name: 'Class 5', section_name: 'Limelight', roll_no: '502', family_number: 'FN-002', phone: '03018559907' },
      { id: 'st_3', full_name: 'Usman Khan', father_name: 'Imran Khan', class_name: 'Class 5', section_name: 'Sapphire', roll_no: '503', family_number: 'FN-003', phone: '03021234567' }
    ],
    attendanceStats: {
      st_1: { working: 110, present: 104 },
      st_2: { working: 110, present: 101 },
      st_3: { working: 110, present: 89 }
    },
    teacherRemarks: {
      st_1: 'Excellent participation in class. Keep up the great effort!',
      st_2: 'Very neat work and consistent academic progress.',
      st_3: 'Needs extra practice in Mathematics and English grammar.'
    }
  };

  function exEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function exFmtDate(val) {
    if (!val) return '-';
    var s = String(val).slice(0, 10);
    var p = s.split('-');
    return p.length === 3 && p[0].length === 4 ? p[2] + '-' + p[1] + '-' + p[0] : s;
  }

  function loadExamState() {
    if (typeof window === 'undefined') {
      return JSON.parse(JSON.stringify(DEFAULT_EXAM_STATE));
    }
    try {
      var raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_KEY) : null;
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.exams)) {
          return Object.assign({}, DEFAULT_EXAM_STATE, parsed);
        }
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_EXAM_STATE));
  }

  function saveExamState(st) {
    if (typeof window !== 'undefined') {
      window.__TLZ_EXAM_V3 = st;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LS_KEY, JSON.stringify(st));
        }
      } catch (_) {}
    }
  }

function hydrateExamFromCloud(st) {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return Promise.resolve(st);
    }
    var needStudents = !(window.__TLZ_RECEIPT_CTX && Array.isArray(window.__TLZ_RECEIPT_CTX.students) && window.__TLZ_RECEIPT_CTX.students.length);
    var stuPromise = needStudents
      ? fetch('/?api=data&table=students')
          .then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (j) {
            if (j && Array.isArray(j.rows) && j.rows.length) {
              window.__TLZ_RECEIPT_CTX = Object.assign({}, window.__TLZ_RECEIPT_CTX || {}, { students: j.rows });
            }
          })
          .catch(function () {})
      : Promise.resolve();

    var examId = encodeURIComponent(st.activeExamId || 'ex_mid_2026');
    return stuPromise.then(function () {
      return fetch('/api/exam/results?exam_id=' + examId)
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (j) {
          if (j && Array.isArray(j.rows) && j.rows.length) {
            if (!st.marks) st.marks = {};
            j.rows.forEach(function (row) {
              var eId = String(row.exam_id || st.activeExamId || 'ex_mid_2026');
              var sId = String(row.student_id || '');
              var subId = String(row.subject_id || '');
              if (!sId || !subId) return;
              if (!st.marks[eId]) st.marks[eId] = {};
              if (!st.marks[eId][sId]) st.marks[eId][sId] = {};
              st.marks[eId][sId][subId] = {
                theory: Number(row.theory_marks || 0),
                practical: Number(row.practical_marks || 0),
                absent: Boolean(row.absent)
              };
            });
            saveExamState(st);
          }
          return st;
        })
        .catch(function () { return st; });
    });
  }
  function getExamStudents(st) {
    var live = (typeof window !== 'undefined' && window.__TLZ_RECEIPT_CTX && Array.isArray(window.__TLZ_RECEIPT_CTX.students) && window.__TLZ_RECEIPT_CTX.students.length)
      ? window.__TLZ_RECEIPT_CTX.students
      : null;
    if (live) {
      return live.map(function (s, idx) {
        return {
          id: String(s.id || ('live_' + idx)),
          full_name: s.full_name || s.name || ('Student ' + (idx + 1)),
          father_name: s.father_name || s.guardian_name || '-',
          class_name: s.class_name || 'Class 5',
          section_name: s.section_name || 'A',
          roll_no: s.roll_no || s.student_code || s.admission_no || String(idx + 1),
          family_number: s.family_number || s.family_code || '-',
          phone: s.father_whatsapp || s.father_mobile || s.phone || ''
        };
      });
    }
    return Array.isArray(st && st.manualStudents) && st.manualStudents.length
      ? st.manualStudents
      : (typeof DEFAULT_EXAM_STATE !== 'undefined' && DEFAULT_EXAM_STATE.manualStudents ? DEFAULT_EXAM_STATE.manualStudents : []);
  }

  function calcGrade(pct, rules) {
    var sorted = (rules || DEFAULT_EXAM_STATE.gradingRules).slice().sort(function (a, b) { return Number(b.min) - Number(a.min); });
    for (var i = 0; i < sorted.length; i++) {
      if (pct >= Number(sorted[i].min)) return sorted[i];
    }
    return { grade: 'F', gpa: 0.0, remarks: 'Needs Improvement' };
  }

  function computeStudentResult(st, examId, studentObj) {
    var exMarks = (st.marks && st.marks[examId] && st.marks[examId][studentObj.id]) || {};
    var totalMax = 0, totalObt = 0, failedAny = false;
    var rows = (st.subjects || []).map(function (sub) {
      var m = exMarks[sub.id] || { theory: 0, practical: 0, absent: false };
      var obt = m.absent ? 0 : (Number(m.theory || 0) + Number(m.practical || 0));
      var max = Number(sub.total || 100);
      var pass = Number(sub.passing || Math.round(max * 0.4));
      var pct = max > 0 ? Math.round((obt / max) * 1000) / 10 : 0;
      var g = m.absent ? { grade: 'AB', gpa: 0, remarks: 'Absent' } : calcGrade(pct, st.gradingRules);
      if (m.absent || obt < pass) failedAny = true;
      totalMax += max;
      totalObt += obt;
      return {
        subject: sub.name, subjectId: sub.id, max: max, passing: pass,
        theory: m.absent ? 'AB' : Number(m.theory || 0),
        practical: m.absent ? 'AB' : Number(m.practical || 0),
        obtained: m.absent ? 'AB' : obt, obtNum: obt, pct: pct,
        grade: g.grade, gpa: g.gpa, remarks: g.remarks, absent: !!m.absent,
        status: m.absent ? 'Absent' : (obt >= pass ? 'Pass' : 'Fail')
      };
    });
    var overallPct = totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    var og = calcGrade(overallPct, st.gradingRules);
    return {
      student: studentObj, rows: rows, totalMax: totalMax, totalObt: totalObt,
      pct: overallPct, grade: failedAny ? 'F' : og.grade, gpa: failedAny ? 0 : og.gpa,
      status: failedAny ? 'Fail' : 'Pass', remarks: og.remarks
    };
  }

  function renderExamModuleV3(container, appState) {
    if (typeof window === 'undefined' || !container) return;
    var st = window.__TLZ_EXAM_V3 || loadExamState();
    saveExamState(st);
    if (!st.__cloudHydrated) {
      st.__cloudHydrated = true;
      hydrateExamFromCloud(st).then(function () {
        renderExamModuleV3(container, appState);
      });
    }
   var students = Array.isArray(getExamStudents(st)) ? getExamStudents(st) : [];
    var examsArr = Array.isArray(st.exams) ? st.exams : [];
    var activeExam = examsArr.find(function (e) { return e.id === st.activeExamId; }) || examsArr[0] || {};
    var filteredStudents = students.filter(function (s) {
      var okC = !st.activeClass || st.activeClass === 'All' || s.class_name === st.activeClass;
      var okS = !st.activeSection || st.activeSection === 'All' || s.section_name === st.activeSection;
      return okC && okS;
    });
    if (!filteredStudents.length) filteredStudents = students;

    var resultsList = filteredStudents.map(function (stu) {
      return computeStudentResult(st, activeExam.id, stu);
    }).sort(function (a, b) { return b.totalObt - a.totalObt; });
    resultsList.forEach(function (r, idx) { r.position = idx + 1; });

    var classList = ['All'].concat(Array.from(new Set(students.map(function (s) { return s.class_name; }).filter(Boolean))));
    var secList = ['All'].concat(Array.from(new Set(students.map(function (s) { return s.section_name; }).filter(Boolean))));
    var tabs = [
      ['dashboard', '0. Dashboard'],
      ['setup', '1. Exams & Subjects'],
      ['datesheet', '2. Date Sheet & Seating'],
      ['admit', '3. Roll No Slips'],
      ['marks', '4. Marks Entry'],
      ['gazette', '5. Tabulation & Positions'],
      ['report', '6. Report Cards (Print)'],
      ['whatsapp', '7. WhatsApp Results'],
      ['analytics', '8. Analytics & Grading']
    ];

    var passedCount = resultsList.filter(function (r) { return r.status === 'Pass'; }).length;
    var failedCount = resultsList.length - passedCount;
    var avgPct = resultsList.length ? Math.round((resultsList.reduce(function (a, b) { return a + b.pct; }, 0) / resultsList.length) * 10) / 10 : 0;
    var topStudent = resultsList[0] || null;

    var bodyHtml = '';
    if (st.tab === 'dashboard') {
      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:16px;">' +
          '<div style="background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;padding:15px;border-radius:12px;"><div style="font-size:11px;font-weight:700;opacity:.9;">ACTIVE STUDENTS</div><div style="font-size:28px;font-weight:800;">' + resultsList.length + '</div><div style="font-size:12px;">' + exEsc(activeExam.name || '') + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:15px;border-radius:12px;"><div style="font-size:11px;font-weight:700;opacity:.9;">PASSED</div><div style="font-size:28px;font-weight:800;">' + passedCount + '</div><div style="font-size:12px;">Pass Rate: ' + (resultsList.length ? Math.round((passedCount / resultsList.length) * 100) : 0) + '%</div></div>' +
          '<div style="background:linear-gradient(135deg,#b91c1c,#ef4444);color:#fff;padding:15px;border-radius:12px;"><div style="font-size:11px;font-weight:700;opacity:.9;">NEEDS ATTENTION</div><div style="font-size:28px;font-weight:800;">' + failedCount + '</div><div style="font-size:12px;">Below passing marks</div></div>' +
          '<div style="background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;padding:15px;border-radius:12px;"><div style="font-size:11px;font-weight:700;opacity:.9;">CLASS AVERAGE</div><div style="font-size:28px;font-weight:800;">' + avgPct + '%</div><div style="font-size:12px;">Top: ' + (topStudent ? exEsc(topStudent.student.full_name) + ' (' + topStudent.pct + '%)' : '-') + '</div></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#fff;">' +
            '<h4 style="margin:0 0 10px;color:#1e3a8a;">Top Performers Leaderboard</h4>' +
            '<table style="margin-top:0;font-size:13px;"><thead><tr><th>Pos</th><th>Student</th><th>Obt/Total</th><th>%</th><th>Grade</th></tr></thead><tbody>' +
            resultsList.slice(0, 5).map(function (r) {
              return '<tr><td><strong>#' + r.position + '</strong></td><td>' + exEsc(r.student.full_name) + '</td><td>' + r.totalObt + ' / ' + r.totalMax + '</td><td>' + r.pct + '%</td><td><span style="background:#dbeafe;color:#1e3a8a;padding:2px 8px;border-radius:999px;font-weight:700;">' + r.grade + '</span></td></tr>';
            }).join('') +
            '</tbody></table>' +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#fff;">' +
            '<h4 style="margin:0 0 10px;color:#0f766e;">Quick Exam Workflow</h4>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<button type="button" data-exjump="setup" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;cursor:pointer;">+ Create Exam / Subject</button>' +
              '<button type="button" data-exjump="marks" style="padding:10px;border:none;border-radius:8px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Enter Marks</button>' +
              '<button type="button" data-exjump="report" style="padding:10px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Print Report Card</button>' +
              '<button type="button" data-exjump="whatsapp" style="padding:10px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer;">WhatsApp Results</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else if (st.tab === 'setup') {
      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;">' +
          '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#f8fafc;">' +
            '<h4 style="margin:0 0 10px;">Add New Exam</h4>' +
            '<div style="display:grid;gap:8px;">' +
              '<input id="exNewName" placeholder="Exam Name (e.g. First Term 2026)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                '<input id="exNewStart" type="date" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
                '<input id="exNewEnd" type="date" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '</div>' +
              '<button type="button" id="exAddExamBtn" style="padding:8px 14px;border:none;border-radius:7px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">+ Save Exam</button>' +
            '</div>' +
            '<table style="font-size:12px;"><thead><tr><th>Exam</th><th>Dates</th><th>Status</th></tr></thead><tbody>' +
            st.exams.map(function (e) {
              return '<tr><td><strong>' + exEsc(e.name) + '</strong></td><td>' + exFmtDate(e.start_date) + ' to ' + exFmtDate(e.end_date) + '</td><td>' + exEsc(e.status) + '</td></tr>';
            }).join('') +
            '</tbody></table>' +
          '</div>' +
          '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#f8fafc;">' +
            '<h4 style="margin:0 0 10px;">Subjects & Marks Setup</h4>' +
            '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:6px;margin-bottom:8px;">' +
              '<input id="exSubName" placeholder="Subject Name" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="exSubTotal" type="number" value="100" placeholder="Total" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="exSubTheory" type="number" value="80" placeholder="Theory" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="exSubPrac" type="number" value="20" placeholder="Prac" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
            '<button type="button" id="exAddSubBtn" style="padding:8px 14px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">+ Add Subject</button>' +
            '<table style="font-size:12px;"><thead><tr><th>Subject</th><th>Total</th><th>Theory</th><th>Prac</th><th>Pass</th></tr></thead><tbody>' +
            st.subjects.map(function (sub) {
              return '<tr><td><strong>' + exEsc(sub.name) + '</strong></td><td>' + sub.total + '</td><td>' + sub.theory + '</td><td>' + sub.practical + '</td><td>' + sub.passing + '</td></tr>';
            }).join('') +
            '</tbody></table>' +
          '</div>' +
        '</div>';
    } else if (st.tab === 'datesheet') {
      var dsList = st.datesheet.filter(function (d) { return d.exam_id === activeExam.id; });
      bodyHtml =
        '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;margin-bottom:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:end;">' +
          '<input id="dsSub" placeholder="Subject" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="dsDate" type="date" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="dsTime" value="08:30 AM - 11:00 AM" placeholder="Time" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="dsRoom" value="Room 101" placeholder="Room / Hall" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<button type="button" id="exAddDsBtn" style="padding:8px 12px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">+ Add Paper</button>' +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><strong>Date Sheet — ' + exEsc(activeExam.name) + '</strong><button type="button" onclick="window.print()" style="padding:6px 12px;border:none;border-radius:6px;background:#0f172a;color:#fff;font-weight:700;cursor:pointer;">Print Date Sheet</button></div>' +
        '<table><thead><tr><th>Date</th><th>Class</th><th>Subject</th><th>Time</th><th>Room</th></tr></thead><tbody>' +
        (dsList.map(function (d) {
          return '<tr><td><strong>' + exFmtDate(d.date) + '</strong></td><td>' + exEsc(d.class_name) + '</td><td>' + exEsc(d.subject) + '</td><td>' + exEsc(d.time) + '</td><td>' + exEsc(d.room) + '</td></tr>';
        }).join('') || '<tr><td colspan="5">No papers scheduled yet.</td></tr>') +
        '</tbody></table>';
    } else if (st.tab === 'admit') {
      var dsForAdmit = st.datesheet.filter(function (d) { return d.exam_id === activeExam.id; });
      bodyHtml =
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><strong>Roll Number Slips / Admit Cards (' + filteredStudents.length + ' Students)</strong><button type="button" onclick="window.print()" style="padding:7px 14px;border:none;border-radius:7px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print All Admit Cards</button></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;">' +
        filteredStudents.map(function (stu) {
          return (
            '<div style="border:2px solid #1e3a8a;border-radius:10px;overflow:hidden;background:#fff;page-break-inside:avoid;">' +
              '<div style="background:linear-gradient(90deg,#1e3a8a,#0f766e);color:#fff;padding:10px 14px;text-align:center;"><div style="font-weight:800;font-size:14px;">THE LEARNING ZONE SYSTEM OF EDUCATION</div><div style="font-size:11px;color:#fde68a;">ROLL NUMBER SLIP &bull; ' + exEsc(activeExam.name) + '</div></div>' +
              '<div style="padding:10px 14px;font-size:12px;display:grid;grid-template-columns:1fr 1fr;gap:4px;">' +
                '<div><strong>Name:</strong> ' + exEsc(stu.full_name) + '</div><div><strong>Roll No:</strong> ' + exEsc(stu.roll_no) + '</div>' +
                '<div><strong>Class:</strong> ' + exEsc(stu.class_name + ' - ' + stu.section_name) + '</div><div><strong>FN:</strong> ' + exEsc(stu.family_number) + '</div>' +
              '</div>' +
              '<div style="padding:0 14px 10px;"><table style="margin-top:4px;font-size:11px;"><thead><tr><th>Date</th><th>Subject</th><th>Time</th><th>Room</th></tr></thead><tbody>' +
              dsForAdmit.map(function (d) { return '<tr><td>' + exFmtDate(d.date) + '</td><td>' + exEsc(d.subject) + '</td><td>' + exEsc(d.time) + '</td><td>' + exEsc(d.room) + '</td></tr>'; }).join('') +
              '</tbody></table></div>' +
              '<div style="display:flex;justify-content:space-between;padding:8px 14px 12px;font-size:11px;color:#475569;"><span>Controller of Exams</span><span>Principal Signature</span></div>' +
            '</div>'
          );
        }).join('') +
        '</div>';
    } else if (st.tab === 'marks') {
      var curSub = st.subjects.find(function (x) { return x.id === st.activeSubjectId; }) || st.subjects[0];
      bodyHtml =
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #cbd5e1;">' +
          '<label style="font-size:13px;font-weight:700;">Subject: <select id="exMarkSubSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;margin-left:6px;">' +
          st.subjects.map(function (sub) {
            return '<option value="' + exEsc(sub.id) + '"' + (sub.id === curSub.id ? ' selected' : '') + '>' + exEsc(sub.name) + ' (Max: ' + sub.total + ')</option>';
          }).join('') +
          '</select></label>' +
          '<div style="display:flex;gap:8px;"><button type="button" id="exSaveMarksBtn" style="padding:8px 16px;border:none;border-radius:7px;background:#059669;color:#fff;font-weight:700;cursor:pointer;">Save Marks</button></div>' +
        '</div>' +
        '<div style="overflow-x:auto;"><table style="margin-top:0;"><thead><tr><th>Roll</th><th>Student Name</th><th>Class</th><th>Theory (Max ' + curSub.theory + ')</th><th>Practical (Max ' + curSub.practical + ')</th><th>Absent</th><th>Total</th><th>%</th><th>Status</th></tr></thead><tbody>' +
        filteredStudents.map(function (stu) {
          var m = ((st.marks[activeExam.id] || {})[stu.id] || {})[curSub.id] || { theory: 0, practical: 0, absent: false };
          var tot = m.absent ? 0 : (Number(m.theory || 0) + Number(m.practical || 0));
          var pct = curSub.total > 0 ? Math.round((tot / curSub.total) * 100) : 0;
          var ok = !m.absent && tot >= curSub.passing;
          return (
            '<tr data-ex-stu="' + exEsc(stu.id) + '">' +
              '<td>' + exEsc(stu.roll_no) + '</td>' +
              '<td><strong>' + exEsc(stu.full_name) + '</strong></td>' +
              '<td>' + exEsc(stu.class_name + ' - ' + stu.section_name) + '</td>' +
              '<td><input type="number" class="ex-th-inp" min="0" max="' + curSub.theory + '" value="' + Number(m.theory || 0) + '" style="width:76px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;" /></td>' +
              '<td><input type="number" class="ex-pr-inp" min="0" max="' + curSub.practical + '" value="' + Number(m.practical || 0) + '" style="width:76px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;" /></td>' +
              '<td style="text-align:center;"><input type="checkbox" class="ex-ab-chk"' + (m.absent ? ' checked' : '') + ' /></td>' +
              '<td><strong>' + (m.absent ? 'AB' : tot) + ' / ' + curSub.total + '</strong></td>' +
              '<td>' + pct + '%</td>' +
              '<td><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:' + (ok ? '#dcfce7;color:#15803d' : '#fee2e2;color:#b91c1c') + ';">' + (m.absent ? 'Absent' : (ok ? 'Pass' : 'Fail')) + '</span></td>' +
            '</tr>'
          );
        }).join('') +
        '</tbody></table></div>';
    } else if (st.tab === 'gazette') {
      bodyHtml =
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><strong>Result Gazette & Merit Positions</strong><button type="button" onclick="window.print()" style="padding:7px 14px;border:none;border-radius:7px;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;">Print Gazette</button></div>' +
        '<div style="overflow-x:auto;"><table style="font-size:12px;margin-top:0;"><thead><tr><th>Pos</th><th>Roll</th><th>Student</th>' +
        st.subjects.map(function (sub) { return '<th>' + exEsc(sub.name) + ' (' + sub.total + ')</th>'; }).join('') +
        '<th>Obtained</th><th>%</th><th>Grade</th><th>Status</th></tr></thead><tbody>' +
        resultsList.map(function (r) {
          return '<tr><td><strong>#' + r.position + '</strong></td><td>' + exEsc(r.student.roll_no) + '</td><td><strong>' + exEsc(r.student.full_name) + '</strong></td>' +
            r.rows.map(function (x) { return '<td style="color:' + (x.status === 'Pass' ? '#0f172a' : '#b91c1c;font-weight:700') + ';">' + x.obtained + '</td>'; }).join('') +
            '<td><strong>' + r.totalObt + '/' + r.totalMax + '</strong></td><td>' + r.pct + '%</td><td><strong>' + r.grade + '</strong></td>' +
            '<td><span style="padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:' + (r.status === 'Pass' ? '#dcfce7;color:#15803d' : '#fee2e2;color:#b91c1c') + ';">' + r.status + '</span></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    } else if (st.tab === 'report') {
      var targetRes = resultsList.find(function (r) { return r.student.id === st.activeStudentId; }) || resultsList[0];
      var att = (st.attendanceStats && st.attendanceStats[targetRes.student.id]) || { working: 110, present: 100 };
      var attPct = att.working > 0 ? Math.round((att.present / att.working) * 100) : 0;
      var rem = (st.teacherRemarks && st.teacherRemarks[targetRes.student.id]) || targetRes.remarks;
      bodyHtml =
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<label style="font-size:13px;font-weight:700;">Select Student: <select id="exRepStuSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;margin-left:6px;">' +
          resultsList.map(function (r) {
            return '<option value="' + exEsc(r.student.id) + '"' + (r.student.id === targetRes.student.id ? ' selected' : '') + '>' + exEsc(r.student.full_name) + ' (' + r.pct + '% - #' + r.position + ')</option>';
          }).join('') +
          '</select></label>' +
          '<button type="button" onclick="window.print()" style="padding:8px 16px;border:none;border-radius:7px;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">Print A4 Result Card</button>' +
        '</div>' +
        '<div class="tlz-ledger-sheet">' +
          '<div class="tlz-ledger-banner"><h3>THE LEARNING ZONE SYSTEM OF EDUCATION</h3><p>Adda 143 Murad, Hasilpur &bull; Academic Report Card</p></div>' +
          '<div class="tlz-ledger-body">' +
            '<div class="tlz-ledger-pill-wrap"><div class="tlz-ledger-pill">' + exEsc(activeExam.name) + ' &mdash; RESULT CARD</div></div>' +
            '<div class="tlz-ledger-meta">' +
              '<div><strong>Student:</strong> ' + exEsc(targetRes.student.full_name) + '</div>' +
              '<div><strong>Father:</strong> ' + exEsc(targetRes.student.father_name) + '</div>' +
              '<div><strong>Class:</strong> ' + exEsc(targetRes.student.class_name + ' - ' + targetRes.student.section_name) + '</div>' +
              '<div><strong>Roll No:</strong> ' + exEsc(targetRes.student.roll_no) + '</div>' +
            '</div>' +
            '<div class="tlz-ledger-cards">' +
              '<div class="tlz-ledger-card dues"><div class="tlz-ledger-card-label">OBTAINED / TOTAL</div><div class="tlz-ledger-card-val">' + targetRes.totalObt + ' / ' + targetRes.totalMax + '</div></div>' +
              '<div class="tlz-ledger-card paid"><div class="tlz-ledger-card-label">PERCENTAGE &amp; GRADE</div><div class="tlz-ledger-card-val">' + targetRes.pct + '% (' + targetRes.grade + ')</div></div>' +
              '<div class="tlz-ledger-card balance"><div class="tlz-ledger-card-label">POSITION &amp; ATTENDANCE</div><div class="tlz-ledger-card-val">#' + targetRes.position + ' &bull; ' + attPct + '%</div></div>' +
            '</div>' +
            '<table class="tlz-ledger-table"><thead><tr><th>Subject</th><th>Max Marks</th><th>Theory</th><th>Practical</th><th>Obtained</th><th>%</th><th>Grade</th><th>Status</th></tr></thead><tbody>' +
            targetRes.rows.map(function (row) {
              return '<tr><td><strong>' + exEsc(row.subject) + '</strong></td><td>' + row.max + '</td><td>' + row.theory + '</td><td>' + row.practical + '</td><td><strong>' + row.obtained + '</strong></td><td>' + row.pct + '%</td><td>' + row.grade + '</td><td style="font-weight:700;color:' + (row.status === 'Pass' ? '#059669' : '#b91c1c') + ';">' + row.status + '</td></tr>';
            }).join('') +
            '</tbody></table>' +
            '<div style="margin-top:12px;padding:10px 12px;background:#f8fafc;border-left:4px solid #1e3a8a;border-radius:6px;font-size:13px;"><strong>Teacher Remarks:</strong> ' + exEsc(rem) + '</div>' +
            '<div class="tlz-ledger-footer-bars"><span></span><span></span><span></span></div>' +
            '<div class="tlz-ledger-sign-row"><div class="tlz-ledger-sign-line">Class Teacher</div><div class="tlz-ledger-sign-line">Parent Signature</div><div class="tlz-ledger-sign-line">Principal</div></div>' +
          '</div>' +
        '</div>';
    } else if (st.tab === 'whatsapp') {
      var waRes = resultsList.find(function (r) { return r.student.id === st.activeStudentId; }) || resultsList[0];
      var waMsg = [
        'Assalam-o-Alaikum!',
        'The Learning Zone School (Adda 143 Murad, Hasilpur)',
        'Result Alert: ' + (activeExam.name || ''),
        'Student: ' + waRes.student.full_name + ' (' + waRes.student.class_name + ')',
        'Marks: ' + waRes.totalObt + ' / ' + waRes.totalMax + ' (' + waRes.pct + '%)',
        'Grade: ' + waRes.grade + ' | Position: #' + waRes.position + ' | Status: ' + waRes.status,
        '',
        'محترم والدین! ' + waRes.student.full_name + ' کا رزلٹ کارڈ تیار ہے۔ برائے کرم اسکول سے وصول کریں یا رابطہ فرمائیں۔'
      ].join('\\n');
      var rawPh = String(waRes.student.phone || '').replace(/\\D/g, '');
      var waPh = rawPh.indexOf('03') === 0 ? '92' + rawPh.slice(1) : rawPh;
      bodyHtml =
        '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px;">' +
          '<select id="exWaStuSel" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;">' +
          resultsList.map(function (r) { return '<option value="' + exEsc(r.student.id) + '"' + (r.student.id === waRes.student.id ? ' selected' : '') + '>' + exEsc(r.student.full_name) + ' (' + exEsc(r.student.phone || 'No Phone') + ')</option>'; }).join('') +
          '</select>' +
          '<a href="' + (waPh ? 'https://wa.me/' + waPh + '?text=' + encodeURIComponent(waMsg) : '#') + '" target="_blank" rel="noopener" style="padding:8px 14px;background:#16a34a;color:#fff;border-radius:7px;text-decoration:none;font-weight:700;">Send on WhatsApp</a>' +
          '<button type="button" id="exCopyWaBtn" style="padding:8px 14px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:7px;font-weight:700;cursor:pointer;">Copy Message</button>' +
        '</div>' +
        '<textarea id="exWaText" rows="9" style="width:100%;padding:10px;border:1px solid #86efac;border-radius:8px;background:#f0fdf4;font-size:13px;">' + exEsc(waMsg) + '</textarea>';
    } else if (st.tab === 'analytics') {
      var subBars = st.subjects.map(function (sub) {
        var scores = resultsList.map(function (r) {
          var row = r.rows.find(function (x) { return x.subjectId === sub.id; });
          return row ? row.pct : 0;
        });
        var sAvg = scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length) : 0;
        return '<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:4px;"><span>' + exEsc(sub.name) + '</span><span>' + sAvg + '% avg</span></div><div style="height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;"><div style="width:' + sAvg + '%;height:100%;background:linear-gradient(90deg,#1e3a8a,#0f766e);"></div></div></div>';
      }).join('');
      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#fff;"><h4 style="margin:0 0 12px;">Subject-Wise Class Average</h4>' + subBars + '</div>' +
          '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#fff;"><h4 style="margin:0 0 10px;">Grading Scale</h4><table style="margin-top:0;font-size:12px;"><thead><tr><th>Grade</th><th>Min %</th><th>GPA</th><th>Remarks</th></tr></thead><tbody>' +
          st.gradingRules.map(function (g) { return '<tr><td><strong>' + g.grade + '</strong></td><td>' + g.min + '%</td><td>' + g.gpa + '</td><td>' + exEsc(g.remarks) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' +
        '</div>';
    }

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">5. Examination &amp; Result Management</h2><div style="font-size:12px;color:#64748b;">The Learning Zone System of Education &bull; Session 2026-2027</div></div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
            '<select id="exActiveExamSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600;">' + st.exams.map(function (e) { return '<option value="' + exEsc(e.id) + '"' + (e.id === activeExam.id ? ' selected' : '') + '>' + exEsc(e.name) + '</option>'; }).join('') + '</select>' +
            '<select id="exClassFilter" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + classList.map(function (c) { return '<option value="' + exEsc(c) + '"' + (c === st.activeClass ? ' selected' : '') + '>' + exEsc(c) + '</option>'; }).join('') + '</select>' +
            '<select id="exSecFilter" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + secList.map(function (c) { return '<option value="' + exEsc(c) + '"' + (c === st.activeSection ? ' selected' : '') + '>' + exEsc(c) + '</option>'; }).join('') + '</select>' +
          '</div>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;margin-bottom:14px;">' +
          tabs.map(function (t) {
            var act = st.tab === t[0];
            return '<button type="button" data-extab="' + t[0] + '" style="padding:7px 11px;border-radius:7px;border:1px solid ' + (act ? '#1d4ed8' : '#cbd5e1') + ';background:' + (act ? '#1d4ed8' : '#f8fafc') + ';color:' + (act ? '#fff' : '#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + t[1] + '</button>';
          }).join('') +
        '</div>' +
        bodyHtml +
      '</div>';

    var rerender = function () { saveExamState(st); renderExamModuleV3(container, appState); };
    container.querySelectorAll('[data-extab]').forEach(function (b) { b.onclick = function () { st.tab = b.getAttribute('data-extab'); rerender(); }; });
    container.querySelectorAll('[data-exjump]').forEach(function (b) { b.onclick = function () { st.tab = b.getAttribute('data-exjump'); rerender(); }; });
var exSel = document.getElementById('exActiveExamSel');
    if (exSel) exSel.onchange = async function () {
      st.activeExamId = exSel.value;
      st.__cloudHydrated = false;
      saveExamState(st);
      await hydrateExamFromCloud(st);
      st.__cloudHydrated = true;
      renderExamModuleV3(container, appState);
    };    var clsSel = document.getElementById('exClassFilter'); if (clsSel) clsSel.onchange = function () { st.activeClass = clsSel.value; rerender(); };
    var secSel = document.getElementById('exSecFilter'); if (secSel) secSel.onchange = function () { st.activeSection = secSel.value; rerender(); };
    var mSubSel = document.getElementById('exMarkSubSel'); if (mSubSel) mSubSel.onchange = function () { st.activeSubjectId = mSubSel.value; rerender(); };
    var repSel = document.getElementById('exRepStuSel'); if (repSel) repSel.onchange = function () { st.activeStudentId = repSel.value; rerender(); };
    var waSel = document.getElementById('exWaStuSel'); if (waSel) waSel.onchange = function () { st.activeStudentId = waSel.value; rerender(); };
    var copyWa = document.getElementById('exCopyWaBtn');
    if (copyWa) copyWa.onclick = function () {
      var txt = (document.getElementById('exWaText') || {}).value || '';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { alert('Result message copied!'); });
      else alert(txt);
    };
    var addExBtn = document.getElementById('exAddExamBtn');
    if (addExBtn) addExBtn.onclick = function () {
      var nm = (document.getElementById('exNewName').value || '').trim();
      if (!nm) return alert('Exam name darj karein.');
      var id = 'ex_' + Date.now();
      st.exams.push({ id: id, name: nm, term: nm, session: '2026-2027', start_date: document.getElementById('exNewStart').value || '2026-12-01', end_date: document.getElementById('exNewEnd').value || '2026-12-10', status: 'Scheduled' });
      st.activeExamId = id;
      rerender();
    };
    var addSubBtn = document.getElementById('exAddSubBtn');
    if (addSubBtn) addSubBtn.onclick = function () {
      var nm = (document.getElementById('exSubName').value || '').trim();
      if (!nm) return alert('Subject name darj karein.');
      var tot = Number(document.getElementById('exSubTotal').value || 100);
      st.subjects.push({ id: 'sub_' + Date.now(), name: nm, total: tot, passing: Math.round(tot * 0.4), theory: Number(document.getElementById('exSubTheory').value || tot), practical: Number(document.getElementById('exSubPrac').value || 0) });
      rerender();
    };
    var addDsBtn = document.getElementById('exAddDsBtn');
    if (addDsBtn) addDsBtn.onclick = function () {
      var sb = (document.getElementById('dsSub').value || '').trim();
      if (!sb) return alert('Subject darj karein.');
      st.datesheet.push({ id: 'ds_' + Date.now(), exam_id: activeExam.id, class_name: st.activeClass === 'All' ? 'Class 5' : st.activeClass, subject: sb, date: document.getElementById('dsDate').value || '2026-12-20', day: '', time: document.getElementById('dsTime').value || '08:30 AM - 11:00 AM', room: document.getElementById('dsRoom').value || 'Room 101' });
      rerender();
    };
  var saveMarksBtn = document.getElementById('exSaveMarksBtn');
    if (saveMarksBtn) saveMarksBtn.onclick = async function () {
      var curSubId = st.activeSubjectId;
      var curSubObj = st.subjects.find(function (x) { return x.id === curSubId; }) || st.subjects[0] || {};
      if (!st.marks[activeExam.id]) st.marks[activeExam.id] = {};
      var cloudRows = [];

      container.querySelectorAll('tr[data-ex-stu]').forEach(function (tr) {
        var sid = tr.getAttribute('data-ex-stu');
        var stuObj = students.find(function (s) { return String(s.id) === String(sid); }) || {};
        var th = Number((tr.querySelector('.ex-th-inp') || {}).value || 0);
        var pr = Number((tr.querySelector('.ex-pr-inp') || {}).value || 0);
        var ab = !!(tr.querySelector('.ex-ab-chk') || {}).checked;
        if (!st.marks[activeExam.id][sid]) st.marks[activeExam.id][sid] = {};
        st.marks[activeExam.id][sid][curSubId] = { theory: th, practical: pr, absent: ab };

        cloudRows.push({
          exam_id: activeExam.id,
          exam_name: activeExam.name || '',
          student_id: sid,
          student_name: stuObj.full_name || '',
          class_name: stuObj.class_name || '',
          section_name: stuObj.section_name || '',
          roll_no: stuObj.roll_no || '',
          subject_id: curSubId,
          subject_name: curSubObj.name || '',
          theory_marks: ab ? 0 : th,
          practical_marks: ab ? 0 : pr,
          obtained_marks: ab ? 0 : (th + pr),
          total_marks: Number(curSubObj.total || 100),
          absent: ab,
          updated_at: new Date().toISOString()
        });
      });

      saveExamState(st);

      try {
        var resp = await fetch('/api/exam/save_marks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: cloudRows })
        });
        var out = await resp.json().catch(function () { return {}; });
        if (resp.ok && out.ok) {
          alert('Marks saved locally & synced to Supabase (' + (out.saved || cloudRows.length) + ' rows)!');
        } else {
          alert('Marks saved locally. Cloud sync notice: ' + (out.error || 'Check Supabase results table'));
        }
      } catch (_) {
        alert('Marks saved locally (offline/network issue).');
      }
      rerender();
    };
  }
window.renderAwardListExtensions = function (hostEl, ctx) {
  if (!hostEl) return;

  var TLZ_CLASS_CONFIG = {
    'Play Group': {
      sections: ['Butterfly', 'Rainbow', 'Dolphin'],
      subjects: ['Urdu', 'English', 'Math', 'Oral / Nazra', 'Drawing']
    },
    'Nursery': {
      sections: ['Butterfly', 'Rainbow', 'Dolphin'],
      subjects: ['Urdu', 'English', 'Math', 'GK', 'Nazra', 'Drawing']
    },
    'KG': {
      sections: ['Butterfly', 'Rainbow', 'Dolphin'],
      subjects: ['Urdu', 'English', 'Math', 'GK', 'Nazra', 'Drawing']
    },
    'Class 1': {
      sections: ['Rose', 'Tulip', 'Marigold'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat', 'GK']
    },
    'Class 2': {
      sections: ['Rose', 'Tulip', 'Marigold'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat', 'GK']
    },
    'Class 3': {
      sections: ['Rose', 'Tulip', 'Marigold'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat', 'Social Studies']
    },
    'Class 4': {
      sections: ['Rose', 'Tulip', 'Marigold'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat', 'Social Studies']
    },
    'Class 5': {
      sections: ['Limelight', 'Sapphire'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat', 'Social Studies', 'Computer']
    },
    'Class 6': {
      sections: ['Limelight', 'Sapphire'],
      subjects: ['Urdu', 'English', 'Math', 'General Science', 'Islamiat', 'History / Geo', 'Computer']
    },
    'Class 7': {
      sections: ['Limelight', 'Sapphire'],
      subjects: ['Urdu', 'English', 'Math', 'General Science', 'Islamiat', 'History / Geo', 'Computer']
    },
    'Class 8': {
      sections: ['Limelight', 'Sapphire'],
      subjects: ['Urdu', 'English', 'Math', 'General Science', 'Islamiat', 'History / Geo', 'Computer']
    },
    'Class 9': {
      sections: ['Biology', 'Computer'],
      subjects: ['Urdu', 'English', 'Math', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'Islamiat', 'Pak Studies']
    },
    'Class 10': {
      sections: ['Biology', 'Computer'],
      subjects: ['Urdu', 'English', 'Math', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'Islamiat', 'Pak Studies']
    }
  };

  var TLZ_CLASSES = Object.keys(TLZ_CLASS_CONFIG);
  var TLZ_GROUPS = ['N/A', 'General', 'Biology', 'Computer'];
  var TLZ_EXAMS = ['', 'First Term Exam', 'Mid Term Exam 2026', 'Final Term Exam', 'Annual Exam'];

  function todayDMY() {
    var d = new Date();
    return [
      String(d.getDate()).padStart(2, '0'),
      String(d.getMonth() + 1).padStart(2, '0'),
      d.getFullYear()
    ].join('-');
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseSubs(raw) {
    try {
      var arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function getClassCfg(clsName) {
    return TLZ_CLASS_CONFIG[clsName] || {
      sections: ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire'],
      subjects: ['Urdu', 'English', 'Math', 'Science', 'Islamiat']
    };
  }
function getClassSectionSubjects(clsName, selectedSections) {
  var cfg = getClassCfg(clsName);
  var base = (cfg.subjects || []).slice();
  var secs = Array.isArray(selectedSections) ? selectedSections : [];
  if (clsName === 'Class 9' || clsName === 'Class 10') {
    var hasBio = secs.indexOf('Biology') !== -1;
    var hasComp = secs.indexOf('Computer') !== -1;
    if (hasBio && !hasComp) return base.filter(function (s) { return s !== 'Computer Science'; });
    if (hasComp && !hasBio) return base.filter(function (s) { return s !== 'Biology'; });
  }
  return base;
}
  var state = {
    mode: 'multi',
    rows: [],
    editingId: null,
    activeRow: null
  };

  hostEl.innerHTML =
    '<div class="card" style="margin-top:14px;padding:0;overflow:hidden;border:1px solid #cbd5e1;border-radius:10px;background:#fff;">' +
      '<div style="background:#0f3d7a;color:#fff;padding:12px 16px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:700;">Award Lists: Add Marks</div>' +
          '<div style="font-size:12px;opacity:.9;">Generate single, multi-section & combined subject sheets, print and enter marks</div>' +
        '</div>' +
        '<button type="button" id="tlzAlTopUpdateBtn" style="padding:7px 14px;border:none;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Update Marks</button>' +
      '</div>' +
      '<div style="padding:14px 16px;">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;" id="tlzAlModeTabs">' +
          '<button type="button" data-mode="single" class="tlz-al-mbtn">Single Subject</button>' +
          '<button type="button" data-mode="multi" class="tlz-al-mbtn">Multi-Section &amp; Combined Subjects</button>' +
          '<button type="button" data-mode="combined" class="tlz-al-mbtn">Combined Subjects</button>' +
          '<button type="button" data-mode="quick" class="tlz-al-mbtn">Quick Marks Entry</button>' +
        '</div>' +
        '<div id="tlzAlFormWrap" style="border:1px solid #e2e8f0;border-radius:8px;padding:14px;background:#f8fafc;"></div>' +
        '<div id="tlzAlMarksEditor" style="margin-top:14px;"></div>' +
        '<div style="margin-top:18px;">' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;">' +
            '<div style="font-weight:700;font-size:14px;">Award Lists</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
              '<label style="font-size:12px;">Type: ' +
                '<select id="tlzAlTypeFilter" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">' +
                  '<option value="ALL">All</option>' +
                  '<option value="Single">Single</option>' +
                  '<option value="Multi">Multi</option>' +
                  '<option value="Comb">Comb</option>' +
                  '<option value="Quick">Quick</option>' +
                '</select>' +
              '</label>' +
              '<span style="font-size:11px;font-weight:700;padding:5px 9px;border-radius:6px;background:#fef3c7;color:#92400e;border:1px solid #fde68a;">PENDING MARKS</span>' +
              '<input id="tlzAlSearch" type="text" placeholder="Search..." style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;width:180px;" />' +
            '</div>' +
          '</div>' +
          '<div style="overflow-x:auto;">' +
            '<table id="tlzAlTable" style="width:100%;border-collapse:collapse;font-size:12px;">' +
              '<thead>' +
                '<tr style="background:#f1f5f9;text-align:left;">' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">#</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">AL ID</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Type</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Campus</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Class</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Section</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Group</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Exam Type</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Subjects</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Exam Dates</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Total Marks</th>' +
                  '<th style="padding:8px;border:1px solid #e2e8f0;">Actions</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody></tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  var formWrap = hostEl.querySelector('#tlzAlFormWrap');
  var editorWrap = hostEl.querySelector('#tlzAlMarksEditor');
  var tbody = hostEl.querySelector('#tlzAlTable tbody');

  function paintTabs() {
    hostEl.querySelectorAll('.tlz-al-mbtn').forEach(function (btn) {
      var active = btn.dataset.mode === state.mode;
      btn.style.padding = '7px 12px';
      btn.style.borderRadius = '6px';
      btn.style.fontWeight = '700';
      btn.style.fontSize = '12px';
      btn.style.cursor = 'pointer';
      btn.style.border = active ? '1px solid #0f3d7a' : '1px solid #cbd5e1';
      btn.style.background = active ? '#0f3d7a' : '#fff';
      btn.style.color = active ? '#fff' : '#0f172a';
    });
  }

 function subjectSelectHtml(clsName, selectedVals, selectedSections) {
  var subs = getClassSectionSubjects(clsName, selectedSections);
  var picked = Array.isArray(selectedVals) ? selectedVals : (selectedVals ? [selectedVals] : subs);
  return subs.map(function (sb) {
    var sel = picked.indexOf(sb) !== -1 ? ' selected' : '';
    return '<option value="' + esc(sb) + '"' + sel + '>' + esc(sb) + '</option>';
  }).join('');
}

function syncClassDependents(selectedClass, keepSections, keepSubjects) {
  var cfg = getClassCfg(selectedClass);
  var secSel = formWrap.querySelector('#alSectionsSelect');
  var prevSecs = Array.isArray(keepSections) && keepSections.length ? keepSections : cfg.sections;
  if (secSel) {
    secSel.innerHTML = cfg.sections.map(function (s) {
      var sel = prevSecs.indexOf(s) !== -1 ? ' selected' : '';
      return '<option value="' + esc(s) + '"' + sel + '>' + esc(s) + '</option>';
    }).join('');
  }
  var activeSecs = secSel
    ? Array.from(secSel.selectedOptions).map(function (o) { return o.value; })
    : prevSecs;
  var firstSubSel = formWrap.querySelector('.al-sub-row .al-sub-name');
  if (firstSubSel) {
    firstSubSel.innerHTML = subjectSelectHtml(selectedClass, keepSubjects, activeSecs);
  }
}
  function renderForm() {
    paintTabs();
    var isComb = state.mode === 'combined';
    var isQuick = state.mode === 'quick';
    var defaultClass = 'Play Group';
    var defaultCfg = getClassCfg(defaultClass);

    formWrap.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(5,minmax(140px,1fr));gap:10px;margin-bottom:10px;">' +
        '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Campus</label>' +
          '<select id="alCampus" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            '<option value="Main Campus">Main Campus</option>' +
            '<option value="Adda 143 Murad">Adda 143 Murad</option>' +
          '</select></div>' +
        '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Class</label>' +
          '<select id="alClass" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            TLZ_CLASSES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('') +
          '</select></div>' +
        '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Sections</label>' +
          '<select id="alSectionsSelect" multiple size="3" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;"></select></div>' +
        '<div style="display:flex;align-items:flex-end;padding-bottom:6px;">' +
          '<label style="font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px;">' +
            '<input type="checkbox" id="alSubjectBased" /> Subject Based AwardList' +
          '</label></div>' +
        '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Groups</label>' +
          '<select id="alGroup" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            TLZ_GROUPS.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join('') +
          '</select></div>' +
      '</div>' +
      '<div id="alSubjectRows">' +
        '<div class="al-sub-row" style="display:grid;grid-template-columns:repeat(4,minmax(140px,1fr));gap:10px;margin-bottom:10px;">' +
         '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Subjects (All Auto-Selected)</label>' +
          '<select class="al-sub-name" multiple size="4" style="width:100%;padding:4px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            subjectSelectHtml(defaultClass, defaultCfg.subjects, defaultCfg.sections) +
          '</select></div>' +
          '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Teacher (optional)</label>' +
            '<select class="al-sub-teacher" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
              '<option value="">Optional (Select Teacher)</option>' +
              '<option value="Miss Uzma">Miss Uzma</option>' +
              '<option value="Sir Amin">Sir Amin</option>' +
            '</select></div>' +
          '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Exam Type (optional)</label>' +
            '<select id="alExamType" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
              TLZ_EXAMS.map(function (ex) {
                return '<option value="' + esc(ex) + '">' + (ex ? esc(ex) : 'Optional (Select Exam Type)') + '</option>';
              }).join('') +
            '</select></div>' +
          '<div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">' +
            '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Exam Date</label>' +
              '<input type="text" class="al-sub-date" value="' + todayDMY() + '" placeholder="DD-MM-YYYY" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;" /></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block;margin-bottom:3px;">Total Marks</label>' +
              '<input type="number" class="al-sub-total" value="100" min="1" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;" /></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;">' +
        '<div style="display:flex;gap:8px;align-items:center;">' +
          (isComb || isQuick ? '<button type="button" id="alAddSubBtn" style="padding:7px 12px;border:1px solid #0f766e;background:#fff;color:#0f766e;border-radius:6px;font-weight:700;cursor:pointer;">+ Add Subject</button>' : '') +
          (isQuick ? '<input id="alRollLookup" type="text" placeholder="Find Student By Roll No" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;" />' : '') +
        '</div>' +
        '<button type="button" id="alGenerateBtn" style="padding:9px 18px;border:none;border-radius:6px;background:#0f3d7a;color:#fff;font-weight:700;cursor:pointer;">' +
          (state.editingId ? 'Save Changes' : (isQuick ? 'Next: Enter Marks →' : (isComb ? 'Generate Combined Award List' : 'Generate Award Lists'))) +
        '</button>' +
      '</div>';

    var clsEl = formWrap.querySelector('#alClass');
    syncClassDependents(defaultClass);
    clsEl.onchange = function () { syncClassDependents(clsEl.value); };
var secEl = formWrap.querySelector('#alSectionsSelect');
if (secEl) {
  secEl.onchange = function () {
    var pickedSecs = Array.from(secEl.selectedOptions).map(function (o) { return o.value; });
    syncClassDependents(clsEl.value, pickedSecs);
  };
}
    var addBtn = formWrap.querySelector('#alAddSubBtn');
    if (addBtn) {
      addBtn.onclick = function () {
        var wrap = formWrap.querySelector('#alSubjectRows');
        var div = document.createElement('div');
        div.className = 'al-sub-row';
        div.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(140px,1fr));gap:10px;margin-bottom:10px;';
        div.innerHTML =
         '<select class="al-sub-name" multiple size="3" style="padding:4px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            subjectSelectHtml(clsEl.value, '', Array.from((formWrap.querySelector('#alSectionsSelect') || { selectedOptions: [] }).selectedOptions).map(function (o) { return o.value; })) +
          '</select>' +
          '<select class="al-sub-teacher" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;">' +
            '<option value="">Optional (Select Teacher)</option>' +
            '<option value="Miss Uzma">Miss Uzma</option>' +
            '<option value="Sir Amin">Sir Amin</option>' +
          '</select>' +
          '<input type="text" class="al-sub-date" value="' + todayDMY() + '" placeholder="DD-MM-YYYY" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;" />' +
          '<div style="display:flex;gap:6px;">' +
            '<input type="number" class="al-sub-total" value="50" min="1" style="flex:1;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;" />' +
            '<button type="button" class="al-rm-sub" style="padding:6px 10px;border:1px solid #dc2626;background:#fff;color:#dc2626;border-radius:6px;cursor:pointer;">Remove</button>' +
          '</div>';
        div.querySelector('.al-rm-sub').onclick = function () { div.remove(); };
        wrap.appendChild(div);
      };
    }

    formWrap.querySelector('#alGenerateBtn').onclick = async function () {
      var selSecs = Array.from(formWrap.querySelectorAll('#alSectionsSelect option:checked')).map(function (o) { return o.value; });
      if (!selSecs.length) selSecs = getClassCfg(clsEl.value).sections;
     var subRows = [];
formWrap.querySelectorAll('.al-sub-row').forEach(function (r) {
  var sel = r.querySelector('.al-sub-name');
  var chosen = [];
  if (sel && sel.multiple) {
    chosen = Array.from(sel.selectedOptions).map(function (o) { return o.value; });
    if (!chosen.length) {
      chosen = Array.from(sel.options).map(function (o) { return o.value; });
    }
  } else if (sel && sel.value) {
    chosen = [sel.value];
  }
  if (!chosen.length) chosen = ['Urdu'];
  var teacher = (r.querySelector('.al-sub-teacher') || {}).value || '';
  var date = (r.querySelector('.al-sub-date') || {}).value || todayDMY();
  var total = Number((r.querySelector('.al-sub-total') || {}).value || 100);
  chosen.forEach(function (name) {
    if (!subRows.some(function (x) { return x.name === name; })) {
      subRows.push({ name: name, teacher: teacher, date: date, total: total });
    }
  });
});

      var examVal = (formWrap.querySelector('#alExamType') || {}).value || '';
      var listType = state.mode === 'multi' ? 'Multi' : state.mode === 'combined' ? 'Comb' : state.mode === 'quick' ? 'Quick' : 'Single';
      var payload = {
        list_type: listType,
        campus: formWrap.querySelector('#alCampus').value,
        class_name: clsEl.value,
        sections: selSecs.join(', '),
        group_name: formWrap.querySelector('#alGroup').value,
        exam_type: examVal,
        teacher_name: subRows[0] ? subRows[0].teacher : '',
        subjects: subRows,
        exam_dates: subRows.map(function (s) { return s.date; }).join(', '),
        total_marks_summary: subRows.map(function (s) { return s.total; }).join(', '),
        status: 'Pending Marks'
      };

      var saved = null;
      try {
        var res = await fetch('/api/exam/award_lists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        var json = await res.json().catch(function () { return {}; });
        if (json && json.ok && json.row) saved = json.row;
      } catch (_) {}
if (!saved) {
  saved = Object.assign({ id: 'AL-' + Date.now(), subjects_json: JSON.stringify(subRows) }, payload);
} else {
  saved.subjects_json = JSON.stringify(subRows);
  if (!saved.sections) saved.sections = payload.sections;
  if (!saved.total_marks_summary) saved.total_marks_summary = payload.total_marks_summary;
}
      state.editingId = null;
      state.rows.unshift(saved);
      saveCache();
      renderTable();
      openMarksEditor(saved, (formWrap.querySelector('#alRollLookup') || {}).value || '');
    };
  }

function openMarksEditor(row, rollFilter) {
    state.activeRow = row;
    var safeRow = (typeof row !== 'undefined' && row) ? row : (state.activeRow || {});
    var rowId = safeRow.id || safeRow.al_id || '';
    var rowClass = safeRow.class_name || '';
    var rowSections = Array.isArray(safeRow.sections)
      ? safeRow.sections.join(', ')
      : (safeRow.sections || '');
    var rowExamType = safeRow.exam_type || '';

    var subs = parseSubs(safeRow.subjects_json);
    if (!subs.length && Array.isArray(safeRow.subjects)) subs = safeRow.subjects;
    if ((!subs.length || (subs.length === 1 && (safeRow.list_type === 'Multi' || safeRow.list_type === 'Comb'))) && rowClass) {
      var secsArr = String(rowSections || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      var allClsSubs = getClassSectionSubjects(rowClass, secsArr);
      if (allClsSubs.length > subs.length) {
        subs = allClsSubs.map(function (name) {
          return { name: name, date: safeRow.exam_dates || todayDMY(), total: Number(safeRow.total_marks || 100), teacher: safeRow.teacher_name || '' };
        });
      }
    }
    if (!subs.length) subs = [{ name: 'Urdu', total: 100 }];

    var ctx = state.context || {};
    var stList = (ctx && Array.isArray(ctx.students) && ctx.students.length) ? ctx.students : [
      { id: '501', roll_no: '501', father_name: 'Tariq Mahmood', full_name: 'Ali Raza', class_name: rowClass || '', section_name: 'Butterfly' },
      { id: '502', roll_no: '502', father_name: 'Imran Safdar', full_name: 'Ayesha Fatima', class_name: rowClass || '', section_name: 'Rainbow' },
      { id: '503', roll_no: '503', father_name: 'Faizan Muzaffar', full_name: 'Usman Khan', class_name: rowClass || '', section_name: 'Dolphin' }
    ];

    if (rowClass) {
      var byCls = stList.filter(function (s) {
        return !s.class_name || String(s.class_name).toLowerCase() === String(rowClass).toLowerCase();
      });
      if (byCls.length) stList = byCls;
    }

    // ✅ نیا فیچر: صرف سلیکٹ شدہ سیکشن کے طلبہ دکھائیں
    var selectedSecs = String(rowSections || '')
      .split(',')
      .map(function (s) { return s.trim().toLowerCase(); })
      .filter(Boolean);

    if (selectedSecs.length > 0 && selectedSecs.indexOf('all') === -1) {
      var bySec = stList.filter(function (s) {
        var sec = String(s.section_name || s.section || '').trim().toLowerCase();
        return selectedSecs.indexOf(sec) !== -1;
      });
      stList = bySec;
    }

    var _rollFilter = (typeof rollFilter !== 'undefined') ? rollFilter : '';
    if (_rollFilter) {
      var rf = String(_rollFilter).trim().toLowerCase();
      var matched = stList.filter(function (s) {
        return String(s.roll_no || s.id || '').toLowerCase().indexOf(rf) !== -1;
      });
      if (matched.length) stList = matched;
    }

    var grandTotalMax = subs.reduce(function (acc, s) { return acc + Number(s.total || 100); }, 0);

    editorWrap.innerHTML =
      '<div style="border:1px solid #93c5fd;border-radius:8px;padding:12px;background:#eff6ff;">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">' +
          '<div>' +
            '<strong>List #' + esc(rowId) + '</strong> • ' +
            '<strong>Class:</strong> ' + esc(rowClass) + ' (' + esc(rowSections || 'All Sections') + ')' +
            (rowExamType ? ' • <strong>Exam:</strong> ' + esc(rowExamType) : '') +
            ' • <strong>Students:</strong> ' + stList.length +
            ' <span style="margin-left:8px;padding:2px 8px;border-radius:5px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;">Enter 00 for Absent</span>' +
          '</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="alPrintBtn" style="padding:6px 12px;border:1px solid #0f3d7a;background:#fff;color:#0f3d7a;border-radius:6px;font-weight:700;cursor:pointer;">Print Sheet</button>' +
            '<button type="button" id="alSaveEditorBtn" style="padding:6px 14px;border:none;background:#15803d;color:#fff;border-radius:6px;font-weight:700;cursor:pointer;">Save All Marks</button>' +
          '</div>' +
        '</div>' +
        '<div id="alValidationBanner" style="display:none;margin-bottom:8px;padding:8px 12px;border-radius:6px;background:#fee2e2;border:1px solid #ef4444;color:#991b1b;font-size:12px;font-weight:700;"></div>' +
        '<div style="overflow-x:auto;background:#fff;border-radius:6px;border:1px solid #bfdbfe;">' +
          '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
            '<thead>' +
              '<tr style="background:#dbeafe;">' +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;">#</th>' +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;">Student Name</th>' +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;">Father Name</th>' +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;">Section</th>' +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;">SID</th>' +
                subs.map(function (s) {
                  return '<th style="padding:6px;border:1px solid #bfdbfe;text-align:center;">' + esc(s.name) + '</th>';
                }).join('') +
                '<th rowspan="4" style="padding:7px;border:1px solid #bfdbfe;text-align:center;">Total<br><small>/' + grandTotalMax + '</small></th>' +
              '</tr>' +
              '<tr style="background:#eff6ff;">' +
                subs.map(function (s) {
                  return '<th style="padding:4px;border:1px solid #bfdbfe;"><input type="text" value="' + esc(s.date || todayDMY()) + '" class="al-col-date" style="width:88px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;font-size:11px;text-align:center;" /></th>';
                }).join('') +
              '</tr>' +
              '<tr style="background:#eff6ff;">' +
                subs.map(function (s) {
                  return '<th style="padding:4px;border:1px solid #bfdbfe;"><input type="number" min="1" value="' + esc(s.total || 100) + '" data-sub="' + esc(s.name) + '" class="al-col-max" style="width:64px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;font-size:11px;text-align:center;" /></th>';
                }).join('') +
              '</tr>' +
              '<tr style="background:#eff6ff;">' +
                subs.map(function (s) {
                  return '<th style="padding:4px;border:1px solid #bfdbfe;"><input type="text" value="' + esc(s.teacher || '') + '" placeholder="Teacher (opt)" class="al-col-teacher" style="width:96px;padding:3px;border:1px solid #cbd5e1;border-radius:4px;font-size:11px;text-align:center;" /></th>';
                }).join('') +
              '</tr>' +
            '</thead>' +
            '<tbody>' +
              (stList.length === 0
? '<tr><td colspan="' + (subs.length + 6) + '" style="padding:18px;text-align:center;color:#64748b;">No students found in this section.</td></tr>'                : stList.map(function (s, i) {
                    return '<tr data-sid="' + esc(s.id || s.roll_no) + '" data-sname="' + esc(s.full_name || s.name || '') + '" data-sec="' + esc(s.section_name || s.section || '') + '">' +
                      '<td style="padding:6px;border:1px solid #e2e8f0;">' + (i + 1) + '</td>' +
                      '<td style="padding:6px;border:1px solid #e2e8f0;"><strong>' + esc(s.full_name || s.name || '') + '</strong></td>' +
                      '<td style="padding:6px;border:1px solid #e2e8f0;">' + esc(s.father_name || '-') + '</td>' +
                      '<td style="padding:6px;border:1px solid #e2e8f0;">' + esc(s.section_name || s.section || '-') + '</td>' +
                      '<td style="padding:6px;border:1px solid #e2e8f0;">' + esc(s.roll_no || s.id) + '</td>' +
                      subs.map(function (sub, idx) {
                        return '<td style="padding:5px;border:1px solid #e2e8f0;text-align:center;">' +
                          '<input type="number" min="0" max="' + esc(sub.total || 100) + '" data-sub="' + esc(sub.name) + '" data-col="' + idx + '" class="al-mark-input" style="width:74px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;text-align:center;" />' +
                        '</td>';
                      }).join('') +
                      '<td class="al-row-total" style="padding:6px;border:1px solid #e2e8f0;font-weight:700;text-align:center;">0</td>' +
                    '</tr>';
                  }).join('')
              ) +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>';

    var banner = editorWrap.querySelector('#alValidationBanner');

    function validateAndRecalcTotals() {
      var colMaxes = Array.from(editorWrap.querySelectorAll('.al-col-max')).map(function (inp) {
        return Number(inp.value || 100);
      });
      var errors = [];

      editorWrap.querySelectorAll('tbody tr').forEach(function (tr) {
        var sname = tr.dataset.sname || '';
        var sum = 0;
        tr.querySelectorAll('.al-mark-input').forEach(function (inp, cIdx) {
          var maxVal = colMaxes[cIdx] || 100;
          inp.max = String(maxVal);
          var raw = inp.value;
          inp.style.borderColor = '#cbd5e1';
          inp.style.backgroundColor = '#fff';

          if (raw === '' || raw === '00') return;
          var val = Number(raw);

          // ✅ ویلیڈیشن: ٹوٹل مارکس سے زیادہ یا منفی نمبر پر ایرر
          if (isNaN(val) || val < 0 || val > maxVal) {
            inp.style.borderColor = '#ef4444';
            inp.style.backgroundColor = '#fee2e2';
            errors.push(sname + ' (' + inp.dataset.sub + '): ' + raw + ' > ' + maxVal);
          } else {
            sum += val;
          }
        });
        var cell = tr.querySelector('.al-row-total');
        if (cell) cell.textContent = String(sum);
      });

      if (errors.length > 0) {
        banner.style.display = 'block';
banner.textContent = 'Error: Obtained marks cannot exceed total marks (' + errors[0] + (errors.length > 1 ? ' ...' : '') + ')';      } else {
        banner.style.display = 'none';
        banner.textContent = '';
      }
      return errors;
    }

    editorWrap.oninput = function (e) {
      if (e.target.classList.contains('al-mark-input') || e.target.classList.contains('al-col-max')) {
        validateAndRecalcTotals();
      }
    };

    editorWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
alert('Invalid marks! Fix highlighted fields before saving:\n' + errors.join('\n'));
    editorWrap.querySelector('#alPrintBtn').onclick = function () { window.print(); };
    editorWrap.querySelector('#alSaveEditorBtn').onclick = async function () {
      var errors = validateAndRecalcTotals();
      if (errors.length > 0) {
        alert('غلط مارکس! درج ذیل نمبر کل نمبروں سے زیادہ ہیں، اس لیے سیو نہیں ہو سکتا:\n\n' + errors.join('\n'));
        return;
      }

      var colMaxes = Array.from(editorWrap.querySelectorAll('.al-col-max')).map(function (inp) {
        return Number(inp.value || 100);
      });
      var rows = [];
      editorWrap.querySelectorAll('tbody tr').forEach(function (tr) {
        var sid = tr.dataset.sid;
        var sname = tr.dataset.sname;
        var sec = tr.dataset.sec;
        tr.querySelectorAll('.al-mark-input').forEach(function (inp, cIdx) {
          if (inp.value === '') return;
          var isAbsent = inp.value === '00';
          rows.push({
            exam_id: safeRow.exam_type || 'General Exam',
            student_id: sid,
            student_name: sname,
            section_name: sec,
            subject_id: inp.dataset.sub,
            obtained_marks: isAbsent ? 0 : Number(inp.value || 0),
            total_marks: colMaxes[cIdx] || 100,
            is_absent: isAbsent
          });
        });
      });
      try {
        var res = await fetch('/api/exam/save_marks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: rows })
        });
        var out = await res.json().catch(function () { return {}; });
        alert(out.ok ? ('Saved ' + (out.saved || rows.length) + ' marks records!') : 'Saved locally.');
      } catch (_) {
        alert('Saved locally.');
      }
    };
  }
    function saveCache() {
    try { localStorage.setItem('tlz_award_lists_v1', JSON.stringify(state.rows.slice(0, 100))); } catch (_) {}
  }

  function renderTable() {
    var tf = (hostEl.querySelector('#tlzAlTypeFilter') || {}).value || 'ALL';
    var q = String((hostEl.querySelector('#tlzAlSearch') || {}).value || '').trim().toLowerCase();
    var filtered = state.rows.filter(function (r) {
      var okType = tf === 'ALL' || String(r.list_type) === tf;
      var hay = [r.id, r.list_type, r.campus, r.class_name, r.sections, r.group_name, r.exam_type, r.exam_dates].join(' ').toLowerCase();
      return okType && (!q || hay.indexOf(q) !== -1);
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="12" style="padding:12px;text-align:center;color:#64748b;border:1px solid #e2e8f0;">No Award Lists yet. Click "Generate Award Lists" above.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (r, idx) {
      var subs = parseSubs(r.subjects_json);
      var subNames = subs.map(function (s) { return s.name; }).filter(Boolean).join(', ') || '-';
      return '<tr>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + (idx + 1) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.id) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;"><span style="padding:2px 7px;border-radius:999px;background:#dbeafe;color:#1e40af;font-weight:700;">' + esc(r.list_type) + '</span></td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.campus) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.class_name) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.sections) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.group_name || 'N/A') + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.exam_type || '-') + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(subNames) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.exam_dates) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;">' + esc(r.total_marks_summary) + '</td>' +
        '<td style="padding:7px;border:1px solid #e2e8f0;white-space:nowrap;">' +
          '<button type="button" data-act="edit" data-id="' + esc(r.id) + '" style="padding:4px 8px;margin-right:4px;border:1px solid #cbd5e1;background:#fff;border-radius:5px;cursor:pointer;">Update</button>' +
          '<button type="button" data-act="marks" data-id="' + esc(r.id) + '" style="padding:4px 8px;margin-right:4px;border:none;background:#0f3d7a;color:#fff;border-radius:5px;cursor:pointer;">Add Marks</button>' +
          '<button type="button" data-act="del" data-id="' + esc(r.id) + '" style="padding:4px 8px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;border-radius:5px;cursor:pointer;">Delete</button>' +
        '</td>' +
      '</tr>';
    }).join('');

    tbody.querySelectorAll('button[data-act]').forEach(function (btn) {
      btn.onclick = async function () {
        var id = btn.dataset.id;
        var act = btn.dataset.act;
        var rec = state.rows.find(function (x) { return String(x.id) === String(id); });
        if (!rec) return;
        if (act === 'marks') {
          openMarksEditor(rec);
        } else if (act === 'edit') {
          state.editingId = rec.id;
          state.mode = rec.list_type === 'Comb' ? 'combined' : rec.list_type === 'Quick' ? 'quick' : rec.list_type === 'Single' ? 'single' : 'multi';
          renderForm();
          var cSel = formWrap.querySelector('#alClass');
          cSel.value = rec.class_name || 'Play Group';
          syncClassDependents(cSel.value, String(rec.sections || '').split(',').map(function (s) { return s.trim(); }));
          formWrap.querySelector('#alExamType').value = rec.exam_type || '';
        } else if (act === 'del') {
          try { await fetch('/api/exam/award_lists/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (_) {}
          state.rows = state.rows.filter(function (x) { return String(x.id) !== String(id); });
          saveCache();
          renderTable();
        }
      };
    });
  }

  hostEl.querySelector('#tlzAlModeTabs').onclick = function (e) {
    var btn = e.target.closest('.tlz-al-mbtn');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    state.editingId = null;
    renderForm();
  };

  hostEl.querySelector('#tlzAlTypeFilter').onchange = renderTable;
  hostEl.querySelector('#tlzAlSearch').oninput = renderTable;
  hostEl.querySelector('#tlzAlTopUpdateBtn').onclick = function () {
    if (state.activeRow) openMarksEditor(state.activeRow);
    else if (state.rows[0]) openMarksEditor(state.rows[0]);
  };

  renderForm();
  try {
    var cached = JSON.parse(localStorage.getItem('tlz_award_lists_v1') || '[]');
    if (Array.isArray(cached)) state.rows = cached;
  } catch (_) {}
  renderTable();

  fetch('/api/exam/award_lists')
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j && j.ok && Array.isArray(j.rows) && j.rows.length) {
        state.rows = j.rows;
        saveCache();
        renderTable();
      }
    })
    .catch(function () {});
};(function attachTlzAwardExtensionsToExam() {
  function tryMount() {
    var saveBtn = document.getElementById('exSaveMarksBtn');
    if (!saveBtn) return;
    var host = document.getElementById('tlzAwardExtensionsHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'tlzAwardExtensionsHost';
      var anchor = (saveBtn.parentElement && saveBtn.parentElement.parentElement) || saveBtn.parentElement;
      if (anchor) anchor.insertAdjacentElement('afterend', host);
    }
    if (host && typeof renderAwardListExtensions === 'function' && !host.dataset.tlzMounted) {
      host.dataset.tlzMounted = '1';
      renderAwardListExtensions(host, {
        students: typeof students !== 'undefined' ? students : (window.__TLZ_STUDENTS__ || []),
        classes: typeof classes !== 'undefined' ? classes : (window.__TLZ_CLASSES__ || [])
      });
    }
  }
  setTimeout(tryMount, 120);
  document.addEventListener('click', function () {
    setTimeout(tryMount, 120);
  });
})();
  window.tlzRenderExamV3 = renderExamModuleV3;

  var prevRender = window.renderSchoolModule;
  window.renderSchoolModule = async function (key, container, appState) {
    if (key === 'exam') {
      return renderExamModuleV3(container, appState);
    }
    if (typeof prevRender === 'function') {
      return prevRender(key, container, appState);
    }
  };
})();
`;

app.get('/exam-module-inline.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(EXAM_MODULE_JS);
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;

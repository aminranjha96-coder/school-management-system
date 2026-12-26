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
const TLZ_CLIENT_EXTENSIONS = `
window.TLZ_EXAM_PART1 = window.TLZ_EXAM_PART1 || (function () {
  function safeText(v) {
    return String(v == null ? '' : v).trim();
  }

  function toNum(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }

  function calcPercentage(obtained, total) {
    const t = toNum(total, 0);
    if (t <= 0) return 0;
    return Number(((toNum(obtained, 0) / t) * 100).toFixed(2));
  }

  function calcGrade(pct) {
    const p = toNum(pct, 0);
    if (p >= 80) return 'A+';
    if (p >= 70) return 'A';
    if (p >= 60) return 'B';
    if (p >= 50) return 'C';
    if (p >= 40) return 'D';
    return 'F';
  }

  return { safeText, toNum, calcPercentage, calcGrade };
})();

window.TLZ_EXAM_PART2 = window.TLZ_EXAM_PART2 || (function () {
  function normalizeResultRow(row) {
    const ext = window.TLZ_EXAM_PART1;
    const obtained = ext.toNum(row.obtained_marks ?? row.marks_obtained ?? row.obtained, 0);
    const total = ext.toNum(row.total_marks ?? row.max_marks ?? row.total, 100);
    const pct = ext.calcPercentage(obtained, total);
    const grade = ext.safeText(row.grade) || ext.calcGrade(pct);

    return {
      id: row.id || '',
      student_id: row.student_id || row.roll_no || '',
      student_name: ext.safeText(row.student_name || row.name || 'Student'),
      class_name: ext.safeText(row.class_name || row.class || ''),
      exam_title: ext.safeText(row.exam_title || row.exam || 'Term Exam'),
      obtained_marks: obtained,
      total_marks: total,
      percentage: pct,
      grade: grade
    };
  }

  return { normalizeResultRow };
})();

window.TLZ_EXAM_PART3 = window.TLZ_EXAM_PART3 || (function () {
  function buildExamRowsHtml(rows) {
    const norm = window.TLZ_EXAM_PART2.normalizeResultRow;
    if (!Array.isArray(rows) || rows.length === 0) {
      return '<tr><td colspan="6" style="text-align:center;">No exam results found.</td></tr>';
    }
    return rows.map((r, idx) => {
      const item = norm(r);
      return (
        '<tr>' +
          '<td>' + (idx + 1) + '</td>' +
          '<td>' + item.student_name + '</td>' +
          '<td>' + item.class_name + '</td>' +
          '<td>' + item.exam_title + '</td>' +
          '<td>' + item.obtained_marks + ' / ' + item.total_marks + ' (' + item.percentage + '%)</td>' +
          '<td><strong>' + item.grade + '</strong></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderExamView(container, rows) {
    if (!container) return;
    container.innerHTML =
      '<div class="card">' +
        '<div class="card-head">' +
          '<h3>Examination & Results</h3>' +
          '<button type="button" class="btn" onclick="window.print()">Print A4 Sheet</button>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="data-table">' +
            '<thead>' +
              '<tr>' +
                '<th>#</th>' +
                '<th>Student</th>' +
                '<th>Class</th>' +
                '<th>Exam</th>' +
                '<th>Marks</th>' +
                '<th>Grade</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + buildExamRowsHtml(rows) + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>';
  }

  return { buildExamRowsHtml, renderExamView };
})();

window.mountExamIfActive = async function mountExamIfActive(key, container) {
  if (key !== 'exams' && key !== 'results') return false;
  let rows = [];
  try {
    rows = await fetchJsonRows('results');
  } catch (_) {
    rows = [];
  }
  window.TLZ_EXAM_PART3.renderExamView(container, rows);
  return true;
};

window.renderSchoolModule = async function renderSchoolModule(key, container, currentState) {
  if (await window.mountExamIfActive(key, container)) return;

  if (key === 'dashboard') {
    const [students, staff, fees] = await Promise.all([
      fetchJsonRows('students').catch(() => []),
      fetchJsonRows('staff').catch(() => []),
      fetchJsonRows('fee_ledger').catch(() => [])
    ]);
    container.innerHTML =
      '<div class="stats-grid">' +
        '<div class="card stat"><span>Total Students</span><strong>' + students.length + '</strong></div>' +
        '<div class="card stat"><span>Total Staff</span><strong>' + staff.length + '</strong></div>' +
        '<div class="card stat"><span>Fee Entries</span><strong>' + fees.length + '</strong></div>' +
        '<div class="card stat"><span>Date</span><strong>' + todayDDMMYYYY() + '</strong></div>' +
      '</div>';
    return;
  }

  const rows = await fetchJsonRows(key).catch(() => []);
  container.innerHTML =
    '<div class="card">' +
      '<h3>' + String(key || 'Module').toUpperCase() + '</h3>' +
      '<p class="muted">Records loaded: ' + rows.length + '</p>' +
      '<pre class="json-preview">' + JSON.stringify(rows.slice(0, 20), null, 2) + '</pre>' +
    '</div>';
};
`;
app.get('/app.js', (req, res) => {
  res.type('application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`${CLIENT_JS}\n${TLZ_CLIENT_EXTENSIONS}`);
});

function buildHtmlShell() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone — Enterprise School OS</title>
  <style>
    :root {
      --topbar-bg: #0f172a;
      --accent-color: #1d4ed8;
      --page-bg: #f1f5f9;
      --card-bg: #ffffff;
      --text-main: #0f172a;
      --text-muted: #475569;
      --border: #cbd5e1;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--page-bg);
      color: var(--text-main);
    }
    .topbar {
      background: var(--topbar-bg);
      color: #fff;
      padding: 12px 18px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    #headerLogoImg {
      width: 34px;
      height: 34px;
      object-fit: contain;
      border-radius: 6px;
      background: #fff;
      padding: 2px;
      display: none;
    }
    .brand { font-size: 16px; font-weight: 700; }
    .meta { font-size: 12px; opacity: 0.9; }
    .nav {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 10px 18px;
      background: #e2e8f0;
      border-bottom: 1px solid var(--border);
    }
    .nav button {
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text-main);
      padding: 7px 12px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
    }
    .nav button.active {
      background: var(--accent-color);
      color: #fff;
      border-color: var(--accent-color);
    }
    .container {
      max-width: 1280px;
      margin: 18px auto;
      padding: 0 16px 32px;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 14px;
    }
    .card.stat span { display: block; font-size: 12px; color: var(--text-muted); }
    .card.stat strong { font-size: 24px; margin-top: 6px; display: block; }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    .btn {
      background: var(--accent-color);
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      cursor: pointer;
      font-weight: 600;
    }
    .table-wrap { overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .data-table th, .data-table td {
      border: 1px solid var(--border);
      padding: 8px 10px;
      text-align: left;
    }
    .data-table th { background: #f8fafc; }
    .muted { color: var(--text-muted); font-size: 13px; }
    .error-box { border-color: #dc2626; color: #991b1b; background: #fef2f2; }
    .json-preview {
      background: #0f172a;
      color: #e2e8f0;
      padding: 12px;
      border-radius: 8px;
      overflow: auto;
      font-size: 12px;
    }
    @page { size: A4 portrait; margin: 10mm; }
    @media print {
      .topbar, .nav, .btn { display: none !important; }
      body { background: #fff !important; }
      .container { max-width: 100% !important; margin: 0 !important; padding: 0 !important; }
      .card { border: none !important; box-shadow: none !important; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand-wrap">
      <img id="headerLogoImg" alt="School Logo" />
      <div id="brandText" class="brand">The Learning Zone — Enterprise School OS</div>
    </div>
    <div id="headerMeta" class="meta"></div>
  </header>

  <nav id="navButtons" class="nav">
    <button type="button" data-key="dashboard" class="active">Dashboard</button>
    <button type="button" data-key="students">Students</button>
    <button type="button" data-key="classes">Classes</button>
    <button type="button" data-key="attendance">Attendance</button>
    <button type="button" data-key="staff">Staff</button>
    <button type="button" data-key="leave_requests">Leaves</button>
    <button type="button" data-key="fee_ledger">Fees</button>
    <button type="button" data-key="timetables">Timetables</button>
    <button type="button" data-key="exams">Exams & Results</button>
  </nav>

  <main class="container">
    <div id="feePrintableArea">
      <div id="startMonthSlipWrap"></div>
      <div id="classBatchSlipWrap"></div>
      <div id="studentSingleSlipWrap"></div>
      <div id="familyChallanWrap"></div>
      <div id="moduleContainer"></div>
    </div>
  </main>

  <script src="/app.js"></script>
</body>
</html>`;
}

app.get('/', (req, res) => {
  res.type('text/html; charset=utf-8');
  res.send(buildHtmlShell());
});

app.use((req, res) => {
  res.status(404).json({ ok: false, error: `Route not found: ${req.path}` });
});

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(\`Server running on http://localhost:\${PORT}\`);
  });
}

module.exports = app;

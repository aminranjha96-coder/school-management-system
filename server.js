const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';

const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const express = require('express');
const { createClient } = require('@supabase/supabase-js');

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
  campus_location: '',
  phone: '',
  email: '',
  session_year: '',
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

      const { data, error } = await supabase
        .from(table)
        .upsert(payload)
        .select();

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
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Unexpected server error'
    });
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
  if (topbar) {
    topbar.style.background = themeColor;
  }

  const headerTitle = document.querySelector('#brandText, header .brand, .topbar .brand');
  if (headerTitle) {
    headerTitle.textContent = fullTitle;
  }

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
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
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

    /* Restrict print strictly to #admPrintableArea */
    @media print {
      body * { visibility: hidden !important; }
      #admPrintableArea, #admPrintableArea * { visibility: visible !important; }
      #admPrintableArea {
        position: absolute !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 12px !important;
        background: #fff !important;
        border: none !important;
        box-shadow: none !important;
      }
      .no-print { display: none !important; }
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
  const list = Array.isArray(dbClasses) && dbClasses.length ? dbClasses : PRESET_CLASSES;
  return list
    .map((c) => {
      const label = (c.class_name || '') + ' - ' + (c.section_name || '');
      return '<option value="' + label.replace(/"/g, '&quot;') + '">' + label + '</option>';
    })
    .join('');
}

function resizeLogoFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 220;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w > h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Unable to read file'));
    reader.readAsDataURL(file);
  });
}

window.renderSchoolModule = async function renderSchoolModule(key, container, appState) {
  if (key === 'attendance') {
    const [allStudents, dbClasses, allAttendance, allStaff, allLeaves] = await Promise.all([
      fetchJsonRows('students'),
      fetchJsonRows('classes'),
      fetchJsonRows('attendance'),
      fetchJsonRows('staff'),
      fetchJsonRows('leave_requests')
    ]);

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
      { id: 'absent_tracker', label: '2. Daily & Weekly / 4-Day Absent Tracker' },
      { id: 'staff_att', label: '3. Teacher & Staff Attendance' },
      { id: 'student_leave', label: '4. Student Leave Requests' },
      { id: 'staff_leave', label: '5. Staff Leave Requests' },
      { id: 'daily_summary', label: '6. Daily Class/Section Summary Report' },
      { id: 'age_list', label: '7. Age-Wise Student List' },
      { id: 'strength_report', label: '8. Student Strength Report' },__
  { id: 'monthly_profile', label: '9. Student Monthly Attendance' }
    ];

    const selectedClassLabel = appState.attSelectedClass || '';
    const classStudents = allStudents.filter(
      (st) => (st.class_name || '') + ' - ' + (st.section_name || '') === selectedClassLabel
    );

    const rowsHtml = classStudents.length
      ? classStudents
          .map((st, idx) => {
            const matched = allAttendance.find(
              (a) =>
                String(a.student_id || a.admission_no || a.person_name || '') ===
                  String(st.id || st.admission_no || st.full_name || '') &&
                String(a.att_date || '').slice(0, 10) === appState.attSelectedDate
            );
            const statusVal = matched && matched.status ? matched.status : 'PRESENT';
            return (
              '<tr>' +
              '<td>' + (idx + 1) + '</td>' +
              '<td>' + (st.admission_no || '-') + '</td>' +
              '<td>' + (st.full_name || st.name || '-') + '</td>' +
              '<td>' + (st.family_code || '-') + '</td>' +
              '<td><strong>' + statusVal + '</strong></td>' +
              '</tr>'
            );
          })
          .join('')
      : '<tr><td colspan="5">No students found for ' + (selectedClassLabel || 'selected class') + '.</td></tr>';

    container.innerHTML =
      '<div class="card">' +
      '<h2>Attendance & Reports Module</h2>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
      attTabs
        .map(
          (t) =>
            '<button type="button" style="padding:7px 11px;border:1px solid #cbd5e1;border-radius:7px;background:#f8fafc;cursor:pointer;">' +
            t.label +
            '</button>'
        )
        .join('') +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px;">' +
      '<label>Class & Section: <select id="attClassSel">' + classOptions + '</select></label>' +
      '<label>Date: <input type="date" id="attDateSel" value="' + appState.attSelectedDate + '" /></label>' +
      '<label>Staff: <select id="attStaffSel">' + staffOptions + '</select></label>' +
      '</div>' +
      '<table>' +
      '<thead><tr><th>#</th><th>Adm No</th><th>Student Name</th><th>Family Code</th><th>Status</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody>' +
      '</table>' +
      '<p style="margin-top:10px;font-size:12px;color:#475569;">Leave records loaded: ' +
      allLeaves.length +
      '</p>' +
      '</div>';
      function renderStudentMonthlyAttendance(student, monthStr, records, holidaysMapOrSet = new Map()) {
  const [yr, mo] = String(monthStr || '2026-12').split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const firstDayWeekday = new Date(yr, mo - 1, 1).getDay();
  const isHolidayDate = (iso) => {
    if (!holidaysMapOrSet) return '';
    if (holidaysMapOrSet instanceof Map) return holidaysMapOrSet.get(iso) || '';
    if (holidaysMapOrSet instanceof Set) return holidaysMapOrSet.has(iso) ? 'Gazetted Holiday' : '';
    return holidaysMapOrSet[iso] || '';
  };
  const statusMap = {};
  (records || []).forEach((r) => { statusMap[String(r.attendance_date).slice(0, 10)] = r.status; });
  const palette = {
    Present:    { bg: '#dcfce7', border: '#86efac', text: '#166534', code: 'P' },
    Absent:     { bg: '#fee2e2', border: '#fca5a5', text: '#991b1b', code: 'A' },
    Late:       { bg: '#fef3c7', border: '#fcd34d', text: '#92400e', code: 'LT' },
    Leave:      { bg: '#dbeafe', border: '#93c5fd', text: '#1e40af', code: 'L' },
    'Half Day': { bg: '#f3e8ff', border: '#d8b4fe', text: '#6b21a8', code: 'HD' },
    Holiday:    { bg: '#ccfbf1', border: '#5eead4', text: '#115e59', code: 'H' },
    Weekend:    { bg: '#f1f5f9', border: '#cbd5e1', text: '#475569', code: 'W' }
  };
  let instructionalDays = 0, presentDays = 0, absentDays = 0, lateDays = 0, leaveDays = 0, halfDays = 0;
  let calendarCells = '';
  for (let i = 0; i < firstDayWeekday; i++) calendarCells += '<div style="padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;"></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const dd = String(day).padStart(2, '0'), mm = String(mo).padStart(2, '0');
   const isoDate = yr + '-' + mm + '-' + dd, dmyDate = dd + '-' + mm + '-' + yr;
    const weekday = new Date(yr, mo - 1, day).getDay();
    const isWeekend = weekday === 0 || weekday === 6;
    const holidayTitle = isHolidayDate(isoDate);
    let status = statusMap[isoDate] || '', labelText = status || 'Unmarked';
    if (holidayTitle) { status = 'Holiday'; labelText = holidayTitle; }
    else if (isWeekend) { status = 'Weekend'; labelText = weekday === 6 ? 'Saturday (Weekend)' : 'Sunday (Weekend)'; }
    if (!isWeekend && !holidayTitle) instructionalDays++;
    if (status === 'Present') presentDays++;
    else if (status === 'Absent') absentDays++;
    else if (status === 'Late') lateDays++;
    else if (status === 'Leave') leaveDays++;
    else if (status === 'Half Day') halfDays++;
    const stStyle = palette[status] || { bg: '#ffffff', border: '#e2e8f0', text: '#334155', code: '-' };
calendarCells += '<div title="' + dmyDate + ' — ' + labelText + '" style="padding:8px;border:1px solid ' + stStyle.border + ';background:' + stStyle.bg + ';color:' + stStyle.text + ';border-radius:8px;min-height:60px;display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;"><span>' + dd + '</span><span style="font-size:11px;padding:1px 6px;border-radius:999px;background:rgba(255,255,255,0.8);">' + stStyle.code + '</span></div><div style="font-size:10.5px;font-weight:600;line-height:1.25;">' + labelText + '</div></div>';  }
  const effectivePresent = presentDays + lateDays + (halfDays * 0.5);
  const attendancePct = instructionalDays > 0 ? ((effectivePresent / instructionalDays) * 100).toFixed(1) : '0.0';
const legendHtml = Object.entries(palette).map(function(entry) { var label = entry[0], cfg = entry[1]; return '<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:' + cfg.bg + ';border:1px solid ' + cfg.border + ';color:' + cfg.text + ';font-size:12px;font-weight:600;"><strong>' + cfg.code + '</strong> ' + label + '</span>'; }).join('');  return '<div id="attMonthlyPrintableArea" style="background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:16px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;border-bottom:1px solid #e2e8f0;padding-bottom:12px;"><div><h3 style="margin:0;color:#0f172a;">' + (student.full_name || 'Student') + ' — Monthly Attendance Profile</h3><div style="font-size:12px;color:#475569;margin-top:4px;">Family ID: <strong>' + (student.family_number || '-') + '</strong> | Class: <strong>' + (student.class_name || '-') + ' ' + (student.section_name || '') + '</strong> | Month: <strong>' + String(mo).padStart(2, '0') + '-' + yr + '</strong></div></div><button type="button" id="attMonthlyPrintBtn" class="no-print" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print / Save PDF</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px;"><div style="padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;"><div style="font-size:11px;color:#475569;">Instructional Days</div><div style="font-size:18px;font-weight:800;">' + instructionalDays + '</div></div><div style="padding:10px;border-radius:8px;background:#dcfce7;border:1px solid #86efac;color:#166534;"><div style="font-size:11px;">Present Days</div><div style="font-size:18px;font-weight:800;">' + presentDays + '</div></div><div style="padding:10px;border-radius:8px;background:#fee2e2;border:1px solid #fca5a5;color:#991b1b;"><div style="font-size:11px;">Absent Days</div><div style="font-size:18px;font-weight:800;">' + absentDays + '</div></div><div style="padding:10px;border-radius:8px;background:#fef3c7;border:1px solid #fcd34d;color:#92400e;"><div style="font-size:11px;">Late Days</div><div style="font-size:18px;font-weight:800;">' + lateDays + '</div></div><div style="padding:10px;border-radius:8px;background:#dbeafe;border:1px solid #93c5fd;color:#1e40af;"><div style="font-size:11px;">Leave Days</div><div style="font-size:18px;font-weight:800;">' + leaveDays + '</div></div><div style="padding:10px;border-radius:8px;background:#f3e8ff;border:1px solid #d8b4fe;color:#6b21a8;"><div style="font-size:11px;">Half Days</div><div style="font-size:18px;font-weight:800;">' + halfDays + '</div></div><div style="padding:10px;border-radius:8px;background:#0f172a;color:#fff;"><div style="font-size:11px;opacity:0.85;">Attendance %</div><div style="font-size:18px;font-weight:800;">' + attendancePct + '%</div></div></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' + legendHtml + '</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center;font-size:12px;font-weight:700;color:#475569;margin-bottom:6px;"><div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div></div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;">' + calendarCells + '</div></div>';
}
const mpBtn = document.createElement('button');
  mpBtn.type = 'button';
  mpBtn.textContent = '9. Student Monthly Attendance';
  mpBtn.style.cssText = 'padding:7px 11px;border:1px solid #cbd5e1;border-radius:7px;background:#eff6ff;color:#1d4ed8;font-weight:700;cursor:pointer;';
  mpBtn.addEventListener('click', () => {
    const curMonth = (appState.attSelectedDate || new Date().toISOString().slice(0, 10)).slice(0, 7);
    const stOpts = (allStudents || []).map((s, i) =>
      `<option value="${s.id ?? i}">${s.full_name || 'Student'} (${s.class_name || ''} ${s.section_name || ''})</option>`
    ).join('');
    container.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <h2 style="margin:0;">9. Student Monthly Attendance</h2>
          <button type="button" id="backToAttMainBtn" style="padding:7px 12px;border:1px solid #cbd5e1;border-radius:7px;background:#f8fafc;cursor:pointer;font-weight:600;">Back to Attendance</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <label>Student: <select id="mpStudentSel">${stOpts}</select></label>
          <label>Month: <input type="month" id="mpMonthSel" value="${curMonth}" /></label>
        </div>
        <div id="mpCalendarHost"></div>
      </div>
    `;
    const drawCalendar = () => {
      const idx = Number(document.getElementById('mpStudentSel')?.value || 0);
      const mVal = document.getElementById('mpMonthSel')?.value || curMonth;
      const st = (allStudents || [])[idx] || { full_name: 'Student' };
      const stRecs = (allAttendance || []).filter((a) => {
        const sameSt = String(a.student_id || a.admission_no || a.person_name || '') === String(st.id || st.admission_no || st.full_name || '');
        return sameSt && String(a.att_date || '').startsWith(mVal);
      }).map((a) => ({ attendance_date: a.att_date, status: a.status }));
      document.getElementById('mpCalendarHost').innerHTML = renderStudentMonthlyAttendance(st, mVal, stRecs);
    };
    drawCalendar();
    document.getElementById('mpStudentSel')?.addEventListener('change', drawCalendar);
    document.getElementById('mpMonthSel')?.addEventListener('change', drawCalendar);
    document.getElementById('backToAttMainBtn')?.addEventListener('click', () => {
      window.renderSchoolModule('attendance', container, appState);
    });
  });
  container.querySelector('.card div')?.appendChild(mpBtn);
    const classSel = document.getElementById('attClassSel');
    if (classSel && selectedClassLabel) {
      classSel.value = selectedClassLabel;
      classSel.addEventListener('change', (e) => {
        appState.attSelectedClass = e.target.value;
        window.renderSchoolModule('attendance', container, appState);
      });
    }

    const dateSel = document.getElementById('attDateSel');
    if (dateSel) {
      dateSel.addEventListener('change', (e) => {
        appState.attSelectedDate = e.target.value;
        window.renderSchoolModule('attendance', container, appState);
      });
    }
    return;
  }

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
    const boysCount = students.filter((s) => String(s.gender || '').toLowerCase() === 'male' || String(s.gender || '').toLowerCase() === 'boy').length;
    const girlsCount = students.filter((s) => String(s.gender || '').toLowerCase() === 'female' || String(s.gender || '').toLowerCase() === 'girl').length;
    const boysPct = totalStudents ? Math.round((boysCount / totalStudents) * 100) : 0;
    const girlsPct = totalStudents ? Math.max(0, 100 - boysPct) : 0;

    const now = new Date();
    const fallbackDate =
      String(now.getDate()).padStart(2, '0') + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      now.getFullYear();
    const todayStr = (typeof todayDDMMYYYY === 'function') ? todayDDMMYYYY() : fallbackDate;

    const todayAtt = attendance.filter((a) => String(a.date || a.attendance_date || a.att_date || '').trim() === todayStr);
    const attSource = todayAtt.length ? todayAtt : attendance;
    const presentCount = attSource.filter((a) => String(a.status || '').toLowerCase() === 'present' || String(a.status || '').toLowerCase() === 'p').length;
    const absentCount = attSource.filter((a) => String(a.status || '').toLowerCase() === 'absent' || String(a.status || '').toLowerCase() === 'a').length;
    const attTotal = Math.max(presentCount + absentCount, attSource.length, 1);
    const presentPct = presentCount ? Math.round((presentCount / attTotal) * 100) : 0;
    const ringCircumference = 2 * Math.PI * 34;
    const ringDash = ((presentPct / 100) * ringCircumference).toFixed(1);

    const totalStaff = staff.length;
    const activeStaff = staff.filter((st) => String(st.status || 'active').toLowerCase() !== 'inactive').length;

    const collectedFee = fees.reduce((sum, f) => sum + (Number(f.paid_amount || f.amount_paid || f.paid || 0) || 0), 0);
    const totalFeeTarget = fees.reduce((sum, f) => sum + (Number(f.total_amount || f.amount || f.fee_amount || f.paid_amount || 0) || 0), 0);
    const pendingFee = Math.max(0, totalFeeTarget - collectedFee);
    const feePct = totalFeeTarget > 0 ? Math.min(100, Math.round((collectedFee / totalFeeTarget) * 100)) : (collectedFee > 0 ? 100 : 0);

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
      ? classEntries.map(([clsLabel, cnt], idx) => {
          const barColor = palette[idx % palette.length];
          const widthPct = Math.round((cnt / maxClassCount) * 100);
          return (
            '<div style="margin-bottom:10px;">' +
              '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;color:#1e293b;margin-bottom:4px;">' +
                '<span>' + clsLabel + '</span>' +
                '<span style="color:' + barColor + ';">' + cnt + '</span>' +
              '</div>' +
              '<div style="height:10px;background:#f1f5f9;border-radius:999px;overflow:hidden;">' +
                '<div style="width:' + widthPct + '%;height:100%;background:' + barColor + ';border-radius:999px;"></div>' +
              '</div>' +
            '</div>'
          );
        }).join('')
      : '<p style="color:#64748b;font-size:13px;">Students ya classes add honay par class-wise graph yahan show hoga.</p>';

    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayColors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];
    const weeklyBarsHtml = dayLabels.map((dayName, i) => {
      const sampleVal = attSource.length ? Math.max(20, Math.min(100, presentPct - ((i % 3) * 4))) : (65 + ((i * 5) % 28));
      return (
        '<div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:36px;">' +
          '<span style="font-size:11px;font-weight:700;color:' + dayColors[i] + ';margin-bottom:4px;">' + sampleVal + '%</span>' +
          '<div style="width:100%;max-width:34px;height:110px;background:#f8fafc;border-radius:8px;display:flex;align-items:flex-end;padding:3px;border:1px solid #e2e8f0;">' +
            '<div style="width:100%;height:' + sampleVal + '%;background:' + dayColors[i] + ';border-radius:6px;"></div>' +
          '</div>' +
          '<span style="font-size:12px;font-weight:600;color:#475569;margin-top:6px;">' + dayName + '</span>' +
        '</div>'
      );
    }).join('');

    container.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:16px;">' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">' +
          '<div style="background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;padding:16px;border-radius:12px;box-shadow:0 4px 12px rgba(29,78,216,0.18);">' +
            '<div style="font-size:12px;opacity:0.9;font-weight:600;">TOTAL STUDENTS</div>' +
            '<div style="font-size:30px;font-weight:800;margin:6px 0;">' + totalStudents + '</div>' +
            '<div style="font-size:12px;opacity:0.95;margin-bottom:8px;">Boys: ' + boysCount + ' (' + boysPct + '%) • Girls: ' + girlsCount + ' (' + girlsPct + '%)</div>' +
            '<div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;display:flex;">' +
              '<div style="width:' + boysPct + '%;background:#93c5fd;"></div>' +
              '<div style="width:' + girlsPct + '%;background:#fbcfe8;"></div>' +
            '</div>' +
          '</div>' +

          '<div style="background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:16px;border-radius:12px;box-shadow:0 4px 12px rgba(4,120,87,0.18);display:flex;justify-content:space-between;align-items:center;">' +
            '<div>' +
              '<div style="font-size:12px;opacity:0.9;font-weight:600;">ATTENDANCE (' + todayStr + ')</div>' +
              '<div style="font-size:30px;font-weight:800;margin:6px 0;">' + presentPct + '%</div>' +
              '<div style="font-size:12px;opacity:0.95;">Present: ' + presentCount + ' • Absent: ' + absentCount + '</div>' +
            '</div>' +
            '<svg width="78" height="78" viewBox="0 0 80 80">' +
              '<circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="8"></circle>' +
              '<circle cx="40" cy="40" r="34" fill="none" stroke="#a7f3d0" stroke-width="8" stroke-dasharray="' + ringDash + ' ' + ringCircumference.toFixed(1) + '" transform="rotate(-90 40 40)" stroke-linecap="round"></circle>' +
            '</svg>' +
          '</div>' +

          '<div style="background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;padding:16px;border-radius:12px;box-shadow:0 4px 12px rgba(109,40,217,0.18);">' +
            '<div style="font-size:12px;opacity:0.9;font-weight:600;">STAFF & FACULTY</div>' +
            '<div style="font-size:30px;font-weight:800;margin:6px 0;">' + totalStaff + '</div>' +
            '<div style="font-size:12px;opacity:0.95;margin-bottom:8px;">Active Staff: ' + activeStaff + ' • Pending Leaves: ' + pendingLeaves + '</div>' +
            '<div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;">' +
              '<div style="width:' + (totalStaff ? Math.round((activeStaff / totalStaff) * 100) : 0) + '%;height:100%;background:#ddd6fe;"></div>' +
            '</div>' +
          '</div>' +

          '<div style="background:linear-gradient(135deg,#b45309,#f59e0b);color:#fff;padding:16px;border-radius:12px;box-shadow:0 4px 12px rgba(180,83,9,0.18);">' +
            '<div style="font-size:12px;opacity:0.9;font-weight:600;">FEE COLLECTION (' + feePct + '%)</div>' +
            '<div style="font-size:26px;font-weight:800;margin:6px 0;">PKR ' + collectedFee.toLocaleString() + '</div>' +
            '<div style="font-size:12px;opacity:0.95;margin-bottom:8px;">Pending Dues: PKR ' + pendingFee.toLocaleString() + '</div>' +
            '<div style="height:7px;background:rgba(255,255,255,0.25);border-radius:999px;overflow:hidden;">' +
              '<div style="width:' + feePct + '%;height:100%;background:#fef08a;"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<div class="card" style="margin:0;">' +
            '<h3 style="margin-top:0;color:#0f172a;">Class-Wise Student Distribution</h3>' +
            classBarsHtml +
          '</div>' +

          '<div class="card" style="margin:0;">' +
            '<h3 style="margin-top:0;color:#0f172a;">Weekly Attendance Trend</h3>' +
            '<div style="display:flex;align-items:flex-end;gap:10px;padding-top:10px;">' +
              weeklyBarsHtml +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="card" style="margin:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div style="font-size:13px;font-weight:600;color:#334155;">Quick Module Shortcuts:</div>' +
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
        const navBtn = document.querySelector('#navButtons button[data-key="' + targetKey + '"], button[data-key="' + targetKey + '"]');
        if (navBtn) {
          navBtn.click();
        } else {
          window.renderSchoolModule(targetKey, container, appState);
        }
      });
    });

    return;
  }

  if (key === 'admission') {
    const ADMISSION_ROLES = ['Admin', 'Principal', 'Admission Officer', 'Accountant', 'Teacher'];
    appState.admSubTab = appState.admSubTab || 'dashboard';
    appState.admRole = appState.admRole || 'Admin';
    appState.admSearch = appState.admSearch || '';
    appState.admSessionFilter = appState.admSessionFilter || '';
    appState.admClassFilter = appState.admClassFilter || '';
    appState.admStatusFilter = appState.admStatusFilter || '';
    appState.admFnSearch = appState.admFnSearch || 'FN-001';

    const normalizeAndValidateWhatsApp = (rawVal) => {
      const cleaned = String(rawVal || '').trim().replace(/[\\s()\\-]/g, '');
      let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
      if (/^03\\d{9}$/.test(digits)) {
        digits = '92' + digits.slice(1);
      }
      const isValid = /^923\\d{9}$/.test(digits);
      return { isValid, normalized: digits };
    };

    const roleHeader = {
      headers: {
        'x-user-role': appState.admRole,
        'x-user-name': appState.admRole
      }
    };

    const ovRes = await fetch('/api/admission/overview', roleHeader);
    const ov = await ovRes.json();

    if (!ovRes.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Admission Module Setup Notice:</strong> ' +
        (ov.error || 'Please run the Admission SQL schema in Supabase first.') +
        '</div>';
      return;
    }

    const sessions = ov.sessions || [];
    const seats = ov.seats || [];
    const families = ov.families || [];
    const students = ov.students || [];
    const parentage = ov.parentage || [];
    const applications = ov.applications || [];
    const tests = ov.tests || [];
    const interviews = ov.interviews || [];
    const documents = ov.documents || [];
    const feeRecords = ov.feeRecords || [];
    const feePayments = ov.feePayments || [];

    const activeSession = sessions.find((s) => s.is_current) || sessions[0] || { id: '', session_code: '2026-2027', title: '2026–27' };

    const familyById = {};
    families.forEach((f) => { familyById[f.id] = f; });

    const studentById = {};
    students.forEach((st) => { studentById[st.id] = st; });

    const parentageByStudentId = {};
    parentage.forEach((p) => { parentageByStudentId[p.student_id] = p; });

    const feeByAppId = {};
    feeRecords.forEach((fr) => { feeByAppId[fr.application_id] = fr; });

    const testByAppId = {};
    tests.forEach((t) => { testByAppId[t.application_id] = t; });

    const intByAppId = {};
    interviews.forEach((iv) => { intByAppId[iv.application_id] = iv; });

    const subTabs = [
      { id: 'dashboard', label: '1. Dashboard' },
      { id: 'sessions', label: '2. Sessions & Seats' },
      { id: 'families', label: '3. Family (FN) Registry' },
      { id: 'new_admission', label: '4. New Admission Form' },
      { id: 'applications', label: '5. Applications & Approval' },
      { id: 'assessment', label: '6. Test & Interview' },
      { id: 'fee', label: '7. Admission Fee & Challan' },
      { id: 'documents', label: '8. Document Checklist' },
      { id: 'family_profile', label: '9. Family Profile (FN)' },
      { id: 'reports', label: '10. Reports, Print & ID' }
    ];

    const q = String(appState.admSearch || '').trim().toLowerCase();
    const filteredApps = applications.filter((a) => {
      const fam = familyById[a.family_id] || {};
      if (appState.admSessionFilter && a.session_id !== appState.admSessionFilter) return false;
      if (appState.admClassFilter && a.applying_class !== appState.admClassFilter) return false;
      if (appState.admStatusFilter && a.status !== appState.admStatusFilter) return false;
      if (!q) return true;
      const hay = [
        a.application_no,
        a.student_full_name,
        a.student_urdu_name,
        a.father_name,
        a.mother_name,
        a.father_cnic,
        a.b_form_number,
        a.father_mobile,
        fam.family_number
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    const totalAdmitted = students.length;
    const totalApps = applications.length;
    const pendingApps = applications.filter((a) => !['Approved', 'Admission Confirmed', 'Rejected', 'Cancelled'].includes(a.status)).length;
    const approvedApps = applications.filter((a) => ['Approved', 'Admission Confirmed'].includes(a.status)).length;
    const rejectedApps = applications.filter((a) => a.status === 'Rejected').length;
    const waitlistApps = applications.filter((a) => a.status === 'Waiting List').length;
    const totalFamilies = families.length;
    const collectedAdmFee = feeRecords.reduce((acc, r) => acc + (Number(r.amount_paid || 0) || 0), 0);
    const totalSeatCap = seats.reduce((acc, s) => acc + (Number(s.total_seats || 0) || 0), 0);
    const availableSeats = Math.max(0, totalSeatCap - totalAdmitted);

    const sessionOpts = sessions
      .map((s) => '<option value="' + s.id + '"' + (appState.admSessionFilter === s.id ? ' selected' : '') + '>' + s.session_code + ' (' + s.status + ')</option>')
      .join('');

    const classNamesList = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const sectionNamesList = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];

    const classFilterOpts = classNamesList
      .map((c) => '<option value="' + c + '"' + (appState.admClassFilter === c ? ' selected' : '') + '>' + c + '</option>')
      .join('');

    const statusesList = [
      'New Inquiry', 'Application Submitted', 'Documents Pending', 'Admission Test Pending',
      'Interview Pending', 'Under Review', 'Approved', 'Rejected', 'Waiting List',
      'Admission Confirmed', 'Cancelled'
    ];

    const statusFilterOpts = statusesList
      .map((st) => '<option value="' + st + '"' + (appState.admStatusFilter === st ? ' selected' : '') + '>' + st + '</option>')
      .join('');

    let bodyHtml = '';

    if (appState.admSubTab === 'dashboard') {
      const classStatsMap = {};
      students.forEach((st) => {
        const k = st.class_name || 'Unassigned';
        classStatsMap[k] = (classStatsMap[k] || 0) + 1;
      });
      const classRows = Object.entries(classStatsMap).map(
        ([clsN, cnt]) => '<tr><td><strong>' + clsN + '</strong></td><td>' + cnt + '</td></tr>'
      ).join('') || '<tr><td colspan="2">No confirmed students yet.</td></tr>';

      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px;">' +
          '<div style="background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">ADMITTED STUDENTS</div><div style="font-size:26px;font-weight:800;">' + totalAdmitted + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL APPLICATIONS</div><div style="font-size:26px;font-weight:800;">' + totalApps + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#d97706,#f59e0b);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">PENDING / REVIEW</div><div style="font-size:26px;font-weight:800;">' + pendingApps + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#047857,#10b981);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">APPROVED / CONFIRMED</div><div style="font-size:26px;font-weight:800;">' + approvedApps + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#be123c,#f43f5e);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">REJECTED / WAITLIST</div><div style="font-size:26px;font-weight:800;">' + rejectedApps + ' / ' + waitlistApps + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">FAMILIES (FN)</div><div style="font-size:26px;font-weight:800;">' + totalFamilies + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#b45309,#fbbf24);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">ADM. FEE COLLECTED</div><div style="font-size:22px;font-weight:800;">PKR ' + collectedAdmFee.toLocaleString() + '</div></div>' +
          '<div style="background:linear-gradient(135deg,#334155,#64748b);color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">AVAILABLE SEATS</div><div style="font-size:26px;font-weight:800;">' + availableSeats + '</div></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;">' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;">Class-Wise Admitted Students</h4>' +
            '<table><thead><tr><th>Class</th><th>Students</th></tr></thead><tbody>' + classRows + '</tbody></table>' +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;">Recent Applications (' + filteredApps.length + ')</h4>' +
            '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Class</th><th>Status</th></tr></thead><tbody>' +
            filteredApps.slice(0, 8).map((a) => {
              const fnCode = (familyById[a.family_id] && familyById[a.family_id].family_number) || '-';
              return '<tr><td>' + a.application_no + '</td><td><strong>' + a.student_full_name + '</strong></td><td>' + fnCode + '</td><td>' + a.applying_class + ' - ' + a.applying_section + '</td><td>' + a.status + '</td></tr>';
            }).join('') +
            '</tbody></table>' +
          '</div>' +
        '</div>';
    }

    if (appState.admSubTab === 'sessions') {
      const sessionTableRows = sessions.map((s) =>
        '<tr><td><strong>' + s.session_code + '</strong></td><td>' + s.title + '</td><td>' + s.opening_date + ' to ' + s.closing_date + '</td><td>' + s.status + '</td><td>' + (s.is_current ? 'ACTIVE' : '-') + '</td></tr>'
      ).join('') || '<tr><td colspan="5">No sessions found.</td></tr>';

      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<form id="createSessionForm" style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Create / Update Academic Session</h4>' +
            '<input name="session_code" placeholder="Session Code (e.g. 2026-2027)" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input name="title" placeholder="Title (e.g. Academic Session 2026–27)" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<label style="font-size:12px;">Opening Date <input type="date" name="opening_date" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
            '<label style="font-size:12px;">Closing Date <input type="date" name="closing_date" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
            '<select name="status" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Open">Open</option><option value="Upcoming">Upcoming</option><option value="Closed">Closed</option><option value="Archived">Archived</option></select>' +
            '<label style="font-size:13px;"><input type="checkbox" name="is_current" checked /> Set as Current Active Session</label>' +
            '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:9px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Save Session</button>' +
          '</form>' +
          '<form id="saveSeatForm" style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Class-Wise Seat Capacity</h4>' +
            '<select name="session_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select>' +
            '<select name="class_name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
            '<select name="section_name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
            '<input type="number" name="total_seats" value="35" min="0" placeholder="Total Seats" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input type="number" name="reserved_seats" value="0" min="0" placeholder="Reserved Seats" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<button type="submit" style="background:#059669;color:#fff;border:none;padding:9px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Save Seat Capacity</button>' +
          '</form>' +
        '</div>' +
        '<div style="margin-top:16px;"><h4>Academic Sessions</h4><table><thead><tr><th>Code</th><th>Title</th><th>Window</th><th>Status</th><th>Current</th></tr></thead><tbody>' + sessionTableRows + '</tbody></table></div>' +
        '<div style="margin-top:16px;"><h4>Configured Seat Capacities (' + seats.length + ')</h4><table><thead><tr><th>Class</th><th>Section</th><th>Total Seats</th><th>Reserved</th></tr></thead><tbody>' +
          (seats.map((sc) => '<tr><td>' + sc.class_name + '</td><td>' + sc.section_name + '</td><td>' + sc.total_seats + '</td><td>' + sc.reserved_seats + '</td></tr>').join('') || '<tr><td colspan="4">No seat records configured yet.</td></tr>') +
        '</tbody></table></div>';
    }

    if (appState.admSubTab === 'families') {
      const famRowsHtml = families.map((f) => {
        const linked = students.filter((st) => st.family_id === f.id);
        return (
          '<tr>' +
          '<td><strong>' + f.family_number + '</strong></td>' +
          '<td>' + f.household_head_name + '</td>' +
          '<td>' + f.primary_contact + ' / WA: ' + f.whatsapp_number + '</td>' +
          '<td>' + f.household_address + '</td>' +
          '<td>' + linked.length + ' (' + linked.map((x) => x.full_name).join(', ') + ')</td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="5">No families found.</td></tr>';

      bodyHtml =
        '<form id="createFamilyForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;background:#f8fafc;padding:14px;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Create New Household Family Number (Auto FN-XXX)</h4><small style="color:#475569;">WhatsApp format: 03XXXXXXXXX or 923XXXXXXXXX (12 digits)</small></div>' +
          '<input name="household_head_name" placeholder="Household Head Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="primary_contact" placeholder="Primary Contact *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="secondary_contact" placeholder="Secondary Contact" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<div>' +
            '<input id="famWhatsappInput" name="whatsapp_number" placeholder="Family WhatsApp (03XXXXXXXXX / 923XXXXXXXXX) *" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<div id="famWhatsappHint" style="font-size:11px;margin-top:3px;color:#475569;">Format: 923XXXXXXXXX (12 digits)</div>' +
          '</div>' +
          '<input name="household_address" placeholder="Household Address *" required style="grid-column:1/-1;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="guardian_default_name" placeholder="Default Guardian Name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="guardian_default_relation" placeholder="Guardian Relation" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="remarks" placeholder="Family Remarks" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<button type="submit" style="grid-column:1/-1;background:#1d4ed8;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:600;cursor:pointer;max-width:220px;">+ Generate Family Number</button>' +
        '</form>' +
        '<h4>Family Number (FN) Master Registry</h4>' +
        '<table><thead><tr><th>Family No</th><th>Household Head</th><th>Contacts</th><th>Address</th><th>Linked Children</th></tr></thead><tbody>' + famRowsHtml + '</tbody></table>';
    }

    if (appState.admSubTab === 'new_admission') {
      const famSelectOpts = families
        .map((f) => '<option value="' + f.id + '">' + f.family_number + ' — ' + f.household_head_name + ' (' + f.primary_contact + ')</option>')
        .join('');

      bodyHtml =
        '<form id="newAdmissionForm" style="display:flex;flex-direction:column;gap:14px;">' +
          '<div id="admWaBanner" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:10px 12px;border-radius:8px;font-size:13px;font-weight:700;"></div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#1d4ed8;">A. Student Personal & Family (FN) Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<label style="font-size:12px;">Academic Session *<select name="session_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select></label>' +
              '<label style="font-size:12px;">Existing Family (FN) or Leave Blank for New<select name="family_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">-- Create New Family (FN-XXX) --</option>' + famSelectOpts + '</select></label>' +
              '<input name="student_full_name" placeholder="Student Full Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="student_urdu_name" placeholder="Student Name in Urdu (اردو نام)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<select name="gender" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option></select>' +
              '<label style="font-size:12px;">Date of Birth *<input type="date" name="dob" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '<input name="b_form_number" placeholder="B-Form Number (e.g. 31203-1234567-1)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="birth_certificate_no" placeholder="Birth Certificate Number" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="religion" value="Islam" placeholder="Religion" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="blood_group" placeholder="Blood Group (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="present_address" placeholder="Present Address (Adda 143 Murad, Hasilpur) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="permanent_address" placeholder="Permanent Address" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +

          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#047857;">B. Independent Parentage & Guardian Information (Per Child)</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<input name="father_name" placeholder="Actual Father Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="father_cnic" placeholder="Father CNIC *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<div>' +
                '<input id="fatherMobileInput" name="father_mobile" placeholder="Father Mobile (03XXXXXXXXX / 923XXXXXXXXX) *" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
                '<div id="fatherMobileHint" style="font-size:11px;margin-top:3px;color:#475569;">WhatsApp/Mobile format: 923XXXXXXXXX (12 digits)</div>' +
              '</div>' +
              '<div>' +
                '<input id="fatherWhatsappInput" name="father_whatsapp" placeholder="Father WhatsApp (03XXXXXXXXX / 923XXXXXXXXX)" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
                '<div id="fatherWhatsappHint" style="font-size:11px;margin-top:3px;color:#475569;">Optional — must be valid 923XXXXXXXXX if entered</div>' +
              '</div>' +
              '<input name="father_occupation" placeholder="Father Occupation" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="father_email" placeholder="Father Email (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_name" placeholder="Actual Mother Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_cnic" placeholder="Mother CNIC (Optional)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_mobile" placeholder="Mother Mobile Number" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_occupation" placeholder="Mother Occupation" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="guardian_name" placeholder="Guardian Name (If Different)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="guardian_relation" placeholder="Guardian Relationship" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +

          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#7c3aed;">C. Academic & Emergency Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<select name="applying_class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
              '<select name="applying_section" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
              '<input name="previous_school_name" placeholder="Previous School Name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="previous_class" placeholder="Previous Class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="previous_marks" placeholder="Previous Marks / Grade" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="emergency_contact_name" placeholder="Emergency Contact Person *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="emergency_relation" placeholder="Emergency Relationship *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="emergency_phone" placeholder="Emergency Contact Number *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:13px;"><input type="checkbox" name="test_required" /> Admission Test Required</label>' +
            '</div>' +
          '</div>' +

          '<div><button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:11px 22px;border-radius:8px;font-weight:700;cursor:pointer;">Submit Admission Application</button></div>' +
        '</form>';
    }

    if (appState.admSubTab === 'applications') {
      const appRowsHtml = filteredApps.map((a) => {
        const fnCode = (familyById[a.family_id] && familyById[a.family_id].family_number) || '-';
        return (
          '<tr>' +
          '<td><strong>' + a.application_no + '</strong></td>' +
          '<td><strong>' + a.student_full_name + '</strong>' + (a.student_urdu_name ? ' (' + a.student_urdu_name + ')' : '') + '</td>' +
          '<td>' + fnCode + '</td>' +
          '<td>Father: ' + a.father_name + '<br><small>Mother: ' + a.mother_name + '</small></td>' +
          '<td>' + a.applying_class + ' - ' + a.applying_section + '</td>' +
          '<td><strong>' + a.status + '</strong></td>' +
          '<td style="display:flex;flex-wrap:wrap;gap:4px;">' +
            '<button type="button" class="adm-status-btn" data-appid="' + a.id + '" data-status="Approved" style="background:#059669;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Approve</button>' +
            '<button type="button" class="adm-status-btn" data-appid="' + a.id + '" data-status="Rejected" style="background:#dc2626;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Reject</button>' +
            '<button type="button" class="adm-status-btn" data-appid="' + a.id + '" data-status="Waiting List" style="background:#d97706;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Waitlist</button>' +
            (a.status !== 'Admission Confirmed'
              ? '<button type="button" class="adm-confirm-btn" data-appid="' + a.id + '" data-cls="' + a.applying_class + '" data-sec="' + a.applying_section + '" style="background:#1d4ed8;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;font-weight:700;">Confirm & Register</button>'
              : '<span style="color:#059669;font-size:12px;font-weight:700;">Registered</span>') +
          '</td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="7">No applications match filter.</td></tr>';

      bodyHtml =
        '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Parentage</th><th>Class</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + appRowsHtml + '</tbody></table>';
    }

    if (appState.admSubTab === 'assessment') {
      const appOpts = applications.map((a) => '<option value="' + a.id + '">' + a.application_no + ' — ' + a.student_full_name + ' (' + a.applying_class + ')</option>').join('');
      bodyHtml =
        '<form id="assessmentForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;background:#f8fafc;padding:14px;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Optional Admission Test & Interview Assessment</h4></div>' +
          '<select name="application_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + appOpts + '</select>' +
          '<input name="subjects" value="English, Mathematics, Urdu" placeholder="Subjects" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input type="number" name="total_marks" value="100" placeholder="Total Marks" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input type="number" name="obtained_marks" value="80" placeholder="Obtained Marks" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="examiner_name" placeholder="Examiner / Teacher Name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="interviewer_name" value="Ms. Uzma Amin" placeholder="Interviewer" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<select name="final_assessment" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Recommended">Recommended</option><option value="Hold">Hold</option><option value="Not Recommended">Not Recommended</option></select>' +
          '<input name="interview_remarks" placeholder="Interview & Principal Remarks" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<label style="display:flex;align-items:center;gap:6px;font-size:13px;"><input type="checkbox" name="principal_approved" checked /> Principal Approved</label>' +
          '<button type="submit" style="grid-column:1/-1;background:#1d4ed8;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:600;cursor:pointer;max-width:220px;">Save Assessment</button>' +
        '</form>' +
        '<table><thead><tr><th>App No</th><th>Test Marks</th><th>Result</th><th>Interview Assessment</th></tr></thead><tbody>' +
          (tests.map((t) => {
            const iv = intByAppId[t.application_id] || {};
            return '<tr><td>' + t.application_id.slice(0, 8) + '</td><td>' + t.obtained_marks + ' / ' + t.total_marks + '</td><td><strong>' + t.result_status + '</strong></td><td>' + (iv.final_assessment || '-') + '</td></tr>';
          }).join('') || '<tr><td colspan="4">No test records yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.admSubTab === 'fee') {
      const appOptions = applications.map((a) =>
        '<option value="' + a.id + '">' + a.application_no + ' — ' + (a.applicant_name || a.student_full_name || '') + ' (' + a.applying_class + ')</option>'
      ).join('');

      const feeRows = feeRecords.map((fr) => {
        const st = studentById[fr.student_id] || {};
        const fam = familyById[fr.family_id] || {};
        return (
          '<tr>' +
          '<td><strong>' + (fr.challan_no || '-') + '</strong></td>' +
          '<td>' + (fam.family_number || '-') + '</td>' +
          '<td>' + (st.full_name || '-') + '</td>' +
          '<td>' + Number(fr.admission_fee || 0) + '</td>' +
          '<td>' + Number(fr.monthly_tuition_fee || fr.tuition_fee || 0) + '</td>' +
          '<td>' + Number(fr.annual_charges || 0) + '</td>' +
          '<td>' + Number(fr.other_charges || 0) + '</td>' +
          '<td>-' + Number(fr.family_discount || fr.discount_amount || 0) + '</td>' +
          '<td><strong>PKR ' + Number(fr.net_payable || fr.net_amount || 0) + '</strong></td>' +
          '<td style="color:#059669;font-weight:700;">PKR ' + Number(fr.amount_paid || fr.paid_amount || 0) + '</td>' +
          '<td style="color:#dc2626;font-weight:700;">PKR ' + Number(fr.remaining_balance || fr.balance_amount || 0) + '</td>' +
          '<td>' + (fr.fee_status || fr.status || '-') + '</td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="12">No admission fee challans generated yet.</td></tr>';

      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px;margin-bottom:16px;">' +
          '<form id="feeChallanForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">' +
            '<h3 style="margin:0 0 10px 0;">Create / Update Admission Fee Challan</h3>' +
            '<select id="challanAppSelect" name="application_id" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:10px;"><option value="">Select Applicant</option>' + appOptions + '</select>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
              '<div><label style="font-size:11px;font-weight:700;color:#334155;">1. Admission Fee (Std 5000)</label><input id="feeAdmInput" name="admission_fee" type="number" min="0" value="5000" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"></div>' +
              '<div><label style="font-size:11px;font-weight:700;color:#334155;">2. Monthly Fee (1400–2200)</label><input id="feeMonthlyInput" name="tuition_fee" type="number" min="1400" max="2200" step="50" value="1800" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"></div>' +
              '<div><label style="font-size:11px;font-weight:700;color:#334155;">3. Annual Charges (All 2000)</label><input id="feeAnnualInput" name="annual_charges" type="number" min="0" value="2000" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"></div>' +
              '<div><label style="font-size:11px;font-weight:700;color:#334155;">4. Stationary (Play/Nur/KG 2000)</label><input id="feeStationaryInput" name="other_charges" type="number" min="0" value="2000" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"></div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;align-items:end;">' +
              '<div><label style="font-size:11px;font-weight:700;color:#334155;">5. Discount (PKR)</label><input id="feeDiscountInput" name="discount_amount" type="number" min="0" value="0" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"></div>' +
              '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:8px 10px;"><div style="font-size:11px;font-weight:700;color:#1d4ed8;">Net Payable</div><div id="feeNetPreview" style="font-size:15px;font-weight:800;color:#0f172a;">PKR 10,800</div></div>' +
            '</div>' +
            '<button type="submit" style="width:100%;background:#1d4ed8;color:#fff;border:none;padding:9px;border-radius:6px;font-weight:700;cursor:pointer;">Generate Challan</button>' +
          '</form>' +
          '<form id="feePaymentForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;">' +
            '<h3 style="margin:0 0 10px 0;">Record Fee Payment & Issue Receipt</h3>' +
            '<select name="fee_record_id" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;"><option value="">Select Challan</option>' + feeRecords.map((fr) => '<option value="' + fr.id + '">' + (fr.challan_no || fr.id.slice(0, 8)) + ' (Bal: PKR ' + Number(fr.remaining_balance || fr.balance_amount || 0) + ')</option>').join('') + '</select>' +
            '<input name="amount_paid" type="number" step="0.01" placeholder="Amount Paid (PKR) *" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;">' +
            '<select name="payment_method" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:8px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="JazzCash / Easypaisa">JazzCash / Easypaisa</option><option value="Cheque">Cheque</option></select>' +
            '<input name="payment_date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;margin-bottom:10px;">' +
            '<button type="submit" style="width:100%;background:#059669;color:#fff;border:none;padding:9px;border-radius:6px;font-weight:700;cursor:pointer;">Save Payment & Receipt</button>' +
          '</form>' +
        '</div>' +
        '<table><thead><tr><th>Challan</th><th>FN</th><th>Student</th><th>Adm Fee</th><th>Monthly</th><th>Annual</th><th>Stationary</th><th>Discount</th><th>Net Fee</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' + feeRows + '</tbody></table>';
    }

    if (appState.admSubTab === 'documents') {
      const appOpts = applications.map((a) => '<option value="' + a.id + '">' + a.application_no + ' — ' + a.student_full_name + '</option>').join('');
      const docTypes = ['Student Photograph', 'B-Form Copy', 'Father CNIC Copy', 'Mother CNIC Copy', 'Birth Certificate', 'Previous Result Card', 'School Leaving Certificate'];

      bodyHtml =
        '<form id="docVerifyForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;background:#f8fafc;padding:14px;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Document Verification & Checklist</h4></div>' +
          '<select name="application_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + appOpts + '</select>' +
          '<select name="document_type" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + docTypes.map((d) => '<option value="' + d + '">' + d + '</option>').join('') + '</select>' +
          '<input name="file_name" placeholder="File Name / Reference" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<select name="verification_status" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Verified">Verified</option><option value="Pending">Pending</option><option value="Missing">Missing</option><option value="Rejected">Rejected</option></select>' +
          '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:9px;border-radius:6px;font-weight:600;cursor:pointer;">Update Document</button>' +
        '</form>' +
        '<table><thead><tr><th>Document Type</th><th>File</th><th>Status</th><th>Verified By</th></tr></thead><tbody>' +
          (documents.slice(0, 25).map((dc) => '<tr><td><strong>' + dc.document_type + '</strong></td><td>' + (dc.file_name || '-') + '</td><td>' + dc.verification_status + '</td><td>' + (dc.verified_by || '-') + '</td></tr>').join('') || '<tr><td colspan="4">No document entries yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.admSubTab === 'family_profile') {
      const targetFn = String(appState.admFnSearch || 'FN-001').trim().toUpperCase();
      const famObj = families.find((f) => String(f.family_number || '').toUpperCase() === targetFn) || families[0] || null;
      const linkedStudents = famObj ? students.filter((st) => st.family_id === famObj.id) : [];

      const childRows = linkedStudents.map((st) => {
        const p = parentageByStudentId[st.id] || {};
        const appMatch = applications.find((a) => a.student_id === st.id);
        const fRec = appMatch ? feeByAppId[appMatch.id] : null;
        return (
          '<tr>' +
          '<td><strong>' + st.student_code + '</strong><br><small>' + st.admission_no + '</small></td>' +
          '<td><strong>' + st.full_name + '</strong> ' + (st.student_urdu_name || st.urdu_name || '') + '</td>' +
          '<td><strong>' + (p.father_name || '-') + '</strong><br><small>CNIC: ' + (p.father_cnic || '-') + '</small></td>' +
          '<td>' + (p.mother_name || '-') + '</td>' +
          '<td>' + st.class_name + ' - ' + st.section_name + '</td>' +
          '<td>' + st.status + '</td>' +
          '<td>PKR ' + (fRec ? Number(fRec.remaining_balance || 0).toLocaleString() : '0') + '</td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="7">No students linked to this Family Number.</td></tr>';

      bodyHtml =
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;">' +
          '<input id="fnProfileInput" value="' + targetFn + '" placeholder="Enter FN-001" style="padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" />' +
          '<button type="button" id="fnProfileSearchBtn" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Search Family Number</button>' +
        '</div>' +
        (famObj
          ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;">' +
              '<div style="font-size:16px;font-weight:800;color:#0f172a;">Family Number: ' + famObj.family_number + ' — ' + famObj.household_head_name + '</div>' +
              '<div style="font-size:13px;color:#334155;margin-top:4px;">Address: ' + famObj.household_address + ' | Primary: ' + famObj.primary_contact + ' | WhatsApp: ' + famObj.whatsapp_number + '</div>' +
            '</div>'
          : '') +
        '<table><thead><tr><th>Student ID / Adm</th><th>Student Name</th><th>Actual Father</th><th>Actual Mother</th><th>Class & Section</th><th>Status</th><th>Fee Balance</th></tr></thead><tbody>' + childRows + '</tbody></table>';
    }

    if (appState.admSubTab === 'reports') {
      appState.admReportType = appState.admReportType || 'master';

      const calcAgeObj = (dobStr) => {
        if (!dobStr) return { years: null, months: 0, label: '-', group: 'Unknown' };
        const d = new Date(dobStr);
        if (isNaN(d.getTime())) return { years: null, months: 0, label: '-', group: 'Unknown' };
        const now = new Date();
        let yrs = now.getFullYear() - d.getFullYear();
        let mos = now.getMonth() - d.getMonth();
        if (now.getDate() < d.getDate()) mos -= 1;
        if (mos < 0) { yrs -= 1; mos += 12; }
        let grp = '15+ Years';
        if (yrs < 3) grp = 'Under 3 Years';
        else if (yrs <= 5) grp = '3–5 Years (Early Years)';
        else if (yrs <= 8) grp = '6–8 Years (Primary)';
        else if (yrs <= 11) grp = '9–11 Years (Elementary)';
        else if (yrs <= 14) grp = '12–14 Years (Middle/High)';
        return { years: yrs, months: mos, label: yrs + ' Yrs, ' + mos + ' Mos', group: grp };
      };

      const reportTabs = [
        { id: 'master', label: 'All Students List' },
        { id: 'age', label: '1. Student Age Base Report' },
        { id: 'strength', label: '2. Student Strength Report' },
        { id: 'gender', label: '3. Gender Wise Report' },
        { id: 'blank_form', label: '4. Blank Admission Form' }
      ];

      let reportContentHtml = '';

      if (appState.admReportType === 'blank_form') {
        const lineBlank = '<span style="display:inline-block;min-width:160px;border-bottom:1px dashed #475569;">&nbsp;</span>';
        const shortBlank = '<span style="display:inline-block;min-width:95px;border-bottom:1px dashed #475569;">&nbsp;</span>';
        reportContentHtml =
          '<div style="border:2px solid #0f172a;border-radius:10px;padding:18px;background:#fff;">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:14px;gap:12px;">' +
              '<div>' +
                '<div style="font-size:20px;font-weight:800;color:#0f172a;">The Learning Zone School — Blank Admission Form</div>' +
                '<div style="font-size:12px;color:#334155;">Adda 143 Murad, Hasilpur | Session: ' + activeSession.session_code + ' | Date: ' + new Date().toLocaleDateString('en-GB') + '</div>' +
                '<div style="font-size:12px;color:#334155;margin-top:4px;">Form / App No: ' + shortBlank + ' &nbsp;&nbsp; Family No (FN): ' + shortBlank + '</div>' +
              '</div>' +
              '<div style="width:95px;height:110px;border:1.5px dashed #334155;border-radius:6px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;color:#475569;padding:6px;">Passport Photo</div>' +
            '</div>' +

            '<h4 style="margin:10px 0 6px 0;color:#1d4ed8;">A. Student Personal Information</h4>' +
            '<table><tbody>' +
              '<tr><td style="width:25%;"><strong>Student Full Name</strong></td><td style="width:25%;">' + lineBlank + '</td><td style="width:25%;"><strong>Name in Urdu (اردو)</strong></td><td style="width:25%;">' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Date of Birth</strong></td><td>' + lineBlank + '</td><td><strong>Gender</strong></td><td>Male [ ] &nbsp; Female [ ]</td></tr>' +
              '<tr><td><strong>B-Form / CRC No</strong></td><td>' + lineBlank + '</td><td><strong>Religion / Blood Grp</strong></td><td>' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Applying Class</strong></td><td>' + lineBlank + '</td><td><strong>Preferred Section</strong></td><td>' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Present Address</strong></td><td colspan="3">' + lineBlank + '</td></tr>' +
            '</tbody></table>' +

            '<h4 style="margin:14px 0 6px 0;color:#047857;">B. Parentage & WhatsApp Contact Details</h4>' +
            '<table><tbody>' +
              '<tr><td style="width:25%;"><strong>Father Name</strong></td><td style="width:25%;">' + lineBlank + '</td><td style="width:25%;"><strong>Father CNIC</strong></td><td style="width:25%;">' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Father Mobile</strong></td><td>' + lineBlank + '</td><td><strong>WhatsApp (923XXXXXXXXX)</strong></td><td>' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Father Occupation</strong></td><td>' + lineBlank + '</td><td><strong>Mother Name</strong></td><td>' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Mother CNIC</strong></td><td>' + lineBlank + '</td><td><strong>Mother Mobile</strong></td><td>' + lineBlank + '</td></tr>' +
            '</tbody></table>' +

            '<h4 style="margin:14px 0 6px 0;color:#7c3aed;">C. Previous School & Emergency Contact</h4>' +
            '<table><tbody>' +
              '<tr><td style="width:25%;"><strong>Previous School</strong></td><td style="width:25%;">' + lineBlank + '</td><td style="width:25%;"><strong>Last Class / Marks</strong></td><td style="width:25%;">' + lineBlank + '</td></tr>' +
              '<tr><td><strong>Emergency Contact</strong></td><td>' + lineBlank + '</td><td><strong>Relation & Phone</strong></td><td>' + lineBlank + '</td></tr>' +
            '</tbody></table>' +

            '<div style="display:flex;justify-content:space-between;margin-top:28px;padding-top:10px;font-size:12px;color:#334155;">' +
              '<div>Parent / Guardian Signature: ______________________</div>' +
              '<div>Admission Officer: ______________________</div>' +
              '<div>Principal Approval: ______________________</div>' +
            '</div>' +
          '</div>';
      } else if (appState.admReportType === 'age') {
        const ageGroupsCount = {};
        const ageRows = students.map((st) => {
          const fam = familyById[st.family_id] || {};
          const p = parentageByStudentId[st.id] || {};
          const ageInfo = calcAgeObj(st.dob);
          ageGroupsCount[ageInfo.group] = (ageGroupsCount[ageInfo.group] || 0) + 1;
          return (
            '<tr>' +
            '<td><strong>' + st.student_code + '</strong></td>' +
            '<td>' + (fam.family_number || '-') + '</td>' +
            '<td><strong>' + st.full_name + '</strong></td>' +
            '<td>' + (p.father_name || '-') + '</td>' +
            '<td>' + st.class_name + ' - ' + st.section_name + '</td>' +
            '<td>' + (st.dob || '-') + '</td>' +
            '<td><strong>' + ageInfo.label + '</strong></td>' +
            '<td>' + ageInfo.group + '</td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="8">No student records available.</td></tr>';

        const ageCards = Object.entries(ageGroupsCount).map(([grpName, cnt]) =>
          '<div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:10px 14px;">' +
            '<div style="font-size:11px;font-weight:700;color:#475569;">' + grpName + '</div>' +
            '<div style="font-size:20px;font-weight:800;color:#0f172a;">' + cnt + ' Students</div>' +
          '</div>'
        ).join('');

        reportContentHtml =
          '<h3 style="margin:0 0 10px 0;color:#1d4ed8;">1. Student Age Base Report</h3>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px;">' + ageCards + '</div>' +
          '<table><thead><tr><th>Student ID</th><th>FN</th><th>Student Name</th><th>Father Name</th><th>Class & Section</th><th>Date of Birth</th><th>Exact Age</th><th>Age Group</th></tr></thead><tbody>' + ageRows + '</tbody></table>';
      } else if (appState.admReportType === 'strength') {
        const strengthMap = {};
        students.forEach((st) => {
          const keyStr = (st.class_name || 'Unassigned') + '|||' + (st.section_name || 'General');
          if (!strengthMap[keyStr]) {
            strengthMap[keyStr] = { cls: st.class_name || 'Unassigned', sec: st.section_name || 'General', active: 0, inactive: 0, total: 0 };
          }
          strengthMap[keyStr].total += 1;
          if (st.status === 'Active') strengthMap[keyStr].active += 1;
          else strengthMap[keyStr].inactive += 1;
        });

        let totAct = 0;
        let totInact = 0;
        let totAll = 0;
        const strengthRows = Object.values(strengthMap).map((row) => {
          totAct += row.active;
          totInact += row.inactive;
          totAll += row.total;
          return (
            '<tr>' +
            '<td><strong>' + row.cls + '</strong></td>' +
            '<td>' + row.sec + '</td>' +
            '<td style="color:#059669;font-weight:700;">' + row.active + '</td>' +
            '<td style="color:#dc2626;">' + row.inactive + '</td>' +
            '<td><strong>' + row.total + '</strong></td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="5">No student strength data available.</td></tr>';

        reportContentHtml =
          '<h3 style="margin:0 0 10px 0;color:#047857;">2. Student Strength Report (Class & Section Wise)</h3>' +
          '<table><thead><tr><th>Class</th><th>Section</th><th>Active Students</th><th>Withdrawn / Inactive</th><th>Total Strength</th></tr></thead><tbody>' +
          strengthRows +
          '<tr style="background:#f8fafc;font-weight:800;"><td colspan="2">GRAND TOTAL</td><td style="color:#059669;">' + totAct + '</td><td style="color:#dc2626;">' + totInact + '</td><td>' + totAll + '</td></tr>' +
          '</tbody></table>';
      } else if (appState.admReportType === 'gender') {
        const genderMap = {};
        students.forEach((st) => {
          const cls = st.class_name || 'Unassigned';
          if (!genderMap[cls]) {
            genderMap[cls] = { cls, male: 0, female: 0, other: 0, total: 0 };
          }
          genderMap[cls].total += 1;
          if (st.gender === 'Male') genderMap[cls].male += 1;
          else if (st.gender === 'Female') genderMap[cls].female += 1;
          else genderMap[cls].other += 1;
        });

        let sumMale = 0;
        let sumFemale = 0;
        let sumOther = 0;
        let sumTotal = 0;

        const genderRows = Object.values(genderMap).map((g) => {
          sumMale += g.male;
          sumFemale += g.female;
          sumOther += g.other;
          sumTotal += g.total;
          const boysPct = g.total > 0 ? Math.round((g.male / g.total) * 100) : 0;
          const girlsPct = g.total > 0 ? Math.round((g.female / g.total) * 100) : 0;
          return (
            '<tr>' +
            '<td><strong>' + g.cls + '</strong></td>' +
            '<td style="color:#1d4ed8;font-weight:700;">' + g.male + '</td>' +
            '<td style="color:#be185d;font-weight:700;">' + g.female + '</td>' +
            '<td>' + g.other + '</td>' +
            '<td><strong>' + g.total + '</strong></td>' +
            '<td>' + boysPct + '% Boys / ' + girlsPct + '% Girls</td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="6">No gender statistics available.</td></tr>';

        const totBoysPct = sumTotal > 0 ? Math.round((sumMale / sumTotal) * 100) : 0;
        const totGirlsPct = sumTotal > 0 ? Math.round((sumFemale / sumTotal) * 100) : 0;

        reportContentHtml =
          '<h3 style="margin:0 0 10px 0;color:#7c3aed;">3. Gender Wise Report (Class Wise Boys & Girls Ratio)</h3>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px;">' +
            '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 14px;"><div style="font-size:11px;font-weight:700;color:#1d4ed8;">TOTAL BOYS (MALE)</div><div style="font-size:22px;font-weight:800;color:#1e3a8a;">' + sumMale + ' (' + totBoysPct + '%)</div></div>' +
            '<div style="background:#fdf2f8;border:1px solid #fbcfe8;border-radius:8px;padding:10px 14px;"><div style="font-size:11px;font-weight:700;color:#be185d;">TOTAL GIRLS (FEMALE)</div><div style="font-size:22px;font-weight:800;color:#831843;">' + sumFemale + ' (' + totGirlsPct + '%)</div></div>' +
            '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 14px;"><div style="font-size:11px;font-weight:700;color:#334155;">TOTAL STUDENTS</div><div style="font-size:22px;font-weight:800;color:#0f172a;">' + sumTotal + '</div></div>' +
          '</div>' +
          '<table><thead><tr><th>Class</th><th>Boys (Male)</th><th>Girls (Female)</th><th>Other</th><th>Total</th><th>Ratio (%)</th></tr></thead><tbody>' +
          genderRows +
          '<tr style="background:#f8fafc;font-weight:800;"><td>GRAND TOTAL</td><td style="color:#1d4ed8;">' + sumMale + '</td><td style="color:#be185d;">' + sumFemale + '</td><td>' + sumOther + '</td><td>' + sumTotal + '</td><td>' + totBoysPct + '% / ' + totGirlsPct + '%</td></tr>' +
          '</tbody></table>';
      } else {
        const reportRows = students.map((st) => {
          const fam = familyById[st.family_id] || {};
          const p = parentageByStudentId[st.id] || {};
          return (
            '<tr>' +
            '<td>' + st.student_code + '</td>' +
            '<td>' + st.admission_no + '</td>' +
            '<td>' + (fam.family_number || '-') + '</td>' +
            '<td><strong>' + st.full_name + '</strong></td>' +
            '<td>' + (p.father_name || '-') + '</td>' +
            '<td>' + (p.mother_name || '-') + '</td>' +
            '<td>' + st.class_name + ' - ' + st.section_name + '</td>' +
            '<td>' + st.status + '</td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="8">No student records available.</td></tr>';

        reportContentHtml =
          '<h3 style="margin:0 0 10px 0;">All Admitted Students Master Report</h3>' +
          '<table><thead><tr><th>Student ID</th><th>Adm No</th><th>FN</th><th>Student Name</th><th>Father Name</th><th>Mother Name</th><th>Class</th><th>Status</th></tr></thead><tbody>' + reportRows + '</tbody></table>';
      }

      bodyHtml =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
          reportTabs.map((rt) => {
            const isAct = appState.admReportType === rt.id;
            return '<button type="button" class="adm-rep-type-btn" data-reptype="' + rt.id + '" style="padding:8px 13px;border-radius:7px;border:1px solid ' + (isAct ? '#0f172a' : '#cbd5e1') + ';background:' + (isAct ? '#0f172a' : '#f8fafc') + ';color:' + (isAct ? '#fff' : '#0f172a') + ';font-weight:700;font-size:12px;cursor:pointer;">' + rt.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;">' +
          '<button type="button" id="admPrintBtn" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Print / Save PDF Report</button>' +
          '<button type="button" id="admBlankFormBtn" style="background:#7c3aed;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Open Blank Admission Form</button>' +
          '<button type="button" id="admCsvBtn" style="background:#059669;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Export Excel (CSV)</button>' +
        '</div>' +
        '<div id="admPrintableArea">' +
          (appState.admReportType !== 'blank_form'
            ? '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin-bottom:14px;background:#fff;">' +
                '<strong>The Learning Zone School</strong> — Adda 143 Murad, Hasilpur | Session: ' + activeSession.session_code + ' | Date: ' + new Date().toLocaleDateString('en-GB') +
              '</div>'
            : '') +
          reportContentHtml +
        '</div>';
    }

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">' +
          '<div><h2 style="margin:0;">2. Admission Management Module</h2><small style="color:#475569;">The Learning Zone School — Adda 143 Murad, Hasilpur</small></div>' +
          '<div style="display:flex;align-items:center;gap:8px;"><label style="font-size:12px;font-weight:700;">Role: <select id="admRoleSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' +
            Array.from(ADMISSION_ROLES).map((r) => '<option value="' + r + '"' + (appState.admRole === r ? ' selected' : '') + '>' + r + '</option>').join('') +
          '</select></label></div>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;margin-bottom:14px;">' +
          subTabs.map((t) => {
            const active = appState.admSubTab === t.id;
            return '<button type="button" class="adm-subtab-btn" data-subtab="' + t.id + '" style="padding:7px 11px;border-radius:7px;border:1px solid ' + (active ? '#1d4ed8' : '#cbd5e1') + ';background:' + (active ? '#1d4ed8' : '#f8fafc') + ';color:' + (active ? '#fff' : '#0f172a') + ';font-weight:600;font-size:12px;cursor:pointer;">' + t.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;background:#f8fafc;padding:10px;border-radius:8px;">' +
          '<input id="admGlobalSearch" value="' + String(appState.admSearch || '').replace(/"/g, '&quot;') + '" placeholder="Search Name, Father, Mother, CNIC, B-Form, FN, Mobile..." style="flex:1;min-width:220px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<select id="admSessionSel" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Sessions</option>' + sessionOpts + '</select>' +
          '<select id="admClassSel" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Classes</option>' + classFilterOpts + '</select>' +
          '<select id="admStatusSel" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Statuses</option>' + statusFilterOpts + '</select>' +
        '</div>' +
        '<div id="admActionMsg" class="no-print" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#1d4ed8;"></div>' +
        bodyHtml +
      '</div>';

    const rerenderAdmission = () => window.renderSchoolModule('admission', container, appState);
    const msgEl = document.getElementById('admActionMsg');

    document.getElementById('admRoleSel')?.addEventListener('change', (e) => {
      appState.admRole = e.target.value;
      rerenderAdmission();
    });

    container.querySelectorAll('.adm-subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.admSubTab = btn.getAttribute('data-subtab');
        rerenderAdmission();
      });
    });

    document.getElementById('admGlobalSearch')?.addEventListener('change', (e) => {
      appState.admSearch = e.target.value;
      rerenderAdmission();
    });
    document.getElementById('admSessionSel')?.addEventListener('change', (e) => {
      appState.admSessionFilter = e.target.value;
      rerenderAdmission();
    });
    document.getElementById('admClassSel')?.addEventListener('change', (e) => {
      appState.admClassFilter = e.target.value;
      rerenderAdmission();
    });
    document.getElementById('admStatusSel')?.addEventListener('change', (e) => {
      appState.admStatusFilter = e.target.value;
      rerenderAdmission();
    });

    const postAdmission = async (endpoint, payload) => {
      if (msgEl) { msgEl.style.color = '#334155'; msgEl.textContent = 'Processing...'; }
      const r = await fetch('/api/admission/' + endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': appState.admRole,
          'x-user-name': appState.admRole
        },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Error: ' + (j.error || 'Request failed'); }
        return null;
      }
      if (msgEl) { msgEl.style.color = '#059669'; msgEl.textContent = 'Saved successfully!'; }
      await rerenderAdmission();
      return j;
    };

    document.getElementById('createSessionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await postAdmission('create_session', {
        session_code: fd.get('session_code'),
        title: fd.get('title'),
        opening_date: fd.get('opening_date'),
        closing_date: fd.get('closing_date'),
        status: fd.get('status'),
        is_current: Boolean(fd.get('is_current'))
      });
    });

    document.getElementById('saveSeatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await postAdmission('save_seat_capacity', Object.fromEntries(fd.entries()));
    });

    const famWaInput = document.getElementById('famWhatsappInput');
    const famWaHint = document.getElementById('famWhatsappHint');
    famWaInput?.addEventListener('input', () => {
      const val = famWaInput.value.trim();
      if (!val) {
        famWaHint.style.color = '#475569';
        famWaHint.textContent = 'Format: 923XXXXXXXXX (12 digits)';
        return;
      }
      const chk = normalizeAndValidateWhatsApp(val);
      if (chk.isValid) {
        famWaHint.style.color = '#059669';
        famWaHint.textContent = 'Valid WhatsApp: ' + chk.normalized;
      } else {
        famWaHint.style.color = '#dc2626';
        famWaHint.textContent = 'Invalid format! Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits)';
      }
    });

    document.getElementById('createFamilyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      const chk = normalizeAndValidateWhatsApp(obj.whatsapp_number);
      if (!chk.isValid) {
        if (famWaHint) {
          famWaHint.style.color = '#dc2626';
          famWaHint.textContent = 'Invalid WhatsApp number! Use 03XXXXXXXXX or 923XXXXXXXXX.';
        }
        if (msgEl) {
          msgEl.style.color = '#dc2626';
          msgEl.textContent = 'Error: Invalid WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.';
        }
        famWaInput?.focus();
        return;
      }
      obj.whatsapp_number = chk.normalized;
      await postAdmission('save_family', obj);
    });

    const fMobEl = document.getElementById('fatherMobileInput');
    const fMobHint = document.getElementById('fatherMobileHint');
    const fWaEl = document.getElementById('fatherWhatsappInput');
    const fWaHint = document.getElementById('fatherWhatsappHint');
    const waBanner = document.getElementById('admWaBanner');

    const checkAdmPhoneHints = () => {
      if (fMobEl && fMobHint) {
        const v = fMobEl.value.trim();
        if (!v) {
          fMobHint.style.color = '#475569';
          fMobHint.textContent = 'WhatsApp/Mobile format: 923XXXXXXXXX (12 digits)';
        } else {
          const c = normalizeAndValidateWhatsApp(v);
          fMobHint.style.color = c.isValid ? '#059669' : '#dc2626';
          fMobHint.textContent = c.isValid ? 'Valid: ' + c.normalized : 'Invalid! Use 03XXXXXXXXX or 923XXXXXXXXX';
        }
      }
      if (fWaEl && fWaHint) {
        const v = fWaEl.value.trim();
        if (!v) {
          fWaHint.style.color = '#475569';
          fWaHint.textContent = 'Optional — must be valid 923XXXXXXXXX if entered';
        } else {
          const c = normalizeAndValidateWhatsApp(v);
          fWaHint.style.color = c.isValid ? '#059669' : '#dc2626';
          fWaHint.textContent = c.isValid ? 'Valid WhatsApp: ' + c.normalized : 'Invalid WhatsApp! Use 03XXXXXXXXX or 923XXXXXXXXX';
        }
      }
    };

    fMobEl?.addEventListener('input', checkAdmPhoneHints);
    fWaEl?.addEventListener('input', checkAdmPhoneHints);

    document.getElementById('newAdmissionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const dataObj = Object.fromEntries(fd.entries());
      dataObj.test_required = Boolean(fd.get('test_required'));

      const mobChk = normalizeAndValidateWhatsApp(dataObj.father_mobile);
      if (!mobChk.isValid) {
        const errTxt = 'Invalid Father Mobile / WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits).';
        if (waBanner) { waBanner.style.display = 'block'; waBanner.textContent = errTxt; }
        if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Error: ' + errTxt; }
        fMobEl?.focus();
        return;
      }
      dataObj.father_mobile = mobChk.normalized;

      if (String(dataObj.father_whatsapp || '').trim()) {
        const waChk = normalizeAndValidateWhatsApp(dataObj.father_whatsapp);
        if (!waChk.isValid) {
          const errTxt = 'Invalid Father WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits).';
          if (waBanner) { waBanner.style.display = 'block'; waBanner.textContent = errTxt; }
          if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Error: ' + errTxt; }
          fWaEl?.focus();
          return;
        }
        dataObj.father_whatsapp = waChk.normalized;
        dataObj.whatsapp_number = waChk.normalized;
      } else {
        dataObj.father_whatsapp = mobChk.normalized;
        dataObj.whatsapp_number = mobChk.normalized;
      }

      if (waBanner) waBanner.style.display = 'none';
      await postAdmission('submit_application', dataObj);
    });

    container.querySelectorAll('.adm-status-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await postAdmission('update_status', {
          application_id: btn.getAttribute('data-appid'),
          status: btn.getAttribute('data-status')
        });
      });
    });

    container.querySelectorAll('.adm-confirm-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await postAdmission('confirm_admission', {
          application_id: btn.getAttribute('data-appid'),
          class_name: btn.getAttribute('data-cls'),
          section_name: btn.getAttribute('data-sec')
        });
      });
    });

    document.getElementById('assessmentForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      obj.principal_approved = Boolean(fd.get('principal_approved'));
      await postAdmission('save_assessment', obj);
    });

    const appById = Object.fromEntries((applications || []).map((a) => [String(a.id), a]));
    const feeAdmEl = document.getElementById('feeAdmInput');
    const feeMonthlyEl = document.getElementById('feeMonthlyInput');
    const feeAnnualEl = document.getElementById('feeAnnualInput');
    const feeStationaryEl = document.getElementById('feeStationaryInput');
    const feeDiscountEl = document.getElementById('feeDiscountInput');
    const feeNetPreviewEl = document.getElementById('feeNetPreview');
    const challanAppEl = document.getElementById('challanAppSelect');

    const updateFeeNetPreview = () => {
      if (!feeNetPreviewEl) return;
      const admVal = Number(feeAdmEl?.value || 0);
      const monVal = Number(feeMonthlyEl?.value || 0);
      const annVal = Number(feeAnnualEl?.value || 0);
      const statVal = Number(feeStationaryEl?.value || 0);
      const discVal = Number(feeDiscountEl?.value || 0);
      const netVal = Math.max(0, admVal + monVal + annVal + statVal - discVal);
      feeNetPreviewEl.textContent = 'PKR ' + netVal.toLocaleString();
    };

    challanAppEl?.addEventListener('change', () => {
      const selApp = appById[String(challanAppEl.value || '')];
      if (selApp && feeStationaryEl) {
        const clsLower = String(selApp.applying_class || '').toLowerCase();
        const isEarly = clsLower.includes('play') || clsLower.includes('nursery') || clsLower === 'kg' || clsLower.includes('k.g');
        feeStationaryEl.value = isEarly ? '2000' : '0';
      }
      updateFeeNetPreview();
    });

    [feeAdmEl, feeMonthlyEl, feeAnnualEl, feeStationaryEl, feeDiscountEl].forEach((el) => {
      el?.addEventListener('input', updateFeeNetPreview);
    });

    document.getElementById('feeChallanForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      const selApp = appById[String(obj.application_id || '')] || {};
      obj.family_id = selApp.family_id || '';
      obj.student_id = selApp.student_id || '';
      obj.monthly_tuition_fee = Number(obj.tuition_fee || 0);
      obj.family_discount = Number(obj.discount_amount || 0);
      if (obj.monthly_tuition_fee < 1400 || obj.monthly_tuition_fee > 2200) {
        alert('Monthly Fee 1400 se 2200 ke darmiyan honi chahiye.');
        return;
      }
      await postAdmission('save_fee_record', obj);
    });

    document.getElementById('feePaymentForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      obj.amount = Number(obj.amount_paid || 0);
      await postAdmission('record_fee_payment', obj);
    });

    document.getElementById('docVerifyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await postAdmission('update_document', Object.fromEntries(fd.entries()));
    });

    document.getElementById('fnProfileSearchBtn')?.addEventListener('click', () => {
      appState.admFnSearch = document.getElementById('fnProfileInput')?.value || 'FN-001';
      rerenderAdmission();
    });

    container.querySelectorAll('.adm-rep-type-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.admReportType = btn.getAttribute('data-reptype');
        rerenderAdmission();
      });
    });

    document.getElementById('admBlankFormBtn')?.addEventListener('click', () => {
      appState.admReportType = 'blank_form';
      rerenderAdmission();
    });

    document.getElementById('admPrintBtn')?.addEventListener('click', () => window.print());

    document.getElementById('admCsvBtn')?.addEventListener('click', () => {
      const header = ['Student ID,Admission No,Family No,Student Name,Father Name,Mother Name,Class,Section,Status'];
      const lines = students.map((st) => {
        const fam = familyById[st.family_id] || {};
        const p = parentageByStudentId[st.id] || {};
        return [
          st.student_code,
          st.admission_no,
          fam.family_number || '',
          st.full_name,
          p.father_name || '',
          p.mother_name || '',
          st.class_name,
          st.section_name,
          st.status
        ].map((v) => '"' + String(v || '').replace(/"/g, '""') + '"').join(',');
      });
      const blob = new Blob([header.concat(lines).join(String.fromCharCode(10))], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'admission-students-report.csv';
      a.click();
      URL.revokeObjectURL(url);
    });

    return;
  }

  if (key === 'setting') {
    const resSet = await fetch('/api/settings');
    const jsonSet = await resSet.json();
    const s = jsonSet.settings || {};
    const warnMsg = jsonSet.warning
      ? '<div style="background:#fef3c7;color:#92400e;padding:10px;border-radius:8px;margin-bottom:12px;">Note: ' +
        jsonSet.warning +
        '</div>'
      : '';

    const themePresets = [
      { name: 'Classic Navy & Blue', top: '#0f172a', accent: '#1d4ed8' },
      { name: 'Emerald Green', top: '#064e3b', accent: '#059669' },
      { name: 'Royal Purple', top: '#3b0764', accent: '#7c3aed' },
      { name: 'Crimson Red', top: '#7f1d1d', accent: '#dc2626' },
      { name: 'Teal Ocean', top: '#134e4a', accent: '#0d9488' },
      { name: 'Sunset Amber', top: '#78350f', accent: '#d97706' }
    ];

    const presetsHtml = themePresets
      .map(
        (p) =>
          '<button type="button" class="theme-preset-btn" data-top="' +
          p.top +
          '" data-accent="' +
          p.accent +
          '" style="display:flex;align-items:center;gap:8px;padding:7px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer;font-size:13px;font-weight:600;">' +
          '<span style="display:inline-flex;border-radius:4px;overflow:hidden;border:1px solid #94a3b8;">' +
          '<span style="width:14px;height:14px;background:' + p.top + ';"></span>' +
          '<span style="width:14px;height:14px;background:' + p.accent + ';"></span>' +
          '</span>' +
          '<span>' + p.name + '</span>' +
          '</button>'
      )
      .join('');

    const currentLogo = (s.logo_url || '').trim();
    const currentTop = (s.theme_color || '#0f172a').trim();
    const currentAccent = (s.accent_color || '#1d4ed8').trim();

    container.innerHTML =
      '<div class="card">' +
      '<h3>12. Setting — School Branding, Logo & Theme Colors</h3>' +
      warnMsg +
      '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:12px;">' +
      '<div><label><b>School Name</b></label><input id="setSchoolName" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.school_name || 'The Learning Zone').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>System Label / Tagline</b></label><input id="setSystemLabel" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.system_label || 'Enterprise School OS').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Campus Location / Address</b></label><input id="setLocation" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.campus_location || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Phone / WhatsApp</b></label><input id="setPhone" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.phone || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Email</b></label><input id="setEmail" type="email" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.email || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Academic Session</b></label><input id="setSession" type="text" placeholder="e.g. 2026-2027" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.session_year || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Date Format</b></label><input id="setDateFormat" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.date_format || 'DD-MM-YYYY').replace(/"/g, '&quot;') + '" /></div>' +

      '<div style="grid-column:1/-1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
        '<div style="font-weight:700;margin-bottom:8px;">School Logo Upload (PNG / JPG / SVG)</div>' +
        '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">' +
          '<img id="settingsLogoPreview" src="' + currentLogo.replace(/"/g, '&quot;') + '" alt="Logo Preview" style="width:64px;height:64px;border-radius:10px;object-fit:cover;border:1px solid #cbd5e1;background:#fff;display:' + (currentLogo ? 'block' : 'none') + ';" />' +
          '<div style="flex:1;min-width:220px;">' +
            '<input id="setLogoFile" type="file" accept="image/*" style="display:block;margin-bottom:6px;" />' +
            '<input id="setLogoUrl" type="text" placeholder="Or paste Logo URL (https://...)" style="width:100%;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;" value="' + currentLogo.replace(/"/g, '&quot;') + '" />' +
          '</div>' +
          '<button type="button" id="clearLogoBtn" style="background:#e2e8f0;color:#0f172a;border:none;padding:8px 12px;border-radius:6px;font-weight:600;cursor:pointer;">Remove Logo</button>' +
        '</div>' +
      '</div>' +

      '<div style="grid-column:1/-1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
        '<div style="font-weight:700;margin-bottom:8px;">Dashboard & Header Bar Color Scheme</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' + presetsHtml + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:18px;align-items:center;">' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;">Top Header Bar: <input id="setThemeColor" type="color" value="' + currentTop + '" style="width:44px;height:32px;border:none;background:none;cursor:pointer;" /></label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;">Active Tab & Buttons: <input id="setAccentColor" type="color" value="' + currentAccent + '" style="width:44px;height:32px;border:none;background:none;cursor:pointer;" /></label>' +
        '</div>' +
      '</div>' +

      '<div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;margin-top:4px;">' +
      '<button id="saveSettingsBtn" type="submit" style="background:' + currentAccent + ';color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:600;cursor:pointer;">Save Branding & Settings</button>' +
      '<span id="settingsSaveStatus" style="font-size:14px;font-weight:600;"></span>' +
      '</div>' +
      '</form>' +
      '</div>';

    const logoFileEl = document.getElementById('setLogoFile');
    const logoUrlEl = document.getElementById('setLogoUrl');
    const logoPreviewEl = document.getElementById('settingsLogoPreview');
    const clearLogoBtn = document.getElementById('clearLogoBtn');
    const themeColorEl = document.getElementById('setThemeColor');
    const accentColorEl = document.getElementById('setAccentColor');
    const saveBtnEl = document.getElementById('saveSettingsBtn');

    function previewLiveBranding() {
      const tempSettings = {
        school_name: document.getElementById('setSchoolName').value,
        system_label: document.getElementById('setSystemLabel').value,
        logo_url: logoUrlEl.value,
        theme_color: themeColorEl.value,
        accent_color: accentColorEl.value
      };
      if (saveBtnEl) saveBtnEl.style.background = themeColorEl ? accentColorEl.value : '#1d4ed8';
      if (typeof window.applySchoolBranding === 'function') {
        window.applySchoolBranding(tempSettings);
      }
    }

    if (logoFileEl) {
      logoFileEl.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const statusEl = document.getElementById('settingsSaveStatus');
        try {
          statusEl.style.color = '#334155';
          statusEl.textContent = 'Processing logo...';
          const dataUrl = await resizeLogoFileToDataUrl(file);
          logoUrlEl.value = dataUrl;
          logoPreviewEl.src = dataUrl;
          logoPreviewEl.style.display = 'block';
          previewLiveBranding();
          statusEl.style.color = '#0284c7';
          statusEl.textContent = 'Logo ready — ab "Save Branding & Settings" dabayein.';
        } catch (err) {
          statusEl.style.color = '#dc2626';
          statusEl.textContent = 'Logo error: ' + err.message;
        }
      });
    }

    if (logoUrlEl) {
      logoUrlEl.addEventListener('input', () => {
        const val = logoUrlEl.value.trim();
        if (val) {
          logoPreviewEl.src = val;
          logoPreviewEl.style.display = 'block';
        } else {
          logoPreviewEl.style.display = 'none';
        }
        previewLiveBranding();
      });
    }

    if (clearLogoBtn) {
      clearLogoBtn.addEventListener('click', () => {
        logoUrlEl.value = '';
        if (logoFileEl) logoFileEl.value = '';
        logoPreviewEl.removeAttribute('src');
        logoPreviewEl.style.display = 'none';
        previewLiveBranding();
      });
    }

    container.querySelectorAll('.theme-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        themeColorEl.value = btn.getAttribute('data-top');
        accentColorEl.value = btn.getAttribute('data-accent');
        previewLiveBranding();
      });
    });

    if (themeColorEl) themeColorEl.addEventListener('input', previewLiveBranding);
    if (accentColorEl) accentColorEl.addEventListener('input', previewLiveBranding);

    const form = document.getElementById('schoolSettingsForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('settingsSaveStatus');
        statusEl.style.color = '#334155';
        statusEl.textContent = 'Saving...';

        const payload = {
          school_name: document.getElementById('setSchoolName').value,
          system_label: document.getElementById('setSystemLabel').value,
          campus_location: document.getElementById('setLocation').value,
          phone: document.getElementById('setPhone').value,
          email: document.getElementById('setEmail').value,
          session_year: document.getElementById('setSession').value,
          logo_url: document.getElementById('setLogoUrl').value,
          date_format: document.getElementById('setDateFormat').value,
          theme_color: document.getElementById('setThemeColor').value,
          accent_color: document.getElementById('setAccentColor').value
        };

        const saveRes = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const saveJson = await saveRes.json();

        if (!saveRes.ok || saveJson.error) {
          statusEl.style.color = '#dc2626';
          statusEl.textContent = 'Error: ' + (saveJson.error || 'Save failed');
          return;
        }

        if (typeof window.applySchoolBranding === 'function') {
          window.applySchoolBranding(payload);
        }
        statusEl.style.color = '#16a34a';
        statusEl.textContent = 'Saved successfully!';
      });
    }
    return;
  }

  const moduleTitles = {
    dashboard: '1. Dashboard',
    admission: '2. Admission',
    fee_collection: '4. Fee Collection',
    exam: '5. Exam',
    hrm: '6. HRM',
    timetable: '7. Time Table',
    accounts: '8. Accounts',
    staff_allocation: '9. Staff Allocation',
    whatsapp: '10. WhatsApp',
    sms_template: '11. SMS Template',
    setting: '12. Setting'
  };
if (key === 'fee_collection') {
    const FEE_ROLES = ['Admin', 'Principal', 'Accountant', 'Admission Officer', 'Teacher'];
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'dashboard';
    appState.feeSearch = appState.feeSearch || '';
    appState.feeMonthFilter = appState.feeMonthFilter || '';
    appState.feeClassFilter = appState.feeClassFilter || '';
    appState.feeSectionFilter = appState.feeSectionFilter || '';
    appState.feeStatusFilter = appState.feeStatusFilter || '';
    appState.feeMethodFilter = appState.feeMethodFilter || '';
    appState.feeSelectedStudentId = appState.feeSelectedStudentId || '';
    appState.feeSelectedFamilyId = appState.feeSelectedFamilyId || '';
    appState.feeReportKey = appState.feeReportKey || 'daily_collection';
    appState.feeDocMode = appState.feeDocMode || 'challan';
    appState.feePrintPaper = appState.feePrintPaper || 'A4';

    const res = await fetch('/api/fee/overview', {
      headers: { 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole }
    });
    const ov = await res.json();
    if (!res.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Fee Module Notice:</strong> ' +
        (ov.error || 'Please verify Supabase fee tables and /api/fee/overview endpoint.') +
        '</div>';
      return;
    }

    const pkr = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 });
    const sessions = ov.sessions || [];
    const families = ov.families || [];
    const students = ov.students || [];
    const parentage = ov.parentage || [];
    const feeHeads = ov.feeHeads || [];
    const feeStructures = ov.feeStructures || [];
    const accounts = ov.accounts || [];
    const bills = ov.bills || [];
    const payments = ov.payments || [];
    const allocations = ov.allocations || [];
    const discounts = ov.discounts || [];
    const adjustments = ov.adjustments || [];
    const refunds = ov.refunds || [];
    const notifications = ov.notifications || [];

    const familyById = {};
    families.forEach((f) => { familyById[f.id] = f; });
    const studentById = {};
    students.forEach((s) => { studentById[s.id] = s; });
    const parentByStudentId = {};
    parentage.forEach((p) => { parentByStudentId[p.student_id] = p; });
    const accByStudentId = {};
    accounts.forEach((a) => { accByStudentId[a.student_id] = a; });
    const headById = {};
    feeHeads.forEach((h) => { headById[h.id] = h; });

    if (!appState.feeSelectedStudentId && students.length) appState.feeSelectedStudentId = students[0].id;
    if (!appState.feeSelectedFamilyId && families.length) appState.feeSelectedFamilyId = families[0].id;

    const q = String(appState.feeSearch || '').trim().toLowerCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    const currentMonth = todayIso.slice(0, 7);

    const matchesStudentOrBill = (st, bl = null, pay = null) => {
      if (!st) return false;
      if (appState.feeClassFilter && st.class_name !== appState.feeClassFilter) return false;
      if (appState.feeSectionFilter && st.section_name !== appState.feeSectionFilter) return false;
      if (bl && appState.feeMonthFilter && bl.billing_month !== appState.feeMonthFilter) return false;
      const ac = accByStudentId[st.id] || {};
      const stStatus = bl ? bl.status : (ac.status || 'Unpaid');
      if (appState.feeStatusFilter && stStatus !== appState.feeStatusFilter) return false;
      if (pay && appState.feeMethodFilter && pay.payment_method !== appState.feeMethodFilter) return false;
      if (!q) return true;
      const fam = familyById[st.family_id] || {};
      const pr = parentByStudentId[st.id] || {};
      const hay = [
        st.full_name, st.student_code, st.admission_no, pr.father_name, pr.father_mobile,
        pr.father_whatsapp, fam.family_number, fam.primary_contact, st.class_name,
        st.section_name, bl?.bill_no, pay?.receipt_no
      ].join(' ').toLowerCase();
      return hay.includes(q);
    };

    const filteredBills = bills.filter((bl) => matchesStudentOrBill(studentById[bl.student_id], bl, null));
    const activePayments = payments.filter((p) => p.status !== 'Cancelled');

    const totalExpected = bills.reduce((s, b) => s + Number(b.net_payable || 0), 0);
    const totalCollected =
      activePayments.reduce((s, p) => s + Number(p.amount_received || 0), 0) -
      refunds.reduce((s, r) => s + Number(r.refund_amount || 0), 0);
    const totalOutstanding = bills.reduce((s, b) => s + Number(b.balance_amount || 0), 0);
    const currentMonthCollected = activePayments
      .filter((p) => String(p.payment_date || '').slice(0, 7) === currentMonth)
      .reduce((s, p) => s + Number(p.amount_received || 0), 0);
    const todaysCollected = activePayments
      .filter((p) => String(p.payment_date || '').slice(0, 10) === todayIso)
      .reduce((s, p) => s + Number(p.amount_received || 0), 0);

    const pendingCount = bills.filter((b) => b.status === 'Unpaid' || b.status === 'Overdue').length;
    const partialCount = bills.filter((b) => b.status === 'Partially Paid').length;
    const paidCount = bills.filter((b) => b.status === 'Paid').length;
    const defaulterStudents = students.filter(
      (s) => Number((accByStudentId[s.id]?.outstanding_balance ?? bills.filter((b) => b.student_id === s.id).reduce((x, y) => x + Number(y.balance_amount || 0), 0)) || 0) > 0
    );
    const totalDiscounts = bills.reduce((s, b) => s + Number(b.discount_amount || 0), 0);

    const classNames = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const sectionNames = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];
    const feeTabs = [
      { id: 'dashboard', label: '1. Dashboard' },
      { id: 'structure', label: '2. Fee Structure' },
      { id: 'generate', label: '3. Monthly Billing' },
      { id: 'student_ledger', label: '4. Student Account' },
      { id: 'family_fee', label: '5. Family (FN) Fee' },
      { id: 'collect', label: '6. Collect Fee' },
      { id: 'discounts', label: '7. Discounts & Dues' },
      { id: 'challan_receipt', label: '8. Challan & Receipt' },
      { id: 'late_defaulters', label: '9. Late Fee & Defaulters' },
      { id: 'notifications', label: '10. Notifications' },
      { id: 'reports', label: '11. 18 Fee Reports' },
      { id: 'refunds', label: '12. Refunds & Cancel' }
    ];

    const studentOpts = students
      .map((s) => {
        const fn = familyById[s.family_id]?.family_number || 'No-FN';
        return '<option value="' + s.id + '"' + (appState.feeSelectedStudentId === s.id ? ' selected' : '') + '>' +
          (s.student_code || s.admission_no || s.id.slice(0, 6)) + ' — ' + s.full_name + ' (' + fn + ', ' + (s.class_name || '') + ')</option>';
      })
      .join('');

    const familyOpts = families
      .map((f) => '<option value="' + f.id + '"' + (appState.feeSelectedFamilyId === f.id ? ' selected' : '') + '>' + f.family_number + ' — ' + f.household_head_name + '</option>')
      .join('');

    let tabHtml = '';

    if (appState.feeTab === 'dashboard') {
      const clsColMap = {};
      filteredBills.forEach((b) => {
        const c = b.class_name || 'Unassigned';
        if (!clsColMap[c]) clsColMap[c] = { expected: 0, paid: 0, due: 0 };
        clsColMap[c].expected += Number(b.net_payable || 0);
        clsColMap[c].paid += Number(b.paid_amount || 0);
        clsColMap[c].due += Number(b.balance_amount || 0);
      });
      const maxClsAmt = Math.max(1, ...Object.values(clsColMap).map((v) => v.expected));
      const clsBars = Object.entries(clsColMap).map(([cName, v], i) => {
        const col = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#e11d48', '#0284c7'][i % 6];
        const w = Math.round((v.expected / maxClsAmt) * 100);
        return (
          '<div style="margin-bottom:9px;">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;"><span>' + cName + '</span><span>Paid: ' + pkr(v.paid) + ' / Due: ' + pkr(v.due) + '</span></div>' +
            '<div style="height:9px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-top:3px;"><div style="width:' + w + '%;height:100%;background:' + col + ';"></div></div>' +
          '</div>'
        );
      }).join('') || '<p style="color:#64748b;font-size:13px;">Bills generate honay par class-wise collection graph yahan show hoga.</p>';

      const monthMap = {};
      bills.forEach((b) => {
        const m = b.billing_month || 'N/A';
        if (!monthMap[m]) monthMap[m] = { net: 0, paid: 0, due: 0 };
        monthMap[m].net += Number(b.net_payable || 0);
        monthMap[m].paid += Number(b.paid_amount || 0);
        monthMap[m].due += Number(b.balance_amount || 0);
      });
      const monthRows = Object.entries(monthMap).map(([m, v]) =>
        '<tr><td><strong>' + m + '</strong></td><td>' + pkr(v.net) + '</td><td style="color:#059669;font-weight:700;">' + pkr(v.paid) + '</td><td style="color:#dc2626;font-weight:700;">' + pkr(v.due) + '</td></tr>'
      ).join('') || '<tr><td colspan="4">No monthly billing records yet.</td></tr>';

      const paidPct = totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;
      const unpaidPct = Math.max(0, 100 - paidPct);

      tabHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:10px;margin-bottom:14px;">' +
          '<div style="background:#1e3a8a;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL EXPECTED FEE</div><div style="font-size:20px;font-weight:800;">' + pkr(totalExpected) + '</div></div>' +
          '<div style="background:#047857;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL FEE COLLECTED</div><div style="font-size:20px;font-weight:800;">' + pkr(totalCollected) + '</div></div>' +
          '<div style="background:#b91c1c;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TOTAL OUTSTANDING</div><div style="font-size:20px;font-weight:800;">' + pkr(totalOutstanding) + '</div></div>' +
          '<div style="background:#0f766e;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">CURRENT MONTH (' + currentMonth + ')</div><div style="font-size:20px;font-weight:800;">' + pkr(currentMonthCollected) + '</div></div>' +
          '<div style="background:#1d4ed8;color:#fff;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">TODAY&#39;S COLLECTION</div><div style="font-size:20px;font-weight:800;">' + pkr(todaysCollected) + '</div></div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;color:#475569;">BILLS: PAID / PARTIAL / PENDING</div><div style="font-size:16px;font-weight:800;color:#0f172a;">' + paidCount + ' / ' + partialCount + ' / ' + pendingCount + '</div></div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;color:#475569;">FEE DEFAULTERS</div><div style="font-size:20px;font-weight:800;color:#dc2626;">' + defaulterStudents.length + '</div></div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;padding:12px;border-radius:10px;"><div style="font-size:11px;font-weight:700;color:#475569;">TOTAL DISCOUNTS</div><div style="font-size:20px;font-weight:800;color:#7c3aed;">' + pkr(totalDiscounts) + '</div></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;">Paid vs Unpaid Ratio (' + paidPct + '% Paid / ' + unpaidPct + '% Unpaid)</h4>' +
            '<div style="height:14px;background:#fee2e2;border-radius:999px;overflow:hidden;display:flex;margin-bottom:14px;"><div style="width:' + paidPct + '%;background:#10b981;"></div></div>' +
            '<h4 style="margin:6px 0;">Class-Wise Fee Collection</h4>' + clsBars +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;">Monthly Collection & Outstanding Balance</h4>' +
            '<table><thead><tr><th>Month</th><th>Net Fee</th><th>Collected</th><th>Outstanding</th></tr></thead><tbody>' + monthRows + '</tbody></table>' +
          '</div>' +
        '</div>';
    }

    if (appState.feeTab === 'structure') {
      tabHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:16px;">' +
          '<form id="feeHeadForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Create / Update Fee Head</h4>' +
            '<input name="name" placeholder="Fee Head Name (e.g. Monthly Tuition Fee) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input name="code" placeholder="Code (e.g. TUITION, COMPUTER)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<select name="charge_type" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="recurring">Recurring</option><option value="one_time">One-Time</option><option value="admission_only">Admission Only</option></select>' +
            '<input type="number" step="0.01" name="default_amount" value="0" placeholder="Default Amount (PKR)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<label style="font-size:12px;"><input type="checkbox" name="is_active" checked /> Active Fee Head</label>' +
            '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Save Fee Head</button>' +
          '</form>' +
          '<form id="feeStructForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Set Class & Session Fee Structure</h4>' +
            '<select name="session_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Sessions</option>' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select>' +
           '<select name="class_name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="All Classes">All Classes</option>' + classNames.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
            '<select name="fee_head_id" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + feeHeads.map((h) => '<option value="' + h.id + '">' + h.name + ' (' + h.charge_type + ')</option>').join('') + '</select>' +
            '<input type="number" step="0.01" name="amount" required placeholder="Amount (PKR) *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<select name="frequency" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="monthly">Monthly</option><option value="annual">Annual</option><option value="one_time">One-Time</option></select>' +
              '<input type="date" name="effective_date" value="' + todayIso + '" required style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
            '<button type="submit" style="background:#059669;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Save Class Fee Structure</button>' +
          '</form>' +
        '</div>' +
        '<h4>Configured Fee Heads (' + feeHeads.length + ')</h4>' +
        '<table><thead><tr><th>#</th><th>Code</th><th>Fee Head</th><th>Type</th><th>Default</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
          feeHeads.map((h, idx) =>
            '<tr><td>' + (idx + 1) + '</td><td><strong>' + h.code + '</strong></td><td>' + h.name + '</td><td>' + h.charge_type + '</td><td>' + pkr(h.default_amount) + '</td>' +
            '<td><strong style="color:' + (h.is_active ? '#059669' : '#dc2626') + ';">' + (h.is_active ? 'Active' : 'Inactive') + '</strong></td>' +
            '<td><button type="button" class="fee-toggle-head" data-id="' + h.id + '" data-next="' + (!h.is_active) + '" style="padding:4px 9px;border-radius:5px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-size:12px;">' + (h.is_active ? 'Deactivate' : 'Activate') + '</button></td></tr>'
          ).join('') +
        '</tbody></table>' +
        '<h4 style="margin-top:16px;">Class-Wise Fee Structures (' + feeStructures.length + ')</h4>' +
        '<table><thead><tr><th>Class</th><th>Fee Head</th><th>Amount</th><th>Frequency</th><th>Effective Date</th><th>Action</th></tr></thead><tbody>' +
      (feeStructures.map((fs) =>
        '<tr><td><strong>' + fs.class_name + '</strong></td><td>' + (headById[fs.fee_head_id]?.name || fs.fee_head_id) + '</td><td><strong>' + pkr(fs.amount) + '</strong></td><td>' + fs.frequency + '</td><td>' + fs.effective_date + '</td>' +
        '<td><button type="button" class="fee-edit-struct-btn" data-id="' + fs.id + '" data-amount="' + fs.amount + '" data-frequency="' + fs.frequency + '" data-date="' + fs.effective_date + '" style="padding:4px 8px;margin-right:4px;cursor:pointer;">Edit</button>' +
        '<button type="button" class="fee-del-struct-btn" data-id="' + fs.id + '" style="padding:4px 8px;cursor:pointer;">Delete</button></td></tr>'
      ).join('') || '<tr><td colspan="6">No class fee structures configured yet.</td></tr>') +
      '</tbody></table>';
    }

    if (appState.feeTab === 'generate') {
      tabHtml =
        '<form id="genBillsForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Monthly Fee Generation (Duplicate-Protected & Audit-Tracked)</h4></div>' +
          '<label style="font-size:12px;">Billing Month *<input type="month" name="billing_month" value="' + currentMonth + '" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Due Date *<input type="date" name="due_date" value="' + currentMonth + '-10" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Generation Scope<select name="scope" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="all">All Active Students</option><option value="class">Class-wise</option><option value="section">Section-wise</option><option value="student">Individual Student</option></select></label>' +
          '<label style="font-size:12px;">Class<select name="class_name" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Select Class</option>' + classNames.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select></label>' +
          '<label style="font-size:12px;">Section<select name="section_name" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Select Section</option>' + sectionNames.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select></label>' +
          '<label style="font-size:12px;">Student<select name="student_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Select Student</option>' + studentOpts + '</select></label>' +
          '<label style="font-size:12px;">Additional Charges (PKR)<input type="number" step="0.01" name="additional_charges" value="0" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Charge Title<input name="additional_charges_label" placeholder="e.g. Lab / Test Charges" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="display:flex;align-items:center;gap:6px;font-size:12px;"><input type="checkbox" name="carry_forward_arrears" checked /> Carry Forward Previous Dues</label>' +
          '<label style="display:flex;align-items:center;gap:6px;font-size:12px;"><input type="checkbox" name="include_inactive" /> Include Inactive / Withdrawn</label>' +
          '<div style="grid-column:1/-1;"><button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:10px 20px;border-radius:7px;font-weight:700;cursor:pointer;">Generate Fee Bills</button></div>' +
        '</form>' +
        '<h4>Generated Fee Bills (' + filteredBills.length + ')</h4>' +
        '<table><thead><tr><th>Bill No</th><th>Month</th><th>Student</th><th>FN</th><th>Class</th><th>Gross</th><th>Discount</th><th>Prev Due</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
          (filteredBills.slice(0, 60).map((b) => {
            const st = studentById[b.student_id] || {};
            const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
            return '<tr><td><strong>' + b.bill_no + '</strong></td><td>' + b.billing_month + '</td><td><strong>' + (st.full_name || '-') + '</strong></td><td>' + fn + '</td><td>' + b.class_name + ' - ' + b.section_name + '</td>' +
              '<td>' + pkr(b.gross_amount) + '</td><td>-' + pkr(b.discount_amount) + '</td><td>' + pkr(b.previous_arrears) + '</td><td><strong>' + pkr(b.net_payable) + '</strong></td>' +
              '<td style="color:#059669;font-weight:700;">' + pkr(b.paid_amount) + '</td><td style="color:#dc2626;font-weight:700;">' + pkr(b.balance_amount) + '</td><td>' + b.status + '</td></tr>';
          }).join('') || '<tr><td colspan="12">No bills generated yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.feeTab === 'student_ledger') {
      const selSt = studentById[appState.feeSelectedStudentId] || students[0] || null;
      const selPr = selSt ? (parentByStudentId[selSt.id] || {}) : {};
      const selFam = selSt ? (familyById[selSt.family_id] || {}) : {};
      const selAcc = selSt ? (accByStudentId[selSt.id] || {}) : {};
      const stBills = selSt ? bills.filter((b) => b.student_id === selSt.id) : [];
      const stAllocs = selSt ? allocations.filter((a) => a.student_id === selSt.id) : [];
      const payById = {};
      payments.forEach((p) => { payById[p.id] = p; });

      tabHtml =
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;">' +
          '<label style="font-size:13px;font-weight:700;">Select Student: <select id="feeStSelect" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;min-width:280px;">' + studentOpts + '</select></label>' +
        '</div>' +
        (selSt
          ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">' +
              '<div><strong>Student:</strong> ' + selSt.full_name + ' (' + (selSt.student_code || selSt.admission_no || '') + ')</div>' +
              '<div><strong>Father:</strong> ' + (selPr.father_name || '-') + '</div>' +
              '<div><strong>Family No:</strong> ' + (selFam.family_number || '-') + '</div>' +
              '<div><strong>Class:</strong> ' + (selSt.class_name || '-') + ' - ' + (selSt.section_name || '-') + '</div>' +
              '<div><strong>Total Billed:</strong> ' + pkr(selAcc.total_billed || 0) + '</div>' +
              '<div><strong>Total Discount:</strong> ' + pkr(selAcc.total_discount || 0) + '</div>' +
              '<div><strong>Total Paid:</strong> <span style="color:#059669;font-weight:700;">' + pkr(selAcc.total_paid || 0) + '</span></div>' +
              '<div><strong>Outstanding:</strong> <span style="color:#dc2626;font-weight:800;">' + pkr(selAcc.outstanding_balance || 0) + '</span></div>' +
            '</div>' +
            '<h4>Student Bills & Dues Ledger</h4>' +
            '<table><thead><tr><th>Bill No</th><th>Month</th><th>Due Date</th><th>Gross</th><th>Discount</th><th>Prev Due</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
              (stBills.map((b) => '<tr><td>' + b.bill_no + '</td><td>' + b.billing_month + '</td><td>' + b.due_date + '</td><td>' + pkr(b.gross_amount) + '</td><td>-' + pkr(b.discount_amount) + '</td><td>' + pkr(b.previous_arrears) + '</td><td><strong>' + pkr(b.net_payable) + '</strong></td><td>' + pkr(b.paid_amount) + '</td><td><strong>' + pkr(b.balance_amount) + '</strong></td><td>' + b.status + '</td></tr>').join('') || '<tr><td colspan="10">No bills found for this student.</td></tr>') +
            '</tbody></table>' +
            '<h4 style="margin-top:16px;">Individual Payment History</h4>' +
            '<table><thead><tr><th>Receipt No</th><th>Date</th><th>Method</th><th>Type</th><th>Allocated Amount</th><th>Status</th></tr></thead><tbody>' +
              (stAllocs.map((al) => {
                const py = payById[al.payment_id] || {};
                return '<tr><td><strong>' + (py.receipt_no || '-') + '</strong></td><td>' + (py.payment_date || '-') + '</td><td>' + (py.payment_method || '-') + '</td><td>' + al.allocation_type + '</td><td><strong>' + pkr(al.allocated_amount) + '</strong></td><td>' + (py.status || 'Posted') + '</td></tr>';
              }).join('') || '<tr><td colspan="6">No payments recorded for this student yet.</td></tr>') +
            '</tbody></table>'
          : '<p>No students available.</p>');
    }

    if (appState.feeTab === 'family_fee') {
      const selFam = familyById[appState.feeSelectedFamilyId] || families[0] || null;
      const famStudents = selFam ? students.filter((s) => s.family_id === selFam.id) : [];
      const famOut = famStudents.reduce((s, st) => s + Number(accByStudentId[st.id]?.outstanding_balance || 0), 0);
      const famPaid = famStudents.reduce((s, st) => s + Number(accByStudentId[st.id]?.total_paid || 0), 0);

      tabHtml =
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;">' +
          '<label style="font-size:13px;font-weight:700;">Select Family (FN): <select id="feeFamSelect" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;min-width:260px;">' + familyOpts + '</select></label>' +
        '</div>' +
        (selFam
          ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;">' +
              '<div style="font-size:16px;font-weight:800;">' + selFam.family_number + ' — ' + selFam.household_head_name + '</div>' +
              '<div style="font-size:12px;color:#334155;margin-top:4px;">Contact: ' + selFam.primary_contact + ' | WhatsApp: ' + selFam.whatsapp_number + ' | Linked Children: ' + famStudents.length + ' | Family Paid: <strong style="color:#059669;">' + pkr(famPaid) + '</strong> | Family Outstanding: <strong style="color:#dc2626;">' + pkr(famOut) + '</strong></div>' +
            '</div>' +
            '<h4>Independent Child Fee Accounts (Never Merged Into One Account)</h4>' +
            '<table><thead><tr><th>Student</th><th>Actual Father</th><th>Class</th><th>Billed</th><th>Discount</th><th>Paid</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>' +
              (famStudents.map((st) => {
                const pr = parentByStudentId[st.id] || {};
                const ac = accByStudentId[st.id] || {};
                return '<tr><td><strong>' + st.full_name + '</strong></td><td>' + (pr.father_name || '-') + '</td><td>' + (st.class_name || '-') + ' - ' + (st.section_name || '-') + '</td>' +
                  '<td>' + pkr(ac.total_billed || 0) + '</td><td>' + pkr(ac.total_discount || 0) + '</td><td style="color:#059669;font-weight:700;">' + pkr(ac.total_paid || 0) + '</td>' +
                  '<td style="color:#dc2626;font-weight:800;">' + pkr(ac.outstanding_balance || 0) + '</td><td>' + (ac.status || 'Unpaid') + '</td></tr>';
              }).join('') || '<tr><td colspan="8">No children linked to this FN.</td></tr>') +
            '</tbody></table>' +
            '<form id="siblingPaymentForm" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:14px;margin-top:16px;">' +
              '<h4 style="margin:0 0 10px 0;color:#1d4ed8;">Combined Sibling Payment (Recorded Separately Per Child Account)</h4>' +
              '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-bottom:10px;">' +
                '<label style="font-size:12px;">Payment Date<input type="date" name="payment_date" value="' + todayIso + '" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
                '<label style="font-size:12px;">Payment Method<select name="payment_method" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="Online Payment">Online Payment</option><option value="Other">Other</option></select></label>' +
                '<label style="font-size:12px;">Transaction Ref<input name="transaction_ref" placeholder="Optional" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
                '<label style="font-size:12px;">Remarks<input name="remarks" placeholder="Combined sibling fee" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '</div>' +
              famStudents.map((st) => {
                const dueAmt = Number(accByStudentId[st.id]?.outstanding_balance || 0);
                return '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;background:#fff;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;margin-bottom:6px;">' +
                  '<div><strong>' + st.full_name + '</strong> <small>(Father: ' + (parentByStudentId[st.id]?.father_name || '-') + ' | Due: ' + pkr(dueAmt) + ')</small></div>' +
                  '<input type="number" step="0.01" min="0" data-sib-student="' + st.id + '" value="' + dueAmt + '" style="width:150px;padding:6px 8px;border:1px solid #94a3b8;border-radius:6px;font-weight:700;" />' +
                '</div>';
              }).join('') +
              '<button type="submit" style="margin-top:8px;background:#1d4ed8;color:#fff;border:none;padding:9px 18px;border-radius:7px;font-weight:700;cursor:pointer;">Post Combined Sibling Payment</button>' +
            '</form>'
          : '');
    }

    if (appState.feeTab === 'collect') {
      const selSt = studentById[appState.feeSelectedStudentId] || students[0] || null;
      const openBills = selSt ? bills.filter((b) => b.student_id === selSt.id && Number(b.balance_amount || 0) > 0) : [];
      const defaultDue = selSt ? Number(accByStudentId[selSt.id]?.outstanding_balance || openBills.reduce((s, b) => s + Number(b.balance_amount || 0), 0)) : 0;

      tabHtml =
        '<form id="collectFeeForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Fast Fee Collection & Receipt Generation</h4></div>' +
          '<label style="font-size:12px;">Student *<select id="payStSelect" name="student_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select></label>' +
          '<label style="font-size:12px;">Target Bill (Optional)<select name="bill_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Auto-Allocate Oldest Due</option>' + openBills.map((b) => '<option value="' + b.id + '">' + b.bill_no + ' (' + b.billing_month + ' — Bal: ' + pkr(b.balance_amount) + ')</option>').join('') + '</select></label>' +
          '<label style="font-size:12px;">Payment Date *<input type="date" name="payment_date" value="' + todayIso + '" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Total Outstanding<input type="text" readonly value="' + pkr(defaultDue) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;background:#e2e8f0;font-weight:700;" /></label>' +
          '<label style="font-size:12px;">Amount Received (PKR) *<input type="number" step="0.01" min="1" name="amount_received" value="' + (defaultDue > 0 ? defaultDue : '') + '" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" /></label>' +
          '<label style="font-size:12px;">Payment Method<select name="payment_method" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="Online Payment">Online Payment</option><option value="Other">Other</option></select></label>' +
          '<label style="font-size:12px;">Allocation Type<select name="allocation_type" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="bill_payment">Full / Partial Bill Payment</option><option value="previous_dues">Previous Dues Payment</option><option value="advance">Advance Payment</option></select></label>' +
          '<label style="font-size:12px;">Transaction Ref<input name="transaction_ref" placeholder="Optional" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Received By<input name="received_by" value="' + appState.feeRole + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Remarks<input name="remarks" placeholder="Optional remarks" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<div style="grid-column:1/-1;"><button id="submitCollectBtn" type="submit" style="background:#059669;color:#fff;border:none;padding:10px 22px;border-radius:7px;font-weight:700;cursor:pointer;">Save Payment & Generate Receipt</button></div>' +
        '</form>' +
        '<h4>Recent Payment Receipts (' + payments.length + ')</h4>' +
        '<table><thead><tr><th>Receipt No</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
          (payments.slice(0, 30).map((py) =>
            '<tr><td><strong>' + py.receipt_no + '</strong></td><td>' + py.payment_date + '</td><td>' + py.payment_method + '</td><td><strong>' + pkr(py.amount_received) + '</strong></td>' +
            '<td><strong style="color:' + (py.status === 'Cancelled' ? '#dc2626' : '#059669') + ';">' + py.status + '</strong></td>' +
            '<td><button type="button" class="open-rec-print" data-recid="' + py.id + '" style="padding:4px 9px;border-radius:5px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-size:12px;">Print Receipt</button></td></tr>'
          ).join('') || '<tr><td colspan="6">No payments recorded yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.feeTab === 'discounts') {
      tabHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:16px;">' +
          '<form id="discountForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Discount & Scholarship Approval</h4>' +
            '<select name="scope" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="individual">Individual Student Discount</option><option value="family_policy">Family-Level Discount Policy (FN)</option></select>' +
            '<select name="student_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">-- Select Student (If Individual) --</option>' + studentOpts + '</select>' +
            '<select name="family_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">-- Select Family (If Family Policy) --</option>' + familyOpts + '</select>' +
            '<select name="discount_type" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Sibling Discount">Sibling Discount</option><option value="Special Discount">Special Discount</option><option value="Scholarship">Scholarship</option><option value="Staff Child Discount">Staff Child Discount</option><option value="Principal Approved Discount">Principal Approved Discount</option><option value="Other Discount">Other Discount</option></select>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<select name="calc_mode" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="fixed">Fixed Amount (PKR)</option><option value="percentage">Percentage (%)</option></select>' +
              '<input type="number" step="0.01" name="value" required placeholder="Amount / % *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
            '<select name="billing_frequency" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="monthly">Monthly</option><option value="one_time">One-Time</option><option value="session">Session-wise</option></select>' +
            '<input name="reason" required placeholder="Reason *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input name="approved_by" required placeholder="Approved By (Principal / Admin) *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<label style="font-size:11px;">Effective Date<input type="date" name="effective_date" value="' + todayIso + '" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '<label style="font-size:11px;">Expiry Date<input type="date" name="expiry_date" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
            '</div>' +
            '<button type="submit" style="background:#7c3aed;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Save Approved Discount</button>' +
          '</form>' +
          '<form id="adjustmentForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px;">' +
            '<h4 style="margin:0;">Previous Dues & Authorized Balance Adjustment</h4>' +
            '<select name="student_id" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Select Student *</option>' + studentOpts + '</select>' +
            '<select name="bill_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Apply to Student Account / Latest</option>' + bills.slice(0, 40).map((b) => '<option value="' + b.id + '">' + b.bill_no + ' (' + (studentById[b.student_id]?.full_name || '') + ' — ' + b.billing_month + ')</option>').join('') + '</select>' +
            '<select name="adjustment_type" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="arrears_carryforward">Previous Dues / Arrears Carryforward</option><option value="credit">Authorized Credit / Reduction</option><option value="debit">Authorized Additional Charge</option></select>' +
            '<input type="number" step="0.01" name="amount" required placeholder="Amount (PKR) *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input name="reason" required placeholder="Reason for Adjustment / Arrears *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input name="approved_by" required placeholder="Approved By *" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Save Adjustment & Audit Log</button>' +
          '</form>' +
        '</div>' +
        '<h4>Active Discounts & Scholarships (' + discounts.length + ')</h4>' +
        '<table><thead><tr><th>Type</th><th>Scope</th><th>Target</th><th>Value</th><th>Approved By</th><th>Reason</th></tr></thead><tbody>' +
          (discounts.map((d) =>
            '<tr><td><strong>' + d.discount_type + '</strong></td><td>' + d.scope + '</td><td>' + (studentById[d.student_id]?.full_name || familyById[d.family_id]?.family_number || '-') + '</td>' +
            '<td>' + (d.calc_mode === 'percentage' ? d.value + '%' : pkr(d.value)) + '</td><td>' + d.approved_by + '</td><td>' + d.reason + '</td></tr>'
          ).join('') || '<tr><td colspan="6">No discounts configured yet.</td></tr>') +
        '</tbody></table>' +
        '<h4 style="margin-top:16px;">Audit Trail — Adjustments & Previous Dues (' + adjustments.length + ')</h4>' +
        '<table><thead><tr><th>Type</th><th>Student</th><th>Amount</th><th>Approved By</th><th>Reason</th></tr></thead><tbody>' +
          (adjustments.map((a) =>
            '<tr><td><strong>' + a.adjustment_type + '</strong></td><td>' + (studentById[a.student_id]?.full_name || '-') + '</td><td><strong>' + pkr(a.amount) + '</strong></td><td>' + a.approved_by + '</td><td>' + a.reason + '</td></tr>'
          ).join('') || '<tr><td colspan="5">No adjustment logs yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.feeTab === 'challan_receipt') {
      const selSt = studentById[appState.feeSelectedStudentId] || students[0] || null;
      const selPr = selSt ? (parentByStudentId[selSt.id] || {}) : {};
      const selFam = selSt ? (familyById[selSt.family_id] || {}) : {};
      const stBills = selSt ? bills.filter((b) => b.student_id === selSt.id) : [];
      const latestBill = stBills[0] || { bill_no: 'SAMPLE-BILL', billing_month: currentMonth, due_date: currentMonth + '-10', gross_amount: 1800, discount_amount: 0, previous_arrears: 0, late_fee_amount: 0, net_payable: 1800, paid_amount: 0, balance_amount: 1800 };
      const stPay = selSt ? payments.find((p) => allocations.some((al) => al.payment_id === p.id && al.student_id === selSt.id)) : null;

      const docCardHtml =
        '<div style="border:2px solid #0f172a;border-radius:10px;padding:16px;background:#fff;' + (appState.feePrintPaper === 'HALF' ? 'max-width:680px;' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px;">' +
            '<div><div style="font-size:18px;font-weight:800;">The Learning Zone School — ' + (appState.feeDocMode === 'challan' ? 'MONTHLY FEE CHALLAN' : 'PAYMENT RECEIPT') + '</div>' +
            '<div style="font-size:12px;color:#475569;">Adda 143 Murad, Hasilpur | Format: ' + appState.feePrintPaper + '</div></div>' +
            '<div style="text-align:right;font-size:12px;font-weight:700;">' + (appState.feeDocMode === 'challan' ? 'Bill: ' + latestBill.bill_no : 'Receipt: ' + (stPay?.receipt_no || 'N/A')) + '</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;margin-bottom:12px;">' +
            '<div><strong>Student:</strong> ' + (selSt?.full_name || '-') + '</div>' +
            '<div><strong>Father:</strong> ' + (selPr.father_name || '-') + '</div>' +
            '<div><strong>Student ID:</strong> ' + (selSt?.student_code || selSt?.admission_no || '-') + '</div>' +
            '<div><strong>Family No:</strong> ' + (selFam.family_number || '-') + '</div>' +
            '<div><strong>Class & Section:</strong> ' + (selSt?.class_name || '-') + ' - ' + (selSt?.section_name || '-') + '</div>' +
            '<div><strong>Billing Month / Date:</strong> ' + latestBill.billing_month + ' | Due: ' + latestBill.due_date + '</div>' +
          '</div>' +
          '<table><thead><tr><th>Description</th><th>Amount (PKR)</th></tr></thead><tbody>' +
            '<tr><td>Monthly / Structured Fee</td><td>' + pkr(latestBill.gross_amount) + '</td></tr>' +
            '<tr><td>Previous Dues / Arrears</td><td>' + pkr(latestBill.previous_arrears) + '</td></tr>' +
            '<tr><td>Late Fee</td><td>' + pkr(latestBill.late_fee_waived ? 0 : latestBill.late_fee_amount) + '</td></tr>' +
            '<tr><td>Approved Discount</td><td>-' + pkr(latestBill.discount_amount) + '</td></tr>' +
            '<tr><td><strong>Net Payable / Paid</strong></td><td><strong>' + pkr(appState.feeDocMode === 'challan' ? latestBill.net_payable : (stPay?.amount_received || latestBill.paid_amount)) + '</strong></td></tr>' +
            '<tr><td><strong>Remaining Balance</strong></td><td><strong>' + pkr(latestBill.balance_amount) + '</strong></td></tr>' +
          '</tbody></table>' +
          '<div style="margin-top:12px;font-size:11px;color:#475569;">Payment Instructions: Pay fee on or before due date at school office / authorized channel.</div>' +
          '<div style="display:flex;justify-content:space-between;margin-top:24px;font-size:12px;"><div>Received By: ___________________</div><div>Authorized Signature: ___________________</div></div>' +
        '</div>';

      tabHtml =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;">' +
          '<select id="docStSelect" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;min-width:250px;">' + studentOpts + '</select>' +
          '<button type="button" id="modeChallanBtn" style="padding:8px 12px;border-radius:6px;border:none;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Fee Challan</button>' +
          '<button type="button" id="modeReceiptBtn" style="padding:8px 12px;border-radius:6px;border:none;background:#059669;color:#fff;font-weight:700;cursor:pointer;">Payment Receipt</button>' +
          '<button type="button" id="paperToggleBtn" style="padding:8px 12px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;font-weight:700;cursor:pointer;">Paper: ' + appState.feePrintPaper + '</button>' +
          '<button type="button" id="feePrintNowBtn" style="padding:8px 14px;border-radius:6px;border:none;background:#0f172a;color:#fff;font-weight:700;cursor:pointer;">Print / Save PDF</button>' +
        '</div>' +
        '<div id="feePrintableArea">' + docCardHtml + '</div>';
    }

    if (appState.feeTab === 'late_defaulters') {
      tabHtml =
        '<form id="lateFeeForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:14px;">' +
          '<label style="font-size:12px;">Late Fee Amount (PKR)<input type="number" step="0.01" name="late_fee_amount" value="100" style="width:130px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Grace Period (Days)<input type="number" min="0" name="grace_days" value="3" style="width:110px;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Billing Month<input type="month" name="billing_month" value="' + currentMonth + '" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<button type="submit" style="background:#dc2626;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Apply Late Fee to Overdue</button>' +
        '</form>' +
        '<h4>Fee Defaulters List (' + defaulterStudents.length + ')</h4>' +
        '<table><thead><tr><th>Student</th><th>Father</th><th>FN</th><th>Class</th><th>Contact</th><th>Total Outstanding</th><th>Waive Late Fee (Latest Bill)</th></tr></thead><tbody>' +
          (defaulterStudents.map((st) => {
            const pr = parentByStudentId[st.id] || {};
            const fn = familyById[st.family_id]?.family_number || '-';
            const dueVal = accByStudentId[st.id]?.outstanding_balance ?? bills.filter((b) => b.student_id === st.id).reduce((s, b) => s + Number(b.balance_amount || 0), 0);
            const stBill = bills.find((b) => b.student_id === st.id && Number(b.late_fee_amount || 0) > 0 && !b.late_fee_waived);
            return '<tr><td><strong>' + st.full_name + '</strong></td><td>' + (pr.father_name || '-') + '</td><td>' + fn + '</td><td>' + (st.class_name || '-') + ' - ' + (st.section_name || '-') + '</td>' +
              '<td>' + (pr.father_mobile || pr.father_whatsapp || '-') + '</td><td style="color:#dc2626;font-weight:800;">' + pkr(dueVal) + '</td>' +
              '<td>' + (stBill ? '<button type="button" class="waive-late-btn" data-billid="' + stBill.id + '" style="padding:4px 8px;border-radius:5px;border:none;background:#d97706;color:#fff;cursor:pointer;font-size:12px;">Waive (' + pkr(stBill.late_fee_amount) + ')</button>' : '-') + '</td></tr>';
          }).join('') || '<tr><td colspan="7">No fee defaulters found.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.feeTab === 'notifications') {
      const selSt = studentById[appState.feeSelectedStudentId] || students[0] || null;
      const selPr = selSt ? (parentByStudentId[selSt.id] || {}) : {};
      const phoneDefault = selPr.father_whatsapp || selPr.father_mobile || familyById[selSt?.family_id]?.whatsapp_number || '923000000000';
      const dueDefault = selSt ? (accByStudentId[selSt.id]?.outstanding_balance || 0) : 0;

      tabHtml =
        '<form id="notifForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Parent Fee Notification Preview & Log (WhatsApp / SMS / Print Notice)</h4></div>' +
          '<label style="font-size:12px;">Student<select id="notifStSelect" name="student_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select></label>' +
          '<label style="font-size:12px;">Phone / WhatsApp *<input name="recipient_phone" value="' + phoneDefault + '" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Channel<select name="channel" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="WhatsApp">WhatsApp</option><option value="SMS">SMS</option><option value="Print Notice">Print Notice</option></select></label>' +
          '<label style="font-size:12px;">Notification Type<select name="notification_type" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Monthly Fee Challan">Monthly Fee Challan</option><option value="Upcoming Due Date">Upcoming Due Date</option><option value="Fee Reminder">Fee Reminder</option><option value="Overdue Payment Reminder">Overdue Payment Reminder</option><option value="Payment Confirmation">Payment Confirmation</option><option value="Receipt Notification">Receipt Notification</option></select></label>' +
          '<label style="grid-column:1/-1;font-size:12px;">Message Preview & Body *<textarea name="message_body" rows="3" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">The Learning Zone School: Fee reminder for ' + (selSt?.full_name || 'Student') + ' (' + (familyById[selSt?.family_id]?.family_number || '') + '). Current balance: ' + pkr(dueDefault) + '.</textarea></label>' +
          '<div style="grid-column:1/-1;"><button type="submit" style="background:#059669;color:#fff;border:none;padding:9px 18px;border-radius:7px;font-weight:700;cursor:pointer;">Send & Log Notification</button></div>' +
        '</form>' +
        '<h4>Notification History (' + notifications.length + ')</h4>' +
        '<table><thead><tr><th>Phone</th><th>Channel</th><th>Type</th><th>Status</th><th>Message</th></tr></thead><tbody>' +
          (notifications.map((n) => '<tr><td>' + n.recipient_phone + '</td><td>' + n.channel + '</td><td>' + n.notification_type + '</td><td>' + n.delivery_status + '</td><td>' + n.message_body + '</td></tr>').join('') || '<tr><td colspan="5">No notifications logged yet.</td></tr>') +
        '</tbody></table>';
    }

    if (appState.feeTab === 'reports') {
      const reportList = [
        { k: 'daily_collection', l: '1. Daily Fee Collection' },
        { k: 'monthly_collection', l: '2. Monthly Fee Collection' },
        { k: 'date_collection', l: '3. Date-wise Collection' },
        { k: 'class_collection', l: '4. Class-wise Collection' },
        { k: 'section_collection', l: '5. Section-wise Collection' },
        { k: 'student_ledger', l: '6. Student-wise Fee Ledger' },
        { k: 'family_statement', l: '7. Family-wise Fee Statement' },
        { k: 'outstanding', l: '8. Outstanding Fee Report' },
        { k: 'prev_dues', l: '9. Previous Dues Report' },
        { k: 'defaulter', l: '10. Fee Defaulter Report' },
        { k: 'discount_rep', l: '11. Discount & Scholarship' },
        { k: 'late_fee_rep', l: '12. Late Fee Report' },
        { k: 'method_rep', l: '13. Payment Method Report' },
        { k: 'advance_rep', l: '14. Advance Payment Report' },
        { k: 'head_rep', l: '15. Fee Head-wise Collection' },
        { k: 'session_rep', l: '16. Session-wise Fee Report' },
        { k: 'refund_rep', l: '17. Refund Report' },
        { k: 'cancelled_rep', l: '18. Cancelled Receipt Report' }
      ];

      let repRowsHtml = '';
      if (appState.feeReportKey === 'refund_rep') {
        repRowsHtml = refunds.map((r) => '<tr><td>' + r.refund_no + '</td><td>' + (studentById[r.student_id]?.full_name || '-') + '</td><td>' + pkr(r.refund_amount) + '</td><td>' + r.reason + ' (By: ' + r.approved_by + ')</td></tr>').join('') || '<tr><td colspan="4">No refunds recorded.</td></tr>';
      } else if (appState.feeReportKey === 'cancelled_rep') {
        repRowsHtml = payments.filter((p) => p.status === 'Cancelled').map((p) => '<tr><td>' + p.receipt_no + '</td><td>' + p.payment_date + '</td><td>' + pkr(p.amount_received) + '</td><td>' + (p.cancelled_reason || '-') + '</td></tr>').join('') || '<tr><td colspan="4">No cancelled receipts.</td></tr>';
      } else if (appState.feeReportKey === 'discount_rep') {
        repRowsHtml = discounts.map((d) => '<tr><td>' + d.discount_type + '</td><td>' + (studentById[d.student_id]?.full_name || familyById[d.family_id]?.family_number || '-') + '</td><td>' + (d.calc_mode === 'percentage' ? d.value + '%' : pkr(d.value)) + '</td><td>' + d.reason + '</td></tr>').join('') || '<tr><td colspan="4">No discounts recorded.</td></tr>';
      } else {
        repRowsHtml = filteredBills.map((b) => {
          const st = studentById[b.student_id] || {};
          const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
const rawDt = b.paid_at || b.payment_date || b.created_at || b.due_date || b.billing_month || '';
        const dtStr = /^\d{4}-\d{2}-\d{2}/.test(String(rawDt))
          ? String(rawDt).slice(0, 10).split('-').reverse().join('-')
          : String(rawDt);
        return '<tr><td>' + b.bill_no + ' (' + dtStr + ')</td><td><strong>' + (st.full_name || '-') + '</strong> [' + fn + '] — ' + b.class_name + ' ' + b.section_name + '</td>' +            '<td>Paid: ' + pkr(b.paid_amount) + ' / Net: ' + pkr(b.net_payable) + '</td><td>Bal: <strong>' + pkr(b.balance_amount) + '</strong> (' + b.status + ')</td></tr>';
        }).join('') || '<tr><td colspan="4">No records match current filter.</td></tr>';
      }

      tabHtml =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' +
          reportList.map((rp) => {
            const act = appState.feeReportKey === rp.k;
            return '<button type="button" class="fee-rep-btn" data-repkey="' + rp.k + '" style="padding:6px 10px;border-radius:6px;border:1px solid ' + (act ? '#0f172a' : '#cbd5e1') + ';background:' + (act ? '#0f172a' : '#f8fafc') + ';color:' + (act ? '#fff' : '#0f172a') + ';font-size:11px;font-weight:700;cursor:pointer;">' + rp.l + '</button>';
          }).join('') +
        '</div>' +
        '<div class="no-print" style="display:flex;gap:8px;margin-bottom:12px;">' +
          '<button type="button" id="feeRepPrintBtn" style="background:#1d4ed8;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print / Save PDF</button>' +
          '<button type="button" id="feeRepCsvBtn" style="background:#059669;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Export Excel (CSV)</button>' +
        '</div>' +
        '<div id="feePrintableArea">' +
          '<h4 style="margin:0 0 8px 0;">The Learning Zone School — ' + (reportList.find((x) => x.k === appState.feeReportKey)?.l || 'Fee Report') + '</h4>' +
          '<table><thead><tr><th>Reference</th><th>Student / Details</th><th>Amounts</th><th>Balance / Status</th></tr></thead><tbody>' + repRowsHtml + '</tbody></table>' +
        '</div>';
    }

    if (appState.feeTab === 'refunds') {
      tabHtml =
        '<form id="refundForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:16px;">' +
          '<div style="grid-column:1/-1;"><h4 style="margin:0;">Receipt Cancellation & Controlled Refund Reversal (No Hard Delete)</h4></div>' +
          '<label style="font-size:12px;">Action Mode<select name="mode" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="cancel_receipt">Cancel Entire Receipt</option><option value="refund_payment">Partial / Full Refund</option></select></label>' +
          '<label style="font-size:12px;">Payment Receipt *<select name="payment_id" required style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">Select Receipt</option>' + payments.map((p) => '<option value="' + p.id + '">' + p.receipt_no + ' — ' + pkr(p.amount_received) + ' (' + p.status + ')</option>').join('') + '</select></label>' +
          '<label style="font-size:12px;">Refund Amount (If Refund Mode)<input type="number" step="0.01" name="refund_amount" placeholder="Optional" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Approved By *<input name="approved_by" required placeholder="Principal / Admin Name *" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="grid-column:1/-1;font-size:12px;">Reason for Cancellation / Refund *<input name="reason" required placeholder="Enter audit reason *" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<div style="grid-column:1/-1;"><button type="submit" style="background:#dc2626;color:#fff;border:none;padding:9px 18px;border-radius:7px;font-weight:700;cursor:pointer;">Execute Reversal & Update Ledger</button></div>' +
        '</form>' +
        '<h4>Refund & Reversal Audit Log (' + refunds.length + ')</h4>' +
        '<table><thead><tr><th>Refund No</th><th>Student</th><th>Amount</th><th>Approved By</th><th>Reason</th></tr></thead><tbody>' +
          (refunds.map((r) => '<tr><td><strong>' + r.refund_no + '</strong></td><td>' + (studentById[r.student_id]?.full_name || '-') + '</td><td><strong>' + pkr(r.refund_amount) + '</strong></td><td>' + r.approved_by + '</td><td>' + r.reason + '</td></tr>').join('') || '<tr><td colspan="5">No refunds/reversals recorded yet.</td></tr>') +
        '</tbody></table>';
    }

    container.innerHTML =
      '<div class="card">' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">' +
          '<div><h2 style="margin:0;">4. Fee Management Module</h2><small style="color:#475569;">The Learning Zone School — Adda 143 Murad, Hasilpur</small></div>' +
          '<label style="font-size:12px;font-weight:700;">Role: <select id="feeRoleSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' +
            FEE_ROLES.map((r) => '<option value="' + r + '"' + (appState.feeRole === r ? ' selected' : '') + '>' + r + '</option>').join('') +
          '</select></label>' +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;padding-bottom:10px;border-bottom:1px solid #e2e8f0;margin-bottom:12px;">' +
          feeTabs.map((t) => {
            const act = appState.feeTab === t.id;
            return '<button type="button" class="fee-tab-btn" data-feetab="' + t.id + '" style="padding:7px 10px;border-radius:7px;border:1px solid ' + (act ? '#1d4ed8' : '#cbd5e1') + ';background:' + (act ? '#1d4ed8' : '#f8fafc') + ';color:' + (act ? '#fff' : '#0f172a') + ';font-weight:600;font-size:12px;cursor:pointer;">' + t.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;background:#f8fafc;padding:9px;border-radius:8px;">' +
          '<input id="feeGlobalSearch" value="' + String(appState.feeSearch || '').replace(/"/g, '&quot;') + '" placeholder="Search Student, ID, Father, FN, Mobile, Bill, Receipt..." style="flex:1;min-width:210px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input type="month" id="feeMonthFilter" value="' + appState.feeMonthFilter + '" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<select id="feeClassFilter" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Classes</option>' + classNames.map((c) => '<option value="' + c + '"' + (appState.feeClassFilter === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
          '<select id="feeSectionFilter" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Sections</option>' + sectionNames.map((s) => '<option value="' + s + '"' + (appState.feeSectionFilter === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
          '<select id="feeStatusFilter" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Status</option><option value="Paid">Paid</option><option value="Partially Paid">Partially Paid</option><option value="Unpaid">Unpaid</option><option value="Overdue">Overdue</option><option value="Advance">Advance</option></select>' +
        '</div>' +
        '<div id="feeActionMsg" class="no-print" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#1d4ed8;"></div>' +
        tabHtml +
      '</div>';

    const rerenderFee = () => window.renderSchoolModule('fee_collection', container, appState);
    const feeMsg = document.getElementById('feeActionMsg');

    const postFee = async (endpoint, payload) => {
      if (feeMsg) { feeMsg.style.color = '#334155'; feeMsg.textContent = 'Saving...'; }
      const r = await fetch('/api/fee/' + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        if (feeMsg) { feeMsg.style.color = '#dc2626'; feeMsg.textContent = 'Error: ' + (j.error || 'Operation failed'); }
        return null;
      }
      if (feeMsg) { feeMsg.style.color = '#059669'; feeMsg.textContent = j.duplicate_prevented ? 'Duplicate payment prevented safely.' : 'Saved successfully!'; }
      await rerenderFee();
      return j;
    };

    document.getElementById('feeRoleSel')?.addEventListener('change', (e) => { appState.feeRole = e.target.value; rerenderFee(); });
    container.querySelectorAll('.fee-tab-btn').forEach((b) => b.addEventListener('click', () => { appState.feeTab = b.getAttribute('data-feetab'); rerenderFee(); }));
    document.getElementById('feeGlobalSearch')?.addEventListener('change', (e) => { appState.feeSearch = e.target.value; rerenderFee(); });
    document.getElementById('feeMonthFilter')?.addEventListener('change', (e) => { appState.feeMonthFilter = e.target.value; rerenderFee(); });
    document.getElementById('feeClassFilter')?.addEventListener('change', (e) => { appState.feeClassFilter = e.target.value; rerenderFee(); });
    document.getElementById('feeSectionFilter')?.addEventListener('change', (e) => { appState.feeSectionFilter = e.target.value; rerenderFee(); });
    const stFiltEl = document.getElementById('feeStatusFilter');
    if (stFiltEl) { stFiltEl.value = appState.feeStatusFilter; stFiltEl.addEventListener('change', (e) => { appState.feeStatusFilter = e.target.value; rerenderFee(); }); }

    document.getElementById('feeHeadForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await postFee('save_fee_head', { ...Object.fromEntries(fd.entries()), is_active: Boolean(fd.get('is_active')) });
    });
    container.querySelectorAll('.fee-toggle-head').forEach((b) => b.addEventListener('click', async () => {
      await postFee('toggle_fee_head', { id: b.getAttribute('data-id'), is_active: b.getAttribute('data-next') === 'true' });
    }));
    document.getElementById('feeStructForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await postFee('save_fee_structure', Object.fromEntries(new FormData(e.target).entries()));
    });
document.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('.fee-edit-struct-btn');
  if (editBtn) {
    const id = editBtn.dataset.id;
    const newAmount = prompt('Enter new Amount (PKR):', editBtn.dataset.amount);
    if (newAmount === null || Number.isNaN(Number(newAmount)) || Number(newAmount) < 0) return;
    await postFee('update_fee_structure', {
      id,
      amount: Number(newAmount),
      frequency: editBtn.dataset.frequency,
      effective_date: editBtn.dataset.date
    });
  }

  const delBtn = e.target.closest('.fee-del-struct-btn');
  if (delBtn) {
    if (!confirm('Delete this class fee structure?')) return;
    await postFee('delete_fee_structure', { id: delBtn.dataset.id });
  }
});
    document.getElementById('genBillsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      obj.carry_forward_arrears = Boolean(fd.get('carry_forward_arrears'));
      obj.include_inactive = Boolean(fd.get('include_inactive'));
      const resGen = await postFee('generate_monthly_bills', obj);
      if (resGen && feeMsg) {
        feeMsg.textContent = 'Generated ' + resGen.created_count + ' bill(s), skipped ' + resGen.skipped_count + ' duplicate(s).';
      }
    });

    document.getElementById('feeStSelect')?.addEventListener('change', (e) => { appState.feeSelectedStudentId = e.target.value; rerenderFee(); });
    document.getElementById('feeFamSelect')?.addEventListener('change', (e) => { appState.feeSelectedFamilyId = e.target.value; rerenderFee(); });

    document.getElementById('siblingPaymentForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sibInputs = Array.from(e.target.querySelectorAll('[data-sib-student]'));
      const allocs = sibInputs
        .map((inp) => ({ student_id: inp.getAttribute('data-sib-student'), allocated_amount: Number(inp.value || 0), allocation_type: 'bill_payment' }))
        .filter((x) => x.allocated_amount > 0);
      const totalAmt = allocs.reduce((s, x) => s + x.allocated_amount, 0);
      if (totalAmt <= 0) { alert('Enter amount for at least one sibling.'); return; }
      await postFee('collect_payment', {
        idempotency_key: 'sib-' + appState.feeSelectedFamilyId + '-' + fd.get('payment_date') + '-' + totalAmt + '-' + Date.now(),
        family_id: appState.feeSelectedFamilyId,
        payment_date: fd.get('payment_date'),
        amount_received: totalAmt,
        payment_method: fd.get('payment_method'),
        transaction_ref: fd.get('transaction_ref'),
        remarks: fd.get('remarks'),
        allocations: allocs
      });
    });

    document.getElementById('payStSelect')?.addEventListener('change', (e) => { appState.feeSelectedStudentId = e.target.value; rerenderFee(); });
    let collectingLock = false;
    document.getElementById('collectFeeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (collectingLock) return;
      collectingLock = true;
      const btn = document.getElementById('submitCollectBtn');
      if (btn) btn.disabled = true;
      try {
        const fd = new FormData(e.target);
        const obj = Object.fromEntries(fd.entries());
        obj.family_id = studentById[obj.student_id]?.family_id || null;
        obj.idempotency_key = 'pay-' + obj.student_id + '-' + obj.payment_date + '-' + obj.amount_received + '-' + (obj.bill_id || 'auto') + '-' + Math.floor(Date.now() / 5000);
        await postFee('collect_payment', obj);
      } finally {
        collectingLock = false;
        if (btn) btn.disabled = false;
      }
    });

    container.querySelectorAll('.open-rec-print').forEach((b) => b.addEventListener('click', () => {
      appState.feeTab = 'challan_receipt';
      appState.feeDocMode = 'receipt';
      rerenderFee();
    }));

    document.getElementById('discountForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await postFee('save_discount', Object.fromEntries(new FormData(e.target).entries()));
    });
    document.getElementById('adjustmentForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await postFee('save_adjustment', Object.fromEntries(new FormData(e.target).entries()));
    });

    document.getElementById('docStSelect')?.addEventListener('change', (e) => { appState.feeSelectedStudentId = e.target.value; rerenderFee(); });
    document.getElementById('modeChallanBtn')?.addEventListener('click', () => { appState.feeDocMode = 'challan'; rerenderFee(); });
    document.getElementById('modeReceiptBtn')?.addEventListener('click', () => { appState.feeDocMode = 'receipt'; rerenderFee(); });
    document.getElementById('paperToggleBtn')?.addEventListener('click', () => { appState.feePrintPaper = appState.feePrintPaper === 'A4' ? 'HALF' : 'A4'; rerenderFee(); });
    document.getElementById('feePrintNowBtn')?.addEventListener('click', () => window.print());

    document.getElementById('lateFeeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await postFee('apply_late_fee', Object.fromEntries(new FormData(e.target).entries()));
    });
    container.querySelectorAll('.waive-late-btn').forEach((b) => b.addEventListener('click', async () => {
      await postFee('waive_late_fee', { bill_id: b.getAttribute('data-billid'), reason: 'Approved late fee waiver', approved_by: appState.feeRole });
    }));

    document.getElementById('notifStSelect')?.addEventListener('change', (e) => { appState.feeSelectedStudentId = e.target.value; rerenderFee(); });
    document.getElementById('notifForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = Object.fromEntries(fd.entries());
      obj.family_id = studentById[obj.student_id]?.family_id || null;
      await postFee('send_notification', obj);
    });

    container.querySelectorAll('.fee-rep-btn').forEach((b) => b.addEventListener('click', () => { appState.feeReportKey = b.getAttribute('data-repkey'); rerenderFee(); }));
 document.getElementById('feeRepPrintBtn')?.addEventListener('click', () => {
  const area = document.getElementById('feePrintableArea');
  if (!area) return window.print();
  const win = window.open('', '_blank', 'width=950,height=700');
  if (!win) return window.print();
  win.document.write('<!DOCTYPE html><html><head><title>Fee Report</title><style>body{font-family:Arial,sans-serif;padding:20px;color:#0f172a}h4{margin:0 0 12px 0;font-size:16px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left;font-size:12px}th{background:#f1f5f9}.no-print,button{display:none!important}</style></head><body>' + area.innerHTML + '<script>window.onload=function(){setTimeout(function(){window.print()},150)};<\/script></body></html>');
  win.document.close();
});
    document.getElementById('feeRepCsvBtn')?.addEventListener('click', () => {
      const lines = ['Bill No,Month,Student,Class,Gross,Discount,Prev Due,Net,Paid,Balance,Status'];
      filteredBills.forEach((b) => {
        const st = studentById[b.student_id] || {};
        lines.push([b.bill_no, b.billing_month, st.full_name || '', (b.class_name || '') + ' ' + (b.section_name || ''), b.gross_amount, b.discount_amount, b.previous_arrears, b.net_payable, b.paid_amount, b.balance_amount, b.status].map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(','));
      });
      const blob = new Blob([lines.join(String.fromCharCode(10))], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fee-report.csv';
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('refundForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await postFee('cancel_or_refund', Object.fromEntries(new FormData(e.target).entries()));
    });

    return;
  }
  const title = moduleTitles[key] || key.toUpperCase();
  container.innerHTML =
    '<div class="card">' +
    '<h3>' + title + '</h3>' +
    '<p>Module ready — hum iske forms aur Supabase save/CRUD actions step by step add karenge.</p>' +
    '</div>';
};
`;

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(MODULE_RENDERER_JS);
});

// ============================================================================
// ADMISSION MANAGEMENT MODULE BACKEND API (/api/admission/:action)
// ============================================================================
const ADMISSION_ROLES = new Set([
  'Admin',
  'Principal',
  'Admission Officer',
  'Accountant',
  'Teacher'
]);

const ROLE_PERMISSIONS = {
  Admin: ['view', 'create_family', 'create_app', 'update_status', 'assess', 'fee', 'docs', 'confirm', 'session'],
  Principal: ['view', 'update_status', 'assess', 'confirm', 'session'],
  'Admission Officer': ['view', 'create_family', 'create_app', 'update_status', 'docs'],
  Accountant: ['view', 'fee'],
  Teacher: ['view', 'assess']
};

function hasAdmissionPerm(role, perm) {
  const r = ADMISSION_ROLES.has(role) ? role : 'Admin';
  const list = ROLE_PERMISSIONS[r] || [];
  return list.includes(perm);
}

async function writeAdmissionAudit({ actorName, actorRole, actionType, entityName, entityId, details }) {
  if (!supabase) return;
  try {
    await supabase.from('activity_logs').insert({
      actor_name: actorName || actorRole || 'Admin',
      actor_role: actorRole || 'Admin',
      action_type: actionType,
      entity_name: entityName,
      entity_id: String(entityId || ''),
      details: String(details || '')
    });
  } catch (_) {}
}

const normalizePkWhatsApp = (raw) => {
  const cleaned = String(raw || '').trim().replace(/[\s()\-]/g, '');
  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (/^03\d{9}$/.test(digits)) {
    digits = '92' + digits.slice(1);
  }
  return { valid: /^923\d{9}$/.test(digits), value: digits };
};

app.all('/api/admission/:action', async (req, res) => {
  const action = String(req.params.action || '').trim();
  const actorRole = String(req.headers['x-user-role'] || req.body?.actor_role || req.query?.role || 'Admin').trim();
  const actorName = String(req.headers['x-user-name'] || req.body?.actor_name || actorRole).trim();

  if (!supabase) {
    return res.status(500).json({ ok: false, error: 'Supabase is not configured in environment.' });
  }

  try {
    if (action === 'overview' && req.method === 'GET') {
      const [
        sessionsRes,
        seatsRes,
        familiesRes,
        studentsRes,
        parentageRes,
        appsRes,
        testsRes,
        interviewsRes,
        docsRes,
        feesRes,
        paymentsRes,
        historyRes,
        enrollmentsRes
      ] = await Promise.all([
        supabase.from('academic_sessions').select('*').order('opening_date', { ascending: false }),
        supabase.from('class_seat_capacity').select('*').order('class_name', { ascending: true }),
        supabase.from('families').select('*').eq('is_deleted', false).order('family_number', { ascending: true }),
        supabase.from('students').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
        supabase.from('student_parentage').select('*'),
        supabase.from('admission_applications').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
        supabase.from('admission_tests').select('*'),
        supabase.from('admission_interviews').select('*'),
        supabase.from('admission_documents').select('*'),
        supabase.from('admission_fee_records').select('*').order('created_at', { ascending: false }),
        supabase.from('admission_fee_payments').select('*').order('created_at', { ascending: false }),
        supabase.from('admission_status_history').select('*').order('changed_at', { ascending: false }).limit(50),
        supabase.from('student_enrollments').select('*')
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
        feeRecords: feesRes.data || [],
        feePayments: paymentsRes.data || [],
        statusHistory: historyRes.data || [],
        enrollments: enrollmentsRes.data || []
      });
    }

    if (action === 'create_session' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'session')) {
        return res.status(403).json({ ok: false, error: 'Permission denied for session management.' });
      }
      const { session_code, title, opening_date, closing_date, status, is_current } = req.body || {};
      if (!session_code || !title || !opening_date || !closing_date) {
        return res.status(400).json({ ok: false, error: 'Session code, title, opening date, and closing date are required.' });
      }
      if (is_current) {
        await supabase.from('academic_sessions').update({ is_current: false }).neq('session_code', '');
      }
      const { data, error } = await supabase
        .from('academic_sessions')
        .upsert(
          {
            session_code: String(session_code).trim(),
            title: String(title).trim(),
            opening_date,
            closing_date,
            status: status || 'Open',
            is_current: Boolean(is_current),
            updated_at: new Date().toISOString()
          },
          { onConflict: 'session_code' }
        )
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeAdmissionAudit({ actorName, actorRole, actionType: 'UPSERT_SESSION', entityName: 'academic_sessions', entityId: data.id, details: data.session_code });
      return res.json({ ok: true, session: data });
    }

    if (action === 'save_seat_capacity' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'session')) {
        return res.status(403).json({ ok: false, error: 'Permission denied for seat capacity.' });
      }
      const { session_id, class_name, section_name, total_seats, reserved_seats } = req.body || {};
      if (!session_id || !class_name || !section_name) {
        return res.status(400).json({ ok: false, error: 'Session, class, and section are required.' });
      }
      const { data, error } = await supabase
        .from('class_seat_capacity')
        .upsert(
          {
            session_id,
            class_name: String(class_name).trim(),
            section_name: String(section_name).trim(),
            total_seats: Math.max(0, Number(total_seats || 35)),
            reserved_seats: Math.max(0, Number(reserved_seats || 0))
          },
          { onConflict: 'session_id,class_name,section_name' }
        )
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, seat: data });
    }

    if (action === 'save_family' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'create_family')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to manage families.' });
      }
      const b = req.body || {};
      if (!b.household_head_name || !b.primary_contact || !b.whatsapp_number || !b.household_address) {
        return res.status(400).json({ ok: false, error: 'Household head, primary contact, WhatsApp, and address are required.' });
      }
      const famWa = normalizePkWhatsApp(b.whatsapp_number);
      if (!famWa.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.' });
      }
      b.whatsapp_number = famWa.value;

      let result;
      if (b.id) {
        result = await supabase
          .from('families')
          .update({
            household_head_name: String(b.household_head_name).trim(),
            primary_contact: String(b.primary_contact).trim(),
            secondary_contact: String(b.secondary_contact || '').trim() || null,
            whatsapp_number: String(b.whatsapp_number).trim(),
            household_address: String(b.household_address).trim(),
            city: String(b.city || 'Hasilpur').trim(),
            guardian_default_name: String(b.guardian_default_name || '').trim() || null,
            guardian_default_relation: String(b.guardian_default_relation || '').trim() || null,
            guardian_default_cnic: String(b.guardian_default_cnic || '').trim() || null,
            remarks: String(b.remarks || '').trim() || null,
            updated_at: new Date().toISOString()
          })
          .eq('id', b.id)
          .select()
          .single();
      } else {
        result = await supabase
          .from('families')
          .insert({
            household_head_name: String(b.household_head_name).trim(),
            primary_contact: String(b.primary_contact).trim(),
            secondary_contact: String(b.secondary_contact || '').trim() || null,
            whatsapp_number: String(b.whatsapp_number).trim(),
            household_address: String(b.household_address).trim(),
            city: String(b.city || 'Hasilpur').trim(),
            guardian_default_name: String(b.guardian_default_name || '').trim() || null,
            guardian_default_relation: String(b.guardian_default_relation || '').trim() || null,
            guardian_default_cnic: String(b.guardian_default_cnic || '').trim() || null,
            remarks: String(b.remarks || '').trim() || null
          })
          .select()
          .single();
      }
      if (result.error) return res.status(400).json({ ok: false, error: result.error.message });
      await writeAdmissionAudit({ actorName, actorRole, actionType: b.id ? 'UPDATE_FAMILY' : 'CREATE_FAMILY', entityName: 'families', entityId: result.data.id, details: result.data.family_number });
      return res.json({ ok: true, family: result.data });
    }

    if (action === 'submit_application' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'create_app')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to submit admission applications.' });
      }
      const b = req.body || {};
      if (!b.session_id || !b.student_full_name || !b.gender || !b.dob || !b.father_name || !b.father_cnic || !b.father_mobile || !b.mother_name || !b.applying_class || !b.applying_section) {
        return res.status(400).json({ ok: false, error: 'Please complete required student, parentage, and class fields.' });
      }

      const mobCheck = normalizePkWhatsApp(b.father_mobile);
      if (!mobCheck.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid Father Mobile / WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.' });
      }
      b.father_mobile = mobCheck.value;

      if (b.father_whatsapp) {
        const fWaCheck = normalizePkWhatsApp(b.father_whatsapp);
        if (!fWaCheck.valid) {
          return res.status(400).json({ ok: false, error: 'Invalid Father WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.' });
        }
        b.father_whatsapp = fWaCheck.value;
      }

      if (b.whatsapp_number) {
        const appWa = normalizePkWhatsApp(b.whatsapp_number);
        if (!appWa.valid) {
          return res.status(400).json({ ok: false, error: 'Invalid WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.' });
        }
        b.whatsapp_number = appWa.value;
      }

      const cleanBForm = String(b.b_form_number || '').trim() || null;

      if (cleanBForm) {
        const { data: dupApp } = await supabase
          .from('admission_applications')
          .select('id, application_no, student_full_name, status')
          .eq('session_id', b.session_id)
          .eq('b_form_number', cleanBForm)
          .eq('is_deleted', false)
          .maybeSingle();
        if (dupApp) {
          return res.status(409).json({
            ok: false,
            error: `Duplicate B-Form ${cleanBForm} found in this session under Application ${dupApp.application_no} (${dupApp.student_full_name}).`
          });
        }
      }

      let familyId = b.family_id || null;
      if (!familyId && b.family_number) {
        const { data: existingFam } = await supabase
          .from('families')
          .select('id')
          .eq('family_number', String(b.family_number).trim())
          .maybeSingle();
        if (existingFam) familyId = existingFam.id;
      }

      if (!familyId) {
        const { data: newFam, error: famErr } = await supabase
          .from('families')
          .insert({
            household_head_name: String(b.household_head_name || b.father_name).trim(),
            primary_contact: String(b.primary_contact || b.father_mobile).trim(),
            secondary_contact: String(b.secondary_contact || b.mother_mobile || '').trim() || null,
            whatsapp_number: String(b.whatsapp_number || b.father_whatsapp || b.father_mobile).trim(),
            household_address: String(b.present_address || 'Adda 143 Murad, Hasilpur').trim(),
            guardian_default_name: String(b.guardian_name || b.father_name).trim(),
            guardian_default_relation: String(b.guardian_relation || 'Father').trim(),
            guardian_default_cnic: String(b.guardian_cnic || b.father_cnic).trim(),
            remarks: String(b.family_remarks || '').trim() || null
          })
          .select()
          .single();
        if (famErr) return res.status(400).json({ ok: false, error: 'Family error: ' + famErr.message });
        familyId = newFam.id;
      }

      let existingStudentId = null;
      let isReadmission = false;
      if (cleanBForm) {
        const { data: existingSt } = await supabase
          .from('students')
          .select('id, student_code, status')
          .eq('b_form_number', cleanBForm)
          .eq('is_deleted', false)
          .maybeSingle();
        if (existingSt) {
          if (existingSt.status === 'Active') {
            return res.status(409).json({
              ok: false,
              error: `Student with B-Form ${cleanBForm} is already Active (${existingSt.student_code}).`
            });
          }
          existingStudentId = existingSt.id;
          isReadmission = true;
        }
      }

      const testReq = Boolean(b.test_required);
      const initialStatus = b.status || (testReq ? 'Admission Test Pending' : 'Application Submitted');

      const { data: appRow, error: appErr } = await supabase
        .from('admission_applications')
        .insert({
          session_id: b.session_id,
          family_id: familyId,
          student_id: existingStudentId,
          application_date: b.application_date || new Date().toISOString().slice(0, 10),
          student_full_name: String(b.student_full_name).trim(),
          student_urdu_name: String(b.student_urdu_name || '').trim() || null,
          gender: b.gender,
          dob: b.dob,
          b_form_number: cleanBForm,
          birth_certificate_no: String(b.birth_certificate_no || '').trim() || null,
          religion: String(b.religion || 'Islam').trim(),
          blood_group: String(b.blood_group || '').trim() || null,
          photo_url: String(b.photo_url || '').trim() || null,
          present_address: String(b.present_address || 'Adda 143 Murad, Hasilpur').trim(),
          permanent_address: String(b.permanent_address || b.present_address || 'Adda 143 Murad, Hasilpur').trim(),
          father_name: String(b.father_name).trim(),
          father_cnic: String(b.father_cnic).trim(),
          father_mobile: String(b.father_mobile).trim(),
          father_whatsapp: String(b.father_whatsapp || b.father_mobile).trim(),
          father_occupation: String(b.father_occupation || '').trim() || null,
          father_email: String(b.father_email || '').trim() || null,
          mother_name: String(b.mother_name).trim(),
          mother_cnic: String(b.mother_cnic || '').trim() || null,
          mother_mobile: String(b.mother_mobile || '').trim() || null,
          mother_occupation: String(b.mother_occupation || '').trim() || null,
          guardian_name: String(b.guardian_name || '').trim() || null,
          guardian_relation: String(b.guardian_relation || '').trim() || null,
          guardian_cnic: String(b.guardian_cnic || '').trim() || null,
          guardian_mobile: String(b.guardian_mobile || '').trim() || null,
          emergency_contact_name: String(b.emergency_contact_name || b.father_name).trim(),
          emergency_relation: String(b.emergency_relation || 'Father').trim(),
          emergency_phone: String(b.emergency_phone || b.father_mobile).trim(),
          emergency_alt_phone: String(b.emergency_alt_phone || '').trim() || null,
          previous_school_name: String(b.previous_school_name || '').trim() || null,
          previous_school_address: String(b.previous_school_address || '').trim() || null,
          previous_class: String(b.previous_class || '').trim() || null,
          previous_board: String(b.previous_board || '').trim() || null,
          previous_marks: String(b.previous_marks || '').trim() || null,
          previous_result: String(b.previous_result || '').trim() || null,
          applying_class: String(b.applying_class).trim(),
          applying_section: String(b.applying_section).trim(),
          test_required: testReq,
          status: initialStatus,
          is_readmission: isReadmission
        })
        .select()
        .single();

      if (appErr) return res.status(400).json({ ok: false, error: appErr.message });

      await supabase.from('admission_status_history').insert({
        application_id: appRow.id,
        old_status: null,
        new_status: initialStatus,
        changed_by: actorName,
        role_name: actorRole,
        remarks: isReadmission ? 'Readmission application submitted' : 'New admission application submitted'
      });

      const defaultDocs = [
        'Student Photograph',
        'B-Form Copy',
        'Father CNIC Copy',
        'Mother CNIC Copy',
        'Birth Certificate',
        'Previous Result Card',
        'School Leaving Certificate'
      ].map((docType) => ({
        application_id: appRow.id,
        document_type: docType,
        is_mandatory: ['Student Photograph', 'B-Form Copy', 'Father CNIC Copy'].includes(docType),
        verification_status: docType === 'Student Photograph' && appRow.photo_url ? 'Verified' : 'Pending'
      }));
      await supabase.from('admission_documents').upsert(defaultDocs, { onConflict: 'application_id,document_type' });

      await writeAdmissionAudit({ actorName, actorRole, actionType: 'SUBMIT_APPLICATION', entityName: 'admission_applications', entityId: appRow.id, details: `${appRow.application_no} - ${appRow.student_full_name}` });
      return res.json({ ok: true, application: appRow });
    }

    if (action === 'update_status' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'update_status')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to update application status.' });
      }
      const { application_id, status, principal_remarks, rejection_reason } = req.body || {};
      const { data: currentApp, error: fetchErr } = await supabase
        .from('admission_applications')
        .select('*')
        .eq('id', application_id)
        .single();
      if (fetchErr || !currentApp) return res.status(404).json({ ok: false, error: 'Application not found.' });

      const patch = {
        status,
        principal_remarks: principal_remarks !== undefined ? principal_remarks : currentApp.principal_remarks,
        rejection_reason: status === 'Rejected' ? (rejection_reason || 'Not meeting admission criteria') : currentApp.rejection_reason,
        approval_date: status === 'Approved' ? new Date().toISOString() : currentApp.approval_date,
        updated_at: new Date().toISOString()
      };

      const { data: updated, error: updErr } = await supabase
        .from('admission_applications')
        .update(patch)
        .eq('id', application_id)
        .select()
        .single();
      if (updErr) return res.status(400).json({ ok: false, error: updErr.message });

      await supabase.from('admission_status_history').insert({
        application_id,
        old_status: currentApp.status,
        new_status: status,
        changed_by: actorName,
        role_name: actorRole,
        remarks: principal_remarks || rejection_reason || `Status changed to ${status}`
      });

      await writeAdmissionAudit({ actorName, actorRole, actionType: 'STATUS_CHANGE', entityName: 'admission_applications', entityId: application_id, details: `${currentApp.status} -> ${status}` });
      return res.json({ ok: true, application: updated });
    }

    if (action === 'save_assessment' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'assess')) {
        return res.status(403).json({ ok: false, error: 'Permission denied for test/interview assessment.' });
      }
      const b = req.body || {};
      if (!b.application_id) return res.status(400).json({ ok: false, error: 'Application ID is required.' });

      const totalMarks = Math.max(1, Number(b.total_marks || 100));
      const obtainedMarks = Math.max(0, Number(b.obtained_marks || 0));
      const pct = (obtainedMarks / totalMarks) * 100;
      const computedResult = b.result_status || (pct >= 40 ? 'Passed' : 'Failed');

      const { data: testRow, error: testErr } = await supabase
        .from('admission_tests')
        .upsert(
          {
            application_id: b.application_id,
            subjects: String(b.subjects || 'English, Mathematics, Urdu').trim(),
            total_marks: totalMarks,
            obtained_marks: obtainedMarks,
            test_date: b.test_date || new Date().toISOString().slice(0, 10),
            examiner_name: String(b.examiner_name || actorName).trim(),
            result_status: computedResult,
            remarks: String(b.test_remarks || '').trim() || null
          },
          { onConflict: 'application_id' }
        )
        .select()
        .single();
      if (testErr) return res.status(400).json({ ok: false, error: testErr.message });

      const { data: intRow, error: intErr } = await supabase
        .from('admission_interviews')
        .upsert(
          {
            application_id: b.application_id,
            interview_date: new Date().toISOString(),
            interviewer_name: String(b.interviewer_name || 'Ms. Uzma Amin').trim(),
            interview_remarks: String(b.interview_remarks || '').trim() || null,
            final_assessment: b.final_assessment || 'Recommended',
            principal_approved: Boolean(b.principal_approved)
          },
          { onConflict: 'application_id' }
        )
        .select()
        .single();
      if (intErr) return res.status(400).json({ ok: false, error: intErr.message });

      return res.json({ ok: true, test: testRow, interview: intRow });
    }

    if (action === 'save_fee_record' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'fee')) {
        return res.status(403).json({ ok: false, error: 'Permission denied for admission fee records.' });
      }
      const b = req.body || {};
      if (!b.application_id || !b.family_id) {
        return res.status(400).json({ ok: false, error: 'Application and Family IDs are required.' });
      }

      const admissionFee = Math.max(0, Number(b.admission_fee || 0));
      const registrationFee = Math.max(0, Number(b.registration_fee || 0));
      const annualCharges = Math.max(0, Number(b.annual_charges || 0));
      const securityFee = Math.max(0, Number(b.security_fee || 0));
      const otherCharges = Math.max(0, Number(b.other_charges || 0));
      const monthlyTuition = Math.max(0, Number(b.monthly_tuition_fee || 0));

      const familyDiscount = Math.max(0, Number(b.family_discount || 0));
      const siblingDiscount = Math.max(0, Number(b.sibling_discount || 0));
      const specialDiscount = Math.max(0, Number(b.special_discount || 0));
      const scholarshipAmount = Math.max(0, Number(b.scholarship_amount || 0));

      const grossTotal = admissionFee + registrationFee + annualCharges + securityFee + otherCharges + monthlyTuition;
      const totalDiscounts = familyDiscount + siblingDiscount + specialDiscount + scholarshipAmount;
      const netPayable = Math.max(0, grossTotal - totalDiscounts);

      const { data: existingFee } = await supabase
        .from('admission_fee_records')
        .select('*')
        .eq('application_id', b.application_id)
        .maybeSingle();

      const currentPaid = Number(existingFee?.amount_paid || 0);
      const remaining = Math.max(0, netPayable - currentPaid);
      const feeStatus = remaining === 0 && netPayable > 0 ? 'Paid' : currentPaid > 0 ? 'Partial' : 'Unpaid';

      const { data: feeRow, error: feeErr } = await supabase
        .from('admission_fee_records')
        .upsert(
          {
            application_id: b.application_id,
            student_id: b.student_id || existingFee?.student_id || null,
            family_id: b.family_id,
            admission_fee: admissionFee,
            registration_fee: registrationFee,
            annual_charges: annualCharges,
            security_fee: securityFee,
            other_charges: otherCharges,
            monthly_tuition_fee: monthlyTuition,
            family_discount: familyDiscount,
            sibling_discount: siblingDiscount,
            special_discount: specialDiscount,
            scholarship_amount: scholarshipAmount,
            net_payable: netPayable,
            amount_paid: currentPaid,
            remaining_balance: remaining,
            fee_status: feeStatus,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'application_id' }
        )
        .select()
        .single();
      if (feeErr) return res.status(400).json({ ok: false, error: feeErr.message });
      return res.json({ ok: true, feeRecord: feeRow });
    }

    if (action === 'record_fee_payment' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'fee')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to record fee payments.' });
      }
      const b = req.body || {};
      const payAmt = Number(b.amount || 0);
      if (!b.fee_record_id || payAmt <= 0) {
        return res.status(400).json({ ok: false, error: 'Fee record and positive payment amount are required.' });
      }

      const { data: feeRec, error: getErr } = await supabase
        .from('admission_fee_records')
        .select('*')
        .eq('id', b.fee_record_id)
        .single();
      if (getErr || !feeRec) return res.status(404).json({ ok: false, error: 'Admission fee record not found.' });

      const { data: paymentRow, error: payErr } = await supabase
        .from('admission_fee_payments')
        .insert({
          fee_record_id: feeRec.id,
          student_id: feeRec.student_id || null,
          amount: payAmt,
          payment_method: b.payment_method || 'Cash',
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          received_by: actorName,
          remarks: String(b.remarks || '').trim() || null
        })
        .select()
        .single();
      if (payErr) return res.status(400).json({ ok: false, error: payErr.message });

      const newPaid = Number(feeRec.amount_paid || 0) + payAmt;
      const newRemaining = Math.max(0, Number(feeRec.net_payable || 0) - newPaid);
      const newStatus = newRemaining === 0 ? 'Paid' : 'Partial';

      const { data: updatedFee, error: updErr } = await supabase
        .from('admission_fee_records')
        .update({
          amount_paid: newPaid,
          remaining_balance: newRemaining,
          fee_status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', feeRec.id)
        .select()
        .single();
      if (updErr) return res.status(400).json({ ok: false, error: updErr.message });

      try {
        await supabase.from('fee_ledger').insert({
          student_id: feeRec.student_id || null,
          family_id: feeRec.family_id,
          receipt_no: paymentRow.receipt_no,
          total_amount: Number(feeRec.net_payable || 0),
          paid_amount: payAmt,
          payment_method: paymentRow.payment_method,
          payment_date: paymentRow.payment_date,
          status: newStatus
        });
      } catch (_) {}

      return res.json({ ok: true, payment: paymentRow, feeRecord: updatedFee });
    }

    if (action === 'update_document' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'docs')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to update documents.' });
      }
      const b = req.body || {};
      if (!b.application_id || !b.document_type) {
        return res.status(400).json({ ok: false, error: 'Application ID and document type are required.' });
      }
      const { data: docRow, error: docErr } = await supabase
        .from('admission_documents')
        .upsert(
          {
            application_id: b.application_id,
            document_type: b.document_type,
            file_name: String(b.file_name || '').trim() || null,
            file_url: String(b.file_url || '').trim() || null,
            is_mandatory: b.is_mandatory !== undefined ? Boolean(b.is_mandatory) : true,
            verification_status: b.verification_status || 'Verified',
            verified_by: actorName,
            verified_at: new Date().toISOString()
          },
          { onConflict: 'application_id,document_type' }
        )
        .select()
        .single();
      if (docErr) return res.status(400).json({ ok: false, error: docErr.message });
      return res.json({ ok: true, document: docRow });
    }

    if (action === 'confirm_admission' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'confirm')) {
        return res.status(403).json({ ok: false, error: 'Only Admin or Principal can confirm final admission.' });
      }
      const { application_id, class_name, section_name, roll_no } = req.body || {};
      const { data: appRow, error: appErr } = await supabase
        .from('admission_applications')
        .select('*')
        .eq('id', application_id)
        .single();
      if (appErr || !appRow) return res.status(404).json({ ok: false, error: 'Application not found.' });

      const targetClass = String(class_name || appRow.applying_class).trim();
      const targetSection = String(section_name || appRow.applying_section).trim();

      let studentRecord = null;
      if (appRow.student_id) {
        const { data: updSt, error: stUpdErr } = await supabase
          .from('students')
          .update({
            family_id: appRow.family_id,
            academic_session_id: appRow.session_id,
            full_name: appRow.student_full_name,
            urdu_name: appRow.student_urdu_name,
            gender: appRow.gender,
            dob: appRow.dob,
            b_form_number: appRow.b_form_number,
            birth_certificate_no: appRow.birth_certificate_no,
            religion: appRow.religion,
            blood_group: appRow.blood_group,
            photo_url: appRow.photo_url,
            present_address: appRow.present_address,
            permanent_address: appRow.permanent_address,
            class_name: targetClass,
            section_name: targetSection,
            roll_no: roll_no || null,
            status: 'Active',
            is_deleted: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', appRow.student_id)
          .select()
          .single();
        if (stUpdErr) return res.status(400).json({ ok: false, error: stUpdErr.message });
        studentRecord = updSt;
      } else {
        const { data: insSt, error: stInsErr } = await supabase
          .from('students')
          .insert({
            family_id: appRow.family_id,
            academic_session_id: appRow.session_id,
            full_name: appRow.student_full_name,
            urdu_name: appRow.student_urdu_name,
            gender: appRow.gender,
            dob: appRow.dob,
            b_form_number: appRow.b_form_number,
            birth_certificate_no: appRow.birth_certificate_no,
            religion: appRow.religion,
            blood_group: appRow.blood_group,
            photo_url: appRow.photo_url,
            present_address: appRow.present_address,
            permanent_address: appRow.permanent_address,
            class_name: targetClass,
            section_name: targetSection,
            roll_no: roll_no || null,
            status: 'Active',
            emergency_contact_name: appRow.emergency_contact_name,
            emergency_relation: appRow.emergency_relation,
            emergency_phone: appRow.emergency_phone,
            emergency_alt_phone: appRow.emergency_alt_phone
          })
          .select()
          .single();
        if (stInsErr) return res.status(400).json({ ok: false, error: stInsErr.message });
        studentRecord = insSt;
      }

      await supabase.from('student_parentage').upsert(
        {
          student_id: studentRecord.id,
          father_name: appRow.father_name,
          father_cnic: appRow.father_cnic,
          father_mobile: appRow.father_mobile,
          father_whatsapp: appRow.father_whatsapp || appRow.father_mobile,
          father_occupation: appRow.father_occupation,
          father_email: appRow.father_email,
          mother_name: appRow.mother_name,
          mother_cnic: appRow.mother_cnic,
          mother_mobile: appRow.mother_mobile,
          mother_occupation: appRow.mother_occupation,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'student_id' }
      );

      if (appRow.guardian_name) {
        await supabase.from('guardians').upsert(
          {
            student_id: studentRecord.id,
            guardian_name: appRow.guardian_name,
            relationship: appRow.guardian_relation || 'Guardian',
            guardian_cnic: appRow.guardian_cnic,
            guardian_mobile: appRow.guardian_mobile || appRow.father_mobile
          },
          { onConflict: 'student_id' }
        );
      }

      await supabase.from('student_enrollments').upsert(
        {
          student_id: studentRecord.id,
          session_id: appRow.session_id,
          class_name: targetClass,
          section_name: targetSection,
          enrollment_type: appRow.is_readmission ? 'Readmission' : 'New Admission',
          status: 'Active'
        },
        { onConflict: 'student_id,session_id' }
      );

      await supabase
        .from('admission_fee_records')
        .update({ student_id: studentRecord.id })
        .eq('application_id', appRow.id);

      await supabase
        .from('admission_documents')
        .update({ student_id: studentRecord.id })
        .eq('application_id', appRow.id);

      const { data: existingFee } = await supabase
        .from('admission_fee_records')
        .select('id')
        .eq('application_id', appRow.id)
        .maybeSingle();
      if (!existingFee) {
        await supabase.from('admission_fee_records').insert({
          application_id: appRow.id,
          student_id: studentRecord.id,
          family_id: appRow.family_id,
          admission_fee: 2000,
          registration_fee: 500,
          annual_charges: 1500,
          monthly_tuition_fee: 2500,
          net_payable: 6500,
          amount_paid: 0,
          remaining_balance: 6500,
          fee_status: 'Unpaid'
        });
      }

      const { data: confirmedApp } = await supabase
        .from('admission_applications')
        .update({
          student_id: studentRecord.id,
          applying_class: targetClass,
          applying_section: targetSection,
          status: 'Admission Confirmed',
          confirmation_date: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', appRow.id)
        .select()
        .single();

      await supabase.from('admission_status_history').insert({
        application_id: appRow.id,
        old_status: appRow.status,
        new_status: 'Admission Confirmed',
        changed_by: actorName,
        role_name: actorRole,
        remarks: `Confirmed student ${studentRecord.student_code} (${studentRecord.admission_no}) in ${targetClass} - ${targetSection}`
      });

      await writeAdmissionAudit({
        actorName,
        actorRole,
        actionType: 'CONFIRM_ADMISSION',
        entityName: 'students',
        entityId: studentRecord.id,
        details: `${studentRecord.student_code} / ${studentRecord.admission_no} -> ${appRow.student_full_name}`
      });

      return res.json({ ok: true, student: studentRecord, application: confirmedApp });
    }

    if (action === 'update_student_status' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'confirm')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to update student status or allotment.' });
      }
      const { student_id, class_name, section_name, status } = req.body || {};
      if (!student_id) return res.status(400).json({ ok: false, error: 'Student ID is required.' });
      const patch = { updated_at: new Date().toISOString() };
      if (class_name) patch.class_name = String(class_name).trim();
      if (section_name) patch.section_name = String(section_name).trim();
      if (status) patch.status = status;

      const { data: stRow, error: stErr } = await supabase
        .from('students')
        .update(patch)
        .eq('id', student_id)
        .select()
        .single();
      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      await writeAdmissionAudit({
        actorName,
        actorRole,
        actionType: 'UPDATE_STUDENT',
        entityName: 'students',
        entityId: student_id,
        details: `${stRow.student_code} class=${stRow.class_name} section=${stRow.section_name} status=${stRow.status}`
      });
      return res.json({ ok: true, student: stRow });
    }

    return res.status(404).json({ ok: false, error: `Unknown admission action: ${action}` });
  } catch (err) {
    console.error('Admission API Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Admission server error' });
  }
});

module.exports = app;
function getFeeSupabase() {
  if (typeof supabase !== 'undefined' && supabase) return supabase;
  throw new Error('Supabase client not found in server.js');
}
// ============================================================================
// FEE MANAGEMENT MODULE BACKEND API (/api/fee/:action)
// ============================================================================
function getFeeRole(req) {
  const raw = String(req.headers['x-user-role'] || req.body?.role || 'Accountant').trim();
  const allowed = ['Admin', 'Principal', 'Accountant', 'Admission Officer', 'Teacher'];
  return allowed.includes(raw) ? raw : 'Accountant';
}

function canWriteFee(role, action) {
  if (role === 'Admin' || role === 'Principal') return true;
  if (role === 'Accountant') {
    return !['save_discount', 'save_adjustment', 'waive_late_fee', 'cancel_or_refund'].includes(action);
  }
  if (role === 'Admission Officer') {
    return ['save_fee_structure', 'generate_monthly_bills'].includes(action);
  }
  return false;
}

async function safeFeeSelect(sb, table, orderCol = null, ascending = false, limit = 500) {
  try {
    let q = sb.from(table).select('*').limit(limit);
    if (orderCol) q = q.order(orderCol, { ascending });
    const { data, error } = await q;
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
}

async function recalculateStudentFeeAccount(sb, studentId) {
  if (!studentId) return;
  const { data: bills } = await sb.from('fee_bills').select('*').eq('student_id', studentId);
  const { data: allocs } = await sb.from('fee_payment_allocations').select('payment_id, allocated_amount').eq('student_id', studentId);
  const { data: payments } = await sb.from('fee_payments').select('id, status');
  const { data: refunds } = await sb.from('fee_refunds').select('refund_amount').eq('student_id', studentId);

  const cancelledPayIds = new Set((payments || []).filter((p) => p.status === 'Cancelled').map((p) => p.id));
  const totalBilled = (bills || []).reduce((s, b) => s + Number(b.net_payable || 0), 0);
  const totalDiscount = (bills || []).reduce((s, b) => s + Number(b.discount_amount || 0), 0);
  const grossPaid = (allocs || [])
    .filter((a) => !cancelledPayIds.has(a.payment_id))
    .reduce((s, a) => s + Number(a.allocated_amount || 0), 0);
  const totalRefunded = (refunds || []).reduce((s, r) => s + Number(r.refund_amount || 0), 0);
  const totalPaid = Math.max(0, grossPaid - totalRefunded);
  const outstanding = Math.max(0, totalBilled - totalPaid);

  const status =
    totalBilled > 0 && outstanding <= 0 ? 'Paid' :
    totalPaid > 0 && outstanding > 0 ? 'Partially Paid' :
    totalBilled === 0 && totalPaid > 0 ? 'Advance' : 'Unpaid';

  await sb.from('student_fee_accounts').upsert(
    {
      student_id: studentId,
      total_billed: totalBilled,
      total_discount: totalDiscount,
      total_paid: totalPaid,
      outstanding_balance: outstanding,
      status,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'student_id' }
  );
}

app.get('/api/fee/overview', async (req, res) => {
  try {
    const sb = getFeeSupabase();
    const [
      sessions, families, students, parentage, feeHeads, feeStructures,
      accounts, bills, payments, allocations, discounts, adjustments, refunds, notifications
    ] = await Promise.all([
      safeFeeSelect(sb, 'academic_sessions', 'session_code', false, 50),
      safeFeeSelect(sb, 'families', 'family_number', true, 1000),
      safeFeeSelect(sb, 'students', 'full_name', true, 2000),
      safeFeeSelect(sb, 'student_parentage', null, false, 2000),
      safeFeeSelect(sb, 'fee_heads', 'sort_order', true, 100),
      safeFeeSelect(sb, 'fee_structures', 'class_name', true, 500),
      safeFeeSelect(sb, 'student_fee_accounts', 'updated_at', false, 2000),
      safeFeeSelect(sb, 'fee_bills', 'created_at', false, 2000),
      safeFeeSelect(sb, 'fee_payments', 'created_at', false, 2000),
      safeFeeSelect(sb, 'fee_payment_allocations', null, false, 4000),
      safeFeeSelect(sb, 'fee_discounts', 'created_at', false, 500),
      safeFeeSelect(sb, 'fee_adjustments', 'created_at', false, 500),
      safeFeeSelect(sb, 'fee_refunds', 'created_at', false, 500),
      safeFeeSelect(sb, 'fee_notification_logs', 'created_at', false, 500)
    ]);

    return res.json({
      ok: true,
      sessions, families, students, parentage, feeHeads, feeStructures,
      accounts, bills, payments, allocations, discounts, adjustments, refunds, notifications
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message || 'Failed to load fee overview' });
  }
});

app.post('/api/fee/:action', async (req, res) => {
  try {
    const action = String(req.params.action || '').trim();
    const role = getFeeRole(req);
    if (!canWriteFee(role, action)) {
      return res.status(403).json({ ok: false, error: 'Role "' + role + '" is not permitted for "' + action + '".' });
    }

    const sb = getFeeSupabase();
    const body = req.body || {};

    if (action === 'save_fee_head') {
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ ok: false, error: 'Fee head name is required.' });
      const code = String(body.code || name.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()).slice(0, 32);
      const chargeType = ['recurring', 'one_time', 'admission_only'].includes(body.charge_type) ? body.charge_type : 'recurring';
      const defaultAmount = Number(body.default_amount || 0);
      const isActive = body.is_active !== false;

      const { data, error } = await sb
        .from('fee_heads')
        .upsert(
          { code, name, charge_type: chargeType, is_recurring: chargeType === 'recurring', default_amount: defaultAmount, is_active: isActive },
          { onConflict: 'code' }
        )
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, feeHead: data });
    }

    if (action === 'toggle_fee_head') {
      if (!body.id) return res.status(400).json({ ok: false, error: 'Fee head id is required.' });
      const { error } = await sb.from('fee_heads').update({ is_active: Boolean(body.is_active) }).eq('id', body.id);
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true });
    }

    if (action === 'save_fee_structure') {
      const className = String(body.class_name || '').trim();
      const feeHeadId = body.fee_head_id;
      const amount = Number(body.amount);
      if (!className || !feeHeadId || Number.isNaN(amount) || amount < 0) {
        return res.status(400).json({ ok: false, error: 'Class, fee head, and valid amount are required.' });
      }

      const schoolClasses = [
        'Play Group', 'Nursery', 'KG',
        'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
        'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'
      ];

      const targetClasses = (body.all_classes || className === '__ALL_CLASSES__' || className === 'All Classes')
        ? schoolClasses
        : [className];

      const rows = targetClasses.map((cls) => ({
        session_id: body.session_id || null,
        class_name: cls,
        fee_head_id: feeHeadId,
        amount,
        frequency: body.frequency || 'monthly',
        effective_date: body.effective_date || new Date().toISOString().slice(0, 10)
      }));

      const { data, error } = await sb.from('fee_structures').insert(rows).select();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, structures: data, structure: data?.[0] || null, created_count: rows.length });
    }
    if (action === 'update_fee_structure') {
      const id = body.id;
      const amount = Number(body.amount);
      if (!id || Number.isNaN(amount) || amount < 0) {
        return res.status(400).json({ ok: false, error: 'Valid structure id and amount are required.' });
      }
      const { data, error } = await sb
        .from('fee_structures')
        .update({
          amount,
          frequency: body.frequency || 'monthly',
          effective_date: body.effective_date || new Date().toISOString().slice(0, 10)
        })
        .eq('id', id)
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, structure: data });
    }

    if (action === 'delete_fee_structure') {
      const id = body.id;
      if (!id) return res.status(400).json({ ok: false, error: 'Structure id is required.' });
      const { error } = await sb.from('fee_structures').delete().eq('id', id);
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true });
    }
    if (action === 'generate_monthly_bills') {
      const billingMonth = String(body.billing_month || '').trim();
      const dueDate = String(body.due_date || '').trim();
      if (!billingMonth || !dueDate) {
        return res.status(400).json({ ok: false, error: 'Billing month and due date are required.' });
      }
      const scope = body.scope || 'all';
      const addCharges = Number(body.additional_charges || 0);
      const carryForward = body.carry_forward_arrears !== false;
      const includeInactive = Boolean(body.include_inactive);

      const { data: allStudents, error: stErr } = await sb.from('students').select('*');
      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      const targetStudents = (allStudents || []).filter((s) => {
        if (!includeInactive && s.status && ['Withdrawn', 'Inactive', 'Left', 'Alumni'].includes(String(s.status))) return false;
        if (scope === 'class' && body.class_name && s.class_name !== body.class_name) return false;
        if (scope === 'section' && body.section_name && s.section_name !== body.section_name) return false;
        if (scope === 'student' && body.student_id && s.id !== body.student_id) return false;
        return true;
      });

      const [{ data: existingBills }, { data: structures }, { data: heads }, { data: discounts }, { data: accounts }] = await Promise.all([
        sb.from('fee_bills').select('id, student_id, billing_month, balance_amount').eq('billing_month', billingMonth),
        sb.from('fee_structures').select('*'),
        sb.from('fee_heads').select('*'),
        sb.from('fee_discounts').select('*'),
        sb.from('student_fee_accounts').select('*')
      ]);

      const existingSet = new Set((existingBills || []).map((b) => b.student_id));
      const headById = {};
      (heads || []).forEach((h) => { headById[h.id] = h; });
      const accBySt = {};
      (accounts || []).forEach((a) => { accBySt[a.student_id] = a; });

      let createdCount = 0;
      let skippedCount = 0;

      for (const st of targetStudents) {
        if (existingSet.has(st.id)) {
          skippedCount += 1;
          continue;
        }

        const classStructs = (structures || []).filter(
          (fs) => fs.class_name === st.class_name && fs.frequency === 'monthly' && (headById[fs.fee_head_id]?.is_active !== false)
        );
        const baseMonthly = classStructs.reduce((s, fs) => s + Number(fs.amount || 0), 0);
        const grossAmount = Math.max(0, baseMonthly + addCharges);

        const stDiscs = (discounts || []).filter((d) => d.student_id === st.id || (st.family_id && d.family_id === st.family_id));
        let discountAmount = 0;
        for (const d of stDiscs) {
          if (d.calc_mode === 'percentage') discountAmount += (grossAmount * Number(d.value || 0)) / 100;
          else discountAmount += Number(d.value || 0);
        }
        discountAmount = Math.min(grossAmount, Math.max(0, Number(discountAmount.toFixed(2))));

        const prevArrears = carryForward ? Math.max(0, Number(accBySt[st.id]?.outstanding_balance || 0)) : 0;
        const netPayable = Math.max(0, Number((grossAmount - discountAmount + prevArrears).toFixed(2)));
        const billNo = 'BILL-' + billingMonth.replace('-', '') + '-' + String(st.student_code || st.admission_no || st.id.slice(0, 6)).replace(/[^A-Za-z0-9]/g, '');

        const { error: insErr } = await sb.from('fee_bills').insert({
          bill_no: billNo,
          student_id: st.id,
          family_id: st.family_id || null,
          class_name: st.class_name || '',
          section_name: st.section_name || '',
          billing_month: billingMonth,
          due_date: dueDate,
          gross_amount: grossAmount,
          discount_amount: discountAmount,
          previous_arrears: prevArrears,
          late_fee_amount: 0,
          net_payable: netPayable,
          paid_amount: 0,
          balance_amount: netPayable,
          status: netPayable <= 0 ? 'Paid' : 'Unpaid'
        });

        if (!insErr) {
          createdCount += 1;
          await recalculateStudentFeeAccount(sb, st.id);
        } else {
          skippedCount += 1;
        }
      }

      return res.json({ ok: true, created_count: createdCount, skipped_count: skippedCount });
    }

    if (action === 'collect_payment') {
      const idemKey = String(body.idempotency_key || '').trim();
      if (idemKey) {
        const { data: existingPay } = await sb.from('fee_payments').select('*').eq('idempotency_key', idemKey).maybeSingle();
        if (existingPay) {
          return res.json({ ok: true, payment: existingPay, duplicate_prevented: true });
        }
      }

      const amountReceived = Number(body.amount_received || 0);
      if (!amountReceived || amountReceived <= 0) {
        return res.status(400).json({ ok: false, error: 'Amount received must be greater than zero.' });
      }

      const receiptNo = 'RCP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
      const { data: payRow, error: payErr } = await sb
        .from('fee_payments')
        .insert({
          receipt_no: receiptNo,
          idempotency_key: idemKey || null,
          family_id: body.family_id || null,
          payment_date: body.payment_date || new Date().toISOString().slice(0, 10),
          amount_received: amountReceived,
          payment_method: body.payment_method || 'Cash',
          transaction_ref: body.transaction_ref || null,
          received_by: body.received_by || role,
          remarks: body.remarks || null,
          status: 'Posted'
        })
        .select()
        .single();

      if (payErr) return res.status(400).json({ ok: false, error: payErr.message });

      const allocList = Array.isArray(body.allocations) && body.allocations.length
        ? body.allocations
        : [{ student_id: body.student_id, bill_id: body.bill_id || null, allocated_amount: amountReceived, allocation_type: body.allocation_type || 'bill_payment' }];

      const touchedStudents = new Set();

      for (const al of allocList) {
        const stId = al.student_id;
        const allocAmt = Number(al.allocated_amount || 0);
        if (!stId || allocAmt <= 0) continue;
        touchedStudents.add(stId);

        let targetBillId = al.bill_id || null;
        if (!targetBillId) {
          const { data: openBills } = await sb
            .from('fee_bills')
            .select('*')
            .eq('student_id', stId)
            .gt('balance_amount', 0)
            .order('billing_month', { ascending: true });
          if (openBills && openBills.length) targetBillId = openBills[0].id;
        }

        await sb.from('fee_payment_allocations').insert({
          payment_id: payRow.id,
          student_id: stId,
          bill_id: targetBillId,
          allocated_amount: allocAmt,
          allocation_type: al.allocation_type || 'bill_payment'
        });

        if (targetBillId) {
          const { data: bRow } = await sb.from('fee_bills').select('*').eq('id', targetBillId).maybeSingle();
          if (bRow) {
            const newPaid = Number((Number(bRow.paid_amount || 0) + allocAmt).toFixed(2));
            const newBal = Math.max(0, Number((Number(bRow.net_payable || 0) - newPaid).toFixed(2)));
            const newStatus = newBal <= 0 ? 'Paid' : 'Partially Paid';
            await sb.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newStatus }).eq('id', bRow.id);
          }
        }
      }

      for (const sid of touchedStudents) {
        await recalculateStudentFeeAccount(sb, sid);
      }

      return res.json({ ok: true, payment: payRow, duplicate_prevented: false });
    }

    if (action === 'save_discount') {
      const val = Number(body.value);
      if (!body.reason || !body.approved_by || Number.isNaN(val) || val <= 0) {
        return res.status(400).json({ ok: false, error: 'Value, reason, and approver are required.' });
      }
      const { data, error } = await sb
        .from('fee_discounts')
        .insert({
          scope: body.scope || 'individual',
          student_id: body.student_id || null,
          family_id: body.family_id || null,
          discount_type: body.discount_type || 'Special Discount',
          calc_mode: body.calc_mode || 'fixed',
          value: val,
          billing_frequency: body.billing_frequency || 'monthly',
          reason: body.reason,
          approved_by: body.approved_by,
          effective_date: body.effective_date || new Date().toISOString().slice(0, 10),
          expiry_date: body.expiry_date || null,
          is_active: true
        })
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, discount: data });
    }

    if (action === 'save_adjustment') {
      const amt = Number(body.amount);
      if (!body.student_id || !body.reason || !body.approved_by || Number.isNaN(amt) || amt <= 0) {
        return res.status(400).json({ ok: false, error: 'Student, positive amount, reason, and approver are required.' });
      }
      const adjType = body.adjustment_type || 'arrears_carryforward';
      const { data, error } = await sb
        .from('fee_adjustments')
        .insert({
          student_id: body.student_id,
          bill_id: body.bill_id || null,
          adjustment_type: adjType,
          amount: amt,
          reason: body.reason,
          approved_by: body.approved_by
        })
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });

      if (body.bill_id) {
        const { data: bRow } = await sb.from('fee_bills').select('*').eq('id', body.bill_id).maybeSingle();
        if (bRow) {
          const delta = adjType === 'credit' ? -amt : amt;
          const nextNet = Math.max(0, Number((Number(bRow.net_payable || 0) + delta).toFixed(2)));
          const nextBal = Math.max(0, Number((nextNet - Number(bRow.paid_amount || 0)).toFixed(2)));
          await sb.from('fee_bills').update({ net_payable: nextNet, balance_amount: nextBal, status: nextBal <= 0 ? 'Paid' : 'Partially Paid' }).eq('id', bRow.id);
        }
      }
      await recalculateStudentFeeAccount(sb, body.student_id);
      return res.json({ ok: true, adjustment: data });
    }

    if (action === 'apply_late_fee') {
      const lateAmt = Number(body.late_fee_amount || 0);
      const graceDays = Number(body.grace_days || 0);
      if (lateAmt <= 0) return res.status(400).json({ ok: false, error: 'Late fee amount must be greater than zero.' });

      const cutoff = new Date(Date.now() - graceDays * 86400000).toISOString().slice(0, 10);
      let query = sb.from('fee_bills').select('*').gt('balance_amount', 0).lt('due_date', cutoff);
      if (body.billing_month) query = query.eq('billing_month', body.billing_month);
      const { data: overdueBills, error } = await query;
      if (error) return res.status(400).json({ ok: false, error: error.message });

      let updated = 0;
      for (const b of (overdueBills || [])) {
        if (b.late_fee_waived || Number(b.late_fee_amount || 0) > 0) continue;
        const nextNet = Number((Number(b.net_payable || 0) + lateAmt).toFixed(2));
        const nextBal = Number((Number(b.balance_amount || 0) + lateAmt).toFixed(2));
        await sb.from('fee_bills').update({ late_fee_amount: lateAmt, net_payable: nextNet, balance_amount: nextBal, status: 'Overdue' }).eq('id', b.id);
        await recalculateStudentFeeAccount(sb, b.student_id);
        updated += 1;
      }
      return res.json({ ok: true, updated_count: updated });
    }

    if (action === 'waive_late_fee') {
      if (!body.bill_id) return res.status(400).json({ ok: false, error: 'Bill id is required.' });
      const { data: bRow } = await sb.from('fee_bills').select('*').eq('id', body.bill_id).maybeSingle();
      if (!bRow) return res.status(404).json({ ok: false, error: 'Bill not found.' });
      const waiveAmt = Number(bRow.late_fee_amount || 0);
      const nextNet = Math.max(0, Number((Number(bRow.net_payable || 0) - waiveAmt).toFixed(2)));
      const nextBal = Math.max(0, Number((Number(bRow.balance_amount || 0) - waiveAmt).toFixed(2)));
      await sb.from('fee_bills').update({ late_fee_waived: true, net_payable: nextNet, balance_amount: nextBal, status: nextBal <= 0 ? 'Paid' : 'Partially Paid' }).eq('id', bRow.id);
      await recalculateStudentFeeAccount(sb, bRow.student_id);
      return res.json({ ok: true });
    }

    if (action === 'send_notification') {
      if (!body.recipient_phone || !body.message_body) {
        return res.status(400).json({ ok: false, error: 'Phone and message body are required.' });
      }
      const { data, error } = await sb
        .from('fee_notification_logs')
        .insert({
          student_id: body.student_id || null,
          family_id: body.family_id || null,
          recipient_phone: body.recipient_phone,
          channel: body.channel || 'WhatsApp',
          notification_type: body.notification_type || 'Fee Reminder',
          message_body: body.message_body,
          delivery_status: 'Logged',
          sent_by: role
        })
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, notification: data });
    }

    if (action === 'cancel_or_refund') {
      if (!body.payment_id || !body.approved_by || !body.reason) {
        return res.status(400).json({ ok: false, error: 'Payment receipt, approver, and reason are required.' });
      }
      const { data: payRow } = await sb.from('fee_payments').select('*').eq('id', body.payment_id).maybeSingle();
      if (!payRow) return res.status(404).json({ ok: false, error: 'Payment not found.' });

      const { data: allocs } = await sb.from('fee_payment_allocations').select('*').eq('payment_id', payRow.id);
      const refundAmt = body.mode === 'refund_payment' && Number(body.refund_amount || 0) > 0
        ? Number(body.refund_amount)
        : Number(payRow.amount_received || 0);

      const refundNo = 'RFN-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
      await sb.from('fee_refunds').insert({
        refund_no: refundNo,
        payment_id: payRow.id,
        student_id: allocs?.[0]?.student_id || null,
        refund_amount: refundAmt,
        reason: body.reason,
        approved_by: body.approved_by
      });

      if (body.mode === 'cancel_receipt') {
        await sb.from('fee_payments').update({ status: 'Cancelled', cancelled_reason: body.reason }).eq('id', payRow.id);
        for (const al of (allocs || [])) {
          if (al.bill_id) {
            const { data: bRow } = await sb.from('fee_bills').select('*').eq('id', al.bill_id).maybeSingle();
            if (bRow) {
              const newPaid = Math.max(0, Number((Number(bRow.paid_amount || 0) - Number(al.allocated_amount || 0)).toFixed(2)));
              const newBal = Math.max(0, Number((Number(bRow.net_payable || 0) - newPaid).toFixed(2)));
              await sb.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newPaid <= 0 ? 'Unpaid' : 'Partially Paid' }).eq('id', bRow.id);
            }
          }
        }
      }

      for (const al of (allocs || [])) {
        if (al.student_id) await recalculateStudentFeeAccount(sb, al.student_id);
      }

      return res.json({ ok: true, refund_no: refundNo });
    }

    return res.status(404).json({ ok: false, error: 'Unknown fee action: ' + action });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message || 'Fee action failed' });
  }
});

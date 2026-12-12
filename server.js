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
      { id: 'strength_report', label: '8. Student Strength Report' }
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

module.exports = app;

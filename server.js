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

module.exports = app;app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(supabase),
    date: formatDateDDMMYYYY()
  });
});
app.get('/api/settings', async (req, res) => {
  try {
    if (!supabase) {
      return res.json({
        settings: {
          school_name: 'The Learning Zone',
          system_label: 'Enterprise School OS',
          campus_location: '',
          phone: '',
          email: '',
          session_year: '',
          logo_url: '',
          date_format: 'DD-MM-YYYY'
        }
      });
    }

    const { data, error } = await supabase
      .from('school_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) {
      return res.json({
        settings: {
          school_name: 'The Learning Zone',
          system_label: 'Enterprise School OS',
          campus_location: '',
          phone: '',
          email: '',
          session_year: '',
          logo_url: '',
          date_format: 'DD-MM-YYYY'
        },
        warning: error.message
      });
    }

    return res.json({
      settings: data || {
        school_name: 'The Learning Zone',
        system_label: 'Enterprise School OS',
        campus_location: '',
        phone: '',
        email: '',
        session_year: '',
        logo_url: '',
        date_format: 'DD-MM-YYYY'
      }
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

    return res.json({ ok: true, settings: data });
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
});const CLIENT_JS = `
const state = {
  activeKey: 'attendance',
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

async function fetchJsonRows(table) {
  const res = await fetch('/?api=data&table=' + encodeURIComponent(table));
  const json = await res.json();
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || ('Failed to load ' + table));
  }
  return Array.isArray(json.rows) ? json.rows : [];
}

async function renderActiveModule(key) {
  state.activeKey = key || 'attendance';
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
      const s = json && json.settings;
      if (!s) return;

      const schoolName = (s.school_name || 'The Learning Zone').trim();
      const systemLabel = (s.system_label || 'Enterprise School OS').trim();
      const fullTitle = schoolName + ' — ' + systemLabel;

      const headerTitle = document.querySelector('header h1, header .brand, .topbar h1, nav h1');
      if (headerTitle) {
        headerTitle.textContent = fullTitle;
      }
      document.title = fullTitle;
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
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; }
    .topbar { background: #0f172a; color: #fff; padding: 14px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-size: 18px; font-weight: 700; }
    .meta { font-size: 13px; color: #cbd5e1; }
    .nav { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 20px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .nav button { padding: 8px 14px; border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 600; }
    .nav button.active { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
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
    <div class="brand">The Learning Zone — Enterprise School OS</div>
    <div id="headerMeta" class="meta">Loading...</div>
  </header>
  <nav id="navButtons" class="nav">${navHtml}</nav>
  <main class="wrap">
    <div id="moduleContainer"></div>
  </main>
  <script src="/app.js"></script>
  <script src="/module-renderer.js"></script>
</body>
</html>`);const MODULE_RENDERER_JS = `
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
if (key === 'setting') {
    const resSet = await fetch('/api/settings');
    const jsonSet = await resSet.json();
    const s = jsonSet.settings || {};
    const warnMsg = jsonSet.warning
      ? '<div style="background:#fef3c7;color:#92400e;padding:10px;border-radius:8px;margin-bottom:12px;">Note: ' +
        jsonSet.warning +
        ' (Pehle Supabase mein school_settings table banayein)</div>'
      : '';

    container.innerHTML =
      '<div class="card">' +
      '<h3>12. Setting — School Branding & Information</h3>' +
      warnMsg +
      '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:12px;">' +
      '<div><label><b>School Name</b></label><input id="setSchoolName" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.school_name || 'The Learning Zone').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>System Label / Tagline</b></label><input id="setSystemLabel" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.system_label || 'Enterprise School OS').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Campus Location / Address</b></label><input id="setLocation" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.campus_location || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Phone / WhatsApp</b></label><input id="setPhone" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.phone || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Email</b></label><input id="setEmail" type="email" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.email || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Academic Session</b></label><input id="setSession" type="text" placeholder="e.g. 2026-2027" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.session_year || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Logo URL (Optional)</b></label><input id="setLogoUrl" type="text" placeholder="https://..." style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.logo_url || '').replace(/"/g, '&quot;') + '" /></div>' +
      '<div><label><b>Date Format</b></label><input id="setDateFormat" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.date_format || 'DD-MM-YYYY').replace(/"/g, '&quot;') + '" /></div>' +
      '<div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;margin-top:6px;">' +
      '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:10px 18px;border-radius:6px;font-weight:600;cursor:pointer;">Save Branding & Settings</button>' +
      '<span id="settingsSaveStatus" style="font-size:14px;font-weight:600;"></span>' +
      '</div>' +
      '</form>' +
      '</div>';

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
          date_format: document.getElementById('setDateFormat').value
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

        const headerTitle = document.querySelector('header h1, header .brand, .topbar h1, nav h1');
        if (headerTitle) {
          headerTitle.textContent = payload.school_name + ' — ' + payload.system_label;
        }
        document.title = payload.school_name + ' — ' + payload.system_label;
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
});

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

    @media print {
      body * { visibility: hidden !important; }
      #admPrintableArea, #admPrintableArea *, #feePrintableArea, #feePrintableArea * { visibility: visible !important; }
      #admPrintableArea, #feePrintableArea {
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
    String(val || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');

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
      ? normCls.replace(/^grade\s+/, 'class ')
      : normCls.replace(/^class\s+/, 'grade ');
    const altSecs = fallbackSectionsByKey[altKey];
    if (altSecs && altSecs.length) {
      return altSecs.map((sec) => clsRaw + ' - ' + sec);
    }

    const matchedPresets = (Array.isArray(PRESET_CLASSES) ? PRESET_CLASSES : []).filter((p) => {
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

 const safeClassLabel =
        selectedClassLabel && !String(selectedClassLabel).includes('undefined')
          ? selectedClassLabel
          : 'All Classes';
      const activeSubTab =
        typeof appState.attActiveTab !== 'undefined' ? String(appState.attActiveTab) : 'dash';
      const activeDate =
        appState.attSelectedDate || new Date().toISOString().slice(0, 10);
      const activeStaff = appState.attSelectedStaff || 'All Staff';
      const cleanRowsHtml =
        typeof rowsHtml === 'string' && rowsHtml.includes('undefined - undefined')
          ? '<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748b;">Select a Class & Section above to load students for attendance marking.</td></tr>'
          : rowsHtml;
      const leaveCount = Array.isArray(allLeaves) ? allLeaves.length : 0;

      const tempRowWrap = document.createElement('tbody');
      tempRowWrap.innerHTML = cleanRowsHtml || '';
      const dataRows = [...tempRowWrap.querySelectorAll('tr')].filter(
        (tr) => !tr.querySelector('td[colspan]')
      );

      let presentCount = 0;
      let absentCount = 0;
      let leaveStatusCount = 0;
      let lateCount = 0;

      dataRows.forEach((tr) => {
        const sel = tr.querySelector('select');
        const val = String(sel ? sel.value : tr.textContent || '').trim().toLowerCase();
        if (/^p$|^present$/i.test(val) || val.includes('present')) presentCount++;
        else if (/^a$|^absent$/i.test(val) || val.includes('absent')) absentCount++;
        else if (/^l$|^leave$/i.test(val) || val.includes('leave')) leaveStatusCount++;
        else if (/late/i.test(val)) lateCount++;
      });

      const markedRowCount = presentCount + absentCount + leaveStatusCount + lateCount;
      const loadedStudentCount =
        Array.isArray(appState.attStudents) && appState.attStudents.length
          ? appState.attStudents.length
          : dataRows.length;

      const liveStatusLabel =
        loadedStudentCount === 0
          ? 'Pending (0)'
          : markedRowCount >= loadedStudentCount
          ? 'Marked (' + markedRowCount + '/' + loadedStudentCount + ')'
          : 'Pending (' + markedRowCount + '/' + loadedStudentCount + ')';

      const activeTabTitle =
        activeSubTab === 'dash'
          ? '0. Dashboard'
          : (attTabs[Number(activeSubTab)] && attTabs[Number(activeSubTab)].label) ||
            'Tab #' + activeSubTab;

      // Students absent for more than 2 days (3+ days)
      const twoPlusAbsentList = Array.isArray(appState.attAbsentStreak)
        ? appState.attAbsentStreak.filter((item) => Number(item.absent_days || item.days || 0) > 2)
        : [];

      const twoPlusRowsHtml = twoPlusAbsentList.length
  ? twoPlusAbsentList.map((st, idx) => {
      const stName = st.student_name || st.full_name || st.name || 'Student';
      const stClass = st.class_name || safeClassLabel;
      const daysOff = Number(st.absent_days || st.streak || st.days || 2);
      const absentHistory = Array.isArray(st.absent_dates)
        ? st.absent_dates.join(', ')
        : (st.dates_history || st.last_absent_dates || ('Consecutive ' + daysOff + ' days'));

      const rawPhone = String(st.phone || st.whatsapp || st.parent_phone || '').replace(/[^\d]/g, '');
      const waPhone = rawPhone.startsWith('03')
        ? '92' + rawPhone.slice(1)
        : rawPhone;

      const rawText =
        'Assalam-o-Alaikum, ' + stName + ' (' + stClass + ') has been absent for ' +
        daysOff + ' consecutive days (' + absentHistory + '). Please contact the school. — The Learning Zone School';
const alertLogMeta = encodeURIComponent(JSON.stringify({
  student: stName,
  className: stClass,
  days: daysOff,
  history: absentHistory,
  phone: rawPhone || 'N/A'
}));
      const waUrl = waPhone ? 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(rawText) : '#';
      const smsUrl = rawPhone ? 'sms:' + rawPhone + '?body=' + encodeURIComponent(rawText) : '#';

      return (
        '<tr style="background:#fef2f2;">' +
          '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' + (idx + 1) + '</td>' +
          '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;"><strong>' + stName + '</strong></td>' +
          '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' + stClass + '</td>' +
          '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;">' +
            '<span style="background:#dc2626;color:#fff;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;">' + daysOff + ' Days</span>' +
            '<div style="font-size:11px;color:#475569;margin-top:2px;">History: ' + absentHistory + '</div>' +
          '</td>' +
          '<td style="padding:7px 8px;border-bottom:1px solid #fecaca;white-space:nowrap;">' +
            '<a href="' + waUrl + '" target="_blank" rel="noopener" class="tlz-alert-log-trigger" data-channel="WhatsApp" data-meta="' + alertLogMeta + '" style="display:inline-block;background:#16a34a;color:#fff;padding:4px 8px;border-radius:5px;text-decoration:none;font-size:11px;font-weight:700;margin-right:4px;">WhatsApp</a>' +
'<a href="' + smsUrl + '" class="tlz-alert-log-trigger" data-channel="SMS" data-meta="' + alertLogMeta + '" style="display:inline-block;background:#0284c7;color:#fff;padding:4px 8px;border-radius:5px;text-decoration:none;font-size:11px;font-weight:700;">SMS</a>' +
          '</td>' +
        '</tr>'
      );
    }).join('')
  : '<tr><td colspan="5" style="padding:10px;text-align:center;color:#64748b;">No students with 2+ consecutive days absent loaded for ' + activeDate + '.</td></tr>';

      const defaultWaText = encodeURIComponent(
        'Assalam-o-Alaikum, Attendance Notice from The Learning Zone School (Adda 143 Murad, Hasilpur) for ' +
          activeDate +
          ' (' +
          safeClassLabel +
          '): Students absent for more than 2 days are required to submit a leave/reason update to the administration.'
      );
const savedAlertLogs = (() => {
  try { return JSON.parse(localStorage.getItem('tlz_absent_alert_logs') || '[]'); }
  catch (_) { return []; }
})();

const alertLogRowsHtml = savedAlertLogs.slice(0, 15).map((lg, i) =>
  '<tr>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (i + 1) + '</td>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (lg.time || '-') + '</td>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;"><strong>' + (lg.student || '-') + '</strong> <small>(' + (lg.className || '') + ')</small></td>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;"><span style="background:#e2e8f0;padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;">' + (lg.channel || 'Alert') + '</span></td>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">' + (lg.phone || '-') + '</td>' +
    '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + (lg.days || 2) + 'd (' + (lg.history || '') + ')</td>' +
  '</tr>'
).join('') || '<tr><td colspan="6" style="padding:8px;text-align:center;color:#64748b;">Abhi tak koi WhatsApp/SMS alert log nahi hua.</td></tr>';
      const dashboardHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;align-items:stretch;">' +
        '<div style="padding:12px 14px;border-radius:10px;background:#15803d;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">PRESENT TODAY</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' +
        presentCount +
        '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">Loaded: ' +
        loadedStudentCount +
        '</div></div>' +
        '<div style="padding:12px 14px;border-radius:10px;background:#b91c1c;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">ABSENT TODAY</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' +
        absentCount +
        '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">>2 Days Flagged: ' +
        twoPlusAbsentList.length +
        '</div></div>' +
        '<div style="padding:12px 14px;border-radius:10px;background:#d97706;color:#fff;"><div style="font-size:11px;font-weight:700;opacity:0.9;">LEAVE / LATE</div><div style="font-size:20px;font-weight:800;margin-top:3px;">' +
        leaveStatusCount +
        ' / ' +
        lateCount +
        '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">Leave Records: ' +
        leaveCount +
        '</div></div>' +
  '<div style="padding:12px 14px;border-radius:10px;background:' + (twoPlusAbsentList.length > 0 ? '#991b1b' : '#1e3a8a') + ';color:#fff;border:2px solid ' + (twoPlusAbsentList.length > 0 ? '#fca5a5' : '#3b82f6') + ';"><div style="font-size:11px;font-weight:700;opacity:0.95;">2+ DAYS ABSENT ALERT</div><div style="font-size:18px;font-weight:800;margin-top:3px;">' +
twoPlusAbsentList.length + ' Students' +
'</div><div style="font-size:11px;opacity:0.95;margin-top:2px;">' +
(twoPlusAbsentList.length > 0 ? (twoPlusAbsentList[0].student_name || twoPlusAbsentList[0].full_name || twoPlusAbsentList[0].student?.full_name || 'Student') + ' (' + (twoPlusAbsentList[0].streak || twoPlusAbsentList[0].absent_days || '2+') + 'd)' : 'Scope: ' + safeClassLabel) +
'</div></div>' +
        '</div><div style="font-size:11px;opacity:0.9;margin-top:2px;">' +
        activeTabTitle +
        '</div></div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">' +
        '<span style="font-size:12px;font-weight:700;color:#334155;margin-right:4px;">Quick Jump:</span>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="0" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Mark Student Attendance</button>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="1" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Absent Tracker</button>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="2" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Staff Attendance</button>' +
        '<button type="button" class="att-subtab-btn" data-att-idx="5" style="padding:5px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Daily Summary</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-bottom:12px;align-items:start;">' +
        '<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">' +
        '<div style="font-weight:700;font-size:14px;color:#0f172a;">Absent > 2 Days — WhatsApp Alert</div>' +
        '<a href="https://wa.me/?text=' +
        defaultWaText +
        '" target="_blank" rel="noopener" style="padding:5px 10px;border-radius:6px;background:#16a34a;color:#fff;text-decoration:none;font-size:11px;font-weight:700;">Send WhatsApp Notice</a>' +
        '</div>' +
'<div style="font-size:12px;color:#64748b;margin-bottom:8px;">Students absent for 2 or more consecutive days (with absent dates history) can be alerted via WhatsApp or SMS.</div>' + '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#f8fafc;color:#475569;text-align:left;border-bottom:1px solid #e2e8f0;"><th style="padding:6px;">#</th><th style="padding:6px;">Student</th><th style="padding:6px;">Class</th><th style="padding:6px;">Absent</th><th style="padding:6px;">Action</th></tr></thead><tbody>' +
        twoPlusRowsHtml +
        '</tbody></table></div>' +
        '</div>' +
        '<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
        '<div style="font-weight:700;font-size:14px;margin-bottom:8px;color:#0f172a;">Daily Summary Snapshot</div>' +
        '<div style="font-size:12px;color:#475569;margin-bottom:8px;">Staff: <strong>' +
        activeStaff +
        '</strong> | Session: <strong>2026-2027</strong></div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
        '<thead><tr style="border-bottom:1px solid #e2e8f0;color:#475569;text-align:left;"><th style="padding:6px;">Date</th><th style="padding:6px;">Class</th><th style="padding:6px;">Present / Absent</th><th style="padding:6px;">Leaves</th></tr></thead>' +
        '<tbody><tr><td style="padding:6px;font-weight:700;">' +
        activeDate +
        '</td><td style="padding:6px;">' +
        safeClassLabel +
        '</td><td style="padding:6px;font-weight:700;"><span style="color:#16a34a;">' +
        presentCount +
        '</span> / <span style="color:#dc2626;">' +
        absentCount +
        '</span></td><td style="padding:6px;font-weight:700;color:#d97706;">' +
        leaveCount +
        '</td></tr></tbody>' +
        '</table>' +
        '</div>' +
        '</div>' +
'<div style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;margin-top:12px;">' +
  '<div style="font-weight:700;font-size:14px;color:#0f172a;margin-bottom:6px;">WhatsApp / SMS Alert Log History</div>' +
  '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;">' +
    '<thead><tr style="background:#f8fafc;color:#475569;text-align:left;">' +
      '<th style="padding:6px 8px;">#</th><th style="padding:6px 8px;">Date/Time</th><th style="padding:6px 8px;">Student</th><th style="padding:6px 8px;">Channel</th><th style="padding:6px 8px;">Phone</th><th style="padding:6px 8px;">Absent Info</th>' +
    '</tr></thead><tbody>' + alertLogRowsHtml + '</tbody>' +
  '</table></div>' +
'</div>';

      const tabButtonsHtml =
        '<button type="button" class="att-subtab-btn" data-att-idx="dash" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' +
        (activeSubTab === 'dash' ? '#2563eb' : '#cbd5e1') +
        ';background:' +
        (activeSubTab === 'dash' ? '#2563eb' : '#f8fafc') +
        ';color:' +
        (activeSubTab === 'dash' ? '#ffffff' : '#334155') +
        ';">0. Dashboard</button>' +
        attTabs
          .map((t, idx) => {
            const isAct = activeSubTab === String(idx);
            return (
              '<button type="button" class="att-subtab-btn" data-att-idx="' +
              idx +
              '" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' +
              (isAct ? '#2563eb' : '#cbd5e1') +
              ';background:' +
              (isAct ? '#2563eb' : '#f8fafc') +
              ';color:' +
              (isAct ? '#ffffff' : '#334155') +
              ';">' +
              t.label +
              '</button>'
            );
          })
         .join('') +
'<button type="button" class="att-subtab-btn" data-att-idx="monthly" style="padding:7px 11px;border-radius:7px;cursor:pointer;font-size:12px;font-weight:600;border:1px solid ' +
(activeSubTab === 'monthly' ? '#2563eb' : '#cbd5e1') +
';background:' +
(activeSubTab === 'monthly' ? '#2563eb' : '#f8fafc') +
';color:' +
(activeSubTab === 'monthly' ? '#ffffff' : '#334155') +
';">Monthly Attendance Report</button>';
const defaultFromDate = activeDate.slice(0, 8) + '01';
const defaultToDate = activeDate;
const selFromDate = appState.attRangeFrom || defaultFromDate;
const selToDate = appState.attRangeTo || defaultToDate;

const rangePool = (typeof recentAtt !== 'undefined' && Array.isArray(recentAtt) && recentAtt.length)
  ? recentAtt
  : (typeof stuAttRows !== 'undefined' && Array.isArray(stuAttRows) ? stuAttRows : []);

const rangeRecords = rangePool.filter((rec) => {
  const dt = String(rec.attendance_date || '');
  return (!selFromDate || dt >= selFromDate) && (!selToDate || dt <= selToDate);
});

const monthlyStudentList =
  (typeof filteredStudents !== 'undefined' && Array.isArray(filteredStudents))
    ? filteredStudents
    : ((typeof students !== 'undefined' && Array.isArray(students))
      ? students
      : (Array.isArray(appState?.students) ? appState.students : []));

const monthlyRowsHtml = monthlyStudentList.map((st, idx) => {
  const stRecs = rangeRecords.filter((rec) => String(rec.student_id) === String(st.id));
  const pDays = stRecs.filter((rec) => String(rec.status || '').toLowerCase() === 'present').length;
  const aDays = stRecs.filter((rec) => String(rec.status || '').toLowerCase() === 'absent').length;
  const lDays = stRecs.filter((rec) => ['leave', 'late'].includes(String(rec.status || '').toLowerCase())).length;
  const markedTotal = pDays + aDays + lDays;
  const attPct = markedTotal > 0 ? Math.round((pDays / markedTotal) * 100) : 0;

  return (
    '<tr>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + (idx + 1) + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;"><strong>' + (st.full_name || '-') + '</strong></td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + ([st.class_name, st.section_name].filter(Boolean).join(' - ') || '-') + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#15803d;font-weight:700;">' + pDays + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#b91c1c;font-weight:700;">' + aDays + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#b45309;font-weight:700;">' + lDays + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;font-weight:700;">' + attPct + '%</td>' +
    '</tr>'
  );
}).join('') || '<tr><td colspan="7" style="padding:10px;text-align:center;color:#64748b;">Selected date range mein koi record nahi mila.</td></tr>';
const searchVal = String(appState.attMonthlySearch || '').trim().toLowerCase();
const rangeFromClean = String(selFromDate || '').slice(0, 10);
const rangeToClean = String(selToDate || '').slice(0, 10);

const toDisplayDate = (isoStr) => {
  const clean = String(isoStr || '').slice(0, 10);
  const parts = clean.split('-');
return parts.length === 3 ? (parts[2] + '-' + parts[1] + '-' + parts[0]) : clean;
};

const filteredMonthlyStudents = monthlyStudentList.filter((st) => {
  if (!searchVal) return true;
  const hay = [st.full_name, st.admission_no, st.adm_no, st.class_name, st.section_name]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(searchVal);
});

let sumAttPct = 0;
let markedStudentsCount = 0;
let lowAttCount = 0;

const computedStudentRows = filteredMonthlyStudents.map((st, idx) => {
  const stId = String(st.id ?? st.student_id ?? '');
  const stRecs = rangeRecords.filter((rec) => {
    const recStuId = String(rec.student_id ?? rec.studentId ?? '');
    return stId && recStuId === stId;
  });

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
    admNo: st.admission_no || st.adm_no || '-',
    name: st.full_name || '-',
    classLabel: [st.class_name, st.section_name].filter(Boolean).join(' - ') || '-',
    pDays,
    aDays,
    lDays,
    attPct,
    html:
    '<tr style="background:' + rowBg + ';">' +
       '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + (idx + 1) + '</td>' +
       '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + (st.admission_no || st.adm_no || '-') + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;"><strong>' + (st.full_name || '-') + '</strong></td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + ([st.class_name, st.section_name].filter(Boolean).join(' - ') || '-') + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#15803d;font-weight:700;">' + pDays + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#b91c1c;font-weight:700;">' + aDays + '</td>' +
      '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;color:#b45309;font-weight:700;">' + lDays + '</td>' +
     '<td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">' + pctBadge + '</td>' +
      '</tr>'
  };
});

window.__tlzMonthlyExportRows = computedStudentRows;
const avgAttPct = markedStudentsCount > 0 ? Math.round(sumAttPct / markedStudentsCount) : 0;

monthlyRowsHtml =
  computedStudentRows.map(function (r) { return r.html; }).join('') ||
  '<tr><td colspan="8" style="padding:10px;text-align:center;color:#64748b;">Selected date range ya search ke mutabiq koi record nahi mila.</td></tr>';

const monthlyReportHtml =
  '<div id="tlzMonthlyReportWrap" style="padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">' +
    '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">' +
      '<div>' +
        '<div style="font-weight:700;font-size:15px;color:#0f172a;">Monthly Attendance Report (' + toDisplayDate(rangeFromClean) + ' to ' + toDisplayDate(rangeToClean) + ')</div>' +
        '<div style="font-size:11px;color:#64748b;">The Learning Zone School — Adda 143 Murad, Hasilpur</div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
        '<button type="button" class="att-preset-btn" data-preset="this_month" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#0f172a;font-size:11px;font-weight:600;cursor:pointer;">This Month</button>' +
        '<button type="button" class="att-preset-btn" data-preset="last_month" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#0f172a;font-size:11px;font-weight:600;cursor:pointer;">Last Month</button>' +
        '<button type="button" class="att-preset-btn" data-preset="last_7_days" style="padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#0f172a;font-size:11px;font-weight:600;cursor:pointer;">Last 7 Days</button>' +
      '</div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px;">' +
      '<div style="padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;"><div style="font-size:11px;color:#64748b;">Students Shown</div><div style="font-size:18px;font-weight:700;color:#0f172a;">' + computedStudentRows.length + '</div></div>' +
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
      '<thead><tr style="background:#1e3548;color:#fff;text-align:left;">' +
        '<th style="padding:8px;">#</th><th style="padding:8px;">Adm No</th><th style="padding:8px;">Student</th><th style="padding:8px;">Class</th><th style="padding:8px;">Present</th><th style="padding:8px;">Absent</th><th style="padding:8px;">Leave/Late</th><th style="padding:8px;">Attendance %</th>' +
      '</tr></thead><tbody>' + monthlyRowsHtml + '</tbody>' +
    '</table></div>' +
  '</div>';
  '</div>';
      container.innerHTML =
        '<div class="card" style="padding:18px;border-radius:12px;background:#fff;border:1px solid #e2e8f0;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
        '<div>' +
        '<h2 style="margin:0;color:#0f172a;">3. Attendance & Reports Module</h2>' +
        '<div style="font-size:12px;color:#64748b;">The Learning Zone School — Adda 143 Murad, Hasilpur</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" id="attMarkAllBtn" style="padding:7px 12px;border-radius:7px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-weight:600;cursor:pointer;">Mark All Present</button>' +
        '<button type="button" id="attSaveBtn" style="padding:7px 14px;border-radius:7px;border:none;background:#1e3548;color:#fff;font-weight:600;cursor:pointer;">Save Attendance</button>' +
        '</div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
        tabButtonsHtml +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;padding:10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">' +
        '<label>Class & Section: <select id="attClassSel" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">All Classes</option>' +
        classOptions +
        '</select></label>' +
        '<label>Date: <input type="date" id="attDateSel" value="' +
        activeDate +
        '" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
        '<label>Staff: <select id="attStaffSel" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:6px;">' +
        staffOptions +
        '</select></label>' +
        '</div>' +
        (activeSubTab === 'dash'
  ? dashboardHtml
  : (activeSubTab === 'monthly'
    ? monthlyReportHtml
    : '<div style="overflow-x:auto;">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
      '<thead><tr style="background:#1e3548;color:#fff;"><th style="padding:9px;text-align:left;">#</th><th style="padding:9px;text-align:left;">Adm No</th><th style="padding:9px;text-align:left;">Student Name</th><th style="padding:9px;text-align:left;">Family Code</th><th style="padding:9px;text-align:left;">Status</th></tr></thead>' +
      '<tbody>' +
      cleanRowsHtml +
      '</tbody>' +
      '</table>' +
      '</div>')) +
        '<p style="margin-top:10px;font-size:12px;color:#475569;">Leave records loaded: ' +
        leaveCount +
        '</p>' +
        '</div>';
const applyRangeBtn = document.getElementById('attApplyRangeBtn');
const reRenderMonthlyTab = () => {
  appState.attActiveTab = 'monthly';
  if (typeof window.renderSchoolModule === 'function') {
    window.renderSchoolModule('attendance', container, appState);
  }
};

const applyRangeBtn = document.getElementById('attApplyRangeBtn');
if (applyRangeBtn) {
  applyRangeBtn.addEventListener('click', () => {
    const fromEl = document.getElementById('attRangeFromInput');
    const toEl = document.getElementById('attRangeToInput');
    appState.attRangeFrom = fromEl ? fromEl.value : '';
    appState.attRangeTo = toEl ? toEl.value : '';
    reRenderMonthlyTab();
  });
}

document.querySelectorAll('.att-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.getAttribute('data-preset');
    const baseDate = new Date((rangeToClean || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
    const fmt = (d) => d.toISOString().slice(0, 10);

    if (preset === 'this_month') {
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
      appState.attRangeFrom = fmt(start);
      appState.attRangeTo = fmt(baseDate);
    } else if (preset === 'last_month') {
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth() - 1, 1);
      const end = new Date(baseDate.getFullYear(), baseDate.getMonth(), 0);
      appState.attRangeFrom = fmt(start);
      appState.attRangeTo = fmt(end);
    } else if (preset === 'last_7_days') {
      const start = new Date(baseDate);
      start.setDate(baseDate.getDate() - 6);
      appState.attRangeFrom = fmt(start);
      appState.attRangeTo = fmt(baseDate);
    }
    reRenderMonthlyTab();
  });
});

const monthlySearchInput = document.getElementById('attMonthlySearchInput');
if (monthlySearchInput) {
  monthlySearchInput.addEventListener('input', (e) => {
    appState.attMonthlySearch = e.target.value || '';
    reRenderMonthlyTab();
    const restored = document.getElementById('attMonthlySearchInput');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(restored.value.length, restored.value.length);
    }
  });
}

const exportCsvBtn = document.getElementById('attExportCsvBtn');
if (exportCsvBtn) {
  exportCsvBtn.addEventListener('click', function () {
    const rows = Array.isArray(window.__tlzMonthlyExportRows) ? window.__tlzMonthlyExportRows : [];
    const csvLines = [
      ['#', 'Adm No', 'Student', 'Class', 'Present', 'Absent', 'Leave/Late', 'Attendance %'].join(','),
      ...rows.map(function (r) {
        return [
          r.serial,
          r.admNo,
          '"' + String(r.name).replace(/"/g, '""') + '"',
          '"' + String(r.classLabel).replace(/"/g, '""') + '"',
          r.pDays,
          r.aDays,
          r.lDays,
          r.attPct + '%'
        ].join(',');
      })
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'monthly-attendance-' + (rangeFromClean || 'from') + '-to-' + (rangeToClean || 'to') + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  });
}

const printReportBtn = document.getElementById('attPrintReportBtn');
if (printReportBtn) {
  printReportBtn.addEventListener('click', function () {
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
}      const classSel = document.getElementById('attClassSel');
      if (classSel) {
        if (selectedClassLabel && !String(selectedClassLabel).includes('undefined')) {
          classSel.value = selectedClassLabel;
        }
        classSel.addEventListener('change', (e) => {
          appState.attSelectedClass = e.target.value;
          window.renderSchoolModule('attendance', container, appState);
        });
      }

      container.querySelectorAll('.att-subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          appState.attActiveTab = btn.getAttribute('data-att-idx') || 'dash';
          window.renderSchoolModule('attendance', container, appState);
        });
      });
                
      container.querySelectorAll('.att-subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          appState.attActiveTab = btn.getAttribute('data-att-idx') || '0';
          window.renderSchoolModule('attendance', container, appState);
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
      const markAllBtn = document.getElementById('attMarkAllBtn');
      if (markAllBtn) {
        markAllBtn.addEventListener('click', () => {
          container.querySelectorAll('select, input[type="text"]').forEach((el) => {
            if (el.tagName === 'SELECT' && el.id !== 'attClassSel' && el.id !== 'attStaffSel') {
              const presentOpt = [...el.options].find((o) => /present|^p$/i.test(o.value || o.text));
              if (presentOpt) el.value = presentOpt.value;
            }
          });
        });
      }

      const saveBtn = document.getElementById('attSaveBtn');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          const dateVal =
            (document.getElementById('attDateSel') && document.getElementById('attDateSel').value) ||
            activeDate;
          const markedBy =
            (document.getElementById('attStaffSel') && document.getElementById('attStaffSel').value) ||
            'Staff';
          const records = [...container.querySelectorAll('tbody tr[data-student-id], tbody tr')].map((tr) => {
            const sel = tr.querySelector('select');
            return {
              student_id: tr.getAttribute('data-student-id') || tr.getAttribute('data-id') || '',
              class_name:
                selectedClassLabel && !String(selectedClassLabel).includes('undefined')
                  ? selectedClassLabel
                  : '',
              status: sel ? sel.value : 'Present'
            };
          }).filter((r) => r.student_id);

          const resp = await fetch('/api/school?action=save_student_attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: dateVal, marked_by: markedBy, records })
          });
          const out = await resp.json();
          alert(out.ok ? out.message : 'Save error: ' + (out.error || 'Failed'));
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
    appState.feePrintPreviewOpen = Boolean(appState.feePrintPreviewOpen);

    const fmtDmy = (val) => {
      if (!val) return '-';
      const s = String(val).trim();
      const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(s);
      if (m) return m[3] + '-' + m[2] + '-' + m[1];
      return s;
    };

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
const alertHistory = ov.alertHistory || ov.notifications || [];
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
        if (!monthMap[m]) monthMap[m] = { net: 0, paid: 0, due: 0, dateLabel: fmtDmy(b.due_date || b.created_at) || m };
        monthMap[m].net += Number(b.net_payable || 0);
        monthMap[m].paid += Number(b.paid_amount || 0);
        monthMap[m].due += Number(b.balance_amount || 0);
      });
      const monthRows = Object.entries(monthMap).map(([m, v]) =>
        '<tr><td><strong>' + m + '</strong></td><td>' + v.dateLabel + '</td><td>' + pkr(v.net) + '</td><td style="color:#059669;font-weight:700;">' + pkr(v.paid) + '</td><td style="color:#dc2626;font-weight:700;">' + pkr(v.due) + '</td></tr>'
      ).join('') || '<tr><td colspan="5">No monthly billing records yet.</td></tr>';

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
            '<table><thead><tr><th>Month</th><th>Due / Date</th><th>Net Fee</th><th>Collected</th><th>Outstanding</th></tr></thead><tbody>' + monthRows + '</tbody></table>' +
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
            '<select name="class_name" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNames.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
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
            '<tr>' +
              '<td><strong>' + fs.class_name + '</strong></td>' +
              '<td>' + (headById[fs.fee_head_id]?.name || fs.fee_head_id) + '</td>' +
              '<td><strong>' + pkr(fs.amount) + '</strong></td>' +
              '<td>' + fs.frequency + '</td>' +
              '<td>' + fmtDmy(fs.effective_date) + '</td>' +
              '<td style="white-space:nowrap;">' +
                '<button type="button" class="fee-edit-struct-btn" data-id="' + fs.id + '" data-amount="' + fs.amount + '" data-frequency="' + fs.frequency + '" data-date="' + String(fs.effective_date || '').slice(0, 10) + '" style="padding:4px 9px;margin-right:6px;border-radius:5px;border:1px solid #1d4ed8;background:#eff6ff;color:#1d4ed8;font-weight:600;cursor:pointer;font-size:12px;">Edit</button>' +
                '<button type="button" class="fee-del-struct-btn" data-id="' + fs.id + '" style="padding:4px 9px;border-radius:5px;border:1px solid #dc2626;background:#fef2f2;color:#dc2626;font-weight:600;cursor:pointer;font-size:12px;">Delete</button>' +
              '</td>' +
            '</tr>'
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
        '<table><thead><tr><th>Bill No</th><th>Month</th><th>Due / Bill Date</th><th>Student</th><th>FN</th><th>Class</th><th>Gross</th><th>Discount</th><th>Prev Due</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
          (filteredBills.slice(0, 60).map((b) => {
            const st = studentById[b.student_id] || {};
            const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
            const billDateStr = fmtDmy(b.due_date || b.created_at) || (b.billing_month ? '01-' + b.billing_month.split('-').reverse().join('-') : '-');
            return '<tr><td><strong>' + b.bill_no + '</strong></td><td>' + b.billing_month + '</td><td>' + billDateStr + '</td><td><strong>' + (st.full_name || '-') + '</strong></td><td>' + fn + '</td><td>' + b.class_name + ' - ' + b.section_name + '</td>' +
              '<td>' + pkr(b.gross_amount) + '</td><td>-' + pkr(b.discount_amount) + '</td><td>' + pkr(b.previous_arrears) + '</td><td><strong>' + pkr(b.net_payable) + '</strong></td>' +
              '<td style="color:#059669;font-weight:700;">' + pkr(b.paid_amount) + '</td><td style="color:#dc2626;font-weight:700;">' + pkr(b.balance_amount) + '</td><td>' + b.status + '</td></tr>';
          }).join('') || '<tr><td colspan="13">No bills generated yet.</td></tr>') +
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
              (stBills.map((b) => '<tr><td>' + b.bill_no + '</td><td>' + b.billing_month + '</td><td>' + fmtDmy(b.due_date) + '</td><td>' + pkr(b.gross_amount) + '</td><td>-' + pkr(b.discount_amount) + '</td><td>' + pkr(b.previous_arrears) + '</td><td><strong>' + pkr(b.net_payable) + '</strong></td><td>' + pkr(b.paid_amount) + '</td><td><strong>' + pkr(b.balance_amount) + '</strong></td><td>' + b.status + '</td></tr>').join('') || '<tr><td colspan="10">No bills found for this student.</td></tr>') +
            '</tbody></table>' +
            '<h4 style="margin-top:16px;">Individual Payment History</h4>' +
            '<table><thead><tr><th>Receipt No</th><th>Date</th><th>Method</th><th>Type</th><th>Allocated Amount</th><th>Status</th></tr></thead><tbody>' +
              (stAllocs.map((al) => {
                const py = payById[al.payment_id] || {};
                return '<tr><td><strong>' + (py.receipt_no || '-') + '</strong></td><td>' + fmtDmy(py.payment_date) + '</td><td>' + (py.payment_method || '-') + '</td><td>' + al.allocation_type + '</td><td><strong>' + pkr(al.allocated_amount) + '</strong></td><td>' + (py.status || 'Posted') + '</td></tr>';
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
            '<tr><td><strong>' + py.receipt_no + '</strong></td><td>' + fmtDmy(py.payment_date) + '</td><td>' + py.payment_method + '</td><td><strong>' + pkr(py.amount_received) + '</strong></td>' +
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
            '<div><strong>Billing Month / Due Date:</strong> ' + latestBill.billing_month + ' | Due: ' + fmtDmy(latestBill.due_date) + '</div>' +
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
          '<button type="button" id="feeDocPreviewBtn" style="padding:8px 14px;border-radius:6px;border:none;background:#475569;color:#fff;font-weight:700;cursor:pointer;">Print Preview</button>' +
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
      const isMonthlyRep = appState.feeReportKey === 'monthly_collection';

      if (appState.feeReportKey === 'refund_rep') {
        repRowsHtml = refunds.map((r) => '<tr><td>' + r.refund_no + '</td><td>' + fmtDmy(r.created_at) + '</td><td>' + (studentById[r.student_id]?.full_name || '-') + '</td><td>' + pkr(r.refund_amount) + '</td><td>' + r.reason + ' (By: ' + r.approved_by + ')</td></tr>').join('') || '<tr><td colspan="5">No refunds recorded.</td></tr>';
      } else if (appState.feeReportKey === 'cancelled_rep') {
        repRowsHtml = payments.filter((p) => p.status === 'Cancelled').map((p) => '<tr><td>' + p.receipt_no + '</td><td>' + fmtDmy(p.payment_date) + '</td><td>' + pkr(p.amount_received) + '</td><td>' + (p.cancelled_reason || '-') + '</td><td>Cancelled</td></tr>').join('') || '<tr><td colspan="5">No cancelled receipts.</td></tr>';
      } else if (appState.feeReportKey === 'discount_rep') {
        repRowsHtml = discounts.map((d) => '<tr><td>' + d.discount_type + '</td><td>' + fmtDmy(d.effective_date) + '</td><td>' + (studentById[d.student_id]?.full_name || familyById[d.family_id]?.family_number || '-') + '</td><td>' + (d.calc_mode === 'percentage' ? d.value + '%' : pkr(d.value)) + '</td><td>' + d.reason + '</td></tr>').join('') || '<tr><td colspan="5">No discounts recorded.</td></tr>';
      } else {
        repRowsHtml = filteredBills.map((b) => {
          const st = studentById[b.student_id] || {};
          const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
          const dateVal = fmtDmy(b.due_date || b.created_at) || (b.billing_month ? '01-' + b.billing_month.split('-').reverse().join('-') : '-');
          return (
            '<tr>' +
              '<td>' + b.bill_no + ' (' + (b.billing_month || '-') + ')</td>' +
              '<td><strong>' + dateVal + '</strong></td>' +
              '<td><strong>' + (st.full_name || '-') + '</strong> [' + fn + '] — ' + b.class_name + ' ' + b.section_name + '</td>' +
              '<td>Paid: ' + pkr(b.paid_amount) + ' / Net: ' + pkr(b.net_payable) + '</td>' +
              '<td>Bal: <strong>' + pkr(b.balance_amount) + '</strong> (' + b.status + ')</td>' +
            '</tr>'
          );
        }).join('') || '<tr><td colspan="5">No records match current filter.</td></tr>';
      }

      const activeRepTitle = reportList.find((x) => x.k === appState.feeReportKey)?.l || 'Fee Report';
      const dateColHeader = isMonthlyRep ? 'Billing / Due Date' : 'Date';

      const previewBannerHtml = appState.feePrintPreviewOpen
        ? '<div class="no-print" style="background:#eff6ff;border:1px solid #93c5fd;border-radius:8px;padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
            '<div style="font-size:12px;font-weight:700;color:#1e3a8a;">Print Preview Active — Neeche diya gaya hissa print/PDF mein aayega.</div>' +
            '<div style="display:flex;gap:8px;">' +
              '<button type="button" id="feeConfirmPrintBtn" style="background:#0f172a;color:#fff;border:none;padding:6px 12px;border-radius:6px;font-weight:700;cursor:pointer;font-size:12px;">Print Now</button>' +
              '<button type="button" id="feeClosePreviewBtn" style="background:#fff;color:#0f172a;border:1px solid #cbd5e1;padding:6px 12px;border-radius:6px;font-weight:700;cursor:pointer;font-size:12px;">Close Preview</button>' +
            '</div>' +
          '</div>'
        : '';

      tabHtml =
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' +
          reportList.map((rp) => {
            const act = appState.feeReportKey === rp.k;
            return '<button type="button" class="fee-rep-btn" data-repkey="' + rp.k + '" style="padding:6px 10px;border-radius:6px;border:1px solid ' + (act ? '#0f172a' : '#cbd5e1') + ';background:' + (act ? '#0f172a' : '#f8fafc') + ';color:' + (act ? '#fff' : '#0f172a') + ';font-size:11px;font-weight:700;cursor:pointer;">' + rp.l + '</button>';
          }).join('') +
        '</div>' +
        '<div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<button type="button" id="feePreviewBtn" style="background:#475569;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">' + (appState.feePrintPreviewOpen ? 'Hide Print Preview' : 'Print Preview') + '</button>' +
          '<button type="button" id="feeRepPrintBtn" style="background:#1d4ed8;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Print / Save PDF</button>' +
          '<button type="button" id="feeRepCsvBtn" style="background:#059669;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Export Excel (CSV)</button>' +
        '</div>' +
        previewBannerHtml +
        '<div id="feePrintableArea" style="' + (appState.feePrintPreviewOpen ? 'border:2px dashed #1d4ed8;border-radius:10px;padding:16px;background:#fff;' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
            '<h4 style="margin:0;">The Learning Zone School — ' + activeRepTitle + '</h4>' +
            '<span style="font-size:12px;color:#475569;font-weight:600;">Generated: ' + todayDDMMYYYY() + '</span>' +
          '</div>' +
          '<table><thead><tr><th>Reference</th><th>' + dateColHeader + '</th><th>Student / Details</th><th>Amounts</th><th>Balance / Status</th></tr></thead><tbody>' + repRowsHtml + '</tbody></table>' +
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
        '<table><thead><tr><th>Refund No</th><th>Date</th><th>Student</th><th>Amount</th><th>Approved By</th><th>Reason</th></tr></thead><tbody>' +
          (refunds.map((r) => '<tr><td><strong>' + r.refund_no + '</strong></td><td>' + fmtDmy(r.created_at) + '</td><td>' + (studentById[r.student_id]?.full_name || '-') + '</td><td><strong>' + pkr(r.refund_amount) + '</strong></td><td>' + r.approved_by + '</td><td>' + r.reason + '</td></tr>').join('') || '<tr><td colspan="6">No refunds/reversals recorded yet.</td></tr>') +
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

    container.querySelectorAll('.fee-edit-struct-btn').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-id');
      const curAmt = b.getAttribute('data-amount') || '';
      const curFreq = b.getAttribute('data-frequency') || 'monthly';
      const curDate = b.getAttribute('data-date') || todayIso;
      const nextAmtRaw = prompt('Enter new Fee Amount (PKR):', curAmt);
      if (nextAmtRaw === null) return;
      const nextAmt = Number(nextAmtRaw);
      if (Number.isNaN(nextAmt) || nextAmt < 0) {
        alert('Please enter a valid non-negative amount.');
        return;
      }
      const nextFreq = prompt('Enter Frequency (monthly / annual / one_time):', curFreq) || curFreq;
      const nextDate = prompt('Enter Effective Date (YYYY-MM-DD):', curDate) || curDate;
      await postFee('update_fee_structure', { id, amount: nextAmt, frequency: nextFreq.trim(), effective_date: nextDate.trim() });
    }));

    container.querySelectorAll('.fee-del-struct-btn').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-id');
      if (!confirm('Are you sure you want to delete this class fee structure?')) return;
      await postFee('delete_fee_structure', { id });
    }));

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
    document.getElementById('feeDocPreviewBtn')?.addEventListener('click', () => {
      appState.feePrintPreviewOpen = !appState.feePrintPreviewOpen;
      rerenderFee();
    });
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
    document.getElementById('feePreviewBtn')?.addEventListener('click', () => {
      appState.feePrintPreviewOpen = !appState.feePrintPreviewOpen;
      rerenderFee();
    });
    document.getElementById('feeConfirmPrintBtn')?.addEventListener('click', () => window.print());
    document.getElementById('feeClosePreviewBtn')?.addEventListener('click', () => {
      appState.feePrintPreviewOpen = false;
      rerenderFee();
    });
    document.getElementById('feeRepPrintBtn')?.addEventListener('click', () => window.print());
    document.getElementById('feeRepCsvBtn')?.addEventListener('click', () => {
      const lines = ['Bill No,Month,Due Date,Student,Class,Gross,Discount,Prev Due,Net,Paid,Balance,Status'];
      filteredBills.forEach((b) => {
        const st = studentById[b.student_id] || {};
        lines.push([b.bill_no, b.billing_month, fmtDmy(b.due_date || b.created_at), st.full_name || '', (b.class_name || '') + ' ' + (b.section_name || ''), b.gross_amount, b.discount_amount, b.previous_arrears, b.net_payable, b.paid_amount, b.balance_amount, b.status].map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(','));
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
        return res.status(403).json({ ok: false, error: 'Permission denied for seat configuration.' });
      }
      const { session_id, class_name, section_name, total_seats, reserved_seats } = req.body || {};
      if (!session_id || !class_name) {
        return res.status(400).json({ ok: false, error: 'Session and class name are required.' });
      }
      const secVal = String(section_name || 'General').trim();
      const { data: existing } = await supabase
        .from('class_seat_capacity')
        .select('id')
        .eq('session_id', session_id)
        .eq('class_name', class_name)
        .eq('section_name', secVal)
        .maybeSingle();

      const rowPayload = {
        session_id,
        class_name: String(class_name).trim(),
        section_name: secVal,
        total_seats: Math.max(0, Number(total_seats || 0)),
        reserved_seats: Math.max(0, Number(reserved_seats || 0)),
        updated_at: new Date().toISOString()
      };

      const query = existing
        ? supabase.from('class_seat_capacity').update(rowPayload).eq('id', existing.id)
        : supabase.from('class_seat_capacity').insert(rowPayload);

      const { data, error } = await query.select().single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, seat: data });
    }

    if (action === 'save_family' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'create_family')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to create Family (FN).' });
      }
      const body = req.body || {};
      if (!body.household_head_name || !body.primary_contact || !body.household_address) {
        return res.status(400).json({ ok: false, error: 'Household head name, primary contact, and address are required.' });
      }
      const waCheck = normalizePkWhatsApp(body.whatsapp_number || body.primary_contact);
      if (!waCheck.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits).' });
      }

      const { data: allFams } = await supabase.from('families').select('family_number');
      let maxNum = 0;
      (allFams || []).forEach((f) => {
        const m = /^FN-(\d+)$/i.exec(String(f.family_number || '').trim());
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      });
      const nextFn = body.family_number && String(body.family_number).trim()
        ? String(body.family_number).trim().toUpperCase()
        : 'FN-' + String(maxNum + 1).padStart(3, '0');

      const { data, error } = await supabase
        .from('families')
        .insert({
          family_number: nextFn,
          household_head_name: String(body.household_head_name).trim(),
          primary_contact: String(body.primary_contact).trim(),
          secondary_contact: String(body.secondary_contact || '').trim(),
          whatsapp_number: waCheck.value,
          household_address: String(body.household_address).trim(),
          guardian_default_name: String(body.guardian_default_name || body.household_head_name).trim(),
          guardian_default_relation: String(body.guardian_default_relation || 'Father').trim(),
          remarks: String(body.remarks || '').trim(),
          created_by: actorName
        })
        .select()
        .single();

      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeAdmissionAudit({ actorName, actorRole, actionType: 'CREATE_FAMILY', entityName: 'families', entityId: data.id, details: data.family_number });
      return res.json({ ok: true, family: data });
    }

    if (action === 'submit_application' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'create_app')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to submit admission application.' });
      }
      const b = req.body || {};
      if (!b.student_full_name || !b.dob || !b.present_address || !b.father_name || !b.father_cnic || !b.father_mobile || !b.mother_name || !b.emergency_contact_name || !b.emergency_relation || !b.emergency_phone) {
        return res.status(400).json({ ok: false, error: 'Please complete all required student, parentage, and emergency fields.' });
      }
      const fMobCheck = normalizePkWhatsApp(b.father_mobile);
      if (!fMobCheck.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid Father Mobile / WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits).' });
      }
      const rawWa = String(b.father_whatsapp || b.whatsapp_number || '').trim();
      const fWaCheck = rawWa ? normalizePkWhatsApp(rawWa) : fMobCheck;
      if (!fWaCheck.valid) {
        return res.status(400).json({ ok: false, error: 'Invalid Father WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX (12 digits).' });
      }
      b.father_mobile = fMobCheck.value;
      b.father_whatsapp = fWaCheck.value;
      b.whatsapp_number = fWaCheck.value;

      if (b.b_form_number) {
        const { data: dupBform } = await supabase
          .from('admission_applications')
          .select('id, application_no, student_full_name')
          .eq('b_form_number', String(b.b_form_number).trim())
          .eq('is_deleted', false)
          .maybeSingle();
        if (dupBform) {
          return res.status(400).json({
            ok: false,
            error: `Duplicate B-Form detected: already used in Application ${dupBform.application_no} (${dupBform.student_full_name}).`
          });
        }
      }

      let familyId = b.family_id || null;
      if (!familyId) {
        const { data: allFams } = await supabase.from('families').select('family_number');
        let maxNum = 0;
        (allFams || []).forEach((f) => {
          const m = /^FN-(\d+)$/i.exec(String(f.family_number || '').trim());
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxNum) maxNum = n;
          }
        });
        const newFn = 'FN-' + String(maxNum + 1).padStart(3, '0');
        const { data: createdFam, error: famErr } = await supabase
          .from('families')
          .insert({
            family_number: newFn,
            household_head_name: String(b.father_name).trim(),
            primary_contact: String(b.father_mobile).trim(),
            secondary_contact: String(b.mother_mobile || '').trim(),
            whatsapp_number: String(b.father_whatsapp || b.father_mobile).trim(),
            household_address: String(b.present_address).trim(),
            guardian_default_name: String(b.guardian_name || b.father_name).trim(),
            guardian_default_relation: String(b.guardian_relation || 'Father').trim(),
            created_by: actorName
          })
          .select()
          .single();
        if (famErr) return res.status(400).json({ ok: false, error: famErr.message });
        familyId = createdFam.id;
      }

      let sessionId = b.session_id || null;
      if (!sessionId) {
        const { data: curSess } = await supabase.from('academic_sessions').select('id').eq('is_current', true).maybeSingle();
        sessionId = curSess?.id || null;
      }

      const appNo = 'ADM-' + new Date().getFullYear() + '-' + String(Math.floor(1000 + Math.random() * 9000));
      const initialStatus = b.test_required ? 'Admission Test Pending' : 'Application Submitted';

      const { data: appRow, error: appErr } = await supabase
        .from('admission_applications')
        .insert({
          application_no: appNo,
          session_id: sessionId,
          family_id: familyId,
          student_full_name: String(b.student_full_name).trim(),
          student_urdu_name: String(b.student_urdu_name || '').trim(),
          gender: b.gender || 'Male',
          dob: b.dob,
          b_form_number: String(b.b_form_number || '').trim(),
          birth_certificate_no: String(b.birth_certificate_no || '').trim(),
          religion: String(b.religion || 'Islam').trim(),
          blood_group: String(b.blood_group || '').trim(),
          present_address: String(b.present_address).trim(),
          permanent_address: String(b.permanent_address || b.present_address).trim(),
          father_name: String(b.father_name).trim(),
          father_cnic: String(b.father_cnic).trim(),
          father_mobile: String(b.father_mobile).trim(),
          father_whatsapp: String(b.father_whatsapp || b.father_mobile).trim(),
          father_occupation: String(b.father_occupation || '').trim(),
          father_email: String(b.father_email || '').trim(),
          mother_name: String(b.mother_name).trim(),
          mother_cnic: String(b.mother_cnic || '').trim(),
          mother_mobile: String(b.mother_mobile || '').trim(),
          mother_occupation: String(b.mother_occupation || '').trim(),
          guardian_name: String(b.guardian_name || '').trim(),
          guardian_relation: String(b.guardian_relation || '').trim(),
          applying_class: String(b.applying_class || 'Play Group').trim(),
          applying_section: String(b.applying_section || 'Butterfly').trim(),
          previous_school_name: String(b.previous_school_name || '').trim(),
          previous_class: String(b.previous_class || '').trim(),
          previous_marks: String(b.previous_marks || '').trim(),
          emergency_contact_name: String(b.emergency_contact_name).trim(),
          emergency_relation: String(b.emergency_relation).trim(),
          emergency_phone: String(b.emergency_phone).trim(),
          test_required: Boolean(b.test_required),
          status: initialStatus,
          created_by: actorName
        })
        .select()
        .single();

      if (appErr) return res.status(400).json({ ok: false, error: appErr.message });

      const checklistItems = [
        'Student Photograph',
        'B-Form Copy',
        'Father CNIC Copy',
        'Mother CNIC Copy',
        'Birth Certificate',
        'Previous Result Card',
        'School Leaving Certificate'
      ];
      await supabase.from('admission_documents').insert(
        checklistItems.map((docType) => ({
          application_id: appRow.id,
          document_type: docType,
          verification_status: 'Pending'
        }))
      );

      await supabase.from('admission_status_history').insert({
        application_id: appRow.id,
        old_status: null,
        new_status: initialStatus,
        remarks: 'Application submitted',
        changed_by: actorName
      });

      await writeAdmissionAudit({ actorName, actorRole, actionType: 'SUBMIT_APPLICATION', entityName: 'admission_applications', entityId: appRow.id, details: appRow.application_no });
      return res.json({ ok: true, application: appRow });
    }

    if (action === 'update_status' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'update_status')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to update application status.' });
      }
      const { application_id, status, remarks } = req.body || {};
      if (!application_id || !status) {
        return res.status(400).json({ ok: false, error: 'Application ID and status are required.' });
      }
      const { data: currentApp, error: getErr } = await supabase
        .from('admission_applications')
        .select('*')
        .eq('id', application_id)
        .single();
      if (getErr || !currentApp) return res.status(404).json({ ok: false, error: 'Application not found.' });

      const { data: updated, error: updErr } = await supabase
        .from('admission_applications')
        .update({ status, remarks: remarks || currentApp.remarks, updated_at: new Date().toISOString() })
        .eq('id', application_id)
        .select()
        .single();
      if (updErr) return res.status(400).json({ ok: false, error: updErr.message });

      await supabase.from('admission_status_history').insert({
        application_id,
        old_status: currentApp.status,
        new_status: status,
        remarks: remarks || `Status changed to ${status}`,
        changed_by: actorName
      });

      await writeAdmissionAudit({ actorName, actorRole, actionType: 'UPDATE_APP_STATUS', entityName: 'admission_applications', entityId: application_id, details: `${currentApp.status} -> ${status}` });
      return res.json({ ok: true, application: updated });
    }

    if (action === 'save_assessment' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'assess')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to record test/interview assessment.' });
      }
      const b = req.body || {};
      if (!b.application_id) return res.status(400).json({ ok: false, error: 'Application ID is required.' });
      const tot = Math.max(1, Number(b.total_marks || 100));
      const obt = Math.max(0, Number(b.obtained_marks || 0));
      const pct = (obt / tot) * 100;
      const resultStatus = pct >= 40 ? 'Passed' : 'Failed';

      const { data: existingTest } = await supabase.from('admission_tests').select('id').eq('application_id', b.application_id).maybeSingle();
      const testPayload = {
        application_id: b.application_id,
        subjects: String(b.subjects || 'English, Math, Urdu').trim(),
        total_marks: tot,
        obtained_marks: obt,
        result_status: resultStatus,
        examiner_name: String(b.examiner_name || actorName).trim(),
        remarks: String(b.remarks || '').trim(),
        updated_at: new Date().toISOString()
      };
      if (existingTest) {
        await supabase.from('admission_tests').update(testPayload).eq('id', existingTest.id);
      } else {
        await supabase.from('admission_tests').insert(testPayload);
      }

      const { data: existingInt } = await supabase.from('admission_interviews').select('id').eq('application_id', b.application_id).maybeSingle();
      const intPayload = {
        application_id: b.application_id,
        interviewer_name: String(b.interviewer_name || 'Principal').trim(),
        final_assessment: String(b.final_assessment || 'Recommended').trim(),
        remarks: String(b.interview_remarks || '').trim(),
        principal_approved: Boolean(b.principal_approved),
        updated_at: new Date().toISOString()
      };
      if (existingInt) {
        await supabase.from('admission_interviews').update(intPayload).eq('id', existingInt.id);
      } else {
        await supabase.from('admission_interviews').insert(intPayload);
      }

      return res.json({ ok: true, result_status: resultStatus });
    }

    if (action === 'update_document' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'docs')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to verify documents.' });
      }
      const b = req.body || {};
      if (!b.application_id || !b.document_type) {
        return res.status(400).json({ ok: false, error: 'Application ID and document type are required.' });
      }
      const { data: existingDoc } = await supabase
        .from('admission_documents')
        .select('id')
        .eq('application_id', b.application_id)
        .eq('document_type', b.document_type)
        .maybeSingle();

      const docPayload = {
        application_id: b.application_id,
        document_type: b.document_type,
        file_name: String(b.file_name || '').trim(),
        verification_status: b.verification_status || 'Verified',
        verified_by: actorName,
        verified_at: new Date().toISOString(),
        remarks: String(b.remarks || '').trim()
      };

      if (existingDoc) {
        await supabase.from('admission_documents').update(docPayload).eq('id', existingDoc.id);
      } else {
        await supabase.from('admission_documents').insert(docPayload);
      }
      return res.json({ ok: true });
    }

    if (action === 'save_fee_record' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'fee')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to manage admission fee challans.' });
      }
      const b = req.body || {};
      if (!b.application_id) return res.status(400).json({ ok: false, error: 'Application ID is required.' });
      const { data: appObj } = await supabase.from('admission_applications').select('*').eq('id', b.application_id).single();
      if (!appObj) return res.status(404).json({ ok: false, error: 'Application not found.' });

      const admFee = Math.max(0, Number(b.admission_fee || 0));
      const tuitionFee = Math.max(0, Number(b.tuition_fee || 0));
      const annualCharges = Math.max(0, Number(b.annual_charges || 0));
      const otherCharges = Math.max(0, Number(b.other_charges || 0));
      const discountAmt = Math.max(0, Number(b.discount_amount || 0));
      const grossAmt = admFee + tuitionFee + annualCharges + otherCharges;
      const netAmt = Math.max(0, grossAmt - discountAmt);

      const { data: existingFee } = await supabase
        .from('admission_fee_records')
        .select('*')
        .eq('application_id', b.application_id)
        .maybeSingle();

      const paidSoFar = Number(existingFee?.amount_paid || 0);
      const remBal = Math.max(0, netAmt - paidSoFar);
      const statusVal = remBal <= 0 && netAmt > 0 ? 'Paid' : paidSoFar > 0 ? 'Partial' : 'Unpaid';
      const challanNo = existingFee?.challan_no || ('CH-' + String(Math.floor(10000 + Math.random() * 90000)));

      const payload = {
        application_id: b.application_id,
        student_id: appObj.student_id || null,
        family_id: appObj.family_id || null,
        challan_no: challanNo,
        admission_fee: admFee,
        tuition_fee: tuitionFee,
        annual_charges: annualCharges,
        other_charges: otherCharges,
        gross_amount: grossAmt,
        discount_amount: discountAmt,
        net_amount: netAmt,
        amount_paid: paidSoFar,
        balance_amount: remBal,
        status: statusVal,
        due_date: b.due_date || new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
        updated_at: new Date().toISOString()
      };

      const { data: savedFee, error: feeErr } = existingFee
        ? await supabase.from('admission_fee_records').update(payload).eq('id', existingFee.id).select().single()
        : await supabase.from('admission_fee_records').insert(payload).select().single();

      if (feeErr) return res.status(400).json({ ok: false, error: feeErr.message });
      return res.json({ ok: true, fee_record: savedFee });
    }

    if (action === 'record_fee_payment' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'fee')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to record fee payment.' });
      }
      const b = req.body || {};
      const amt = Number(b.amount || 0);
      if (!b.fee_record_id || amt <= 0) {
        return res.status(400).json({ ok: false, error: 'Valid fee challan and positive payment amount are required.' });
      }
      const { data: fr } = await supabase.from('admission_fee_records').select('*').eq('id', b.fee_record_id).single();
      if (!fr) return res.status(404).json({ ok: false, error: 'Fee challan not found.' });

      const receiptNo = 'RCP-' + String(Math.floor(100000 + Math.random() * 900000));
      const { data: payRow, error: payErr } = await supabase
        .from('admission_fee_payments')
        .insert({
          fee_record_id: fr.id,
          receipt_no: receiptNo,
          amount: amt,
          payment_method: b.payment_method || 'Cash',
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          reference_no: String(b.reference_no || '').trim(),
          received_by: actorName,
          remarks: String(b.remarks || '').trim()
        })
        .select()
        .single();
      if (payErr) return res.status(400).json({ ok: false, error: payErr.message });

      const newPaid = Number(fr.amount_paid || 0) + amt;
      const newBal = Math.max(0, Number(fr.net_amount || 0) - newPaid);
      const newStatus = newBal <= 0 ? 'Paid' : 'Partial';

      await supabase
        .from('admission_fee_records')
        .update({ amount_paid: newPaid, balance_amount: newBal, status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', fr.id);

      return res.json({ ok: true, payment: payRow, receipt_no: receiptNo });
    }

    if (action === 'confirm_admission' && req.method === 'POST') {
      if (!hasAdmissionPerm(actorRole, 'confirm')) {
        return res.status(403).json({ ok: false, error: 'Permission denied to confirm admission & register student.' });
      }
      const { application_id, class_name, section_name } = req.body || {};
      if (!application_id) return res.status(400).json({ ok: false, error: 'Application ID is required.' });

      const { data: appObj } = await supabase
        .from('admission_applications')
        .select('*')
        .eq('id', application_id)
        .single();
      if (!appObj) return res.status(404).json({ ok: false, error: 'Application not found.' });

      if (appObj.student_id) {
        return res.json({ ok: true, student_id: appObj.student_id, message: 'Student already registered.' });
      }

      const finalClass = String(class_name || appObj.applying_class || 'Play Group').trim();
      const finalSection = String(section_name || appObj.applying_section || 'Butterfly').trim();

      if (appObj.session_id) {
        const { data: seatCfg } = await supabase
          .from('class_seat_capacity')
          .select('*')
          .eq('session_id', appObj.session_id)
          .eq('class_name', finalClass)
          .eq('section_name', finalSection)
          .maybeSingle();

        if (seatCfg && Number(seatCfg.total_seats || 0) > 0) {
          const { count: enrolledCnt } = await supabase
            .from('students')
            .select('id', { count: 'exact', head: true })
            .eq('class_name', finalClass)
            .eq('section_name', finalSection)
            .eq('is_deleted', false);

          const effectiveCap = Math.max(0, Number(seatCfg.total_seats || 0) - Number(seatCfg.reserved_seats || 0));
          if (Number(enrolledCnt || 0) >= effectiveCap) {
            return res.status(400).json({
              ok: false,
              error: `Seat capacity full for ${finalClass} - ${finalSection} (${enrolledCnt}/${effectiveCap} available).`
            });
          }
        }
      }

      const { data: allSt } = await supabase.from('students').select('student_code, admission_no');
      let maxCode = 0;
      (allSt || []).forEach((s) => {
        const m = /^STU-(\d+)$/i.exec(String(s.student_code || '').trim());
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxCode) maxCode = n;
        }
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
          religion: appObj.religion,
          blood_group: appObj.blood_group,
          class_name: finalClass,
          section_name: finalSection,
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
        father_occupation: appObj.father_occupation,
        father_email: appObj.father_email,
        mother_name: appObj.mother_name,
        mother_cnic: appObj.mother_cnic,
        mother_mobile: appObj.mother_mobile,
        mother_occupation: appObj.mother_occupation,
        guardian_name: appObj.guardian_name,
        guardian_relation: appObj.guardian_relation,
        emergency_contact_name: appObj.emergency_contact_name,
        emergency_relation: appObj.emergency_relation,
        emergency_phone: appObj.emergency_phone
      });

      if (appObj.session_id) {
        await supabase.from('student_enrollments').insert({
          student_id: createdStudent.id,
          session_id: appObj.session_id,
          class_name: finalClass,
          section_name: finalSection,
          status: 'Enrolled'
        });
      }

      await supabase
        .from('admission_applications')
        .update({
          student_id: createdStudent.id,
          status: 'Admission Confirmed',
          confirmed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', appObj.id);

      await supabase
        .from('admission_fee_records')
        .update({ student_id: createdStudent.id, updated_at: new Date().toISOString() })
        .eq('application_id', appObj.id);

      await supabase.from('admission_status_history').insert({
        application_id: appObj.id,
        old_status: appObj.status,
        new_status: 'Admission Confirmed',
        remarks: `Registered as ${studentCode} (${admNo}) in ${finalClass} - ${finalSection}`,
        changed_by: actorName
      });

      await writeAdmissionAudit({ actorName, actorRole, actionType: 'CONFIRM_ADMISSION', entityName: 'students', entityId: createdStudent.id, details: `${studentCode} (${appObj.student_full_name})` });
      return res.json({ ok: true, student: createdStudent });
    }

    return res.status(404).json({ ok: false, error: `Unknown admission action: ${action}` });
  } catch (err) {
    console.error('Admission API error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Admission server error' });
  }
});

// ============================================================================
// FEE MANAGEMENT MODULE BACKEND API (/api/fee/:action)
// ============================================================================
const FEE_ROLES = new Set(['Admin', 'Principal', 'Accountant', 'Admission Officer', 'Teacher']);

function canFeeAccess(role, actionName) {
  const r = FEE_ROLES.has(role) ? role : 'Accountant';
  if (actionName === 'overview') return true;
  if (r === 'Admin' || r === 'Accountant') return true;
  if (r === 'Principal') {
    return ['save_discount', 'waive_late_fee', 'cancel_or_refund', 'save_fee_structure', 'update_fee_structure', 'delete_fee_structure', 'save_fee_head', 'toggle_fee_head'].includes(actionName);
  }
  if (r === 'Admission Officer') {
    return ['collect_payment', 'send_notification'].includes(actionName);
  }
  return false;
}

async function recalculateStudentFeeAccount(studentId) {
  if (!supabase || !studentId) return;
  const { data: stBills } = await supabase
    .from('fee_bills')
    .select('*')
    .eq('student_id', studentId)
    .neq('status', 'Cancelled');

  const list = stBills || [];
  const totalBilled = list.reduce((s, b) => s + Number(b.gross_amount || 0), 0);
  const totalDiscount = list.reduce((s, b) => s + Number(b.discount_amount || 0), 0);
  const totalLateFee = list.reduce((s, b) => s + (b.late_fee_waived ? 0 : Number(b.late_fee_amount || 0)), 0);
  const totalNet = list.reduce((s, b) => s + Number(b.net_payable || 0), 0);
  const totalPaid = list.reduce((s, b) => s + Number(b.paid_amount || 0), 0);
  const totalBalance = list.reduce((s, b) => s + Number(b.balance_amount || 0), 0);

  const { data: stRow } = await supabase.from('students').select('family_id').eq('id', studentId).maybeSingle();
  const status =
    totalBalance <= 0 && totalNet > 0
      ? 'Paid'
      : totalPaid > 0
      ? 'Partially Paid'
      : list.some((b) => b.status === 'Overdue')
      ? 'Overdue'
      : 'Unpaid';

  const { data: existingAcc } = await supabase
    .from('student_fee_accounts')
    .select('id')
    .eq('student_id', studentId)
    .maybeSingle();

  const accPayload = {
    student_id: studentId,
    family_id: stRow?.family_id || null,
    total_billed: totalBilled,
    total_discount: totalDiscount,
    total_late_fee: totalLateFee,
    total_net_payable: totalNet,
    total_paid: totalPaid,
    outstanding_balance: totalBalance,
    status,
    updated_at: new Date().toISOString()
  };

  if (existingAcc) {
    await supabase.from('student_fee_accounts').update(accPayload).eq('id', existingAcc.id);
  } else {
    await supabase.from('student_fee_accounts').insert(accPayload);
  }
}

async function writeFeeAudit({ actorName, actorRole, actionType, entityId, details }) {
  if (!supabase) return;
  try {
    await supabase.from('activity_logs').insert({
      actor_name: actorName || actorRole || 'Accountant',
      actor_role: actorRole || 'Accountant',
      action_type: actionType,
      entity_name: 'fee_management',
      entity_id: String(entityId || ''),
      details: String(details || '')
    });
  } catch (_) {}
}

app.all('/api/fee/:action', async (req, res) => {
  const action = String(req.params.action || '').trim();
  const actorRole = String(req.headers['x-user-role'] || req.body?.actor_role || 'Accountant').trim();
  const actorName = String(req.headers['x-user-name'] || req.body?.actor_name || actorRole).trim();

  if (!supabase) {
    return res.status(500).json({ ok: false, error: 'Supabase is not configured.' });
  }
  if (!canFeeAccess(actorRole, action)) {
    return res.status(403).json({ ok: false, error: `Role "${actorRole}" does not have permission for ${action}.` });
  }

  try {
    if (action === 'overview' && req.method === 'GET') {
      const [
        sessionsRes,
        familiesRes,
        studentsRes,
        parentageRes,
        headsRes,
        structRes,
        accRes,
        billsRes,
        payRes,
        allocRes,
        discRes,
        adjRes,
        refRes,
        notifRes
      ] = await Promise.all([
        supabase.from('academic_sessions').select('*').order('opening_date', { ascending: false }),
        supabase.from('families').select('*').eq('is_deleted', false).order('family_number', { ascending: true }),
        supabase.from('students').select('*').eq('is_deleted', false).order('full_name', { ascending: true }),
        supabase.from('student_parentage').select('*'),
supabase.from('fee_heads').select('*').eq('is_active', true).order('sort_order', { ascending: true }),        
      supabase.from('class_fee_structures').select('*').order('created_at', { ascending: true }),
        supabase.from('student_fee_accounts').select('*'),
        supabase.from('fee_bills').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_payments').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_payment_allocations').select('*'),
        supabase.from('fee_discounts').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_adjustments').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_refunds').select('*').order('created_at', { ascending: false }),
        supabase.from('fee_notifications').select('*').order('created_at', { ascending: false }).limit(100)
      ]);
const classIdToName = {
  '7fa357b9-0f1f-49e9-a227-e6ea56f2bb4a': 'Play Group',
  '6b557c63-9700-4700-abe1-2361bd300966': 'Nursery',
  'cf2e7db2-6781-464c-beb6-c18ab9727df9': 'Prep',
  '3a3fe92e-061b-47b6-a29f-cc59a9dfb6ad': 'Grade 1',
  'a3664e14-a998-48fe-8266-7d7b7063ef98': 'Grade 2',
  '10c62feb-addd-4e93-9b05-b146ec73ea61': 'Grade 3',
  'cb7819d7-03e6-4353-acba-ac8eb3fac2f1': 'Grade 4',
  '5db0cc2c-30ad-46b9-9861-f4dc6331dfca': 'Grade 5',
  '94f45e7a-0153-444d-aaf5-3445f1257f82': 'Grade 6',
  'cca0a951-3085-4eae-a4cf-89a66ffc1ee4': 'Grade 7',
  '38bceaaf-3687-4e7d-9efa-aad41822a899': 'Pre-9th',
  'a0e73e7a-3335-4903-9237-b2eea1bc28b0': '9th',
  'e592cf82-20aa-4d98-8511-4c751774fe5b': '10th'
};

const headsList = headsRes?.data || [];
const headById = Object.fromEntries(headsList.map((h) => [h.id, h]));

const enrichedStructures = (structRes?.data || []).map((row) => {
  const head = headById[row.fee_head_id] || {};
  const classLabel = row.class_name || classIdToName[row.class_id] || row.class_id;
  return {
    ...row,
    class_name: classLabel,
    className: classLabel,
    class: classLabel,
    fee_head_name: head.name || row.fee_head_id,
    frequency: row.frequency || head.charge_type || 'monthly'
  };
});
      return res.json({
        ok: true,
        sessions: sessionsRes.data || [],
        families: familiesRes.data || [],
        students: studentsRes.data || [],
        parentage: parentageRes.data || [],
        feeHeads: headsRes.data || [],
       feeStructures: enrichedStructures,
        accounts: accRes.data || [],
        bills: billsRes.data || [],
        payments: payRes.data || [],
        allocations: allocRes.data || [],
        discounts: discRes.data || [],
        adjustments: adjRes.data || [],
        refunds: refRes.data || [],
        notifications: notifRes.data || []
      });
    }

    if (action === 'save_fee_head' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.name) return res.status(400).json({ ok: false, error: 'Fee head name is required.' });
      const code = String(b.code || b.name).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24);
      const { data, error } = await supabase
        .from('fee_heads')
        .upsert(
          {
       code,
       name: String(b.name).trim(),
       charge_type: b.charge_type || 'recurring',
       default_amount: Math.max(0, Number(b.default_amount || 0)),
       is_active: b.is_active !== false
     },
          { onConflict: 'code' }
        )
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeFeeAudit({ actorName, actorRole, actionType: 'SAVE_FEE_HEAD', entityId: data.id, details: `${data.code} (${data.name})` });
      return res.json({ ok: true, fee_head: data });
    }
if (action === 'seed_monthly_fee_structures' && req.method === 'POST') {
  const academicYearId = req.body?.academic_year_id || 'ec8ba4ff-9547-45b8-811c-0193dac98114';
  const monthlyHeadId = req.body?.fee_head_id || '70718a09-89f7-4370-a2cd-f3a00d357b45';

  const monthlyRates = [
    { class_id: '7fa357b9-0f1f-49e9-a227-e6ea56f2bb4a', amount: 1400 }, // Play Group
    { class_id: '6b557c63-9700-4700-abe1-2361bd300966', amount: 1400 }, // Nursery
    { class_id: 'cf2e7db2-6781-464c-beb6-c18ab9727df9', amount: 1400 }, // Prep
    { class_id: '3a3fe92e-061b-47b6-a29f-cc59a9dfb6ad', amount: 1400 }, // Grade 1
    { class_id: 'a3664e14-a998-48fe-8266-7d7b7063ef98', amount: 1500 }, // Grade 2
    { class_id: '10c62feb-addd-4e93-9b05-b146ec73ea61', amount: 1500 }, // Grade 3
    { class_id: 'cb7819d7-03e6-4353-acba-ac8eb3fac2f1', amount: 1500 }, // Grade 4
    { class_id: '5db0cc2c-30ad-46b9-9861-f4dc6331dfca', amount: 1500 }, // Grade 5
    { class_id: '94f45e7a-0153-444d-aaf5-3445f1257f82', amount: 1600 }, // Grade 6
    { class_id: 'cca0a951-3085-4eae-a4cf-89a66ffc1ee4', amount: 1700 }, // Grade 7
    { class_id: '38bceaaf-3687-4e7d-9efa-aad41822a899', amount: 2000 }, // Pre-9th
    { class_id: 'a0e73e7a-3335-4903-9237-b2eea1bc28b0', amount: 2200 }, // 9th
    { class_id: 'e592cf82-20aa-4d98-8511-4c751774fe5b', amount: 2200 }  // 10th
  ];

  for (const item of monthlyRates) {
    const { data: existing, error: selErr } = await supabase
      .from('class_fee_structures')
      .select('id')
      .eq('class_id', item.class_id)
      .eq('academic_year_id', academicYearId)
      .eq('fee_head_id', monthlyHeadId)
      .limit(1);

    if (selErr) return res.status(400).json({ ok: false, error: selErr.message });

    if (existing && existing.length > 0) {
      const { error: updErr } = await supabase
        .from('class_fee_structures')
        .update({ amount: item.amount })
        .eq('id', existing[0].id);
      if (updErr) return res.status(400).json({ ok: false, error: updErr.message });
    } else {
      const { error: insErr } = await supabase
        .from('class_fee_structures')
        .insert({
          class_id: item.class_id,
          academic_year_id: academicYearId,
          fee_head_id: monthlyHeadId,
          amount: item.amount
        });
      if (insErr) return res.status(400).json({ ok: false, error: insErr.message });
    }
  }

  return res.json({ ok: true, message: 'Monthly fee structures saved for all classes.' });
}

if (action === 'update_class_fee_structure' && req.method === 'POST') {
  const b = req.body || {};
  if (!b.id) return res.status(400).json({ ok: false, error: 'ID is required.' });

  const payload = {};
  if (b.class_id !== undefined) payload.class_id = b.class_id;
  if (b.academic_year_id !== undefined) payload.academic_year_id = b.academic_year_id;
  if (b.fee_head_id !== undefined) payload.fee_head_id = b.fee_head_id;
  if (b.amount !== undefined) payload.amount = Math.max(0, Number(b.amount || 0));

  const { data, error } = await supabase
    .from('class_fee_structures')
    .update(payload)
    .eq('id', b.id)
    .select()
    .single();

  if (error) return res.status(400).json({ ok: false, error: error.message });
  return res.json({ ok: true, fee_structure: data });
}

if (action === 'delete_class_fee_structure' && req.method === 'POST') {
  const b = req.body || {};
  if (!b.id) return res.status(400).json({ ok: false, error: 'ID is required.' });

  const { error } = await supabase
    .from('class_fee_structures')
    .delete()
    .eq('id', b.id);

  if (error) return res.status(400).json({ ok: false, error: error.message });
  return res.json({ ok: true, deleted_id: b.id });
}
    if (action === 'toggle_fee_head' && req.method === 'POST') {
      const { id, is_active } = req.body || {};
      if (!id) return res.status(400).json({ ok: false, error: 'Fee head ID required.' });
      const { data, error } = await supabase
        .from('fee_heads')
        .update({ is_active: Boolean(is_active), updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, fee_head: data });
    }
if (action === 'save_fee_structure' && req.method === 'POST') {
  const b = req.body || {};
  const classNameToId = {
    'Play Group': '7fa357b9-0f1f-49e9-a227-e6ea56f2bb4a',
    'Nursery': '6b557c63-9700-4700-abe1-2361bd300966',
    'Prep': 'cf2e7db2-6781-464c-beb6-c18ab9727df9',
    'KG': 'cf2e7db2-6781-464c-beb6-c18ab9727df9',
    'Grade 1': '3a3fe92e-061b-47b6-a29f-cc59a9dfb6ad',
    'Grade 2': 'a3664e14-a998-48fe-8266-7d7b7063ef98',
    'Grade 3': '10c62feb-addd-4e93-9b05-b146ec73ea61',
    'Grade 4': 'cb7819d7-03e6-4353-acba-ac8eb3fac2f1',
    'Grade 5': '5db0cc2c-30ad-46b9-9861-f4dc6331dfca',
    'Grade 6': '94f45e7a-0153-444d-aaf5-3445f1257f82',
    'Grade 7': 'cca0a951-3085-4eae-a4cf-89a66ffc1ee4',
    'Pre-9th': '38bceaaf-3687-4e7d-9efa-aad41822a899',
    '9th': 'a0e73e7a-3335-4903-9237-b2eea1bc28b0',
    'Class 9th': 'a0e73e7a-3335-4903-9237-b2eea1bc28b0',
    '10th': 'e592cf82-20aa-4d98-8511-4c751774fe5b',
    'Class 10th': 'e592cf82-20aa-4d98-8511-4c751774fe5b'
  };

  const resolvedClassId =
    b.class_id ||
    classNameToId[String(b.class_name || '').trim()] ||
    null;
  const academicYearId =
    b.academic_year_id ||
    b.session_id ||
    'ec8ba4ff-9547-45b8-811c-0193dac98114';
  const feeHeadId = b.fee_head_id;
  const amount = Number(b.amount);

  if (!resolvedClassId || !feeHeadId || Number.isNaN(amount) || amount < 0) {
    return res.status(400).json({ ok: false, error: 'Class, fee head, and valid amount are required.' });
  }

  const { data, error } = await supabase
    .from('class_fee_structures')
    .insert({
      class_id: resolvedClassId,
      academic_year_id: academicYearId,
      fee_head_id: feeHeadId,
      amount
    })
    .select()
    .single();

  if (error) return res.status(400).json({ ok: false, error: error.message });
  await writeFeeAudit({
    actorName,
    actorRole,
    actionType: 'SAVE_FEE_STRUCTURE',
    entityId: data.id,
    details: `${b.class_name || resolvedClassId}: ${data.amount}`
  });
  return res.json({ ok: true, structure: data });
}
    if (action === 'update_fee_structure' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.id) return res.status(400).json({ ok: false, error: 'Fee structure ID is required.' });
      const amt = Number(b.amount);
      if (Number.isNaN(amt) || amt < 0) {
        return res.status(400).json({ ok: false, error: 'Valid non-negative fee amount is required.' });
      }
      const patch = { amount: amt };
      if (b.frequency) patch.frequency = String(b.frequency).trim();
      if (b.effective_date) patch.effective_date = String(b.effective_date).trim();

      const { data, error } = await supabase
        .from('class_fee_structures')
        .update(patch)
        .eq('id', b.id)
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeFeeAudit({ actorName, actorRole, actionType: 'UPDATE_FEE_STRUCTURE', entityId: data.id, details: `${data.class_name}: ${data.amount}` });
      return res.json({ ok: true, structure: data });
    }

    if (action === 'delete_fee_structure' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.id) return res.status(400).json({ ok: false, error: 'Fee structure ID is required.' });
      const { error } = await supabase
        .from('class_fee_structures')
        .delete()
        .eq('id', b.id);
      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeFeeAudit({ actorName, actorRole, actionType: 'DELETE_FEE_STRUCTURE', entityId: b.id, details: `Deleted structure ${b.id}` });
      return res.json({ ok: true, deletedId: b.id });
    }
// ==========================================
// ATTENDANCE & REPORTS MODULE ENDPOINTS
// ==========================================

if (action === 'get_attendance_bundle') {
  const targetDate = req.query.date || req.body?.date || new Date().toISOString().slice(0, 10);

  const [studentsRes, familiesRes, staffRes, stuAttRes, staffAttRes, leavesRes] = await Promise.all([
    supabase.from('students').select('*').eq('is_deleted', false).order('full_name', { ascending: true }),
    supabase.from('families').select('*').eq('is_deleted', false),
    supabase.from('staff').select('*').order('full_name', { ascending: true }),
    supabase.from('student_attendance').select('*').eq('attendance_date', targetDate),
    supabase.from('staff_attendance').select('*').eq('attendance_date', targetDate),
    supabase.from('leave_requests').select('*').order('created_at', { ascending: false })
  ]);

  // Last 7 days attendance for Weekly Trend & 3+ Days Consecutive Absent Tracker
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const { data: recentAtt } = await supabase
    .from('student_attendance')
    .select('*')
    .gte('attendance_date', sevenDaysAgo)
    .lte('attendance_date', targetDate);

  return res.json({
    ok: true,
    date: targetDate,
    students: studentsRes.data || [],
    families: familiesRes.data || [],
    staff: staffRes.data || [],
    studentAttendance: stuAttRes.data || [],
    staffAttendance: staffAttRes.data || [],
    leaves: leavesRes.data || [],
    recentAttendance: recentAtt || []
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

if (action === 'save_staff_attendance' && req.method === 'POST') {
  const { date, records } = req.body || {};
  if (!date || !Array.isArray(records)) {
    return res.status(400).json({ ok: false, error: 'Date and records array are required.' });
  }

  const rows = records.map((r) => ({
    staff_id: r.staff_id,
    attendance_date: date,
    status: r.status || 'Present',
    time_in: r.time_in || '',
    remarks: r.remarks || ''
  }));

  const { error } = await supabase
    .from('staff_attendance')
    .upsert(rows, { onConflict: 'staff_id,attendance_date' });

  if (error) return res.status(400).json({ ok: false, error: error.message });
  return res.json({ ok: true, message: 'Staff attendance saved.' });
}

if (action === 'save_leave_request' && req.method === 'POST') {
  const b = req.body || {};
  const { error } = await supabase.from('leave_requests').insert({
    requester_type: b.requester_type || 'student',
    person_id: b.person_id,
    person_name: b.person_name || '',
    class_or_role: b.class_or_role || '',
    from_date: b.from_date,
    to_date: b.to_date || b.from_date,
    reason: b.reason || '',
    status: 'Pending'
  });

  if (error) return res.status(400).json({ ok: false, error: error.message });
  return res.json({ ok: true, message: 'Leave request submitted.' });
}

if (action === 'update_leave_status' && req.method === 'POST') {
  const { id, status } = req.body || {};
  if (!id || !status) return res.status(400).json({ ok: false, error: 'Leave ID and status required.' });

  const { error } = await supabase
    .from('leave_requests')
    .update({ status })
    .eq('id', id);

  if (error) return res.status(400).json({ ok: false, error: error.message });
  return res.json({ ok: true, message: `Leave marked as ${status}.` });
}
    if (action === 'generate_monthly_bills' && req.method === 'POST') {
      const b = req.body || {};
      const billingMonth = String(b.billing_month || '').trim();
      const dueDate = String(b.due_date || '').trim();
      if (!/^\d{4}-\d{2}$/.test(billingMonth) || !dueDate) {
        return res.status(400).json({ ok: false, error: 'Valid billing month (YYYY-MM) and due date are required.' });
      }

      let stQuery = supabase.from('students').select('*').eq('is_deleted', false);
      if (!b.include_inactive) stQuery = stQuery.eq('status', 'Active');
      if (b.scope === 'class' && b.class_name) stQuery = stQuery.eq('class_name', b.class_name);
      if (b.scope === 'section' && b.section_name) stQuery = stQuery.eq('section_name', b.section_name);
      if (b.scope === 'student' && b.student_id) stQuery = stQuery.eq('id', b.student_id);

      const { data: targetStudents, error: stErr } = await stQuery;
      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      const [{ data: structs }, { data: heads }, { data: allDiscounts }, { data: existingBills }] = await Promise.all([
        supabase.from('class_fee_structures').select('*').eq('is_active', true),
        supabase.from('fee_heads').select('*').eq('is_active', true),
        supabase.from('fee_discounts').select('*').eq('is_active', true),
        supabase.from('fee_bills').select('student_id, billing_month, status').eq('billing_month', billingMonth)
      ]);

      const activeHeadIds = new Set((heads || []).map((h) => h.id));
      const dupSet = new Set(
        (existingBills || [])
          .filter((x) => x.status !== 'Cancelled')
          .map((x) => `${x.student_id}::${x.billing_month}`)
      );

      let createdCount = 0;
      let skippedCount = 0;
      const addCharges = Math.max(0, Number(b.additional_charges || 0));

      for (const st of targetStudents || []) {
        if (dupSet.has(`${st.id}::${billingMonth}`)) {
          skippedCount += 1;
          continue;
        }

        const classStructs = (structs || []).filter(
          (fs) => fs.class_name === st.class_name && activeHeadIds.has(fs.fee_head_id) && fs.frequency === 'monthly'
        );
        const baseMonthly = classStructs.reduce((s, fs) => s + Number(fs.amount || 0), 0);
        const grossAmount = baseMonthly + addCharges;

        const stDiscs = (allDiscounts || []).filter(
          (d) =>
            (d.scope === 'individual' && d.student_id === st.id) ||
            (d.scope === 'family_policy' && st.family_id && d.family_id === st.family_id)
        );
        let discountAmount = 0;
        for (const d of stDiscs) {
          if (d.calc_mode === 'percentage') {
            discountAmount += (grossAmount * Number(d.value || 0)) / 100;
          } else {
            discountAmount += Number(d.value || 0);
          }
        }
        discountAmount = Math.min(grossAmount, Math.round(discountAmount * 100) / 100);

        let prevArrears = 0;
        if (b.carry_forward_arrears !== false) {
          const { data: priorBills } = await supabase
            .from('fee_bills')
            .select('id, balance_amount, billing_month, status')
            .eq('student_id', st.id)
            .lt('billing_month', billingMonth)
            .neq('status', 'Cancelled');

          for (const pb of priorBills || []) {
            const rem = Number(pb.balance_amount || 0);
            if (rem > 0) {
              prevArrears += rem;
              await supabase.from('fee_bills').update({ balance_amount: 0, status: 'Carried Forward' }).eq('id', pb.id);
            }
          }
        }

        const netPayable = Math.max(0, grossAmount - discountAmount + prevArrears);
        const billNo = `BILL-${billingMonth.replace('-', '')}-${String(Math.floor(10000 + Math.random() * 90000))}`;

        const { data: createdBill, error: bErr } = await supabase
          .from('fee_bills')
          .insert({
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
            status: netPayable <= 0 ? 'Paid' : 'Unpaid',
            notes: String(b.additional_charges_label || '').trim(),
            created_by: actorName
          })
          .select()
          .single();

        if (!bErr && createdBill) {
          createdCount += 1;
          for (const fs of classStructs) {
            await supabase.from('fee_bill_items').insert({
              bill_id: createdBill.id,
              fee_head_id: fs.fee_head_id,
              description: `${fs.frequency} fee`,
              amount: Number(fs.amount || 0)
            });
          }
          if (addCharges > 0) {
            await supabase.from('fee_bill_items').insert({
              bill_id: createdBill.id,
              fee_head_id: null,
              description: String(b.additional_charges_label || 'Additional Charge').trim(),
              amount: addCharges
            });
          }
          await recalculateStudentFeeAccount(st.id);
        }
      }

      await writeFeeAudit({ actorName, actorRole, actionType: 'GENERATE_BILLS', entityId: billingMonth, details: `Created: ${createdCount}, Skipped: ${skippedCount}` });
      return res.json({ ok: true, created_count: createdCount, skipped_count: skippedCount });
    }

    if (action === 'collect_payment' && req.method === 'POST') {
      const b = req.body || {};
      const amtReceived = Number(b.amount_received || 0);
      if (amtReceived <= 0) {
        return res.status(400).json({ ok: false, error: 'Amount received must be greater than zero.' });
      }

      if (b.idempotency_key) {
        const { data: dupPay } = await supabase
          .from('fee_payments')
          .select('*')
          .eq('idempotency_key', String(b.idempotency_key).trim())
          .maybeSingle();
        if (dupPay) {
          return res.json({ ok: true, payment: dupPay, duplicate_prevented: true });
        }
      }

      const receiptNo = 'RCP-' + new Date().getFullYear() + '-' + String(Math.floor(100000 + Math.random() * 900000));
      const { data: payRow, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_no: receiptNo,
          idempotency_key: b.idempotency_key ? String(b.idempotency_key).trim() : null,
          family_id: b.family_id || null,
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          amount_received: amtReceived,
          payment_method: b.payment_method || 'Cash',
          transaction_ref: String(b.transaction_ref || '').trim(),
          status: 'Posted',
          received_by: String(b.received_by || actorName).trim(),
          remarks: String(b.remarks || '').trim()
        })
        .select()
        .single();

      if (pErr) return res.status(400).json({ ok: false, error: pErr.message });

      const allocList = Array.isArray(b.allocations) && b.allocations.length
        ? b.allocations
        : [{ student_id: b.student_id, bill_id: b.bill_id || null, allocated_amount: amtReceived, allocation_type: b.allocation_type || 'bill_payment' }];

      const touchedStudents = new Set();

      for (const al of allocList) {
        const sid = al.student_id;
        let remToAllocate = Number(al.allocated_amount || 0);
        if (!sid || remToAllocate <= 0) continue;
        touchedStudents.add(sid);

        if (al.bill_id) {
          const { data: targetBill } = await supabase.from('fee_bills').select('*').eq('id', al.bill_id).maybeSingle();
          if (targetBill) {
            const applyAmt = Math.min(remToAllocate, Math.max(0, Number(targetBill.balance_amount || 0)));
            const newPaid = Number(targetBill.paid_amount || 0) + applyAmt;
            const newBal = Math.max(0, Number(targetBill.net_payable || 0) - newPaid);
            const newStatus = newBal <= 0 ? 'Paid' : 'Partially Paid';
            await supabase.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newStatus }).eq('id', targetBill.id);
            await supabase.from('fee_payment_allocations').insert({
              payment_id: payRow.id,
              student_id: sid,
              bill_id: targetBill.id,
              allocated_amount: applyAmt > 0 ? applyAmt : remToAllocate,
              allocation_type: al.allocation_type || 'bill_payment'
            });
            remToAllocate -= applyAmt;
          }
        }

        if (remToAllocate > 0) {
          const { data: openBills } = await supabase
            .from('fee_bills')
            .select('*')
            .eq('student_id', sid)
            .gt('balance_amount', 0)
            .neq('status', 'Cancelled')
            .order('billing_month', { ascending: true });

          for (const ob of openBills || []) {
            if (remToAllocate <= 0) break;
            const curBal = Number(ob.balance_amount || 0);
            const take = Math.min(remToAllocate, curBal);
            const newPaid = Number(ob.paid_amount || 0) + take;
            const newBal = Math.max(0, Number(ob.net_payable || 0) - newPaid);
            const newStatus = newBal <= 0 ? 'Paid' : 'Partially Paid';
            await supabase.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newStatus }).eq('id', ob.id);
            await supabase.from('fee_payment_allocations').insert({
              payment_id: payRow.id,
              student_id: sid,
              bill_id: ob.id,
              allocated_amount: take,
              allocation_type: al.allocation_type || 'bill_payment'
            });
            remToAllocate -= take;
          }

          if (remToAllocate > 0) {
            await supabase.from('fee_payment_allocations').insert({
              payment_id: payRow.id,
              student_id: sid,
              bill_id: null,
              allocated_amount: remToAllocate,
              allocation_type: 'advance'
            });
          }
        }
      }

      for (const sid of touchedStudents) {
        await recalculateStudentFeeAccount(sid);
      }

      await writeFeeAudit({ actorName, actorRole, actionType: 'COLLECT_PAYMENT', entityId: payRow.id, details: `${receiptNo} — PKR ${amtReceived}` });
      return res.json({ ok: true, payment: payRow, receipt_no: receiptNo });
    }

    if (action === 'save_discount' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.reason || !b.approved_by || Number(b.value || 0) <= 0) {
        return res.status(400).json({ ok: false, error: 'Discount value, reason, and approver are required.' });
      }
      const { data, error } = await supabase
        .from('fee_discounts')
        .insert({
          scope: b.scope || 'individual',
          student_id: b.student_id || null,
          family_id: b.family_id || null,
          discount_type: b.discount_type || 'Special Discount',
          calc_mode: b.calc_mode || 'fixed',
          value: Number(b.value || 0),
          billing_frequency: b.billing_frequency || 'monthly',
          reason: String(b.reason).trim(),
          approved_by: String(b.approved_by).trim(),
          effective_date: b.effective_date || new Date().toISOString().slice(0, 10),
          expiry_date: b.expiry_date || null,
          is_active: true
        })
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      await writeFeeAudit({ actorName, actorRole, actionType: 'SAVE_DISCOUNT', entityId: data.id, details: `${data.discount_type} (${data.value}) approved by ${data.approved_by}` });
      return res.json({ ok: true, discount: data });
    }

    if (action === 'save_adjustment' && req.method === 'POST') {
      const b = req.body || {};
      const amt = Number(b.amount || 0);
      if (!b.student_id || amt <= 0 || !b.reason || !b.approved_by) {
        return res.status(400).json({ ok: false, error: 'Student, positive amount, reason, and approver are required.' });
      }
      const adjType = b.adjustment_type || 'arrears_carryforward';

      const { data: adjRow, error: aErr } = await supabase
        .from('fee_adjustments')
        .insert({
          student_id: b.student_id,
          bill_id: b.bill_id || null,
          adjustment_type: adjType,
          amount: amt,
          reason: String(b.reason).trim(),
          approved_by: String(b.approved_by).trim()
        })
        .select()
        .single();
      if (aErr) return res.status(400).json({ ok: false, error: aErr.message });

      let targetBill = null;
      if (b.bill_id) {
        const { data: tb } = await supabase.from('fee_bills').select('*').eq('id', b.bill_id).maybeSingle();
        targetBill = tb;
      } else {
        const { data: latestList } = await supabase
          .from('fee_bills')
          .select('*')
          .eq('student_id', b.student_id)
          .neq('status', 'Cancelled')
          .order('created_at', { ascending: false })
          .limit(1);
        targetBill = (latestList && latestList[0]) || null;
      }

      if (targetBill) {
        let newPrev = Number(targetBill.previous_arrears || 0);
        let newDisc = Number(targetBill.discount_amount || 0);
        if (adjType === 'arrears_carryforward' || adjType === 'debit') {
          newPrev += amt;
        } else if (adjType === 'credit') {
          newDisc += amt;
        }
        const newNet = Math.max(0, Number(targetBill.gross_amount || 0) - newDisc + newPrev);
        const newBal = Math.max(0, newNet - Number(targetBill.paid_amount || 0));
        const newStatus = newBal <= 0 ? 'Paid' : Number(targetBill.paid_amount || 0) > 0 ? 'Partially Paid' : 'Unpaid';

        await supabase
          .from('fee_bills')
          .update({
            previous_arrears: newPrev,
            discount_amount: newDisc,
            net_payable: newNet,
            balance_amount: newBal,
            status: newStatus
          })
          .eq('id', targetBill.id);
      }

      await recalculateStudentFeeAccount(b.student_id);
      await writeFeeAudit({ actorName, actorRole, actionType: 'SAVE_ADJUSTMENT', entityId: adjRow.id, details: `${adjType}: PKR ${amt} (${b.reason})` });
      return res.json({ ok: true, adjustment: adjRow });
    }

    if (action === 'apply_late_fee' && req.method === 'POST') {
      const b = req.body || {};
      const lateAmt = Math.max(0, Number(b.late_fee_amount || 0));
      const graceDays = Math.max(0, Number(b.grace_days || 0));
      const targetMonth = String(b.billing_month || '').trim();
      if (lateAmt <= 0) return res.status(400).json({ ok: false, error: 'Late fee amount must be greater than zero.' });

      let qBills = supabase.from('fee_bills').select('*').gt('balance_amount', 0).neq('status', 'Cancelled');
      if (targetMonth) qBills = qBills.eq('billing_month', targetMonth);
      const { data: openBills } = await qBills;

      const nowMs = Date.now();
      let updatedCount = 0;

      for (const bl of openBills || []) {
        if (bl.late_fee_waived) continue;
        const dueMs = bl.due_date ? new Date(bl.due_date).getTime() + graceDays * 86400000 : 0;
        if (dueMs > 0 && nowMs > dueMs && Number(bl.late_fee_amount || 0) === 0) {
          const newNet = Number(bl.net_payable || 0) + lateAmt;
          const newBal = Math.max(0, newNet - Number(bl.paid_amount || 0));
          await supabase
            .from('fee_bills')
            .update({ late_fee_amount: lateAmt, net_payable: newNet, balance_amount: newBal, status: 'Overdue' })
            .eq('id', bl.id);
          await recalculateStudentFeeAccount(bl.student_id);
          updatedCount += 1;
        }
      }

      return res.json({ ok: true, updated_count: updatedCount });
    }

    if (action === 'waive_late_fee' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.bill_id) return res.status(400).json({ ok: false, error: 'Bill ID is required.' });
      const { data: bl } = await supabase.from('fee_bills').select('*').eq('id', b.bill_id).single();
      if (!bl) return res.status(404).json({ ok: false, error: 'Bill not found.' });

      const waivedAmt = Number(bl.late_fee_amount || 0);
      const newNet = Math.max(0, Number(bl.net_payable || 0) - waivedAmt);
      const newBal = Math.max(0, newNet - Number(bl.paid_amount || 0));

      await supabase
        .from('fee_bills')
        .update({
          late_fee_waived: true,
          late_fee_waiver_reason: String(b.reason || 'Approved waiver').trim(),
          net_payable: newNet,
          balance_amount: newBal,
          status: newBal <= 0 ? 'Paid' : 'Partially Paid'
        })
        .eq('id', bl.id);

      await recalculateStudentFeeAccount(bl.student_id);
      return res.json({ ok: true });
    }

    if (action === 'send_notification' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.recipient_phone || !b.message_body) {
        return res.status(400).json({ ok: false, error: 'Recipient phone and message body are required.' });
      }
      const { data, error } = await supabase
        .from('fee_notifications')
        .insert({
          student_id: b.student_id || null,
          family_id: b.family_id || null,
          recipient_phone: String(b.recipient_phone).trim(),
          channel: b.channel || 'WhatsApp',
          notification_type: b.notification_type || 'Fee Reminder',
          message_body: String(b.message_body).trim(),
          delivery_status: 'Logged / Queued',
          sent_by: actorName
        })
        .select()
        .single();
      if (error) return res.status(400).json({ ok: false, error: error.message });
      return res.json({ ok: true, notification: data });
    }

    if (action === 'cancel_or_refund' && req.method === 'POST') {
      const b = req.body || {};
      if (!b.payment_id || !b.reason || !b.approved_by) {
        return res.status(400).json({ ok: false, error: 'Payment receipt, reason, and approver are required.' });
      }
      const { data: payObj } = await supabase.from('fee_payments').select('*').eq('id', b.payment_id).single();
      if (!payObj) return res.status(404).json({ ok: false, error: 'Payment receipt not found.' });

      const mode = b.mode || 'cancel_receipt';
      const refundAmt = mode === 'refund_payment' && Number(b.refund_amount || 0) > 0
        ? Math.min(Number(payObj.amount_received || 0), Number(b.refund_amount || 0))
        : Number(payObj.amount_received || 0);

      const { data: allocs } = await supabase.from('fee_payment_allocations').select('*').eq('payment_id', payObj.id);
      const firstStudentId = (allocs && allocs[0]?.student_id) || null;

      for (const al of allocs || []) {
        if (al.bill_id) {
          const { data: bl } = await supabase.from('fee_bills').select('*').eq('id', al.bill_id).maybeSingle();
          if (bl) {
            const revAmt = Math.min(Number(bl.paid_amount || 0), Number(al.allocated_amount || 0));
            const newPaid = Math.max(0, Number(bl.paid_amount || 0) - revAmt);
            const newBal = Math.max(0, Number(bl.net_payable || 0) - newPaid);
            const newStatus = newPaid <= 0 ? 'Unpaid' : 'Partially Paid';
            await supabase.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newStatus }).eq('id', bl.id);
          }
        }
        if (al.student_id) {
          await recalculateStudentFeeAccount(al.student_id);
        }
      }

      if (mode === 'cancel_receipt') {
        await supabase
          .from('fee_payments')
          .update({
            status: 'Cancelled',
            cancelled_at: new Date().toISOString(),
            cancelled_by: actorName,
            cancelled_reason: String(b.reason).trim()
          })
          .eq('id', payObj.id);
      }

      const refundNo = 'RFN-' + String(Math.floor(100000 + Math.random() * 900000));
      await supabase.from('fee_refunds').insert({
        refund_no: refundNo,
        payment_id: payObj.id,
        student_id: firstStudentId,
        refund_amount: refundAmt,
        reason: String(b.reason).trim(),
        approved_by: String(b.approved_by).trim()
      });

      await writeFeeAudit({ actorName, actorRole, actionType: mode.toUpperCase(), entityId: payObj.id, details: `${payObj.receipt_no} — PKR ${refundAmt} (${b.reason})` });
      return res.json({ ok: true, refund_no: refundNo });
    }

    return res.status(404).json({ ok: false, error: `Unknown fee action: ${action}` });
  } catch (err) {
    console.error('Fee API error:', err);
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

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
  // ==========================================================================
  // 3. ATTENDANCE MODULE (Fixed & Cleaned)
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

    // 2+ Days Consecutive Absent Calculation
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

    // Monthly Report Sub-view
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

    const applyRangeBtn = document.getElementById('attApplyRangeBtn');
    if (applyRangeBtn) {
      applyRangeBtn.addEventListener('click', () => {
        appState.attRangeFrom = document.getElementById('attRangeFromInput')?.value || '';
        appState.attRangeTo = document.getElementById('attRangeToInput')?.value || '';
        appState.attActiveTab = 'monthly';
        reRenderAtt();
      });
    }

    document.querySelectorAll('.att-preset-btn').forEach((btn) => {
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

    const exportCsvBtn = document.getElementById('attExportCsvBtn');
    if (exportCsvBtn) {
      exportCsvBtn.addEventListener('click', () => {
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
    }

    const printReportBtn = document.getElementById('attPrintReportBtn');
    if (printReportBtn) {
      printReportBtn.addEventListener('click', () => {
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
    }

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

    const markAllBtn = document.getElementById('attMarkAllBtn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => {
        container.querySelectorAll('.att-status-select').forEach((sel) => {
          sel.value = 'Present';
        });
      });
    }

    const saveBtn = document.getElementById('attSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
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
    }

    const dateSel = document.getElementById('attDateSel');
    if (dateSel) {
      dateSel.addEventListener('change', (e) => {
        appState.attSelectedDate = e.target.value;
        reRenderAtt();
      });
    }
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
  // 2. ADMISSION MODULE (Reordered, Same-Page Challan, Auto Urdu, Bilingual WA)
  // ==========================================================================
  if (key === 'admission') {
    const ADMISSION_ROLES = ['Admin', 'Principal', 'Admission Officer', 'Accountant', 'Teacher'];
    appState.admSubTab = appState.admSubTab || 'new_admission';
    appState.admRole = appState.admRole || 'Admin';
    appState.admFnSearch = appState.admFnSearch || 'FN-001';
    appState.admFeeAmount = appState.admFeeAmount || 3000;
    appState.admWaStudent = appState.admWaStudent || null;

    const normalizeAndValidateWhatsApp = (rawVal) => {
      const cleaned = String(rawVal || '').trim().replace(/[\s()\-]/g, '');
      let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    if (/^03[0-9]{9}$/.test(digits)) {
        digits = '92' + digits.slice(1);
      }
      return {
       isValid:/^923[0-9]{9}$/.test(digits),
        normalized: digits
      };
    };
    window.normalizeAndValidateWhatsApp = normalizeAndValidateWhatsApp;
    const ADM_CSV_HEADERS = [
  'session', 'family_no', 'student_name', 'student_name_urdu', 'gender',
  'dob', 'doa', 'b_form', 'present_address', 'father_name', 'father_cnic',
  'father_mobile', 'father_whatsapp', 'mother_name', 'mother_mobile',
  'class_name', 'section_name', 'emergency_contact_person',
  'emergency_relationship', 'emergency_phone', 'admission_fee',
  'monthly_fee', 'annual_charges', 'stationery_charges', 'discount', 'due_date'
];

const escapeCsvCell = (val) => {
  const s = String(val == null ? '' : val);
  const cr = String.fromCharCode(13);
  const lf = String.fromCharCode(10);
  const needsQuotes =
    s.indexOf(',') !== -1 ||
    s.indexOf('"') !== -1 ||
    s.indexOf(lf) !== -1 ||
    s.indexOf(cr) !== -1;
  return needsQuotes ? '"' + s.split('"').join('""') + '"' : s;
};

const downloadCsvFile = (filename, headers, rows) => {
  const crlf = String.fromCharCode(13) + String.fromCharCode(10);
  const bom = String.fromCharCode(65279);
  const lines = [headers.join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  });
  const blob = new Blob([bom + lines.join(crlf)], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
};  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
};

const parseCsvText = (text) => {
  let cleanText = String(text || '');
  if (cleanText.charCodeAt(0) === 65279) {
    cleanText = cleanText.slice(1);
  }
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];
    const code = cleanText.charCodeAt(i);
    const nextCode = i + 1 < cleanText.length ? cleanText.charCodeAt(i + 1) : -1;

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (code === 10 || code === 13) {
        if (code === 13 && nextCode === 10) i++;
        row.push(cell.trim());
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r, idx) => {
    const obj = { _rowNum: idx + 2 };
    headers.forEach((h, i) => {
      obj[h] = r[i] !== undefined ? r[i] : '';
    });
    return obj;
  });
};

const validateBulkAdmissionRows = (parsedRows) => {
  const validRows = [];
  const invalidRows = [];

  parsedRows.forEach((r) => {
    const errors = [];
    if (!r.session) errors.push('Missing session');
    if (!r.student_name) errors.push('Missing student_name');
    if (!r.father_name) errors.push('Missing father_name');
    if (!r.class_name) errors.push('Missing class_name');
    if (!r.section_name) errors.push('Missing section_name');

    const waInput = r.father_whatsapp || r.father_mobile;
    const waCheck = window.normalizeAndValidateWhatsApp(waInput);
    if (!waCheck.isValid) {
      errors.push('Invalid WhatsApp/Mobile: ' + (waInput || 'empty'));
    }

    if (errors.length > 0) {
      invalidRows.push({ rowNum: r._rowNum, name: r.student_name || '(blank)', errors });
    } else {
      validRows.push({
        ...r,
        father_whatsapp: waCheck.normalized,
        father_mobile: waCheck.normalized,
        student_name_urdu: r.student_name_urdu || (typeof transliterateEnglishToUrdu === 'function' ? transliterateEnglishToUrdu(r.student_name) : ''),
        present_address: r.present_address || 'Adda 143 Murad, Hasilpur',
        admission_fee: Number(r.admission_fee || 3000),
        monthly_fee: Number(r.monthly_fee || 0),
        annual_charges: Number(r.annual_charges || 0),
        stationery_charges: Number(r.stationery_charges || 0),
        discount: Number(r.discount || 0)
      });
    }
  });

  return { validRows, invalidRows };
};

document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'btnAdmDownloadTemplate') {
    downloadCsvFile('tlz_students_bulk_template.csv', ADM_CSV_HEADERS, [{
      session: '2027-2028',
      family_no: 'LZ0001',
      student_name: 'Ali Hassan',
      student_name_urdu: 'علی حسن',
      gender: 'Male',
      dob: '14-05-2021',
      doa: '18-12-2026',
      b_form: '31202-1234567-1',
      present_address: 'Adda 143 Murad, Hasilpur',
      father_name: 'Muhammad Amin',
      father_cnic: '31202-7654321-1',
      father_mobile: '03018559907',
      father_whatsapp: '03018559907',
      mother_name: 'Uzma Amin',
      mother_mobile: '',
      class_name: 'Play Group',
      section_name: 'Butterfly',
      emergency_contact_person: 'Tariq Mehmood',
      emergency_relationship: 'Uncle',
      emergency_phone: '03009876543',
      admission_fee: 3000,
      monthly_fee: 1500,
      annual_charges: 0,
      stationery_charges: 0,
      discount: 0,
      due_date: '18-12-2026'
    }]);
  }

  if (e.target && e.target.id === 'btnAdmExportCsv') {
    const existingRows = Array.isArray(window.admissionRecords) ? window.admissionRecords : [];
    downloadCsvFile('tlz_admissions_export.csv', ADM_CSV_HEADERS, existingRows);
  }

  if (e.target && e.target.id === 'btnAdmConfirmBulkImport') {
    const rowsToSave = window._pendingBulkAdmissions || [];
    if (!rowsToSave.length) return;
    alert('Ready to import ' + rowsToSave.length + ' valid student record(s) into the database.');
    const previewEl = document.getElementById('admBulkPreview');
    if (previewEl) previewEl.style.display = 'none';
    window._pendingBulkAdmissions = [];
  }
});

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'admCsvFileInput') {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCsvText(ev.target.result);
      const { validRows, invalidRows } = validateBulkAdmissionRows(parsed);
      window._pendingBulkAdmissions = validRows;

      const previewEl = document.getElementById('admBulkPreview');
      if (!previewEl) return;
      previewEl.style.display = 'block';
      previewEl.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
        '<div><strong>Preview:</strong> <span style="color:#16a34a;">' + validRows.length + ' Valid</span> | ' +
        '<span style="color:#dc2626;">' + invalidRows.length + ' Invalid</span></div>' +
        (validRows.length > 0 ? '<button type="button" id="btnAdmConfirmBulkImport" style="padding:6px 14px; background:#16a34a; color:#fff; border:none; border-radius:6px; cursor:pointer;">Confirm Import (' + validRows.length + ')</button>' : '') +
        '</div>' +
        (invalidRows.length > 0
          ? '<div style="font-size:12px; color:#dc2626; max-height:140px; overflow:auto;">' +
            invalidRows.map((x) => '<div>Row ' + x.rowNum + ' (' + x.name + '): ' + x.errors.join(', ') + '</div>').join('') +
            '</div>'
          : '');
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  }
});
    const transliterateEnglishToUrdu = (engName) => {
      const text = String(engName || '').trim();
      if (!text) return '';
      const words = text.split(/\s+/);
      const tokenMap = [
        ['muhammad', 'محمد'],
        ['mohammad', 'محمد'],
        ['ahmad', 'احمد'],
        ['ahmed', 'احمد'],
        ['ali', 'علی'],
        ['fatima', 'فاطمہ'],
        ['ayesha', 'عائشہ'],
        ['aisha', 'عائشہ'],
        ['zainab', 'زینب'],
        ['hassan', 'حسن'],
        ['husain', 'حسین'],
        ['hussain', 'حسین'],
        ['umar', 'عمر'],
        ['usman', 'عثمان'],
        ['bilal', 'بلال'],
        ['hamza', 'حمزہ'],
        ['abdullah', 'عبداللہ'],
        ['abdul', 'عبد'],
        ['khan', 'خان'],
        ['amin', 'امین'],
        ['uzma', 'عظمیٰ'],
        ['malik', 'ملک'],
        ['sheikh', 'شیخ'],
        ['butt', 'بٹ'],
        ['rao', 'راؤ'],
        ['ch', 'چ'],
        ['sh', 'ش'],
        ['kh', 'خ'],
        ['gh', 'غ'],
        ['ph', 'ف'],
        ['th', 'تھ'],
        ['aa', 'آ'],
        ['ee', 'ی'],
        ['oo', 'و'],
        ['a', 'ا'],
        ['b', 'ب'],
        ['c', 'ک'],
        ['d', 'د'],
        ['e', 'اے'],
        ['f', 'ف'],
        ['g', 'گ'],
        ['h', 'ہ'],
        ['i', 'اے'],
        ['j', 'ج'],
        ['k', 'ک'],
        ['l', 'ل'],
        ['m', 'م'],
        ['n', 'ن'],
        ['o', 'او'],
        ['p', 'پ'],
        ['q', 'ق'],
        ['r', 'ر'],
        ['s', 'س'],
        ['t', 'ت'],
        ['u', 'یو'],
        ['v', 'و'],
        ['w', 'و'],
        ['x', 'ایکس'],
        ['y', 'ی'],
        ['z', 'ز']
      ];

      return words
        .map((w) => {
          let lower = w.toLowerCase();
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
   const admissionHeaders = {
  'x-user-role': appState.admRole,
  'x-user-name': appState.admName
};

fetch('/api/admission/overview', { headers: admissionHeaders })
  .then(function (ovRes) {
    return ovRes.json().then(function (ov) {
      return { ok: ovRes.ok, ov: ov };
    });
  })
  .then(function (payload) {
    var ov = payload.ov || {};
    if (!payload.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Admission Module Setup Notice:</strong> ' +
        (ov.error || 'Please run the Admission SQL schema in Supabase first.') +
        '</div>';
      return;
    }
    window.__admissionOverview = ov;
    if (typeof window.renderSchoolModule === 'function') {
      window.renderSchoolModule('admission', container, appState);
    }
  })
  .catch(function (err) {
    container.innerHTML =
      '<div class="card error-box"><strong>Admission Load Error:</strong> ' +
      (err && err.message ? err.message : 'Unable to load overview.') +
      '</div>';
  });
return;

    const { sessions = [], seats = [], families = [], students = [], parentage = [], applications = [], tests = [], interviews = [], feeRecords = [] } = ov;
    const activeSession = sessions.find((s) => s.is_current) || sessions[0] || { id: '', session_code: '2026-2027' };
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const parentageByStudentId = Object.fromEntries(parentage.map((p) => [p.student_id, p]));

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
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:12px;">' +
          '<label style="font-size:12px;">Challan No<input id="admChallanNoInput" type="text" value="CHL-' + new Date().getFullYear() + '-' + String(Math.floor(1000 + Math.random() * 9000)) + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
          '<label style="font-size:12px;">Due Date (DD-MM-YYYY)<input id="admChallanDueInput" type="text" value="' + todayDDMMYYYY() + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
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
      '<div id="admBulkToolbar" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">' +
    '<strong style="margin-right:6px;color:#1e293b;">Bulk Students (CSV):</strong>' +
    '<button type="button" id="btnAdmDownloadTemplate" style="padding:6px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;">Download Template</button>' +
    '<button type="button" id="btnAdmExportCsv" style="padding:6px 12px;border:1px solid #0284c7;border-radius:6px;background:#0284c7;color:#fff;cursor:pointer;">Export CSV</button>' +
    '<label style="padding:6px 12px;border:1px solid #16a34a;border-radius:6px;background:#16a34a;color:#fff;cursor:pointer;">Import CSV<input type="file" id="admCsvFileInput" accept=".csv,text/csv" style="display:none;" /></label>' +
  '</div>' +
  '<div id="admBulkPreview" style="display:none;margin-bottom:12px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;"></div>' +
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
        (families.map((f) => '<tr><td><strong>' + f.family_number + '</strong></td><td>' + f.household_head_name + '</td><td>' + f.primary_contact + '</td><td>' + f.whatsapp_number + '</td><td>' + f.household_address + '</td></tr>').join('') || '<tr><td colspan="5">No families registered yet.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'sessions_seats') {
      bodyHtml =
        '<h4>Academic Sessions</h4><table><thead><tr><th>Code</th><th>Opening</th><th>Closing</th><th>Current</th></tr></thead><tbody>' +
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

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'admFatherWaInput') {
        validateFatherWaField();
      }
    });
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
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'dashboard';
    appState.feeSelectedStudentId = appState.feeSelectedStudentId || '';

    const res = await fetch('/api/fee/overview', {
      headers: { 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole }
    });
    const ov = await res.json();
    if (!res.ok || !ov.ok) {
      container.innerHTML = '<div class="card error-box"><strong>Fee Module Notice:</strong> ' + (ov.error || 'Error loading fee data') + '</div>';
      return;
    }

    const pkr = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');
    const { students = [], families = [], bills = [], payments = [], accounts = [] } = ov;
    const studentById = Object.fromEntries(students.map((s) => [s.id, s]));
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const accByStudentId = Object.fromEntries(accounts.map((a) => [a.student_id, a]));
    if (!appState.feeSelectedStudentId && students.length) appState.feeSelectedStudentId = students[0].id;

    const totalExpected = bills.reduce((s, b) => s + Number(b.net_payable || 0), 0);
    const totalCollected = payments.filter((p) => p.status !== 'Cancelled').reduce((s, p) => s + Number(p.amount_received || 0), 0);
    const totalOutstanding = bills.reduce((s, b) => s + Number(b.balance_amount || 0), 0);
    const todayIso = new Date().toISOString().slice(0, 10);

    const studentOpts = students
      .map((s) => '<option value="' + s.id + '"' + (appState.feeSelectedStudentId === s.id ? ' selected' : '') + '>' + s.full_name + ' (' + (s.class_name || '') + ')</option>')
      .join('');

    let feeBody =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">' +
        '<div style="background:#1e3a8a;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">EXPECTED FEE</div><div style="font-size:22px;font-weight:800;">' + pkr(totalExpected) + '</div></div>' +
        '<div style="background:#047857;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">COLLECTED FEE</div><div style="font-size:22px;font-weight:800;">' + pkr(totalCollected) + '</div></div>' +
        '<div style="background:#b91c1c;color:#fff;padding:14px;border-radius:10px;"><div style="font-size:11px;font-weight:700;">OUTSTANDING DUES</div><div style="font-size:22px;font-weight:800;">' + pkr(totalOutstanding) + '</div></div>' +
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
      (bills.slice(0, 30).map((b) => {
        const st = studentById[b.student_id] || {};
        const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
        return '<tr><td><strong>' + b.bill_no + '</strong></td><td>' + b.billing_month + '</td><td>' + (st.full_name || '-') + '</td><td>' + fn + '</td><td>' + pkr(b.net_payable) + '</td><td style="color:#059669;">' + pkr(b.paid_amount) + '</td><td style="color:#dc2626;">' + pkr(b.balance_amount) + '</td><td>' + b.status + '</td></tr>';
      }).join('') || '<tr><td colspan="8">No bills found.</td></tr>') +
      '</tbody></table>';

    container.innerHTML =
      '<div class="card">' +
        '<h2>4. Fee Management Module</h2>' +
        '<div id="feeActionMsg" style="font-size:13px;font-weight:700;margin-bottom:10px;color:#059669;"></div>' +
        feeBody +
      '</div>';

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
      if (j.ok) window.renderSchoolModule('fee_collection', container, appState);
      else alert(j.error || 'Payment failed');
    });
    return;
  }

  // ==========================================================================
  // 12. SETTINGS MODULE
  // ==========================================================================
  if (key === 'setting') {
    const resSet = await fetch('/api/settings');
    const jsonSet = await resSet.json();
    const s = jsonSet.settings || {};

    container.innerHTML =
      '<div class="card">' +
      '<h3>12. Setting — School Branding, Logo & Theme Colors</h3>' +
      '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:12px;">' +
        '<div><label><b>School Name</b></label><input id="setSchoolName" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.school_name || 'The Learning Zone').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>System Label</b></label><input id="setSystemLabel" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.system_label || 'Enterprise School OS').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>Campus Location</b></label><input id="setLocation" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.campus_location || '').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>Phone / WhatsApp</b></label><input id="setPhone" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.phone || '').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>Academic Session</b></label><input id="setSession" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.session_year || '2026-2027').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>Logo URL</b></label><input id="setLogoUrl" type="text" style="width:100%;padding:8px;margin-top:4px;border:1px solid #cbd5e1;border-radius:6px;" value="' + (s.logo_url || '').replace(/"/g, '&quot;') + '" /></div>' +
        '<div><label><b>Topbar Color</b></label><input id="setThemeColor" type="color" value="' + (s.theme_color || '#0f172a') + '" /></div>' +
        '<div><label><b>Accent Color</b></label><input id="setAccentColor" type="color" value="' + (s.accent_color || '#1d4ed8') + '" /></div>' +
        '<div style="grid-column:1/-1;"><button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:600;cursor:pointer;">Save Branding & Settings</button> <span id="settingsSaveStatus" style="font-weight:600;margin-left:10px;"></span></div>' +
      '</form>' +
      '</div>';

    document.getElementById('schoolSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('settingsSaveStatus');
      const payload = {
        school_name: document.getElementById('setSchoolName').value,
        system_label: document.getElementById('setSystemLabel').value,
        campus_location: document.getElementById('setLocation').value,
        phone: document.getElementById('setPhone').value,
        session_year: document.getElementById('setSession').value,
        logo_url: document.getElementById('setLogoUrl').value,
        date_format: 'DD-MM-YYYY',
        theme_color: document.getElementById('setThemeColor').value,
        accent_color: document.getElementById('setAccentColor').value
      };
      const saveRes = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const saveJson = await saveRes.json();
      if (saveJson.ok) {
        window.applySchoolBranding(payload);
        statusEl.style.color = '#16a34a';
        statusEl.textContent = 'Saved successfully!';
      } else {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = saveJson.error || 'Error saving settings';
      }
    });
    return;
  }

  container.innerHTML =
    '<div class="card">' +
    '<h3>' + key.toUpperCase().replace(/_/g, ' ') + '</h3>' +
    '<p>Module ready — iske forms aur Supabase CRUD actions agle step mein add kiye jayenge.</p>' +
    '</div>';
};
`;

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
          father_cnic: String(b.father_cnic).trim(),
          father_mobile: fMobCheck.value,
          father_whatsapp: fMobCheck.value,
          mother_name: String(b.mother_name).trim(),
          mother_mobile: String(b.mother_mobile || '').trim(),
          applying_class: String(b.applying_class || 'Play Group').trim(),
          applying_section: String(b.applying_section || 'Butterfly').trim(),
          emergency_contact_name: String(b.emergency_contact_name).trim(),
          emergency_relation: String(b.emergency_relation).trim(),
          emergency_phone: String(b.emergency_phone).trim(),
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
// FEE MANAGEMENT BACKEND API (/api/fee/:action)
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
      const amtReceived = Number(b.amount_received || 0);
      if (amtReceived <= 0) return res.status(400).json({ ok: false, error: 'Amount must be > 0.' });

      const receiptNo = 'RCP-' + new Date().getFullYear() + '-' + String(Math.floor(100000 + Math.random() * 900000));
      const { data: payRow, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_no: receiptNo,
          family_id: b.family_id || null,
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          amount_received: amtReceived,
          payment_method: b.payment_method || 'Cash',
          status: 'Posted',
          received_by: actorRole
        })
        .select()
        .single();

      if (pErr) return res.status(400).json({ ok: false, error: pErr.message });

      if (b.student_id) {
        let rem = amtReceived;
        const { data: openBills } = await supabase
          .from('fee_bills')
          .select('*')
          .eq('student_id', b.student_id)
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
            student_id: b.student_id,
            bill_id: ob.id,
            allocated_amount: take,
            allocation_type: 'bill_payment'
          });
          rem -= take;
        }
        await recalculateStudentFeeAccount(b.student_id);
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

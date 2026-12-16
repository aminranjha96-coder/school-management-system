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
  // 2. ADMISSION MODULE (Clean & Verified)
  // ==========================================================================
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
      if (/^03\\d{9}$/.test(digits)) digits = '92' + digits.slice(1);
      return { isValid: /^923\\d{9}$/.test(digits), normalized: digits };
    };

    const ovRes = await fetch('/api/admission/overview', {
      headers: { 'x-user-role': appState.admRole, 'x-user-name': appState.admRole }
    });
    const ov = await ovRes.json();

    if (!ovRes.ok || !ov.ok) {
      container.innerHTML =
        '<div class="card error-box"><strong>Admission Module Setup Notice:</strong> ' +
        (ov.error || 'Please run the Admission SQL schema in Supabase first.') +
        '</div>';
      return;
    }

    const { sessions = [], seats = [], families = [], students = [], parentage = [], applications = [], tests = [], interviews = [], documents = [], feeRecords = [] } = ov;
    const activeSession = sessions.find((s) => s.is_current) || sessions[0] || { id: '', session_code: '2026-2027' };
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const studentById = Object.fromEntries(students.map((st) => [st.id, st]));
    const parentageByStudentId = Object.fromEntries(parentage.map((p) => [p.student_id, p]));
    const feeByAppId = Object.fromEntries(feeRecords.map((fr) => [fr.application_id, fr]));
    const intByAppId = Object.fromEntries(interviews.map((iv) => [iv.application_id, iv]));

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
      return [a.application_no, a.student_full_name, a.father_name, a.mother_name, a.father_cnic, a.b_form_number, a.father_mobile, fam.family_number]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    const classNamesList = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const sectionNamesList = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];
    const statusesList = ['New Inquiry', 'Application Submitted', 'Documents Pending', 'Admission Test Pending', 'Interview Pending', 'Under Review', 'Approved', 'Rejected', 'Waiting List', 'Admission Confirmed', 'Cancelled'];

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
        '<h4>Recent Applications (' + filteredApps.length + ')</h4>' +
        '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Class</th><th>Status</th></tr></thead><tbody>' +
        (filteredApps.slice(0, 10).map((a) => {
          const fnCode = familyById[a.family_id]?.family_number || '-';
          return '<tr><td>' + a.application_no + '</td><td><strong>' + a.student_full_name + '</strong></td><td>' + fnCode + '</td><td>' + a.applying_class + ' - ' + a.applying_section + '</td><td>' + a.status + '</td></tr>';
        }).join('') || '<tr><td colspan="5">No applications yet.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'new_admission') {
      const famSelectOpts = families
        .map((f) => '<option value="' + f.id + '">' + f.family_number + ' — ' + f.household_head_name + ' (' + f.primary_contact + ')</option>')
        .join('');

      bodyHtml =
        '<form id="newAdmissionForm" style="display:flex;flex-direction:column;gap:14px;">' +
          '<div id="admWaBanner" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:10px;border-radius:8px;font-size:13px;font-weight:700;"></div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#1d4ed8;">A. Student Personal & Family (FN) Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<label style="font-size:12px;">Session *<select name="session_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select></label>' +
              '<label style="font-size:12px;">Family (FN)<select name="family_id" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">-- Create New Family (FN-XXX) --</option>' + famSelectOpts + '</select></label>' +
              '<input name="student_full_name" placeholder="Student Full Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="student_urdu_name" placeholder="Student Name in Urdu" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<select name="gender" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Male">Male</option><option value="Female">Female</option></select>' +
              '<label style="font-size:12px;">Date of Birth *<input type="date" name="dob" required style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;" /></label>' +
              '<input name="b_form_number" placeholder="B-Form Number" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="present_address" placeholder="Present Address (Adda 143 Murad, Hasilpur) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#047857;">B. Parentage & Guardian Information</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<input name="father_name" placeholder="Father Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="father_cnic" placeholder="Father CNIC *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="fatherMobileInput" name="father_mobile" placeholder="Father Mobile (03XXXXXXXXX) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input id="fatherWhatsappInput" name="father_whatsapp" placeholder="Father WhatsApp (03XXXXXXXXX)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_name" placeholder="Mother Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="mother_mobile" placeholder="Mother Mobile" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">' +
            '<h4 style="margin-top:0;color:#7c3aed;">C. Class & Emergency Contact</h4>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
              '<select name="applying_class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
              '<select name="applying_section" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
              '<input name="emergency_contact_name" placeholder="Emergency Contact Person *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="emergency_relation" placeholder="Emergency Relationship *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
              '<input name="emergency_phone" placeholder="Emergency Phone *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '</div>' +
          '</div>' +
          '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:11px 22px;border-radius:8px;font-weight:700;cursor:pointer;max-width:260px;">Submit Admission Application</button>' +
        '</form>';
    } else if (appState.admSubTab === 'applications') {
      const appRowsHtml = filteredApps.map((a) => {
        const fnCode = familyById[a.family_id]?.family_number || '-';
        return (
          '<tr>' +
          '<td><strong>' + a.application_no + '</strong></td>' +
          '<td><strong>' + a.student_full_name + '</strong></td>' +
          '<td>' + fnCode + '</td>' +
          '<td>Father: ' + a.father_name + '<br><small>Mother: ' + a.mother_name + '</small></td>' +
          '<td>' + a.applying_class + ' - ' + a.applying_section + '</td>' +
          '<td><strong>' + a.status + '</strong></td>' +
          '<td style="display:flex;flex-wrap:wrap;gap:4px;">' +
            '<button type="button" class="adm-status-btn" data-appid="' + a.id + '" data-status="Approved" style="background:#059669;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Approve</button>' +
            '<button type="button" class="adm-status-btn" data-appid="' + a.id + '" data-status="Rejected" style="background:#dc2626;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;">Reject</button>' +
            (a.status !== 'Admission Confirmed'
              ? '<button type="button" class="adm-confirm-btn" data-appid="' + a.id + '" data-cls="' + a.applying_class + '" data-sec="' + a.applying_section + '" style="background:#1d4ed8;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:12px;font-weight:700;">Confirm & Register</button>'
              : '<span style="color:#059669;font-size:12px;font-weight:700;">Registered</span>') +
          '</td>' +
          '</tr>'
        );
      }).join('') || '<tr><td colspan="7">No applications match filter.</td></tr>';

      bodyHtml = '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Parentage</th><th>Class</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + appRowsHtml + '</tbody></table>';
    } else if (appState.admSubTab === 'family_profile') {
      const targetFn = String(appState.admFnSearch || 'FN-001').trim().toUpperCase();
      const famObj = families.find((f) => String(f.family_number || '').toUpperCase() === targetFn) || families[0] || null;
      const linkedStudents = famObj ? students.filter((st) => st.family_id === famObj.id) : [];

      const childRows = linkedStudents.map((st) => {
        const p = parentageByStudentId[st.id] || {};
        return '<tr><td><strong>' + st.student_code + '</strong></td><td><strong>' + st.full_name + '</strong></td><td>' + (p.father_name || '-') + '</td><td>' + (p.mother_name || '-') + '</td><td>' + st.class_name + ' - ' + st.section_name + '</td><td>' + st.status + '</td></tr>';
      }).join('') || '<tr><td colspan="6">No students linked to this Family Number.</td></tr>';

      bodyHtml =
        '<div style="display:flex;gap:8px;margin-bottom:14px;"><input id="fnProfileInput" value="' + targetFn + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700;" /><button type="button" id="fnProfileSearchBtn" style="background:#1d4ed8;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;">Search Family Number</button></div>' +
        (famObj ? '<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;"><strong>' + famObj.family_number + ' — ' + famObj.household_head_name + '</strong><br><small>Address: ' + famObj.household_address + ' | WhatsApp: ' + famObj.whatsapp_number + '</small></div>' : '') +
        '<table><thead><tr><th>Student ID</th><th>Student Name</th><th>Father</th><th>Mother</th><th>Class</th><th>Status</th></tr></thead><tbody>' + childRows + '</tbody></table>';
    } else {
      bodyHtml = '<p style="color:#475569;">Sub-tab <strong>' + appState.admSubTab + '</strong> active. Select New Admission, Applications, or Family Profile from tabs above.</p>';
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
      await rerenderAdmission();
      return j;
    };

    document.getElementById('newAdmissionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dataObj = Object.fromEntries(new FormData(e.target).entries());
      const mobChk = normalizeAndValidateWhatsApp(dataObj.father_mobile);
      if (!mobChk.isValid) {
        alert('Invalid Father Mobile / WhatsApp number. Use 03XXXXXXXXX or 923XXXXXXXXX.');
        return;
      }
      dataObj.father_mobile = mobChk.normalized;
      dataObj.father_whatsapp = mobChk.normalized;
      await postAdmission('submit_application', dataObj);
    });

    container.querySelectorAll('.adm-status-btn').forEach((btn) => {
      btn.addEventListener('click', () => postAdmission('update_status', { application_id: btn.getAttribute('data-appid'), status: btn.getAttribute('data-status') }));
    });

    container.querySelectorAll('.adm-confirm-btn').forEach((btn) => {
      btn.addEventListener('click', () => postAdmission('confirm_admission', { application_id: btn.getAttribute('data-appid'), class_name: btn.getAttribute('data-cls'), section_name: btn.getAttribute('data-sec') }));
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

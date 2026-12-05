const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const SYSTEM_CATALOG = [
  { id: '01', key: 'dashboard', name: '01. Dashboard & Analytics', subModules: ['School Overview', 'Student Statistics', 'Attendance Overview', 'Academic Performance', 'Financial Overview', 'Staff Overview', 'Reports & Statistics'] },
  { id: '02', key: 'students', name: '02. Student & Admission Management', subModules: ['Admission & Registration', 'Bulk CSV Import', 'Class-Wise Filter', 'Bulk Class Promotion', 'Student ID Cards', 'Transfer & Alumni Status', 'Parent & Guardian Records'] },
  { id: '03', key: 'academics', name: '03. Academic Management', subModules: ['Academic Years', 'Classes & Sections', 'Subject Management', 'Teacher Assignments', 'Curriculum & Syllabus (JPG)', 'Class Timetable', 'Lesson Planning', 'Homework & Diary (JPG)', 'Learning Management System (LMS)'] },
  { id: '04', key: 'attendance', name: '04. Attendance & Leave Management', subModules: ['Section-Wise Student Attendance', 'Daily & Weekly / 4-Day Absent Tracker', 'Teacher & Staff Attendance', 'Student Leave Requests', 'Staff Leave Requests', 'Daily Class/Section Summary Report', 'Age-Wise Student List', 'Student Strength Report'] },
  { id: '05', key: 'examinations', name: '05. Examination & Result Management', subModules: ['Exam Types & Terms', 'Exam Scheduling (Date Sheet)', 'Award Lists: Add Marks (Single, Multi-Section, Combined & Quick)', '5 Personality Traits (1-4 Rating)', 'Grading Criteria', '3 Term Result Card Templates + Edit', 'Examination Gazette Reports'] },
  { id: '06', key: 'finance', name: '06. Fee & Financial Management', subModules: ['Fee Structure', 'Fee Allocation', 'A4 Fee Challans', 'Fee Collection', 'Payment Receipts', 'Outstanding Fees', 'Scholarships & Concessions', 'Accounts Management', 'Income & Expenses'] },
  { id: '07', key: 'hr', name: '07. HR, Staff & Payroll Management', subModules: ['Teacher Management', 'Staff Management', 'Bulk Staff CSV Import', 'Departments & Designations', 'Employee ID Cards', 'Salary Structure', 'Payroll Management', 'Staff Performance'] },
  { id: '08', key: 'operations', name: '08. School Administration & Operations', subModules: ['School Profile', 'Campus & Branch Management', 'Front Desk Management', 'Visitor Management', 'Library Management', 'Transport Management', 'Hostel Management', 'Inventory & Stock', 'Asset Management'] },
  { id: '09', key: 'communication', name: '09. Communication & Portals', subModules: ['Notices & Announcements', 'SMS Notifications', 'Email Notifications', 'WhatsApp Notifications', 'Parent-Teacher Meetings', 'Complaints & Feedback', 'Parent & Student Portal'] },
  { id: '10', key: 'settings', name: '10. System Settings, Users & Access Control', subModules: ['Branding, Dynamic Logo & Info', 'User Management', 'Role Management', 'Permissions & Access Control', 'Print & Template Settings', 'Audit Logs & Activity Tracking', 'Database Backup & Recovery'] }
];

const SCHOOL_CLASSES_PRESET = [
  { class_name: 'Play Group', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Play Group', section_name: 'Butterfly', class_teacher: 'Assigned Teacher' },
  { class_name: 'Play Group', section_name: 'Rainbow', class_teacher: 'Assigned Teacher' },
  { class_name: 'Play Group', section_name: 'Dolphin', class_teacher: 'Assigned Teacher' },
  { class_name: 'Nursery', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Nursery', section_name: 'Butterfly', class_teacher: 'Assigned Teacher' },
  { class_name: 'Nursery', section_name: 'Rainbow', class_teacher: 'Assigned Teacher' },
  { class_name: 'Nursery', section_name: 'Dolphin', class_teacher: 'Assigned Teacher' },
  { class_name: 'Kindergarten', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Kindergarten', section_name: 'Butterfly', class_teacher: 'Assigned Teacher' },
  { class_name: 'Kindergarten', section_name: 'Rainbow', class_teacher: 'Assigned Teacher' },
  { class_name: 'Kindergarten', section_name: 'Dolphin', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 1', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 1', section_name: 'Rose', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 1', section_name: 'Marigold', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 1', section_name: 'Tulip', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 2', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 2', section_name: 'Rose', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 2', section_name: 'Marigold', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 2', section_name: 'Tulip', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 3', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 3', section_name: 'Rose', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 3', section_name: 'Marigold', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 3', section_name: 'Tulip', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 4', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 4', section_name: 'Rose', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 4', section_name: 'Marigold', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 4', section_name: 'Tulip', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 5', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 5', section_name: 'Limelight', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 5', section_name: 'Sapphire', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 6', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 6', section_name: 'Limelight', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 6', section_name: 'Sapphire', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 7', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 7', section_name: 'Limelight', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 7', section_name: 'Sapphire', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 8', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 8', section_name: 'Limelight', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 8', section_name: 'Sapphire', class_teacher: 'Assigned Teacher' },
  { class_name: 'Pre-9th', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Pre-9th', section_name: 'Biology Group', class_teacher: 'Assigned Teacher' },
  { class_name: 'Pre-9th', section_name: 'Computer Group', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 9th', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 9th', section_name: 'Biology Group', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 9th', section_name: 'Computer Group', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 10th', section_name: 'All Section', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 10th', section_name: 'Biology Group', class_teacher: 'Assigned Teacher' },
  { class_name: 'Class 10th', section_name: 'Computer Group', class_teacher: 'Assigned Teacher' }
];

const DEFAULT_SUBJECTS_PRESET = [
  { subject_code: 'ENG', subject_name: 'English', category: 'Compulsory' },
  { subject_code: 'URD', subject_name: 'Urdu', category: 'Compulsory' },
  { subject_code: 'MTH', subject_name: 'Math', category: 'Compulsory' },
  { subject_code: 'GK', subject_name: 'GK', category: 'Compulsory' },
  { subject_code: 'GSC', subject_name: 'General Science', category: 'Compulsory' },
  { subject_code: 'ISL', subject_name: 'Islamiat', category: 'Compulsory' },
  { subject_code: 'NAZ', subject_name: 'Nazra', category: 'Compulsory' },
  { subject_code: 'SST', subject_name: 'Social Studies', category: 'Compulsory' },
  { subject_code: 'CMP', subject_name: 'Computer Science', category: 'Elective / Group' },
  { subject_code: 'BIO', subject_name: 'Biology', category: 'Science Group' },
  { subject_code: 'PHY', subject_name: 'Physics', category: 'Science Group' },
  { subject_code: 'CHM', subject_name: 'Chemistry', category: 'Science Group' },
  { subject_code: 'ART', subject_name: 'Visual Art/Drawing', category: 'Activity' }
];

const DEFAULT_GRADING_PRESET = [
  { grade_label: 'A+', min_pct: 90, max_pct: 100, remarks: 'Outstanding' },
  { grade_label: 'A', min_pct: 80, max_pct: 89.99, remarks: 'Excellent' },
  { grade_label: 'B', min_pct: 70, max_pct: 79.99, remarks: 'Very Good' },
  { grade_label: 'C', min_pct: 60, max_pct: 69.99, remarks: 'Good' },
  { grade_label: 'D', min_pct: 40, max_pct: 59.99, remarks: 'Satisfactory' },
  { grade_label: 'F', min_pct: 0, max_pct: 39.99, remarks: 'Needs Hard Work' }
];

const fallbackStore = {
  students: [], classes: [], subjects_master: [], subject_allocations: [], academic_years: [], syllabus_records: [], class_timetable: [], lesson_plans: [], homework_records: [], lms_materials: [],
  attendance: [], leave_requests: [], exam_marks: [], exam_terms: [
    { id: 1, term_name: '1st Term', passing_pct: 40, is_published: true },
    { id: 2, term_name: '2nd Term', passing_pct: 40, is_published: true },
    { id: 3, term_name: 'Final Term', passing_pct: 40, is_published: true }
  ], exam_datesheet: [], student_assessments: [], grading_rules: DEFAULT_GRADING_PRESET.map((g, i) => ({ id: i + 1, ...g })),
  fee_challans: [], staff: [], operations_records: [], notices: [], audit_logs: [],
  school_branding: [{ id: 1, school_name: 'THE LEARNING ZONE SYSTEM OF EDUCATION HASILPUR', school_address: 'Adda 143 Murad, Hasilpur', school_phone: '0300-1234567', school_slogan: 'Soaring To Achieve Excellence Together', school_logo: '' }]
};

async function dbGet(table) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return fallbackStore[table] || [];
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&order=id.desc`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
    });
    return res.ok ? await res.json() : [];
  } catch (e) {
    return [];
  }
}

async function dbInsert(table, payload) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    const rows = Array.isArray(payload) ? payload : [payload];
    rows.forEach((r, i) => fallbackStore[table].unshift({ id: Date.now() + i, ...r }));
    return rows;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify(payload)
  });
  return res.ok ? await res.json() : { error: true };
}

async function dbUpdate(table, payload, id) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    const index = fallbackStore[table].findIndex(item => String(item.id) === String(id));
    if (index !== -1) fallbackStore[table][index] = { ...fallbackStore[table][index], ...payload };
    return;
  }
  await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'PATCH',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

async function dbDelete(table, id) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    fallbackStore[table] = (fallbackStore[table] || []).filter(r => String(r.id) !== String(id));
    return;
  }
  await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'DELETE',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  });
}

async function audit(actor, action, moduleKey) {
  await dbInsert('audit_logs', { actor: actor || 'Admin', action, module_key: moduleKey });
}

app.use(async (req, res, next) => {
  const apiAction = req.query.api;
  if (!apiAction) return next();

  try {
    if (apiAction === 'login' && req.method === 'POST') {
      const { username, password, role } = req.body || {};
      if ((username === 'admin' && password === '1234') || password === 'tlz2026') {
        return res.json({ ok: true, user: username, role: role || 'Principal / Admin' });
      }
      return res.status(401).json({ ok: false, message: 'Invalid Username or Password (Use admin / 1234)' });
    }

    if (apiAction === 'summary') {
      const [students, staff, classes, finance, notices, brand] = await Promise.all([
        dbGet('students'), dbGet('staff'), dbGet('classes'), dbGet('fee_challans'), dbGet('notices'), dbGet('school_branding')
      ]);
      const activeStudents = students.filter(s => (s.status || 'ACTIVE') === 'ACTIVE').length;
      const feeCollected = finance.reduce((s, f) => s + Number(f.amount_paid || 0), 0);
      const feePending = finance.reduce((s, f) => s + (Number(f.amount_due || 0) - Number(f.amount_paid || 0)), 0);
      return res.json({
        students: activeStudents, totalStudents: students.length, staff: staff.length, classes: classes.length,
        feeCollected, feePending, notices: notices.length,
        dbConnected: Boolean(SUPABASE_URL && SUPABASE_KEY),
        branding: brand[0] || fallbackStore.school_branding[0]
      });
    }

    if (apiAction === 'preset_classes' && req.method === 'POST') {
      const existing = await dbGet('classes');
      const existingKeys = new Set(existing.map(c => `${c.class_name} - ${c.section_name}`));
      const toAdd = SCHOOL_CLASSES_PRESET.filter(p => !existingKeys.has(`${p.class_name} - ${p.section_name}`));
      if (toAdd.length) await dbInsert('classes', toAdd);
      await audit(req.headers['x-user'], `Loaded ${toAdd.length} school classes preset`, 'academics');
      return res.json({ ok: true, added: toAdd.length });
    }

    if (apiAction === 'preset_subjects' && req.method === 'POST') {
      const existing = await dbGet('subjects_master');
      const existingNames = new Set(existing.map(s => s.subject_name.toLowerCase()));
      const toAdd = DEFAULT_SUBJECTS_PRESET.filter(p => !existingNames.has(p.subject_name.toLowerCase()));
      if (toAdd.length) await dbInsert('subjects_master', toAdd);
      await audit(req.headers['x-user'], `Loaded ${toAdd.length} default subjects`, 'academics');
      return res.json({ ok: true, added: toAdd.length });
    }

    if (apiAction === 'preset_grading' && req.method === 'POST') {
      const existing = await dbGet('grading_rules');
      const existingLabels = new Set(existing.map(g => g.grade_label));
      const toAdd = DEFAULT_GRADING_PRESET.filter(p => !existingLabels.has(p.grade_label));
      if (toAdd.length) await dbInsert('grading_rules', toAdd);
      return res.json({ ok: true, added: toAdd.length });
    }

    if (apiAction === 'set_active_year' && req.method === 'POST') {
      const { id } = req.body || {};
      const years = await dbGet('academic_years');
      for (const y of years) {
        await dbUpdate('academic_years', { status: String(y.id) === String(id) ? 'ACTIVE' : 'ARCHIVED' }, y.id);
      }
      await audit(req.headers['x-user'], `Set active academic year #${id}`, 'academics');
      return res.json({ ok: true });
    }

    if (apiAction === 'toggle_syllabus' && req.method === 'POST') {
      const { id, status } = req.body || {};
      await dbUpdate('syllabus_records', { status }, id);
      return res.json({ ok: true });
    }

    if (apiAction === 'toggle_publish_term' && req.method === 'POST') {
      const { id, is_published } = req.body || {};
      await dbUpdate('exam_terms', { is_published }, id);
      await audit(req.headers['x-user'], `Updated term #${id} publish status to ${is_published}`, 'examinations');
      return res.json({ ok: true });
    }

    if (apiAction === 'save_bulk_marks' && req.method === 'POST') {
      const { records } = req.body || {};
      const existing = await dbGet('exam_marks');
      const incomingKeys = new Set((records || []).map(r => `${r.exam_title}|${r.class_name}|${r.student_name}|${r.subject_name}`));
      for (const old of existing) {
        const k = `${old.exam_title}|${old.class_name}|${old.student_name}|${old.subject_name}`;
        if (incomingKeys.has(k)) {
          await dbDelete('exam_marks', old.id);
        }
      }
      if (Array.isArray(records) && records.length) {
        await dbInsert('exam_marks', records);
      }
      await audit(req.headers['x-user'], `Saved Award List marks (${records.length} entries)`, 'examinations');
      return res.json({ ok: true, count: records.length });
    }

    if (apiAction === 'save_assessment_edit' && req.method === 'POST') {
      const { id, payload } = req.body || {};
      if (id) {
        await dbUpdate('student_assessments', payload, id);
      } else {
        await dbInsert('student_assessments', payload);
      }
      await audit(req.headers['x-user'], `Saved personality traits for ${payload.student_name}`, 'examinations');
      return res.json({ ok: true });
    }

    if (apiAction === 'save_class_attendance' && req.method === 'POST') {
      const { className, attDate, records } = req.body || {};
      const existing = await dbGet('attendance');
      const oldRecords = existing.filter(a => a.person_type === 'Student' && a.class_name === className && a.att_date === attDate);
      for (const old of oldRecords) {
        await dbDelete('attendance', old.id);
      }
      if (Array.isArray(records) && records.length) {
        await dbInsert('attendance', records);
      }
      await audit(req.headers['x-user'], `Saved attendance for ${className} on ${attDate} (${records.length} students)`, 'attendance');
      return res.json({ ok: true, count: records.length });
    }

    if (apiAction === 'leave_status' && req.method === 'POST') {
      const { id, status } = req.body || {};
      await dbUpdate('leave_requests', { status }, id);
      await audit(req.headers['x-user'], `Updated leave request #${id} to ${status}`, 'attendance');
      return res.json({ ok: true });
    }

    if (apiAction === 'promote' && req.method === 'POST') {
      const { fromClass, toClass } = req.body || {};
      const students = await dbGet('students');
      const targets = students.filter(s => s.class_name === fromClass && (s.status || 'ACTIVE') === 'ACTIVE');
      for (const st of targets) {
        await dbUpdate('students', { class_name: toClass }, st.id);
      }
      await audit(req.headers['x-user'], `Promoted ${targets.length} students from ${fromClass} to ${toClass}`, 'students');
      return res.json({ ok: true, count: targets.length });
    }

    if (apiAction === 'status' && req.method === 'POST') {
      const { id, status } = req.body || {};
      await dbUpdate('students', { status }, id);
      await audit(req.headers['x-user'], `Updated student #${id} status to ${status}`, 'students');
      return res.json({ ok: true });
    }

    if (apiAction === 'update_branding' && req.method === 'POST') {
      const brandData = await dbGet('school_branding');
      const payload = { ...req.body };
      if (brandData.length) await dbUpdate('school_branding', payload, brandData[0].id);
      else await dbInsert('school_branding', payload);
      await audit(req.headers['x-user'], 'Updated School Branding & Settings', 'settings');
      return res.json({ ok: true });
    }

    if (apiAction === 'bulk' && req.method === 'POST') {
      const table = req.query.table;
      const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
      if (!rows.length) return res.status(400).json({ ok: false, message: 'No valid rows found in CSV' });
      await dbInsert(table, rows);
      await audit(req.headers['x-user'], `Bulk imported ${rows.length} rows into ${table}`, table);
      return res.json({ ok: true, count: rows.length });
    }

    if (apiAction === 'data') {
      const table = req.query.table;
      if (req.method === 'GET') return res.json(await dbGet(table));
      if (req.method === 'POST') {
        const payload = { ...req.body };
        if (table === 'exam_marks') {
          const pct = (Number(payload.marks_obtained) / Number(payload.total_marks)) * 100;
          payload.grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 40 ? 'D' : 'F';
        }
        if (table === 'fee_challans') {
          const due = Number(payload.amount_due);
          const paid = Number(payload.amount_paid || 0);
          payload.status = paid >= due ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
        }
        await dbInsert(table, payload);
        await audit(req.headers['x-user'], `Added record in ${table}`, table);
        return res.json({ ok: true });
      }
      if (req.method === 'DELETE') {
        await dbDelete(table, req.query.id);
        await audit(req.headers['x-user'], `Deleted record #${req.query.id} from ${table}`, table);
        return res.json({ ok: true });
      }
    }
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message });
  }

  next();
});

const CLIENT_JS = Buffer.from(`
  const CATALOG = ${JSON.stringify(SYSTEM_CATALOG)};
  const PRESET_CLASSES = ${JSON.stringify(SCHOOL_CLASSES_PRESET)};
  const DEFAULT_SUBJECTS = ${JSON.stringify(DEFAULT_SUBJECTS_PRESET)};
  const DEFAULT_GRADING = ${JSON.stringify(DEFAULT_GRADING_PRESET)};
  let currentUser = localStorage.getItem('tlz_user');
  let currentRole = localStorage.getItem('tlz_role');
  let lastRows = [];
  let studentFilterClass = 'ALL';
  let acadTab = 'homework';
  let attTab = 'student_att';
  let examTab = 'bulk_marks';

  // Award Lists State (Exact match to Edubest Cloud screenshots)
  let awardMode = 'SINGLE'; // 'SINGLE' | 'MULTI_SECTION' | 'COMBINED' | 'QUICK'
  let activeAwardList = null; // When user clicks Generate and Add Marks / Add Marks / Next: Enter Marks
  let combSubjRows = [{ subject: 'English', examDate: new Date().toISOString().split('T')[0], totalMarks: 100, teacher: '' }];
  let quickSubjRows = [{ subject: 'English', examDate: new Date().toISOString().split('T')[0], totalMarks: 100, teacher: '' }];
  let savedAwardLists = JSON.parse(localStorage.getItem('tlz_award_lists') || '[]');
  let awFilterType = 'ALL';
  let awSearchQuery = '';

  let examSelClass = '';
  let examSelTerm = '1st Term';
  let ttFilterClass = 'ALL';
  let hwCardClass = '';
  let hwCardDate = new Date().toISOString().split('T')[0];
  let hwThemeChoice = 'AUTO';
  let hwQuoteIndex = 0;
  let sylCardClass = '';
  let sylCardTerm = '1st Term';
  let attSelectedClass = '';
  let attSelectedDate = new Date().toISOString().split('T')[0];
  let reportDate = new Date().toISOString().split('T')[0];
  let ageFilterClass = 'ALL';
  let schoolBranding = {
    school_name: 'THE LEARNING ZONE SYSTEM OF EDUCATION HASILPUR',
    school_address: 'Adda 143 Murad, Hasilpur',
    school_phone: '0300-1234567',
    school_slogan: 'Soaring To Achieve Excellence Together',
    school_logo: ''
  };

  function persistAwardLists() {
    localStorage.setItem('tlz_award_lists', JSON.stringify(savedAwardLists));
  }

  const DAILY_QUOTES = [
    '"With faith, discipline, and unity, every student can soar to excellence."',
    '"Education is the most powerful weapon which you can use to change the world."',
    '"Small daily improvements over time lead to stunning academic results."',
    '"Respect your parents and teachers, and success will follow your footsteps."',
    '"Hard work beats talent when talent does not work hard."'
  ];

  const CLASS_COLOR_THEMES = {
    EMERALD: { name: 'Emerald Green (Default)', grad1: '#10b981', grad2: '#059669', boxBg: '#047857', tableHead: '#065f46', titleColor: '#ffffff', subColor: '#fef08a', labelColor: '#a7f3d0', footerText: '#059669' },
    PINK:    { name: 'Rose Pink (Play Group)', grad1: '#ec4899', grad2: '#db2777', boxBg: '#be185d', tableHead: '#9d174d', titleColor: '#ffffff', subColor: '#fef08a', labelColor: '#fbcfe8', footerText: '#be185d' },
    BLUE:    { name: 'Royal Blue (Nursery)', grad1: '#2563eb', grad2: '#1d4ed8', boxBg: '#1e40af', tableHead: '#1e3a8a', titleColor: '#ffffff', subColor: '#fde047', labelColor: '#bfdbfe', footerText: '#1d4ed8' },
    PURPLE:  { name: 'Royal Purple (KG)', grad1: '#8b5cf6', grad2: '#7c3aed', boxBg: '#6d28d9', tableHead: '#5b21b6', titleColor: '#ffffff', subColor: '#fef08a', labelColor: '#ddd6fe', footerText: '#6d28d9' },
    TEAL:    { name: 'Ocean Teal (Class 3-4)', grad1: '#0d9488', grad2: '#0f766e', boxBg: '#115e59', tableHead: '#134e4a', titleColor: '#ffffff', subColor: '#fef08a', labelColor: '#99f6e4', footerText: '#0f766e' },
    INDIGO:  { name: 'Deep Indigo (Class 5-6)', grad1: '#4f46e5', grad2: '#4338ca', boxBg: '#3730a3', tableHead: '#312e81', titleColor: '#ffffff', subColor: '#fde047', labelColor: '#c7d2fe', footerText: '#3730a3' },
    ORANGE:  { name: 'Amber Orange (Class 7-8)', grad1: '#ea580c', grad2: '#c2410c', boxBg: '#9a3412', tableHead: '#7c2d12', titleColor: '#ffffff', subColor: '#fef9c3', labelColor: '#fed7aa', footerText: '#c2410c' },
    CRIMSON: { name: 'Crimson Maroon (9th-10th)', grad1: '#e11d48', grad2: '#be123c', boxBg: '#9f1239', tableHead: '#881337', titleColor: '#ffffff', subColor: '#fef08a', labelColor: '#fecdd3', footerText: '#9f1239' }
  };

  function resolveThemeForClass(className, choice) {
    if (choice && choice !== 'AUTO' && CLASS_COLOR_THEMES[choice]) return CLASS_COLOR_THEMES[choice];
    const c = String(className || '').toLowerCase();
    if (c.includes('play')) return CLASS_COLOR_THEMES.PINK;
    if (c.includes('nursery')) return CLASS_COLOR_THEMES.BLUE;
    if (c.includes('kinder') || c.includes('kg')) return CLASS_COLOR_THEMES.PURPLE;
    if (c.includes('class 1') || c.includes('class 2')) return CLASS_COLOR_THEMES.EMERALD;
    if (c.includes('class 3') || c.includes('class 4')) return CLASS_COLOR_THEMES.TEAL;
    if (c.includes('class 5') || c.includes('class 6')) return CLASS_COLOR_THEMES.INDIGO;
    if (c.includes('class 7') || c.includes('class 8')) return CLASS_COLOR_THEMES.ORANGE;
    if (c.includes('9th') || c.includes('10th')) return CLASS_COLOR_THEMES.CRIMSON;
    return CLASS_COLOR_THEMES.EMERALD;
  }

  function computeGradeFromRules(pct, rules) {
    const list = rules && rules.length ? rules : DEFAULT_GRADING;
    const sorted = [...list].sort((a, b) => Number(b.min_pct) - Number(a.min_pct));
    for (const r of sorted) {
      if (pct >= Number(r.min_pct)) return { grade: r.grade_label, remarks: r.remarks || '' };
    }
    return { grade: 'F', remarks: 'Needs Hard Work' };
  }

  function getAutoSubjectTeacherRemark(pct) {
    if (pct >= 90) return 'Outstanding Mastery';
    if (pct >= 80) return 'Excellent Performance';
    if (pct >= 70) return 'Very Good Effort';
    if (pct >= 60) return 'Good, Can Do Better';
    if (pct >= 40) return 'Satisfactory, Needs Practice';
    return 'Needs Special Attention';
  }

  function getAutoPrincipalRemark(overallPct, passed) {
    if (!passed) return 'Requires dedicated daily revision and close parental supervision to improve academic standing.';
    if (overallPct >= 90) return 'Exceptional achievement! Keep soaring to achieve excellence and continue inspiring your peers.';
    if (overallPct >= 80) return 'Commendable academic performance! Maintain this dedication and aim even higher.';
    if (overallPct >= 70) return 'A very good result. With a little more focus, you can easily reach the top tier.';
    if (overallPct >= 60) return 'Good progress shown. Consistent daily study habits will further strengthen your results.';
    return 'Promoted with encouragement. Extra effort in core subjects is strongly recommended.';
  }

  function mapPersonalityCode(val) {
    const str = String(val || '1').trim();
    if (str === '1' || str.toLowerCase() === 'excellent') return { code: 1, assessment: 'Excellent', grade: 'A' };
    if (str === '2' || str.toLowerCase() === 'very good') return { code: 2, assessment: 'Very Good', grade: 'B' };
    if (str === '3' || str.toLowerCase() === 'good') return { code: 3, assessment: 'Good', grade: 'C' };
    return { code: 4, assessment: 'Satisfactory', grade: 'D' };
  }

  function computePersonalitySummary(traitsObj) {
    const t = traitsObj || {};
    const items = [
      { label: '1. Punctuality & Regularity', info: mapPersonalityCode(t.punctuality || '1') },
      { label: '2. Behavior & Discipline', info: mapPersonalityCode(t.discipline || '1') },
      { label: '3. Cleanliness & Uniform', info: mapPersonalityCode(t.cleanliness || '2') },
      { label: '4. Class Participation & Confidence', info: mapPersonalityCode(t.participation || '2') },
      { label: '5. Homework & Responsibility', info: mapPersonalityCode(t.homework_habit || '1') }
    ];
    const avgCode = items.reduce((sum, it) => sum + it.info.code, 0) / items.length;
    let overallGrade = 'A', overallRemark = 'Exemplary character, discipline, and attitude towards learning.';
    if (avgCode > 3.2) { overallGrade = 'D'; overallRemark = 'Satisfactory conduct; needs more consistency and active participation.'; }
    else if (avgCode > 2.3) { overallGrade = 'C'; overallRemark = 'Good behavior and cooperative attitude; keep improving daily habits.'; }
    else if (avgCode > 1.5) { overallGrade = 'B'; overallRemark = 'Very good discipline, neatness, and responsible classroom conduct.'; }
    return { items, overallGrade, overallRemark };
  }

  window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('loginBtn').onclick = doLogin;
    document.getElementById('logoutBtn').onclick = logout;
    document.querySelectorAll('aside button[data-key]').forEach(btn => {
      btn.onclick = () => selectModule(btn.dataset.key, btn);
    });
    if (currentUser) fetchBrandingAndApp();
  });

  async function fetchBrandingAndApp() {
    try {
      const summary = await (await fetch('/?api=summary')).json();
      if (summary.branding) schoolBranding = summary.branding;
      showApp();
    } catch (e) {
      showApp();
    }
  }

  async function doLogin() {
    const errBox = document.getElementById('loginErr');
    const userVal = document.getElementById('loginUser').value.trim();
    const passVal = document.getElementById('loginPass').value.trim();
    const roleVal = document.getElementById('loginRole').value;
    errBox.style.color = '#2563eb';
    errBox.innerText = 'Signing in...';
    try {
      const res = await fetch('/?api=login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userVal, password: passVal, role: roleVal })
      });
      const data = await res.json();
      if (data.ok) {
        localStorage.setItem('tlz_user', data.user);
        localStorage.setItem('tlz_role', data.role);
        currentUser = data.user;
        currentRole = data.role;
        fetchBrandingAndApp();
      } else {
        errBox.style.color = '#dc2626';
        errBox.innerText = data.message || 'Invalid credentials';
      }
    } catch (err) {
      errBox.style.color = '#dc2626';
      errBox.innerText = 'Error: ' + err.message;
    }
  }

  function showApp() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    document.getElementById('roleBadge').innerText = currentRole + ' (' + currentUser + ')';
    selectModule('dashboard');
  }

  function logout() {
    localStorage.clear();
    location.href = '/';
  }

  function formatDateDDMMYYYY(dStr) {
    if (!dStr) {
      const d = new Date();
      return String(d.getDate()).padStart(2,'0') + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + d.getFullYear();
    }
    const p = dStr.split('T')[0].split('-');
    return p.length === 3 && p[0].length === 4 ? p[2] + '-' + p[1] + '-' + p[0] : dStr;
  }

  function calculateAgeText(dobStr) {
    if (!dobStr) return 'Not Entered';
    const b = new Date(dobStr);
    if (isNaN(b.getTime())) return 'Invalid DOB';
    const now = new Date();
    let years = now.getFullYear() - b.getFullYear();
    let months = now.getMonth() - b.getMonth();
    if (now.getDate() < b.getDate()) months--;
    if (months < 0) { years--; months += 12; }
    return years + ' Yrs, ' + months + ' Mos';
  }

  function getDayAndFancyDate(dStr) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const parts = (dStr || '').split('-');
    const dt = parts.length === 3 ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])) : new Date();
    const dayName = days[dt.getDay()];
    const fancyDate = String(dt.getDate()).padStart(2, '0') + ' ' + months[dt.getMonth()] + ' ' + dt.getFullYear();
    return { dayName, fancyDate };
  }

  function buildClassOptions(dbClasses) {
    const list = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
    return list.map(c => {
      const label = c.class_name + ' - ' + c.section_name;
      return '<option value="' + label + '">' + label + '</option>';
    }).join('');
  }

  function buildDistinctClassNames(dbClasses) {
    const list = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
    return Array.from(new Set(list.map(c => c.class_name)));
  }

  function buildSubjectOptions(dbSubjects) {
    const list = dbSubjects && dbSubjects.length ? dbSubjects : DEFAULT_SUBJECTS;
    return list.map(s => '<option value="' + s.subject_name + '">' + s.subject_name + '</option>').join('');
  }

  function downloadSampleCSV(type) {
    const content = type === 'students'
      ? 'admission_no,full_name,class_name,guardian_name,phone,gender,dob,status\\nADM-101,Muhammad Bilal,Play Group - Butterfly,Tariq Mahmood,0300-1234567,Male,2021-05-14,ACTIVE\\nADM-102,Ayesha Noor,Nursery - Rainbow,Muhammad Ashraf,0301-7654321,Female,2020-08-22,ACTIVE'
      : 'emp_code,full_name,designation,department,basic_salary\\nEMP-01,Ms. Uzma Amin,Principal & STEAM Lead,Administration,65000\\nEMP-02,Sir Kamran Ali,Senior Science Teacher,Academics,42000';
    const blob = new Blob([content], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'TLZ_' + type + '_sample.csv';
    a.click();
  }

  function parseCSV(text) {
    const lines = text.split(/\\r?\\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).map(line => {
      const cols = line.split(',').map(c => c.trim());
      const obj = {};
      headers.forEach((h, i) => { obj[h] = cols[i] || ''; });
      return obj;
    });
  }

  function openWhatsAppAlert(phone, customMsg) {
    let clean = String(phone || '').replace(/[^0-9]/g, '');
    if (clean.startsWith('0')) clean = '92' + clean.slice(1);
    window.open('https://wa.me/' + clean + '?text=' + encodeURIComponent(customMsg), '_blank');
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function buildScreenshotDiaryCanvas(opts) {
    const { mode, className, teacherName, dateOrTerm, isDate, items, quoteText, reminderText, themeChoice } = opts;
    const theme = resolveThemeForClass(className, themeChoice);

    const canvasW = 860;
    const rowH = 68;
    const headerH = 262;
    const footerAreaH = mode === 'DIARY' ? 235 : 155;
    const canvasH = Math.max(660, headerH + items.length * rowH + footerAreaH);

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const topH = 212;
    const grad = ctx.createLinearGradient(0, 0, canvasW, topH);
    grad.addColorStop(0, theme.grad1);
    grad.addColorStop(1, theme.grad2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, topH);

    ctx.save();
    ctx.beginPath();
    ctx.arc(62, 62, 38, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fde047';
    ctx.stroke();
    ctx.clip();
    if (schoolBranding.school_logo) {
      try {
        const img = new Image();
        img.src = schoolBranding.school_logo;
        await new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; });
        ctx.drawImage(img, 26, 26, 72, 72);
      } catch (e) {}
    } else {
      ctx.fillStyle = theme.tableHead;
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TLZ', 62, 70);
    }
    ctx.restore();

    const badgeLabel = mode === 'DIARY' ? 'DAILY HOMEWORK DIARY' : 'TERM SYLLABUS OVERVIEW';
    ctx.fillStyle = '#fef08a';
    drawRoundRect(ctx, 118, 22, 240, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#713f12';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeLabel, 238, 39);

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.titleColor;
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(schoolBranding.school_name.toUpperCase().slice(0, 32), 118, 76);

    const pureClassTitle = className.split(' - ')[0].toUpperCase();
    ctx.fillStyle = theme.subColor;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(pureClassTitle + ' - ' + (mode === 'DIARY' ? 'DAILY HOMEWORK SCHEDULE' : 'CURRICULUM & SYLLABUS'), 118, 98);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    drawRoundRect(ctx, canvasW - 195, 24, 165, 58, 12);
    ctx.fill();
    if (isDate) {
      const { dayName, fancyDate } = getDayAndFancyDate(dateOrTerm);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.labelColor;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(dayName, canvasW - 112, 47);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(fancyDate, canvasW - 112, 70);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.labelColor;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('ACADEMIC TERM', canvasW - 112, 47);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(dateOrTerm, canvasW - 112, 70);
    }

    const halfW = (canvasW - 76) / 2;
    ctx.fillStyle = theme.boxBg;
    drawRoundRect(ctx, 28, 122, halfW, 68, 12);
    ctx.fill();
    drawRoundRect(ctx, 48 + halfW, 122, halfW, 68, 12);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.labelColor;
    ctx.font = 'bold 11.5px system-ui, sans-serif';
    ctx.fillText('CLASS & SECTION', 46, 145);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(className, 46, 173);

    ctx.fillStyle = theme.labelColor;
    ctx.font = 'bold 11.5px system-ui, sans-serif';
    ctx.fillText('CLASS TEACHER', 66 + halfW, 145);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(teacherName || 'Assigned Teacher', 66 + halfW, 173);

    ctx.fillStyle = theme.tableHead;
    ctx.fillRect(0, topH, canvasW, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('SUBJECT', 46, topH + 24);
    ctx.fillText(mode === 'DIARY' ? 'HOMEWORK' : 'CHAPTERS / SYLLABUS', 205, topH + 24);
    ctx.fillText(mode === 'DIARY' ? 'DETAIL' : 'STATUS', 585, topH + 24);

    const badgeStyles = [
      { pill: '#2563eb', border: '#93c5fd', bg: '#eff6ff' },
      { pill: '#d97706', border: '#fcd34d', bg: '#fffbeb' },
      { pill: '#059669', border: '#6ee7b7', bg: '#ecfdf5' },
      { pill: '#6366f1', border: '#c7d2fe', bg: '#eef2ff' },
      { pill: '#e11d48', border: '#fecdd3', bg: '#fff1f2' },
      { pill: '#0d9488', border: '#99f6e4', bg: '#f0fdfa' }
    ];

    let curY = headerH;
    items.forEach((item, idx) => {
      const st = badgeStyles[idx % badgeStyles.length];
      ctx.fillStyle = '#ffffff';
      drawRoundRect(ctx, 28, curY, canvasW - 56, 54, 10);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = st.border;
      ctx.stroke();

      ctx.fillStyle = st.pill;
      drawRoundRect(ctx, 42, curY + 12, 132, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.subject.slice(0, 14), 108, curY + 32);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(String(item.homework || '').slice(0, 42), 205, curY + 32);

      ctx.fillStyle = '#475569';
      ctx.font = '14.5px system-ui, sans-serif';
      ctx.fillText(String(item.detail || '-').slice(0, 28), 585, curY + 32);

      curY += rowH;
    });

    if (mode === 'DIARY') {
      curY += 8;
      ctx.fillStyle = '#eff6ff';
      drawRoundRect(ctx, 28, curY, canvasW - 56, 66, 10);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#bfdbfe';
      ctx.stroke();

      ctx.fillStyle = '#2563eb';
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      ctx.fillText('★ THOUGHT OF THE DAY', 46, curY + 23);

      ctx.fillStyle = '#1e3a8a';
      ctx.font = 'italic bold 14px system-ui, sans-serif';
      ctx.fillText(quoteText || DAILY_QUOTES[0], 46, curY + 47);
      curY += 78;

      ctx.fillStyle = '#fffbeb';
      drawRoundRect(ctx, 28, curY, canvasW - 56, 40, 8);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 13.5px system-ui, sans-serif';
      ctx.fillText('📌 ' + (reminderText || "Please check & sign your child's homework diary daily."), 46, curY + 25);
      curY += 56;
    } else {
      curY += 18;
    }

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(46, curY + 26);
    ctx.lineTo(210, curY + 26);
    ctx.moveTo(canvasW - 210, curY + 26);
    ctx.lineTo(canvasW - 46, curY + 26);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("Teacher's Signature", 128, curY + 46);
    ctx.fillText("Principal's Signature", canvasW - 128, curY + 46);

    ctx.fillStyle = theme.footerText;
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText('THE LEARNING ZONE', canvasW / 2, curY + 44);

    const barY = canvasH - 12;
    ctx.fillStyle = theme.grad1;
    ctx.fillRect(0, barY, canvasW / 3, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(canvasW / 3, barY, canvasW / 3, 12);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect((canvasW / 3) * 2, barY, canvasW / 3, 12);

    return canvas;
  }

  async function exportOrShareCard(opts, shareDirect) {
    if (!opts.items.length) {
      alert('No entries found for ' + opts.className + ' (' + opts.dateOrTerm + '). Please add at least 1 subject row first!');
      return;
    }
    const canvas = await buildScreenshotDiaryCanvas(opts);
    const safeClass = opts.className.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = 'TLZ_' + opts.mode + '_' + safeClass + '.jpg';

    if (!shareDirect) {
      const link = document.createElement('a');
      link.download = fileName;
      link.href = canvas.toDataURL('image/jpeg', 0.95);
      link.click();
      return;
    }

    const jpgBlob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.95));
    const jpgFile = new File([jpgBlob], fileName, { type: 'image/jpeg' });
    const caption = '*' + schoolBranding.school_name + '*\\n' + (opts.mode === 'DIARY' ? 'Daily Homework Diary' : 'Term Syllabus') + ' — *' + opts.className + '* (' + opts.dateOrTerm + ')';

    if (navigator.canShare && navigator.canShare({ files: [jpgFile] })) {
      try {
        await navigator.share({ files: [jpgFile], title: opts.className + ' ' + opts.mode, text: caption });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    const link = document.createElement('a');
    link.download = fileName;
    link.href = canvas.toDataURL('image/jpeg', 0.95);
    link.click();

    try {
      const pngBlob = await new Promise(res => canvas.toBlob(res, 'image/png'));
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        alert('Diary JPG downloaded & copied to clipboard! WhatsApp Web is opening — open your Class Group and press Ctrl + V (Paste) to send directly.');
      } else {
        alert('Diary JPG downloaded! WhatsApp Web is opening — attach the downloaded JPG in your Class Group.');
      }
    } catch (e) {
      alert('Diary JPG downloaded! WhatsApp Web is opening — attach the downloaded JPG in your Class Group.');
    }
    window.open('https://web.whatsapp.com/', '_blank');
  }

  function printCustomReport(title, subtitle, headers, rowsHtml) {
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=920,height=950');
    const ths = headers.map(h => '<th style="padding:9px;border:1px solid #cbd5e1;text-align:left">' + h + '</th>').join('');
    w.document.write('<!DOCTYPE html><html><head><title>' + title + '</title><style>@page{size:A4;margin:15mm}body{font-family:system-ui,sans-serif;color:#0f172a}</style></head><body>' +
      '<div style="border-bottom:3px solid #1e3a8a;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center">' +
      '<div><h2 style="margin:0;color:#1e3a8a">' + schoolBranding.school_name + '</h2><p style="margin:2px 0 0;font-size:12.5px;color:#475569">' + schoolBranding.school_address + ' | ' + schoolBranding.school_phone + '</p></div>' +
      '<div style="font-size:12px;text-align:right"><strong>Printed:</strong> ' + today + '</div></div>' +
      '<h3 style="background:#1e3a8a;color:#fff;padding:7px 14px;border-radius:6px;display:inline-block">' + title + ' — ' + subtitle + '</h3>' +
      '<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:12.5px"><thead><tr style="background:#f1f5f9">' + ths + '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '<div style="margin-top:50px;display:flex;justify-content:space-between;font-size:12.5px"><span>Subject Teacher: ______________</span><span>Principal Signature: ______________</span></div>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function printTemplateResultCard(cardData, templateMode, gradingRulesList) {
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=940,height=1080');
    const rules = gradingRulesList && gradingRulesList.length ? gradingRulesList : DEFAULT_GRADING;

    const templateTitle = templateMode === 'FIRST'
      ? 'FIRST TERM EXAMINATION — OFFICIAL RESULT CARD'
      : templateMode === 'SECOND'
        ? 'SECOND TERM EXAMINATION — OFFICIAL RESULT CARD'
        : 'FINAL TERM EXAMINATION — ANNUAL PROGRESS REPORT CARD';

    const bannerColor = templateMode === 'FIRST' ? '#1e3a8a' : templateMode === 'SECOND' ? '#0f766e' : '#7f1d1d';

    const brandingHeader = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:62px;width:62px;object-fit:contain;border-radius:8px" />'
      : '<div style="width:62px;height:62px;background:' + bannerColor + ';color:#fbbf24;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;border:2px solid #fbbf24">TLZ</div>';

    const gradingRowsHtml = rules.map(g =>
      '<tr><td style="padding:2px 6px;border:1px solid #cbd5e1;font-weight:700;text-align:center">' + g.grade_label + '</td>' +
      '<td style="padding:2px 6px;border:1px solid #cbd5e1;text-align:center">' + g.min_pct + '% - ' + g.max_pct + '%</td>' +
      '<td style="padding:2px 6px;border:1px solid #cbd5e1">' + (g.remarks || '') + '</td></tr>'
    ).join('');

    let sumObt = 0, sumMax = 0;
    const subjectRowsHtml = cardData.subjects.map((sub, i) => {
      let rowObt = 0, rowMax = 0;
      if (templateMode === 'FIRST') {
        rowObt = sub.firstObt !== null ? sub.firstObt : 0;
        rowMax = sub.firstTot || 100;
      } else if (templateMode === 'SECOND') {
        rowObt = sub.secondObt !== null ? sub.secondObt : 0;
        rowMax = sub.secondTot || 100;
      } else {
        rowObt = (sub.firstObt || 0) + (sub.secondObt || 0) + (sub.finalObt || 0);
        rowMax = (sub.firstTot || 0) + (sub.secondTot || 0) + (sub.finalTot || 0);
        if (rowMax === 0) rowMax = 100;
      }
      sumObt += rowObt;
      sumMax += rowMax;
      const pct = rowMax > 0 ? (rowObt / rowMax) * 100 : 0;
      const grObj = computeGradeFromRules(pct, rules);
      const autoSubRemark = getAutoSubjectTeacherRemark(pct);

      const diff12 = (sub.secondObt !== null && sub.firstObt !== null) ? (sub.secondObt - sub.firstObt) : null;
      const compHtml = diff12 === null ? '-' : (diff12 > 0 ? '<span style="color:#16a34a;font-weight:700">+' + diff12 + ' &uarr;</span>' : diff12 < 0 ? '<span style="color:#dc2626;font-weight:700">' + diff12 + ' &darr;</span>' : '0');

      if (templateMode === 'FIRST') {
        return '<tr>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (i + 1) + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1"><strong>' + sub.subject + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + rowMax + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center"><strong>' + rowObt + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + pct.toFixed(1) + '%</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center"><strong>' + grObj.grade + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;font-size:11px;color:#334155">' + autoSubRemark + '</td>' +
        '</tr>';
      } else if (templateMode === 'SECOND') {
        return '<tr>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (i + 1) + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1"><strong>' + sub.subject + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (sub.firstObt !== null ? sub.firstObt + '/' + sub.firstTot : '-') + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + rowMax + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center"><strong>' + rowObt + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + compHtml + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + pct.toFixed(1) + '%</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center"><strong>' + grObj.grade + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;font-size:11px;color:#334155">' + autoSubRemark + '</td>' +
        '</tr>';
      } else {
        return '<tr>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (i + 1) + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1"><strong>' + sub.subject + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (sub.firstObt !== null ? sub.firstObt + '/' + sub.firstTot : '-') + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (sub.secondObt !== null ? sub.secondObt + '/' + sub.secondTot : '-') + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + compHtml + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + (sub.finalObt !== null ? sub.finalObt + '/' + sub.finalTot : '-') + '</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center;background:#f8fafc"><strong>' + rowObt + ' / ' + rowMax + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center">' + pct.toFixed(1) + '%</td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;text-align:center"><strong>' + grObj.grade + '</strong></td>' +
          '<td style="padding:5px 7px;border:1px solid #cbd5e1;font-size:11px;color:#334155">' + autoSubRemark + '</td>' +
        '</tr>';
      }
    }).join('');

    const totalObtWithBonus = sumObt + Number(cardData.practicalBonus || 0);
    const overallPct = sumMax > 0 ? (totalObtWithBonus / sumMax) * 100 : 0;
    const overallGradeObj = computeGradeFromRules(overallPct, rules);
    const passed = sumMax > 0 && overallPct >= 40;
    const autoPrincipalMsg = getAutoPrincipalRemark(overallPct, passed);

    const pSummary = computePersonalitySummary(cardData.traits);
    const personalityRowsHtml = pSummary.items.map(it =>
      '<tr>' +
        '<td style="padding:4px 8px;border:1px solid #cbd5e1"><strong>' + it.label + '</strong></td>' +
        '<td style="padding:4px 8px;border:1px solid #cbd5e1;text-align:center"><strong>' + it.info.code + '</strong> — ' + it.info.assessment + '</td>' +
        '<td style="padding:4px 8px;border:1px solid #cbd5e1;text-align:center;font-weight:800">' + it.info.grade + '</td>' +
      '</tr>'
    ).join('');

    const att = cardData.attendanceStats || { totalDays: 0, presentDays: 0, absentDays: 0, attPct: '100%' };

    const theadCols = templateMode === 'FIRST'
      ? '<th>#</th><th style="text-align:left">Subject</th><th>Max Marks</th><th>Obtained</th><th>%</th><th>Grade</th><th style="text-align:left">Subject Teacher Remarks</th>'
      : templateMode === 'SECOND'
        ? '<th>#</th><th style="text-align:left">Subject</th><th>1st Term</th><th>Max Marks</th><th>2nd Term</th><th>1st vs 2nd</th><th>%</th><th>Grade</th><th style="text-align:left">Subject Teacher Remarks</th>'
        : '<th>#</th><th style="text-align:left">Subject</th><th>1st Term</th><th>2nd Term</th><th>1st vs 2nd</th><th>Final Exam</th><th>Grand Total</th><th>%</th><th>Grade</th><th style="text-align:left">Subject Teacher Remarks</th>';

    const colSpanAggregate = templateMode === 'FIRST' ? 3 : templateMode === 'SECOND' ? 4 : 6;

    w.document.write('<!DOCTYPE html><html><head><title>' + templateTitle + ' - ' + cardData.studentName + '</title>' +
      '<style>@page{size:A4;margin:10mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0;font-size:11.5px}' +
      '.outer{border:3px double ' + bannerColor + ';padding:14px;border-radius:10px}' +
      '.hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid ' + bannerColor + ';padding-bottom:8px;margin-bottom:10px}' +
      '.banner{background:' + bannerColor + ';color:#fff;padding:6px 14px;border-radius:6px;font-weight:800;font-size:12.5px;letter-spacing:0.5px;text-align:center;margin-bottom:10px}' +
      'table{width:100%;border-collapse:collapse}' +
      'th{padding:5px 7px;border:1px solid ' + bannerColor + ';background:' + bannerColor + ';color:#fff;font-size:11px}' +
      '.boxes{display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:10px;margin:10px 0}' +
      '.sbox{border:1.5px solid ' + bannerColor + ';border-radius:8px;padding:8px 10px;background:#f8fafc;text-align:center}' +
      '.sbox h5{margin:0 0 3px;font-size:10px;color:#475569;text-transform:uppercase}' +
      '.sbox p{margin:0;font-size:15px;font-weight:900;color:' + bannerColor + '}' +
      '@media print{.no-print{display:none!important}}</style></head><body>' +
      '<div class="no-print" style="background:#fef08a;padding:8px 14px;margin-bottom:8px;border-radius:6px;display:flex;justify-content:space-between;align-items:center">' +
        '<span><strong>Tip:</strong> Click any text on this card to edit before printing, or click Print Now.</span>' +
        '<button onclick="window.print()" style="background:#16a34a;color:#fff;border:none;padding:7px 16px;border-radius:6px;font-weight:700;cursor:pointer">Print A4 Result Card</button>' +
      '</div>' +
      '<div class="outer" contenteditable="true">' +
        '<div class="hdr"><div style="display:flex;align-items:center;gap:10px">' + brandingHeader +
        '<div><h1 style="margin:0;font-size:17px;color:' + bannerColor + '">' + schoolBranding.school_name + '</h1>' +
        '<p style="margin:2px 0 0;font-size:11px;color:#475569">' + schoolBranding.school_address + ' | Ph: ' + schoolBranding.school_phone + '</p></div></div>' +
        '<div style="text-align:right;font-size:11px"><strong>Session:</strong> 2026-2027<br><strong>Issue Date:</strong> ' + today + '</div></div>' +

        '<div class="banner">' + templateTitle + '</div>' +

        '<div style="display:grid;grid-template-columns:1.35fr 1fr;gap:10px;margin-bottom:10px">' +
          '<table style="background:#f8fafc;font-size:11.5px">' +
            '<tr><th colspan="2" style="text-align:left">STUDENT INFORMATION</th></tr>' +
            '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1;width:38%"><strong>Student Name:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>' + cardData.studentName + '</strong></td></tr>' +
            '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Father Name:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1">' + cardData.guardianName + '</td></tr>' +
            '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Admission No:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1">' + cardData.admissionNo + '</td></tr>' +
            '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Class &amp; Section:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>' + cardData.className + '</strong></td></tr>' +
            '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Practical/Viva Bonus:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1">+' + (cardData.practicalBonus || 0) + ' Marks</td></tr>' +
          '</table>' +
          '<table style="font-size:10.5px">' +
            '<tr><th colspan="3">GRADING CRITERIA</th></tr>' +
            '<tr style="background:#e2e8f0;font-weight:700"><td style="padding:2px 6px;border:1px solid #cbd5e1;text-align:center">Grade</td><td style="padding:2px 6px;border:1px solid #cbd5e1;text-align:center">Percentage</td><td style="padding:2px 6px;border:1px solid #cbd5e1">Remarks</td></tr>' +
            gradingRowsHtml +
          '</table>' +
        '</div>' +

        '<table><thead><tr>' + theadCols + '</tr></thead><tbody>' + subjectRowsHtml +
        '<tr style="background:#eff6ff;font-weight:800;font-size:12px">' +
          '<td colspan="' + colSpanAggregate + '" style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right">GRAND TOTAL &amp; OVERALL RESULT:</td>' +
          '<td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center">' + totalObtWithBonus + ' / ' + sumMax + '</td>' +
          '<td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center">' + overallPct.toFixed(1) + '%</td>' +
          '<td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center">' + overallGradeObj.grade + '</td>' +
          '<td style="padding:6px 8px;border:1px solid #cbd5e1;color:' + (passed ? '#16a34a' : '#dc2626') + '">' + (passed ? 'PASSED' : 'FAIL') + '</td>' +
        '</tr></tbody></table>' +

        '<div class="boxes">' +
          '<div class="sbox"><h5>Class Position Box</h5><p>' + cardData.positionLabel + '</p></div>' +
          '<div class="sbox"><h5>Overall Grade Box</h5><p>' + overallGradeObj.grade + ' (' + overallPct.toFixed(1) + '%)</p></div>' +
          '<div class="sbox" style="text-align:left"><h5>Overall Achievement Remarks</h5><p style="font-size:12px;font-weight:700;color:#0f172a">' + overallGradeObj.remarks + ' — ' + (passed ? 'Promoted / Qualified' : 'Needs Improvement') + '</p></div>' +
        '</div>' +

        '<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:10px;margin-top:8px">' +
          '<div>' +
            '<table style="font-size:11px">' +
              '<thead><tr><th style="text-align:left">Personality Trait</th><th>Teacher Assessment (1-4)</th><th>Grade</th></tr></thead>' +
              '<tbody>' + personalityRowsHtml +
              '<tr style="background:#f1f5f9;font-weight:800">' +
                '<td style="padding:5px 8px;border:1px solid #cbd5e1">OVERALL PERSONALITY GRADE &amp; REMARKS</td>' +
                '<td style="padding:5px 8px;border:1px solid #cbd5e1;font-size:10.5px">' + pSummary.overallRemark + '</td>' +
                '<td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;font-size:13px;color:' + bannerColor + '">' + pSummary.overallGrade + '</td>' +
              '</tr></tbody>' +
            '</table>' +
            '<div style="font-size:9.5px;color:#475569;margin-top:3px">Scale: 1 = Excellent (A) | 2 = Very Good (B) | 3 = Good (C) | 4 = Satisfactory (D)</div>' +
          '</div>' +
          '<div>' +
            '<table style="font-size:11px;background:#f8fafc">' +
              '<thead><tr><th colspan="2">ATTENDANCE HISTORY</th></tr></thead>' +
              '<tbody>' +
                '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Total School Days:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center">' + att.totalDays + '</td></tr>' +
                '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Days Present:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;color:#16a34a;font-weight:700">' + att.presentDays + '</td></tr>' +
                '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Days Absent / Leave:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;color:#dc2626;font-weight:700">' + att.absentDays + '</td></tr>' +
                '<tr style="background:#eff6ff"><td style="padding:5px 8px;border:1px solid #cbd5e1"><strong>Attendance %:</strong></td><td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;font-weight:800">' + att.attPct + '</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +

        '<div style="margin-top:10px;padding:8px 12px;background:#fffbeb;border:1.5px solid #f59e0b;border-radius:6px;font-size:11.5px">' +
          '<strong>Principal Remarks:</strong> ' + autoPrincipalMsg +
        '</div>' +

        '<div style="margin-top:34px;display:flex;justify-content:space-between;font-size:11.5px">' +
          '<div>_____________________<br><strong>Class Teacher Signature</strong></div>' +
          '<div>_____________________<br><strong>Parent / Guardian Signature</strong></div>' +
          '<div style="text-align:right">_____________________<br><strong>Principal Signature &amp; Stamp</strong></div>' +
        '</div>' +
      '</div></body></html>');
    w.document.close();
    w.focus();
  }

  async function selectModule(key, btn) {
    document.querySelectorAll('aside button').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    const mod = CATALOG.find(m => m.key === key);
    document.getElementById('modTitle').innerText = mod.name;
    document.getElementById('subPills').innerHTML = mod.subModules.map(s => '<span class="pill">' + s + '</span>').join('');
    const ws = document.getElementById('workspace');

    if (key === 'dashboard') {
      const s = await (await fetch('/?api=summary')).json();
      const badge = document.getElementById('dbBadge');
      badge.innerText = s.dbConnected ? 'Supabase Permanent DB Connected' : 'Temporary Memory (Add Supabase Keys)';
      badge.style.background = s.dbConnected ? '#dcfce7' : '#fef3c7';
      badge.style.color = s.dbConnected ? '#166534' : '#92400e';
      ws.innerHTML = '<div class="cards">' +
        '<div class="stat"><h4>Active Students</h4><p>' + s.students + '</p></div>' +
        '<div class="stat"><h4>Total Staff</h4><p>' + s.staff + '</p></div>' +
        '<div class="stat"><h4>Classes &amp; Sections</h4><p>' + s.classes + '</p></div>' +
        '<div class="stat"><h4>Fees Collected</h4><p>PKR ' + s.feeCollected + '</p></div>' +
        '<div class="stat"><h4>Pending Fees</h4><p>PKR ' + s.feePending + '</p></div>' +
        '<div class="stat"><h4>Notices Sent</h4><p>' + s.notices + '</p></div>' +
      '</div>';
    } else if (key === 'students') {
      const [allStudents, dbClasses] = await Promise.all([
        (await fetch('/?api=data&table=students')).json(),
        (await fetch('/?api=data&table=classes')).json()
      ]);
      const classOptions = buildClassOptions(dbClasses);
      lastRows = studentFilterClass === 'ALL'
        ? allStudents
        : allStudents.filter(r => r.class_name === studentFilterClass);

      ws.innerHTML = '<div class="panel">' +
        '<div class="bulk-bar"><div><strong>1. Bulk Excel / CSV Import:</strong> Upload CSV to admit multiple students at once.</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-outline" id="dlSampleBtn">Download Sample CSV</button>' +
        '<input type="file" id="csvFile" accept=".csv" style="padding:5px;background:#fff" />' +
        '<button type="button" class="btn" id="uploadCsvBtn">Import CSV</button></div></div>' +

        '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
        '<div><strong>2. Bulk Class Promotion:</strong> Promote all active students of a class to next class.</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
          '<select id="promoFrom"><option value="">From Class...</option>' + classOptions + '</select>' +
          '<span>&rarr;</span>' +
          '<select id="promoTo"><option value="">To Next Class...</option>' + classOptions + '</select>' +
          '<button type="button" class="btn" style="background:#059669" id="promoBtn">Promote Class</button>' +
        '</div></div>' +

        '<h3>3. New Student Admission</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<input name="admission_no" placeholder="Adm No (ADM-101)" required />' +
          '<input name="full_name" placeholder="Student Full Name" required />' +
          '<select name="class_name" required>' + classOptions + '</select>' +
          '<input name="guardian_name" placeholder="Father / Guardian Name" required />' +
          '<input name="phone" placeholder="WhatsApp / Phone" required />' +
          '<select name="gender"><option>Male</option><option>Female</option></select>' +
          '<input name="dob" type="date" title="Date of Birth" />' +
          '<input type="hidden" name="status" value="ACTIVE" />' +
          '<button class="btn" type="submit">Admit Student</button>' +
        '</form>' +

        '<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 10px;flex-wrap:wrap;gap:10px">' +
          '<h3 style="margin:0">Student Directory (' + lastRows.length + ' Shown)</h3>' +
          '<div style="display:flex;align-items:center;gap:8px"><label style="font-size:13px;font-weight:600">Filter by Class:</label>' +
          '<select id="classFilterSelect"><option value="ALL">All Classes (' + allStudents.length + ')</option>' + classOptions + '</select></div>' +
        '</div>' +

        '<table><thead><tr><th>Adm No</th><th>Name</th><th>Class &amp; Section</th><th>Guardian</th><th>Phone</th><th>Age / DOB</th><th>Status</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map((r, idx) => '<tr><td><strong>' + r.admission_no + '</strong></td><td>' + r.full_name + '</td><td>' + r.class_name + '</td><td>' + r.guardian_name + '</td><td>' + r.phone + '</td>' +
        '<td>' + (r.dob ? formatDateDDMMYYYY(r.dob) + '<br><small style="color:#2563eb;font-weight:600">' + calculateAgeText(r.dob) + '</small>' : '-') + '</td>' +
        '<td><select class="st-status" data-id="' + r.id + '" style="padding:4px 6px;font-size:12px">' +
          '<option value="ACTIVE"' + ((r.status || 'ACTIVE') === 'ACTIVE' ? ' selected' : '') + '>ACTIVE</option>' +
          '<option value="TRANSFERRED"' + (r.status === 'TRANSFERRED' ? ' selected' : '') + '>TRANSFERRED</option>' +
          '<option value="ALUMNI"' + (r.status === 'ALUMNI' ? ' selected' : '') + '>ALUMNI</option>' +
        '</select></td>' +
        '<td><button class="btn-id" data-type="STUDENT" data-idx="' + idx + '">ID Card</button>' +
        '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';

      const cf = document.getElementById('classFilterSelect');
      if (cf) {
        cf.value = studentFilterClass;
        cf.onchange = () => { studentFilterClass = cf.value; selectModule('students'); };
      }
      const promoBtn = document.getElementById('promoBtn');
      if (promoBtn) {
        promoBtn.onclick = async () => {
          const fromClass = document.getElementById('promoFrom').value;
          const toClass = document.getElementById('promoTo').value;
          if (!fromClass || !toClass || fromClass === toClass) return alert('Select valid From and To classes!');
          if (!confirm('Promote all active students from ' + fromClass + ' to ' + toClass + '?')) return;
          promoBtn.innerText = 'Promoting...';
          const res = await fetch('/?api=promote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ fromClass, toClass })
          });
          const out = await res.json();
          alert('Promoted ' + out.count + ' students to ' + toClass + '!');
          selectModule('students');
        };
      }
      document.querySelectorAll('.st-status').forEach(sel => {
        sel.onchange = async () => {
          await fetch('/?api=status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: sel.dataset.id, status: sel.value })
          });
          selectModule('students');
        };
      });
      bindEvents('students', 'students');
    } else if (key === 'academics') {
      const [classesRows, subjectsRows, allocRows, staffRows, yearsRows, sylRows, ttRows, lpRows, hwRows, lmsRows] = await Promise.all([
        (await fetch('/?api=data&table=classes')).json(),
        (await fetch('/?api=data&table=subjects_master')).json(),
        (await fetch('/?api=data&table=subject_allocations')).json(),
        (await fetch('/?api=data&table=staff')).json(),
        (await fetch('/?api=data&table=academic_years')).json(),
        (await fetch('/?api=data&table=syllabus_records')).json(),
        (await fetch('/?api=data&table=class_timetable')).json(),
        (await fetch('/?api=data&table=lesson_plans')).json(),
        (await fetch('/?api=data&table=homework_records')).json(),
        (await fetch('/?api=data&table=lms_materials')).json()
      ]);

      const classList = classesRows && classesRows.length ? classesRows : PRESET_CLASSES;
      const firstClassLabel = classList[0].class_name + ' - ' + classList[0].section_name;
      if (!hwCardClass) hwCardClass = firstClassLabel;
      if (!sylCardClass) sylCardClass = firstClassLabel;

      const classOptions = buildClassOptions(classesRows);
      const subjectOptions = buildSubjectOptions(subjectsRows);
      const teacherOptions = staffRows.length
        ? staffRows.map(t => '<option value="' + t.full_name + '">' + t.full_name + ' (' + t.designation + ')</option>').join('')
        : '<option value="Ms. Uzma Amin">Ms. Uzma Amin</option><option value="Zahid Parveen">Zahid Parveen</option><option value="Mr. Muhammad Amin">Mr. Muhammad Amin</option>';

      const findTeacherForClass = (clsLabel) => {
        const found = classList.find(c => (c.class_name + ' - ' + c.section_name) === clsLabel);
        return found && found.class_teacher && found.class_teacher !== 'Assigned Teacher'
          ? found.class_teacher
          : (staffRows[0] ? staffRows[0].full_name : 'Ms. Uzma Amin');
      };

      const themeOptionsHtml = '<option value="AUTO">Auto Class-Wise Color</option>' +
        Object.entries(CLASS_COLOR_THEMES).map(([k, v]) => '<option value="' + k + '">' + v.name + '</option>').join('');

      const tabs = [
        { id: 'years', label: '1. Academic Years' },
        { id: 'classes', label: '2. Classes & Sections' },
        { id: 'subjects', label: '3. Subject Management & Teachers' },
        { id: 'syllabus', label: '4. Curriculum & Syllabus (JPG)' },
        { id: 'timetable', label: '5. Class Timetable' },
        { id: 'lessons', label: '6. Lesson Planning' },
        { id: 'homework', label: '7. Daily Diary / Homework (JPG)' },
        { id: 'lms', label: '8. Digital LMS Portal' }
      ];

      const tabBarHtml = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">' +
        tabs.map(t => '<button type="button" class="acad-tab-btn" data-tab="' + t.id + '" style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;font-weight:600;font-size:12.5px;background:' + (acadTab === t.id ? '#1e3a8a' : '#fff') + ';color:' + (acadTab === t.id ? '#fff' : '#1e293b') + '">' + t.label + '</button>').join('') +
      '</div>';

      let tabBodyHtml = '';

      if (acadTab === 'years') {
        tabBodyHtml = '<div class="panel"><h3>Academic Years &amp; Sessions</h3>' +
          '<form class="grid-form acad-form" data-table="academic_years">' +
            '<input name="year_title" placeholder="Session (e.g. 2026-2027)" required />' +
            '<input name="start_date" type="date" required />' +
            '<input name="end_date" type="date" required />' +
            '<select name="status"><option value="ACTIVE">ACTIVE</option><option value="UPCOMING">UPCOMING</option><option value="ARCHIVED">ARCHIVED</option></select>' +
            '<button class="btn" type="submit">Add Session</button>' +
          '</form>' +
          '<table><thead><tr><th>Academic Session</th><th>Start Date</th><th>End Date</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + yearsRows.map(r => '<tr><td><strong>' + r.year_title + '</strong></td><td>' + formatDateDDMMYYYY(r.start_date) + '</td><td>' + formatDateDDMMYYYY(r.end_date) + '</td>' +
          '<td><span style="background:' + (r.status === 'ACTIVE' ? '#dcfce7' : '#e2e8f0') + ';color:' + (r.status === 'ACTIVE' ? '#166534' : '#475569') + ';padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700">' + r.status + '</span></td>' +
          '<td><button type="button" class="btn-print set-yr-btn" data-id="' + r.id + '">Set Active</button>' +
          '<button class="btn-del" data-table="academic_years" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'classes') {
        tabBodyHtml = '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>The Learning Zone Structure:</strong> Load all 49 official Classes &amp; Sections (including <strong>All Section</strong> for every class) in one click.</div>' +
          '<button type="button" class="btn" style="background:#059669" id="loadPresetBtn">Load All School Classes</button></div>' +
          '<h3>Classes &amp; Sections (' + classesRows.length + ')</h3>' +
          '<form class="grid-form acad-form" data-table="classes">' +
            '<input name="class_name" placeholder="Class (e.g. Nursery)" required />' +
            '<input name="section_name" placeholder="Section (e.g. All Section)" required />' +
            '<input name="class_teacher" placeholder="Class Teacher Name" required />' +
            '<button class="btn" type="submit">Add Class</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Section / Group</th><th>Class Teacher</th><th>Action</th></tr></thead>' +
          '<tbody>' + classesRows.map(r => '<tr><td><strong>' + r.class_name + '</strong></td><td>' + r.section_name + '</td><td>' + r.class_teacher + '</td>' +
          '<td><button class="btn-del" data-table="classes" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'subjects') {
        tabBodyHtml = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>Step A — School Master Subjects (' + subjectsRows.length + '):</strong> Load all 13 standard school subjects or add your own subject below.</div>' +
            '<button type="button" class="btn" style="background:#059669" id="loadSubjPresetBtn">Load Default Subjects</button>' +
          '</div>' +
          '<form class="grid-form acad-form" data-table="subjects_master">' +
            '<input name="subject_code" placeholder="Code (e.g. ENG)" required />' +
            '<input name="subject_name" placeholder="Subject Name (e.g. English)" required />' +
            '<select name="category"><option>Compulsory</option><option>Science Group</option><option>Elective / Group</option><option>Activity</option></select>' +
            '<button class="btn" type="submit">Add New Subject</button>' +
          '</form>' +
          '<table><thead><tr><th>Code</th><th>Subject Name</th><th>Category</th><th>Action</th></tr></thead>' +
          '<tbody>' + subjectsRows.map(r => '<tr><td><strong>' + (r.subject_code || '-') + '</strong></td><td>' + r.subject_name + '</td><td><span class="pill">' + (r.category || 'Compulsory') + '</span></td>' +
          '<td><button class="btn-del" data-table="subjects_master" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table>' +
        '</div>' +

        '<div class="panel"><h3>Step B — Class-Wise Subject &amp; Teacher Assignments</h3>' +
          '<form class="grid-form acad-form" data-table="subject_allocations">' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<select name="teacher_name" required>' + teacherOptions + '</select>' +
            '<button class="btn" type="submit">Assign Subject &amp; Teacher</button>' +
          '</form>' +
          '<table><thead><tr><th>Class &amp; Section</th><th>Subject</th><th>Assigned Teacher</th><th>Action</th></tr></thead>' +
          '<tbody>' + allocRows.map(r => '<tr><td>' + r.class_name + '</td><td><strong>' + r.subject_name + '</strong></td><td>' + r.teacher_name + '</td>' +
          '<td><button class="btn-del" data-table="subject_allocations" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table>' +
        '</div>';
      } else if (acadTab === 'syllabus') {
        tabBodyHtml = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
            '<div><strong>WhatsApp Group Syllabus JPG Card:</strong> Select Class, Term &amp; Color Theme to download or share.</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="sylCardClassSel">' + classOptions + '</select>' +
              '<select id="sylCardTermSel"><option>1st Term</option><option>2nd Term</option><option>Final Term</option></select>' +
              '<select id="sylThemeSel">' + themeOptionsHtml + '</select>' +
              '<button type="button" class="btn" style="background:#1e3a8a" id="dlSylJpgBtn">Download JPG</button>' +
              '<button type="button" class="btn" style="background:#16a34a" id="shareSylWaBtn">Share JPG on WhatsApp</button>' +
            '</div>' +
          '</div>' +
          '<h3>Curriculum &amp; Term-Wise Syllabus</h3>' +
          '<form class="grid-form acad-form" data-table="syllabus_records">' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<select name="term_name"><option>1st Term</option><option>2nd Term</option><option>Final Term</option></select>' +
            '<input name="topics" placeholder="Chapters / Syllabus Details" required />' +
            '<input type="hidden" name="status" value="IN PROGRESS" />' +
            '<button class="btn" type="submit">Add Syllabus</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Subject</th><th>Term</th><th>Chapters / Topics</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + sylRows.map(r => '<tr><td>' + r.class_name + '</td><td><strong>' + r.subject_name + '</strong></td><td>' + r.term_name + '</td><td>' + r.topics + '</td>' +
          '<td><button type="button" class="btn-outline tog-syl-btn" data-id="' + r.id + '" data-st="' + (r.status === 'COMPLETED' ? 'IN PROGRESS' : 'COMPLETED') + '">' + r.status + '</button></td>' +
          '<td><button class="btn-del" data-table="syllabus_records" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'timetable') {
        const filteredTT = ttFilterClass === 'ALL' ? ttRows : ttRows.filter(r => r.class_name === ttFilterClass);
        lastRows = filteredTT;
        tabBodyHtml = '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">' +
            '<h3 style="margin:0">Class Timetable (' + filteredTT.length + ')</h3>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<select id="ttFilterSel"><option value="ALL">All Classes</option>' + classOptions + '</select>' +
              '<button type="button" class="btn-print" id="printTtBtn">Print Timetable</button>' +
            '</div>' +
          '</div>' +
          '<form class="grid-form acad-form" data-table="class_timetable">' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="day_name"><option>Mon - Sat (Daily)</option><option>Monday</option><option>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option><option>Saturday</option></select>' +
            '<input name="period_no" placeholder="Period (e.g. 1st Period)" required />' +
            '<input name="time_slot" placeholder="Time (08:30 - 09:10 AM)" required />' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<select name="teacher_name" required>' + teacherOptions + '</select>' +
            '<button class="btn" type="submit">Add Period</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Day</th><th>Period</th><th>Time</th><th>Subject</th><th>Teacher</th><th>Action</th></tr></thead>' +
          '<tbody>' + filteredTT.map(r => '<tr><td><strong>' + r.class_name + '</strong></td><td>' + r.day_name + '</td><td>' + r.period_no + '</td><td>' + r.time_slot + '</td><td>' + r.subject_name + '</td><td>' + r.teacher_name + '</td>' +
          '<td><button class="btn-del" data-table="class_timetable" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'lessons') {
        tabBodyHtml = '<div class="panel"><h3>Teacher Lesson Planning</h3>' +
          '<form class="grid-form acad-form" data-table="lesson_plans">' +
            '<input name="plan_date" type="date" value="' + attSelectedDate + '" required />' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<select name="teacher_name" required>' + teacherOptions + '</select>' +
            '<input name="topic_title" placeholder="Lesson Topic / Unit" required />' +
            '<input name="objectives" placeholder="Learning Objectives / Activity" required />' +
            '<button class="btn" type="submit">Save Lesson Plan</button>' +
          '</form>' +
          '<table><thead><tr><th>Date</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Topic</th><th>Objectives</th><th>Action</th></tr></thead>' +
          '<tbody>' + lpRows.map(r => '<tr><td>' + formatDateDDMMYYYY(r.plan_date) + '</td><td>' + r.class_name + '</td><td><strong>' + r.subject_name + '</strong></td><td>' + r.teacher_name + '</td><td>' + r.topic_title + '</td><td>' + r.objectives + '</td>' +
          '<td><button class="btn-del" data-table="lesson_plans" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'homework') {
        const defaultTeacher = findTeacherForClass(hwCardClass);
        tabBodyHtml = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
            '<div><strong>1. WhatsApp Class Group Daily Diary JPG:</strong> Select Class, Date, Teacher &amp; Header Theme.</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="hwCardClassSel">' + classOptions + '</select>' +
              '<input type="date" id="hwCardDateSel" value="' + hwCardDate + '" />' +
              '<input id="hwTeacherInput" value="' + defaultTeacher + '" placeholder="Class Teacher Name" style="width:155px" />' +
              '<select id="hwThemeSel">' + themeOptionsHtml + '</select>' +
              '<button type="button" class="btn" style="background:#1e3a8a" id="dlHwJpgBtn">Download JPG</button>' +
              '<button type="button" class="btn" style="background:#16a34a" id="shareHwWaBtn">Share JPG on WhatsApp</button>' +
            '</div>' +
          '</div>' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div style="flex:1"><strong>Thought of the Day:</strong> <span id="quotePreviewText" style="font-style:italic;color:#1e3a8a">' + DAILY_QUOTES[hwQuoteIndex] + '</span></div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<input id="hwReminderInput" value="Please check &amp; sign your child\\'s homework diary daily." style="width:280px" />' +
              '<button type="button" class="btn-outline" id="changeQuoteBtn">Change Quote</button>' +
            '</div>' +
          '</div>' +
          '<h3>2. Add Subject Homework &amp; Detail</h3>' +
          '<form class="grid-form acad-form" data-table="homework_records">' +
            '<input name="hw_date" type="date" value="' + hwCardDate + '" required />' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<input name="homework_text" placeholder="Homework (e.g. Exercise 5 / First 3)" required />' +
            '<input name="detail_text" placeholder="Detail (Book, Chapter, Pg # or -)" value="-" />' +
            '<input type="hidden" name="due_date" value="' + hwCardDate + '" />' +
            '<button class="btn" type="submit">+ Add Row to Diary</button>' +
          '</form>' +
          '<table><thead><tr><th>Date</th><th>Class</th><th>Subject</th><th>Homework</th><th>Detail</th><th>Action</th></tr></thead>' +
          '<tbody>' + hwRows.map(r => '<tr><td>' + formatDateDDMMYYYY(r.hw_date) + '</td><td><strong>' + r.class_name + '</strong></td><td>' + r.subject_name + '</td><td>' + r.homework_text + '</td><td>' + (r.detail_text || '-') + '</td>' +
          '<td><button class="btn-del" data-table="homework_records" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (acadTab === 'lms') {
        tabBodyHtml = '<div class="panel"><h3>Learning Management System (LMS) — Digital Lectures &amp; Notes</h3>' +
          '<form class="grid-form acad-form" data-table="lms_materials">' +
            '<select name="class_name" required>' + classOptions + '</select>' +
            '<select name="subject_name" required>' + subjectOptions + '</select>' +
            '<select name="material_type"><option>YouTube Video Lecture</option><option>PDF Study Notes</option><option>Online Worksheet</option><option>STEAM Activity Guide</option></select>' +
            '<input name="title" placeholder="Lecture / File Title" required />' +
            '<input name="resource_url" placeholder="Paste Video / Google Drive Link" required />' +
            '<button class="btn" type="submit">Publish to LMS</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Subject</th><th>Type</th><th>Title</th><th>Resource</th><th>Action</th></tr></thead>' +
          '<tbody>' + lmsRows.map(r => '<tr><td>' + r.class_name + '</td><td>' + r.subject_name + '</td><td><span class="pill">' + r.material_type + '</span></td><td><strong>' + r.title + '</strong></td>' +
          '<td><a href="' + r.resource_url + '" target="_blank" style="color:#2563eb;font-weight:600">Open Material &nearr;</a></td>' +
          '<td><button class="btn-del" data-table="lms_materials" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      }

      ws.innerHTML = tabBarHtml + tabBodyHtml;

      document.querySelectorAll('.acad-tab-btn').forEach(b => {
        b.onclick = () => { acadTab = b.dataset.tab; selectModule('academics'); };
      });

      document.querySelectorAll('.acad-form').forEach(af => {
        af.onsubmit = async (e) => {
          e.preventDefault();
          const targetTable = af.dataset.table;
          const body = Object.fromEntries(new FormData(af).entries());
          await fetch('/?api=data&table=' + targetTable, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify(body)
          });
          selectModule('academics');
        };
      });

      const presetBtn = document.getElementById('loadPresetBtn');
      if (presetBtn) {
        presetBtn.onclick = async () => {
          presetBtn.innerText = 'Loading Classes...';
          const res = await fetch('/?api=preset_classes', { method: 'POST', headers: { 'x-user': currentUser } });
          const out = await res.json();
          alert(out.added > 0 ? 'Loaded ' + out.added + ' official school classes & All Sections!' : 'All school classes are already loaded!');
          selectModule('academics');
        };
      }

      const subjPresetBtn = document.getElementById('loadSubjPresetBtn');
      if (subjPresetBtn) {
        subjPresetBtn.onclick = async () => {
          subjPresetBtn.innerText = 'Loading Subjects...';
          const res = await fetch('/?api=preset_subjects', { method: 'POST', headers: { 'x-user': currentUser } });
          const out = await res.json();
          alert(out.added > 0 ? 'Loaded ' + out.added + ' default school subjects!' : 'All default subjects are already loaded!');
          selectModule('academics');
        };
      }

      document.querySelectorAll('.set-yr-btn').forEach(b => {
        b.onclick = async () => {
          await fetch('/?api=set_active_year', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: b.dataset.id })
          });
          selectModule('academics');
        };
      });

      document.querySelectorAll('.tog-syl-btn').forEach(b => {
        b.onclick = async () => {
          await fetch('/?api=toggle_syllabus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: b.dataset.id, status: b.dataset.st })
          });
          selectModule('academics');
        };
      });

      const ttSel = document.getElementById('ttFilterSel');
      if (ttSel) {
        ttSel.value = ttFilterClass;
        ttSel.onchange = () => { ttFilterClass = ttSel.value; selectModule('academics'); };
      }
      const printTtBtn = document.getElementById('printTtBtn');
      if (printTtBtn) {
        printTtBtn.onclick = () => {
          const trs = lastRows.map(r => '<tr><td style="padding:9px;border:1px solid #cbd5e1">' + r.day_name + '</td><td style="padding:9px;border:1px solid #cbd5e1"><strong>' + r.period_no + '</strong></td><td style="padding:9px;border:1px solid #cbd5e1">' + r.time_slot + '</td><td style="padding:9px;border:1px solid #cbd5e1">' + r.subject_name + '</td><td style="padding:9px;border:1px solid #cbd5e1">' + r.teacher_name + '</td></tr>').join('');
          printCustomReport('WEEKLY CLASS TIMETABLE', ttFilterClass === 'ALL' ? 'ALL CLASSES' : ttFilterClass, ['Day', 'Period', 'Time', 'Subject', 'Teacher'], trs);
        };
      }

      const hwClsSel = document.getElementById('hwCardClassSel');
      if (hwClsSel) {
        hwClsSel.value = hwCardClass;
        hwClsSel.onchange = () => {
          hwCardClass = hwClsSel.value;
          const tInp = document.getElementById('hwTeacherInput');
          if (tInp) tInp.value = findTeacherForClass(hwCardClass);
        };
      }
      const hwDtSel = document.getElementById('hwCardDateSel');
      if (hwDtSel) hwDtSel.onchange = () => { hwCardDate = hwDtSel.value; };
      const hwThSel = document.getElementById('hwThemeSel');
      if (hwThSel) {
        hwThSel.value = hwThemeChoice;
        hwThSel.onchange = () => { hwThemeChoice = hwThSel.value; };
      }
      const chgQuoteBtn = document.getElementById('changeQuoteBtn');
      if (chgQuoteBtn) {
        chgQuoteBtn.onclick = () => {
          hwQuoteIndex = (hwQuoteIndex + 1) % DAILY_QUOTES.length;
          document.getElementById('quotePreviewText').innerText = DAILY_QUOTES[hwQuoteIndex];
        };
      }
      const getHwOpts = () => {
        const selClass = document.getElementById('hwCardClassSel').value;
        const selDate = document.getElementById('hwCardDateSel').value;
        const tName = document.getElementById('hwTeacherInput').value;
        const thChoice = document.getElementById('hwThemeSel').value;
        const remText = document.getElementById('hwReminderInput').value;
        const matched = hwRows.filter(r => r.class_name === selClass && r.hw_date === selDate)
          .map(r => ({ subject: r.subject_name, homework: r.homework_text, detail: r.detail_text || '-' }));
        return {
          mode: 'DIARY', className: selClass, teacherName: tName, dateOrTerm: selDate, isDate: true,
          items: matched, quoteText: DAILY_QUOTES[hwQuoteIndex], reminderText: remText, themeChoice: thChoice
        };
      };
      const dlHwJpgBtn = document.getElementById('dlHwJpgBtn');
      if (dlHwJpgBtn) dlHwJpgBtn.onclick = () => exportOrShareCard(getHwOpts(), false);
      const shareHwWaBtn = document.getElementById('shareHwWaBtn');
      if (shareHwWaBtn) shareHwWaBtn.onclick = () => exportOrShareCard(getHwOpts(), true);

      const sylClsSel = document.getElementById('sylCardClassSel');
      if (sylClsSel) {
        sylClsSel.value = sylCardClass;
        sylClsSel.onchange = () => { sylCardClass = sylClsSel.value; };
      }
      const sylTermSel = document.getElementById('sylCardTermSel');
      if (sylTermSel) {
        sylTermSel.value = sylCardTerm;
        sylTermSel.onchange = () => { sylCardTerm = sylTermSel.value; };
      }
      const getSylOpts = () => {
        const selClass = document.getElementById('sylCardClassSel').value;
        const selTerm = document.getElementById('sylCardTermSel').value;
        const thChoice = document.getElementById('sylThemeSel').value;
        const matched = sylRows.filter(r => r.class_name === selClass && r.term_name === selTerm)
          .map(r => ({ subject: r.subject_name, homework: r.topics, detail: r.status }));
        return {
          mode: 'SYLLABUS', className: selClass, teacherName: findTeacherForClass(selClass),
          dateOrTerm: selTerm, isDate: false, items: matched, themeChoice: thChoice
        };
      };
      const dlSylJpgBtn = document.getElementById('dlSylJpgBtn');
      if (dlSylJpgBtn) dlSylJpgBtn.onclick = () => exportOrShareCard(getSylOpts(), false);
      const shareSylWaBtn = document.getElementById('shareSylWaBtn');
      if (shareSylWaBtn) shareSylWaBtn.onclick = () => exportOrShareCard(getSylOpts(), true);

      bindEvents('classes', 'academics');
    } else if (key === 'attendance') {
      const [allStudents, dbClasses, allAttendance, allStaff, allLeaves] = await Promise.all([
        (await fetch('/?api=data&table=students')).json(),
        (await fetch('/?api=data&table=classes')).json(),
        (await fetch('/?api=data&table=attendance')).json(),
        (await fetch('/?api=data&table=staff')).json(),
        (await fetch('/?api=data&table=leave_requests')).json()
      ]);

      const classList = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
      if (!attSelectedClass && classList.length) {
        attSelectedClass = classList[0].class_name + ' - ' + classList[0].section_name;
      }
      const classOptions = buildClassOptions(dbClasses);
      const staffOptions = allStaff.length
        ? allStaff.map(s => '<option value="' + s.full_name + '">' + s.full_name + ' (' + s.designation + ')</option>').join('')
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

      const attTabBar = '<div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px">' +
        attTabs.map(t => '<button type="button" class="att-tab-btn" data-tab="' + t.id + '" style="padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;font-weight:600;font-size:12px;background:' + (attTab === t.id ? '#1e3a8a' : '#fff') + ';color:' + (attTab === t.id ? '#fff' : '#1e293b') + '">' + t.label + '</button>').join('') +
      '</div>';

      let attBody = '';

      if (attTab === 'student_att') {
        const classStudents = allStudents.filter(s => s.class_name === attSelectedClass && (s.status || 'ACTIVE') === 'ACTIVE');
        const existingDayMap = {};
        allAttendance.filter(a => a.person_type === 'Student' && a.class_name === attSelectedClass && a.att_date === attSelectedDate)
          .forEach(a => { existingDayMap[a.person_name] = a.status; });

        attBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>Class &amp; Section-Wise Student Attendance:</strong> Select Class &amp; Section + Date to mark attendance.</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="attClassSel">' + classOptions + '</select>' +
              '<input type="date" id="attDateSel" value="' + attSelectedDate + '" />' +
              '<button type="button" class="btn-outline" id="markAllPresentBtn">Mark All Present</button>' +
            '</div>' +
          '</div>' +
          (classStudents.length
            ? '<table><thead><tr><th>Adm No</th><th>Student Name</th><th>Guardian</th><th>Phone</th><th>Attendance Status</th></tr></thead>' +
              '<tbody>' + classStudents.map((st, idx) => {
                const savedSt = existingDayMap[st.full_name] || 'PRESENT';
                return '<tr class="att-row" data-adm="' + (st.admission_no || '') + '" data-name="' + st.full_name + '" data-phone="' + (st.phone || '') + '">' +
                  '<td><strong>' + (st.admission_no || '-') + '</strong></td>' +
                  '<td>' + st.full_name + '</td>' +
                  '<td>' + (st.guardian_name || '-') + '</td>' +
                  '<td>' + (st.phone || '-') + '</td>' +
                  '<td>' +
                    '<label style="margin-right:10px;color:#166534;font-weight:600"><input type="radio" name="att_' + idx + '" value="PRESENT"' + (savedSt === 'PRESENT' ? ' checked' : '') + ' /> Present</label>' +
                    '<label style="margin-right:10px;color:#dc2626;font-weight:600"><input type="radio" name="att_' + idx + '" value="ABSENT"' + (savedSt === 'ABSENT' ? ' checked' : '') + ' /> Absent</label>' +
                    '<label style="margin-right:10px;color:#d97706;font-weight:600"><input type="radio" name="att_' + idx + '" value="LEAVE"' + (savedSt === 'LEAVE' ? ' checked' : '') + ' /> Leave</label>' +
                    '<label style="color:#475569;font-weight:600"><input type="radio" name="att_' + idx + '" value="LATE"' + (savedSt === 'LATE' ? ' checked' : '') + ' /> Late</label>' +
                  '</td></tr>';
              }).join('') + '</tbody></table>' +
              '<div style="margin-top:14px;text-align:right"><button type="button" class="btn" style="background:#059669;padding:11px 22px" id="saveBulkAttBtn">Save Class Attendance (' + classStudents.length + ' Students)</button></div>'
            : '<p style="color:#64748b;padding:12px;background:#f8fafc;border-radius:8px">No active students found in <strong>' + attSelectedClass + '</strong>. Please admit students in Module 02 or select another section.</p>'
          ) +
        '</div>';
      } else if (attTab === 'absent_tracker') {
        const dailyAbsents = allAttendance.filter(a => a.person_type === 'Student' && a.att_date === attSelectedDate && (a.status === 'ABSENT' || a.status === 'LEAVE'));
        const refDate = new Date(attSelectedDate);
        const sevenDaysAgo = new Date(refDate);
        sevenDaysAgo.setDate(refDate.getDate() - 6);
        const minStr = sevenDaysAgo.toISOString().split('T')[0];

        const weeklyAbsRecords = allAttendance.filter(a =>
          a.person_type === 'Student' &&
          (a.status === 'ABSENT' || a.status === 'LEAVE') &&
          a.att_date >= minStr && a.att_date <= attSelectedDate
        );

        const byStudent = {};
        weeklyAbsRecords.forEach(r => {
          const key = (r.admission_no || '') + '|' + r.person_name + '|' + (r.class_name || '');
          if (!byStudent[key]) {
            byStudent[key] = {
              admission_no: r.admission_no || '-',
              name: r.person_name,
              class_name: r.class_name || '-',
              phone: r.guardian_phone || '',
              dates: new Set()
            };
          }
          byStudent[key].dates.add(r.att_date);
        });

        const weeklyCompiled = Object.values(byStudent).map(st => {
          const sortedDates = Array.from(st.dates).sort();
          let maxConsec = 1, curConsec = 1;
          for (let i = 1; i < sortedDates.length; i++) {
            const d1 = new Date(sortedDates[i - 1]);
            const d2 = new Date(sortedDates[i]);
            const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
            if (diffDays === 1) { curConsec++; maxConsec = Math.max(maxConsec, curConsec); }
            else { curConsec = 1; }
          }
          return {
            ...st,
            totalAbsent: sortedDates.length,
            maxConsec,
            isFourPlus: sortedDates.length >= 4 || maxConsec >= 4,
            dateListFormatted: sortedDates.map(d => formatDateDDMMYYYY(d)).join(', ')
          };
        }).sort((a, b) => b.totalAbsent - a.totalAbsent);

        attBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#fef2f2;border-color:#fecaca">' +
            '<div><strong>1. Daily Absent Student List (' + formatDateDDMMYYYY(attSelectedDate) + '):</strong></div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<label style="font-weight:600;font-size:12.5px">Select Date:</label>' +
              '<input type="date" id="absTrackerDateSel" value="' + attSelectedDate + '" />' +
            '</div>' +
          '</div>' +
          '<table><thead><tr><th>Adm No</th><th>Student Name</th><th>Class &amp; Section</th><th>Status</th><th>Parent WhatsApp</th></tr></thead>' +
          '<tbody>' + (dailyAbsents.length
            ? dailyAbsents.map(r => {
                const msg = 'Assalam-o-Alaikum! Dear Parent, your child ' + r.person_name + ' (' + r.class_name + ') is marked ' + r.status + ' today (' + formatDateDDMMYYYY(r.att_date) + ') at ' + schoolBranding.school_name + '.';
                return '<tr><td><strong>' + (r.admission_no || '-') + '</strong></td><td>' + r.person_name + '</td><td>' + r.class_name + '</td>' +
                  '<td><span style="background:#fee2e2;color:#991b1b;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700">' + r.status + '</span></td>' +
                  '<td>' + (r.guardian_phone ? '<button type="button" class="btn-print wa-custom-btn" data-phone="' + r.guardian_phone + '" data-msg="' + encodeURIComponent(msg) + '">Send WhatsApp Alert</button>' : '-') + '</td></tr>';
              }).join('')
            : '<tr><td colspan="5" style="text-align:center;color:#64748b">No absent students on ' + formatDateDDMMYYYY(attSelectedDate) + '.</td></tr>'
          ) + '</tbody></table>' +
        '</div>' +

        '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
            '<div><h3 style="margin:0;color:#991b1b">2. Weekly Absent Compilation &amp; 4+ Days Consecutive Absent Alert</h3>' +
            '<small style="color:#475569">Period: ' + formatDateDDMMYYYY(minStr) + ' to ' + formatDateDDMMYYYY(attSelectedDate) + ' (Students absent 4+ days are highlighted in Red)</small></div>' +
          '</div>' +
          '<table><thead><tr><th>Adm No</th><th>Student Name</th><th>Class &amp; Section</th><th>Total Absent (Weekly)</th><th>Absent Dates</th><th>Alert Status</th><th>WhatsApp Parent Notice</th></tr></thead>' +
          '<tbody>' + (weeklyCompiled.length
            ? weeklyCompiled.map(st => {
                const waMsg = st.isFourPlus
                  ? 'URGENT ATTENDANCE NOTICE — ' + schoolBranding.school_name + ': Dear Parent, your child ' + st.name + ' (' + st.class_name + ') has been ABSENT for ' + st.totalAbsent + ' days (' + st.dateListFormatted + '). Please contact the Principal / School Office immediately.'
                  : 'Attendance Reminder — ' + schoolBranding.school_name + ': Dear Parent, your child ' + st.name + ' (' + st.class_name + ') was absent for ' + st.totalAbsent + ' day(s) this week (' + st.dateListFormatted + ').';
                return '<tr style="background:' + (st.isFourPlus ? '#fef2f2' : '#fff') + '">' +
                  '<td><strong>' + st.admission_no + '</strong></td>' +
                  '<td><strong>' + st.name + '</strong></td>' +
                  '<td>' + st.class_name + '</td>' +
                  '<td><strong style="font-size:15px;color:' + (st.isFourPlus ? '#dc2626' : '#0f172a') + '">' + st.totalAbsent + ' Days</strong></td>' +
                  '<td style="font-size:12px">' + st.dateListFormatted + '</td>' +
                  '<td>' + (st.isFourPlus
                    ? '<span style="background:#dc2626;color:#fff;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700">4+ DAYS ABSENT ALERT</span>'
                    : '<span class="pill">Regular Follow-up</span>') + '</td>' +
                  '<td>' + (st.phone ? '<button type="button" class="btn-print wa-custom-btn" style="background:' + (st.isFourPlus ? '#dc2626' : '#059669') + '" data-phone="' + st.phone + '" data-msg="' + encodeURIComponent(waMsg) + '">Share on WhatsApp</button>' : 'No Phone') + '</td>' +
                '</tr>';
              }).join('')
            : '<tr><td colspan="7" style="text-align:center;color:#64748b">No absent records in the last 7 days.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      } else if (attTab === 'staff_att') {
        const staffAttRows = allAttendance.filter(a => a.person_type === 'Teacher' || a.person_type === 'Staff');
        attBody = '<div class="panel"><h3>Teacher &amp; Staff Daily Attendance</h3>' +
          '<form class="grid-form att-simple-form" data-table="attendance">' +
            '<select name="person_type"><option>Teacher</option><option>Staff</option></select>' +
            '<select name="person_name" required>' + staffOptions + '</select>' +
            '<input name="att_date" type="date" value="' + attSelectedDate + '" required />' +
            '<select name="status"><option>PRESENT</option><option>ABSENT</option><option>LATE</option><option>LEAVE</option></select>' +
            '<input type="hidden" name="class_name" value="Staff" />' +
            '<button class="btn" type="submit">Mark Staff Attendance</button>' +
          '</form>' +
          '<table><thead><tr><th>Date</th><th>Role</th><th>Name</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + staffAttRows.map(r => '<tr><td>' + formatDateDDMMYYYY(r.att_date) + '</td><td>' + r.person_type + '</td><td><strong>' + r.person_name + '</strong></td>' +
          '<td><span class="pill">' + r.status + '</span></td>' +
          '<td><button class="btn-del" data-table="attendance" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (attTab === 'student_leave') {
        const stLeaves = allLeaves.filter(l => l.applicant_type === 'Student');
        attBody = '<div class="panel"><h3>Student Leave Requests</h3>' +
          '<form class="grid-form att-simple-form" data-table="leave_requests">' +
            '<input type="hidden" name="applicant_type" value="Student" />' +
            '<input name="applicant_name" placeholder="Student Full Name" required />' +
            '<select name="class_or_dept" required>' + classOptions + '</select>' +
            '<input name="from_date" type="date" value="' + attSelectedDate + '" required />' +
            '<input name="to_date" type="date" value="' + attSelectedDate + '" required />' +
            '<input name="reason" placeholder="Leave Reason (Sick / Urgent Work)" required />' +
            '<input type="hidden" name="status" value="PENDING" />' +
            '<button class="btn" type="submit">Submit Leave Request</button>' +
          '</form>' +
          '<table><thead><tr><th>Student</th><th>Class</th><th>From</th><th>To</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + stLeaves.map(r => '<tr><td><strong>' + r.applicant_name + '</strong></td><td>' + r.class_or_dept + '</td><td>' + formatDateDDMMYYYY(r.from_date) + '</td><td>' + formatDateDDMMYYYY(r.to_date) + '</td><td>' + r.reason + '</td>' +
          '<td><strong>' + r.status + '</strong></td>' +
          '<td><button type="button" class="btn-print lv-act-btn" data-id="' + r.id + '" data-st="APPROVED">Approve</button>' +
          '<button type="button" class="btn-del lv-act-btn" data-id="' + r.id + '" data-st="REJECTED">Reject</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (attTab === 'staff_leave') {
        const sfLeaves = allLeaves.filter(l => l.applicant_type === 'Staff');
        attBody = '<div class="panel"><h3>Teacher &amp; Staff Leave Requests</h3>' +
          '<form class="grid-form att-simple-form" data-table="leave_requests">' +
            '<input type="hidden" name="applicant_type" value="Staff" />' +
            '<select name="applicant_name" required>' + staffOptions + '</select>' +
            '<select name="class_or_dept"><option>Casual Leave</option><option>Sick Leave</option><option>Short Leave</option><option>Annual Leave</option></select>' +
            '<input name="from_date" type="date" value="' + attSelectedDate + '" required />' +
            '<input name="to_date" type="date" value="' + attSelectedDate + '" required />' +
            '<input name="reason" placeholder="Leave Reason" required />' +
            '<input type="hidden" name="status" value="PENDING" />' +
            '<button class="btn" type="submit">Submit Staff Leave</button>' +
          '</form>' +
          '<table><thead><tr><th>Staff Name</th><th>Leave Type</th><th>From</th><th>To</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + sfLeaves.map(r => '<tr><td><strong>' + r.applicant_name + '</strong></td><td>' + r.class_or_dept + '</td><td>' + formatDateDDMMYYYY(r.from_date) + '</td><td>' + formatDateDDMMYYYY(r.to_date) + '</td><td>' + r.reason + '</td>' +
          '<td><strong>' + r.status + '</strong></td>' +
          '<td><button type="button" class="btn-print lv-act-btn" data-id="' + r.id + '" data-st="APPROVED">Approve</button>' +
          '<button type="button" class="btn-del lv-act-btn" data-id="' + r.id + '" data-st="REJECTED">Reject</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (attTab === 'daily_summary') {
        const activeStudents = allStudents.filter(s => (s.status || 'ACTIVE') === 'ACTIVE');
        const dayRecords = allAttendance.filter(a => a.person_type === 'Student' && a.att_date === reportDate);
        const sectionSet = new Set(classList.map(c => c.class_name + ' - ' + c.section_name));
        activeStudents.forEach(s => { if (s.class_name) sectionSet.add(s.class_name); });

        let grandTotal = 0, grandPresent = 0, grandAbsent = 0, grandLeave = 0;
        const summaryRows = Array.from(sectionSet).map(secName => {
          const secStudents = activeStudents.filter(s => s.class_name === secName);
          const secAtt = dayRecords.filter(a => a.class_name === secName);
          const totalSt = secStudents.length;
          const presentCount = secAtt.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
          const absentCount = secAtt.filter(a => a.status === 'ABSENT').length;
          const leaveCount = secAtt.filter(a => a.status === 'LEAVE').length;
          const pct = totalSt > 0 ? ((presentCount / totalSt) * 100).toFixed(1) + '%' : '0.0%';

          grandTotal += totalSt;
          grandPresent += presentCount;
          grandAbsent += absentCount;
          grandLeave += leaveCount;

          return { secName, totalSt, presentCount, absentCount, leaveCount, pct };
        }).filter(r => r.totalSt > 0 || r.presentCount > 0 || r.absentCount > 0);

        const grandPct = grandTotal > 0 ? ((grandPresent / grandTotal) * 100).toFixed(1) + '%' : '0.0%';

        attBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>Daily Class &amp; Section-Wise Attendance Report:</strong> Total Students, Present, Absent &amp; Present Percentage.</div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<label style="font-weight:600;font-size:12.5px">Report Date:</label>' +
              '<input type="date" id="repDateSel" value="' + reportDate + '" />' +
              '<button type="button" class="btn-print" id="printDailySumBtn">Print A4 Summary Report</button>' +
            '</div>' +
          '</div>' +
          '<table id="dailySumTable"><thead><tr><th>Class &amp; Section</th><th>Total Students</th><th>Total Present</th><th>Total Absent</th><th>On Leave</th><th>Present Percentage (%)</th></tr></thead>' +
          '<tbody>' + (summaryRows.length
            ? summaryRows.map(r => '<tr><td><strong>' + r.secName + '</strong></td><td>' + r.totalSt + '</td><td style="color:#166534;font-weight:700">' + r.presentCount + '</td><td style="color:#dc2626;font-weight:700">' + r.absentCount + '</td><td>' + r.leaveCount + '</td><td><strong>' + r.pct + '</strong></td></tr>').join('') +
              '<tr style="background:#f1f5f9;font-weight:800"><td>GRAND TOTAL</td><td>' + grandTotal + '</td><td style="color:#166534">' + grandPresent + '</td><td style="color:#dc2626">' + grandAbsent + '</td><td>' + grandLeave + '</td><td>' + grandPct + '</td></tr>'
            : '<tr><td colspan="6" style="text-align:center;color:#64748b">No students or attendance records found for ' + formatDateDDMMYYYY(reportDate) + '.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      } else if (attTab === 'age_list') {
        const activeStudents = allStudents.filter(s => (s.status || 'ACTIVE') === 'ACTIVE');
        const filteredAge = ageFilterClass === 'ALL' ? activeStudents : activeStudents.filter(s => s.class_name === ageFilterClass);

        attBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
            '<div><strong>Age-Wise Student List (' + filteredAge.length + ' Students):</strong> Automatic age calculation from Date of Birth.</div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<select id="ageClassFilter"><option value="ALL">All Classes &amp; Sections</option>' + classOptions + '</select>' +
              '<button type="button" class="btn-print" id="printAgeListBtn">Print A4 Age List</button>' +
            '</div>' +
          '</div>' +
          '<table id="ageListTable"><thead><tr><th>Adm No</th><th>Student Name</th><th>Father Name</th><th>Class &amp; Section</th><th>Date of Birth</th><th>Exact Age</th></tr></thead>' +
          '<tbody>' + filteredAge.map(s => '<tr><td><strong>' + (s.admission_no || '-') + '</strong></td><td>' + s.full_name + '</td><td>' + (s.guardian_name || '-') + '</td><td>' + s.class_name + '</td>' +
          '<td>' + (s.dob ? formatDateDDMMYYYY(s.dob) : '<span style="color:#dc2626">Not Set</span>') + '</td>' +
          '<td><strong>' + calculateAgeText(s.dob) + '</strong></td></tr>').join('') + '</tbody></table>' +
        '</div>';
      } else if (attTab === 'strength_report') {
        const activeStudents = allStudents.filter(s => (s.status || 'ACTIVE') === 'ACTIVE');
        const sectionSet = new Set(classList.map(c => c.class_name + ' - ' + c.section_name));
        activeStudents.forEach(s => { if (s.class_name) sectionSet.add(s.class_name); });

        let totalBoys = 0, totalGirls = 0, totalAll = 0;
        const strengthRows = Array.from(sectionSet).map(secName => {
          const list = activeStudents.filter(s => s.class_name === secName);
          const boys = list.filter(s => String(s.gender || '').toLowerCase() === 'male').length;
          const girls = list.filter(s => String(s.gender || '').toLowerCase() === 'female').length;
          const tot = list.length;
          totalBoys += boys;
          totalGirls += girls;
          totalAll += tot;
          return { secName, boys, girls, tot };
        }).filter(r => r.tot > 0);

        attBody = '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">' +
            '<div><h3 style="margin:0">Class &amp; Section-Wise Student Strength Report</h3><small style="color:#475569">Total Active Enrollment: ' + totalAll + ' Students (Boys: ' + totalBoys + ' | Girls: ' + totalGirls + ')</small></div>' +
            '<button type="button" class="btn-print" id="printStrengthBtn">Print A4 Strength Report</button>' +
          '</div>' +
          '<table id="strengthTable"><thead><tr><th>Class &amp; Section</th><th>Boys (Male)</th><th>Girls (Female)</th><th>Total Strength</th></tr></thead>' +
          '<tbody>' + (strengthRows.length
            ? strengthRows.map(r => '<tr><td><strong>' + r.secName + '</strong></td><td>' + r.boys + '</td><td>' + r.girls + '</td><td><strong>' + r.tot + '</strong></td></tr>').join('') +
              '<tr style="background:#f1f5f9;font-weight:800"><td>TOTAL SCHOOL STRENGTH</td><td>' + totalBoys + '</td><td>' + totalGirls + '</td><td>' + totalAll + '</td></tr>'
            : '<tr><td colspan="4" style="text-align:center;color:#64748b">No active students enrolled yet.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      }

      ws.innerHTML = attTabBar + attBody;

      document.querySelectorAll('.att-tab-btn').forEach(b => {
        b.onclick = () => { attTab = b.dataset.tab; selectModule('attendance'); };
      });

      const clsSel = document.getElementById('attClassSel');
      if (clsSel) {
        clsSel.value = attSelectedClass;
        clsSel.onchange = () => { attSelectedClass = clsSel.value; selectModule('attendance'); };
      }
      const dtSel = document.getElementById('attDateSel');
      if (dtSel) dtSel.onchange = () => { attSelectedDate = dtSel.value; selectModule('attendance'); };
      const absTrackDt = document.getElementById('absTrackerDateSel');
      if (absTrackDt) absTrackDt.onchange = () => { attSelectedDate = absTrackDt.value; selectModule('attendance'); };

      const markAllBtn = document.getElementById('markAllPresentBtn');
      if (markAllBtn) {
        markAllBtn.onclick = () => document.querySelectorAll('input[type="radio"][value="PRESENT"]').forEach(r => { r.checked = true; });
      }
      const saveBulkBtn = document.getElementById('saveBulkAttBtn');
      if (saveBulkBtn) {
        saveBulkBtn.onclick = async () => {
          saveBulkBtn.innerText = 'Saving...';
          const records = [];
          document.querySelectorAll('.att-row').forEach((row, idx) => {
            const checked = row.querySelector('input[name="att_' + idx + '"]:checked');
            records.push({
              person_type: 'Student',
              admission_no: row.dataset.adm,
              person_name: row.dataset.name,
              class_name: attSelectedClass,
              guardian_phone: row.dataset.phone,
              att_date: attSelectedDate,
              status: checked ? checked.value : 'PRESENT'
            });
          });
          const res = await fetch('/?api=save_class_attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ className: attSelectedClass, attDate: attSelectedDate, records })
          });
          const out = await res.json();
          alert(out.ok ? 'Saved attendance for ' + out.count + ' students!' : 'Save failed');
          selectModule('attendance');
        };
      }

      document.querySelectorAll('.wa-custom-btn').forEach(b => {
        b.onclick = () => openWhatsAppAlert(b.dataset.phone, decodeURIComponent(b.dataset.msg));
      });

      document.querySelectorAll('.att-simple-form').forEach(sf => {
        sf.onsubmit = async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(sf).entries());
          await fetch('/?api=data&table=' + sf.dataset.table, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify(body)
          });
          selectModule('attendance');
        };
      });

      document.querySelectorAll('.lv-act-btn').forEach(b => {
        b.onclick = async () => {
          await fetch('/?api=leave_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: b.dataset.id, status: b.dataset.st })
          });
          selectModule('attendance');
        };
      });

      const repDateEl = document.getElementById('repDateSel');
      if (repDateEl) repDateEl.onchange = () => { reportDate = repDateEl.value; selectModule('attendance'); };

      const printDailySumBtn = document.getElementById('printDailySumBtn');
      if (printDailySumBtn) {
        printDailySumBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#dailySumTable tbody').innerHTML;
          printCustomReport('DAILY CLASS & SECTION ATTENDANCE REPORT', formatDateDDMMYYYY(reportDate), ['Class & Section', 'Total Students', 'Present', 'Absent', 'Leave', 'Present %'], tbodyHtml);
        };
      }

      const ageClsEl = document.getElementById('ageClassFilter');
      if (ageClsEl) {
        ageClsEl.value = ageFilterClass;
        ageClsEl.onchange = () => { ageFilterClass = ageClsEl.value; selectModule('attendance'); };
      }
      const printAgeListBtn = document.getElementById('printAgeListBtn');
      if (printAgeListBtn) {
        printAgeListBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#ageListTable tbody').innerHTML;
          printCustomReport('AGE-WISE STUDENT LIST', ageFilterClass, ['Adm No', 'Student Name', 'Father Name', 'Class & Section', 'Date of Birth', 'Age'], tbodyHtml);
        };
      }

      const printStrengthBtn = document.getElementById('printStrengthBtn');
      if (printStrengthBtn) {
        printStrengthBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#strengthTable tbody').innerHTML;
          printCustomReport('STUDENT STRENGTH REPORT', 'SESSION 2026-2027', ['Class & Section', 'Boys (Male)', 'Girls (Female)', 'Total Strength'], tbodyHtml);
        };
      }

      bindEvents('attendance', 'attendance');
    } else if (key === 'examinations') {
      const [allStudents, dbClasses, dbSubjects, allStaff, allMarks, examTerms, dateSheets, assessments, gradingRules, allAttendance] = await Promise.all([
        (await fetch('/?api=data&table=students')).json(),
        (await fetch('/?api=data&table=classes')).json(),
        (await fetch('/?api=data&table=subjects_master')).json(),
        (await fetch('/?api=data&table=staff')).json(),
        (await fetch('/?api=data&table=exam_marks')).json(),
        (await fetch('/?api=data&table=exam_terms')).json(),
        (await fetch('/?api=data&table=exam_datesheet')).json(),
        (await fetch('/?api=data&table=student_assessments')).json(),
        (await fetch('/?api=data&table=grading_rules')).json(),
        (await fetch('/?api=data&table=attendance')).json()
      ]);

      const classList = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
      if (!examSelClass && classList.length) {
        examSelClass = classList[0].class_name + ' - ' + classList[0].section_name;
      }

      const classOptions = buildClassOptions(dbClasses);
      const distinctClasses = buildDistinctClassNames(dbClasses);
      const distinctClassOptsHtml = distinctClasses.map(c => '<option value="' + c + '">' + c + '</option>').join('');
      const sectionOptsHtml = '<option value="All Section">All Section</option><option value="Butterfly">Butterfly</option><option value="Rainbow">Rainbow</option><option value="Dolphin">Dolphin</option><option value="Rose">Rose</option><option value="Marigold">Marigold</option><option value="Tulip">Tulip</option><option value="Limelight">Limelight</option><option value="Sapphire">Sapphire</option><option value="Biology Group">Biology Group</option><option value="Computer Group">Computer Group</option>';
      const groupOptsHtml = '<option value="N/A">N/A</option><option value="General">General</option><option value="Biology Group">Biology Group</option><option value="Computer Group">Computer Group</option>';
      const subjectOptions = buildSubjectOptions(dbSubjects);
      const subjectsArray = dbSubjects && dbSubjects.length ? dbSubjects : DEFAULT_SUBJECTS;
      const teacherOptions = '<option value="">Select Teacher (optional)</option>' + (allStaff.length
        ? allStaff.map(t => '<option value="' + t.full_name + '">' + t.full_name + '</option>').join('')
        : '<option value="Ms. Uzma Amin">Ms. Uzma Amin</option><option value="Mr. Muhammad Amin">Mr. Muhammad Amin</option>');

      const termsList = examTerms && examTerms.length
        ? examTerms
        : [
            { id: 1, term_name: '1st Term', passing_pct: 40, is_published: true },
            { id: 2, term_name: '2nd Term', passing_pct: 40, is_published: true },
            { id: 3, term_name: 'Final Term', passing_pct: 40, is_published: true }
          ];
      const termOptionsHtml = termsList.map(t => '<option value="' + t.term_name + '">' + t.term_name + '</option>').join('');

      const exTabs = [
        { id: 'terms', label: '1. Exam Types & Terms' },
        { id: 'datesheet', label: '2. Exam Date Sheet' },
        { id: 'bulk_marks', label: '3. Award Lists: Add Marks' },
        { id: 'traits', label: '4. 5 Personality Traits (1-4 Rating)' },
        { id: 'grading', label: '5. Grading Criteria' },
        { id: 'compiled_results', label: '6. 3 Result Card Templates & Edit' },
        { id: 'gazette', label: '7. Examination Gazette Report' }
      ];

      const exTabBar = '<div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px">' +
        exTabs.map(t => '<button type="button" class="ex-tab-btn" data-tab="' + t.id + '" style="padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;font-weight:600;font-size:12px;background:' + (examTab === t.id ? '#1e3a8a' : '#fff') + ';color:' + (examTab === t.id ? '#fff' : '#1e293b') + '">' + t.label + '</button>').join('') +
      '</div>';

      const compileClassResults = (targetClass, targetTerm) => {
        const classStudents = allStudents.filter(s => s.class_name === targetClass && (s.status || 'ACTIVE') === 'ACTIVE');
        const classMarks = allMarks.filter(m => m.class_name === targetClass || !m.class_name);
        const isFinal = targetTerm.toLowerCase().includes('final');

        const subSet = new Set();
        classMarks.forEach(m => { if (m.subject_name) subSet.add(m.subject_name); });
        if (!subSet.size) ['English', 'Urdu', 'Math', 'General Science', 'Islamiat'].forEach(s => subSet.add(s));
        const subjectsArr = Array.from(subSet);

        const compiled = classStudents.map(st => {
          const stMarks = classMarks.filter(m => m.student_name === st.full_name);
          const stAssess = assessments.find(a => a.student_name === st.full_name && a.term_name === targetTerm) ||
                           assessments.find(a => a.student_name === st.full_name) || null;
          const practicalBonus = stAssess ? Number(stAssess.practical_marks || 0) : 0;

          const stAttRows = allAttendance.filter(a => a.person_type === 'Student' && a.person_name === st.full_name);
          const totalDays = stAttRows.length;
          const presentDays = stAttRows.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
          const absentDays = stAttRows.filter(a => a.status === 'ABSENT' || a.status === 'LEAVE').length;
          const attPct = totalDays > 0 ? ((presentDays / totalDays) * 100).toFixed(1) + '%' : '100%';

          let totalObt = 0, totalMax = 0;
          const subjectDetails = subjectsArr.map(subName => {
            const m1 = stMarks.find(m => m.subject_name === subName && m.exam_title === '1st Term');
            const m2 = stMarks.find(m => m.subject_name === subName && m.exam_title === '2nd Term');
            const mFinal = stMarks.find(m => m.subject_name === subName && m.exam_title === 'Final Term');
            const mExact = stMarks.find(m => m.subject_name === subName && m.exam_title === targetTerm);

            const firstObt = m1 ? Number(m1.marks_obtained || 0) : null;
            const firstTot = m1 ? Number(m1.total_marks || 100) : 0;
            const secondObt = m2 ? Number(m2.marks_obtained || 0) : null;
            const secondTot = m2 ? Number(m2.total_marks || 100) : 0;
            const finalObt = mFinal ? Number(mFinal.marks_obtained || 0) : null;
            const finalTot = mFinal ? Number(mFinal.total_marks || 100) : 0;

            let grandObt = 0, grandTot = 0;
            if (isFinal) {
              grandObt = (firstObt || 0) + (secondObt || 0) + (finalObt || 0);
              grandTot = firstTot + secondTot + finalTot;
            } else if (mExact) {
              grandObt = Number(mExact.marks_obtained || 0);
              grandTot = Number(mExact.total_marks || 100);
            }

            totalObt += grandObt;
            totalMax += grandTot;
            const pct = grandTot > 0 ? (grandObt / grandTot) * 100 : 0;
            const grObj = computeGradeFromRules(pct, gradingRules);

            return {
              subject: subName,
              firstObt, firstTot,
              secondObt, secondTot,
              finalObt, finalTot,
              grandObt, grandTot,
              pct,
              grade: grandTot > 0 ? grObj.grade : '-'
            };
          }).filter(sd => sd.grandTot > 0 || sd.firstObt !== null || sd.secondObt !== null);

          totalObt += practicalBonus;
          const overallPct = totalMax > 0 ? (totalObt / totalMax) * 100 : 0;
          const overallGr = computeGradeFromRules(overallPct, gradingRules);
          const termConfig = termsList.find(t => t.term_name === targetTerm) || { passing_pct: 40 };
          const passed = totalMax > 0 && overallPct >= Number(termConfig.passing_pct || 40);

          return {
            studentName: st.full_name,
            admissionNo: st.admission_no || '-',
            guardianName: st.guardian_name || '-',
            phone: st.phone || '',
            className: targetClass,
            subjects: subjectDetails,
            practicalBonus,
            totalObt,
            totalMax,
            overallPct,
            overallGrade: totalMax > 0 ? overallGr.grade : '-',
            passed,
            traits: stAssess,
            attendanceStats: { totalDays, presentDays, absentDays, attPct },
            positionRank: 0,
            positionLabel: '-'
          };
        });

        const ranked = [...compiled].sort((a, b) => b.totalObt - a.totalObt);
        ranked.forEach((item, idx) => {
          if (item.totalMax > 0) {
            item.positionRank = idx + 1;
            item.positionLabel = idx === 0 ? '1st Position' : idx === 1 ? '2nd Position' : idx === 2 ? '3rd Position' : (idx + 1) + 'th';
          }
        });
        return ranked;
      };

      let exBody = '';

      if (examTab === 'terms') {
        exBody = '<div class="panel"><h3>1. Exam Types, Terms &amp; Result Publication</h3>' +
          '<form class="grid-form ex-form" data-table="exam_terms">' +
            '<input name="term_name" placeholder="Term Name (1st Term / 2nd Term / Final Term)" required />' +
            '<input name="passing_pct" type="number" value="40" placeholder="Passing %" required />' +
            '<input type="hidden" name="is_published" value="true" />' +
            '<button class="btn" type="submit">Add Exam Term</button>' +
          '</form>' +
          '<table><thead><tr><th>Exam Term</th><th>Passing %</th><th>Publication Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + examTerms.map(r => '<tr><td><strong>' + r.term_name + '</strong></td><td>' + r.passing_pct + '%</td>' +
          '<td><span style="background:' + (r.is_published ? '#dcfce7' : '#fee2e2') + ';color:' + (r.is_published ? '#166534' : '#991b1b') + ';padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700">' + (r.is_published ? 'PUBLISHED' : 'UNPUBLISHED') + '</span></td>' +
          '<td><button type="button" class="btn-print pub-term-btn" data-id="' + r.id + '" data-pub="' + (!r.is_published) + '">' + (r.is_published ? 'Unpublish' : 'Publish Result') + '</button>' +
          '<button class="btn-del" data-table="exam_terms" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (examTab === 'datesheet') {
        const filteredDS = dateSheets.filter(d => d.class_name === examSelClass && d.term_name === examSelTerm);
        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>2. Exam Scheduling &amp; Printable A4 Date Sheet:</strong></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
              '<button type="button" class="btn-print" id="printDsBtn">Print A4 Date Sheet</button>' +
            '</div>' +
          '</div>' +
          '<form class="grid-form ex-form" data-table="exam_datesheet">' +
            '<select name="term_name">' + termOptionsHtml + '</select>' +
            '<select name="class_name">' + classOptions + '</select>' +
            '<input name="exam_date" type="date" value="' + attSelectedDate + '" required />' +
            '<input name="time_slot" placeholder="Time (09:00 AM - 12:00 PM)" required />' +
            '<select name="subject_name">' + subjectOptions + '</select>' +
            '<input name="room_no" placeholder="Room / Hall #" value="Hall A" />' +
            '<button class="btn" type="submit">Add Paper to Date Sheet</button>' +
          '</form>' +
          '<table id="dsTable"><thead><tr><th>Date</th><th>Day</th><th>Subject</th><th>Time</th><th>Room</th><th>Action</th></tr></thead>' +
          '<tbody>' + filteredDS.map(r => {
            const { dayName } = getDayAndFancyDate(r.exam_date);
            return '<tr><td><strong>' + formatDateDDMMYYYY(r.exam_date) + '</strong></td><td>' + dayName + '</td><td><strong>' + r.subject_name + '</strong></td><td>' + r.time_slot + '</td><td>' + (r.room_no || '-') + '</td>' +
            '<td><button class="btn-del" data-table="exam_datesheet" data-id="' + r.id + '">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div>';
      } else if (examTab === 'bulk_marks') {
        const lblStyle = 'display:block;font-size:11.5px;font-weight:700;color:#334155;margin-bottom:4px';
        const inpStyle = 'width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;background:#fff';

        // Top Header + 4 Toolbar Buttons (Exact match to Screenshots 1, 3, 4, 5)
        let headerAndToolbarHtml = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">' +
          '<div>' +
            '<h3 style="margin:0;color:#0f172a;font-size:18px">' + (awardMode === 'QUICK' ? '⚡ Quick Marks Entry' : '📋 Award Lists: Add Marks') + '</h3>' +
            '<small style="color:#64748b">' + (awardMode === 'QUICK' ? 'Choose a class and subjects, then enter student marks in the next step.' : 'Generate single or combined subject lists, print sheets and enter marks.') + '</small>' +
          '</div>' +
          (awardMode === 'QUICK'
            ? '<button type="button" class="btn-outline" id="backToAwardListsBtn" style="border-color:#cbd5e1;color:#334155">Award Lists</button>'
            : '<button type="button" class="btn" id="topUpdateMarksBtn" style="background:#1e3a8a">Update Marks</button>'
          ) +
        '</div>';

        if (awardMode !== 'QUICK') {
          headerAndToolbarHtml += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">' +
            '<button type="button" class="aw-mode-btn" data-mode="SINGLE" style="padding:8px 14px;border-radius:6px;border:1px solid #1e3a8a;cursor:pointer;font-weight:700;font-size:12.5px;background:' + (awardMode === 'SINGLE' ? '#1e3a8a' : '#fff') + ';color:' + (awardMode === 'SINGLE' ? '#fff' : '#1e3a8a') + '">+ Single Subject</button>' +
            '<button type="button" class="aw-mode-btn" data-mode="MULTI_SECTION" style="padding:8px 14px;border-radius:6px;border:1px solid #f59e0b;cursor:pointer;font-weight:700;font-size:12.5px;background:' + (awardMode === 'MULTI_SECTION' ? '#f59e0b' : '#fff') + ';color:' + (awardMode === 'MULTI_SECTION' ? '#fff' : '#b45309') + '">Multi-Section Award List</button>' +
            '<button type="button" class="aw-mode-btn" data-mode="COMBINED" style="padding:8px 14px;border-radius:6px;border:1px solid #ea580c;cursor:pointer;font-weight:700;font-size:12.5px;background:' + (awardMode === 'COMBINED' ? '#ea580c' : '#fff') + ';color:' + (awardMode === 'COMBINED' ? '#fff' : '#c2410c') + '">Combined Subjects</button>' +
            '<button type="button" class="aw-mode-btn" data-mode="QUICK" style="padding:8px 14px;border-radius:6px;border:1px solid #cbd5e1;cursor:pointer;font-weight:700;font-size:12.5px;background:#fff;color:#1e3a8a">Quick Marks Entry &nearr;</button>' +
          '</div>';
        }

        let formCardHtml = '';

        if (awardMode === 'SINGLE') {
          // Screenshot 1 exact layout
          formCardHtml = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:12px">' +
              '<div><label style="' + lblStyle + '">Select Campus</label><select id="awCampus" style="' + inpStyle + '"><option value="Main Campus">Main Campus</option></select></div>' +
              '<div><label style="' + lblStyle + '">Select Class</label><select id="awClass" style="' + inpStyle + '">' + distinctClassOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Select Section</label><select id="awSection" style="' + inpStyle + '">' + sectionOptsHtml + '</select></div>' +
              '<div style="display:flex;align-items:center;padding-top:18px"><label style="font-size:12.5px;font-weight:600;color:#334155;cursor:pointer"><input type="checkbox" id="awSubjBased" /> Subject Based Awardlist</label></div>' +
              '<div><label style="' + lblStyle + '">Select Group</label><select id="awGroup" style="' + inpStyle + '">' + groupOptsHtml + '</select></div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:14px">' +
              '<div><label style="' + lblStyle + '">Select Subjects</label><select id="awSubject" style="' + inpStyle + '">' + subjectOptions + '</select></div>' +
              '<div><label style="' + lblStyle + '">Teacher</label><select id="awTeacher" style="' + inpStyle + '">' + teacherOptions + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Type</label><select id="awExamType" style="' + inpStyle + '">' + termOptionsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Date</label><input type="date" id="awExamDate" value="' + attSelectedDate + '" style="' + inpStyle + '" /></div>' +
              '<div><label style="' + lblStyle + '">Total Marks</label><input type="number" id="awTotalMarks" value="100" style="' + inpStyle + '" /></div>' +
            '</div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">' +
              '<button type="button" id="btnGenGoBack" style="background:#1e293b;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:600;font-size:12.5px;cursor:pointer">Generate and Go Back</button>' +
              '<button type="button" id="btnGenPrint" style="background:#0f172a;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:600;font-size:12.5px;cursor:pointer">Generate and Print</button>' +
              '<button type="button" id="btnGenAddMarks" style="background:#ea580c;color:#fff;border:none;padding:9px 16px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer">Generate and Add Marks</button>' +
            '</div>' +
          '</div>';
        } else if (awardMode === 'MULTI_SECTION') {
          // Screenshot 3 exact layout
          formCardHtml = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:12px">' +
              '<div><label style="' + lblStyle + '">Campus</label><select id="msCampus" style="' + inpStyle + '"><option value="Main Campus">Main Campus</option></select></div>' +
              '<div><label style="' + lblStyle + '">Class</label><select id="msClass" style="' + inpStyle + '">' + distinctClassOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Sections</label><select id="msSection" style="' + inpStyle + '"><option value="All Section">All Sections (Combined)</option>' + sectionOptsHtml + '</select></div>' +
              '<div style="display:flex;align-items:center;padding-top:18px"><label style="font-size:12.5px;font-weight:600;color:#334155;cursor:pointer"><input type="checkbox" id="msSubjBased" /> Subject Based Awardlist</label></div>' +
              '<div><label style="' + lblStyle + '">Groups</label><select id="msGroup" style="' + inpStyle + '">' + groupOptsHtml + '</select></div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:14px">' +
              '<div><label style="' + lblStyle + '">Subject</label><select id="msSubject" style="' + inpStyle + '">' + subjectOptions + '</select></div>' +
              '<div><label style="' + lblStyle + '">Teacher (optional)</label><select id="msTeacher" style="' + inpStyle + '">' + teacherOptions + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Type</label><select id="msExamType" style="' + inpStyle + '">' + termOptionsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Date</label><input type="date" id="msExamDate" value="' + attSelectedDate + '" style="' + inpStyle + '" /></div>' +
              '<div><label style="' + lblStyle + '">Total Marks</label><input type="number" id="msTotalMarks" value="100" style="' + inpStyle + '" /></div>' +
            '</div>' +
            '<div style="display:flex;justify-content:flex-end">' +
              '<button type="button" id="btnGenMultiSec" style="background:#1e3a8a;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer">Generate Award Lists</button>' +
            '</div>' +
          '</div>';
        } else if (awardMode === 'COMBINED') {
          // Screenshot 4 exact layout
          formCardHtml = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:14px">' +
              '<div><label style="' + lblStyle + '">Campus</label><select id="cbCampus" style="' + inpStyle + '"><option value="Main Campus">Main Campus</option></select></div>' +
              '<div><label style="' + lblStyle + '">Class</label><select id="cbClass" style="' + inpStyle + '">' + distinctClassOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Sections</label><select id="cbSection" style="' + inpStyle + '">' + sectionOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Groups</label><select id="cbGroup" style="' + inpStyle + '">' + groupOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Type</label><select id="cbExamType" style="' + inpStyle + '">' + termOptionsHtml + '</select></div>' +
            '</div>' +
            '<div id="combSubjContainer">' +
              combSubjRows.map((row, rIdx) =>
                '<div class="cb-subj-line" data-ridx="' + rIdx + '" style="display:grid;grid-template-columns:1.5fr 1fr 0.8fr 1.2fr;gap:10px;margin-bottom:10px;align-items:end">' +
                  '<div><label style="' + lblStyle + '">Subject</label><select class="cb-sub-sel" style="' + inpStyle + '">' +
                    subjectsArray.map(s => '<option value="' + s.subject_name + '"' + (s.subject_name === row.subject ? ' selected' : '') + '>' + s.subject_name + '</option>').join('') +
                  '</select></div>' +
                  '<div><label style="' + lblStyle + '">Exam Date</label><input type="date" class="cb-date-inp" value="' + row.examDate + '" style="' + inpStyle + '" /></div>' +
                  '<div><label style="' + lblStyle + '">Total Marks</label><input type="number" class="cb-tot-inp" value="' + row.totalMarks + '" style="' + inpStyle + '" /></div>' +
                  '<div><label style="' + lblStyle + '">Teacher</label><select class="cb-tch-sel" style="' + inpStyle + '">' + teacherOptions + '</select></div>' +
                '</div>'
              ).join('') +
            '</div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:10px">' +
              '<div style="display:flex;gap:8px">' +
                '<button type="button" id="cbAddSubjBtn" style="background:#eff6ff;color:#2563eb;border:1px solid #93c5fd;padding:7px 14px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer">+ Add Subject</button>' +
                '<button type="button" id="cbRemoveSubjBtn" style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;padding:7px 14px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer">Remove</button>' +
              '</div>' +
              '<button type="button" id="btnGenCombined" style="background:#2563eb;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer">Generate Combined Award List</button>' +
            '</div>' +
          '</div>';
        } else if (awardMode === 'QUICK') {
          // Screenshot 5 exact layout
          formCardHtml = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="margin-bottom:10px"><span style="background:#dbeafe;color:#1e40af;padding:2px 7px;border-radius:4px;font-weight:800;font-size:11px;margin-right:6px">01</span><strong style="font-size:13.5px;color:#0f172a">Class &amp; Examination</strong></div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:18px">' +
              '<div><label style="' + lblStyle + '">Campus</label><select id="qkCampus" style="' + inpStyle + '"><option value="Main Campus">Main Campus</option></select></div>' +
              '<div><label style="' + lblStyle + '">Class</label><select id="qkClass" style="' + inpStyle + '">' + distinctClassOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Section</label><select id="qkSection" style="' + inpStyle + '">' + sectionOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Group</label><select id="qkGroup" style="' + inpStyle + '">' + groupOptsHtml + '</select></div>' +
              '<div><label style="' + lblStyle + '">Exam Type</label><select id="qkExamType" style="' + inpStyle + '">' + termOptionsHtml + '</select></div>' +
            '</div>' +
            '<div style="margin-bottom:10px"><span style="background:#dbeafe;color:#1e40af;padding:2px 7px;border-radius:4px;font-weight:800;font-size:11px;margin-right:6px">02</span><strong style="font-size:13.5px;color:#0f172a">Subjects</strong> <small style="color:#64748b">Set the date and total marks for each subject.</small></div>' +
            '<div id="quickSubjContainer">' +
              quickSubjRows.map((row, rIdx) =>
                '<div class="qk-subj-line" data-ridx="' + rIdx + '" style="display:grid;grid-template-columns:1.5fr 1fr 0.8fr 1.2fr auto;gap:10px;margin-bottom:10px;align-items:end">' +
                  '<div><label style="' + lblStyle + '">Subject</label><select class="qk-sub-sel" style="' + inpStyle + '">' +
                    subjectsArray.map(s => '<option value="' + s.subject_name + '"' + (s.subject_name === row.subject ? ' selected' : '') + '>' + s.subject_name + '</option>').join('') +
                  '</select></div>' +
                  '<div><label style="' + lblStyle + '">Exam Date</label><input type="date" class="qk-date-inp" value="' + row.examDate + '" style="' + inpStyle + '" /></div>' +
                  '<div><label style="' + lblStyle + '">Total Marks</label><input type="number" class="qk-tot-inp" value="' + row.totalMarks + '" style="' + inpStyle + '" /></div>' +
                  '<div><label style="' + lblStyle + '">Teacher</label><select class="qk-tch-sel" style="' + inpStyle + '">' + teacherOptions + '</select></div>' +
                  '<div>' + (rIdx === 0
                    ? '<button type="button" id="qkAddSubjBtn" style="background:#fff;color:#1e3a8a;border:1px solid #cbd5e1;padding:8px 12px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer">+ Add Subject</button>'
                    : '<button type="button" class="qk-rem-btn" data-ridx="' + rIdx + '" style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;padding:8px 12px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer">Remove</button>'
                  ) + '</div>' +
                '</div>'
              ).join('') +
            '</div>' +
            '<div style="display:flex;justify-content:flex-end;align-items:end;gap:10px;margin-top:16px;flex-wrap:wrap">' +
              '<div><label style="' + lblStyle + '">Find Students By</label><select id="qkFindBy" style="' + inpStyle + '"><option value="ROLL">Roll No / Adm No</option><option value="NAME">Student Name</option></select></div>' +
              '<button type="button" id="btnQuickNextEnter" style="background:#ea580c;color:#fff;border:none;padding:10px 20px;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer">Next: Enter Marks &rarr;</button>' +
            '</div>' +
          '</div>';
        }

        // Interactive Marks Entry Sheet (Shown immediately when user clicks Generate and Add Marks / Add Marks / Next: Enter Marks)
        let activeEntrySheetHtml = '';
        if (activeAwardList) {
          const al = activeAwardList;
          const targetStudents = al.section === 'All Section'
            ? allStudents.filter(s => String(s.class_name || '').startsWith(al.className + ' -') && (s.status || 'ACTIVE') === 'ACTIVE')
            : allStudents.filter(s => s.class_name === (al.className + ' - ' + al.section) && (s.status || 'ACTIVE') === 'ACTIVE');

          const subItems = al.subjectItems || [{ subject: al.subjectsText, totalMarks: Number(al.totalMarksText) || 100 }];
          const existingLookup = {};
          allMarks.filter(m => m.exam_title === al.examType).forEach(m => {
            existingLookup[m.student_name + '|' + m.class_name + '|' + m.subject_name] = m.marks_obtained;
          });

          activeEntrySheetHtml = '<div id="activeMarksSheet" style="background:#eff6ff;border:2px solid #2563eb;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
              '<div>' +
                '<span style="background:#1e3a8a;color:#fff;padding:3px 9px;border-radius:5px;font-size:11px;font-weight:700;margin-right:8px">AL ID #' + al.alId + ' (' + al.type + ')</span>' +
                '<strong style="font-size:15px;color:#0f172a">' + al.className + ' - ' + al.section + ' | ' + al.examType + '</strong>' +
                '<div style="font-size:12px;color:#475569;margin-top:3px">Subjects: <strong>' + al.subjectsText + '</strong> | Max Marks: <strong>' + al.totalMarksText + '</strong></div>' +
              '</div>' +
              '<div style="display:flex;gap:8px">' +
                '<button type="button" class="btn-outline" id="printCurrentAwardSheetBtn">Print Sheet</button>' +
                '<button type="button" class="btn-del" id="closeAwardSheetBtn">Close Sheet</button>' +
              '</div>' +
            '</div>' +
            (targetStudents.length
              ? '<div style="overflow-x:auto;background:#fff;border-radius:8px;border:1px solid #cbd5e1">' +
                  '<table><thead><tr><th>#</th><th>Adm / Roll No</th><th>Student Name</th><th>Father Name</th><th>Section</th>' +
                    subItems.map(si => '<th style="text-align:center;background:#1e3a8a;color:#fff">' + si.subject + '<br><small>(Max: ' + si.totalMarks + ')</small></th>').join('') +
                  '</tr></thead><tbody>' +
                  targetStudents.map((st, idx) =>
                    '<tr class="al-entry-row" data-adm="' + (st.admission_no || '') + '" data-name="' + st.full_name + '" data-cls="' + st.class_name + '">' +
                      '<td>' + (idx + 1) + '</td>' +
                      '<td><strong>' + (st.admission_no || '-') + '</strong></td>' +
                      '<td><strong>' + st.full_name + '</strong></td>' +
                      '<td>' + (st.guardian_name || '-') + '</td>' +
                      '<td>' + st.class_name + '</td>' +
                      subItems.map(si => {
                        const prevVal = existingLookup[st.full_name + '|' + st.class_name + '|' + si.subject];
                        return '<td style="text-align:center"><input type="number" step="0.5" max="' + si.totalMarks + '" class="al-obt-inp" data-subj="' + si.subject + '" data-max="' + si.totalMarks + '" value="' + (prevVal !== undefined ? prevVal : '') + '" placeholder="Obtained" style="width:95px;text-align:center;border:1.5px solid #2563eb;font-weight:700" /></td>';
                      }).join('') +
                    '</tr>'
                  ).join('') +
                  '</tbody></table>' +
                '</div>' +
                '<div style="margin-top:12px;display:flex;justify-content:flex-end;gap:10px">' +
                  '<button type="button" id="saveActiveAwardMarksBtn" style="background:#059669;color:#fff;border:none;padding:11px 24px;border-radius:6px;font-weight:700;font-size:14px;cursor:pointer">&#10004; Save &amp; Update Marks</button>' +
                '</div>'
              : '<div style="background:#fffbeb;border:1px solid #fde68a;padding:14px;border-radius:8px">' +
                  '<p style="margin:0 0 10px;color:#92400e"><strong>No students admitted in ' + al.className + ' - ' + al.section + ' yet.</strong> Admit students in Module 02 OR enter a student\\'s obtained marks directly below:</p>' +
                  '<form class="grid-form ex-form" data-table="exam_marks">' +
                    '<input type="hidden" name="exam_title" value="' + al.examType + '" />' +
                    '<input type="hidden" name="class_name" value="' + al.className + ' - ' + al.section + '" />' +
                    '<input type="hidden" name="subject_name" value="' + subItems[0].subject + '" />' +
                    '<input name="admission_no" placeholder="Roll / Adm No (ADM-101)" required />' +
                    '<input name="student_name" placeholder="Student Full Name" required />' +
                    '<input name="marks_obtained" type="number" step="0.5" placeholder="Obtained Marks" required />' +
                    '<input name="total_marks" type="number" value="' + subItems[0].totalMarks + '" placeholder="Total Marks" required />' +
                    '<button type="submit" class="btn" style="background:#059669">+ Save Obtained Marks</button>' +
                  '</form>' +
                '</div>'
            ) +
          '</div>';
        }

        // Bottom "Award Lists" Saved Table (Exact match to Screenshots 1, 3, 4)
        const filteredSavedAL = savedAwardLists.filter(item => {
          const matchType = awFilterType === 'ALL' || item.type === awFilterType;
          const q = awSearchQuery.toLowerCase();
          const matchQ = !q || String(item.alId).includes(q) || item.className.toLowerCase().includes(q) || item.section.toLowerCase().includes(q) || item.subjectsText.toLowerCase().includes(q) || item.examType.toLowerCase().includes(q);
          return matchType && matchQ;
        });

        const bottomAwardTableHtml = (awardMode !== 'QUICK')
          ? '<div style="border-top:1px solid #e2e8f0;padding-top:16px">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
                '<h3 style="margin:0;color:#0f172a;font-size:16px">Award Lists</h3>' +
                '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
                  '<label style="font-size:12px;font-weight:600;color:#475569">Type</label>' +
                  '<select id="awTypeFilterSel" style="padding:6px 10px;font-size:12.5px">' +
                    '<option value="ALL">All</option>' +
                    '<option value="Single">Single</option>' +
                    '<option value="Multi-Sec">Multi-Sec</option>' +
                    '<option value="Comb">Comb</option>' +
                  '</select>' +
                  '<span style="background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;padding:5px 10px;border-radius:6px;font-size:11.5px;font-weight:700">PENDING MARKS</span>' +
                  '<input id="awSearchInp" value="' + awSearchQuery + '" placeholder="Search..." style="padding:6px 10px;font-size:12.5px;width:160px" />' +
                '</div>' +
              '</div>' +
              '<div style="overflow-x:auto">' +
                '<table><thead><tr><th>#</th><th>AL ID</th><th>Type</th><th>Campus</th><th>Class</th><th>Section</th><th>Group</th><th>Exam Type</th><th>Subjects</th><th>Exam Dates</th><th>Total Marks</th><th>Actions</th></tr></thead>' +
                '<tbody>' + (filteredSavedAL.length
                  ? filteredSavedAL.map((item, idx) =>
                      '<tr>' +
                        '<td>' + (idx + 1) + '</td>' +
                        '<td><strong>' + item.alId + '</strong></td>' +
                        '<td><span style="border:1.5px solid #2563eb;color:#1e3a8a;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:700">' + item.type + '</span></td>' +
                        '<td>' + item.campus + '</td>' +
                        '<td><strong>' + item.className + '</strong></td>' +
                        '<td>' + item.section + '</td>' +
                        '<td>' + item.group + '</td>' +
                        '<td>' + item.examType + '</td>' +
                        '<td style="max-width:190px;font-size:12.5px">' + item.subjectsText + '</td>' +
                        '<td style="max-width:160px;font-size:12px">' + item.datesText + '</td>' +
                        '<td style="font-size:12.5px">' + item.totalMarksText + '</td>' +
                        '<td style="white-space:nowrap">' +
                          '<button type="button" class="aw-row-print" data-id="' + item.alId + '" style="background:#fff;color:#334155;border:1px solid #cbd5e1;padding:5px 10px;border-radius:5px;font-size:11.5px;font-weight:600;cursor:pointer;margin-right:4px">Print</button>' +
                          '<button type="button" class="aw-row-addmarks" data-id="' + item.alId + '" style="background:#1e3a8a;color:#fff;border:none;padding:5px 10px;border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;margin-right:4px">Add Marks</button>' +
                          '<button type="button" class="aw-row-del" data-id="' + item.alId + '" style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;padding:5px 9px;border-radius:5px;font-size:11.5px;font-weight:600;cursor:pointer">Delete</button>' +
                        '</td>' +
                      '</tr>'
                    ).join('')
                  : '<tr><td colspan="12" style="text-align:center;color:#64748b;padding:16px">No Award Lists generated yet. Fill the form above and click <strong>Generate and Add Marks</strong> or <strong>Generate Combined Award List</strong>.</td></tr>'
                ) + '</tbody></table>' +
              '</div>' +
            '</div>'
          : '';

        exBody = '<div class="panel">' + headerAndToolbarHtml + formCardHtml + activeEntrySheetHtml + bottomAwardTableHtml + '</div>';
      } else if (examTab === 'traits') {
        const classStudents = allStudents.filter(s => s.class_name === examSelClass && (s.status || 'ACTIVE') === 'ACTIVE');
        const stOptions = classStudents.length
          ? classStudents.map(s => '<option value="' + s.full_name + '">' + s.full_name + ' (' + s.admission_no + ')</option>').join('')
          : '<option value="">No students in selected class</option>';
        const filteredAssess = assessments.filter(a => a.class_name === examSelClass);
        const traitSelectOpts = '<option value="1">1 = Excellent (Grade A)</option><option value="2">2 = Very Good (Grade B)</option><option value="3">3 = Good (Grade C)</option><option value="4">4 = Satisfactory (Grade D)</option>';

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>4. Five Student Personality Traits (1-4 Rating Scale):</strong><br>' +
            '<small style="color:#1e3a8a">1 = Excellent (A) | 2 = Very Good (B) | 3 = Good (C) | 4 = Satisfactory (D)</small></div>' +
            '<div style="display:flex;gap:8px;align-items:center"><select id="exClassSel">' + classOptions + '</select></div>' +
          '</div>' +
          '<form class="grid-form ex-form" data-table="student_assessments">' +
            '<input type="hidden" name="class_name" value="' + examSelClass + '" />' +
            '<select name="term_name">' + termOptionsHtml + '</select>' +
            '<select name="student_name" required>' + stOptions + '</select>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">1. Punctuality</label><select name="punctuality">' + traitSelectOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">2. Discipline</label><select name="discipline">' + traitSelectOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">3. Cleanliness</label><select name="cleanliness">' + traitSelectOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">4. Participation</label><select name="participation">' + traitSelectOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">5. Homework Habit</label><select name="homework_habit">' + traitSelectOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700;display:block">Practical/Viva Bonus</label><input name="practical_marks" type="number" value="0" /></div>' +
            '<input name="teacher_remarks" value="Keep up the good work!" placeholder="Teacher Remarks" required />' +
            '<button class="btn" type="submit">Save Traits &amp; Remarks</button>' +
          '</form>' +
          '<table><thead><tr><th>Student</th><th>Term</th><th>1. Punctuality</th><th>2. Discipline</th><th>3. Cleanliness</th><th>4. Participation</th><th>5. Homework</th><th>Overall Grade</th><th>Action</th></tr></thead>' +
          '<tbody>' + filteredAssess.map(r => {
            const sum = computePersonalitySummary(r);
            return '<tr><td><strong>' + r.student_name + '</strong></td><td>' + r.term_name + '</td>' +
              sum.items.map(it => '<td>' + it.info.code + ' - ' + it.info.assessment + ' (<strong>' + it.info.grade + '</strong>)</td>').join('') +
              '<td><strong style="color:#1e3a8a">' + sum.overallGrade + '</strong></td>' +
              '<td><button class="btn-del" data-table="student_assessments" data-id="' + r.id + '">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div>';
      } else if (examTab === 'grading') {
        exBody = '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>5. Custom Grading Criteria (Printed Opposite Student Info on Result Card):</strong></div>' +
          '<button type="button" class="btn" style="background:#059669" id="loadGradPresetBtn">Load Standard A+ to F Grades</button></div>' +
          '<form class="grid-form ex-form" data-table="grading_rules">' +
            '<input name="grade_label" placeholder="Grade (e.g. A+)" required />' +
            '<input name="min_pct" type="number" step="0.01" placeholder="Min % (e.g. 90)" required />' +
            '<input name="max_pct" type="number" step="0.01" placeholder="Max % (e.g. 100)" required />' +
            '<input name="remarks" placeholder="Remarks (e.g. Outstanding)" required />' +
            '<button class="btn" type="submit">Add Grade Rule</button>' +
          '</form>' +
          '<table><thead><tr><th>Grade</th><th>Min %</th><th>Max %</th><th>Remarks</th><th>Action</th></tr></thead>' +
          '<tbody>' + gradingRules.map(r => '<tr><td><strong>' + r.grade_label + '</strong></td><td>' + r.min_pct + '%</td><td>' + r.max_pct + '%</td><td>' + r.remarks + '</td>' +
          '<td><button class="btn-del" data-table="grading_rules" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (examTab === 'compiled_results') {
        const compiledList = compileClassResults(examSelClass, examSelTerm);
        window._compiledCards = compiledList;
        window._gradingRulesCache = gradingRules;

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>6. Three Result Card Templates + Interactive Edit Button:</strong><br>' +
            '<small style="color:#1e3a8a">Print <strong>1st Term</strong>, <strong>2nd Term (with 1st Term Comparison)</strong>, or <strong>Final Term (Auto-Merged 1st+2nd+Final)</strong> — or click <strong>Edit</strong>.</small></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
            '</div>' +
          '</div>' +

          '<div id="editCardModal" style="display:none;background:#fefce8;border:2px solid #f59e0b;padding:16px;border-radius:10px;margin-bottom:16px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
              '<h3 style="margin:0;color:#92400e">Edit Student Personality Traits &amp; Remarks — <span id="editStTitle"></span></h3>' +
              '<button type="button" class="btn-del" id="closeEditModalBtn">Close</button>' +
            '</div>' +
            '<form id="editTraitsForm" class="grid-form">' +
              '<input type="hidden" id="editAssessId" />' +
              '<input type="hidden" id="editStName" />' +
              '<div><label style="font-size:11px;font-weight:700">1. Punctuality</label><select id="edPunc"><option value="1">1 = Excellent (A)</option><option value="2">2 = Very Good (B)</option><option value="3">3 = Good (C)</option><option value="4">4 = Satisfactory (D)</option></select></div>' +
              '<div><label style="font-size:11px;font-weight:700">2. Discipline</label><select id="edDisc"><option value="1">1 = Excellent (A)</option><option value="2">2 = Very Good (B)</option><option value="3">3 = Good (C)</option><option value="4">4 = Satisfactory (D)</option></select></div>' +
              '<div><label style="font-size:11px;font-weight:700">3. Cleanliness</label><select id="edClean"><option value="1">1 = Excellent (A)</option><option value="2">2 = Very Good (B)</option><option value="3">3 = Good (C)</option><option value="4">4 = Satisfactory (D)</option></select></div>' +
              '<div><label style="font-size:11px;font-weight:700">4. Participation</label><select id="edPart"><option value="1">1 = Excellent (A)</option><option value="2">2 = Very Good (B)</option><option value="3">3 = Good (C)</option><option value="4">4 = Satisfactory (D)</option></select></div>' +
              '<div><label style="font-size:11px;font-weight:700">5. Homework Habit</label><select id="edHw"><option value="1">1 = Excellent (A)</option><option value="2">2 = Very Good (B)</option><option value="3">3 = Good (C)</option><option value="4">4 = Satisfactory (D)</option></select></div>' +
              '<div><label style="font-size:11px;font-weight:700">Practical/Viva Bonus</label><input id="edPrac" type="number" value="0" /></div>' +
              '<button type="submit" class="btn" style="background:#059669">Save &amp; Update Result Card</button>' +
            '</form>' +
          '</div>' +

          '<table><thead><tr><th>Pos</th><th>Adm No</th><th>Student Name</th><th>Grand Total</th><th>% / Grade</th><th>3 Result Card Templates (A4 Print)</th><th>Edit / WhatsApp</th></tr></thead>' +
          '<tbody>' + (compiledList.length
            ? compiledList.map((c, idx) => {
                const waSummary = '*' + schoolBranding.school_name + ' — RESULT CARD (' + examSelTerm + ')*\\nStudent: *' + c.studentName + '* (' + c.className + ')\\nGrand Total: *' + c.totalObt + ' / ' + c.totalMax + '* (' + c.overallPct.toFixed(1) + '%)\\nGrade: *' + c.overallGrade + '* | Position: *' + c.positionLabel + '*';
                return '<tr>' +
                  '<td><span style="background:' + (c.positionRank === 1 ? '#fef08a' : c.positionRank <= 3 ? '#dcfce7' : '#f1f5f9') + ';color:#0f172a;padding:3px 8px;border-radius:999px;font-weight:800;font-size:11px">' + c.positionLabel + '</span></td>' +
                  '<td>' + c.admissionNo + '</td>' +
                  '<td><strong>' + c.studentName + '</strong></td>' +
                  '<td><strong>' + c.totalObt + ' / ' + c.totalMax + '</strong></td>' +
                  '<td><strong>' + c.overallPct.toFixed(1) + '% (' + c.overallGrade + ')</strong></td>' +
                  '<td style="white-space:nowrap">' +
                    '<button type="button" class="btn-id tpl-btn" data-tpl="FIRST" data-idx="' + idx + '">1st Term Card</button>' +
                    '<button type="button" class="btn-print tpl-btn" style="background:#0f766e" data-tpl="SECOND" data-idx="' + idx + '">2nd Term Card</button>' +
                    '<button type="button" class="btn-print tpl-btn" style="background:#991b1b" data-tpl="FINAL" data-idx="' + idx + '">Final Term Card</button>' +
                  '</td>' +
                  '<td style="white-space:nowrap">' +
                    '<button type="button" class="btn-outline edit-card-btn" data-idx="' + idx + '" style="padding:4px 9px;font-size:11.5px;margin-right:4px">Edit</button>' +
                    (c.phone ? '<button type="button" class="btn-print wa-res-btn" data-phone="' + c.phone + '" data-msg="' + encodeURIComponent(waSummary) + '">WhatsApp</button>' : '') +
                  '</td>' +
                '</tr>';
              }).join('')
            : '<tr><td colspan="7" style="text-align:center;color:#64748b">No students found in ' + examSelClass + '.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      } else if (examTab === 'gazette') {
        const compiledList = compileClassResults(examSelClass, examSelTerm);
        const totalSt = compiledList.length;
        const passSt = compiledList.filter(c => c.passed).length;
        const failSt = totalSt - passSt;
        const passPct = totalSt > 0 ? ((passSt / totalSt) * 100).toFixed(1) + '%' : '0.0%';

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
            '<div><strong>7. Examination Gazette / Class Broad Sheet:</strong> Total: ' + totalSt + ' | Passed: ' + passSt + ' | Failed: ' + failSt + ' | Pass Rate: ' + passPct + '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
              '<button type="button" class="btn-print" id="printGazetteBtn">Print A4 Gazette</button>' +
            '</div>' +
          '</div>' +
          '<table id="gazetteTable"><thead><tr><th>Position</th><th>Adm No</th><th>Student Name</th><th>Father Name</th><th>Marks Obtained</th><th>Max Marks</th><th>%</th><th>Grade</th><th>Result</th></tr></thead>' +
          '<tbody>' + compiledList.map(c => '<tr><td><strong>' + c.positionLabel + '</strong></td><td>' + c.admissionNo + '</td><td><strong>' + c.studentName + '</strong></td><td>' + c.guardianName + '</td><td>' + c.totalObt + '</td><td>' + c.totalMax + '</td><td>' + c.overallPct.toFixed(1) + '%</td><td><strong>' + c.overallGrade + '</strong></td><td>' + (c.passed ? 'PASS' : 'FAIL') + '</td></tr>').join('') + '</tbody></table>' +
        '</div>';
      }

      ws.innerHTML = exTabBar + exBody;

      document.querySelectorAll('.ex-tab-btn').forEach(b => {
        b.onclick = () => { examTab = b.dataset.tab; selectModule('examinations'); };
      });

      document.querySelectorAll('.aw-mode-btn').forEach(b => {
        b.onclick = () => { awardMode = b.dataset.mode; activeAwardList = null; selectModule('examinations'); };
      });

      const backToAwardListsBtn = document.getElementById('backToAwardListsBtn');
      if (backToAwardListsBtn) {
        backToAwardListsBtn.onclick = () => { awardMode = 'SINGLE'; activeAwardList = null; selectModule('examinations'); };
      }

      const topUpdateMarksBtn = document.getElementById('topUpdateMarksBtn');
      if (topUpdateMarksBtn) {
        topUpdateMarksBtn.onclick = () => {
          const saveBtn = document.getElementById('saveActiveAwardMarksBtn');
          if (saveBtn) saveBtn.click();
          else alert('Please generate or select an Award List (click Add Marks) first!');
        };
      }

      // Helper to create & save an Award List entry
      const createAwardListRecord = (rec, openEntry, printSheet) => {
        const nextId = savedAwardLists.length ? Math.max(...savedAwardLists.map(x => Number(x.alId) || 250)) + 1 : 251;
        const fullRec = { alId: nextId, ...rec };
        savedAwardLists.unshift(fullRec);
        persistAwardLists();
        if (printSheet) {
          const targetStudents = fullRec.section === 'All Section'
            ? allStudents.filter(s => String(s.class_name || '').startsWith(fullRec.className + ' -') && (s.status || 'ACTIVE') === 'ACTIVE')
            : allStudents.filter(s => s.class_name === (fullRec.className + ' - ' + fullRec.section) && (s.status || 'ACTIVE') === 'ACTIVE');
          const rows = (targetStudents.length ? targetStudents : [{ admission_no: '', full_name: '', guardian_name: '' }]).map((st, i) =>
            '<tr><td style="padding:8px;border:1px solid #cbd5e1">' + (i + 1) + '</td><td style="padding:8px;border:1px solid #cbd5e1">' + (st.admission_no || '') + '</td><td style="padding:8px;border:1px solid #cbd5e1"><strong>' + (st.full_name || '') + '</strong></td><td style="padding:8px;border:1px solid #cbd5e1">' + (st.guardian_name || '') + '</td><td style="padding:8px;border:1px solid #cbd5e1;width:110px">' + fullRec.totalMarksText + '</td><td style="padding:8px;border:1px solid #cbd5e1;width:130px"></td></tr>'
          ).join('');
          printCustomReport('AWARD LIST #' + fullRec.alId + ' — ' + fullRec.subjectsText.toUpperCase() + ' (' + fullRec.examType + ')', fullRec.className + ' - ' + fullRec.section, ['#', 'Adm No', 'Student Name', 'Father Name', 'Total Marks', 'Obtained Marks'], rows);
        }
        if (openEntry) {
          activeAwardList = fullRec;
        }
        selectModule('examinations');
      };

      // Single Subject Buttons (Screenshot 1)
      const getSinglePayload = () => {
        const campus = document.getElementById('awCampus').value;
        const className = document.getElementById('awClass').value;
        const section = document.getElementById('awSection').value;
        const group = document.getElementById('awGroup').value;
        const subject = document.getElementById('awSubject').value;
        const examType = document.getElementById('awExamType').value;
        const examDate = document.getElementById('awExamDate').value;
        const totalMarks = document.getElementById('awTotalMarks').value || 100;
        return {
          type: 'Single',
          campus,
          className,
          section,
          group,
          examType,
          subjectsText: subject,
          datesText: formatDateDDMMYYYY(examDate),
          totalMarksText: String(totalMarks),
          subjectItems: [{ subject, examDate, totalMarks: Number(totalMarks) }]
        };
      };
      const btnGenGoBack = document.getElementById('btnGenGoBack');
      if (btnGenGoBack) btnGenGoBack.onclick = () => createAwardListRecord(getSinglePayload(), false, false);
      const btnGenPrint = document.getElementById('btnGenPrint');
      if (btnGenPrint) btnGenPrint.onclick = () => createAwardListRecord(getSinglePayload(), false, true);
      const btnGenAddMarks = document.getElementById('btnGenAddMarks');
      if (btnGenAddMarks) btnGenAddMarks.onclick = () => createAwardListRecord(getSinglePayload(), true, false);

      // Multi-Section Button (Screenshot 3)
      const btnGenMultiSec = document.getElementById('btnGenMultiSec');
      if (btnGenMultiSec) {
        btnGenMultiSec.onclick = () => {
          const campus = document.getElementById('msCampus').value;
          const className = document.getElementById('msClass').value;
          const section = document.getElementById('msSection').value;
          const group = document.getElementById('msGroup').value;
          const subject = document.getElementById('msSubject').value;
          const examType = document.getElementById('msExamType').value;
          const examDate = document.getElementById('msExamDate').value;
          const totalMarks = document.getElementById('msTotalMarks').value || 100;
          createAwardListRecord({
            type: 'Multi-Sec',
            campus,
            className,
            section,
            group,
            examType,
            subjectsText: subject,
            datesText: formatDateDDMMYYYY(examDate),
            totalMarksText: String(totalMarks),
            subjectItems: [{ subject, examDate, totalMarks: Number(totalMarks) }]
          }, true, false);
        };
      }

      // Combined Subjects Buttons (Screenshot 4)
      const syncCombRowsFromDom = () => {
        const lines = document.querySelectorAll('.cb-subj-line');
        if (!lines.length) return;
        combSubjRows = Array.from(lines).map(line => ({
          subject: line.querySelector('.cb-sub-sel').value,
          examDate: line.querySelector('.cb-date-inp').value,
          totalMarks: Number(line.querySelector('.cb-tot-inp').value || 100),
          teacher: line.querySelector('.cb-tch-sel').value
        }));
      };
      const cbAddSubjBtn = document.getElementById('cbAddSubjBtn');
      if (cbAddSubjBtn) {
        cbAddSubjBtn.onclick = () => {
          syncCombRowsFromDom();
          const nextSub = subjectsArray[combSubjRows.length % subjectsArray.length].subject_name;
          combSubjRows.push({ subject: nextSub, examDate: attSelectedDate, totalMarks: 100, teacher: '' });
          selectModule('examinations');
        };
      }
      const cbRemoveSubjBtn = document.getElementById('cbRemoveSubjBtn');
      if (cbRemoveSubjBtn) {
        cbRemoveSubjBtn.onclick = () => {
          syncCombRowsFromDom();
          if (combSubjRows.length > 1) combSubjRows.pop();
          selectModule('examinations');
        };
      }
      const btnGenCombined = document.getElementById('btnGenCombined');
      if (btnGenCombined) {
        btnGenCombined.onclick = () => {
          syncCombRowsFromDom();
          const campus = document.getElementById('cbCampus').value;
          const className = document.getElementById('cbClass').value;
          const section = document.getElementById('cbSection').value;
          const group = document.getElementById('cbGroup').value;
          const examType = document.getElementById('cbExamType').value;
          createAwardListRecord({
            type: 'Comb',
            campus,
            className,
            section,
            group,
            examType,
            subjectsText: combSubjRows.map(r => r.subject).join(', '),
            datesText: combSubjRows.map(r => formatDateDDMMYYYY(r.examDate)).join(', '),
            totalMarksText: combSubjRows.map(r => r.totalMarks).join(', '),
            subjectItems: [...combSubjRows]
          }, true, false);
        };
      }

      // Quick Marks Entry Buttons (Screenshot 5)
      const syncQuickRowsFromDom = () => {
        const lines = document.querySelectorAll('.qk-subj-line');
        if (!lines.length) return;
        quickSubjRows = Array.from(lines).map(line => ({
          subject: line.querySelector('.qk-sub-sel').value,
          examDate: line.querySelector('.qk-date-inp').value,
          totalMarks: Number(line.querySelector('.qk-tot-inp').value || 100),
          teacher: line.querySelector('.qk-tch-sel').value
        }));
      };
      const qkAddSubjBtn = document.getElementById('qkAddSubjBtn');
      if (qkAddSubjBtn) {
        qkAddSubjBtn.onclick = () => {
          syncQuickRowsFromDom();
          const nextSub = subjectsArray[quickSubjRows.length % subjectsArray.length].subject_name;
          quickSubjRows.push({ subject: nextSub, examDate: attSelectedDate, totalMarks: 100, teacher: '' });
          selectModule('examinations');
        };
      }
      document.querySelectorAll('.qk-rem-btn').forEach(b => {
        b.onclick = () => {
          syncQuickRowsFromDom();
          quickSubjRows.splice(Number(b.dataset.ridx), 1);
          selectModule('examinations');
        };
      });
      const btnQuickNextEnter = document.getElementById('btnQuickNextEnter');
      if (btnQuickNextEnter) {
        btnQuickNextEnter.onclick = () => {
          syncQuickRowsFromDom();
          const campus = document.getElementById('qkCampus').value;
          const className = document.getElementById('qkClass').value;
          const section = document.getElementById('qkSection').value;
          const group = document.getElementById('qkGroup').value;
          const examType = document.getElementById('qkExamType').value;
          activeAwardList = {
            alId: 'QUICK',
            type: 'Quick',
            campus,
            className,
            section,
            group,
            examType,
            subjectsText: quickSubjRows.map(r => r.subject).join(', '),
            datesText: quickSubjRows.map(r => formatDateDDMMYYYY(r.examDate)).join(', '),
            totalMarksText: quickSubjRows.map(r => r.totalMarks).join(', '),
            subjectItems: [...quickSubjRows]
          };
          selectModule('examinations');
        };
      }

      // Bottom Award Lists Table Row Actions
      const awTypeFilterSel = document.getElementById('awTypeFilterSel');
      if (awTypeFilterSel) {
        awTypeFilterSel.value = awFilterType;
        awTypeFilterSel.onchange = () => { awFilterType = awTypeFilterSel.value; selectModule('examinations'); };
      }
      const awSearchInp = document.getElementById('awSearchInp');
      if (awSearchInp) {
        awSearchInp.oninput = () => { awSearchQuery = awSearchInp.value; };
        awSearchInp.onkeydown = (e) => { if (e.key === 'Enter') selectModule('examinations'); };
      }

      document.querySelectorAll('.aw-row-addmarks').forEach(b => {
        b.onclick = () => {
          const found = savedAwardLists.find(x => String(x.alId) === String(b.dataset.id));
          if (found) {
            activeAwardList = found;
            selectModule('examinations');
          }
        };
      });
      document.querySelectorAll('.aw-row-del').forEach(b => {
        b.onclick = () => {
          if (!confirm('Delete this Award List?')) return;
          savedAwardLists = savedAwardLists.filter(x => String(x.alId) !== String(b.dataset.id));
          persistAwardLists();
          if (activeAwardList && String(activeAwardList.alId) === String(b.dataset.id)) activeAwardList = null;
          selectModule('examinations');
        };
      });
      document.querySelectorAll('.aw-row-print').forEach(b => {
        b.onclick = () => {
          const found = savedAwardLists.find(x => String(x.alId) === String(b.dataset.id));
          if (!found) return;
          const targetStudents = found.section === 'All Section'
            ? allStudents.filter(s => String(s.class_name || '').startsWith(found.className + ' -') && (s.status || 'ACTIVE') === 'ACTIVE')
            : allStudents.filter(s => s.class_name === (found.className + ' - ' + found.section) && (s.status || 'ACTIVE') === 'ACTIVE');
          const rows = (targetStudents.length ? targetStudents : [{ admission_no: '', full_name: '', guardian_name: '' }]).map((st, i) =>
            '<tr><td style="padding:8px;border:1px solid #cbd5e1">' + (i + 1) + '</td><td style="padding:8px;border:1px solid #cbd5e1">' + (st.admission_no || '') + '</td><td style="padding:8px;border:1px solid #cbd5e1"><strong>' + (st.full_name || '') + '</strong></td><td style="padding:8px;border:1px solid #cbd5e1">' + (st.guardian_name || '') + '</td><td style="padding:8px;border:1px solid #cbd5e1">' + found.totalMarksText + '</td><td style="padding:8px;border:1px solid #cbd5e1;width:130px"></td></tr>'
          ).join('');
          printCustomReport('AWARD LIST #' + found.alId + ' — ' + found.subjectsText.toUpperCase() + ' (' + found.examType + ')', found.className + ' - ' + found.section, ['#', 'Adm No', 'Student Name', 'Father Name', 'Total Marks', 'Obtained Marks'], rows);
        };
      });

      // Active Marks Sheet Save & Close
      const closeAwardSheetBtn = document.getElementById('closeAwardSheetBtn');
      if (closeAwardSheetBtn) {
        closeAwardSheetBtn.onclick = () => { activeAwardList = null; selectModule('examinations'); };
      }
      const printCurrentAwardSheetBtn = document.getElementById('printCurrentAwardSheetBtn');
      if (printCurrentAwardSheetBtn) {
        printCurrentAwardSheetBtn.onclick = () => {
          const rows = Array.from(document.querySelectorAll('.al-entry-row')).map((r, i) =>
            '<tr><td style="padding:8px;border:1px solid #cbd5e1">' + (i + 1) + '</td><td style="padding:8px;border:1px solid #cbd5e1">' + r.dataset.adm + '</td><td style="padding:8px;border:1px solid #cbd5e1"><strong>' + r.dataset.name + '</strong></td><td style="padding:8px;border:1px solid #cbd5e1">' + r.dataset.cls + '</td><td style="padding:8px;border:1px solid #cbd5e1;width:130px"></td></tr>'
          ).join('');
          printCustomReport('AWARD LIST SHEET — ' + activeAwardList.subjectsText, activeAwardList.className + ' - ' + activeAwardList.section + ' (' + activeAwardList.examType + ')', ['#', 'Adm No', 'Student Name', 'Class/Section', 'Obtained Marks'], rows);
        };
      }
      const saveActiveAwardMarksBtn = document.getElementById('saveActiveAwardMarksBtn');
      if (saveActiveAwardMarksBtn) {
        saveActiveAwardMarksBtn.onclick = async () => {
          saveActiveAwardMarksBtn.innerText = 'Saving Marks...';
          const records = [];
          document.querySelectorAll('.al-entry-row').forEach(row => {
            row.querySelectorAll('.al-obt-inp').forEach(inp => {
              if (inp.value !== '') {
                const obt = Number(inp.value);
                const maxM = Number(inp.dataset.max || 100);
                const pct = (obt / maxM) * 100;
                const gr = computeGradeFromRules(pct, gradingRules);
                records.push({
                  exam_title: activeAwardList.examType,
                  class_name: row.dataset.cls,
                  admission_no: row.dataset.adm,
                  student_name: row.dataset.name,
                  subject_name: inp.dataset.subj,
                  marks_obtained: obt,
                  total_marks: maxM,
                  grade: gr.grade
                });
              }
            });
          });
          if (!records.length) {
            saveActiveAwardMarksBtn.innerText = 'Save & Update Marks';
            return alert('Please enter obtained marks for at least 1 student before saving!');
          }
          const res = await fetch('/?api=save_bulk_marks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ records })
          });
          const out = await res.json();
          alert(out.ok ? 'Successfully saved ' + out.count + ' obtained marks entries!' : 'Save failed');
          selectModule('examinations');
        };
      }

      const exCls = document.getElementById('exClassSel');
      if (exCls) {
        exCls.value = examSelClass;
        exCls.onchange = () => { examSelClass = exCls.value; selectModule('examinations'); };
      }
      const exTrm = document.getElementById('exTermSel');
      if (exTrm) {
        exTrm.value = examSelTerm;
        exTrm.onchange = () => { examSelTerm = exTrm.value; selectModule('examinations'); };
      }

      document.querySelectorAll('.ex-form').forEach(ef => {
        ef.onsubmit = async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(ef).entries());
          await fetch('/?api=data&table=' + ef.dataset.table, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify(body)
          });
          alert('Saved successfully!');
          selectModule('examinations');
        };
      });

      document.querySelectorAll('.pub-term-btn').forEach(b => {
        b.onclick = async () => {
          await fetch('/?api=toggle_publish_term', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: b.dataset.id, is_published: b.dataset.pub === 'true' })
          });
          selectModule('examinations');
        };
      });

      const loadGradBtn = document.getElementById('loadGradPresetBtn');
      if (loadGradBtn) {
        loadGradBtn.onclick = async () => {
          const res = await fetch('/?api=preset_grading', { method: 'POST', headers: { 'x-user': currentUser } });
          const out = await res.json();
          alert(out.added > 0 ? 'Loaded ' + out.added + ' grading rules!' : 'Grading rules already loaded!');
          selectModule('examinations');
        };
      }

      document.querySelectorAll('.tpl-btn').forEach(b => {
        b.onclick = () => {
          const card = window._compiledCards[Number(b.dataset.idx)];
          if (card) printTemplateResultCard(card, b.dataset.tpl, window._gradingRulesCache);
        };
      });

      document.querySelectorAll('.edit-card-btn').forEach(b => {
        b.onclick = () => {
          const card = window._compiledCards[Number(b.dataset.idx)];
          if (!card) return;
          const modal = document.getElementById('editCardModal');
          modal.style.display = 'block';
          document.getElementById('editStTitle').innerText = card.studentName + ' (' + card.className + ')';
          document.getElementById('editStName').value = card.studentName;
          document.getElementById('editAssessId').value = card.traits && card.traits.id ? card.traits.id : '';
          document.getElementById('edPunc').value = card.traits ? mapPersonalityCode(card.traits.punctuality).code : '1';
          document.getElementById('edDisc').value = card.traits ? mapPersonalityCode(card.traits.discipline).code : '1';
          document.getElementById('edClean').value = card.traits ? mapPersonalityCode(card.traits.cleanliness).code : '2';
          document.getElementById('edPart').value = card.traits ? mapPersonalityCode(card.traits.participation).code : '2';
          document.getElementById('edHw').value = card.traits ? mapPersonalityCode(card.traits.homework_habit).code : '1';
          document.getElementById('edPrac').value = card.practicalBonus || 0;
          modal.scrollIntoView({ behavior: 'smooth' });
        };
      });

      const closeEditBtn = document.getElementById('closeEditModalBtn');
      if (closeEditBtn) {
        closeEditBtn.onclick = () => { document.getElementById('editCardModal').style.display = 'none'; };
      }

      const editTraitsForm = document.getElementById('editTraitsForm');
      if (editTraitsForm) {
        editTraitsForm.onsubmit = async (e) => {
          e.preventDefault();
          const id = document.getElementById('editAssessId').value;
          const payload = {
            term_name: examSelTerm,
            class_name: examSelClass,
            student_name: document.getElementById('editStName').value,
            punctuality: document.getElementById('edPunc').value,
            discipline: document.getElementById('edDisc').value,
            cleanliness: document.getElementById('edClean').value,
            participation: document.getElementById('edPart').value,
            homework_habit: document.getElementById('edHw').value,
            practical_marks: Number(document.getElementById('edPrac').value || 0)
          };
          await fetch('/?api=save_assessment_edit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: id || null, payload })
          });
          alert('Result Card Personality Traits & Bonus Updated!');
          selectModule('examinations');
        };
      }

      document.querySelectorAll('.wa-res-btn').forEach(b => {
        b.onclick = () => openWhatsAppAlert(b.dataset.phone, decodeURIComponent(b.dataset.msg));
      });

      const printDsBtn = document.getElementById('printDsBtn');
      if (printDsBtn) {
        printDsBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#dsTable tbody').innerHTML;
          printCustomReport('EXAMINATION DATE SHEET (' + examSelTerm.toUpperCase() + ')', examSelClass, ['Date', 'Day', 'Subject', 'Time', 'Room'], tbodyHtml);
        };
      }

      const printGazBtn = document.getElementById('printGazetteBtn');
      if (printGazBtn) {
        printGazBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#gazetteTable tbody').innerHTML;
          printCustomReport('EXAMINATION RESULT GAZETTE (' + examSelTerm.toUpperCase() + ')', examSelClass, ['Position', 'Adm No', 'Student Name', 'Father Name', 'Obtained', 'Max', '%', 'Grade', 'Result'], tbodyHtml);
        };
      }

      bindEvents('exam_marks', 'examinations');
    } else if (key === 'finance') {
      lastRows = await (await fetch('/?api=data&table=fee_challans')).json();
      ws.innerHTML = '<div class="panel"><h3>Fee Challans &amp; A4 Printable Vouchers</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<input name="challan_no" placeholder="Challan # (CH-101)" required />' +
          '<input name="student_name" placeholder="Student Name" required />' +
          '<input name="month" placeholder="Month (Dec 2026)" required />' +
          '<input name="amount_due" type="number" placeholder="Total Fee" required />' +
          '<input name="amount_paid" type="number" placeholder="Paid Amount" value="0" />' +
          '<button class="btn" type="submit">Create Challan</button>' +
        '</form>' +
        '<table><thead><tr><th>Challan #</th><th>Student</th><th>Month</th><th>Due</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map((r, idx) => '<tr><td>' + r.challan_no + '</td><td>' + r.student_name + '</td><td>' + r.month + '</td><td>PKR ' + r.amount_due + '</td><td>PKR ' + r.amount_paid + '</td><td><strong>' + r.status + '</strong></td>' +
        '<td><button class="btn-print" data-title="FEE CHALLAN VOUCHER" data-idx="' + idx + '">Print A4 Challan</button>' +
        '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('fee_challans', 'finance');
    } else if (key === 'hr') {
      lastRows = await (await fetch('/?api=data&table=staff')).json();
      ws.innerHTML = '<div class="panel">' +
        '<div class="bulk-bar"><div><strong>Bulk Staff CSV Import:</strong> Upload CSV to add multiple teachers/staff at once.</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-outline" id="dlSampleBtn">Download Sample CSV</button>' +
        '<input type="file" id="csvFile" accept=".csv" style="padding:5px;background:#fff" />' +
        '<button type="button" class="btn" id="uploadCsvBtn">Import CSV</button></div></div>' +
        '<h3>Teacher &amp; Staff Management</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<input name="emp_code" placeholder="Emp Code (EMP-01)" required />' +
          '<input name="full_name" placeholder="Staff Name" required />' +
          '<input name="designation" placeholder="Designation" required />' +
          '<input name="department" placeholder="Department" required />' +
          '<input name="basic_salary" type="number" placeholder="Basic Salary" required />' +
          '<button class="btn" type="submit">Add Staff</button>' +
        '</form>' +
        '<table><thead><tr><th>Code</th><th>Name</th><th>Designation</th><th>Dept</th><th>Salary</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map((r, idx) => '<tr><td>' + r.emp_code + '</td><td>' + r.full_name + '</td><td>' + r.designation + '</td><td>' + r.department + '</td><td>PKR ' + r.basic_salary + '</td>' +
        '<td><button class="btn-id" data-type="STAFF" data-idx="' + idx + '">ID Card</button>' +
        '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('staff', 'hr');
    } else if (key === 'operations') {
      lastRows = await (await fetch('/?api=data&table=operations_records')).json();
      ws.innerHTML = '<div class="panel"><h3>Operations (Library, Transport, Hostel, Inventory)</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<select name="category"><option>Library Book</option><option>Transport Route</option><option>Hostel Room</option><option>Inventory Asset</option><option>Visitor Log</option></select>' +
          '<input name="title" placeholder="Title / Item" required />' +
          '<input name="details" placeholder="Details / Qty" required />' +
          '<button class="btn" type="submit">Add Record</button>' +
        '</form>' +
        '<table><thead><tr><th>Category</th><th>Title</th><th>Details</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map(r => '<tr><td>' + r.category + '</td><td>' + r.title + '</td><td>' + r.details + '</td>' +
        '<td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('operations_records', 'operations');
    } else if (key === 'communication') {
      lastRows = await (await fetch('/?api=data&table=notices')).json();
      ws.innerHTML = '<div class="panel"><h3>Notices &amp; Announcements</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<input name="title" placeholder="Notice Title" required />' +
          '<select name="audience"><option>All Students &amp; Parents</option><option>Teachers &amp; Staff</option></select>' +
          '<select name="channel"><option>WhatsApp &amp; SMS</option><option>Email</option><option>Portal Notice</option></select>' +
          '<input name="message" placeholder="Message" required />' +
          '<button class="btn" type="submit">Send Notice</button>' +
        '</form>' +
        '<table><thead><tr><th>Title</th><th>Audience</th><th>Channel</th><th>Message</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map(r => '<tr><td>' + r.title + '</td><td>' + r.audience + '</td><td>' + r.channel + '</td><td>' + r.message + '</td>' +
        '<td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('notices', 'communication');
    } else if (key === 'settings') {
      const logs = await (await fetch('/?api=data&table=audit_logs')).json();
      ws.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px">' +
        '<div class="panel"><h3>Custom School Branding &amp; Info</h3>' +
          '<form class="grid-form" id="brandingForm" style="grid-template-columns:1fr">' +
            '<label style="font-weight:700;font-size:12.5px;color:#475569">School Logo (File Upload)</label>' +
            '<div style="display:flex;align-items:center;gap:12px">' +
              '<input type="file" id="logoFileInput" accept="image/*" style="flex:1" />' +
              (schoolBranding.school_logo ? '<img id="logoPreview" src="' + schoolBranding.school_logo + '" style="height:55px;width:55px;border-radius:6px;object-fit:cover;border:1px solid #cbd5e1" />' : '<div style="height:55px;width:55px;background:#f1f5f9;border:1px dashed #cbd5e1;border-radius:6px"></div>') +
            '</div>' +
            '<label style="font-weight:700;font-size:12.5px;color:#475569;margin-top:10px">School / Institute Name</label>' +
            '<input name="school_name" value="' + schoolBranding.school_name + '" required />' +
            '<label style="font-weight:700;font-size:12.5px;color:#475569">Address</label>' +
            '<input name="school_address" value="' + schoolBranding.school_address + '" required />' +
            '<label style="font-weight:700;font-size:12.5px;color:#475569">Mobile / WhatsApp Number</label>' +
            '<input name="school_phone" value="' + schoolBranding.school_phone + '" required />' +
            '<label style="font-weight:700;font-size:12.5px;color:#475569">Slogan / Footer Text</label>' +
            '<input name="school_slogan" value="' + schoolBranding.school_slogan + '" required />' +
            '<button class="btn" type="submit" style="margin-top:14px">Save Branding Details</button>' +
          '</form>' +
        '</div>' +
        '<div class="panel"><h3>System Audit Logs</h3>' +
          '<table><thead><tr><th>Actor</th><th>Action</th><th>Module</th><th>Date</th></tr></thead>' +
          '<tbody>' + logs.slice(0, 15).map(l => '<tr><td>' + l.actor + '</td><td>' + l.action + '</td><td>' + l.module_key + '</td><td>' + formatDateDDMMYYYY(l.created_at) + '</td></tr>').join('') + '</tbody></table>' +
        '</div>' +
      '</div>';

      const bf = document.getElementById('brandingForm');
      if (bf) {
        bf.onsubmit = async (e) => {
          e.preventDefault();
          const btn = bf.querySelector('button[type="submit"]');
          btn.innerText = 'Saving...';
          const fileInput = document.getElementById('logoFileInput');
          let b64Logo = schoolBranding.school_logo;
          if (fileInput && fileInput.files.length) {
            b64Logo = await new Promise((res) => {
              const reader = new FileReader();
              reader.onloadend = () => res(reader.result);
              reader.readAsDataURL(fileInput.files[0]);
            });
          }
          const payload = {
            school_name: bf.school_name.value,
            school_address: bf.school_address.value,
            school_phone: bf.school_phone.value,
            school_slogan: bf.school_slogan.value,
            school_logo: b64Logo
          };
          const upRes = await fetch('/?api=update_branding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify(payload)
          });
          const out = await upRes.json();
          if (out.ok) {
            schoolBranding = payload;
            alert('Branding & dynamic settings updated successfully!');
            selectModule('settings');
          } else {
            alert('Save failed');
            btn.innerText = 'Save Branding Details';
          }
        };
      }
    }
  }

  function bindEvents(table, reloadKey) {
    const f = document.getElementById('modForm');
    if (f) {
      f.onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(f).entries());
        await fetch('/?api=data&table=' + table, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
          body: JSON.stringify(body)
        });
        selectModule(reloadKey);
      };
    }
    const dlBtn = document.getElementById('dlSampleBtn');
    if (dlBtn) dlBtn.onclick = () => downloadSampleCSV(table);

    const upBtn = document.getElementById('uploadCsvBtn');
    if (upBtn) {
      upBtn.onclick = async () => {
        const fileInput = document.getElementById('csvFile');
        if (!fileInput || !fileInput.files.length) return alert('Please select a CSV file first!');
        const text = await fileInput.files[0].text();
        const rows = parseCSV(text);
        if (!rows.length) return alert('CSV file is empty or invalid!');
        upBtn.innerText = 'Importing...';
        const res = await fetch('/?api=bulk&table=' + table, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
          body: JSON.stringify({ rows })
        });
        const out = await res.json();
        alert(out.ok ? 'Successfully imported ' + out.count + ' records!' : 'Import failed');
        selectModule(reloadKey);
      };
    }

    document.querySelectorAll('.btn-del').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Delete this record?')) return;
        const targetTable = btn.dataset.table || table;
        await fetch('/?api=data&table=' + targetTable + '&id=' + btn.dataset.id, { method: 'DELETE', headers: { 'x-user': currentUser } });
        selectModule(reloadKey);
      };
    });
    document.querySelectorAll('.btn-print').forEach(btn => {
      if (btn.dataset.idx !== undefined && !btn.classList.contains('tpl-btn')) {
        btn.onclick = () => printA4Document(btn.dataset.title, Number(btn.dataset.idx));
      }
    });
    document.querySelectorAll('.btn-id').forEach(btn => {
      if (!btn.classList.contains('tpl-btn')) {
        btn.onclick = () => printIDCard(btn.dataset.type, Number(btn.dataset.idx));
      }
    });
  }

  function printA4Document(title, idx) {
    const data = lastRows[idx] || {};
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=850,height=900');
    const rows = Object.entries(data).filter(([k]) => k !== 'id').map(([k, v]) =>
      '<tr><td style="padding:11px 14px;border:1px solid #cbd5e1;background:#f8fafc;width:38%;text-transform:uppercase;font-size:13px"><strong>' + k.replace(/_/g, ' ') + '</strong></td>' +
      '<td style="padding:11px 14px;border:1px solid #cbd5e1;font-size:14px">' + v + '</td></tr>'
    ).join('');

    const brandingHeader = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:64px;width:64px;object-fit:contain;border-radius:8px" />'
      : '<div class="emblem">TLZ</div>';

    w.document.write('<!DOCTYPE html><html><head><title>' + title + '</title>' +
      '<style>@page{size:A4;margin:18mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}' +
      '.header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #1e3a8a;padding-bottom:14px;margin-bottom:20px}' +
      '.emblem{width:64px;height:64px;background:#1e3a8a;color:#fbbf24;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;border:2px solid #fbbf24}' +
      '.title-box h1{margin:0;color:#1e3a8a;font-size:20px}.title-box p{margin:4px 0 0;color:#475569;font-size:13px}' +
      '.doc-badge{background:#1e3a8a;color:#fff;padding:8px 16px;border-radius:6px;font-weight:700;display:inline-block;margin-bottom:18px;font-size:14px}' +
      'table{width:100%;border-collapse:collapse} .sign{margin-top:80px;display:flex;justify-content:space-between;font-size:13px}' +
      '.footer{margin-top:40px;text-align:center;font-size:12px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:12px}</style></head><body>' +
      '<div class="header"><div style="display:flex;align-items:center;gap:16px">' + brandingHeader +
      '<div class="title-box"><h1>' + schoolBranding.school_name + '</h1><p>' + schoolBranding.school_address + ' | ' + schoolBranding.school_phone + '</p></div></div>' +
      '<div style="text-align:right;font-size:13px"><strong>Issue Date:</strong><br>' + today + '</div></div>' +
      '<div class="doc-badge">' + title + '</div>' +
      '<table>' + rows + '</table>' +
      '<div class="sign"><div>_______________________<br>Accounts / Exam Controller</div><div>_______________________<br>Principal Signature &amp; Stamp</div></div>' +
      '<div class="footer"><strong>"' + schoolBranding.school_slogan + '"</strong> &mdash; Computer Generated Official Document</div>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function printIDCard(type, idx) {
    const data = lastRows[idx] || {};
    const w = window.open('', '_blank', 'width=520,height=650');
    const isStudent = type === 'STUDENT';
    const title = isStudent ? 'STUDENT IDENTITY CARD' : 'STAFF IDENTITY CARD';
    const code = isStudent ? (data.admission_no || 'ADM-001') : (data.emp_code || 'EMP-01');
    const sub1 = isStudent ? ('Class: ' + (data.class_name || '')) : ('Designation: ' + (data.designation || ''));
    const sub2 = isStudent ? ('Guardian: ' + (data.guardian_name || '')) : ('Department: ' + (data.department || ''));
    const sub3 = isStudent ? ('Phone: ' + (data.phone || '')) : ('Session: 2026-2027');

    const cardLogo = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:36px;width:36px;object-fit:contain;border-radius:4px;margin-bottom:4px" />'
      : '';

    w.document.write('<!DOCTYPE html><html><head><title>' + title + '</title>' +
      '<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:90vh;background:#f1f5f9;margin:0}' +
      '.id-card{width:330px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 12px 28px rgba(0,0,0,0.18);border:2px solid #1e3a8a;text-align:center}' +
      '.top{background:#1e3a8a;color:#fff;padding:16px 12px;border-bottom:4px solid #fbbf24}' +
      '.top h2{margin:0;font-size:14.5px;color:#fbbf24;letter-spacing:0.4px}.top p{margin:3px 0 0;font-size:11px;opacity:0.9}' +
      '.badge{background:#dbeafe;color:#1e3a8a;font-weight:800;font-size:11px;padding:4px 12px;border-radius:999px;display:inline-block;margin:12px 0 6px}' +
      '.avatar{width:84px;height:84px;background:#e2e8f0;border:3px solid #1e3a8a;border-radius:50%;margin:6px auto 12px;display:flex;align-items:center;justify-content:center;font-weight:800;color:#475569;font-size:12px}' +
      '.name{font-size:19px;font-weight:800;color:#0f172a;margin:0 0 4px}.code{font-size:13px;font-weight:700;color:#2563eb;margin:0 0 12px}' +
      '.details{background:#f8fafc;padding:12px 16px;text-align:left;font-size:12.5px;border-top:1px solid #e2e8f0;line-height:1.7}' +
      '.foot{background:#0f172a;color:#fff;padding:9px;font-size:10.5px}</style></head><body>' +
      '<div class="id-card"><div class="top">' + cardLogo + '<h2>' + schoolBranding.school_name + '</h2><p>' + schoolBranding.school_address + '</p></div>' +
      '<div class="badge">' + title + '</div>' +
      '<div class="avatar">PHOTO</div>' +
      '<div class="name">' + (data.full_name || 'Name') + '</div>' +
      '<div class="code">' + code + '</div>' +
      '<div class="details"><div><strong>' + sub1 + '</strong></div><div>' + sub2 + '</div><div>' + sub3 + '</div></div>' +
      '<div class="foot">Principal: Mr. Muhammad Amin | Valid Session 2026-2027</div></div>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }
`).toString('base64');

app.get('/app.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(CLIENT_JS, 'base64').toString('utf8'));
});

app.get('/', (req, res) => {
  const sidebarButtons = SYSTEM_CATALOG.map((m, i) =>
    `<button type="button" class="${i === 0 ? 'active' : ''}" data-key="${m.key}">${m.name}</button>`
  ).join('');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone System of Education — Complete 10-Module ERP</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; }
    #loginScreen { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #0f172a, #1e3a8a); padding: 20px; }
    .login-box { background: #fff; padding: 34px; border-radius: 16px; width: 100%; max-width: 420px; box-shadow: 0 20px 45px rgba(0,0,0,0.35); }
    .login-box h1 { margin: 0 0 6px; font-size: 21px; color: #1e3a8a; }
    .login-box p { margin: 0 0 20px; color: #475569; font-size: 13.5px; }
    .field { margin-bottom: 14px; }
    .field label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 5px; }
    .field input, .field select { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    .btn { background: #1e3a8a; color: #fff; border: none; padding: 11px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; }
    .btn:hover { background: #1d4ed8; }
    .btn-outline { background: #fff; color: #1e3a8a; border: 1px solid #1e3a8a; padding: 7px 12px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 13px; }
    .bulk-bar { background: #eff6ff; border: 1px solid #bfdbfe; padding: 12px 16px; border-radius: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 13.5px; }
    #appShell { display: none; min-height: 100vh; }
    aside { width: 280px; background: #0f172a; color: #fff; padding: 16px; display: flex; flex-direction: column; flex-shrink: 0; }
    .brand { border-bottom: 1px solid #1e293b; padding-bottom: 14px; margin-bottom: 14px; }
    .brand h2 { margin: 0; font-size: 15.5px; color: #fbbf24; }
    .brand small { color: #94a3b8; font-size: 11.5px; display: block; margin-top: 3px; }
    .nav { flex: 1; overflow-y: auto; }
    .nav button { width: 100%; text-align: left; background: transparent; color: #cbd5e1; border: none; padding: 9px 11px; border-radius: 8px; cursor: pointer; font-size: 13px; margin-bottom: 4px; }
    .nav button:hover, .nav button.active { background: #1e3a8a; color: #fff; font-weight: 600; }
    main { flex: 1; padding: 22px; overflow-y: auto; }
    .topbar { background: #fff; padding: 14px 20px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
    .pill-wrap { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .pill { background: #e0e7ff; color: #1e3a8a; padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 14px; margin-bottom: 20px; }
    .stat { background: #fff; padding: 16px; border-radius: 12px; border-left: 4px solid #1e3a8a; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .stat h4 { margin: 0 0 6px; font-size: 12px; color: #64748b; text-transform: uppercase; }
    .stat p { margin: 0; font-size: 22px; font-weight: 800; color: #0f172a; }
    .panel { background: #fff; padding: 20px; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); margin-bottom: 18px; }
    .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; margin-bottom: 18px; align-items: end; }
    input, select { padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13.5px; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #f8fafc; color: #475569; font-weight: 700; }
    .btn-del { background: #fee2e2; color: #b91c1c; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; }
    .btn-print { background: #059669; color: #fff; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; margin-right: 6px; }
    .btn-id { background: #2563eb; color: #fff; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; margin-right: 6px; }
    @media (max-width: 820px) { #appShell { flex-direction: column; } aside { width: 100%; } }
  </style>
</head>
<body>
  <div id="loginScreen">
    <div class="login-box">
      <h1>The Learning Zone System of Education</h1>
      <p>Adda 143 Murad, Hasilpur — Complete 10-Module ERP</p>
      <div class="field"><label>Role</label><select id="loginRole"><option>Principal / Admin</option><option>Teacher</option><option>Accountant</option><option>Parent / Student</option></select></div>
      <div class="field"><label>Username</label><input id="loginUser" value="admin" /></div>
      <div class="field"><label>Password</label><input id="loginPass" type="password" value="1234" /></div>
      <button type="button" class="btn" id="loginBtn" style="width:100%">Sign In to ERP</button>
      <div id="loginErr" style="font-size:13px;margin-top:10px;font-weight:600"></div>
    </div>
  </div>

  <div id="appShell">
    <aside>
      <div class="brand"><h2>THE LEARNING ZONE</h2><small>Adda 143 Murad, Hasilpur</small></div>
      <div class="nav">${sidebarButtons}</div>
      <button type="button" class="btn" id="logoutBtn" style="background:#dc2626;margin-top:10px">Logout</button>
    </aside>
    <main>
      <div class="topbar">
        <div><strong id="modTitle" style="font-size:18px;color:#1e3a8a">01. Dashboard &amp; Analytics</strong><div id="roleBadge" style="font-size:12px;color:#64748b"></div></div>
        <span id="dbBadge" class="pill">Checking Database...</span>
      </div>
      <div class="pill-wrap" id="subPills"></div>
      <div id="workspace"></div>
    </main>
  </div>

  <script src="/app.js"></script>
</body>
</html>`);
});

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => console.log('TLZ School ERP running on port ' + PORT));
}

module.exports = app;

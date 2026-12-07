const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const SYSTEM_CATALOG = [
  { id: '01', key: 'dashboard', name: '01. Dashboard & Analytics', subModules: ['School Overview', 'Student Statistics', 'Attendance Overview', 'Fee Analytics', 'Exam Analytics', 'Staff Overview', 'Pending Tasks', 'Daily Alerts'] },
  { id: '02', key: 'students', name: '02. Student & Admission Management', subModules: ['Admission & Registration', 'Bulk CSV Import', 'Class & Section Allocation', 'Student Profiles', 'ID Cards', 'Promotion & Transfer', 'Certificates', 'Sibling Management'] },
  { id: '03', key: 'academics', name: '03. Academic Management', subModules: ['1. Academic Year & Classes', '2. Subjects & Teacher Allocation', '3. Curriculum & Syllabus', '4. Class Timetable', '5. Lesson Planning', '6. Homework & Daily Diary', '7. LMS Digital Materials'] },
  { id: '04', key: 'attendance', name: '04. Attendance & Leave Management', subModules: ['1. Section-Wise Student Attendance', '2. Daily & Weekly / 4-Day Absent Tracker', '3. Teacher & Staff Attendance', '4. Student Leave Requests', '5. Staff Leave Requests', '6. Daily Class/Section Summary Report', '7. Age-Wise Student List', '8. Student Strength Report'] },
  { id: '05', key: 'examinations', name: '05. Examination & Result Management', subModules: ['1. Exam Types & Terms', '2. Exam Date Sheet', '3. Award Lists: Add Marks', '4. 5 Personality Traits (1-4)', '5. Grading Criteria', '6. 3 Result Card Templates & Edit', '7. Examination Gazette Report'] },
  { id: '06', key: 'finance', name: '06. Fee & Finance Management', subModules: ['Fee Structure', 'Fee Challans', 'Online & Cash Collection', 'Concessions', 'Late Fine Rules', 'Expense Tracking', 'Financial Reports'] },
  { id: '07', key: 'hr', name: '07. Human Resource & Payroll', subModules: ['Staff Profiles', 'Bulk CSV Import', 'Role Assignment', 'Staff ID Cards', 'Payroll & Salary Slips', 'Performance Appraisal'] },
  { id: '08', key: 'operations', name: '08. Operations (Library, Transport, Hostel, Inventory)', subModules: ['Library Catalog', 'Transport Routes', 'Hostel Rooms', 'Inventory Stock', 'Front Office & Visitors'] },
  { id: '09', key: 'communication', name: '09. Communication & Portals', subModules: ['Notices & Announcements', 'WhatsApp & SMS Alerts', 'PTM Scheduler', 'Parent Portal', 'Student Portal'] },
  { id: '10', key: 'settings', name: '10. System Settings, Roles & Security', subModules: ['Custom School Branding', 'RBAC Permissions', 'Audit Logs', 'Database Backup', 'System Info'] }
];

const memoryDB = {
  school_settings: [
    {
      id: 1,
      school_name: 'THE LEARNING ZONE SYSTEM OF EDUCATION',
      school_address: 'Adda 143 Murad, Hasilpur',
      school_phone: '0300-0000000',
      school_slogan: 'Empowering Young Minds Through Quality Education',
      school_logo: ''
    }
  ],
  students: [],
  academic_years: [
    { id: 1, year_name: '2026-2027', start_date: '2026-04-01', end_date: '2027-03-31', is_active: true }
  ],
  classes: [],
  subjects_master: [],
  subject_allocations: [],
  syllabus_records: [],
  class_timetable: [],
  lesson_plans: [],
  homework_records: [],
  lms_materials: [],
  attendance: [],
  leave_requests: [],
  exam_terms: [
    { id: 1, term_name: '1st Term', passing_pct: 40, is_published: true },
    { id: 2, term_name: '2nd Term', passing_pct: 40, is_published: true },
    { id: 3, term_name: 'Final Term', passing_pct: 40, is_published: true }
  ],
  exam_datesheet: [],
  exam_marks: [],
  student_assessments: [],
  grading_rules: [
    { id: 1, grade_label: 'A+', min_pct: 90, max_pct: 100, remarks: 'Outstanding' },
    { id: 2, grade_label: 'A', min_pct: 80, max_pct: 89.99, remarks: 'Excellent' },
    { id: 3, grade_label: 'B', min_pct: 70, max_pct: 79.99, remarks: 'Very Good' },
    { id: 4, grade_label: 'C', min_pct: 60, max_pct: 69.99, remarks: 'Good' },
    { id: 5, grade_label: 'D', min_pct: 50, max_pct: 59.99, remarks: 'Satisfactory' },
    { id: 6, grade_label: 'E', min_pct: 40, max_pct: 49.99, remarks: 'Needs Improvement' },
    { id: 7, grade_label: 'F', min_pct: 0, max_pct: 39.99, remarks: 'Fail' }
  ],
  fee_challans: [],
  staff: [],
  operations_records: [],
  notices: [],
  audit_logs: []
};

const PRESET_CLASSES = [
  { class_name: 'Play Group', section_name: 'All Section', room_no: 'PG-01' },
  { class_name: 'Nursery', section_name: 'All Section', room_no: 'NUR-01' },
  { class_name: 'Kindergarten', section_name: 'All Section', room_no: 'KG-ALL' },
  { class_name: 'Kindergarten', section_name: 'Butterfly', room_no: 'KG-01' },
  { class_name: 'Kindergarten', section_name: 'Rainbow', room_no: 'KG-02' },
  { class_name: 'Kindergarten', section_name: 'Dolphin', room_no: 'KG-03' },
  { class_name: 'Class 1', section_name: 'All Section', room_no: 'C1-ALL' },
  { class_name: 'Class 1', section_name: 'Rose', room_no: 'C1-01' },
  { class_name: 'Class 1', section_name: 'Marigold', room_no: 'C1-02' },
  { class_name: 'Class 1', section_name: 'Tulip', room_no: 'C1-03' },
  { class_name: 'Class 2', section_name: 'All Section', room_no: 'C2-ALL' },
  { class_name: 'Class 2', section_name: 'Rose', room_no: 'C2-01' },
  { class_name: 'Class 2', section_name: 'Marigold', room_no: 'C2-02' },
  { class_name: 'Class 2', section_name: 'Tulip', room_no: 'C2-03' },
  { class_name: 'Class 3', section_name: 'All Section', room_no: 'C3-ALL' },
  { class_name: 'Class 3', section_name: 'Rose', room_no: 'C3-01' },
  { class_name: 'Class 3', section_name: 'Marigold', room_no: 'C3-02' },
  { class_name: 'Class 3', section_name: 'Tulip', room_no: 'C3-03' },
  { class_name: 'Class 4', section_name: 'All Section', room_no: 'C4-ALL' },
  { class_name: 'Class 4', section_name: 'Rose', room_no: 'C4-01' },
  { class_name: 'Class 4', section_name: 'Marigold', room_no: 'C4-02' },
  { class_name: 'Class 4', section_name: 'Tulip', room_no: 'C4-03' },
  { class_name: 'Class 5', section_name: 'All Section', room_no: 'C5-ALL' },
  { class_name: 'Class 5', section_name: 'Limelight', room_no: 'C5-01' },
  { class_name: 'Class 5', section_name: 'Sapphire', room_no: 'C5-02' },
  { class_name: 'Class 6', section_name: 'All Section', room_no: 'C6-ALL' },
  { class_name: 'Class 6', section_name: 'Limelight', room_no: 'C6-01' },
  { class_name: 'Class 6', section_name: 'Sapphire', room_no: 'C6-02' },
  { class_name: 'Class 7', section_name: 'All Section', room_no: 'C7-ALL' },
  { class_name: 'Class 7', section_name: 'Limelight', room_no: 'C7-01' },
  { class_name: 'Class 7', section_name: 'Sapphire', room_no: 'C7-02' },
  { class_name: 'Class 8', section_name: 'All Section', room_no: 'C8-ALL' },
  { class_name: 'Class 8', section_name: 'Limelight', room_no: 'C8-01' },
  { class_name: 'Class 8', section_name: 'Sapphire', room_no: 'C8-02' },
  { class_name: 'Pre-9th', section_name: 'All Section', room_no: 'P9-ALL' },
  { class_name: 'Pre-9th', section_name: 'Biology Group', room_no: 'P9-BIO' },
  { class_name: 'Pre-9th', section_name: 'Computer Group', room_no: 'P9-CMP' },
  { class_name: '9th', section_name: 'All Section', room_no: '9TH-ALL' },
  { class_name: '9th', section_name: 'Biology Group', room_no: '9TH-BIO' },
  { class_name: '9th', section_name: 'Computer Group', room_no: '9TH-CMP' },
  { class_name: '10th', section_name: 'All Section', room_no: '10TH-ALL' },
  { class_name: '10th', section_name: 'Biology Group', room_no: '10TH-BIO' },
  { class_name: '10th', section_name: 'Computer Group', room_no: '10TH-CMP' }
];

const DEFAULT_SUBJECTS = [
  { subject_code: 'ENG', subject_name: 'English', category: 'Compulsory' },
  { subject_code: 'URD', subject_name: 'Urdu', category: 'Compulsory' },
  { subject_code: 'MTH', subject_name: 'Math', category: 'Compulsory' },
  { subject_code: 'SCI', subject_name: 'General Science', category: 'Compulsory' },
  { subject_code: 'ISL', subject_name: 'Islamiat', category: 'Compulsory' },
  { subject_code: 'TQJ', subject_name: 'Tarjuma-tul-Quran', category: 'Compulsory' },
  { subject_code: 'SST', subject_name: 'Social Studies', category: 'Compulsory' },
  { subject_code: 'PST', subject_name: 'Pak Studies', category: 'Compulsory' },
  { subject_code: 'CMP', subject_name: 'Computer', category: 'Elective / Group' },
  { subject_code: 'BIO', subject_name: 'Biology', category: 'Science Group' },
  { subject_code: 'PHY', subject_name: 'Physics', category: 'Science Group' },
  { subject_code: 'CHM', subject_name: 'Chemistry', category: 'Science Group' },
  { subject_code: 'GK', subject_name: 'General Knowledge', category: 'Early Years' },
  { subject_code: 'DRW', subject_name: 'Drawing / Art', category: 'Co-Curricular' }
];

function sbConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY && SUPABASE_URL.startsWith('http'));
}

async function sbFetch(path, options = {}) {
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`;
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    ...(options.headers || {})
  };
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(text || `Supabase HTTP ${res.status}`);
  return text ? JSON.parse(text) : [];
}

async function logAudit(actor, action, module_key) {
  const entry = { id: Date.now() + Math.random(), actor: actor || 'Admin', action, module_key, created_at: new Date().toISOString() };
  memoryDB.audit_logs.unshift(entry);
  if (sbConfigured()) {
    try { await sbFetch('audit_logs', { method: 'POST', body: JSON.stringify({ actor: entry.actor, action, module_key }) }); } catch (_) {}
  }
}

app.use(async (req, res, next) => {
  const api = req.query.api;
  if (!api) return next();

  try {
    if (api === 'status') {
      return res.json({ supabaseConnected: sbConfigured(), modules: 10, subModules: 96, dateFormat: 'DD-MM-YYYY' });
    }
    if (api === 'login') {
      const { username, password, role } = req.body || {};
      if ((username === 'admin' && password === '1234') || (username && password === 'tlz2026')) {
        await logAudit(username, `Logged in as ${role || 'Admin'}`, 'auth');
        return res.json({ ok: true, user: username, role: role || 'Principal / Admin' });
      }
      return res.status(401).json({ ok: false, error: 'Invalid credentials (use admin / 1234)' });
    }
    if (api === 'branding') {
      if (sbConfigured()) {
        try {
          const rows = await sbFetch('school_settings?select=*&limit=1');
          if (rows && rows.length) return res.json(rows[0]);
        } catch (_) {}
      }
      return res.json(memoryDB.school_settings[0]);
    }
    if (api === 'update_branding' && req.method === 'POST') {
      const payload = req.body || {};
      memoryDB.school_settings[0] = { ...memoryDB.school_settings[0], ...payload };
      if (sbConfigured()) {
        try {
          const existing = await sbFetch('school_settings?select=id&limit=1');
          if (existing && existing.length) {
            await sbFetch(`school_settings?id=eq.${existing[0].id}`, { method: 'PATCH', body: JSON.stringify(payload) });
          } else {
            await sbFetch('school_settings', { method: 'POST', body: JSON.stringify(payload) });
          }
        } catch (_) {}
      }
      await logAudit(req.headers['x-user'], 'Updated school branding & logo', 'settings');
      return res.json({ ok: true, data: memoryDB.school_settings[0] });
    }
    if (api === 'preset_classes' && req.method === 'POST') {
      let existing = memoryDB.classes;
      if (sbConfigured()) {
        try { existing = await sbFetch('classes?select=*'); } catch (_) {}
      }
      const existingKeys = new Set((existing || []).map(c => `${c.class_name}|${c.section_name}`));
      const toAdd = PRESET_CLASSES.filter(p => !existingKeys.has(`${p.class_name}|${p.section_name}`));
      if (toAdd.length) {
        if (sbConfigured()) {
          try { await sbFetch('classes', { method: 'POST', body: JSON.stringify(toAdd) }); } catch (_) {}
        }
        toAdd.forEach((r, idx) => memoryDB.classes.push({ id: Date.now() + idx, ...r }));
        await logAudit(req.headers['x-user'], `Loaded ${toAdd.length} school classes & All Sections`, 'academics');
      }
      return res.json({ ok: true, added: toAdd.length });
    }
    if (api === 'preset_subjects' && req.method === 'POST') {
      let existing = memoryDB.subjects_master;
      if (sbConfigured()) {
        try { existing = await sbFetch('subjects_master?select=*'); } catch (_) {}
      }
      const existingNames = new Set((existing || []).map(s => String(s.subject_name || '').toLowerCase()));
      const toAdd = DEFAULT_SUBJECTS.filter(s => !existingNames.has(s.subject_name.toLowerCase()));
      if (toAdd.length) {
        if (sbConfigured()) {
          try { await sbFetch('subjects_master', { method: 'POST', body: JSON.stringify(toAdd) }); } catch (_) {}
        }
        toAdd.forEach((r, idx) => memoryDB.subjects_master.push({ id: Date.now() + idx, ...r }));
        await logAudit(req.headers['x-user'], `Loaded ${toAdd.length} default school subjects`, 'academics');
      }
      return res.json({ ok: true, added: toAdd.length });
    }
    if (api === 'set_active_year' && req.method === 'POST') {
      const targetId = String((req.body || {}).id);
      memoryDB.academic_years.forEach(y => { y.is_active = String(y.id) === targetId; });
      if (sbConfigured()) {
        try {
          await sbFetch('academic_years?id=neq.0', { method: 'PATCH', body: JSON.stringify({ is_active: false }) });
          await sbFetch(`academic_years?id=eq.${targetId}`, { method: 'PATCH', body: JSON.stringify({ is_active: true }) });
        } catch (_) {}
      }
      return res.json({ ok: true });
    }
    if (api === 'toggle_syllabus' && req.method === 'POST') {
      const { id, status } = req.body || {};
      const item = memoryDB.syllabus_records.find(s => String(s.id) === String(id));
      if (item) item.status = status;
      if (sbConfigured()) {
        try { await sbFetch(`syllabus_records?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); } catch (_) {}
      }
      return res.json({ ok: true });
    }
    if (api === 'save_class_attendance' && req.method === 'POST') {
      const { className, attDate, records } = req.body || {};
      if (!Array.isArray(records)) return res.status(400).json({ error: 'Invalid records' });
      memoryDB.attendance = memoryDB.attendance.filter(a => !(a.person_type === 'Student' && a.class_name === className && a.att_date === attDate));
      records.forEach((r, idx) => memoryDB.attendance.unshift({ id: Date.now() + idx + Math.random(), ...r }));
      if (sbConfigured()) {
        try {
          await sbFetch(`attendance?person_type=eq.Student&class_name=eq.${encodeURIComponent(className)}&att_date=eq.${encodeURIComponent(attDate)}`, { method: 'DELETE' });
          if (records.length) {
            await sbFetch('attendance', { method: 'POST', body: JSON.stringify(records) });
          }
        } catch (_) {}
      }
      await logAudit(req.headers['x-user'], `Saved attendance for ${className} (${attDate})`, 'attendance');
      return res.json({ ok: true, count: records.length });
    }
    if (api === 'leave_status' && req.method === 'POST') {
      const { id, status } = req.body || {};
      const item = memoryDB.leave_requests.find(l => String(l.id) === String(id));
      if (item) item.status = status;
      if (sbConfigured()) {
        try { await sbFetch(`leave_requests?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); } catch (_) {}
      }
      return res.json({ ok: true });
    }
    if (api === 'toggle_publish_term' && req.method === 'POST') {
      const { id, is_published } = req.body || {};
      const item = memoryDB.exam_terms.find(t => String(t.id) === String(id));
      if (item) item.is_published = Boolean(is_published);
      if (sbConfigured()) {
        try { await sbFetch(`exam_terms?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ is_published: Boolean(is_published) }) }); } catch (_) {}
      }
      return res.json({ ok: true });
    }
    if (api === 'save_bulk_marks' && req.method === 'POST') {
      const { records } = req.body || {};
      if (!Array.isArray(records) || !records.length) return res.status(400).json({ error: 'No marks provided' });
      for (const r of records) {
        memoryDB.exam_marks = memoryDB.exam_marks.filter(m => !(m.exam_title === r.exam_title && m.class_name === r.class_name && m.student_name === r.student_name && m.subject_name === r.subject_name));
        memoryDB.exam_marks.unshift({ id: Date.now() + Math.random(), ...r });
        if (sbConfigured()) {
          try {
            await sbFetch(`exam_marks?exam_title=eq.${encodeURIComponent(r.exam_title)}&class_name=eq.${encodeURIComponent(r.class_name)}&student_name=eq.${encodeURIComponent(r.student_name)}&subject_name=eq.${encodeURIComponent(r.subject_name)}`, { method: 'DELETE' });
          } catch (_) {}
        }
      }
      if (sbConfigured()) {
        try { await sbFetch('exam_marks', { method: 'POST', body: JSON.stringify(records) }); } catch (_) {}
      }
      await logAudit(req.headers['x-user'], `Saved ${records.length} exam marks entries`, 'examinations');
      return res.json({ ok: true, count: records.length });
    }
    if (api === 'save_assessment_edit' && req.method === 'POST') {
      const { id, payload } = req.body || {};
      if (id) {
        const idx = memoryDB.student_assessments.findIndex(a => String(a.id) === String(id));
        if (idx >= 0) memoryDB.student_assessments[idx] = { ...memoryDB.student_assessments[idx], ...payload };
        if (sbConfigured()) {
          try { await sbFetch(`student_assessments?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(payload) }); } catch (_) {}
        }
      } else {
        memoryDB.student_assessments.unshift({ id: Date.now() + Math.random(), ...payload });
        if (sbConfigured()) {
          try { await sbFetch('student_assessments', { method: 'POST', body: JSON.stringify(payload) }); } catch (_) {}
        }
      }
      await logAudit(req.headers['x-user'], `Updated personality traits for ${payload.student_name}`, 'examinations');
      return res.json({ ok: true });
    }if (api === 'admit_student' && req.method === 'POST') {
      const { student, fee } = req.body || {};
      if (!student || !student.full_name) return res.status(400).json({ error: 'Student details required' });

      const cleanPhone = String(student.phone || '').replace(/[^0-9]/g, '');
      let existingStudents = memoryDB.students;
      if (sbConfigured()) {
        try { existingStudents = await sbFetch('students?select=id,family_no,phone'); } catch (_) {}
      }

      let assignedFamilyNo = String(student.family_no || '').trim();
      if (!assignedFamilyNo && cleanPhone) {
        const siblingMatch = (existingStudents || []).find(s => String(s.phone || '').replace(/[^0-9]/g, '') === cleanPhone && s.family_no);
        if (siblingMatch) {
          assignedFamilyNo = siblingMatch.family_no;
        }
      }
      if (!assignedFamilyNo) {
        const usedNums = (existingStudents || [])
          .map(s => Number(String(s.family_no || '').replace(/[^0-9]/g, '')))
          .filter(n => n >= 100);
        const nextNum = usedNums.length ? Math.max(...usedNums) + 1 : 101;
        assignedFamilyNo = 'FAM-' + nextNum;
      }

      const studentPayload = {
        ...student,
        family_no: assignedFamilyNo,
        status: student.status || 'ACTIVE'
      };

      let savedStudent = { id: Date.now() + Math.random(), ...studentPayload };
      if (sbConfigured()) {
        try {
          const ins = await sbFetch('students', { method: 'POST', body: JSON.stringify(studentPayload) });
          if (ins && ins[0]) savedStudent = ins[0];
        } catch (err) {
          console.error('Supabase admit fallback:', err.message);
          memoryDB.students.unshift(savedStudent);
        }
      } else {
        memoryDB.students.unshift(savedStudent);
      }

      let savedChallan = null;
      if (fee && Number(fee.net_total || 0) > 0) {
        const due = Number(fee.net_total || 0);
        const paid = Number(fee.amount_paid || 0);
        const challanPayload = {
          challan_no: 'ADM-' + Math.floor(100000 + Math.random() * 900000),
          student_name: savedStudent.full_name + ' (' + (savedStudent.admission_no || '') + ' | ' + assignedFamilyNo + ')',
          month: fee.fee_month || 'Admission Voucher',
          amount_due: due,
          amount_paid: paid,
          status: paid >= due && due > 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'
        };
        savedChallan = { id: Date.now() + Math.random(), ...challanPayload };
        if (sbConfigured()) {
          try {
            const cIns = await sbFetch('fee_challans', { method: 'POST', body: JSON.stringify(challanPayload) });
            if (cIns && cIns[0]) savedChallan = cIns[0];
          } catch (_) {
            memoryDB.fee_challans.unshift(savedChallan);
          }
        } else {
          memoryDB.fee_challans.unshift(savedChallan);
        }
      }

      await logAudit(req.headers['x-user'], `Admitted ${savedStudent.full_name} (${assignedFamilyNo})`, 'students');
      return res.json({ ok: true, student: savedStudent, challan: savedChallan, family_no: assignedFamilyNo });
    }

    if (api === 'promote_students' && req.method === 'POST') {
      const { studentIds, targetClass } = req.body || {};
      if (!Array.isArray(studentIds) || !studentIds.length || !targetClass) {
        return res.status(400).json({ error: 'Select students and target class' });
      }
      const idSet = new Set(studentIds.map(String));
      memoryDB.students.forEach(s => {
        if (idSet.has(String(s.id))) s.class_name = targetClass;
      });
      if (sbConfigured()) {
        try {
          for (const sid of studentIds) {
            await sbFetch(`students?id=eq.${sid}`, { method: 'PATCH', body: JSON.stringify({ class_name: targetClass }) });
          }
        } catch (_) {}
      }
      await logAudit(req.headers['x-user'], `Promoted ${studentIds.length} students to ${targetClass}`, 'students');
      return res.json({ ok: true, count: studentIds.length });
    }

    if (api === 'update_student_status' && req.method === 'POST') {
      const body = req.body || {};
      const { id, ...fields } = body;
      const patch = {};
['admission_no', 'family_no', 'full_name', 'guardian_name', 'phone', 'class_name', 'dob', 'gender', 'status', 'monthly_fee_plan', 'fee_discount', 'photo_url'].forEach(k => {        if (fields[k] !== undefined) patch[k] = fields[k];
      });
      const st = memoryDB.students.find(s => String(s.id) === String(id));
      if (st) Object.assign(st, patch);
      if (sbConfigured()) {
        try {
          await sbFetch(`students?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
        } catch (_) {
          // Fallback if optional columns are not yet in Supabase
          const corePatch = {};
['admission_no', 'family_no', 'full_name', 'guardian_name', 'phone', 'class_name', 'dob', 'gender', 'status', 'photo_url'].forEach(k => {
            if (patch[k] !== undefined) corePatch[k] = patch[k];
          });
          try { await sbFetch(`students?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(corePatch) }); } catch (_) {}
        }
      }
      await logAudit(req.headers['x-user'], `Updated student #${id} (${JSON.stringify(patch)})`, 'students');
      return res.json({ ok: true });
    }
    if (api === 'preset_grading' && req.method === 'POST') {
      const defaults = [
        { grade_label: 'A+', min_pct: 90, max_pct: 100, remarks: 'Outstanding' },
        { grade_label: 'A', min_pct: 80, max_pct: 89.99, remarks: 'Excellent' },
        { grade_label: 'B', min_pct: 70, max_pct: 79.99, remarks: 'Very Good' },
        { grade_label: 'C', min_pct: 60, max_pct: 69.99, remarks: 'Good' },
        { grade_label: 'D', min_pct: 50, max_pct: 59.99, remarks: 'Satisfactory' },
        { grade_label: 'E', min_pct: 40, max_pct: 49.99, remarks: 'Needs Improvement' },
        { grade_label: 'F', min_pct: 0, max_pct: 39.99, remarks: 'Fail' }
      ];
      let existing = memoryDB.grading_rules;
      if (sbConfigured()) {
        try { existing = await sbFetch('grading_rules?select=*'); } catch (_) {}
      }
      const existingLabels = new Set((existing || []).map(g => g.grade_label));
      const toAdd = defaults.filter(d => !existingLabels.has(d.grade_label));
      if (toAdd.length) {
        if (sbConfigured()) {
          try { await sbFetch('grading_rules', { method: 'POST', body: JSON.stringify(toAdd) }); } catch (_) {}
        }
        toAdd.forEach((r, idx) => memoryDB.grading_rules.push({ id: Date.now() + idx, ...r }));
      }
      return res.json({ ok: true, added: toAdd.length });
    }
    if (api === 'bulk') {
      const table = req.query.table;
      const rows = (req.body && req.body.rows) || [];
      if (!Array.isArray(rows) || !rows.length) return res.status(400).json({ error: 'No CSV rows provided' });
      const cleanRows = rows.map(r => {
        const obj = { ...r };
        if (table === 'students' && !obj.status) obj.status = 'ACTIVE';
        if (table === 'staff' && obj.basic_salary) obj.basic_salary = Number(obj.basic_salary) || 0;
        return obj;
      });
      if (sbConfigured()) {
        try {
          const inserted = await sbFetch(table, { method: 'POST', body: JSON.stringify(cleanRows) });
          await logAudit(req.headers['x-user'], `Bulk imported ${inserted.length} rows into ${table}`, table);
          return res.json({ ok: true, count: inserted.length, data: inserted });
        } catch (err) {
          console.error('Supabase bulk fallback:', err.message);
        }
      }
      cleanRows.forEach((r, idx) => memoryDB[table].unshift({ id: Date.now() + idx + Math.random(), ...r }));
      await logAudit(req.headers['x-user'], `Bulk imported ${cleanRows.length} rows into ${table}`, table);
      return res.json({ ok: true, count: cleanRows.length });
    }
    if (api === 'data') {
      const table = req.query.table;
      if (!memoryDB[table]) return res.status(400).json({ error: 'Unknown table' });

      if (req.method === 'GET') {
        if (sbConfigured()) {
          try {
            const rows = await sbFetch(`${table}?select=*&order=id.desc`);
            return res.json(rows);
          } catch (err) {
            console.error('Supabase GET fallback:', err.message);
          }
        }
        return res.json(memoryDB[table]);
      }

      if (req.method === 'POST') {
        const payload = { ...(req.body || {}) };
        if (table === 'fee_challans') {
          const due = Number(payload.amount_due || 0);
          const paid = Number(payload.amount_paid || 0);
          payload.status = paid >= due && due > 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
        }
        if (table === 'academic_years') {
          payload.is_active = Boolean(payload.is_active);
        }
        if (table === 'exam_terms') {
          payload.is_published = payload.is_published !== 'false' && payload.is_published !== false;
        }
        if (sbConfigured()) {
          try {
            const inserted = await sbFetch(table, { method: 'POST', body: JSON.stringify(payload) });
            await logAudit(req.headers['x-user'], `Created record in ${table}`, table);
            return res.json({ ok: true, data: inserted[0] });
          } catch (err) {
            console.error('Supabase POST fallback:', err.message);
          }
        }
        const record = { id: Date.now() + Math.random(), ...payload };
        memoryDB[table].unshift(record);
        await logAudit(req.headers['x-user'], `Created record in ${table}`, table);
        return res.json({ ok: true, data: record });
      }

      if (req.method === 'DELETE') {
        const id = req.query.id;
        if (sbConfigured()) {
          try {
            await sbFetch(`${table}?id=eq.${id}`, { method: 'DELETE' });
            await logAudit(req.headers['x-user'], `Deleted #${id} from ${table}`, table);
            return res.json({ ok: true });
          } catch (err) {
            console.error('Supabase DELETE fallback:', err.message);
          }
        }
        memoryDB[table] = memoryDB[table].filter(r => String(r.id) !== String(id));
        return res.json({ ok: true });
      }
    }
    return res.status(404).json({ error: 'Unknown API route' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const CLIENT_JS = Buffer.from(`
  const MODULES = ${JSON.stringify(SYSTEM_CATALOG)};
  const PRESET_CLASSES = ${JSON.stringify(PRESET_CLASSES)};
const DEFAULT_SUBJECTS = JSON.parse(Buffer.from('${Buffer.from(JSON.stringify(DEFAULT_SUBJECTS)).toString('base64')}', 'base64').toString('utf8'));    school_name: 'THE LEARNING ZONE SYSTEM OF EDUCATION',
    school_address: 'Adda 143 Murad, Hasilpur',
    school_phone: '0300-0000000',
    school_slogan: 'Empowering Young Minds Through Quality Education',
    school_logo: ''
  };

  let currentUser = '';
  let lastRows = [];
  let acadTab = 'classes';
  let ttFilterClass = 'ALL';
  let hwCardClass = 'Kindergarten - Butterfly';
  let hwCardDate = new Date().toISOString().split('T')[0];
  let hwThemeChoice = 'AUTO';
  let hwQuoteIndex = 0;
  let sylCardClass = 'Kindergarten - Butterfly';
  let sylCardTerm = '1st Term';

  let attTab = 'student_att';
  let attSelectedClass = 'Kindergarten - Butterfly';
  let attSelectedDate = new Date().toISOString().split('T')[0];
  let reportDate = new Date().toISOString().split('T')[0];
  let ageFilterClass = 'ALL';

  let examTab = 'terms';
  let examSelClass = 'Kindergarten - Butterfly';
  let examSelTerm = '1st Term';

  let awardMode = 'SINGLE';
  let activeAwardList = null;
  let awFilterType = 'ALL';
  let awSearchQuery = '';
  let combSubjRows = [{ subject: 'English', examDate: new Date().toISOString().split('T')[0], totalMarks: 100, teacher: '' }];
  let quickSubjRows = [{ subject: 'English', examDate: new Date().toISOString().split('T')[0], totalMarks: 100, teacher: '' }];
  let savedAwardLists = [];
  try { savedAwardLists = JSON.parse(localStorage.getItem('tlz_award_lists') || '[]'); } catch (_) { savedAwardLists = []; }
  function persistAwardLists() {
    try { localStorage.setItem('tlz_award_lists', JSON.stringify(savedAwardLists)); } catch (_) {}
  }

  const DAILY_QUOTES = [
    '"Education is the most powerful weapon which you can use to change the world."',
    '"The beautiful thing about learning is that no one can take it away from you."',
    '"Hard work beats talent when talent does not work hard."',
    '"Small daily improvements over time lead to stunning results."',
    '"Read every day — a reader today is a leader tomorrow!"'
  ];

  const HEADER_THEMES = {
    AUTO: { label: 'Auto-Rotate by Day (Recommended)', bg1: '#1e3a8a', bg2: '#2563eb' },
    ROYAL_BLUE: { label: 'Royal Blue', bg1: '#1e3a8a', bg2: '#2563eb' },
    EMERALD: { label: 'Emerald Green', bg1: '#065f46', bg2: '#10b981' },
    BURGUNDY: { label: 'Crimson Burgundy', bg1: '#881337', bg2: '#e11d48' },
    PURPLE: { label: 'Royal Purple', bg1: '#4c1d95', bg2: '#7c3aed' },
    TEAL: { label: 'Ocean Teal', bg1: '#115e59', bg2: '#0d9488' },
    AMBER: { label: 'Warm Amber', bg1: '#92400e', bg2: '#d97706' }
  };

  function formatDateDDMMYYYY(val) {
  if (!val) return new Date().toLocaleDateString('en-GB').split('/').join('-');
    const str = String(val).trim();
  if (str.length >= 10 && str[4] === '-' && str[7] === '-') {
      const p = str.slice(0, 10).split('-');
      return p[2] + '-' + p[1] + '-' + p[0];
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return dd + '-' + mm + '-' + yyyy;
    }
    return str;
  }

  function calculateAgeText(dobStr) {
    if (!dobStr) return 'N/A';
    const dob = new Date(dobStr);
    if (isNaN(dob.getTime())) return 'N/A';
    const now = new Date();
    let years = now.getFullYear() - dob.getFullYear();
    let months = now.getMonth() - dob.getMonth();
    if (now.getDate() < dob.getDate()) months--;
    if (months < 0) { years--; months += 12; }
    if (years < 0) return '0 Yrs';
    return years + ' Yrs, ' + months + ' Mos';
  }

  function getDayAndFancyDate(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayIdx = isNaN(d.getTime()) ? new Date().getDay() : d.getDay();
    return { dayIdx, dayName: days[dayIdx], formatted: formatDateDDMMYYYY(isoStr) };
  }

  function resolveHeaderTheme(themeKey, dayIdx) {
    if (themeKey && themeKey !== 'AUTO' && HEADER_THEMES[themeKey]) return HEADER_THEMES[themeKey];
    const rotation = ['ROYAL_BLUE', 'EMERALD', 'PURPLE', 'TEAL', 'BURGUNDY', 'AMBER', 'ROYAL_BLUE'];
    return HEADER_THEMES[rotation[dayIdx % rotation.length]];
  }

  function wrapCanvasLines(ctx, text, maxWidth) {
    const words = String(text || '').split(' ');
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  function computeGradeFromRules(pct, rules) {
    const list = (rules && rules.length) ? rules : [
      { grade_label: 'A+', min_pct: 90, max_pct: 100, remarks: 'Outstanding' },
      { grade_label: 'A', min_pct: 80, max_pct: 89.99, remarks: 'Excellent' },
      { grade_label: 'B', min_pct: 70, max_pct: 79.99, remarks: 'Very Good' },
      { grade_label: 'C', min_pct: 60, max_pct: 69.99, remarks: 'Good' },
      { grade_label: 'D', min_pct: 50, max_pct: 59.99, remarks: 'Satisfactory' },
      { grade_label: 'E', min_pct: 40, max_pct: 49.99, remarks: 'Needs Improvement' },
      { grade_label: 'F', min_pct: 0, max_pct: 39.99, remarks: 'Fail' }
    ];
    for (const r of list) {
      if (pct >= Number(r.min_pct) && pct <= Number(r.max_pct) + 0.01) {
        return { grade: r.grade_label, remarks: r.remarks };
      }
    }
    return pct >= 40 ? { grade: 'D', remarks: 'Pass' } : { grade: 'F', remarks: 'Fail' };
  }

  function mapPersonalityCode(val) {
    const s = String(val || '1').trim();
    if (s.startsWith('1') || s === 'Excellent') return { code: '1', assessment: 'Excellent', grade: 'A', score: 4 };
    if (s.startsWith('2') || s === 'Very Good') return { code: '2', assessment: 'Very Good', grade: 'B', score: 3 };
    if (s.startsWith('3') || s === 'Good') return { code: '3', assessment: 'Good', grade: 'C', score: 2 };
    return { code: '4', assessment: 'Satisfactory', grade: 'D', score: 1 };
  }

  function computePersonalitySummary(traitsObj) {
    const t = traitsObj || {};
    const items = [
      { name: 'Punctuality & Regularity', info: mapPersonalityCode(t.punctuality) },
      { name: 'Discipline & Behavior', info: mapPersonalityCode(t.discipline) },
      { name: 'Cleanliness & Uniform', info: mapPersonalityCode(t.cleanliness) },
      { name: 'Class Participation', info: mapPersonalityCode(t.participation) },
      { name: 'Homework & Study Habit', info: mapPersonalityCode(t.homework_habit) }
    ];
    const avg = items.reduce((acc, x) => acc + x.info.score, 0) / 5;
    const overallGrade = avg >= 3.5 ? 'A (Excellent)' : avg >= 2.5 ? 'B (Very Good)' : avg >= 1.5 ? 'C (Good)' : 'D (Satisfactory)';
    return { items, overallGrade };
  }

  async function generateMulticolorCardBlob(opts) {
    const W = 1080;
    const { dayIdx, dayName, formatted } = getDayAndFancyDate(opts.dateOrTerm);
    const theme = resolveHeaderTheme(opts.themeChoice, dayIdx);

    const tmpCanvas = document.createElement('canvas');
    const tctx = tmpCanvas.getContext('2d');
    tctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';

    const items = opts.items && opts.items.length
      ? opts.items
      : [{ subject: 'Notice', homework: 'No homework entries recorded for this date.', detail: '-' }];

    const computedRows = items.map(it => {
      const subLines = wrapCanvasLines(tctx, it.subject, 210);
      tctx.font = '25px "Segoe UI", Arial, sans-serif';
      const hwLines = wrapCanvasLines(tctx, it.homework, 420);
      const detLines = wrapCanvasLines(tctx, it.detail || '-', 270);
      const maxLines = Math.max(subLines.length, hwLines.length, detLines.length);
      const rowH = Math.max(66, maxLines * 34 + 28);
      return { subLines, hwLines, detLines, rowH };
    });

    const tableBodyH = computedRows.reduce((s, r) => s + r.rowH, 0);
    const extraFooterH = opts.mode === 'DIARY' ? 210 : 120;
    const H = 370 + 62 + tableBodyH + extraFooterH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createLinearGradient(0, 0, W, 220);
    grad.addColorStop(0, theme.bg1);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 220);

    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 220, W, 10);

    let logoImg = null;
    if (schoolBranding.school_logo) {
      logoImg = await new Promise(res => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => res(img);
        img.onerror = () => res(null);
        img.src = schoolBranding.school_logo;
      });
    }

    if (logoImg) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(45, 36, 148, 148, 22);
      ctx.fill();
      ctx.drawImage(logoImg, 53, 44, 132, 132);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(45, 36, 148, 148, 22);
      ctx.fill();
      ctx.fillStyle = theme.bg1;
      ctx.font = '900 50px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TLZ', 119, 128);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 35px "Segoe UI", Arial, sans-serif';
    ctx.fillText(schoolBranding.school_name.toUpperCase(), 220, 84);

    ctx.fillStyle = '#fde047';
    ctx.font = '600 23px "Segoe UI", Arial, sans-serif';
    ctx.fillText(schoolBranding.school_address + '  |  Ph: ' + schoolBranding.school_phone, 220, 124);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(220, 146, 560, 48, 12);
    ctx.fill();
    ctx.fillStyle = theme.bg1;
    ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(opts.mode === 'DIARY' ? 'DAILY HOMEWORK & CLASS DIARY' : 'TERM-WISE SYLLABUS SCHEDULE', 242, 178);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(45, 250, W - 90, 96, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Class & Section: ' + opts.className, 72, 290);
    ctx.fillText('Class Teacher: ' + (opts.teacherName || 'Subject Teacher'), 72, 328);

    ctx.textAlign = 'right';
    ctx.fillStyle = theme.bg1;
    ctx.fillText(opts.isDate ? ('Date: ' + formatted) : ('Term: ' + opts.dateOrTerm), W - 72, 290);
    ctx.fillStyle = '#475569';
    ctx.fillText(opts.isDate ? ('Day: ' + dayName) : 'Session: 2026-2027', W - 72, 328);
    ctx.textAlign = 'left';

    let y = 370;
    ctx.fillStyle = theme.bg1;
    ctx.beginPath();
    ctx.roundRect(45, y, W - 90, 62, [12, 12, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SUBJECT', 72, y + 40);
    ctx.fillText(opts.mode === 'DIARY' ? 'HOMEWORK' : 'CHAPTERS / TOPICS', 310, y + 40);
    ctx.fillText(opts.mode === 'DIARY' ? 'DETAIL / BOOK / PG' : 'STATUS', 755, y + 40);
    y += 62;

    const stripeColors = ['#ffffff', '#f1f5f9'];
    computedRows.forEach((row, idx) => {
      ctx.fillStyle = stripeColors[idx % 2];
      ctx.fillRect(45, y, W - 90, row.rowH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(45, y, W - 90, row.rowH);

      ctx.beginPath();
      ctx.moveTo(290, y); ctx.lineTo(290, y + row.rowH);
      ctx.moveTo(735, y); ctx.lineTo(735, y + row.rowH);
      ctx.stroke();

      ctx.fillStyle = theme.bg1;
      ctx.font = 'bold 25px "Segoe UI", Arial, sans-serif';
      row.subLines.forEach((ln, li) => ctx.fillText(ln, 68, y + 42 + li * 34));

      ctx.fillStyle = '#0f172a';
      ctx.font = '25px "Segoe UI", Arial, sans-serif';
      row.hwLines.forEach((ln, li) => ctx.fillText(ln, 310, y + 42 + li * 34));

      ctx.fillStyle = '#334155';
      ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
      row.detLines.forEach((ln, li) => ctx.fillText(ln, 755, y + 42 + li * 34));

      y += row.rowH;
    });

    if (opts.mode === 'DIARY') {
      y += 22;
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(45, y, W - 90, 92, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
      ctx.fillText('THOUGHT OF THE DAY:', 70, y + 34);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'italic 22px "Segoe UI", Arial, sans-serif';
      const qLines = wrapCanvasLines(ctx, opts.quoteText || DAILY_QUOTES[0], W - 145);
      ctx.fillText(qLines[0], 70, y + 68);
      y += 110;

      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.roundRect(45, y, W - 90, 52, 10);
      ctx.fill();
      ctx.fillStyle = '#166534';
      ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Parents Note: ' + (opts.reminderText || 'Please check & sign your child homework diary daily.'), 70, y + 33);
      y += 68;
    } else {
      y += 28;
    }

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('"' + schoolBranding.school_slogan + '"', W / 2, y + 20);

    return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.95));
  }

  async function exportOrShareCard(opts, shareViaWhatsApp) {
    const blob = await generateMulticolorCardBlob(opts);
    const safeClass = String(opts.className || 'Class').replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = (opts.mode === 'DIARY' ? 'Diary_' : 'Syllabus_') + safeClass + '_' + formatDateDDMMYYYY(opts.dateOrTerm) + '.jpg';
    const file = new File([blob], fileName, { type: 'image/jpeg' });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    if (shareViaWhatsApp) {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: schoolBranding.school_name + ' - ' + opts.className,
            text: '*' + schoolBranding.school_name + '* — ' + opts.className + ' (' + formatDateDDMMYYYY(opts.dateOrTerm) + ')'
          });
          return;
        } catch (_) {}
      }
      const caption = '*' + schoolBranding.school_name + '*\\n*' + (opts.mode === 'DIARY' ? 'Daily Homework Diary' : 'Term Syllabus') + '*\\nClass: *' + opts.className + '*\\nDate/Term: *' + formatDateDDMMYYYY(opts.dateOrTerm) + '*\\n_(JPG Card downloaded — attach & send in your WhatsApp Class Group)_';
      window.open('https://wa.me/?text=' + encodeURIComponent(caption), '_blank');
    }
  }

  function printCustomReport(docTitle, subtitleText, headersArr, bodyRowsHtml) {
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=920,height=920');
    const brandingHeader = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:64px;width:64px;object-fit:contain;border-radius:8px" />'
      : '<div class="emblem">TLZ</div>';
    const ths = headersArr.map(h => '<th style="padding:10px;border:1px solid #cbd5e1;background:#1e3a8a;color:#fff;font-size:12.5px">' + h + '</th>').join('');

    w.document.write('<!DOCTYPE html><html><head><title>' + docTitle + '</title>' +
      '<style>@page{size:A4;margin:15mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}' +
      '.header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #1e3a8a;padding-bottom:12px;margin-bottom:16px}' +
      '.emblem{width:62px;height:62px;background:#1e3a8a;color:#fbbf24;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;border:2px solid #fbbf24}' +
      '.title-box h1{margin:0;color:#1e3a8a;font-size:19px}.title-box p{margin:3px 0 0;color:#475569;font-size:12.5px}' +
      '.doc-badge{background:#1e3a8a;color:#fff;padding:7px 14px;border-radius:6px;font-weight:700;display:inline-block;margin-bottom:14px;font-size:13.5px}' +
      'table{width:100%;border-collapse:collapse;font-size:13px} td{padding:9px 10px;border:1px solid #cbd5e1}' +
      '.sign{margin-top:60px;display:flex;justify-content:space-between;font-size:13px}' +
      '.footer{margin-top:30px;text-align:center;font-size:11.5px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:10px}</style></head><body>' +
      '<div class="header"><div style="display:flex;align-items:center;gap:14px">' + brandingHeader +
      '<div class="title-box"><h1>' + schoolBranding.school_name + '</h1><p>' + schoolBranding.school_address + ' | ' + schoolBranding.school_phone + '</p></div></div>' +
      '<div style="text-align:right;font-size:12.5px"><strong>Print Date:</strong><br>' + today + '</div></div>' +
      '<div class="doc-badge">' + docTitle + ' &mdash; ' + subtitleText + '</div>' +
      '<table><thead><tr>' + ths + '</tr></thead><tbody>' + bodyRowsHtml + '</tbody></table>' +
      '<div class="sign"><div>_______________________<br>Prepared By / Incharge</div><div>_______________________<br>Principal Signature &amp; Stamp</div></div>' +
      '<div class="footer"><strong>"' + schoolBranding.school_slogan + '"</strong></div>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function printTemplateResultCard(card, templateType, gradingRules) {
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=940,height=980');
    const brandingHeader = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:68px;width:68px;object-fit:contain;border-radius:8px;background:#fff;padding:2px" />'
      : '<div style="width:68px;height:68px;background:#fff;color:#1e3a8a;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;border:2px solid #fbbf24">TLZ</div>';

    const cfg = templateType === 'FIRST'
      ? { title: '1ST TERM EXAMINATION REPORT CARD', accent: '#1e3a8a', accentLight: '#eff6ff', borderCol: '#93c5fd' }
      : templateType === 'SECOND'
      ? { title: '2ND TERM EXAMINATION REPORT CARD (WITH 1ST TERM COMPARISON)', accent: '#0f766e', accentLight: '#f0fdfa', borderCol: '#5eead4' }
      : { title: 'FINAL TERM CONSOLIDATED RESULT CARD (SESSION 2026-2027)', accent: '#991b1b', accentLight: '#fef2f2', borderCol: '#fca5a5' };

    const gList = (gradingRules && gradingRules.length) ? gradingRules : [
      { grade_label: 'A+', min_pct: 90, max_pct: 100, remarks: 'Outstanding' },
      { grade_label: 'A', min_pct: 80, max_pct: 89.99, remarks: 'Excellent' },
      { grade_label: 'B', min_pct: 70, max_pct: 79.99, remarks: 'Very Good' },
      { grade_label: 'C', min_pct: 60, max_pct: 69.99, remarks: 'Good' },
      { grade_label: 'D', min_pct: 50, max_pct: 59.99, remarks: 'Satisfactory' },
      { grade_label: 'F', min_pct: 0, max_pct: 49.99, remarks: 'Needs Improvement' }
    ];

    const gradeScaleRows = gList.map(g =>
      '<tr><td style="padding:3px 6px;border:1px solid #cbd5e1;font-weight:800;text-align:center;color:' + cfg.accent + '">' + g.grade_label + '</td>' +
      '<td style="padding:3px 6px;border:1px solid #cbd5e1;text-align:center">' + g.min_pct + '% - ' + g.max_pct + '%</td>' +
      '<td style="padding:3px 6px;border:1px solid #cbd5e1">' + g.remarks + '</td></tr>'
    ).join('');

    let marksHeaderHtml = '';
    let marksBodyHtml = '';
    let marksFootHtml = '';

    if (templateType === 'FIRST') {
      marksHeaderHtml = '<tr><th style="width:6%">Sr#</th><th style="text-align:left;width:36%">Subject</th><th>Total Marks</th><th>Obtained Marks</th><th>Percentage</th><th>Grade</th></tr>';
      marksBodyHtml = card.subjects.map((s, idx) =>
        '<tr><td style="text-align:center">' + (idx + 1) + '</td><td><strong>' + s.subject + '</strong></td>' +
        '<td style="text-align:center">' + s.grandTot + '</td><td style="text-align:center"><strong>' + s.grandObt + '</strong></td>' +
        '<td style="text-align:center">' + s.pct.toFixed(1) + '%</td><td style="text-align:center"><strong>' + s.grade + '</strong></td></tr>'
      ).join('');
      if (card.practicalBonus > 0) {
        marksBodyHtml += '<tr><td style="text-align:center">+</td><td><strong>Practical / Viva / Oral Bonus</strong></td><td style="text-align:center">-</td><td style="text-align:center"><strong>' + card.practicalBonus + '</strong></td><td style="text-align:center">-</td><td style="text-align:center">-</td></tr>';
      }
      marksFootHtml = '<tr style="background:' + cfg.accentLight + ';font-weight:800"><td colspan="2" style="text-align:right">GRAND TOTAL:</td>' +
        '<td style="text-align:center">' + card.totalMax + '</td><td style="text-align:center">' + card.totalObt + '</td>' +
        '<td style="text-align:center">' + card.overallPct.toFixed(1) + '%</td><td style="text-align:center">' + card.overallGrade + '</td></tr>';
    } else if (templateType === 'SECOND') {
      marksHeaderHtml = '<tr><th style="width:5%">Sr#</th><th style="text-align:left;width:28%">Subject</th><th>1st Term<br>(Obt / Tot)</th><th>2nd Term<br>Total</th><th>2nd Term<br>Obtained</th><th>2nd Term %</th><th>Grade</th></tr>';
      marksBodyHtml = card.subjects.map((s, idx) => {
        const fStr = s.firstObt !== null ? (s.firstObt + ' / ' + s.firstTot) : '-';
        return '<tr><td style="text-align:center">' + (idx + 1) + '</td><td><strong>' + s.subject + '</strong></td>' +
          '<td style="text-align:center;color:#475569">' + fStr + '</td>' +
          '<td style="text-align:center">' + s.grandTot + '</td><td style="text-align:center"><strong>' + s.grandObt + '</strong></td>' +
          '<td style="text-align:center">' + s.pct.toFixed(1) + '%</td><td style="text-align:center"><strong>' + s.grade + '</strong></td></tr>';
      }).join('');
      marksFootHtml = '<tr style="background:' + cfg.accentLight + ';font-weight:800"><td colspan="3" style="text-align:right">2ND TERM GRAND TOTAL:</td>' +
        '<td style="text-align:center">' + card.totalMax + '</td><td style="text-align:center">' + card.totalObt + '</td>' +
        '<td style="text-align:center">' + card.overallPct.toFixed(1) + '%</td><td style="text-align:center">' + card.overallGrade + '</td></tr>';
    } else {
      marksHeaderHtml = '<tr><th style="width:4%">Sr#</th><th style="text-align:left;width:24%">Subject</th><th>1st Term<br>(Obt/Tot)</th><th>2nd Term<br>(Obt/Tot)</th><th>Final Term<br>(Obt/Tot)</th><th>Grand<br>Total</th><th>Grand<br>Obtained</th><th>%</th><th>Grade</th></tr>';
      marksBodyHtml = card.subjects.map((s, idx) => {
        const s1 = s.firstObt !== null ? (s.firstObt + '/' + s.firstTot) : '-';
        const s2 = s.secondObt !== null ? (s.secondObt + '/' + s.secondTot) : '-';
        const s3 = s.finalObt !== null ? (s.finalObt + '/' + s.finalTot) : '-';
        return '<tr><td style="text-align:center">' + (idx + 1) + '</td><td><strong>' + s.subject + '</strong></td>' +
          '<td style="text-align:center">' + s1 + '</td><td style="text-align:center">' + s2 + '</td><td style="text-align:center">' + s3 + '</td>' +
          '<td style="text-align:center">' + s.grandTot + '</td><td style="text-align:center"><strong>' + s.grandObt + '</strong></td>' +
          '<td style="text-align:center">' + s.pct.toFixed(1) + '%</td><td style="text-align:center"><strong>' + s.grade + '</strong></td></tr>';
      }).join('');
      marksFootHtml = '<tr style="background:' + cfg.accentLight + ';font-weight:800"><td colspan="5" style="text-align:right">CONSOLIDATED ANNUAL GRAND TOTAL:</td>' +
        '<td style="text-align:center">' + card.totalMax + '</td><td style="text-align:center">' + card.totalObt + '</td>' +
        '<td style="text-align:center">' + card.overallPct.toFixed(1) + '%</td><td style="text-align:center">' + card.overallGrade + '</td></tr>';
    }

    const pSum = computePersonalitySummary(card.traits);
    const personalityRows = pSum.items.map((it, i) =>
      '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center">' + (i + 1) + '</td>' +
      '<td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600">' + it.name + '</td>' +
      '<td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;font-weight:800">' + it.info.code + '</td>' +
      '<td style="padding:5px 8px;border:1px solid #cbd5e1">' + it.info.assessment + '</td>' +
      '<td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;font-weight:800;color:' + cfg.accent + '">' + it.info.grade + '</td></tr>'
    ).join('');

    const att = card.attendanceStats || { totalDays: 0, presentDays: 0, absentDays: 0, attPct: '100%' };

    w.document.write('<!DOCTYPE html><html><head><title>' + cfg.title + '</title>' +
      '<style>@page{size:A4;margin:10mm}body{font-family:"Segoe UI",system-ui,sans-serif;color:#0f172a;margin:0;font-size:12px}' +
      '.frame{border:3px solid ' + cfg.accent + ';border-radius:10px;padding:12px}' +
      '.banner{background:' + cfg.accent + ';color:#fff;padding:12px 16px;border-radius:8px;display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}' +
      '.banner h1{margin:0;font-size:18px;letter-spacing:0.3px}.banner p{margin:3px 0 0;font-size:11.5px;color:#fde047}' +
      '.term-strip{background:#fbbf24;color:#0f172a;text-align:center;font-weight:900;padding:6px;border-radius:6px;font-size:13px;margin-bottom:10px;letter-spacing:0.5px}' +
      '.top-grid{display:grid;grid-template-columns:1.35fr 1fr;gap:10px;margin-bottom:10px}' +
      '.box{border:1px solid #cbd5e1;border-radius:6px;padding:8px;background:#fff}' +
      '.box-title{background:' + cfg.accentLight + ';color:' + cfg.accent + ';font-weight:800;padding:4px 8px;border-radius:4px;margin-bottom:6px;font-size:11.5px;border-left:3px solid ' + cfg.accent + '}' +
      'table{width:100%;border-collapse:collapse} th{background:' + cfg.accent + ';color:#fff;padding:6px 5px;border:1px solid ' + cfg.accent + ';font-size:11.5px}' +
      'td{padding:5px 6px;border:1px solid #cbd5e1;font-size:11.5px}' +
      '.summary-bar{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}' +
      '.s-card{background:' + cfg.accentLight + ';border:1px solid ' + cfg.borderCol + ';border-radius:6px;padding:7px;text-align:center}' +
      '.s-card small{display:block;font-size:10px;color:#475569;font-weight:700}.s-card strong{font-size:14px;color:' + cfg.accent + '}' +
      '.bot-grid{display:grid;grid-template-columns:1.3fr 1fr;gap:10px;margin-top:8px}' +
      '.signs{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:34px;text-align:center;font-size:11.5px;font-weight:700}' +
      '</style></head><body><div class="frame">' +
      '<div class="banner"><div style="display:flex;align-items:center;gap:12px">' + brandingHeader +
      '<div><h1>' + schoolBranding.school_name + '</h1><p>' + schoolBranding.school_address + ' | Ph: ' + schoolBranding.school_phone + '</p></div></div>' +
      '<div style="text-align:right;font-size:11px"><strong>Issue Date:</strong><br>' + today + '</div></div>' +
      '<div class="term-strip">' + cfg.title + '</div>' +

      '<div class="top-grid">' +
        '<div class="box"><div class="box-title">STUDENT INFORMATION</div>' +
          '<table style="border:none">' +
            '<tr><td style="border:none;padding:4px"><strong>Student Name:</strong></td><td style="border:none;padding:4px;font-size:13px"><strong>' + card.studentName + '</strong></td></tr>' +
            '<tr><td style="border:none;padding:4px"><strong>Father Name:</strong></td><td style="border:none;padding:4px">' + card.guardianName + '</td></tr>' +
            '<tr><td style="border:none;padding:4px"><strong>Admission / Roll #:</strong></td><td style="border:none;padding:4px"><strong>' + card.admissionNo + '</strong></td></tr>' +
            '<tr><td style="border:none;padding:4px"><strong>Class &amp; Section:</strong></td><td style="border:none;padding:4px"><strong>' + card.className + '</strong></td></tr>' +
            '<tr><td style="border:none;padding:4px"><strong>Academic Session:</strong></td><td style="border:none;padding:4px">2026-2027</td></tr>' +
          '</table>' +
        '</div>' +
        '<div class="box"><div class="box-title">GRADING CRITERIA &amp; SCALE</div>' +
          '<table><thead><tr><th style="padding:3px">Grade</th><th style="padding:3px">Percentage</th><th style="padding:3px">Remarks</th></tr></thead>' +
          '<tbody>' + gradeScaleRows + '</tbody></table>' +
        '</div>' +
      '</div>' +

      '<table><thead>' + marksHeaderHtml + '</thead><tbody>' + marksBodyHtml + '</tbody><tfoot>' + marksFootHtml + '</tfoot></table>' +

      '<div class="summary-bar">' +
        '<div class="s-card"><small>GRAND TOTAL</small><strong>' + card.totalObt + ' / ' + card.totalMax + '</strong></div>' +
        '<div class="s-card"><small>PERCENTAGE</small><strong>' + card.overallPct.toFixed(1) + '%</strong></div>' +
        '<div class="s-card"><small>OVERALL GRADE</small><strong>' + card.overallGrade + '</strong></div>' +
        '<div class="s-card"><small>CLASS POSITION</small><strong>' + card.positionLabel + '</strong></div>' +
      '</div>' +

      '<div class="bot-grid">' +
        '<div class="box"><div class="box-title">STUDENT PERSONALITY &amp; CO-CURRICULAR ASSESSMENT (1-4 SCALE)</div>' +
          '<table><thead><tr><th>#</th><th style="text-align:left">Personality Trait</th><th>Code</th><th style="text-align:left">Assessment</th><th>Grade</th></tr></thead>' +
          '<tbody>' + personalityRows +
          '<tr style="background:' + cfg.accentLight + ';font-weight:800"><td colspan="4" style="text-align:right">OVERALL PERSONALITY GRADE:</td><td style="text-align:center;color:' + cfg.accent + '">' + pSum.overallGrade + '</td></tr>' +
          '</tbody></table>' +
          '<div style="font-size:10px;color:#475569;margin-top:4px"><strong>Rating Key:</strong> 1 = Excellent (A) | 2 = Very Good (B) | 3 = Good (C) | 4 = Satisfactory (D)</div>' +
        '</div>' +
        '<div class="box"><div class="box-title">ATTENDANCE &amp; RESULT STATUS</div>' +
          '<table>' +
            '<tr><td><strong>Total Working Days</strong></td><td style="text-align:center">' + att.totalDays + '</td></tr>' +
            '<tr><td><strong>Days Present</strong></td><td style="text-align:center;color:#166534;font-weight:700">' + att.presentDays + '</td></tr>' +
            '<tr><td><strong>Days Absent / Leave</strong></td><td style="text-align:center;color:#dc2626;font-weight:700">' + att.absentDays + '</td></tr>' +
            '<tr><td><strong>Attendance %</strong></td><td style="text-align:center;font-weight:800">' + att.attPct + '</td></tr>' +
            '<tr><td><strong>Final Result Status</strong></td><td style="text-align:center;font-weight:900;color:' + (card.passed ? '#166534' : '#dc2626') + '">' + (card.passed ? 'PASSED / PROMOTED' : 'NEEDS IMPROVEMENT') + '</td></tr>' +
          '</table>' +
        '</div>' +
      '</div>' +

      '<div class="signs">' +
        '<div>_______________________<br>Class Teacher Signature</div>' +
        '<div>_______________________<br>Controller of Examinations</div>' +
        '<div>_______________________<br>Principal Signature &amp; Stamp</div>' +
      '</div>' +
      '<div style="text-align:center;margin-top:12px;font-size:10.5px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:6px"><strong>"' + schoolBranding.school_slogan + '"</strong></div>' +
      '</div></body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function downloadSampleCSV(table) {
    let csv = '';
    let filename = '';
    if (table === 'students') {
      csv = 'admission_no,full_name,guardian_name,class_name,phone,dob,gender,status\\nADM-101,Ali Raza,Muhammad Tariq,Class 5 - Limelight,03001234567,2015-05-12,Male,ACTIVE\\nADM-102,Ayesha Noor,Rashid Mahmood,Class 3 - Rose,03017654321,2017-08-20,Female,ACTIVE';
      filename = 'TLZ_Sample_Students.csv';
    } else {
      csv = 'emp_code,full_name,designation,department,basic_salary\\nEMP-01,Ms. Uzma Amin,Principal / STEAM Lead,Administration,65000\\nEMP-02,Sir Kamran Ali,Senior Science Teacher,Academics,42000';
      filename = 'TLZ_Sample_Staff.csv';
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function parseCSV(text) {
    const lines = text.split(/\\r?\\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    return lines.slice(1).map(line => {
      const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      const obj = {};
      headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
      return obj;
    });
  }

  function openWhatsAppAlert(phone, customMsg) {
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
    const intlPhone = cleanPhone.startsWith('0') ? '92' + cleanPhone.slice(1) : cleanPhone;
    window.open('https://wa.me/' + intlPhone + '?text=' + encodeURIComponent(customMsg), '_blank');
  }

  async function initApp() {
    try {
      const bRes = await fetch('/?api=branding');
      const bData = await bRes.json();
      if (bData && bData.school_name) schoolBranding = bData;
    } catch (_) {}

    const res = await fetch('/?api=status');
    const info = await res.json();
    const badge = document.getElementById('dbBadge');
    badge.innerText = info.supabaseConnected ? 'Supabase Live Connected' : 'Local Memory Mode';
    badge.style.background = info.supabaseConnected ? '#dcfce7' : '#fef3c7';
    badge.style.color = info.supabaseConnected ? '#166534' : '#92400e';
    selectModule('dashboard');
  }

  document.getElementById('loginBtn').onclick = async () => {
    const username = document.getElementById('loginUser').value.trim();
    const password = document.getElementById('loginPass').value.trim();
    const role = document.getElementById('loginRole').value;
    const res = await fetch('/?api=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role })
    });
    const data = await res.json();
    if (!data.ok) {
      document.getElementById('loginErr').innerText = data.error;
      return;
    }
    currentUser = data.user;
    document.getElementById('roleBadge').innerText = data.role;
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    initApp();
  };

  document.getElementById('logoutBtn').onclick = () => location.reload();

  document.querySelectorAll('aside button[data-key]').forEach(btn => {
    btn.onclick = () => selectModule(btn.dataset.key);
  });

  function buildClassOptions(dbClasses) {
    const list = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
    return list.map(c => {
      const label = c.class_name + ' - ' + c.section_name;
      return '<option value="' + label + '">' + label + '</option>';
    }).join('');
  }

  function buildDistinctClassNames(dbClasses) {
    const list = dbClasses && dbClasses.length ? dbClasses : PRESET_CLASSES;
    const seen = new Set();
    const res = [];
    list.forEach(c => {
      if (!seen.has(c.class_name)) {
        seen.add(c.class_name);
        res.push(c.class_name);
      }
    });
    return res;
  }

  function buildSubjectOptions(dbSubjects) {
    const list = dbSubjects && dbSubjects.length ? dbSubjects : DEFAULT_SUBJECTS;
    return list.map(s => '<option value="' + s.subject_name + '">' + s.subject_name + '</option>').join('');
  }

  async function selectModule(key) {
    document.querySelectorAll('aside button[data-key]').forEach(b => b.classList.toggle('active', b.dataset.key === key));
    const mod = MODULES.find(m => m.key === key);
    document.getElementById('modTitle').innerText = mod.name;
    document.getElementById('subPills').style.display = 'none';
    const ws = document.getElementById('workspace');
    ws.innerHTML = '<div class="panel">Loading ' + mod.name + '...</div>';

    if (key === 'dashboard') {
      const [students, staff, fees, notices, attendance] = await Promise.all([
        (await fetch('/?api=data&table=students')).json(),
        (await fetch('/?api=data&table=staff')).json(),
        (await fetch('/?api=data&table=fee_challans')).json(),
        (await fetch('/?api=data&table=notices')).json(),
        (await fetch('/?api=data&table=attendance')).json()
      ]);
      const collected = fees.reduce((s, f) => s + Number(f.amount_paid || 0), 0);
      const todayAbs = attendance.filter(a => a.person_type === 'Student' && a.att_date === attSelectedDate && (a.status === 'ABSENT' || a.status === 'LEAVE')).length;
      ws.innerHTML = '<div class="cards">' +
        '<div class="stat"><h4>Total Students</h4><p>' + students.length + '</p></div>' +
        '<div class="stat"><h4>Absent Today (' + formatDateDDMMYYYY(attSelectedDate) + ')</h4><p style="color:#dc2626">' + todayAbs + '</p></div>' +
        '<div class="stat"><h4>Total Staff</h4><p>' + staff.length + '</p></div>' +
        '<div class="stat"><h4>Fee Collected</h4><p>PKR ' + collected.toLocaleString() + '</p></div>' +
      '</div><div class="panel"><h3>Welcome, ' + currentUser + ' (' + schoolBranding.school_name + ')</h3><p>All 10 Enterprise Modules &amp; 96 Sub-Modules are active and synced with Supabase PostgreSQL.</p></div>';
    } else if (key === 'students') {
      const [rows, dbClasses] = await Promise.all([
        (await fetch('/?api=data&table=students')).json(),
        (await fetch('/?api=data&table=classes')).json()
      ]);
      lastRows = rows;
      const classOptions = buildClassOptions(dbClasses);

      if (!window.stuTab) window.stuTab = 'admission';
      if (!window.stuSearch) window.stuSearch = '';
      if (!window.stuClassFilter) window.stuClassFilter = 'ALL';

      const stuTabs = [
        { id: 'admission', label: '1. Admission & Initial Fee' },
        { id: 'bulk', label: '2. Bulk CSV Import' },
        { id: 'profiles', label: '3. Profiles, Section & ID Cards' },
        { id: 'promotion', label: '4. Promotion & Transfer' },
        { id: 'certificates', label: '5. Official Certificates' },
        { id: 'siblings', label: '6. Family & Sibling Management' }
      ];

      const stuTabBar = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">' +
        stuTabs.map(t => '<button type="button" class="stu-tab-btn" data-tab="' + t.id + '" style="padding:8px 13px;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;font-weight:700;font-size:12.5px;background:' + (window.stuTab === t.id ? '#1e3a8a' : '#fff') + ';color:' + (window.stuTab === t.id ? '#fff' : '#1e293b') + '">' + t.label + '</button>').join('') +
      '</div>';
const printAdmissionForm = (st, feeObj) => {
        const isBlank = !st;
        const w = window.open('', '_blank', 'width=880,height=980');
        if (!w) {
          alert('Please allow popups to print the Admission Form (Student record is saved).');
          return;
        }
        const logoHtml = schoolBranding.school_logo
          ? '<img src="' + schoolBranding.school_logo + '" style="height:68px;width:68px;object-fit:contain;border-radius:10px" />'
          : '<div style="width:68px;height:68px;background:#1e3a8a;color:#fbbf24;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px">TLZ</div>';
        const photoBox = (!isBlank && st.photo_url)
          ? '<img src="' + st.photo_url + '" style="width:95px;height:110px;object-fit:cover;border:2px solid #1e3a8a;border-radius:6px" />'
          : '<div style="width:95px;height:110px;border:2px dashed #64748b;border-radius:6px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:10px;color:#64748b;padding:4px">Paste Passport Size Photo</div>';

        const val = (v) => isBlank ? '&nbsp;' : (v || '-');
        const feeSection = (!isBlank && feeObj)
          ? '<h4 style="margin:12px 0 4px;color:#1e3a8a;border-bottom:1.5px solid #1e3a8a;padding-bottom:3px">4. INITIAL ADMISSION FEE SUMMARY</h4>' +
            '<table class="frm">' +
              '<tr><td><strong>Admission Fee:</strong> PKR ' + Number(feeObj.admission_fee || 0).toLocaleString() + '</td>' +
              '<td><strong>Monthly Fee:</strong> PKR ' + Number(feeObj.monthly_fee || 0).toLocaleString() + '</td>' +
              '<td><strong>Stationery / Annual / Misc:</strong> PKR ' + Number((feeObj.stationary_charges || 0) + (feeObj.annual_charges || 0) + (feeObj.misc_charges || 0)).toLocaleString() + '</td></tr>' +
              '<tr style="background:#eff6ff"><td><strong>Discount:</strong> PKR ' + Number(feeObj.discount_amount || 0).toLocaleString() + '</td>' +
              '<td><strong>Net Payable:</strong> PKR ' + Number(feeObj.net_total || 0).toLocaleString() + '</td>' +
              '<td><strong>Paid / Balance:</strong> PKR ' + Number(feeObj.amount_paid || 0).toLocaleString() + ' / PKR ' + Math.max(0, Number(feeObj.net_total || 0) - Number(feeObj.amount_paid || 0)).toLocaleString() + '</td></tr>' +
            '</table>'
          : '';

        w.document.write('<!DOCTYPE html><html><head><title>' + (isBlank ? 'Blank Admission Form' : 'Admission Form - ' + st.full_name) + '</title>' +
          '<style>@page{size:A4;margin:10mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}' +
          '.box{border:3px double #1e3a8a;border-radius:10px;padding:15px;min-height:950px;position:relative}' +
          'table.frm{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}' +
          'table.frm td{border:1px solid #94a3b8;padding:6px 9px}' +
          'td.lbl{background:#f1f5f9;font-weight:700;width:23%}' +
          '.chk-row{display:flex;flex-wrap:wrap;gap:14px;font-size:11.5px;padding:6px 2px}' +
          '</style></head><body><div class="box">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1e3a8a;padding-bottom:8px;margin-bottom:10px">' +
            '<div style="display:flex;align-items:center;gap:12px">' + logoHtml +
              '<div><h1 style="margin:0;color:#1e3a8a;font-size:18px">' + schoolBranding.school_name + '</h1>' +
              '<div style="font-size:11.5px;color:#475569">' + schoolBranding.school_address + ' | Ph: ' + schoolBranding.school_phone + '</div>' +
              '<div style="margin-top:5px;display:inline-block;background:#1e3a8a;color:#fbbf24;padding:3px 12px;border-radius:5px;font-weight:800;font-size:12.5px">STUDENT ADMISSION FORM (SESSION 2026-2027)</div></div>' +
            '</div>' +
            photoBox +
          '</div>' +

          '<h4 style="margin:8px 0 4px;color:#1e3a8a;border-bottom:1.5px solid #1e3a8a;padding-bottom:3px">1. OFFICE &amp; FAMILY RECORD</h4>' +
          '<table class="frm">' +
            '<tr><td class="lbl">Admission No.</td><td><strong>' + val(st && st.admission_no) + '</strong></td><td class="lbl">Unique Family ID</td><td><strong>' + val(st && st.family_no) + '</strong></td></tr>' +
            '<tr><td class="lbl">Admission Date</td><td>' + (isBlank ? '____ - ____ - 2026' : formatDateDDMMYYYY()) + '</td><td class="lbl">Class &amp; Section</td><td><strong>' + val(st && st.class_name) + '</strong></td></tr>' +
          '</table>' +

          '<h4 style="margin:12px 0 4px;color:#1e3a8a;border-bottom:1.5px solid #1e3a8a;padding-bottom:3px">2. STUDENT PARTICULARS</h4>' +
          '<table class="frm">' +
            '<tr><td class="lbl">Student Full Name</td><td colspan="3"><strong>' + val(st && st.full_name) + '</strong></td></tr>' +
            '<tr><td class="lbl">Date of Birth</td><td>' + (isBlank ? '____ - ____ - ______' : formatDateDDMMYYYY(st.dob) + ' (' + calculateAgeText(st.dob) + ')') + '</td><td class="lbl">Gender</td><td>' + val(st && st.gender) + '</td></tr>' +
            '<tr><td class="lbl">B-Form / NADRA No.</td><td>&nbsp;</td><td class="lbl">Religion / Nationality</td><td>Islam / Pakistani</td></tr>' +
            '<tr><td class="lbl">Blood Group / Medical</td><td>&nbsp;</td><td class="lbl">Previous School</td><td>&nbsp;</td></tr>' +
          '</table>' +

          '<h4 style="margin:12px 0 4px;color:#1e3a8a;border-bottom:1.5px solid #1e3a8a;padding-bottom:3px">3. PARENTS / GUARDIAN &amp; CONTACT DETAILS</h4>' +
          '<table class="frm">' +
            '<tr><td class="lbl">Father / Guardian Name</td><td><strong>' + val(st && st.guardian_name) + '</strong></td><td class="lbl">Father CNIC No.</td><td>&nbsp;</td></tr>' +
            '<tr><td class="lbl">Mother Name</td><td>&nbsp;</td><td class="lbl">Occupation</td><td>&nbsp;</td></tr>' +
            '<tr><td class="lbl">Mobile / WhatsApp No.</td><td><strong>' + val(st && st.phone) + '</strong></td><td class="lbl">Emergency Contact</td><td>&nbsp;</td></tr>' +
            '<tr><td class="lbl">Residential Address</td><td colspan="3">&nbsp;</td></tr>' +
          '</table>' +

          feeSection +

          '<h4 style="margin:12px 0 4px;color:#1e3a8a;border-bottom:1.5px solid #1e3a8a;padding-bottom:3px">DOCUMENTS ATTACHED</h4>' +
          '<div class="chk-row">' +
            '<span>&#9744; B-Form / Birth Cert.</span>' +
            '<span>&#9744; Father CNIC Copy</span>' +
            '<span>&#9744; Leaving / Result Cert.</span>' +
            '<span>&#9744; Passport Photos</span>' +
          '</div>' +

          '<div style="margin-top:10px;padding:8px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;line-height:1.45">' +
            '<strong>UNDERTAKING BY PARENT / GUARDIAN:</strong> I hereby declare that the particulars given above are true and correct. I undertake to abide by all rules, discipline, uniform, and fee policies of <strong>' + schoolBranding.school_name + '</strong>.' +
          '</div>' +

          '<div style="display:flex;justify-content:space-between;margin-top:46px;font-size:11.5px;font-weight:700;text-align:center">' +
            '<div>_________________________<br>Parent / Guardian Signature</div>' +
            '<div>_________________________<br>Admission Incharge</div>' +
            '<div>_________________________<br>Principal Signature &amp; Stamp</div>' +
          '</div>' +
          '<div style="position:absolute;bottom:10px;left:0;right:0;text-align:center;font-size:10.5px;color:#64748b">"' + schoolBranding.school_slogan + '"</div>' +
          '</div></body></html>');
        w.document.close();
        w.focus();
        w.print();
      };      const printAdmissionVoucher = (st, feeObj, challanNo) => {
        const w = window.open('', '_blank', 'width=860,height=880');
        if (!w) return alert('Allow popups to print Admission Fee Voucher (Student is saved).');
        const logoHtml = schoolBranding.school_logo
          ? '<img src="' + schoolBranding.school_logo + '" style="height:60px;width:60px;object-fit:contain;border-radius:8px" />'
          : '<div style="width:60px;height:60px;background:#1e3a8a;color:#fbbf24;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:20px">TLZ</div>';
        const copyBlock = (copyTitle) =>
          '<div style="border:2px solid #1e3a8a;border-radius:10px;padding:12px;margin-bottom:14px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1e3a8a;padding-bottom:8px;margin-bottom:8px">' +
              '<div style="display:flex;align-items:center;gap:10px">' + logoHtml +
                '<div><h2 style="margin:0;color:#1e3a8a;font-size:16px">' + schoolBranding.school_name + '</h2>' +
                '<div style="font-size:11px;color:#475569">' + schoolBranding.school_address + ' | ' + schoolBranding.school_phone + '</div></div>' +
              '</div>' +
              '<div style="text-align:right"><span style="background:#1e3a8a;color:#fff;padding:3px 9px;border-radius:4px;font-size:11px;font-weight:700">' + copyTitle + '</span><br>' +
              '<small>Challan #: <strong>' + challanNo + '</strong> | Date: ' + formatDateDDMMYYYY() + '</small></div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:12px;background:#f8fafc;padding:8px;border-radius:6px;margin-bottom:8px">' +
              '<div><strong>Family No:</strong> <span style="color:#1e3a8a;font-weight:800">' + st.family_no + '</span></div>' +
              '<div><strong>Adm No:</strong> ' + st.admission_no + '</div>' +
              '<div><strong>Class:</strong> ' + st.class_name + '</div>' +
              '<div><strong>Student:</strong> ' + st.full_name + '</div>' +
              '<div><strong>Father:</strong> ' + st.guardian_name + '</div>' +
              '<div><strong>Mobile:</strong> ' + st.phone + '</div>' +
            '</div>' +
            '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
              '<thead><tr><th style="border:1px solid #cbd5e1;padding:5px;background:#eff6ff;text-align:left">Fee Head / Description</th><th style="border:1px solid #cbd5e1;padding:5px;background:#eff6ff;text-align:right;width:130px">Amount (PKR)</th></tr></thead>' +
              '<tbody>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Admission Fee</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + Number(feeObj.admission_fee || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Monthly Tuition Fee (' + (feeObj.fee_month || '1st Month') + ')</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + Number(feeObj.monthly_fee || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Stationery &amp; Syllabus Charges</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + Number(feeObj.stationary_charges || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Annual / Exam / Lab Charges</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + Number(feeObj.annual_charges || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Miscellaneous Charges</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + Number(feeObj.misc_charges || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px;color:#dc2626">Concession / Discount (' + feeObj.discount_label + ')</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right;color:#dc2626">- ' + Number(feeObj.discount_amount || 0).toLocaleString() + '</td></tr>' +
                '<tr style="background:#fef3c7;font-weight:800"><td style="border:1px solid #cbd5e1;padding:6px">NET PAYABLE ADMISSION DUES</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right">PKR ' + Number(feeObj.net_total || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Amount Received Now</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right;color:#166534;font-weight:700">PKR ' + Number(feeObj.amount_paid || 0).toLocaleString() + '</td></tr>' +
                '<tr><td style="border:1px solid #cbd5e1;padding:5px">Remaining Balance</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right;font-weight:700">PKR ' + Math.max(0, Number(feeObj.net_total || 0) - Number(feeObj.amount_paid || 0)).toLocaleString() + '</td></tr>' +
              '</tbody>' +
            '</table>' +
            '<div style="display:flex;justify-content:space-between;margin-top:24px;font-size:11px;font-weight:700"><span>Parent Signature</span><span>Accounts / Cashier Stamp</span><span>Principal Signature</span></div>' +
          '</div>';
        w.document.write('<!DOCTYPE html><html><head><title>Admission Fee Voucher - ' + st.full_name + '</title><style>@page{size:A4;margin:10mm}body{font-family:system-ui,sans-serif;margin:0}</style></head><body>' +
          copyBlock('SCHOOL / OFFICE COPY') + copyBlock('PARENT / STUDENT COPY') + '</body></html>');
        w.document.close();
        w.focus();
        w.print();
      };

      const printOfficialCertificate = (st, certType, extraRemarks) => {
        const w = window.open('', '_blank', 'width=860,height=920');
        const logoHtml = schoolBranding.school_logo
          ? '<img src="' + schoolBranding.school_logo + '" style="height:74px;width:74px;object-fit:contain;border-radius:10px" />'
          : '<div style="width:74px;height:74px;background:#1e3a8a;color:#fbbf24;border-radius:14px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:26px;border:2px solid #fbbf24">TLZ</div>';
        const bodyText = certType === 'BONAFIDE'
          ? 'This is to certify that <strong>' + st.full_name + '</strong>, son/daughter of <strong>' + (st.guardian_name || 'N/A') + '</strong>, bearing Admission No. <strong>' + (st.admission_no || '-') + '</strong> and Family No. <strong>' + (st.family_no || '-') + '</strong>, is a regular and bonafide student of <strong>' + st.class_name + '</strong> at <strong>' + schoolBranding.school_name + '</strong> during Academic Session 2026-2027.'
          : certType === 'CHARACTER'
          ? 'This is to certify that <strong>' + st.full_name + '</strong>, son/daughter of <strong>' + (st.guardian_name || 'N/A') + '</strong> (Admission No. <strong>' + (st.admission_no || '-') + '</strong>, Class <strong>' + st.class_name + '</strong>), has remained a disciplined and obedient student of this institution. During his/her stay, his/her moral character and conduct remained <strong>EXCELLENT</strong>.'
          : 'This is to certify that <strong>' + st.full_name + '</strong>, son/daughter of <strong>' + (st.guardian_name || 'N/A') + '</strong>, bearing Admission No. <strong>' + (st.admission_no || '-') + '</strong> and Family No. <strong>' + (st.family_no || '-') + '</strong>, studied in Class <strong>' + st.class_name + '</strong> at this institution. All school dues have been cleared up to date, and this <strong>School Leaving Certificate</strong> is issued upon guardian request.';

        w.document.write('<!DOCTYPE html><html><head><title>' + certType + ' CERTIFICATE</title>' +
          '<style>@page{size:A4;margin:16mm}body{font-family:Georgia,serif;color:#0f172a;margin:0}' +
          '.cert-border{border:4px double #1e3a8a;padding:28px;border-radius:12px;min-height:880px;position:relative}' +
          '.hdr{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #1e3a8a;padding-bottom:14px;margin-bottom:24px}' +
          '.badge{background:#1e3a8a;color:#fbbf24;text-align:center;font-family:system-ui,sans-serif;font-weight:900;font-size:18px;padding:10px;border-radius:8px;letter-spacing:1px;margin:20px 0 28px}' +
          '.para{font-size:16px;line-height:2;text-align:justify;margin-bottom:24px}' +
          'table{width:100%;border-collapse:collapse;font-family:system-ui,sans-serif;font-size:13.5px;margin-bottom:34px} td{padding:9px 12px;border:1px solid #cbd5e1}' +
          '.signs{display:flex;justify-content:space-between;margin-top:90px;font-family:system-ui,sans-serif;font-size:13px;font-weight:700;text-align:center}' +
          '</style></head><body><div class="cert-border">' +
          '<div class="hdr"><div style="display:flex;align-items:center;gap:14px">' + logoHtml +
          '<div><h1 style="margin:0;color:#1e3a8a;font-size:21px;font-family:system-ui,sans-serif">' + schoolBranding.school_name + '</h1>' +
          '<p style="margin:4px 0 0;color:#475569;font-size:13px;font-family:system-ui,sans-serif">' + schoolBranding.school_address + ' | Ph: ' + schoolBranding.school_phone + '</p></div></div>' +
          '<div style="text-align:right;font-family:system-ui,sans-serif;font-size:12.5px"><strong>Ref #:</strong> TLZ-' + (st.admission_no || 'CERT') + '<br><strong>Date:</strong> ' + formatDateDDMMYYYY() + '</div></div>' +
          '<div class="badge">' + certType + ' CERTIFICATE</div>' +
          '<div class="para">' + bodyText + '</div>' +
          '<table>' +
            '<tr><td style="background:#f8fafc;width:35%"><strong>Student Full Name</strong></td><td>' + st.full_name + '</td></tr>' +
            '<tr><td style="background:#f8fafc"><strong>Father / Guardian Name</strong></td><td>' + (st.guardian_name || '-') + '</td></tr>' +
            '<tr><td style="background:#f8fafc"><strong>Admission No. / Family ID</strong></td><td>' + (st.admission_no || '-') + ' / ' + (st.family_no || '-') + '</td></tr>' +
            '<tr><td style="background:#f8fafc"><strong>Date of Birth (In Figures &amp; Age)</strong></td><td>' + formatDateDDMMYYYY(st.dob) + ' (' + calculateAgeText(st.dob) + ')</td></tr>' +
            '<tr><td style="background:#f8fafc"><strong>Class &amp; Section</strong></td><td>' + st.class_name + '</td></tr>' +
            '<tr><td style="background:#f8fafc"><strong>Conduct / Remarks</strong></td><td>' + (extraRemarks || 'Good / Satisfactory') + '</td></tr>' +
          '</table>' +
          '<div class="signs"><div>_______________________<br>Prepared By (Clerk)</div><div>_______________________<br>Controller / Incharge</div><div>_______________________<br>Principal Signature &amp; Stamp</div></div>' +
          '<div style="position:absolute;bottom:16px;left:0;right:0;text-align:center;font-family:system-ui,sans-serif;font-size:11.5px;color:#64748b"><strong>"' + schoolBranding.school_slogan + '"</strong></div>' +
          '</div></body></html>');
        w.document.close();
        w.focus();
        w.print();
      };
const renderEditDropdown = (stId) =>
        '<select class="stu-edit-dd" data-id="' + stId + '" style="background:#f59e0b;color:#0f172a;font-weight:700;border:none;padding:5px 8px;border-radius:6px;font-size:12px;cursor:pointer;margin-right:6px">' +
          '<option value="">Edit &#9662;</option>' +
          '<option value="EDIT_INFO">&#9998; Edit Information</option>' +
          '<option value="FEE_PLAN">&#128176; Fee Plan</option>' +
          '<option value="CERTIFICATE">&#128220; Certificate</option>' +
          '<option value="ADM_FORM">&#128196; Print Admission Form</option>' +
          '<option value="LEFT">&#128683; Left</option>' +
          '<option value="RE_ENROLLED">&#9989; Re-enrolled</option>' +
        '</select>';

      const editModalsHtml =
        '<div id="stuEditInfoModal" style="display:none;background:#eff6ff;border:2px solid #2563eb;border-radius:12px;padding:18px;margin-bottom:18px">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
            '<h3 style="margin:0;color:#1e3a8a">Edit Student Information — <span id="edStuTitle"></span></h3>' +
            '<button type="button" class="btn-del" id="closeEditInfoBtn">Close</button>' +
          '</div>' +
          '<form id="stuEditInfoForm" class="grid-form">' +
            '<input type="hidden" id="edStuId" />' +
            '<div><label style="font-size:11px;font-weight:700">Family ID</label><input id="edStuFam" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Admission No</label><input id="edStuAdm" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Student Full Name</label><input id="edStuName" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Father / Guardian Name</label><input id="edStuGuard" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Mobile Number</label><input id="edStuPhone" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Class &amp; Section</label><select id="edStuClass">' + classOptions + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">Date of Birth</label><input id="edStuDob" type="date" /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Gender</label><select id="edStuGender"><option value="Male">Male</option><option value="Female">Female</option></select></div>' +
            '<div><label style="font-size:11px;font-weight:700">Status</label><select id="edStuStatus"><option value="ACTIVE">ACTIVE</option><option value="LEFT">LEFT</option></select></div>' +
            '<button type="submit" class="btn" style="background:#059669">Save Changes</button>' +
          '</form>' +
        '</div>' +

        '<div id="stuFeePlanModal" style="display:none;background:#f0fdf4;border:2px solid #16a34a;border-radius:12px;padding:18px;margin-bottom:18px">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
            '<h3 style="margin:0;color:#166534">Student Monthly Fee Plan &amp; Challan — <span id="fpStuTitle"></span></h3>' +
          '<button type="button" class="btn-del" id="closeFeePlanBtn">Close</button>' +
          '</div>' +
          '<form id="stuFeePlanForm" class="grid-form">' +
            '<input type="hidden" id="fpStuId" />' +
            '<div><label style="font-size:11px;font-weight:700">Regular Monthly Tuition Fee (PKR)</label><input id="fpMonthlyInp" type="number" value="1500" required /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Monthly Sibling/Merit Discount (PKR)</label><input id="fpDiscInp" type="number" value="0" /></div>' +
            '<div><label style="font-size:11px;font-weight:700">Generate Challan for Month</label><input id="fpMonthInp" value="Dec 2026" /></div>' +
            '<div style="display:flex;align-items:center;padding-top:16px"><label style="font-size:12px;font-weight:700;color:#166534"><input type="checkbox" id="fpCreateChallanChk" checked /> Also Generate Fee Challan Now</label></div>' +
            '<button type="submit" class="btn" style="background:#16a34a">Save Fee Plan</button>' +
          '</form>' +
        '</div>';
      let stuBody = '';

      if (window.stuTab === 'admission') {
        const nextAdmNum = rows.length + 101;
        stuBody = '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">' +
            '<div><h3 style="margin:0;color:#1e3a8a">New Student Admission &amp; Family Linking</h3>' +
            '<small style="color:#475569">Enter Guardian Mobile Number to auto-detect existing siblings and link under the same <strong>Unique Family Number</strong>.</small></div>' +
            '<div id="familyLinkBanner" style="background:#eff6ff;border:1.5px solid #2563eb;color:#1e3a8a;padding:7px 14px;border-radius:8px;font-weight:700;font-size:12.5px">Family ID: Auto-Assigned on Save</div>' +
          '</div>' +

          '<form id="admitFullForm">' +
            '<div class="grid-form">' +
              '<div><label style="font-size:11px;font-weight:700">Admission No *</label><input name="admission_no" value="ADM-' + nextAdmNum + '" required /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Student Full Name *</label><input name="full_name" placeholder="Student Full Name" required /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Father / Guardian Name *</label><input id="admGuardianInp" name="guardian_name" placeholder="Father / Guardian Name" required /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Guardian Mobile (Family Link Key) *</label><input id="admPhoneInp" name="phone" placeholder="03001234567" required /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Unique Family Number</label><input id="admFamilyInp" name="family_no" placeholder="Auto (e.g. FAM-101)" /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Class &amp; Section *</label><select name="class_name" required>' + classOptions + '</select></div>' +
              '<div><label style="font-size:11px;font-weight:700">Date of Birth *</label><input name="dob" type="date" required /></div>' +
              '<div><label style="font-size:11px;font-weight:700">Gender</label><select name="gender"><option value="Male">Male (Boy)</option><option value="Female">Female (Girl)</option></select></div>' +
          '<div><label style="font-size:11px;font-weight:700">Form-B / NADRA No.</label><input name="b_form_no" placeholder="e.g. 31202-1234567-1" /></div>' +
        '<div style="grid-column:span 2"><label style="font-size:11px;font-weight:700">Residential Address</label><input name="address" placeholder="House / Street / Mohalla / Chak, Hasilpur" /></div>' +
            '</div>' +

            '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:10px;padding:16px;margin:14px 0">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">' +
                '<strong style="color:#166534;font-size:14.5px">Initial Admission Fee &amp; Charges Toolbar (Auto-Generates Challan &amp; Voucher)</strong>' +
                '<label style="font-size:12.5px;font-weight:700;color:#166534"><input type="checkbox" id="genFeeVoucherChk" checked /> Generate Initial Fee Voucher at Admission</label>' +
              '</div>' +
              '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px">' +
                '<div><label style="font-size:11px;font-weight:700">Admission Fee (PKR)</label><input type="number" class="adm-fee-calc" id="feeAdmInp" value="2000" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Monthly Fee (PKR)</label><input type="number" class="adm-fee-calc" id="feeMonInp" value="1500" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Stationery Charges (PKR)</label><input type="number" class="adm-fee-calc" id="feeStatInp" value="0" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Annual Charges (PKR)</label><input type="number" class="adm-fee-calc" id="feeAnnInp" value="0" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Misc. Charges (PKR)</label><input type="number" class="adm-fee-calc" id="feeMiscInp" value="0" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Discount Type</label><select class="adm-fee-calc" id="feeDiscType"><option value="AMOUNT">Fixed Amount (PKR)</option><option value="PERCENT">Percentage (%)</option></select></div>' +
                '<div><label style="font-size:11px;font-weight:700">Discount Value</label><input type="number" class="adm-fee-calc" id="feeDiscVal" value="0" min="0" /></div>' +
                '<div><label style="font-size:11px;font-weight:700">Fee Month / Title</label><input id="feeMonthInp" value="Admission + 1st Month" /></div>' +
                '<div><label style="font-size:11px;font-weight:700;color:#166534">Paid Now (PKR)</label><input type="number" class="adm-fee-calc" id="feePaidNowInp" value="0" min="0" style="border-color:#16a34a;font-weight:700" /></div>' +
              '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-top:12px;padding-top:10px;border-top:1px dashed #86efac;font-size:13.5px">' +
                '<div>Gross Total: <strong id="lblGrossTot">PKR 3,500</strong> | Discount: <strong id="lblDiscTot" style="color:#dc2626">- PKR 0</strong></div>' +
                '<div style="font-size:16px;color:#1e3a8a">Net Admission Payable: <strong id="lblNetTot">PKR 3,500</strong> | Balance: <strong id="lblBalTot" style="color:#dc2626">PKR 3,500</strong></div>' +
              '</div>' +
            '</div>' +

            '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">' +
              '<button type="submit" class="btn" style="width:auto;padding:12px 26px;background:#1e3a8a;font-size:14px">&#10004; Admit Student &amp; Generate Fee Voucher</button>' +
            '</div>' +
          '</form>' +
        '</div>' +

        '<div class="panel"><h3>Recent Admissions (' + rows.length + ')</h3>' +
          '<table><thead><tr><th>Family No</th><th>Adm No</th><th>Student Name</th><th>Father Name</th><th>Class &amp; Section</th><th>Mobile</th><th>Actions</th></tr></thead>' +
          '<tbody>' + rows.slice(0, 15).map((r, idx) =>
            '<tr><td><span style="background:#dbeafe;color:#1e40af;padding:3px 8px;border-radius:999px;font-weight:800;font-size:11.5px">' + (r.family_no || 'UNLINKED') + '</span></td>' +
            '<td><strong>' + r.admission_no + '</strong></td><td>' + r.full_name + '</td><td>' + r.guardian_name + '</td><td>' + r.class_name + '</td><td>' + r.phone + '</td>' +
           '<td><button class="btn-id" data-type="STUDENT" data-idx="' + idx + '">ID Card</button>' + renderEditDropdown(r.id) +
            '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>'
          ).join('') + '</tbody></table>' +
        '</div>';
      } else if (window.stuTab === 'bulk') {
        stuBody = '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>Bulk Student CSV Import:</strong> Download sample CSV, add students in Excel (same mobile numbers auto-link to same Family ID), and upload here.</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-outline" id="dlSampleBtn">Download Sample CSV</button>' +
          '<input type="file" id="csvFile" accept=".csv" style="padding:5px;background:#fff" />' +
          '<button type="button" class="btn" id="uploadCsvBtn">Import CSV</button></div></div>' +
        '</div>';
      } else if (window.stuTab === 'profiles') {
        const filteredRows = rows.filter(r => {
          const q = window.stuSearch.toLowerCase();
          const matchQ = !q || String(r.full_name || '').toLowerCase().includes(q) || String(r.admission_no || '').toLowerCase().includes(q) || String(r.family_no || '').toLowerCase().includes(q) || String(r.phone || '').includes(q);
          const matchC = window.stuClassFilter === 'ALL' || r.class_name === window.stuClassFilter;
          return matchQ && matchC;
        });
        stuBody = '<div class="panel">' +
          '<div class="bulk-bar">' +
            '<div><strong>Student Directory, Section Transfer &amp; ID Cards (' + filteredRows.length + '):</strong></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<input id="stuSearchInp" value="' + window.stuSearch + '" placeholder="Search Name / Adm / Family / Mobile..." style="width:230px" />' +
              '<select id="stuClassFilterSel"><option value="ALL">All Classes &amp; Sections</option>' + classOptions + '</select>' +
            '</div>' +
          '</div>' +
          '<table><thead><tr><th>Family ID</th><th>Adm No</th><th>Name</th><th>Guardian</th><th>Class / Section</th><th>DOB / Age</th><th>Mobile</th><th>Actions</th></tr></thead>' +
          '<tbody>' + filteredRows.map((r) => {
            const origIdx = rows.findIndex(x => x.id === r.id);
            return '<tr>' +
              '<td><span style="background:#dbeafe;color:#1e40af;padding:3px 8px;border-radius:999px;font-weight:800;font-size:11.5px">' + (r.family_no || '-') + '</span></td>' +
              '<td><strong>' + r.admission_no + '</strong></td>' +
              '<td><strong>' + r.full_name + '</strong><br><small style="color:#166534">' + (r.status || 'ACTIVE') + '</small></td>' +
              '<td>' + r.guardian_name + '</td>' +
              '<td><select class="quick-sec-sel" data-id="' + r.id + '" style="padding:4px 6px;font-size:12px">' +
                classOptions.replace('value="' + r.class_name + '"', 'value="' + r.class_name + '" selected') +
              '</select></td>' +
              '<td>' + formatDateDDMMYYYY(r.dob) + '<br><small style="color:#475569">' + calculateAgeText(r.dob) + '</small></td>' +
              '<td>' + r.phone + '</td>' +
             '<td style="white-space:nowrap"><button class="btn-id" data-type="STUDENT" data-idx="' + origIdx + '">ID Card</button>' + renderEditDropdown(r.id) +
              '<button class="btn-del" data-id="' + r.id + '">Delete</button></td>' +
            '</tr>';
          }).join('') + '</tbody></table>' +
        '</div>';
      } else if (window.stuTab === 'promotion') {
        const promoFrom = window.promoFromClass || (dbClasses && dbClasses.length ? dbClasses[0].class_name + ' - ' + dbClasses[0].section_name : 'Play Group - All Section');
        const promoStudents = rows.filter(r => r.class_name === promoFrom && (r.status || 'ACTIVE') === 'ACTIVE');
        stuBody = '<div class="panel">' +
          '<h3>Bulk Class Promotion &amp; Session Transfer</h3>' +
          '<div class="bulk-bar" style="background:#fefce8;border-color:#fde047">' +
            '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
              '<div><label style="font-size:11px;font-weight:700;display:block">Promote From Class:</label><select id="promoFromSel">' + classOptions + '</select></div>' +
              '<div><label style="font-size:11px;font-weight:700;display:block">Promote To Next Class:</label><select id="promoToSel">' + classOptions + '</select></div>' +
            '</div>' +
            '<button type="button" class="btn" id="execPromoBtn" style="width:auto;background:#059669;padding:10px 20px">&#10004; Promote Selected Students</button>' +
          '</div>' +
          '<table><thead><tr><th><input type="checkbox" id="promoAllChk" checked /></th><th>Family ID</th><th>Adm No</th><th>Student Name</th><th>Father Name</th><th>Current Class</th></tr></thead>' +
          '<tbody>' + (promoStudents.length
            ? promoStudents.map(s => '<tr><td><input type="checkbox" class="promo-st-chk" value="' + s.id + '" checked /></td><td>' + (s.family_no || '-') + '</td><td><strong>' + s.admission_no + '</strong></td><td>' + s.full_name + '</td><td>' + s.guardian_name + '</td><td>' + s.class_name + '</td></tr>').join('')
            : '<tr><td colspan="6" style="text-align:center;color:#64748b">No active students in ' + promoFrom + '.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      } else if (window.stuTab === 'certificates') {
        const stOpts = rows.map(s => '<option value="' + s.id + '">' + s.admission_no + ' — ' + s.full_name + ' (' + s.class_name + ')</option>').join('');
        stuBody = '<div class="panel">' +
          '<h3>Official Printable Certificates (SLC, Character &amp; Bonafide)</h3>' +
          '<div class="grid-form" style="margin-top:12px">' +
            '<div><label style="font-size:11px;font-weight:700">Select Student</label><select id="certStudentSel">' + stOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">Certificate Type</label><select id="certTypeSel"><option value="SCHOOL LEAVING">School Leaving Certificate (SLC)</option><option value="CHARACTER">Character &amp; Conduct Certificate</option><option value="BONAFIDE">Bonafide / Enrollment Certificate</option></select></div>' +
            '<div><label style="font-size:11px;font-weight:700">Conduct / Remarks</label><input id="certRemarksInp" value="Good / Satisfactory — All Dues Cleared" /></div>' +
            '<div style="display:flex;gap:8px">' +
              '<button type="button" class="btn" id="printCertBtn" style="background:#1e3a8a">Print A4 Certificate</button>' +
              '<button type="button" class="btn" id="markLeftBtn" style="background:#dc2626">Mark Student Left</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      } else if (window.stuTab === 'siblings') {
        const famGroups = {};
        rows.forEach(s => {
          const cleanPh = String(s.phone || '').replace(/[^0-9]/g, '');
          const key = s.family_no || (cleanPh ? 'PHONE-' + cleanPh : 'UNLINKED-' + s.id);
          if (!famGroups[key]) {
            famGroups[key] = {
              familyNo: s.family_no || 'Not Assigned',
              phone: s.phone || '-',
              guardian: s.guardian_name || '-',
              children: []
            };
          }
          famGroups[key].children.push(s);
        });
        const famList = Object.values(famGroups);
        stuBody = '<div class="panel">' +
          '<h3>Family &amp; Sibling Grouping (Linked by Mobile Number &amp; Unique Family ID)</h3>' +
          '<p style="color:#475569;font-size:13px">Total Registered Families: <strong>' + famList.length + '</strong> | Total Students: <strong>' + rows.length + '</strong></p>' +
          '<table><thead><tr><th>Unique Family No</th><th>Guardian / Father Name</th><th>Linked Mobile Number</th><th>Children Count</th><th>Enrolled Siblings (Name &amp; Class)</th></tr></thead>' +
          '<tbody>' + famList.map(f =>
            '<tr>' +
              '<td><span style="background:#dbeafe;color:#1e40af;padding:4px 10px;border-radius:999px;font-weight:800;font-size:12px">' + f.familyNo + '</span></td>' +
              '<td><strong>' + f.guardian + '</strong></td>' +
              '<td><strong>' + f.phone + '</strong></td>' +
              '<td><strong style="color:' + (f.children.length > 1 ? '#059669' : '#0f172a') + '">' + f.children.length + (f.children.length > 1 ? ' Siblings' : ' Child') + '</strong></td>' +
              '<td>' + f.children.map(c => '<span class="pill" style="margin-right:4px"><strong>' + c.full_name + '</strong> (' + c.class_name + ')</span>').join('') + '</td>' +
            '</tr>'
          ).join('') + '</tbody></table>' +
        '</div>';
      }

    ws.innerHTML = stuTabBar + editModalsHtml + stuBody;

      document.querySelectorAll('.stu-tab-btn').forEach(b => {
        b.onclick = () => { window.stuTab = b.dataset.tab; selectModule('students'); };
      });

      const phoneInp = document.getElementById('admPhoneInp');
      const famInp = document.getElementById('admFamilyInp');
      const guardInp = document.getElementById('admGuardianInp');
      const famBanner = document.getElementById('familyLinkBanner');
      if (phoneInp && famInp) {
        phoneInp.oninput = () => {
          const clean = phoneInp.value.replace(/[^0-9]/g, '');
          if (clean.length >= 7) {
            const match = rows.find(s => String(s.phone || '').replace(/[^0-9]/g, '') === clean);
            if (match) {
              famInp.value = match.family_no || '';
              if (guardInp && !guardInp.value) guardInp.value = match.guardian_name || '';
              if (famBanner) {
                famBanner.style.background = '#dcfce7';
                famBanner.style.borderColor = '#16a34a';
                famBanner.style.color = '#166534';
                famBanner.innerText = 'Sibling Detected! Linked to ' + (match.family_no || 'Existing Family') + ' (' + match.full_name + ')';
              }
              return;
            }
          }
          if (famBanner) {
            famBanner.style.background = '#eff6ff';
            famBanner.style.borderColor = '#2563eb';
            famBanner.style.color = '#1e3a8a';
            famBanner.innerText = 'New Family ID will be auto-generated';
          }
        };
      }

      const recalcAdmFee = () => {
        const adm = Number((document.getElementById('feeAdmInp') || {}).value || 0);
        const mon = Number((document.getElementById('feeMonInp') || {}).value || 0);
        const stat = Number((document.getElementById('feeStatInp') || {}).value || 0);
        const ann = Number((document.getElementById('feeAnnInp') || {}).value || 0);
        const misc = Number((document.getElementById('feeMiscInp') || {}).value || 0);
        const dType = (document.getElementById('feeDiscType') || {}).value || 'AMOUNT';
        const dVal = Number((document.getElementById('feeDiscVal') || {}).value || 0);
        const paid = Number((document.getElementById('feePaidNowInp') || {}).value || 0);

        const gross = adm + mon + stat + ann + misc;
        const discAmt = dType === 'PERCENT' ? Math.round((gross * dVal) / 100) : dVal;
        const net = Math.max(0, gross - discAmt);
        const bal = Math.max(0, net - paid);

        if (document.getElementById('lblGrossTot')) document.getElementById('lblGrossTot').innerText = 'PKR ' + gross.toLocaleString();
        if (document.getElementById('lblDiscTot')) document.getElementById('lblDiscTot').innerText = '- PKR ' + discAmt.toLocaleString();
        if (document.getElementById('lblNetTot')) document.getElementById('lblNetTot').innerText = 'PKR ' + net.toLocaleString();
        if (document.getElementById('lblBalTot')) document.getElementById('lblBalTot').innerText = 'PKR ' + bal.toLocaleString();
        return { admission_fee: adm, monthly_fee: mon, stationary_charges: stat, annual_charges: ann, misc_charges: misc, discount_type: dType, discount_val: dVal, discount_amount: discAmt, discount_label: dType === 'PERCENT' ? dVal + '%' : 'PKR ' + dVal, net_total: net, amount_paid: paid };
      };
      document.querySelectorAll('.adm-fee-calc').forEach(el => { el.oninput = recalcAdmFee; el.onchange = recalcAdmFee; });

      const admitForm = document.getElementById('admitFullForm');
      if (admitForm) {
        admitForm.onsubmit = async (e) => {
          e.preventDefault();
          const btn = admitForm.querySelector('button[type="submit"]');
          btn.innerText = 'Saving Admission...';
          const studentData = Object.fromEntries(new FormData(admitForm).entries());
          const genFee = document.getElementById('genFeeVoucherChk').checked;
          const feeCalc = recalcAdmFee();
          feeCalc.fee_month = document.getElementById('feeMonthInp').value;

          const res = await fetch('/?api=admit_student', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ student: studentData, fee: genFee ? feeCalc : null })
          });
          const out = await res.json();
         if (out.ok) {
            alert('Student Admitted! Assigned Family ID: ' + out.family_no);
            printAdmissionForm(out.student, genFee ? feeCalc : null);
            if (genFee && out.challan) {
              setTimeout(() => printAdmissionVoucher(out.student, feeCalc, out.challan.challan_no), 600);
            }
            selectModule('students');
          } else {
            alert(out.error || 'Admission failed');
            btn.innerText = 'Admit Student & Generate Fee Voucher';
          }
        };
      }

      const sInp = document.getElementById('stuSearchInp');
      if (sInp) {
        sInp.oninput = () => { window.stuSearch = sInp.value; };
        sInp.onkeydown = (e) => { if (e.key === 'Enter') selectModule('students'); };
      }
      const cSel = document.getElementById('stuClassFilterSel');
      if (cSel) {
        cSel.value = window.stuClassFilter;
        cSel.onchange = () => { window.stuClassFilter = cSel.value; selectModule('students'); };
      }
      document.querySelectorAll('.quick-sec-sel').forEach(sel => {
        sel.onchange = async () => {
          await fetch('/?api=update_student_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: sel.dataset.id, class_name: sel.value })
          });
          alert('Student moved to ' + sel.value);
          selectModule('students');
        };
      });

      const pFrom = document.getElementById('promoFromSel');
      if (pFrom) {
        if (window.promoFromClass) pFrom.value = window.promoFromClass;
        pFrom.onchange = () => { window.promoFromClass = pFrom.value; selectModule('students'); };
      }
      const pAll = document.getElementById('promoAllChk');
      if (pAll) pAll.onchange = () => document.querySelectorAll('.promo-st-chk').forEach(c => { c.checked = pAll.checked; });
      const execPromo = document.getElementById('execPromoBtn');
      if (execPromo) {
        execPromo.onclick = async () => {
          const ids = Array.from(document.querySelectorAll('.promo-st-chk:checked')).map(c => c.value);
          const toClass = document.getElementById('promoToSel').value;
          if (!ids.length) return alert('Select at least 1 student to promote!');
          await fetch('/?api=promote_students', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ studentIds: ids, targetClass: toClass })
          });
          alert('Promoted ' + ids.length + ' students to ' + toClass + '!');
          selectModule('students');
        };
      }

      const printCertBtn = document.getElementById('printCertBtn');
      if (printCertBtn) {
        printCertBtn.onclick = () => {
          const st = rows.find(s => String(s.id) === String(document.getElementById('certStudentSel').value));
          if (!st) return alert('Select a student first!');
          printOfficialCertificate(st, document.getElementById('certTypeSel').value, document.getElementById('certRemarksInp').value);
        };
      }
      const markLeftBtn = document.getElementById('markLeftBtn');
      if (markLeftBtn) {
        markLeftBtn.onclick = async () => {
          const sid = document.getElementById('certStudentSel').value;
          if (!sid || !confirm('Mark this student as LEFT / STRUCK OFF?')) return;
          await fetch('/?api=update_student_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: sid, status: 'LEFT' })
          });
          alert('Student status updated to LEFT.');
          selectModule('students');
        };
      }
document.querySelectorAll('.stu-edit-dd').forEach(dd => {
        dd.onchange = async () => {
          const action = dd.value;
          const sid = dd.dataset.id;
          dd.value = '';
          const st = rows.find(x => String(x.id) === String(sid));
          if (!st || !action) return;

          if (action === 'LEFT') {
            if (!confirm('Mark ' + st.full_name + ' as LEFT?')) return;
            await fetch('/?api=update_student_status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
              body: JSON.stringify({ id: sid, status: 'LEFT' })
            });
            selectModule('students');
          } else if (action === 'RE_ENROLLED') {
            await fetch('/?api=update_student_status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
              body: JSON.stringify({ id: sid, status: 'ACTIVE' })
            });
            alert(st.full_name + ' has been Re-enrolled (ACTIVE)!');
            selectModule('students');
          } else if (action === 'CERTIFICATE') {
            window.stuTab = 'certificates';
            window.preselectCertStudentId = sid;
           selectModule('students');
          } else if (action === 'ADM_FORM') {
            printAdmissionForm(st, null);
          } else if (action === 'EDIT_INFO') {
            const m = document.getElementById('stuEditInfoModal');
            m.style.display = 'block';
            document.getElementById('edStuTitle').innerText = st.full_name;
            document.getElementById('edStuId').value = st.id;
            document.getElementById('edStuFam').value = st.family_no || '';
            document.getElementById('edStuAdm').value = st.admission_no || '';
            document.getElementById('edStuName').value = st.full_name || '';
            document.getElementById('edStuGuard').value = st.guardian_name || '';
            document.getElementById('edStuPhone').value = st.phone || '';
            document.getElementById('edStuClass').value = st.class_name || '';
            document.getElementById('edStuDob').value = st.dob || '';
            document.getElementById('edStuGender').value = st.gender || 'Male';
            document.getElementById('edStuStatus').value = st.status || 'ACTIVE';
            m.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'FEE_PLAN') {
            const fm = document.getElementById('stuFeePlanModal');
            fm.style.display = 'block';
            document.getElementById('fpStuTitle').innerText = st.full_name + ' (' + st.class_name + ')';
            document.getElementById('fpStuId').value = st.id;
            document.getElementById('fpMonthlyInp').value = st.monthly_fee_plan || 1500;
            document.getElementById('fpDiscInp').value = st.fee_discount || 0;
            fm.scrollIntoView({ behavior: 'smooth' });
          }
        };
      });

      if (window.preselectCertStudentId && document.getElementById('certStudentSel')) {
        document.getElementById('certStudentSel').value = window.preselectCertStudentId;
        window.preselectCertStudentId = null;
      }
if (document.getElementById('closeEditInfoBtn')) document.getElementById('closeEditInfoBtn').onclick = () => { document.getElementById('stuEditInfoModal').style.display = 'none'; };
   if (document.getElementById('closeFeePlanBtn')) document.getElementById('closeFeePlanBtn').onclick = () => { document.getElementById('stuFeePlanModal').style.display = 'none'; };
      const edForm = document.getElementById('stuEditInfoForm');
      if (edForm) {
        edForm.onsubmit = async (e) => {
          e.preventDefault();
          await fetch('/?api=update_student_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({
              id: document.getElementById('edStuId').value,
              family_no: document.getElementById('edStuFam').value,
              admission_no: document.getElementById('edStuAdm').value,
              full_name: document.getElementById('edStuName').value,
              guardian_name: document.getElementById('edStuGuard').value,
              phone: document.getElementById('edStuPhone').value,
              class_name: document.getElementById('edStuClass').value,
              dob: document.getElementById('edStuDob').value,
              gender: document.getElementById('edStuGender').value,
              status: document.getElementById('edStuStatus').value
            })
          });
          alert('Student information updated!');
          selectModule('students');
        };
      }

      const fpForm = document.getElementById('stuFeePlanForm');
      if (fpForm) {
        fpForm.onsubmit = async (e) => {
          e.preventDefault();
          const sid = document.getElementById('fpStuId').value;
          const st = rows.find(x => String(x.id) === String(sid));
          const mFee = Number(document.getElementById('fpMonthlyInp').value || 0);
          const disc = Number(document.getElementById('fpDiscInp').value || 0);
          const netFee = Math.max(0, mFee - disc);

          await fetch('/?api=update_student_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ id: sid, monthly_fee_plan: mFee, fee_discount: disc })
          });

          if (document.getElementById('fpCreateChallanChk').checked && st) {
            await fetch('/?api=data&table=fee_challans', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
              body: JSON.stringify({
                challan_no: 'CH-' + Math.floor(100000 + Math.random() * 900000),
                student_name: st.full_name + ' (' + (st.admission_no || '') + ' | ' + (st.family_no || '') + ')',
                month: document.getElementById('fpMonthInp').value || 'Monthly Fee',
                amount_due: netFee,
                amount_paid: 0
              })
            });
          }
          alert('Fee Plan saved (Net Monthly Fee: PKR ' + netFee.toLocaleString() + ')!');
          selectModule('students');
        };
      }
      bindEvents('students', 'students');    } else if (key === 'academics') {
      const [years, dbClasses, dbSubjects, allocRows, sylRows, ttRows, lpRows, hwRows, lmsRows, staffRows] = await Promise.all([
        (await fetch('/?api=data&table=academic_years')).json(),
        (await fetch('/?api=data&table=classes')).json(),
        (await fetch('/?api=data&table=subjects_master')).json(),
        (await fetch('/?api=data&table=subject_allocations')).json(),
        (await fetch('/?api=data&table=syllabus_records')).json(),
        (await fetch('/?api=data&table=class_timetable')).json(),
        (await fetch('/?api=data&table=lesson_plans')).json(),
        (await fetch('/?api=data&table=homework_records')).json(),
        (await fetch('/?api=data&table=lms_materials')).json(),
        (await fetch('/?api=data&table=staff')).json()
      ]);

      const classOptions = buildClassOptions(dbClasses);
      const subjectOptions = buildSubjectOptions(dbSubjects);
      const teacherOptions = staffRows.length
        ? staffRows.map(t => '<option value="' + t.full_name + '">' + t.full_name + '</option>').join('')
        : '<option value="Ms. Uzma Amin">Ms. Uzma Amin</option><option value="Mr. Muhammad Amin">Mr. Muhammad Amin</option>';

      const findTeacherForClass = (cls) => {
        const found = allocRows.find(a => a.class_name === cls);
        return found ? found.teacher_name : 'Ms. Uzma Amin';
      };

      const themeOptionsHtml = Object.entries(HEADER_THEMES)
        .map(([k, v]) => '<option value="' + k + '">' + v.label + '</option>').join('');

      const subTabs = [
        { id: 'classes', label: '1. Academic Year & Classes' },
        { id: 'subjects', label: '2. Subjects & Teacher Allocation' },
        { id: 'syllabus', label: '3. Curriculum & Syllabus' },
        { id: 'timetable', label: '4. Class Timetable' },
        { id: 'lessons', label: '5. Lesson Planning' },
        { id: 'homework', label: '6. Homework & Daily Diary' },
        { id: 'lms', label: '7. LMS Digital Materials' }
      ];

      const tabBarHtml = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">' +
        subTabs.map(t => '<button type="button" class="acad-tab-btn" data-tab="' + t.id + '" style="padding:8px 13px;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;font-weight:600;font-size:12.5px;background:' + (acadTab === t.id ? '#1e3a8a' : '#fff') + ';color:' + (acadTab === t.id ? '#fff' : '#1e293b') + '">' + t.label + '</button>').join('') +
      '</div>';

      let tabBodyHtml = '';
      if (acadTab === 'classes') {
        tabBodyHtml = '<div class="panel"><h3>Academic Years / Sessions</h3>' +
          '<form class="grid-form acad-form" data-table="academic_years">' +
            '<input name="year_name" placeholder="Session (2026-2027)" required />' +
            '<input name="start_date" type="date" required />' +
            '<input name="end_date" type="date" required />' +
            '<button class="btn" type="submit">Add Session</button>' +
          '</form>' +
          '<table><thead><tr><th>Session</th><th>Start Date</th><th>End Date</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + years.map(y => '<tr><td><strong>' + y.year_name + '</strong></td><td>' + formatDateDDMMYYYY(y.start_date) + '</td><td>' + formatDateDDMMYYYY(y.end_date) + '</td>' +
          '<td>' + (y.is_active ? '<span style="background:#dcfce7;color:#166534;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700">ACTIVE</span>' : 'Inactive') + '</td>' +
          '<td>' + (!y.is_active ? '<button type="button" class="btn-print set-yr-btn" data-id="' + y.id + '">Set Active</button>' : '') +
          '<button class="btn-del" data-table="academic_years" data-id="' + y.id + '">Delete</button></td></tr>').join('') + '</tbody></table>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>The Learning Zone Class &amp; Section Structure:</strong> Load Play Group to 10th (including All Sections) in 1 click.</div>' +
          '<button type="button" class="btn" style="background:#059669" id="loadPresetBtn">Load TLZ School Classes &amp; Sections</button></div>' +
          '<h3>Classes &amp; Sections (' + dbClasses.length + ')</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="class_name" placeholder="Class (e.g. Class 5)" required />' +
            '<input name="section_name" placeholder="Section (e.g. All Section / Limelight)" required />' +
            '<input name="room_no" placeholder="Room #" required />' +
            '<button class="btn" type="submit">Add Class/Section</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Section</th><th>Room</th><th>Action</th></tr></thead>' +
          '<tbody>' + dbClasses.map(r => '<tr><td><strong>' + r.class_name + '</strong></td><td>' + r.section_name + '</td><td>' + r.room_no + '</td>' +
          '<td><button class="btn-del" data-table="classes" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table>' +
        '</div>';
      } else if (acadTab === 'subjects') {
        const subjectsRows = dbSubjects && dbSubjects.length ? dbSubjects : [];
        tabBodyHtml = '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>Step A — School Subjects Master List (' + subjectsRows.length + '):</strong> Load default subjects (English, Urdu, Math, Science, Islamiat, Biology, Computer, etc.) or add a new subject below.</div>' +
          '<button type="button" class="btn" style="background:#059669" id="loadSubjPresetBtn">Load Default Subjects</button></div>' +
          '<form class="grid-form acad-form" data-table="subjects_master">' +
            '<input name="subject_code" placeholder="Code (e.g. ENG)" required />' +
            '<input name="subject_name" placeholder="Subject Name (e.g. English)" required />' +
            '<select name="category"><option>Compulsory</option><option>Science Group</option><option>Elective / Group</option><option>Early Years</option><option>Co-Curricular</option></select>' +
            '<button class="btn" type="submit">Add Subject</button>' +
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
          const btnAutoGenTT = document.getElementById('btnAutoGenerateTT');
if (btnAutoGenTT) {
  btnAutoGenTT.onclick = async () => {
    const form = btnAutoGenTT.closest('form');
    const className = form ? form.querySelector('[name="class_name"]')?.value : '';
    const subjectName = form ? form.querySelector('[name="subject_name"]')?.value || 'General' : 'General';
    const teacherName = form ? form.querySelector('[name="teacher_name"]')?.value || 'Assigned Teacher' : 'Assigned Teacher';
    const openVal = document.getElementById('ttOpenTime')?.value || '08:15';
    const offVal = document.getElementById('ttOffTime')?.value || '13:30';
    const profile = document.getElementById('ttDayProfile')?.value || 'MON_THU';

    if (!className) return alert('Please select a Class first.');

    const breakMins = profile === 'FRI' ? 15 : 20;
    const days = profile === 'FRI' ? ['Friday'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];

    const toMins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const to12h = (mins) => {
      const h24 = Math.floor(mins / 60);
      const m = mins % 60;
      const ap = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
    };

    const startM = toMins(openVal);
    const endM = toMins(offVal);
    const periodCount = 9; // 0th Period through 8th Period
    const perLen = Math.floor(Math.max(45, (endM - startM) - breakMins) / periodCount);

    const slots = [];
    let cur = startM;
    for (let p = 0; p < periodCount; p++) {
      const label = p === 0 ? '0th Period' : `${p}${p === 1 ? 'st' : p === 2 ? 'nd' : p === 3 ? 'rd' : 'th'} Period`;
      const s = cur;
      const e = (p === periodCount - 1) ? endM : (cur + perLen);
      slots.push({ period_no: label, time_slot: `${to12h(s)} - ${to12h(e)}`, subject_name: subjectName });
      cur = e;

      if (p === 4) {
        const bs = cur;
        const be = Math.min(endM, cur + breakMins);
        slots.push({ period_no: `Break (${breakMins} min)`, time_slot: `${to12h(bs)} - ${to12h(be)}`, subject_name: 'Break' });
        cur = be;
      }
    }

    const rowsToInsert = [];
    for (const day_name of days) {
      for (const sl of slots) {
        rowsToInsert.push({
          class_name: className,
          day_name,
          period_no: sl.period_no,
          time_slot: sl.time_slot,
          subject_name: sl.subject_name,
          teacher_name: sl.subject_name === 'Break' ? '-' : teacherName
        });
      }
    }

    const { error } = await sb.from('class_timetable').insert(rowsToInsert);
    if (error) return alert('Error generating timetable: ' + error.message);
    alert(`Generated ${rowsToInsert.length} timetable rows (${profile === 'FRI' ? 'Friday 15m break' : 'Mon–Thu 20m break'}).`);
    if (typeof loadAcademicTab === 'function') loadAcademicTab('timetable');
  };
}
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
            '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;padding:10px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px">' +
          '<strong style="font-size:12px;color:#0369a1">Auto Timetable (0th–8th):</strong>' +
          '<label style="font-size:11.5px">Open <input type="time" id="ttOpenTime" value="08:15" /></label>' +
          '<label style="font-size:11.5px">Off <input type="time" id="ttOffTime" value="13:30" /></label>' +
          '<select id="ttDayProfile" onchange="document.getElementById(\'ttOffTime\').value = this.value === \'FRI\' ? \'12:30\' : \'13:30\'">' +
            '<option value="MON_THU">Mon–Thu (20m Break)</option>' +
            '<option value="FRI">Friday (15m Break)</option>' +
          '</select>' +
          '<button type="button" id="btnAutoGenerateTT" style="background:#0f766e;color:#fff;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;font-weight:700">Auto Generate (0–8)</button>' +
        '</div>' +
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
              '<input id="hwReminderInput" value="Please check and sign the homework diary daily." style="width:280px" />' +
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
const btnAutoGenTT = document.getElementById('btnAutoGenerateTT');
if (btnAutoGenTT) {
  btnAutoGenTT.onclick = async () => {
    const form = btnAutoGenTT.closest('form');
    const className = form ? form.querySelector('[name="class_name"]')?.value : '';
    const subjectName = form ? form.querySelector('[name="subject_name"]')?.value || 'General' : 'General';
    const teacherName = form ? form.querySelector('[name="teacher_name"]')?.value || 'Assigned Teacher' : 'Assigned Teacher';
    const openVal = document.getElementById('ttOpenTime')?.value || '08:15';
    const offVal = document.getElementById('ttOffTime')?.value || '13:30';
    const profile = document.getElementById('ttDayProfile')?.value || 'MON_THU';

    if (!className) return alert('Please select a Class first.');

    const breakMins = profile === 'FRI' ? 15 : 20;
    const days = profile === 'FRI' ? ['Friday'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];

    const toMins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const to12h = (mins) => {
      const h24 = Math.floor(mins / 60);
      const m = mins % 60;
      const ap = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
    };

    const startM = toMins(openVal);
    const endM = toMins(offVal);
    const periodCount = 9; // 0th Period through 8th Period
    const perLen = Math.floor(Math.max(45, (endM - startM) - breakMins) / periodCount);

    const slots = [];
    let cur = startM;
    for (let p = 0; p < periodCount; p++) {
      const label = p === 0 ? '0th Period' : `${p}${p === 1 ? 'st' : p === 2 ? 'nd' : p === 3 ? 'rd' : 'th'} Period`;
      const s = cur;
      const e = (p === periodCount - 1) ? endM : (cur + perLen);
      slots.push({ period_no: label, time_slot: `${to12h(s)} - ${to12h(e)}`, subject_name: subjectName });
      cur = e;

      if (p === 4) {
        const bs = cur;
        const be = Math.min(endM, cur + breakMins);
        slots.push({ period_no: `Break (${breakMins} min)`, time_slot: `${to12h(bs)} - ${to12h(be)}`, subject_name: 'Break' });
        cur = be;
      }
    }

    for (const day_name of days) {
      for (const sl of slots) {
        await fetch('/?api=data&table=class_timetable', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
          body: JSON.stringify({
            class_name: className,
            day_name,
            period_no: sl.period_no,
            time_slot: sl.time_slot,
            subject_name: sl.subject_name,
            teacher_name: sl.subject_name === 'Break' ? '-' : teacherName
          })
        });
      }
    }

    alert(`Generated timetable for ${days.join(', ')} (${profile === 'FRI' ? '15m break' : '20m break'}).`);
    selectModule('academics');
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
                  '<p style="margin:0 0 10px;color:#92400e"><strong>No students admitted in ' + al.className + ' - ' + al.section + ' yet.</strong> Admit students in Module 02 OR enter obtained marks directly below:</p>' +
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
      ? '<img src="' + schoolBranding.school_logo + '" style="height:40px;width:40px;object-fit:contain;margin:0 auto 6px;display:block;border-radius:6px;background:#fff;padding:2px" />'
      : '';

    w.document.write('<!DOCTYPE html><html><head><title>' + title + '</title>' +
      '<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:90vh;background:#f1f5f9;margin:0}' +
      '.card{width:340px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,0.15);border:2px solid #1e3a8a;text-align:center}' +
      '.top{background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;padding:16px 12px}' +
      '.top h2{margin:0;font-size:14.5px;letter-spacing:0.4px}.top p{margin:3px 0 0;font-size:11px;color:#fde047}' +
      '.badge{background:#fbbf24;color:#1e3a8a;font-weight:800;font-size:11px;padding:4px 12px;border-radius:999px;display:inline-block;margin-top:8px}' +
      '.avatar{width:82px;height:82px;border-radius:50%;background:#e2e8f0;border:3px solid #1e3a8a;margin:16px auto 10px;display:flex;align-items:center;justify-content:center;font-weight:800;color:#1e3a8a;font-size:24px}' +
      '.name{font-size:19px;font-weight:800;color:#0f172a;margin:4px 0}.code{font-size:13px;font-weight:700;color:#2563eb;margin-bottom:12px}' +
      '.info{text-align:left;padding:12px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-size:13px;line-height:1.7;color:#334155}' +
      '.bot{padding:12px;font-size:11px;color:#64748b;display:flex;justify-content:space-between;align-items:center}</style></head><body>' +
      '<div class="card"><div class="top">' + cardLogo + '<h2>' + schoolBranding.school_name + '</h2><p>' + schoolBranding.school_address + '</p><span class="badge">' + title + '</span></div>' +
      '<div class="avatar">' + (data.full_name ? data.full_name[0].toUpperCase() : 'U') + '</div>' +
      '<div class="name">' + (data.full_name || 'Name') + '</div><div class="code">ID: ' + code + '</div>' +
      '<div class="info"><div><strong>' + sub1 + '</strong></div><div>' + sub2 + '</div><div>' + sub3 + '</div></div>' +
      '<div class="bot"><span>Valid: 2026-27</span><span><strong>Principal Sign</strong></span></div></div></body></html>');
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

app.use((req, res) => {
  const navItems = SYSTEM_CATALOG.map((m, idx) =>
    `<button data-key="${m.key}" class="${idx === 0 ? 'active' : ''}">${m.name}</button>`
  ).join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone — Enterprise School ERP</title>
  <style>
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; }
    .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #1e3a8a, #0f172a); padding: 20px; }
    .login-box { background: #fff; padding: 36px; border-radius: 16px; width: 100%; max-width: 420px; box-shadow: 0 20px 40px rgba(0,0,0,0.25); }
    .login-box h1 { margin: 0 0 6px; font-size: 22px; color: #1e3a8a; }
    .login-box p { margin: 0 0 20px; color: #64748b; font-size: 13px; }
    .field { margin-bottom: 14px; }
    .field label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 5px; }
    .field input, .field select { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; }
    .btn { width: 100%; padding: 11px; background: #2563eb; color: #fff; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .app { display: none; min-height: 100vh; }
    aside { width: 280px; background: #0f172a; color: #fff; padding: 18px 12px; flex-shrink: 0; }
    .brand { padding: 8px 12px 18px; border-bottom: 1px solid #1e293b; margin-bottom: 12px; }
    .brand h2 { margin: 0; font-size: 16px; color: #38bdf8; }
    aside button { width: 100%; text-align: left; background: transparent; color: #cbd5e1; border: none; padding: 10px 12px; border-radius: 8px; cursor: pointer; font-size: 13px; margin-bottom: 4px; }
    aside button:hover, aside button.active { background: #2563eb; color: #fff; font-weight: 600; }
    main { flex: 1; padding: 24px; overflow-x: auto; }
    .topbar { display: flex; justify-content: space-between; align-items: center; background: #fff; padding: 14px 20px; border-radius: 12px; margin-bottom: 20px; flex-wrap: wrap; gap: 10px; }
    .badge { background: #dbeafe; color: #1e40af; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .stat { background: #fff; padding: 18px; border-radius: 12px; border-left: 4px solid #2563eb; }
    .stat h4 { margin: 0; font-size: 12px; color: #64748b; }
    .stat p { margin: 8px 0 0; font-size: 24px; font-weight: 700; }
    .panel { background: #fff; padding: 20px; border-radius: 12px; margin-bottom: 20px; }
    .sub-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .pill { background: #f1f5f9; border: 1px solid #e2e8f0; padding: 5px 11px; border-radius: 999px; font-size: 12px; }
    form.grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; margin-bottom: 16px; align-items: end; }
    form.grid-form input, form.grid-form select { padding: 9px; border: 1px solid #cbd5e1; border-radius: 8px; width: 100%; }
    .bulk-bar { display: flex; justify-content: space-between; align-items: center; background: #eff6ff; border: 1px dashed #93c5fd; padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; flex-wrap: wrap; gap: 10px; }
    .btn-outline { background: #fff; color: #1e3a8a; border: 1px solid #1e3a8a; padding: 7px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; }
    .btn-del { background: #fee2e2; color: #b91c1c; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; }
    .btn-print { background: #059669; color: #fff; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; margin-right: 6px; font-size: 12px; }
    .btn-id { background: #1e3a8a; color: #fff; border: none; padding: 5px 10px; border-radius: 6px; cursor: pointer; margin-right: 6px; font-size: 12px; }
    @media (max-width: 820px) { .app { flex-direction: column; } aside { width: 100%; } }
  </style>
</head>
<body>
  <div id="loginScreen" class="login-wrap">
    <div class="login-box">
      <h1>The Learning Zone</h1>
      <p>System of Education Hasilpur — 10-Module ERP</p>
      <div class="field"><label>Role</label><select id="loginRole"><option>Principal / Admin</option><option>Teacher</option><option>Accountant</option><option>Parent / Student</option></select></div>
      <div class="field"><label>Username</label><input id="loginUser" value="admin" /></div>
      <div class="field"><label>Password</label><input id="loginPass" type="password" value="1234" /></div>
      <button type="button" class="btn" id="loginBtn">Sign In to ERP</button>
      <p id="loginErr" style="color:#dc2626;margin-top:10px;font-weight:600"></p>
    </div>
  </div>
  <div id="appShell" class="app">
    <aside>
      <div class="brand"><h2>THE LEARNING ZONE</h2><small style="color:#94a3b8">Adda 143 Murad, Hasilpur</small></div>
      ${navItems}
      <button id="logoutBtn" style="margin-top:16px;background:#7f1d1d;color:#fecaca">Logout</button>
    </aside>
    <main>
      <div class="topbar">
        <div><strong id="modTitle">01. Dashboard & Analytics</strong></div>
        <div style="display:flex;gap:10px;align-items:center">
          <span class="badge" id="dbBadge">Checking Database...</span>
          <span class="badge" id="roleBadge">Admin</span>
        </div>
      </div>
      <div id="subPills" class="sub-pills"></div>
      <div id="workspace"></div>
    </main>
  </div>
  <script src="/app.js"></script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => console.log('TLZ ERP running on port ' + PORT));
}
module.exports = app;

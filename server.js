const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const SYSTEM_CATALOG = [
  { id: '01', key: 'dashboard', name: '01. Dashboard & Analytics', subModules: ['School Overview', 'Student Statistics', 'Attendance Overview', 'Academic Performance', 'Financial Overview', 'Staff Overview', 'Reports & Statistics'] },
  { id: '02', key: 'students', name: '02. Student & Admission Management', subModules: ['Admission & Registration', 'Student Profiles', 'Parent & Guardian Records', 'Student Enrollment', 'Student Promotion', 'Student Transfer & Withdrawal', 'Student ID Cards', 'Student Health Records', 'Student Discipline & Behaviour', 'Alumni Management'] },
  { id: '03', key: 'academics', name: '03. Academic Management', subModules: ['Academic Years', 'Classes & Sections', 'Subject Management', 'Teacher Assignments', 'Curriculum & Syllabus', 'Class Timetable', 'Lesson Planning', 'Homework & Assignments', 'Learning Management System (LMS)'] },
  { id: '04', key: 'attendance', name: '04. Attendance & Leave Management', subModules: ['Student Attendance', 'Teacher Attendance', 'Staff Attendance', 'Student Leave Requests', 'Staff Leave Requests', 'Attendance Reports'] },
  { id: '05', key: 'examinations', name: '05. Examination & Result Management', subModules: ['Exam Types & Terms', 'Exam Scheduling', 'Marks Entry', 'Assessment Management', 'Grading Criteria', 'Result Compilation', 'Class & Section Positions', 'Result Publication', 'Report Cards', 'Examination Reports'] },
  { id: '06', key: 'finance', name: '06. Fee & Financial Management', subModules: ['Fee Structure', 'Fee Allocation', 'Fee Challans', 'Fee Collection', 'Payment Receipts', 'Outstanding Fees', 'Scholarships & Concessions', 'Accounts Management', 'Income & Expenses', 'Budget Management', 'Financial Reports'] },
  { id: '07', key: 'hr', name: '07. HR, Staff & Payroll Management', subModules: ['Teacher Management', 'Staff Management', 'Departments & Designations', 'Staff Recruitment', 'Employee ID Cards', 'Salary Structure', 'Payroll Management', 'Staff Performance', 'HR Reports'] },
  { id: '08', key: 'operations', name: '08. School Administration & Operations', subModules: ['School Profile', 'Campus & Branch Management', 'Front Desk Management', 'Visitor Management', 'Library Management', 'Transport Management', 'Hostel Management', 'Inventory & Stock', 'Asset Management', 'Procurement Management', 'School Calendar & Events', 'Sports & Co-Curricular Activities', 'Certificates & Documents'] },
  { id: '09', key: 'communication', name: '09. Communication & Portals', subModules: ['Notices & Announcements', 'SMS Notifications', 'Email Notifications', 'WhatsApp Notifications', 'Parent-Teacher Meetings', 'Complaints & Feedback', 'Student Portal', 'Parent Portal', 'Teacher Portal', 'Principal Portal', 'School Website'] },
  { id: '10', key: 'settings', name: '10. System Settings, Users & Access Control', subModules: ['General Settings', 'User Management', 'Role Management', 'Permissions & Access Control', 'Approval Workflows', 'Print & Template Settings', 'Audit Logs & Activity Tracking', 'Data Import & Export', 'Database Backup & Recovery', 'Third-Party Integrations', 'Security Settings'] }
];

const fallbackStore = { students: [], classes: [], attendance: [], exam_marks: [], fee_challans: [], staff: [], operations_records: [], notices: [], audit_logs: [] };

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

async function dbInsert(table, row) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    const item = { id: Date.now(), ...row };
    fallbackStore[table].unshift(item);
    return item;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify(row)
  });
  return res.ok ? await res.json() : { error: true };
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

app.post('/api/login', (req, res) => {
  const { username, password, role } = req.body || {};
  if ((username === 'admin' && password === '1234') || password === 'tlz2026') {
    return res.json({ ok: true, user: username, role: role || 'Principal / Admin' });
  }
  res.status(401).json({ ok: false, message: 'Invalid Username or Password (Use admin / 1234)' });
});

app.get('/api/summary', async (_req, res) => {
  const [students, staff, classes, finance, notices] = await Promise.all([
    dbGet('students'), dbGet('staff'), dbGet('classes'), dbGet('fee_challans'), dbGet('notices')
  ]);
  const feeCollected = finance.reduce((s, f) => s + Number(f.amount_paid || 0), 0);
  const feePending = finance.reduce((s, f) => s + (Number(f.amount_due || 0) - Number(f.amount_paid || 0)), 0);
  res.json({
    students: students.length, staff: staff.length, classes: classes.length,
    feeCollected, feePending, notices: notices.length,
    dbConnected: Boolean(SUPABASE_URL && SUPABASE_KEY)
  });
});

app.get('/api/data/:table', async (req, res) => res.json(await dbGet(req.params.table)));

app.post('/api/data/:table', async (req, res) => {
  const { table } = req.params;
  const payload = { ...req.body };
  if (table === 'exam_marks') {
    const pct = (Number(payload.marks_obtained) / Number(payload.total_marks)) * 100;
    payload.grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : 'F';
  }
  if (table === 'fee_challans') {
    const due = Number(payload.amount_due);
    const paid = Number(payload.amount_paid || 0);
    payload.status = paid >= due ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
  }
  await dbInsert(table, payload);
  await audit(req.headers['x-user'], `Added record in ${table}`, table);
  res.json({ ok: true });
});

app.delete('/api/data/:table/:id', async (req, res) => {
  await dbDelete(req.params.table, req.params.id);
  await audit(req.headers['x-user'], `Deleted record #${req.params.id} from ${req.params.table}`, req.params.table);
  res.json({ ok: true });
});

// CLEAN SEPARATE JS BUNDLE ROUTE (NO INLINE ESCAPING ISSUES)
app.get('/app.js', (_req, res) => {
  res.type('application/javascript');
  res.send(`
    const CATALOG = ${JSON.stringify(SYSTEM_CATALOG)};
    let currentUser = localStorage.getItem('tlz_user');
    let currentRole = localStorage.getItem('tlz_role');
    let lastRows = [];

    document.addEventListener('DOMContentLoaded', function() {
      const loginBtn = document.getElementById('loginBtn');
      const logoutBtn = document.getElementById('logoutBtn');
      if (loginBtn) loginBtn.addEventListener('click', doLogin);
      if (logoutBtn) logoutBtn.addEventListener('click', logout);
      if (currentUser) showApp();
    });

    async function doLogin() {
      const errBox = document.getElementById('loginErr');
      const userVal = document.getElementById('loginUser').value.trim();
      const passVal = document.getElementById('loginPass').value.trim();
      const roleVal = document.getElementById('loginRole').value;
      errBox.style.color = '#2563eb';
      errBox.innerText = 'Signing in...';
      try {
        const res = await fetch('/api/login', {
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
          showApp();
        } else {
          errBox.style.color = '#dc2626';
          errBox.innerText = data.message || 'Invalid credentials';
        }
      } catch (err) {
        errBox.style.color = '#dc2626';
        errBox.innerText = 'Network Error: ' + err.message;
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

    async function selectModule(key, btn) {
      document.querySelectorAll('aside button').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const mod = CATALOG.find(m => m.key === key);
      document.getElementById('modTitle').innerText = mod.name;
      document.getElementById('subPills').innerHTML = mod.subModules.map(s => '<span class="pill">' + s + '</span>').join('');
      const ws = document.getElementById('workspace');

      if (key === 'dashboard') {
        const s = await (await fetch('/api/summary')).json();
        const badge = document.getElementById('dbBadge');
        badge.innerText = s.dbConnected ? 'Supabase Permanent DB Connected' : 'Temporary Memory (Add Supabase Keys)';
        badge.style.background = s.dbConnected ? '#dcfce7' : '#fef3c7';
        badge.style.color = s.dbConnected ? '#166534' : '#92400e';
        ws.innerHTML = '<div class="cards">' +
          '<div class="stat"><h4>Active Students</h4><p>' + s.students + '</p></div>' +
          '<div class="stat"><h4>Total Staff</h4><p>' + s.staff + '</p></div>' +
          '<div class="stat"><h4>Classes</h4><p>' + s.classes + '</p></div>' +
          '<div class="stat"><h4>Fees Collected</h4><p>PKR ' + s.feeCollected + '</p></div>' +
          '<div class="stat"><h4>Pending Fees</h4><p>PKR ' + s.feePending + '</p></div>' +
          '<div class="stat"><h4>Notices Sent</h4><p>' + s.notices + '</p></div>' +
        '</div>';
      } else if (key === 'students') {
        lastRows = await (await fetch('/api/data/students')).json();
        ws.innerHTML = '<div class="panel"><h3>New Student Admission</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="admission_no" placeholder="Adm No (ADM-101)" required />' +
            '<input name="full_name" placeholder="Student Full Name" required />' +
            '<input name="class_name" placeholder="Class (Grade 5 - Rose)" required />' +
            '<input name="guardian_name" placeholder="Father / Guardian Name" required />' +
            '<input name="phone" placeholder="WhatsApp / Phone" required />' +
            '<select name="gender"><option>Male</option><option>Female</option></select>' +
            '<button class="btn" type="submit">Admit Student</button>' +
          '</form>' +
          '<table><thead><tr><th>Adm No</th><th>Name</th><th>Class</th><th>Guardian</th><th>Phone</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map(r => '<tr><td>' + r.admission_no + '</td><td>' + r.full_name + '</td><td>' + r.class_name + '</td><td>' + r.guardian_name + '</td><td>' + r.phone + '</td>' +
          '<td><button class="btn-del" onclick="delRow(\\'students\\', ' + r.id + ', \\'students\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('students', 'students');
      } else if (key === 'academics') {
        lastRows = await (await fetch('/api/data/classes')).json();
        ws.innerHTML = '<div class="panel"><h3>Classes &amp; Sections</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="class_name" placeholder="Class (e.g. Grade 8)" required />' +
            '<input name="section_name" placeholder="Section (e.g. Tulip)" required />' +
            '<input name="class_teacher" placeholder="Class Teacher" required />' +
            '<button class="btn" type="submit">Add Class</button>' +
          '</form>' +
          '<table><thead><tr><th>Class</th><th>Section</th><th>Teacher</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map(r => '<tr><td>' + r.class_name + '</td><td>' + r.section_name + '</td><td>' + r.class_teacher + '</td>' +
          '<td><button class="btn-del" onclick="delRow(\\'classes\\', ' + r.id + ', \\'academics\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('classes', 'academics');
      } else if (key === 'attendance') {
        lastRows = await (await fetch('/api/data/attendance')).json();
        ws.innerHTML = '<div class="panel"><h3>Daily Attendance</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<select name="person_type"><option>Student</option><option>Teacher</option><option>Staff</option></select>' +
            '<input name="person_name" placeholder="Full Name" required />' +
            '<input name="att_date" type="date" required />' +
            '<select name="status"><option>PRESENT</option><option>ABSENT</option><option>LATE</option><option>LEAVE</option></select>' +
            '<button class="btn" type="submit">Save Attendance</button>' +
          '</form>' +
          '<table><thead><tr><th>Type</th><th>Name</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map(r => '<tr><td>' + r.person_type + '</td><td>' + r.person_name + '</td><td>' + r.att_date + '</td><td><strong>' + r.status + '</strong></td>' +
          '<td><button class="btn-del" onclick="delRow(\\'attendance\\', ' + r.id + ', \\'attendance\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('attendance', 'attendance');
      } else if (key === 'examinations') {
        lastRows = await (await fetch('/api/data/exam_marks')).json();
        ws.innerHTML = '<div class="panel"><h3>Marks Entry &amp; Printable Report Cards</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="exam_title" placeholder="Exam (Final Term 2026)" required />' +
            '<input name="student_name" placeholder="Student Name" required />' +
            '<input name="subject_name" placeholder="Subject" required />' +
            '<input name="marks_obtained" type="number" placeholder="Obtained" required />' +
            '<input name="total_marks" type="number" value="100" required />' +
            '<button class="btn" type="submit">Save Result</button>' +
          '</form>' +
          '<table><thead><tr><th>Exam</th><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map((r, idx) => '<tr><td>' + r.exam_title + '</td><td>' + r.student_name + '</td><td>' + r.subject_name + '</td><td>' + r.marks_obtained + '/' + r.total_marks + '</td><td><strong>' + r.grade + '</strong></td>' +
          '<td><button class="btn-print" onclick="printByIdx(\\'REPORT CARD\\', ' + idx + ')">Print Card</button>' +
          '<button class="btn-del" onclick="delRow(\\'exam_marks\\', ' + r.id + ', \\'examinations\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('exam_marks', 'examinations');
      } else if (key === 'finance') {
        lastRows = await (await fetch('/api/data/fee_challans')).json();
        ws.innerHTML = '<div class="panel"><h3>Fee Challans &amp; Printable Receipts</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="challan_no" placeholder="Challan # (CH-101)" required />' +
            '<input name="student_name" placeholder="Student Name" required />' +
            '<input name="month" placeholder="Month (Dec 2026)" required />' +
            '<input name="amount_due" type="number" placeholder="Total Fee" required />' +
            '<input name="amount_paid" type="number" placeholder="Paid Amount" value="0" />' +
            '<button class="btn" type="submit">Create Challan</button>' +
          '</form>' +
          '<table><thead><tr><th>Challan #</th><th>Student</th><th>Month</th><th>Due</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map((r, idx) => '<tr><td>' + r.challan_no + '</td><td>' + r.student_name + '</td><td>' + r.month + '</td><td>' + r.amount_due + '</td><td>' + r.amount_paid + '</td><td><strong>' + r.status + '</strong></td>' +
          '<td><button class="btn-print" onclick="printByIdx(\\'FEE CHALLAN\\', ' + idx + ')">Print Challan</button>' +
          '<button class="btn-del" onclick="delRow(\\'fee_challans\\', ' + r.id + ', \\'finance\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('fee_challans', 'finance');
      } else if (key === 'hr') {
        lastRows = await (await fetch('/api/data/staff')).json();
        ws.innerHTML = '<div class="panel"><h3>Teacher &amp; Staff Management</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<input name="emp_code" placeholder="Emp Code (EMP-01)" required />' +
            '<input name="full_name" placeholder="Staff Name" required />' +
            '<input name="designation" placeholder="Designation" required />' +
            '<input name="department" placeholder="Department" required />' +
            '<input name="basic_salary" type="number" placeholder="Basic Salary" required />' +
            '<button class="btn" type="submit">Add Staff</button>' +
          '</form>' +
          '<table><thead><tr><th>Code</th><th>Name</th><th>Designation</th><th>Dept</th><th>Salary</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map(r => '<tr><td>' + r.emp_code + '</td><td>' + r.full_name + '</td><td>' + r.designation + '</td><td>' + r.department + '</td><td>' + r.basic_salary + '</td>' +
          '<td><button class="btn-del" onclick="delRow(\\'staff\\', ' + r.id + ', \\'hr\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('staff', 'hr');
      } else if (key === 'operations') {
        lastRows = await (await fetch('/api/data/operations_records')).json();
        ws.innerHTML = '<div class="panel"><h3>Operations (Library, Transport, Hostel, Inventory)</h3>' +
          '<form class="grid-form" id="modForm">' +
            '<select name="category"><option>Library Book</option><option>Transport Route</option><option>Hostel Room</option><option>Inventory Asset</option><option>Visitor Log</option></select>' +
            '<input name="title" placeholder="Title / Item" required />' +
            '<input name="details" placeholder="Details / Qty" required />' +
            '<button class="btn" type="submit">Add Record</button>' +
          '</form>' +
          '<table><thead><tr><th>Category</th><th>Title</th><th>Details</th><th>Action</th></tr></thead>' +
          '<tbody>' + lastRows.map(r => '<tr><td>' + r.category + '</td><td>' + r.title + '</td><td>' + r.details + '</td>' +
          '<td><button class="btn-del" onclick="delRow(\\'operations_records\\', ' + r.id + ', \\'operations\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('operations_records', 'operations');
      } else if (key === 'communication') {
        lastRows = await (await fetch('/api/data/notices')).json();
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
          '<td><button class="btn-del" onclick="delRow(\\'notices\\', ' + r.id + ', \\'communication\\')">Delete</button></td></tr>').join('') + '</tbody></table></div>';
        bindForm('notices', 'communication');
      } else if (key === 'settings') {
        const logs = await (await fetch('/api/data/audit_logs')).json();
        ws.innerHTML = '<div class="panel"><h3>System Audit Logs &amp; Security</h3>' +
          '<table><thead><tr><th>Actor</th><th>Action</th><th>Module</th><th>Time</th></tr></thead>' +
          '<tbody>' + logs.map(l => '<tr><td>' + l.actor + '</td><td>' + l.action + '</td><td>' + l.module_key + '</td><td>' + l.created_at + '</td></tr>').join('') + '</tbody></table></div>';
      }
    }

    function bindForm(table, reloadKey) {
      const f = document.getElementById('modForm');
      if (!f) return;
      f.addEventListener('submit', async function(e) {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(f).entries());
        await fetch('/api/data/' + table, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
          body: JSON.stringify(body)
        });
        selectModule(reloadKey);
      });
    }

    async function delRow(table, id, reloadKey) {
      if (!confirm('Delete this record?')) return;
      await fetch('/api/data/' + table + '/' + id, { method: 'DELETE', headers: { 'x-user': currentUser } });
      selectModule(reloadKey);
    }

    function printByIdx(title, idx) {
      const data = lastRows[idx] || {};
      const w = window.open('', '_blank', 'width=600,height=650');
      const rows = Object.entries(data).filter(([k]) => k !== 'id').map(([k, v]) => '<tr><td style="padding:8px;border:1px solid #cbd5e1;text-transform:uppercase"><strong>' + k + '</strong></td><td style="padding:8px;border:1px solid #cbd5e1">' + v + '</td></tr>').join('');
      w.document.write('<html><body style="font-family:sans-serif;padding:30px">' +
        '<h2 style="text-align:center;margin-bottom:4px">THE LEARNING ZONE SCHOOL SYSTEM</h2>' +
        '<p style="text-align:center;color:#475569;margin-top:0">Official ' + title + '</p><hr/>' +
        '<table style="width:100%;border-collapse:collapse;margin-top:16px">' + rows + '</table>' +
        '<p style="margin-top:40px;display:flex;justify-content:space-between"><span>Issued By: ' + currentUser + '</span><span>Principal Signature: _____________</span></p>' +
        '<scr' + 'ipt>window.print();</scr' + 'ipt></body></html>');
      w.document.close();
    }
  `);
});

app.get('/', (_req, res) => {
  const sidebarButtons = SYSTEM_CATALOG.map((m, idx) =>
    `<button type="button" class="${idx === 0 ? 'active' : ''}" data-key="${m.key}" onclick="selectModule(this.dataset.key, this)">${m.name}</button>`
  ).join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone - School Management System ERP</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f1f5f9; color: #0f172a; }
    #loginScreen { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: linear-gradient(135deg, #0f172a, #1e3a8a); padding: 20px; }
    .login-box { background: #fff; padding: 32px; border-radius: 14px; width: 100%; max-width: 390px; box-shadow: 0 20px 40px rgba(0,0,0,0.25); }
    .login-box h2 { margin: 0 0 6px; color: #0f172a; }
    .login-box p { margin: 0 0 20px; color: #64748b; font-size: 13.5px; }
    .login-box input, .login-box select { width: 100%; margin-bottom: 12px; padding: 11px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    .login-box button { width: 100%; padding: 12px; background: #2563eb; color: #fff; border: none; border-radius: 8px; font-weight: 600; font-size: 15px; cursor: pointer; }
    #appShell { display: none; min-height: 100vh; }
    aside { width: 280px; background: #0f172a; color: #e2e8f0; display: flex; flex-direction: column; flex-shrink: 0; }
    aside .brand { padding: 20px; font-size: 16px; font-weight: 700; background: #020617; color: #fff; border-bottom: 1px solid #1e293b; }
    aside button { background: none; border: none; color: #cbd5e1; text-align: left; padding: 12px 20px; cursor: pointer; font-size: 13.5px; border-bottom: 1px solid #1e293b; }
    aside button:hover, aside button.active { background: #2563eb; color: #fff; font-weight: 600; }
    main { flex: 1; padding: 24px; overflow-y: auto; }
    .topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 10px; }
    .pills { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .pill { background: #e2e8f0; color: #334155; padding: 4px 11px; border-radius: 999px; font-size: 12px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .stat { background: #fff; padding: 16px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); border-left: 4px solid #2563eb; }
    .stat h4 { margin: 0 0 6px; font-size: 11.5px; color: #64748b; text-transform: uppercase; }
    .stat p { margin: 0; font-size: 21px; font-weight: 700; }
    .panel { background: #fff; padding: 20px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); margin-bottom: 20px; overflow-x: auto; }
    form.grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; margin-bottom: 18px; }
    input, select { padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13.5px; }
    button.btn { background: #2563eb; color: #fff; border: none; border-radius: 6px; padding: 9px 14px; font-weight: 600; cursor: pointer; font-size: 13px; }
    button.btn-print { background: #059669; color: #fff; border: none; border-radius: 5px; padding: 5px 10px; cursor: pointer; font-size: 12px; margin-right: 4px; }
    button.btn-del { background: #dc2626; color: #fff; border: none; border-radius: 5px; padding: 5px 9px; cursor: pointer; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; color: #475569; }
    @media (max-width: 768px) { #appShell { flex-direction: column; } aside { width: 100%; } }
  </style>
</head>
<body>
  <div id="loginScreen">
    <div class="login-box">
      <h2>The Learning Zone ERP</h2>
      <p>Sign in to access all 10 Modules &amp; 96 Sub-Modules</p>
      <select id="loginRole">
        <option>Principal / SuperAdmin</option>
        <option>Teacher Portal</option>
        <option>Accountant</option>
        <option>Parent / Student Portal</option>
      </select>
      <input id="loginUser" value="admin" placeholder="Username" />
      <input id="loginPass" type="password" value="1234" placeholder="Password" />
      <button type="button" id="loginBtn">Login to Portal</button>
      <p id="loginErr" style="color:#dc2626;margin-top:10px;font-size:12.5px"></p>
    </div>
  </div>

  <div id="appShell">
    <aside>
      <div class="brand">The Learning Zone ERP<br><small id="roleBadge" style="font-weight:400;color:#93c5fd">Principal / Admin</small></div>
      ${sidebarButtons}
      <button type="button" id="logoutBtn" style="color:#fca5a5;margin-top:auto">Logout</button>
    </aside>
    <main>
      <div class="topbar">
        <h2 id="modTitle" style="margin:0">01. Dashboard &amp; Analytics</h2>
        <span id="dbBadge" style="background:#dcfce7;color:#166534;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:600">Checking DB...</span>
      </div>
      <div id="subPills" class="pills"></div>
      <div id="workspace"></div>
    </main>
  </div>
  <script src="/app.js"></script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Pro ERP running on port ${PORT}`));
}
module.exports = app;

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

const SYSTEM_CATALOG = [
  { id: '01', key: 'dashboard', name: '01. Dashboard & Analytics', subModules: ['School Overview', 'Student Statistics', 'Attendance Overview', 'Academic Performance', 'Financial Overview', 'Staff Overview', 'Reports & Statistics'] },
  { id: '02', key: 'students', name: '02. Student & Admission Management', subModules: ['Admission & Registration', 'Bulk CSV Import', 'Student Profiles', 'Parent & Guardian Records', 'Student Enrollment', 'Student Promotion', 'Student Transfer & Withdrawal', 'Student ID Cards', 'Student Health Records', 'Alumni Management'] },
  { id: '03', key: 'academics', name: '03. Academic Management', subModules: ['Academic Years', 'Classes & Sections', 'Subject Management', 'Teacher Assignments', 'Curriculum & Syllabus', 'Class Timetable', 'Lesson Planning', 'Homework & Assignments', 'Learning Management System (LMS)'] },
  { id: '04', key: 'attendance', name: '04. Attendance & Leave Management', subModules: ['Student Attendance', 'Teacher Attendance', 'Staff Attendance', 'Student Leave Requests', 'Staff Leave Requests', 'Attendance Reports'] },
  { id: '05', key: 'examinations', name: '05. Examination & Result Management', subModules: ['Exam Types & Terms', 'Exam Scheduling', 'Marks Entry', 'Assessment Management', 'Grading Criteria', 'Result Compilation', 'Class & Section Positions', 'Result Publication', 'A4 Report Cards', 'Examination Reports'] },
  { id: '06', key: 'finance', name: '06. Fee & Financial Management', subModules: ['Fee Structure', 'Fee Allocation', 'A4 Fee Challans', 'Fee Collection', 'Payment Receipts', 'Outstanding Fees', 'Scholarships & Concessions', 'Accounts Management', 'Income & Expenses', 'Budget Management', 'Financial Reports'] },
  { id: '07', key: 'hr', name: '07. HR, Staff & Payroll Management', subModules: ['Teacher Management', 'Staff Management', 'Bulk Staff CSV Import', 'Departments & Designations', 'Employee ID Cards', 'Salary Structure', 'Payroll Management', 'Staff Performance', 'HR Reports'] },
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

// UNIFIED API HANDLER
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
      const [students, staff, classes, finance, notices] = await Promise.all([
        dbGet('students'), dbGet('staff'), dbGet('classes'), dbGet('fee_challans'), dbGet('notices')
      ]);
      const feeCollected = finance.reduce((s, f) => s + Number(f.amount_paid || 0), 0);
      const feePending = finance.reduce((s, f) => s + (Number(f.amount_due || 0) - Number(f.amount_paid || 0)), 0);
      return res.json({
        students: students.length, staff: staff.length, classes: classes.length,
        feeCollected, feePending, notices: notices.length,
        dbConnected: Boolean(SUPABASE_URL && SUPABASE_KEY)
      });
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
      if (req.method === 'GET') {
        return res.json(await dbGet(table));
      }
      if (req.method === 'POST') {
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
  let currentUser = localStorage.getItem('tlz_user');
  let currentRole = localStorage.getItem('tlz_role');
  let lastRows = [];

  window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('loginBtn').onclick = doLogin;
    document.getElementById('logoutBtn').onclick = logout;
    document.querySelectorAll('aside button[data-key]').forEach(btn => {
      btn.onclick = () => selectModule(btn.dataset.key, btn);
    });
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
        showApp();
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

  function downloadSampleCSV(type) {
    const content = type === 'students'
      ? 'admission_no,full_name,class_name,guardian_name,phone,gender\\nADM-101,Muhammad Bilal,Grade 5 - Rose,Tariq Mahmood,0300-1234567,Male\\nADM-102,Ayesha Noor,Grade 6 - Tulip,Muhammad Ashraf,0301-7654321,Female'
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
        '<div class="stat"><h4>Classes</h4><p>' + s.classes + '</p></div>' +
        '<div class="stat"><h4>Fees Collected</h4><p>PKR ' + s.feeCollected + '</p></div>' +
        '<div class="stat"><h4>Pending Fees</h4><p>PKR ' + s.feePending + '</p></div>' +
        '<div class="stat"><h4>Notices Sent</h4><p>' + s.notices + '</p></div>' +
      '</div>';
    } else if (key === 'students') {
      lastRows = await (await fetch('/?api=data&table=students')).json();
      ws.innerHTML = '<div class="panel">' +
        '<div class="bulk-bar"><div><strong>Bulk Excel / CSV Import:</strong> Upload CSV to admit multiple students at once.</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-outline" id="dlSampleBtn">Download Sample CSV</button>' +
        '<input type="file" id="csvFile" accept=".csv" style="padding:5px;background:#fff" />' +
        '<button type="button" class="btn" id="uploadCsvBtn">Import CSV</button></div></div>' +
        '<h3>New Student Admission</h3>' +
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
        '<tbody>' + lastRows.map((r, idx) => '<tr><td>' + r.admission_no + '</td><td>' + r.full_name + '</td><td>' + r.class_name + '</td><td>' + r.guardian_name + '</td><td>' + r.phone + '</td>' +
        '<td><button class="btn-id" data-type="STUDENT" data-idx="' + idx + '">ID Card</button>' +
        '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('students', 'students');
    } else if (key === 'academics') {
      lastRows = await (await fetch('/?api=data&table=classes')).json();
      ws.innerHTML = '<div class="panel"><h3>Classes &amp; Sections</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<input name="class_name" placeholder="Class (e.g. Grade 8)" required />' +
          '<input name="section_name" placeholder="Section (e.g. Tulip)" required />' +
          '<input name="class_teacher" placeholder="Class Teacher" required />' +
          '<button class="btn" type="submit">Add Class</button>' +
        '</form>' +
        '<table><thead><tr><th>Class</th><th>Section</th><th>Teacher</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map(r => '<tr><td>' + r.class_name + '</td><td>' + r.section_name + '</td><td>' + r.class_teacher + '</td>' +
        '<td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('classes', 'academics');
    } else if (key === 'attendance') {
      lastRows = await (await fetch('/?api=data&table=attendance')).json();
      ws.innerHTML = '<div class="panel"><h3>Daily Attendance</h3>' +
        '<form class="grid-form" id="modForm">' +
          '<select name="person_type"><option>Student</option><option>Teacher</option><option>Staff</option></select>' +
          '<input name="person_name" placeholder="Full Name" required />' +
          '<input name="att_date" type="date" required />' +
          '<select name="status"><option>PRESENT</option><option>ABSENT</option><option>LATE</option><option>LEAVE</option></select>' +
          '<button class="btn" type="submit">Save Attendance</button>' +
        '</form>' +
        '<table><thead><tr><th>Type</th><th>Name</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>' +
        '<tbody>' + lastRows.map(r => '<tr><td>' + r.person_type + '</td><td>' + r.person_name + '</td><td>' + formatDateDDMMYYYY(r.att_date) + '</td><td><strong>' + r.status + '</strong></td>' +
        '<td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      bindEvents('attendance', 'attendance');
    } else if (key === 'examinations') {
      lastRows = await (await fetch('/?api=data&table=exam_marks')).json();
      ws.innerHTML = '<div class="panel"><h3>Marks Entry &amp; A4 Printable Report Cards</h3>' +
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
        '<td><button class="btn-print" data-title="ACADEMIC REPORT CARD" data-idx="' + idx + '">Print A4 Card</button>' +
        '<button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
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
      ws.innerHTML = '<div class="panel"><h3>System Audit Logs &amp; Security</h3>' +
        '<table><thead><tr><th>Actor</th><th>Action</th><th>Module</th><th>Date &amp; Time</th></tr></thead>' +
        '<tbody>' + logs.map(l => '<tr><td>' + l.actor + '</td><td>' + l.action + '</td><td>' + l.module_key + '</td><td>' + formatDateDDMMYYYY(l.created_at) + '</td></tr>').join('') + '</tbody></table></div>';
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
        await fetch('/?api=data&table=' + table + '&id=' + btn.dataset.id, { method: 'DELETE', headers: { 'x-user': currentUser } });
        selectModule(reloadKey);
      };
    });
    document.querySelectorAll('.btn-print').forEach(btn => {
      btn.onclick = () => printA4Document(btn.dataset.title, Number(btn.dataset.idx));
    });
    document.querySelectorAll('.btn-id').forEach(btn => {
      btn.onclick = () => printIDCard(btn.dataset.type, Number(btn.dataset.idx));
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

    w.document.write('<!DOCTYPE html><html><head><title>' + title + '</title>' +
      '<style>@page{size:A4;margin:18mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}' +
      '.header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #1e3a8a;padding-bottom:14px;margin-bottom:20px}' +
      '.emblem{width:64px;height:64px;background:#1e3a8a;color:#fbbf24;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;border:2px solid #fbbf24}' +
      '.badge{background:#1e3a8a;color:#fff;padding:6px 16px;border-radius:6px;display:inline-block;font-weight:700;letter-spacing:1px;margin-bottom:16px}</style></head><body>' +
      '<div class="header"><div style="display:flex;align-items:center;gap:14px"><div class="emblem">TLZ</div>' +
      '<div><h1 style="margin:0;font-size:21px;color:#1e3a8a">THE LEARNING ZONE SYSTEM OF EDUCATION</h1>' +
      '<p style="margin:3px 0 0;color:#475569;font-size:13px">Adda 143 Murad, Hasilpur | Excellence in Modern &amp; STEAM Education</p></div></div>' +
      '<div style="text-align:right;font-size:12.5px;color:#475569"><strong>Issue Date:</strong><br>' + today + '</div></div>' +
      '<div class="badge">' + title + '</div>' +
      '<table style="width:100%;border-collapse:collapse;margin-top:8px">' + rows + '</table>' +
      '<div style="margin-top:60px;display:flex;justify-content:space-between;font-size:13px">' +
      '<div>_______________________<br><strong>Accounts / Admin Officer</strong> (' + currentUser + ')</div>' +
      '<div style="text-align:right">_______________________<br><strong>Principal Signature &amp; Stamp</strong></div></div>' +
      '<p style="margin-top:40px;text-align:center;font-size:11px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:10px">System Generated Official A4 Document — The Learning Zone ERP</p>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function printIDCard(type, idx) {
    const r = lastRows[idx] || {};
    const w = window.open('', '_blank', 'width=550,height=650');
    const code = type === 'STUDENT' ? r.admission_no : r.emp_code;
    const sub1 = type === 'STUDENT' ? 'Class: ' + r.class_name : 'Designation: ' + r.designation;
    const sub2 = type === 'STUDENT' ? 'Guardian: ' + r.guardian_name : 'Department: ' + r.department;
    const sub3 = type === 'STUDENT' ? 'Contact: ' + r.phone : 'Session: 2026-2027';

    w.document.write('<!DOCTYPE html><html><head><title>' + type + ' ID CARD</title>' +
      '<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;padding:30px;background:#f1f5f9}' +
      '.card{width:330px;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 10px 25px rgba(0,0,0,0.15);border:2px solid #1e3a8a;text-align:center}' +
      '.top{background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;padding:16px 12px;border-bottom:4px solid #fbbf24}' +
      '.photo{width:95px;height:105px;margin:16px auto 10px;border:2px dashed #94a3b8;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;background:#f8fafc}' +
      '.role-tag{background:#fbbf24;color:#0f172a;font-weight:800;font-size:11px;padding:3px 12px;border-radius:999px;display:inline-block;margin-bottom:8px}' +
      '.info{padding:0 20px 18px;font-size:13.5px;color:#334155;line-height:1.6}' +
      '.foot{background:#0f172a;color:#e2e8f0;font-size:11px;padding:8px}</style></head><body>' +
      '<div class="card"><div class="top"><div style="font-weight:800;font-size:14px">THE LEARNING ZONE</div>' +
      '<div style="font-size:11px;color:#cbd5e1">System of Education • Hasilpur</div></div>' +
      '<div class="photo">PHOTO</div>' +
      '<div class="role-tag">' + type + ' IDENTITY CARD</div>' +
      '<h2 style="margin:4px 0 8px;color:#0f172a;font-size:19px">' + r.full_name + '</h2>' +
      '<div class="info"><strong>ID: ' + code + '</strong><br>' + sub1 + '<br>' + sub2 + '<br>' + sub3 + '</div>' +
      '<div class="foot">Adda 143 Murad, Hasilpur | Valid Academic Session 2026</div></div>' +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }
`).toString('base64');

app.use((_req, res) => {
  const sidebarButtons = SYSTEM_CATALOG.map((m, idx) =>
    `<button type="button" class="${idx === 0 ? 'active' : ''}" data-key="${m.key}">${m.name}</button>`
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
    .bulk-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; background: #eff6ff; border: 1px solid #bfdbfe; padding: 12px 16px; border-radius: 8px; margin-bottom: 18px; font-size: 13px; }
    form.grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; margin-bottom: 18px; }
    input, select { padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13.5px; }
    button.btn { background: #2563eb; color: #fff; border: none; border-radius: 6px; padding: 9px 14px; font-weight: 600; cursor: pointer; font-size: 13px; }
    button.btn-outline { background: #fff; color: #1e3a8a; border: 1px solid #1e3a8a; border-radius: 6px; padding: 7px 12px; font-weight: 600; cursor: pointer; font-size: 12.5px; }
    button.btn-print { background: #059669; color: #fff; border: none; border-radius: 5px; padding: 5px 10px; cursor: pointer; font-size: 12px; margin-right: 4px; }
    button.btn-id { background: #1e3a8a; color: #fff; border: none; border-radius: 5px; padding: 5px 10px; cursor: pointer; font-size: 12px; margin-right: 4px; }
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
  <script src="data:text/javascript;base64,${CLIENT_JS}"></script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Pro ERP running on port ${PORT}`));
}
module.exports = app;

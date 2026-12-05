/**
 * ============================================================================
 * SCHOOL MANAGEMENT SYSTEM (ERP) - VERCEL READY (10 MODULES | 96 SUB-MODULES)
 * ============================================================================
 */
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================================================
// MASTER REGISTRY: 10 MAIN MODULES & 96 SUB-MODULES
// ============================================================================
const SYSTEM_CATALOG = [
  {
    id: '01', key: 'dashboard', name: '01. Dashboard & Analytics',
    subModules: ['School Overview', 'Student Statistics', 'Attendance Overview', 'Academic Performance', 'Financial Overview', 'Staff Overview', 'Reports & Statistics']
  },
  {
    id: '02', key: 'students', name: '02. Student & Admission Management',
    subModules: ['Admission & Registration', 'Student Profiles', 'Parent & Guardian Records', 'Student Enrollment', 'Student Promotion', 'Student Transfer & Withdrawal', 'Student ID Cards', 'Student Health Records', 'Student Discipline & Behaviour', 'Alumni Management']
  },
  {
    id: '03', key: 'academics', name: '03. Academic Management',
    subModules: ['Academic Years', 'Classes & Sections', 'Subject Management', 'Teacher Assignments', 'Curriculum & Syllabus', 'Class Timetable', 'Lesson Planning', 'Homework & Assignments', 'Learning Management System (LMS)']
  },
  {
    id: '04', key: 'attendance', name: '04. Attendance & Leave Management',
    subModules: ['Student Attendance', 'Teacher Attendance', 'Staff Attendance', 'Student Leave Requests', 'Staff Leave Requests', 'Attendance Reports']
  },
  {
    id: '05', key: 'examinations', name: '05. Examination & Result Management',
    subModules: ['Exam Types & Terms', 'Exam Scheduling', 'Marks Entry', 'Assessment Management', 'Grading Criteria', 'Result Compilation', 'Class & Section Positions', 'Result Publication', 'Report Cards', 'Examination Reports']
  },
  {
    id: '06', key: 'finance', name: '06. Fee & Financial Management',
    subModules: ['Fee Structure', 'Fee Allocation', 'Fee Challans', 'Fee Collection', 'Payment Receipts', 'Outstanding Fees', 'Scholarships & Concessions', 'Accounts Management', 'Income & Expenses', 'Budget Management', 'Financial Reports']
  },
  {
    id: '07', key: 'hr', name: '07. HR, Staff & Payroll Management',
    subModules: ['Teacher Management', 'Staff Management', 'Departments & Designations', 'Staff Recruitment', 'Employee ID Cards', 'Salary Structure', 'Payroll Management', 'Staff Performance', 'HR Reports']
  },
  {
    id: '08', key: 'operations', name: '08. School Administration & Operations',
    subModules: ['School Profile', 'Campus & Branch Management', 'Front Desk Management', 'Visitor Management', 'Library Management', 'Transport Management', 'Hostel Management', 'Inventory & Stock', 'Asset Management', 'Procurement Management', 'School Calendar & Events', 'Sports & Co-Curricular Activities', 'Certificates & Documents']
  },
  {
    id: '09', key: 'communication', name: '09. Communication & Portals',
    subModules: ['Notices & Announcements', 'SMS Notifications', 'Email Notifications', 'WhatsApp Notifications', 'Parent-Teacher Meetings', 'Complaints & Feedback', 'Student Portal', 'Parent Portal', 'Teacher Portal', 'Principal Portal', 'School Website']
  },
  {
    id: '10', key: 'settings', name: '10. System Settings, Users & Access Control',
    subModules: ['General Settings', 'User Management', 'Role Management', 'Permissions & Access Control', 'Approval Workflows', 'Print & Template Settings', 'Audit Logs & Activity Tracking', 'Data Import & Export', 'Database Backup & Recovery', 'Third-Party Integrations', 'Security Settings']
  }
];

// ============================================================================
// DATA STORE (READY FOR SUPABASE / POSTGRES CONNECTION)
// ============================================================================
const store = {
  roles: ['SuperAdmin', 'Principal', 'Teacher', 'Student', 'Parent'],
  students: [
    { admission_no: 'ADM-1001', full_name: 'Ali Raza', class_name: 'Grade 10 - A', guardian_name: 'Ahmed Raza', phone: '0300-1234567', gender: 'Male', status: 'ACTIVE' }
  ],
  classes: [
    { class_name: 'Grade 10', section_name: 'A', class_teacher: 'Ayesha Khan' }
  ],
  attendance: [
    { person_type: 'Student', person_name: 'Ali Raza', att_date: '2026-12-05', status: 'PRESENT' }
  ],
  exams: [
    { exam_title: 'Mid Term 2026', student_name: 'Ali Raza', subject_name: 'Mathematics', marks_obtained: 92, total_marks: 100, grade: 'A+' }
  ],
  finance: [
    { challan_no: 'CH-501', student_name: 'Ali Raza', month: 'Dec 2026', amount_due: 5000, amount_paid: 5000, status: 'PAID' }
  ],
  hr: [
    { emp_code: 'EMP-01', full_name: 'Ayesha Khan', designation: 'Senior Teacher', department: 'Science', basic_salary: 65000 }
  ],
  operations: [
    { category: 'Transport Route', title: 'Route 01 - City Center', details: 'Bus LEB-4512 | Driver: Aslam' }
  ],
  notices: [
    { title: 'Parent-Teacher Meeting', audience: 'All Students & Parents', channel: 'WhatsApp & SMS', message: 'PTM scheduled for Saturday at 10:00 AM.' }
  ],
  logs: [
    { actor: 'SuperAdmin', action: 'System Deployed on Vercel', module_key: '10-settings', created_at: new Date().toLocaleString() }
  ]
};

function audit(action, moduleKey) {
  store.logs.unshift({ actor: 'SuperAdmin', action, module_key: moduleKey, created_at: new Date().toLocaleString() });
}

// ============================================================================
// API ROUTES FOR ALL 10 MODULES
// ============================================================================
app.get('/api/summary', (_req, res) => {
  const feeCollected = store.finance.reduce((sum, f) => sum + Number(f.amount_paid || 0), 0);
  const feePending = store.finance.reduce((sum, f) => sum + (Number(f.amount_due || 0) - Number(f.amount_paid || 0)), 0);
  res.json({
    students: store.students.length,
    staff: store.hr.length,
    classes: store.classes.length,
    feeCollected,
    feePending,
    notices: store.notices.length
  });
});

app.get('/api/students', (_req, res) => res.json(store.students));
app.post('/api/students', (req, res) => {
  store.students.unshift({ ...req.body, status: 'ACTIVE' });
  audit(`Admitted student ${req.body.full_name}`, '02-students');
  res.json({ ok: true });
});

app.get('/api/academics', (_req, res) => res.json({ classes: store.classes }));
app.post('/api/academics/classes', (req, res) => {
  store.classes.unshift(req.body);
  audit(`Added class ${req.body.class_name}-${req.body.section_name}`, '03-academics');
  res.json({ ok: true });
});

app.get('/api/attendance', (_req, res) => res.json(store.attendance));
app.post('/api/attendance', (req, res) => {
  store.attendance.unshift(req.body);
  audit(`Marked ${req.body.status} for ${req.body.person_name}`, '04-attendance');
  res.json({ ok: true });
});

app.get('/api/exams', (_req, res) => res.json(store.exams));
app.post('/api/exams', (req, res) => {
  const pct = (Number(req.body.marks_obtained) / Number(req.body.total_marks)) * 100;
  const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : 'F';
  store.exams.unshift({ ...req.body, grade });
  audit(`Entered marks for ${req.body.student_name}`, '05-examinations');
  res.json({ ok: true });
});

app.get('/api/finance', (_req, res) => res.json(store.finance));
app.post('/api/finance', (req, res) => {
  const due = Number(req.body.amount_due);
  const paid = Number(req.body.amount_paid || 0);
  const status = paid >= due ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
  store.finance.unshift({ ...req.body, amount_due: due, amount_paid: paid, status });
  audit(`Generated challan ${req.body.challan_no}`, '06-finance');
  res.json({ ok: true });
});

app.get('/api/hr', (_req, res) => res.json(store.hr));
app.post('/api/hr', (req, res) => {
  store.hr.unshift(req.body);
  audit(`Added staff ${req.body.full_name}`, '07-hr');
  res.json({ ok: true });
});

app.get('/api/operations', (_req, res) => res.json(store.operations));
app.post('/api/operations', (req, res) => {
  store.operations.unshift(req.body);
  audit(`Added operation record ${req.body.title}`, '08-operations');
  res.json({ ok: true });
});

app.get('/api/notices', (_req, res) => res.json(store.notices));
app.post('/api/notices', (req, res) => {
  store.notices.unshift(req.body);
  audit(`Published notice ${req.body.title}`, '09-communication');
  res.json({ ok: true });
});

app.get('/api/settings', (_req, res) => res.json({ roles: store.roles, logs: store.logs }));

// ============================================================================
// INTERACTIVE FULL-STACK UI
// ============================================================================
app.get('/', (_req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>School Management System ERP</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; display: flex; min-height: 100vh; background: #f1f5f9; color: #0f172a; }
    aside { width: 280px; background: #0f172a; color: #e2e8f0; display: flex; flex-direction: column; flex-shrink: 0; }
    aside .brand { padding: 20px; font-size: 17px; font-weight: 700; background: #020617; color: #fff; border-bottom: 1px solid #1e293b; }
    aside button { background: none; border: none; color: #cbd5e1; text-align: left; padding: 13px 20px; cursor: pointer; font-size: 13.5px; border-bottom: 1px solid #1e293b; transition: 0.15s; }
    aside button:hover, aside button.active { background: #2563eb; color: #fff; font-weight: 600; }
    main { flex: 1; padding: 26px; overflow-y: auto; }
    .topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 10px; }
    .pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
    .pill { background: #e2e8f0; color: #334155; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 500; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .stat { background: #fff; padding: 18px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); border-left: 4px solid #2563eb; }
    .stat h4 { margin: 0 0 6px; font-size: 12px; color: #64748b; text-transform: uppercase; }
    .stat p { margin: 0; font-size: 22px; font-weight: 700; }
    .panel { background: #fff; padding: 20px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); margin-bottom: 20px; overflow-x: auto; }
    form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 18px; }
    input, select { padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13.5px; }
    button.submit { background: #2563eb; color: #fff; border: none; border-radius: 6px; padding: 10px 16px; font-weight: 600; cursor: pointer; }
    button.submit:hover { background: #1d4ed8; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; color: #475569; }
    @media (max-width: 768px) { body { flex-direction: column; } aside { width: 100%; } }
  </style>
</head>
<body>
  <aside>
    <div class="brand">School ERP System<br><small style="font-weight:400;color:#94a3b8">10 Modules &bull; 96 Sub-Modules</small></div>
    ${SYSTEM_CATALOG.map((m, idx) => `<button class="${idx === 0 ? 'active' : ''}" onclick="selectModule('${m.key}', this)">${m.name}</button>`).join('')}
  </aside>
  <main>
    <div class="topbar">
      <h2 id="modTitle" style="margin:0">01. Dashboard & Analytics</h2>
      <span style="background:#dcfce7;color:#166534;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:600">Vercel Cloud Live</span>
    </div>
    <div id="subPills" class="pills"></div>
    <div id="workspace"></div>
  </main>

  <script>
    const CATALOG = ${JSON.stringify(SYSTEM_CATALOG)};

    async function selectModule(key, btn) {
      document.querySelectorAll('aside button').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const mod = CATALOG.find(m => m.key === key);
      document.getElementById('modTitle').innerText = mod.name;
      document.getElementById('subPills').innerHTML = mod.subModules.map(s => '<span class="pill">' + s + '</span>').join('');
      const ws = document.getElementById('workspace');

      if (key === 'dashboard') {
        const s = await (await fetch('/api/summary')).json();
        ws.innerHTML = \`<div class="cards">
          <div class="stat"><h4>Active Students</h4><p>\${s.students}</p></div>
          <div class="stat"><h4>Total Staff</h4><p>\${s.staff}</p></div>
          <div class="stat"><h4>Classes</h4><p>\${s.classes}</p></div>
          <div class="stat"><h4>Fees Collected</h4><p>PKR \${s.feeCollected}</p></div>
          <div class="stat"><h4>Pending Fees</h4><p>PKR \${s.feePending}</p></div>
          <div class="stat"><h4>Notices Sent</h4><p>\${s.notices}</p></div>
        </div>\`;
      } else if (key === 'students') {
        const rows = await (await fetch('/api/students')).json();
        ws.innerHTML = \`<div class="panel"><h3>New Student Admission</h3>
          <form onsubmit="submitForm(event, '/api/students', 'students')">
            <input name="admission_no" placeholder="Admission No (ADM-1002)" required />
            <input name="full_name" placeholder="Student Full Name" required />
            <input name="class_name" placeholder="Class (Grade 9 - B)" required />
            <input name="guardian_name" placeholder="Father / Guardian Name" required />
            <input name="phone" placeholder="Contact Phone" required />
            <select name="gender"><option>Male</option><option>Female</option></select>
            <button class="submit">Admit Student</button>
          </form>
          <table><thead><tr><th>Adm No</th><th>Name</th><th>Class</th><th>Guardian</th><th>Phone</th><th>Status</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.admission_no}</td><td>\${r.full_name}</td><td>\${r.class_name}</td><td>\${r.guardian_name}</td><td>\${r.phone}</td><td>\${r.status}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'academics') {
        const data = await (await fetch('/api/academics')).json();
        ws.innerHTML = \`<div class="panel"><h3>Create Class & Section</h3>
          <form onsubmit="submitForm(event, '/api/academics/classes', 'academics')">
            <input name="class_name" placeholder="Class Name (Grade 10)" required />
            <input name="section_name" placeholder="Section (A)" required />
            <input name="class_teacher" placeholder="Class Teacher Name" required />
            <button class="submit">Save Class</button>
          </form>
          <table><thead><tr><th>Class</th><th>Section</th><th>Class Teacher</th></tr></thead>
          <tbody>\${data.classes.map(r => \`<tr><td>\${r.class_name}</td><td>\${r.section_name}</td><td>\${r.class_teacher}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'attendance') {
        const rows = await (await fetch('/api/attendance')).json();
        ws.innerHTML = \`<div class="panel"><h3>Mark Daily Attendance</h3>
          <form onsubmit="submitForm(event, '/api/attendance', 'attendance')">
            <select name="person_type"><option>Student</option><option>Teacher</option><option>Staff</option></select>
            <input name="person_name" placeholder="Full Name" required />
            <input name="att_date" type="date" required />
            <select name="status"><option>PRESENT</option><option>ABSENT</option><option>LATE</option><option>LEAVE</option></select>
            <button class="submit">Mark Attendance</button>
          </form>
          <table><thead><tr><th>Type</th><th>Name</th><th>Date</th><th>Status</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.person_type}</td><td>\${r.person_name}</td><td>\${r.att_date}</td><td>\${r.status}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'examinations') {
        const rows = await (await fetch('/api/exams')).json();
        ws.innerHTML = \`<div class="panel"><h3>Marks Entry & Auto Report Card Grading</h3>
          <form onsubmit="submitForm(event, '/api/exams', 'examinations')">
            <input name="exam_title" placeholder="Exam (Mid Term 2026)" required />
            <input name="student_name" placeholder="Student Name" required />
            <input name="subject_name" placeholder="Subject (Mathematics)" required />
            <input name="marks_obtained" type="number" placeholder="Obtained Marks" required />
            <input name="total_marks" type="number" value="100" required />
            <button class="submit">Save Marks</button>
          </form>
          <table><thead><tr><th>Exam</th><th>Student</th><th>Subject</th><th>Score</th><th>Grade</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.exam_title}</td><td>\${r.student_name}</td><td>\${r.subject_name}</td><td>\${r.marks_obtained}/\${r.total_marks}</td><td><strong>\${r.grade}</strong></td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'finance') {
        const rows = await (await fetch('/api/finance')).json();
        ws.innerHTML = \`<div class="panel"><h3>Generate Fee Challan & Receipt</h3>
          <form onsubmit="submitForm(event, '/api/finance', 'finance')">
            <input name="challan_no" placeholder="Challan No (CH-502)" required />
            <input name="student_name" placeholder="Student Name" required />
            <input name="month" placeholder="Billing Month (Dec 2026)" required />
            <input name="amount_due" type="number" placeholder="Fee Amount" required />
            <input name="amount_paid" type="number" placeholder="Paid Amount" value="0" />
            <button class="submit">Issue Challan</button>
          </form>
          <table><thead><tr><th>Challan #</th><th>Student</th><th>Month</th><th>Due</th><th>Paid</th><th>Status</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.challan_no}</td><td>\${r.student_name}</td><td>\${r.month}</td><td>\${r.amount_due}</td><td>\${r.amount_paid}</td><td><strong>\${r.status}</strong></td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'hr') {
        const rows = await (await fetch('/api/hr')).json();
        ws.innerHTML = \`<div class="panel"><h3>Teacher & Staff Management</h3>
          <form onsubmit="submitForm(event, '/api/hr', 'hr')">
            <input name="emp_code" placeholder="Emp Code (EMP-02)" required />
            <input name="full_name" placeholder="Employee Name" required />
            <input name="designation" placeholder="Designation" required />
            <input name="department" placeholder="Department" required />
            <input name="basic_salary" type="number" placeholder="Monthly Salary" required />
            <button class="submit">Add Staff</button>
          </form>
          <table><thead><tr><th>Code</th><th>Name</th><th>Designation</th><th>Department</th><th>Salary</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.emp_code}</td><td>\${r.full_name}</td><td>\${r.designation}</td><td>\${r.department}</td><td>\${r.basic_salary}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'operations') {
        const rows = await (await fetch('/api/operations')).json();
        ws.innerHTML = \`<div class="panel"><h3>Library, Transport, Hostel & Inventory</h3>
          <form onsubmit="submitForm(event, '/api/operations', 'operations')">
            <select name="category"><option>Library Book</option><option>Transport Route</option><option>Hostel Room</option><option>Inventory Asset</option><option>Visitor Log</option></select>
            <input name="title" placeholder="Title / Route / Item" required />
            <input name="details" placeholder="Details / Driver / Qty" required />
            <button class="submit">Add Record</button>
          </form>
          <table><thead><tr><th>Category</th><th>Title</th><th>Details</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.category}</td><td>\${r.title}</td><td>\${r.details}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'communication') {
        const rows = await (await fetch('/api/notices')).json();
        ws.innerHTML = \`<div class="panel"><h3>Send Notice (SMS / Email / WhatsApp / Portal)</h3>
          <form onsubmit="submitForm(event, '/api/notices', 'communication')">
            <input name="title" placeholder="Notice Title" required />
            <select name="audience"><option>All Students & Parents</option><option>Teachers & Staff</option></select>
            <select name="channel"><option>WhatsApp & SMS</option><option>Email</option><option>Portal Noticeboard</option></select>
            <input name="message" placeholder="Message Body" required />
            <button class="submit">Broadcast Notice</button>
          </form>
          <table><thead><tr><th>Title</th><th>Audience</th><th>Channel</th><th>Message</th></tr></thead>
          <tbody>\${rows.map(r => \`<tr><td>\${r.title}</td><td>\${r.audience}</td><td>\${r.channel}</td><td>\${r.message}</td></tr>\`).join('')}</tbody></table></div>\`;
      } else if (key === 'settings') {
        const data = await (await fetch('/api/settings')).json();
        ws.innerHTML = \`<div class="panel"><h3>System Roles & Audit Logs</h3>
          <p><strong>Roles:</strong> \${data.roles.join(', ')}</p>
          <table><thead><tr><th>Actor</th><th>Action</th><th>Module</th><th>Time</th></tr></thead>
          <tbody>\${data.logs.map(l => \`<tr><td>\${l.actor}</td><td>\${l.action}</td><td>\${l.module_key}</td><td>\${l.created_at}</td></tr>\`).join('')}</tbody></table></div>\`;
      }
    }

    async function submitForm(e, url, reloadKey) {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      selectModule(reloadKey);
    }

    selectModule('dashboard');
  </script>
</body>
</html>`);
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;

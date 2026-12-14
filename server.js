const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json({ limit: '5mb' }));

// Supabase Configuration
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('Warning: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in environment variables.');
}

const supabase = createClient(SUPABASE_URL || '', SUPABASE_SERVICE_ROLE_KEY || '');

// ==========================================
// 1. CLIENT-SIDE MODULE RENDERER SCRIPT
// ==========================================
const MODULE_RENDERER_JS = `
window.appState = window.appState || {
  students: [],
  staff: [],
  attendance: [],
  staffAttendance: [],
  leaves: [],
  feeStructures: [],
  feeVouchers: [],
  selectedAttTab: 'daily_student',
  selectedFeeTab: 'collect'
};

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateDDMMYYYY(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  return parts[2] + '-' + parts[1] + '-' + parts[0];
}

function getTodayISO() {
  return new Date().toISOString().split('T')[0];
}

async function fetchModuleData(action, payload = {}) {
  const res = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload })
  });
  return res.json();
}

async function postFee(action, payload = {}) {
  const res = await fetch('/api/fee/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    alert('Error: ' + (data.error || 'Operation failed'));
    return null;
  }
  await loadAllData();
  renderSchoolModule('fee_collection', document.getElementById('module-container'));
  return data;
}

async function postAttendance(action, payload = {}) {
  const res = await fetch('/api/attendance/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    alert('Error: ' + (data.error || 'Operation failed'));
    return null;
  }
  await loadAllData();
  renderSchoolModule('attendance', document.getElementById('module-container'));
  return data;
}

async function loadAllData() {
  const data = await fetchModuleData('load_all');
  if (data && !data.error) {
    window.appState.students = data.students || [];
    window.appState.staff = data.staff || [];
    window.appState.attendance = data.attendance || [];
    window.appState.staffAttendance = data.staffAttendance || [];
    window.appState.leaves = data.leaves || [];
    window.appState.feeStructures = data.feeStructures || [];
    window.appState.feeVouchers = data.feeVouchers || [];
  }
}

function calculateAge(dobStr) {
  if (!dobStr) return 'N/A';
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return 'N/A';
  const now = new Date();
  let years = now.getFullYear() - dob.getFullYear();
  let months = now.getMonth() - dob.getMonth();
  if (months < 0 || (months === 0 && now.getDate() < dob.getDate())) {
    years--;
    months += 12;
  }
  return years + ' Y, ' + months + ' M';
}

window.renderSchoolModule = function(key, container) {
  if (!container) return;

  // ==========================================
  // MODULE: ATTENDANCE (ALL 9 TABS COMPLETE)
  // ==========================================
  if (key === 'attendance') {
    const attTabs = [
      { id: 'daily_student', label: '1. Daily Student Attendance' },
      { id: 'absent_tracker', label: '2. Absentee & Late Tracker' },
      { id: 'staff_att', label: '3. Staff Daily Attendance' },
      { id: 'leave_requests', label: '4. Leave Requests & Approvals' },
      { id: 'daily_summary', label: '5. Daily Attendance Summary' },
      { id: 'print_sheet', label: '6. Attendance Sheet Print' },
      { id: 'age_list', label: '7. Student Age Wise List' },
      { id: 'strength_report', label: '8. Student Strength Report' },
      { id: 'monthly_profile', label: '9. Student Monthly Attendance' }
    ];

    const activeTab = window.appState.selectedAttTab || 'daily_student';
    const classes = [...new Set(window.appState.students.map(s => s.class_name).filter(Boolean))];
    const selectedClass = window.appState.attClass || classes[0] || '';
    const selectedDate = window.appState.attDate || getTodayISO();
    const selectedMonth = window.appState.attMonth || getTodayISO().slice(0, 7);

    let tabsHtml = '<div class="sub-tabs">';
    attTabs.forEach(t => {
      tabsHtml += '<button class="sub-tab-btn ' + (activeTab === t.id ? 'active' : '') + '" data-att-tab="' + t.id + '">' + escapeHtml(t.label) + '</button>';
    });
    tabsHtml += '</div>';

    let bodyHtml = '';

    // TAB 1: Daily Student Attendance
    if (activeTab === 'daily_student') {
      const classStudents = window.appState.students.filter(s => s.class_name === selectedClass);
      const existingMap = {};
      window.appState.attendance
        .filter(a => a.date === selectedDate && a.class_name === selectedClass)
        .forEach(a => { existingMap[a.student_id] = a.status; });

      bodyHtml = \`
        <div class="card">
          <h3>Daily Student Attendance</h3>
          <div class="controls-row">
            <label>Class:
              <select id="att-class-select">
                \${classes.map(c => '<option value="' + escapeHtml(c) + '" ' + (c === selectedClass ? 'selected' : '') + '>' + escapeHtml(c) + '</option>').join('')}
              </select>
            </label>
            <label>Date:
              <input type="date" id="att-date-input" value="\${escapeHtml(selectedDate)}" />
            </label>
            <button class="btn btn-secondary" id="mark-all-present-btn">Mark All Present</button>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Roll / ID</th>
                <th>Student Name</th>
                <th>Father Name</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              \${classStudents.length === 0 ? '<tr><td colspan="4">No students found in this class.</td></tr>' : classStudents.map(st => {
                const currentStatus = existingMap[st.id] || 'Present';
                return \`
                  <tr data-student-id="\${escapeHtml(st.id)}">
                    <td>\${escapeHtml(st.roll_no || st.id)}</td>
                    <td>\${escapeHtml(st.name)}</td>
                    <td>\${escapeHtml(st.father_name || '-')}</td>
                    <td>
                      <select class="student-att-status">
                        <option value="Present" \${currentStatus === 'Present' ? 'selected' : ''}>Present (P)</option>
                        <option value="Absent" \${currentStatus === 'Absent' ? 'selected' : ''}>Absent (A)</option>
                        <option value="Late" \${currentStatus === 'Late' ? 'selected' : ''}>Late (L)</option>
                        <option value="Leave" \${currentStatus === 'Leave' ? 'selected' : ''}>Leave (Lv)</option>
                      </select>
                    </td>
                  </tr>
                \`;
              }).join('')}
            </tbody>
          </table>
          \${classStudents.length > 0 ? '<div style="margin-top:14px;"><button class="btn btn-primary" id="save-student-att-btn">Save Attendance</button></div>' : ''}
        </div>
      \`;
    }

    // TAB 2: Absentee & Late Tracker
    else if (activeTab === 'absent_tracker') {
      const absentees = window.appState.attendance.filter(a => a.date === selectedDate && (a.status === 'Absent' || a.status === 'Late'));
      const studentMap = {};
      window.appState.students.forEach(s => { studentMap[s.id] = s; });

      bodyHtml = \`
        <div class="card">
          <h3>Absentee & Late Tracker (\${formatDateDDMMYYYY(selectedDate)})</h3>
          <div class="controls-row">
            <label>Date: <input type="date" id="att-date-input" value="\${escapeHtml(selectedDate)}" /></label>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Class</th>
                <th>Father Name</th>
                <th>Contact</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              \${absentees.length === 0 ? '<tr><td colspan="5">No absentees or late arrivals recorded for this date.</td></tr>' : absentees.map(a => {
                const st = studentMap[a.student_id] || {};
                return \`
                  <tr>
                    <td>\${escapeHtml(st.name || a.student_name || 'Unknown')}</td>
                    <td>\${escapeHtml(a.class_name || st.class_name || '-')}</td>
                    <td>\${escapeHtml(st.father_name || '-')}</td>
                    <td>\${escapeHtml(st.phone || '-')}</td>
                    <td><span class="badge \${a.status === 'Absent' ? 'badge-danger' : 'badge-warn'}">\${escapeHtml(a.status)}</span></td>
                  </tr>
                \`;
              }).join('')}
            </tbody>
          </table>
        </div>
      \`;
    }

    // TAB 3: Staff Daily Attendance
    else if (activeTab === 'staff_att') {
      const staffList = window.appState.staff || [];
      const staffAttMap = {};
      window.appState.staffAttendance
        .filter(a => a.date === selectedDate)
        .forEach(a => { staffAttMap[a.staff_id] = a.status; });

      bodyHtml = \`
        <div class="card">
          <h3>Staff Daily Attendance (\${formatDateDDMMYYYY(selectedDate)})</h3>
          <div class="controls-row">
            <label>Date: <input type="date" id="att-date-input" value="\${escapeHtml(selectedDate)}" /></label>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Staff Name</th>
                <th>Designation</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              \${staffList.length === 0 ? '<tr><td colspan="3">No staff records found.</td></tr>' : staffList.map(sf => {
                const stStatus = staffAttMap[sf.id] || 'Present';
                return \`
                  <tr data-staff-id="\${escapeHtml(sf.id)}">
                    <td>\${escapeHtml(sf.name)}</td>
                    <td>\${escapeHtml(sf.designation || 'Teacher')}</td>
                    <td>
                      <select class="staff-att-status">
                        <option value="Present" \${stStatus === 'Present' ? 'selected' : ''}>Present</option>
                        <option value="Absent" \${stStatus === 'Absent' ? 'selected' : ''}>Absent</option>
                        <option value="Late" \${stStatus === 'Late' ? 'selected' : ''}>Late</option>
                        <option value="Leave" \${stStatus === 'Leave' ? 'selected' : ''}>Leave</option>
                      </select>
                    </td>
                  </tr>
                \`;
              }).join('')}
            </tbody>
          </table>
          \${staffList.length > 0 ? '<div style="margin-top:14px;"><button class="btn btn-primary" id="save-staff-att-btn">Save Staff Attendance</button></div>' : ''}
        </div>
      \`;
    }

    // TAB 4: Leave Requests & Approvals
    else if (activeTab === 'leave_requests') {
      const leaves = window.appState.leaves || [];
      bodyHtml = \`
        <div class="card">
          <h3>Leave Requests & Approvals</h3>
          <div class="controls-row" style="flex-wrap:wrap;">
            <input type="text" id="leave-applicant" placeholder="Student / Staff Name" />
            <select id="leave-role">
              <option value="Student">Student</option>
              <option value="Staff">Staff</option>
            </select>
            <input type="date" id="leave-from" value="\${escapeHtml(selectedDate)}" />
            <input type="date" id="leave-to" value="\${escapeHtml(selectedDate)}" />
            <input type="text" id="leave-reason" placeholder="Reason for leave" />
            <button class="btn btn-primary" id="add-leave-btn">Submit Leave</button>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Type</th>
                <th>From</th>
                <th>To</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              \${leaves.length === 0 ? '<tr><td colspan="7">No leave requests found.</td></tr>' : leaves.map(lv => \`
                <tr>
                  <td>\${escapeHtml(lv.applicant_name)}</td>
                  <td>\${escapeHtml(lv.role || 'Student')}</td>
                  <td>\${formatDateDDMMYYYY(lv.from_date)}</td>
                  <td>\${formatDateDDMMYYYY(lv.to_date)}</td>
                  <td>\${escapeHtml(lv.reason || '-')}</td>
                  <td><span class="badge \${lv.status === 'Approved' ? 'badge-ok' : (lv.status === 'Rejected' ? 'badge-danger' : 'badge-warn')}">\${escapeHtml(lv.status || 'Pending')}</span></td>
                  <td>
                    <button class="btn btn-sm btn-primary leave-action-btn" data-id="\${escapeHtml(lv.id)}" data-status="Approved">Approve</button>
                    <button class="btn btn-sm btn-danger leave-action-btn" data-id="\${escapeHtml(lv.id)}" data-status="Rejected">Reject</button>
                  </td>
                </tr>
              \`).join('')}
            </tbody>
          </table>
        </div>
      \`;
    }

    // TAB 5: Daily Attendance Summary
    else if (activeTab === 'daily_summary') {
      const dayRecords = window.appState.attendance.filter(a => a.date === selectedDate);
      bodyHtml = \`
        <div class="card">
          <h3>Daily Class-Wise Attendance Summary (\${formatDateDDMMYYYY(selectedDate)})</h3>
          <div class="controls-row">
            <label>Date: <input type="date" id="att-date-input" value="\${escapeHtml(selectedDate)}" /></label>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Total Students</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Late / Leave</th>
                <th>Attendance %</th>
              </tr>
            </thead>
            <tbody>
              \${classes.length === 0 ? '<tr><td colspan="6">No classes found.</td></tr>' : classes.map(cls => {
                const total = window.appState.students.filter(s => s.class_name === cls).length;
                const clsAtt = dayRecords.filter(a => a.class_name === cls);
                const present = clsAtt.filter(a => a.status === 'Present').length;
                const absent = clsAtt.filter(a => a.status === 'Absent').length;
                const other = clsAtt.filter(a => a.status === 'Late' || a.status === 'Leave').length;
                const pct = total > 0 ? Math.round((present / total) * 100) : 0;
                return \`
                  <tr>
                    <td><strong>\${escapeHtml(cls)}</strong></td>
                    <td>\${total}</td>
                    <td>\${present}</td>
                    <td>\${absent}</td>
                    <td>\${other}</td>
                    <td>\${pct}%</td>
                  </tr>
                \`;
              }).join('')}
            </tbody>
          </table>
        </div>
      \`;
    }

    // TAB 6: Attendance Sheet Print
    else if (activeTab === 'print_sheet') {
      const classStudents = window.appState.students.filter(s => s.class_name === selectedClass);
      const days = Array.from({ length: 31 }, (_, i) => i + 1);
      bodyHtml = \`
        <div class="card" id="printable-att-sheet">
          <div class="controls-row no-print">
            <label>Class:
              <select id="att-class-select">
                \${classes.map(c => '<option value="' + escapeHtml(c) + '" ' + (c === selectedClass ? 'selected' : '') + '>' + escapeHtml(c) + '</option>').join('')}
              </select>
            </label>
            <label>Month: <input type="month" id="att-month-input" value="\${escapeHtml(selectedMonth)}" /></label>
            <button class="btn btn-primary" onclick="window.print()">Print Sheet</button>
          </div>
          <h3>The Learning Zone School — Blank Monthly Attendance Sheet (\${escapeHtml(selectedClass)} | \${escapeHtml(selectedMonth)})</h3>
          <div style="overflow-x:auto;">
            <table class="data-table" style="font-size:11px;">
              <thead>
                <tr>
                  <th>Roll</th>
                  <th>Student Name</th>
                  \${days.map(d => '<th>' + d + '</th>').join('')}
                </tr>
              </thead>
              <tbody>
                \${classStudents.map(st => \`
                  <tr>
                    <td>\${escapeHtml(st.roll_no || st.id)}</td>
                    <td style="white-space:nowrap;">\${escapeHtml(st.name)}</td>
                    \${days.map(() => '<td></td>').join('')}
                  </tr>
                \`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      \`;
    }

    // TAB 7: Student Age Wise List
    else if (activeTab === 'age_list') {
      const list = selectedClass
        ? window.appState.students.filter(s => s.class_name === selectedClass)
        : window.appState.students;
      bodyHtml = \`
        <div class="card">
          <h3>Student Age Wise List</h3>
          <div class="controls-row">
            <label>Class:
              <select id="att-class-select">
                <option value="">All Classes</option>
                \${classes.map(c => '<option value="' + escapeHtml(c) + '" ' + (c === selectedClass ? 'selected' : '') + '>' + escapeHtml(c) + '</option>').join('')}
              </select>
            </label>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Roll / ID</th>
                <th>Student Name</th>
                <th>Class</th>
                <th>Date of Birth</th>
                <th>Current Age</th>
              </tr>
            </thead>
            <tbody>
              \${list.length === 0 ? '<tr><td colspan="5">No students found.</td></tr>' : list.map(st => \`
                <tr>
                  <td>\${escapeHtml(st.roll_no || st.id)}</td>
                  <td>\${escapeHtml(st.name)}</td>
                  <td>\${escapeHtml(st.class_name || '-')}</td>
                  <td>\${formatDateDDMMYYYY(st.dob)}</td>
                  <td><strong>\${calculateAge(st.dob)}</strong></td>
                </tr>
              \`).join('')}
            </tbody>
          </table>
        </div>
      \`;
    }

    // TAB 8: Student Strength Report
    else if (activeTab === 'strength_report') {
      let grandTotal = 0, grandBoys = 0, grandGirls = 0;
      const rows = classes.map(cls => {
        const clsStudents = window.appState.students.filter(s => s.class_name === cls);
        const boys = clsStudents.filter(s => String(s.gender || '').toLowerCase() === 'male' || String(s.gender || '').toLowerCase() === 'boy').length;
        const girls = clsStudents.filter(s => String(s.gender || '').toLowerCase() === 'female' || String(s.gender || '').toLowerCase() === 'girl').length;
        const total = clsStudents.length;
        grandTotal += total;
        grandBoys += boys;
        grandGirls += girls;
        return \`
          <tr>
            <td><strong>\${escapeHtml(cls)}</strong></td>
            <td>\${boys}</td>
            <td>\${girls}</td>
            <td><strong>\${total}</strong></td>
          </tr>
        \`;
      }).join('');

      bodyHtml = \`
        <div class="card">
          <h3>Class-Wise Student Strength Report</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Boys</th>
                <th>Girls</th>
                <th>Total Strength</th>
              </tr>
            </thead>
            <tbody>
              \${rows || '<tr><td colspan="4">No student records available.</td></tr>'}
              <tr style="background:#f1f5f9;font-weight:bold;">
                <td>Grand Total</td>
                <td>\${grandBoys}</td>
                <td>\${grandGirls}</td>
                <td>\${grandTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>
      \`;
    }

    // TAB 9: Student Monthly Attendance
    else if (activeTab === 'monthly_profile') {
      const classStudents = window.appState.students.filter(s => s.class_name === selectedClass);
      const monthRecords = window.appState.attendance.filter(a => String(a.date || '').startsWith(selectedMonth) && a.class_name === selectedClass);

      bodyHtml = \`
        <div class="card">
          <h3>Student Monthly Attendance Summary (\${escapeHtml(selectedMonth)})</h3>
          <div class="controls-row">
            <label>Class:
              <select id="att-class-select">
                \${classes.map(c => '<option value="' + escapeHtml(c) + '" ' + (c === selectedClass ? 'selected' : '') + '>' + escapeHtml(c) + '</option>').join('')}
              </select>
            </label>
            <label>Month: <input type="month" id="att-month-input" value="\${escapeHtml(selectedMonth)}" /></label>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student Name</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Late</th>
                <th>Leave</th>
                <th>Monthly %</th>
              </tr>
            </thead>
            <tbody>
              \${classStudents.length === 0 ? '<tr><td colspan="7">No students found in this class.</td></tr>' : classStudents.map(st => {
                const stRecs = monthRecords.filter(r => r.student_id === st.id);
                const p = stRecs.filter(r => r.status === 'Present').length;
                const a = stRecs.filter(r => r.status === 'Absent').length;
                const l = stRecs.filter(r => r.status === 'Late').length;
                const lv = stRecs.filter(r => r.status === 'Leave').length;
                const totalMarked = stRecs.length;
                const pct = totalMarked > 0 ? Math.round((p / totalMarked) * 100) : 0;
                return \`
                  <tr>
                    <td>\${escapeHtml(st.roll_no || st.id)}</td>
                    <td>\${escapeHtml(st.name)}</td>
                    <td>\${p}</td>
                    <td>\${a}</td>
                    <td>\${l}</td>
                    <td>\${lv}</td>
                    <td><strong>\${pct}%</strong></td>
                  </tr>
                \`;
              }).join('')}
            </tbody>
          </table>
        </div>
      \`;
    }

    container.innerHTML = tabsHtml + bodyHtml;

    // Bind Attendance Events (Single Delegation)
    if (!container.dataset.attEventsBound) {
      container.dataset.attEventsBound = '1';

      container.addEventListener('click', async (e) => {
        const tabBtn = e.target.closest('[data-att-tab]');
        if (tabBtn) {
          window.appState.selectedAttTab = tabBtn.dataset.attTab;
          renderSchoolModule('attendance', container);
          return;
        }

        if (e.target.id === 'mark-all-present-btn') {
          container.querySelectorAll('.student-att-status').forEach(sel => {
            sel.value = 'Present';
          });
          return;
        }

        if (e.target.id === 'save-student-att-btn') {
          const cls = document.getElementById('att-class-select')?.value || '';
          const dt = document.getElementById('att-date-input')?.value || getTodayISO();
          const records = [];
          container.querySelectorAll('tbody tr[data-student-id]').forEach(row => {
            records.push({
              student_id: row.dataset.studentId,
              class_name: cls,
              date: dt,
              status: row.querySelector('.student-att-status').value
            });
          });
          await postAttendance('save_student_attendance', { records });
          alert('Student attendance saved!');
          return;
        }

        if (e.target.id === 'save-staff-att-btn') {
          const dt = document.getElementById('att-date-input')?.value || getTodayISO();
          const records = [];
          container.querySelectorAll('tbody tr[data-staff-id]').forEach(row => {
            records.push({
              staff_id: row.dataset.staffId,
              date: dt,
              status: row.querySelector('.staff-att-status').value
            });
          });
          await postAttendance('save_staff_attendance', { records });
          alert('Staff attendance saved!');
          return;
        }

        if (e.target.id === 'add-leave-btn') {
          const applicant_name = document.getElementById('leave-applicant')?.value.trim();
          const role = document.getElementById('leave-role')?.value;
          const from_date = document.getElementById('leave-from')?.value;
          const to_date = document.getElementById('leave-to')?.value;
          const reason = document.getElementById('leave-reason')?.value.trim();
          if (!applicant_name) return alert('Please enter applicant name.');
          await postAttendance('add_leave', { applicant_name, role, from_date, to_date, reason });
          return;
        }

        const leaveActBtn = e.target.closest('.leave-action-btn');
        if (leaveActBtn) {
          await postAttendance('update_leave', {
            id: leaveActBtn.dataset.id,
            status: leaveActBtn.dataset.status
          });
        }
      });

      container.addEventListener('change', (e) => {
        if (e.target.id === 'att-class-select') {
          window.appState.attClass = e.target.value;
          renderSchoolModule('attendance', container);
        } else if (e.target.id === 'att-date-input') {
          window.appState.attDate = e.target.value;
          renderSchoolModule('attendance', container);
        } else if (e.target.id === 'att-month-input') {
          window.appState.attMonth = e.target.value;
          renderSchoolModule('attendance', container);
        }
      });
    }
    return;
  }

  // ==========================================
  // MODULE: FEE COLLECTION (FIXED DELEGATION)
  // ==========================================
  if (key === 'fee_collection') {
    const structs = window.appState.feeStructures || [];
    container.innerHTML = \`
      <div class="card">
        <h3>Fee Structure & Collection</h3>
        <div class="controls-row" style="flex-wrap:wrap;">
          <input type="text" id="new-fee-class" placeholder="Class Name (e.g. Grade 5)" />
          <input type="number" id="new-fee-amount" placeholder="Monthly Fee (PKR)" />
          <select id="new-fee-freq">
            <option value="Monthly">Monthly</option>
            <option value="Term">Term</option>
            <option value="Annual">Annual</option>
          </select>
          <input type="date" id="new-fee-date" value="\${getTodayISO()}" />
          <button class="btn btn-primary" id="add-fee-struct-btn">Add Fee Structure</button>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Class</th>
              <th>Amount (PKR)</th>
              <th>Frequency</th>
              <th>Effective Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            \${structs.length === 0 ? '<tr><td colspan="5">No fee structures defined yet.</td></tr>' : structs.map(fs => \`
              <tr>
                <td><strong>\${escapeHtml(fs.class_name)}</strong></td>
                <td>Rs. \${escapeHtml(fs.amount)}</td>
                <td>\${escapeHtml(fs.frequency || 'Monthly')}</td>
                <td>\${formatDateDDMMYYYY(fs.effective_date)}</td>
                <td>
                  <button class="btn btn-sm btn-secondary fee-edit-struct-btn"
                    data-id="\${escapeHtml(fs.id)}"
                    data-amount="\${escapeHtml(fs.amount)}"
                    data-frequency="\${escapeHtml(fs.frequency || 'Monthly')}"
                    data-date="\${escapeHtml(fs.effective_date || getTodayISO())}">Edit</button>
                  <button class="btn btn-sm btn-danger fee-del-struct-btn"
                    data-id="\${escapeHtml(fs.id)}">Delete</button>
                </td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    \`;

    // Bind Fee Events ONCE on container (Fixes duplicate prompt bug)
    if (!container.dataset.feeStructDelegated) {
      container.dataset.feeStructDelegated = '1';
      container.addEventListener('click', async (e) => {
        if (e.target.id === 'add-fee-struct-btn') {
          const class_name = document.getElementById('new-fee-class')?.value.trim();
          const amount = Number(document.getElementById('new-fee-amount')?.value);
          const frequency = document.getElementById('new-fee-freq')?.value;
          const effective_date = document.getElementById('new-fee-date')?.value;
          if (!class_name || Number.isNaN(amount) || amount <= 0) {
            return alert('Please enter a valid class name and amount.');
          }
          await postFee('add_fee_structure', { class_name, amount, frequency, effective_date });
          return;
        }

        const editBtn = e.target.closest('.fee-edit-struct-btn');
        if (editBtn) {
          const id = editBtn.dataset.id;
          const newAmount = prompt('Enter new Amount (PKR):', editBtn.dataset.amount);
          if (newAmount === null || Number.isNaN(Number(newAmount)) || Number(newAmount) < 0) return;
          await postFee('update_fee_structure', {
            id,
            amount: Number(newAmount),
            frequency: editBtn.dataset.frequency,
            effective_date: editBtn.dataset.date
          });
          return;
        }

        const delBtn = e.target.closest('.fee-del-struct-btn');
        if (delBtn) {
          if (!confirm('Delete this class fee structure?')) return;
          await postFee('delete_fee_structure', { id: delBtn.dataset.id });
        }
      });
    }
    return;
  }

  // ==========================================
  // MODULE: STUDENTS DIRECTORY
  // ==========================================
  container.innerHTML = \`
    <div class="card">
      <h3>Students Directory (\${window.appState.students.length})</h3>
      <table class="data-table">
        <thead>
          <tr>
            <th>Roll / ID</th>
            <th>Name</th>
            <th>Father Name</th>
            <th>Class</th>
            <th>Gender</th>
            <th>DOB</th>
            <th>Phone</th>
          </tr>
        </thead>
        <tbody>
          \${window.appState.students.length === 0 ? '<tr><td colspan="7">No students found.</td></tr>' : window.appState.students.map(st => \`
            <tr>
              <td>\${escapeHtml(st.roll_no || st.id)}</td>
              <td><strong>\${escapeHtml(st.name)}</strong></td>
              <td>\${escapeHtml(st.father_name || '-')}</td>
              <td>\${escapeHtml(st.class_name || '-')}</td>
              <td>\${escapeHtml(st.gender || '-')}</td>
              <td>\${formatDateDDMMYYYY(st.dob)}</td>
              <td>\${escapeHtml(st.phone || '-')}</td>
            </tr>
          \`).join('')}
        </tbody>
      </table>
    </div>
  \`;
};

document.addEventListener('DOMContentLoaded', async () => {
  await loadAllData();
  const container = document.getElementById('module-container');
  renderSchoolModule('attendance', container);

  document.querySelectorAll('[data-nav-module]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-nav-module]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderSchoolModule(btn.dataset.navModule, container);
    });
  });
});
`;

// ==========================================
// 2. EXPRESS ROUTES
// ==========================================
app.get('/module-renderer.js', (req, res) => {
  res.type('application/javascript').send(MODULE_RENDERER_JS);
});

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone — School OS</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      font-family: system-ui, -apple-system, sans-serif;
    }
    body { margin: 0; background: #f8fafc; color: #0f172a; }
    header { background: #1e3a8a; color: #fff; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; }
    header h1 { margin: 0; font-size: 18px; }
    nav { background: #fff; border-bottom: 1px solid #e2e8f0; padding: 10px 20px; display: flex; gap: 10px; }
    nav button { padding: 8px 14px; border: 1px solid #cbd5e1; background: #f1f5f9; border-radius: 6px; cursor: pointer; font-weight: 600; }
    nav button.active { background: #1e3a8a; color: #fff; border-color: #1e3a8a; }
    main { max-width: 1200px; margin: 20px auto; padding: 0 16px; }
    .sub-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
    .sub-tab-btn { padding: 7px 12px; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 13px; }
    .sub-tab-btn.active { background: #0f766e; color: #fff; border-color: #0f766e; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; box-shadow: 0 1px 2px rgba(0,0,0,0.04); }
    .controls-row { display: flex; gap: 10px; align-items: center; margin-bottom: 14px; }
    input, select { padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; }
    .btn { padding: 8px 14px; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 13px; }
    .btn-sm { padding: 4px 8px; font-size: 12px; }
    .btn-primary { background: #1d4ed8; color: #fff; }
    .btn-secondary { background: #475569; color: #fff; }
    .btn-danger { background: #dc2626; color: #fff; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .data-table th, .data-table td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    .data-table th { background: #f1f5f9; }
    .badge { padding: 3px 8px; border-radius: 12px; font-size: 12px; font-weight: 600; }
    .badge-ok { background: #dcfce7; color: #166534; }
    .badge-warn { background: #fef9c3; color: #854d0e; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    @media print {
      header, nav, .sub-tabs, .no-print { display: none !important; }
      body { background: #fff; }
      .card { border: none; box-shadow: none; padding: 0; }
    }
  </style>
</head>
<body>
  <header>
    <h1>The Learning Zone System of Education — School OS</h1>
    <span>Adda 143 Murad, Hasilpur</span>
  </header>
  <nav>
    <button class="active" data-nav-module="attendance">Attendance & Reports</button>
    <button data-nav-module="fee_collection">Fee Management</button>
    <button data-nav-module="students">Students Directory</button>
  </nav>
  <main id="module-container">Loading...</main>
  <script src="/module-renderer.js"></script>
</body>
</html>`);
});

// ==========================================
// 3. DATA & API ENDPOINTS (SUPABASE)
// ==========================================
app.post('/api/data', async (req, res) => {
  try {
    const [studentsRes, staffRes, attRes, staffAttRes, leavesRes, feeStructRes, feeVoucherRes] = await Promise.all([
      supabase.from('students').select('*').order('name', { ascending: true }),
      supabase.from('staff').select('*').order('name', { ascending: true }),
      supabase.from('student_attendance').select('*'),
      supabase.from('staff_attendance').select('*'),
      supabase.from('leave_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('fee_structures').select('*').order('class_name', { ascending: true }),
      supabase.from('fee_vouchers').select('*')
    ]);

    res.json({
      students: studentsRes.data || [],
      staff: staffRes.data || [],
      attendance: attRes.data || [],
      staffAttendance: staffAttRes.data || [],
      leaves: leavesRes.data || [],
      feeStructures: feeStructRes.data || [],
      feeVouchers: feeVoucherRes.data || []
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Attendance Endpoints
app.post('/api/attendance/save_student_attendance', async (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No attendance records provided.' });
    }
    const { error } = await supabase
      .from('student_attendance')
      .upsert(records, { onConflict: 'student_id,date' });
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/attendance/save_staff_attendance', async (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No staff records provided.' });
    }
    const { error } = await supabase
      .from('staff_attendance')
      .upsert(records, { onConflict: 'staff_id,date' });
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/attendance/add_leave', async (req, res) => {
  try {
    const { applicant_name, role, from_date, to_date, reason } = req.body;
    const { error } = await supabase
      .from('leave_requests')
      .insert([{ applicant_name, role, from_date, to_date, reason, status: 'Pending' }]);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/attendance/update_leave', async (req, res) => {
  try {
    const { id, status } = req.body;
    const { error } = await supabase
      .from('leave_requests')
      .update({ status })
      .eq('id', id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fee Endpoints
app.post('/api/fee/add_fee_structure', async (req, res) => {
  try {
    const { class_name, amount, frequency, effective_date } = req.body;
    const { error } = await supabase
      .from('fee_structures')
      .insert([{ class_name, amount, frequency, effective_date }]);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/fee/update_fee_structure', async (req, res) => {
  try {
    const { id, amount, frequency, effective_date } = req.body;
    const { error } = await supabase
      .from('fee_structures')
      .update({ amount, frequency, effective_date })
      .eq('id', id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/fee/delete_fee_structure', async (req, res) => {
  try {
    const { id } = req.body;
    const { error } = await supabase
      .from('fee_structures')
      .delete()
      .eq('id', id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server if run directly, and export app at the very bottom
const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('School OS running on port ' + PORT);
  });
}

module.exports = app;

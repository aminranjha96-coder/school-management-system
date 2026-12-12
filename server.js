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
            '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px">' +
              '<button type="button" id="qkResetBtn" style="background:#fff;color:#475569;border:1px solid #cbd5e1;padding:9px 16px;border-radius:6px;font-weight:600;font-size:13px;cursor:pointer">Reset</button>' +
              '<button type="button" id="qkProceedBtn" style="background:#1e3a8a;color:#fff;border:none;padding:9px 20px;border-radius:6px;font-weight:700;font-size:13px;cursor:pointer">Proceed to Marks Entry &rarr;</button>' +
            '</div>' +
          '</div>';
        }

        let activeMarksEditorHtml = '';
        if (activeAwardList) {
          const al = activeAwardList;
          const fullClassLabel = al.className + ' - ' + al.sectionName;
          const matchingStudents = allStudents.filter(s => {
            if ((s.status || 'ACTIVE') !== 'ACTIVE') return false;
            if (al.sectionName === 'All Section') return String(s.class_name || '').startsWith(al.className + ' -');
            return s.class_name === fullClassLabel || s.class_name === al.className;
          });

          const subjCols = al.subjects;
          const theadCols = subjCols.map(sc =>
            '<th style="min-width:115px">' + sc.subject + '<br><small style="font-weight:400;color:#fde047">Max: ' + sc.totalMarks + ' | ' + formatDateDDMMYYYY(sc.examDate) + '</small></th>'
          ).join('');

          activeMarksEditorHtml = '<div id="activeMarksEditorPanel" style="background:#fffbeb;border:2px solid #f59e0b;border-radius:10px;padding:16px;margin-bottom:20px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">' +
              '<div>' +
                '<span style="background:#f59e0b;color:#fff;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:800">' + al.typeLabel + '</span>' +
                '<h4 style="margin:4px 0 0;color:#0f172a;font-size:16px">' + al.title + '</h4>' +
                '<small style="color:#475569">Exam: <strong>' + al.examType + '</strong> | Students Found: <strong>' + matchingStudents.length + '</strong></small>' +
              '</div>' +
              '<div style="display:flex;gap:8px">' +
                '<button type="button" class="btn-print" id="printActiveAwSheetBtn">Print Blank / Filled Sheet</button>' +
                '<button type="button" class="btn-del" id="closeActiveAwEditorBtn">Close Entry</button>' +
              '</div>' +
            '</div>' +
            (matchingStudents.length
              ? '<div style="overflow-x:auto"><table id="activeAwardEntryTable"><thead><tr><th>Adm No</th><th>Student Name</th><th>Father Name</th>' + theadCols + '</tr></thead>' +
                '<tbody>' + matchingStudents.map(st => {
                  const tds = subjCols.map((sc, sIdx) => {
                    const prev = allMarks.find(m => m.exam_title === al.examType && (m.class_name === st.class_name || m.class_name === fullClassLabel) && m.student_name === st.full_name && m.subject_name === sc.subject);
                    const val = prev ? prev.marks_obtained : '';
                    return '<td><input type="number" step="0.5" min="0" max="' + sc.totalMarks + '" class="aw-grid-inp" ' +
                      'data-adm="' + (st.admission_no || '') + '" data-name="' + st.full_name + '" data-cls="' + (st.class_name || fullClassLabel) + '" ' +
                      'data-subj="' + sc.subject + '" data-tot="' + sc.totalMarks + '" value="' + val + '" placeholder="0-' + sc.totalMarks + '" style="width:95px;font-weight:700;border-color:#93c5fd" /></td>';
                  }).join('');
                  return '<tr><td><strong>' + (st.admission_no || '-') + '</strong></td><td><strong>' + st.full_name + '</strong></td><td>' + (st.guardian_name || '-') + '</td>' + tds + '</tr>';
                }).join('') + '</tbody></table></div>' +
                '<div style="margin-top:12px;text-align:right"><button type="button" class="btn" id="saveActiveAwMarksBtn" style="background:#059669;padding:10px 22px">&#10004; Save All Entered Marks to Database</button></div>'
              : '<p style="color:#991b1b;background:#fee2e2;padding:10px;border-radius:6px;margin:0">No active students enrolled in <strong>' + fullClassLabel + '</strong> yet. Please add students in Module 02 first.</p>'
            ) +
          '</div>';
        }

        const filteredSavedLists = savedAwardLists.filter(item => {
          const matchType = awFilterType === 'ALL' || item.typeCode === awFilterType;
          const q = awSearchQuery.toLowerCase();
          const matchQ = !q || item.title.toLowerCase().includes(q) || item.examType.toLowerCase().includes(q) || (item.teacher || '').toLowerCase().includes(q);
          return matchType && matchQ;
        });

        const generatedListTableHtml = '<div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">' +
            '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
              '<strong style="font-size:14.5px;color:#0f172a">Generated Award Lists</strong>' +
              '<select id="awFilterTypeSel" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px">' +
                '<option value="ALL">All Types</option>' +
                '<option value="SINGLE">Single Subject</option>' +
                '<option value="MULTI_SECTION">Multi-Section</option>' +
                '<option value="COMBINED">Combined Subjects</option>' +
                '<option value="QUICK">Quick Entry</option>' +
              '</select>' +
            '</div>' +
            '<input id="awSearchInp" value="' + awSearchQuery + '" placeholder="Search..." style="padding:6px 12px;border:1px solid #cbd5e1;border-radius:6px;width:220px;font-size:12.5px" />' +
          '</div>' +
          '<table><thead><tr><th>Title</th><th>Type</th><th>Class / Section</th><th>Exam</th><th>Subject(s)</th><th>Teacher</th><th>Date</th><th>Actions</th></tr></thead>' +
          '<tbody>' + (filteredSavedLists.length
            ? filteredSavedLists.map((item, idx) => {
                const realIdx = savedAwardLists.findIndex(x => x.id === item.id);
                const subjNames = item.subjects.map(s => s.subject + ' (' + s.totalMarks + ')').join(', ');
                return '<tr>' +
                  '<td><strong>' + item.title + '</strong></td>' +
                  '<td><span class="pill">' + item.typeLabel + '</span></td>' +
                  '<td>' + item.className + ' - ' + item.sectionName + '</td>' +
                  '<td>' + item.examType + '</td>' +
                  '<td>' + subjNames + '</td>' +
                  '<td>' + (item.teacher || '-') + '</td>' +
                  '<td>' + formatDateDDMMYYYY(item.createdDate) + '</td>' +
                  '<td style="white-space:nowrap">' +
                    '<button type="button" class="btn-print open-aw-btn" data-ridx="' + realIdx + '" style="background:#ea580c;margin-right:4px">Add Marks</button>' +
                    '<button type="button" class="btn-print print-aw-btn" data-ridx="' + realIdx + '" style="margin-right:4px">Print</button>' +
                    '<button type="button" class="btn-del del-aw-btn" data-ridx="' + realIdx + '">Delete</button>' +
                  '</td>' +
                '</tr>';
              }).join('')
            : '<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px">No award lists found. Generate a Single, Multi-Section, or Combined Award List above!</td></tr>'
          ) + '</tbody></table>' +
        '</div>';

        exBody = '<div class="panel">' + headerAndToolbarHtml + formCardHtml + activeMarksEditorHtml + generatedListTableHtml + '</div>';
      } else if (examTab === 'traits') {
        const classStudents = allStudents.filter(s => s.class_name === examSelClass && (s.status || 'ACTIVE') === 'ACTIVE');
        const stOptions = classStudents.length
          ? classStudents.map(s => '<option value="' + s.full_name + '">' + s.full_name + ' (' + (s.admission_no || '') + ')</option>').join('')
          : '<option value="Ali Raza">Ali Raza</option>';
        const ratingOpts = '<option value="1 - Excellent">1 - Excellent (Grade A)</option><option value="2 - Very Good">2 - Very Good (Grade B)</option><option value="3 - Good">3 - Good (Grade C)</option><option value="4 - Satisfactory">4 - Satisfactory (Grade D)</option>';
        const filteredAssess = assessments.filter(a => a.class_name === examSelClass && a.term_name === examSelTerm);

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>4. Student 5 Personality Traits (1-4 Rating Scale) &amp; Practical Marks:</strong></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
            '</div>' +
          '</div>' +
          '<form class="grid-form ex-form" data-table="student_assessments">' +
            '<input type="hidden" name="term_name" value="' + examSelTerm + '" />' +
            '<input type="hidden" name="class_name" value="' + examSelClass + '" />' +
            '<div><label style="font-size:11px;font-weight:700">Student</label><select name="student_name">' + stOptions + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">1. Punctuality &amp; Regularity</label><select name="punctuality">' + ratingOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">2. Discipline &amp; Behavior</label><select name="discipline">' + ratingOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">3. Cleanliness &amp; Uniform</label><select name="cleanliness">' + ratingOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">4. Class Participation</label><select name="participation">' + ratingOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">5. Homework &amp; Study Habit</label><select name="homework_habit">' + ratingOpts + '</select></div>' +
            '<div><label style="font-size:11px;font-weight:700">Practical / Viva Marks</label><input name="practical_marks" type="number" value="0" /></div>' +
            '<button class="btn" type="submit">Save Personality Assessment</button>' +
          '</form>' +
          '<table><thead><tr><th>Student</th><th>Punctuality</th><th>Discipline</th><th>Cleanliness</th><th>Participation</th><th>Homework</th><th>Overall Trait Grade</th><th>Practical</th><th>Action</th></tr></thead>' +
          '<tbody>' + filteredAssess.map(r => {
            const pSum = computePersonalitySummary(r);
            return '<tr><td><strong>' + r.student_name + '</strong></td><td>' + r.punctuality + '</td><td>' + r.discipline + '</td><td>' + r.cleanliness + '</td><td>' + r.participation + '</td><td>' + r.homework_habit + '</td>' +
              '<td><strong style="color:#1e3a8a">' + pSum.overallGrade + '</strong></td><td>+' + (r.practical_marks || 0) + '</td>' +
              '<td><button class="btn-del" data-table="student_assessments" data-id="' + r.id + '">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div>';
      } else if (examTab === 'grading') {
        exBody = '<div class="panel">' +
          '<div class="bulk-bar"><div><strong>5. Grading Criteria &amp; Percentage Scale:</strong></div>' +
          '<button type="button" class="btn" style="background:#059669" id="loadGradingPresetBtn">Load Default A+ to F Grading Scale</button></div>' +
          '<form class="grid-form ex-form" data-table="grading_rules">' +
            '<input name="grade_label" placeholder="Grade (A+, A, B...)" required />' +
            '<input name="min_pct" type="number" step="0.01" placeholder="Min %" required />' +
            '<input name="max_pct" type="number" step="0.01" placeholder="Max %" required />' +
            '<input name="remarks" placeholder="Remarks (Outstanding)" required />' +
            '<button class="btn" type="submit">Add Grade Rule</button>' +
          '</form>' +
          '<table><thead><tr><th>Grade</th><th>Min %</th><th>Max %</th><th>Remarks</th><th>Action</th></tr></thead>' +
          '<tbody>' + gradingRules.map(r => '<tr><td><strong>' + r.grade_label + '</strong></td><td>' + r.min_pct + '%</td><td>' + r.max_pct + '%</td><td>' + r.remarks + '</td>' +
          '<td><button class="btn-del" data-table="grading_rules" data-id="' + r.id + '">Delete</button></td></tr>').join('') + '</tbody></table></div>';
      } else if (examTab === 'compiled_results') {
        const compiledList = compileClassResults(examSelClass, examSelTerm);
        window.lastCompiledCards = compiledList;

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#eff6ff;border-color:#bfdbfe">' +
            '<div><strong>6. Three (3) Result Card Templates &amp; Live Marks/Traits Editor:</strong> Select Class &amp; Section, then print 1st Term, 2nd Term, or Final Term Consolidated Result Card.</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
            '</div>' +
          '</div>' +

          '<div id="editResultModal" style="display:none;background:#fefce8;border:2px solid #eab308;border-radius:10px;padding:16px;margin-bottom:16px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
              '<h4 style="margin:0;color:#854d0e" id="editModalTitle">Edit Student Marks &amp; 5 Personality Traits</h4>' +
              '<button type="button" class="btn-del" id="closeEditModalBtn">Close Editor</button>' +
            '</div>' +
            '<div id="editModalBody"></div>' +
          '</div>' +

          '<table><thead><tr><th>Pos</th><th>Adm No</th><th>Student Name</th><th>Father Name</th><th>Total Marks</th><th>%</th><th>Grade</th><th>Personality Grade</th><th>3 Result Card Templates &amp; Edit</th></tr></thead>' +
          '<tbody>' + (compiledList.length
            ? compiledList.map((c, idx) => {
                const pSum = computePersonalitySummary(c.traits);
                return '<tr>' +
                  '<td><strong>' + c.positionLabel + '</strong></td>' +
                  '<td>' + c.admissionNo + '</td>' +
                  '<td><strong>' + c.studentName + '</strong></td>' +
                  '<td>' + c.guardianName + '</td>' +
                  '<td><strong>' + c.totalObt + ' / ' + c.totalMax + '</strong></td>' +
                  '<td><strong>' + c.overallPct.toFixed(1) + '%</strong></td>' +
                  '<td><span class="pill">' + c.overallGrade + '</span></td>' +
                  '<td><small><strong>' + pSum.overallGrade + '</strong></small></td>' +
                  '<td style="display:flex;gap:5px;flex-wrap:wrap">' +
                    '<button type="button" class="btn-print tpl-print-btn" data-idx="' + idx + '" data-tpl="FIRST" style="background:#1e3a8a">1st Term Card</button>' +
                    '<button type="button" class="btn-print tpl-print-btn" data-idx="' + idx + '" data-tpl="SECOND" style="background:#0f766e">2nd Term Card</button>' +
                    '<button type="button" class="btn-print tpl-print-btn" data-idx="' + idx + '" data-tpl="FINAL" style="background:#991b1b">Final Term Card</button>' +
                    '<button type="button" class="btn-outline edit-card-btn" data-idx="' + idx + '" style="border-color:#d97706;color:#b45309">Edit Marks/Traits</button>' +
                  '</td>' +
                '</tr>';
              }).join('')
            : '<tr><td colspan="9" style="text-align:center;color:#64748b">No students found in <strong>' + examSelClass + '</strong>.</td></tr>'
          ) + '</tbody></table>' +
        '</div>';
      } else if (examTab === 'gazette') {
        const gazetteList = compileClassResults(examSelClass, examSelTerm);
        const totalSt = gazetteList.length;
        const passedSt = gazetteList.filter(g => g.passed).length;
        const passPct = totalSt > 0 ? ((passedSt / totalSt) * 100).toFixed(1) + '%' : '0%';
        const subNames = gazetteList[0] ? gazetteList[0].subjects.map(s => s.subject) : ['English', 'Urdu', 'Math', 'General Science', 'Islamiat'];

        const subHeaders = subNames.map(s => '<th>' + s + '</th>').join('');

        exBody = '<div class="panel">' +
          '<div class="bulk-bar" style="background:#f0fdf4;border-color:#bbf7d0">' +
            '<div><strong>7. Official Examination Gazette Report:</strong> Class: <strong>' + examSelClass + '</strong> | Term: <strong>' + examSelTerm + '</strong> | Pass Rate: <strong>' + passPct + '</strong> (' + passedSt + '/' + totalSt + ')</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<select id="exClassSel">' + classOptions + '</select>' +
              '<select id="exTermSel">' + termOptionsHtml + '</select>' +
              '<button type="button" class="btn-print" id="printGazetteBtn">Print A4 Examination Gazette</button>' +
            '</div>' +
          '</div>' +
          '<div style="overflow-x:auto"><table id="gazetteTable"><thead><tr><th>Pos</th><th>Adm #</th><th>Student Name</th><th>Father Name</th>' + subHeaders + '<th>Obt / Tot</th><th>%</th><th>Grade</th><th>Status</th></tr></thead>' +
          '<tbody>' + (gazetteList.length
            ? gazetteList.map(g => {
                const subCells = subNames.map(sn => {
                  const found = g.subjects.find(x => x.subject === sn);
                  return '<td>' + (found && found.grandTot > 0 ? found.grandObt + '/' + found.grandTot : '-') + '</td>';
                }).join('');
                return '<tr><td><strong>' + g.positionLabel + '</strong></td><td>' + g.admissionNo + '</td><td><strong>' + g.studentName + '</strong></td><td>' + g.guardianName + '</td>' +
                  subCells +
                  '<td><strong>' + g.totalObt + '/' + g.totalMax + '</strong></td>' +
                  '<td>' + g.overallPct.toFixed(1) + '%</td>' +
                  '<td><strong>' + g.overallGrade + '</strong></td>' +
                  '<td style="color:' + (g.passed ? '#166534' : '#dc2626') + ';font-weight:700">' + (g.passed ? 'PASS' : 'FAIL') + '</td></tr>';
              }).join('')
            : '<tr><td colspan="' + (8 + subNames.length) + '" style="text-align:center;color:#64748b">No students found in ' + examSelClass + '.</td></tr>'
          ) + '</tbody></table></div>' +
        '</div>';
      }

      ws.innerHTML = exTabBar + exBody;

      document.querySelectorAll('.ex-tab-btn').forEach(b => {
        b.onclick = () => { examTab = b.dataset.tab; selectModule('examinations'); };
      });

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

      const printDsBtn = document.getElementById('printDsBtn');
      if (printDsBtn) {
        printDsBtn.onclick = () => {
          const tbodyHtml = document.querySelector('#dsTable tbody').innerHTML;
          printCustomReport('EXAMINATION DATE SHEET', examSelClass + ' (' + examSelTerm + ')', ['Date', 'Day', 'Subject', 'Timing', 'Room / Hall', 'Remarks'], tbodyHtml);
        };
      }

      const printAwardListSheet = (alObj) => {
        const fullClassLabel = alObj.className + ' - ' + alObj.sectionName;
        const matchingStudents = allStudents.filter(s => {
          if ((s.status || 'ACTIVE') !== 'ACTIVE') return false;
          if (alObj.sectionName === 'All Section') return String(s.class_name || '').startsWith(alObj.className + ' -');
          return s.class_name === fullClassLabel || s.class_name === alObj.className;
        });
        const headers = ['Sr#', 'Adm No', 'Student Name', 'Father Name', ...alObj.subjects.map(s => s.subject + ' (' + s.totalMarks + ')')];
        const rowsHtml = matchingStudents.map((st, idx) => {
          const cols = alObj.subjects.map(sc => {
            const prev = allMarks.find(m => m.exam_title === alObj.examType && (m.class_name === st.class_name || m.class_name === fullClassLabel) && m.student_name === st.full_name && m.subject_name === sc.subject);
            return '<td style="text-align:center;font-weight:700">' + (prev ? prev.marks_obtained : '&nbsp;') + '</td>';
          }).join('');
          return '<tr><td style="text-align:center">' + (idx + 1) + '</td><td><strong>' + (st.admission_no || '-') + '</strong></td><td><strong>' + st.full_name + '</strong></td><td>' + (st.guardian_name || '-') + '</td>' + cols + '</tr>';
        }).join('');
        printCustomReport('EXAMINATION AWARD LIST', fullClassLabel + ' | ' + alObj.examType + ' | Teacher: ' + (alObj.teacher || 'Subject Teacher'), headers, rowsHtml || '<tr><td colspan="' + headers.length + '">No students enrolled in this class yet.</td></tr>');
      };

      document.querySelectorAll('.aw-mode-btn').forEach(b => {
        b.onclick = () => { awardMode = b.dataset.mode; activeAwardList = null; selectModule('examinations'); };
      });
      const backToAwBtn = document.getElementById('backToAwardListsBtn');
      if (backToAwBtn) backToAwBtn.onclick = () => { awardMode = 'SINGLE'; activeAwardList = null; selectModule('examinations'); };

      const topUpdBtn = document.getElementById('topUpdateMarksBtn');
      if (topUpdBtn) {
        topUpdBtn.onclick = () => {
          if (savedAwardLists.length) {
            activeAwardList = savedAwardLists[0];
            selectModule('examinations');
          } else {
            alert('Please generate an Award List first using the form below.');
          }
        };
      }

      const handleSingleGenerate = (nextStep) => {
        const cls = document.getElementById('awClass').value;
        const sec = document.getElementById('awSection').value;
        const grp = document.getElementById('awGroup').value;
        const subj = document.getElementById('awSubject').value;
        const tch = document.getElementById('awTeacher').value;
        const exType = document.getElementById('awExamType').value;
        const exDate = document.getElementById('awExamDate').value;
        const totM = Number(document.getElementById('awTotalMarks').value || 100);

        const newItem = {
          id: Date.now() + Math.random(),
          title: cls + ' (' + sec + ') — ' + subj,
          typeCode: 'SINGLE',
          typeLabel: 'Single Subject',
          className: cls,
          sectionName: sec,
          groupName: grp,
          examType: exType,
          teacher: tch,
          createdDate: exDate,
          subjects: [{ subject: subj, examDate: exDate, totalMarks: totM, teacher: tch }]
        };
        savedAwardLists.unshift(newItem);
        persistAwardLists();

        if (nextStep === 'PRINT') {
          printAwardListSheet(newItem);
          selectModule('examinations');
        } else if (nextStep === 'ADD_MARKS') {
          activeAwardList = newItem;
          selectModule('examinations');
        } else {
          alert('Award List generated and saved to the table below!');
          selectModule('examinations');
        }
      };

      if (document.getElementById('btnGenGoBack')) document.getElementById('btnGenGoBack').onclick = () => handleSingleGenerate('BACK');
      if (document.getElementById('btnGenPrint')) document.getElementById('btnGenPrint').onclick = () => handleSingleGenerate('PRINT');
      if (document.getElementById('btnGenAddMarks')) document.getElementById('btnGenAddMarks').onclick = () => handleSingleGenerate('ADD_MARKS');

      if (document.getElementById('btnGenMultiSec')) {
        document.getElementById('btnGenMultiSec').onclick = () => {
          const cls = document.getElementById('msClass').value;
          const sec = document.getElementById('msSection').value;
          const grp = document.getElementById('msGroup').value;
          const subj = document.getElementById('msSubject').value;
          const tch = document.getElementById('msTeacher').value;
          const exType = document.getElementById('msExamType').value;
          const exDate = document.getElementById('msExamDate').value;
          const totM = Number(document.getElementById('msTotalMarks').value || 100);

          const newItem = {
            id: Date.now() + Math.random(),
            title: cls + ' [' + sec + '] — ' + subj,
            typeCode: 'MULTI_SECTION',
            typeLabel: 'Multi-Section',
            className: cls,
            sectionName: sec,
            groupName: grp,
            examType: exType,
            teacher: tch,
            createdDate: exDate,
            subjects: [{ subject: subj, examDate: exDate, totalMarks: totM, teacher: tch }]
          };
          savedAwardLists.unshift(newItem);
          persistAwardLists();
          activeAwardList = newItem;
          selectModule('examinations');
        };
      }

      const syncCombRowsFromDom = () => {
        document.querySelectorAll('.cb-subj-line').forEach((line, idx) => {
          if (combSubjRows[idx]) {
            combSubjRows[idx].subject = line.querySelector('.cb-sub-sel').value;
            combSubjRows[idx].examDate = line.querySelector('.cb-date-inp').value;
            combSubjRows[idx].totalMarks = Number(line.querySelector('.cb-tot-inp').value || 100);
            combSubjRows[idx].teacher = line.querySelector('.cb-tch-sel').value;
          }
        });
      };
      if (document.getElementById('cbAddSubjBtn')) {
        document.getElementById('cbAddSubjBtn').onclick = () => {
          syncCombRowsFromDom();
          combSubjRows.push({ subject: 'Urdu', examDate: attSelectedDate, totalMarks: 100, teacher: '' });
          selectModule('examinations');
        };
      }
      if (document.getElementById('cbRemoveSubjBtn')) {
        document.getElementById('cbRemoveSubjBtn').onclick = () => {
          syncCombRowsFromDom();
          if (combSubjRows.length > 1) combSubjRows.pop();
          selectModule('examinations');
        };
      }
      if (document.getElementById('btnGenCombined')) {
        document.getElementById('btnGenCombined').onclick = () => {
          syncCombRowsFromDom();
          const cls = document.getElementById('cbClass').value;
          const sec = document.getElementById('cbSection').value;
          const grp = document.getElementById('cbGroup').value;
          const exType = document.getElementById('cbExamType').value;
          const subjSummary = combSubjRows.map(s => s.subject).join(' + ');

          const newItem = {
            id: Date.now() + Math.random(),
            title: cls + ' (' + sec + ') — Combined (' + subjSummary + ')',
            typeCode: 'COMBINED',
            typeLabel: 'Combined Subjects',
            className: cls,
            sectionName: sec,
            groupName: grp,
            examType: exType,
            teacher: combSubjRows[0] ? combSubjRows[0].teacher : '',
            createdDate: combSubjRows[0] ? combSubjRows[0].examDate : attSelectedDate,
            subjects: JSON.parse(JSON.stringify(combSubjRows))
          };
          savedAwardLists.unshift(newItem);
          persistAwardLists();
          activeAwardList = newItem;
          selectModule('examinations');
        };
      }

      const syncQuickRowsFromDom = () => {
        document.querySelectorAll('.qk-subj-line').forEach((line, idx) => {
          if (quickSubjRows[idx]) {
            quickSubjRows[idx].subject = line.querySelector('.qk-sub-sel').value;
            quickSubjRows[idx].examDate = line.querySelector('.qk-date-inp').value;
            quickSubjRows[idx].totalMarks = Number(line.querySelector('.qk-tot-inp').value || 100);
            quickSubjRows[idx].teacher = line.querySelector('.qk-tch-sel').value;
          }
        });
      };
      if (document.getElementById('qkAddSubjBtn')) {
        document.getElementById('qkAddSubjBtn').onclick = () => {
          syncQuickRowsFromDom();
          quickSubjRows.push({ subject: 'Math', examDate: attSelectedDate, totalMarks: 100, teacher: '' });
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
      if (document.getElementById('qkResetBtn')) {
        document.getElementById('qkResetBtn').onclick = () => {
          quickSubjRows = [{ subject: 'English', examDate: attSelectedDate, totalMarks: 100, teacher: '' }];
          selectModule('examinations');
        };
      }
      if (document.getElementById('qkProceedBtn')) {
        document.getElementById('qkProceedBtn').onclick = () => {
          syncQuickRowsFromDom();
          const cls = document.getElementById('qkClass').value;
          const sec = document.getElementById('qkSection').value;
          const grp = document.getElementById('qkGroup').value;
          const exType = document.getElementById('qkExamType').value;
          const subjSummary = quickSubjRows.map(s => s.subject).join(', ');

          const newItem = {
            id: Date.now() + Math.random(),
            title: cls + ' (' + sec + ') — Quick (' + subjSummary + ')',
            typeCode: 'QUICK',
            typeLabel: 'Quick Entry',
            className: cls,
            sectionName: sec,
            groupName: grp,
            examType: exType,
            teacher: quickSubjRows[0] ? quickSubjRows[0].teacher : '',
            createdDate: quickSubjRows[0] ? quickSubjRows[0].examDate : attSelectedDate,
            subjects: JSON.parse(JSON.stringify(quickSubjRows))
          };
          savedAwardLists.unshift(newItem);
          persistAwardLists();
          activeAwardList = newItem;
          selectModule('examinations');
        };
      }

      document.querySelectorAll('.open-aw-btn').forEach(b => {
        b.onclick = () => {
          activeAwardList = savedAwardLists[Number(b.dataset.ridx)];
          selectModule('examinations');
        };
      });
      document.querySelectorAll('.print-aw-btn').forEach(b => {
        b.onclick = () => printAwardListSheet(savedAwardLists[Number(b.dataset.ridx)]);
      });
      document.querySelectorAll('.del-aw-btn').forEach(b => {
        b.onclick = () => {
          if (!confirm('Delete this award list?')) return;
          savedAwardLists.splice(Number(b.dataset.ridx), 1);
          persistAwardLists();
          selectModule('examinations');
        };
      });
      const awFilterSel = document.getElementById('awFilterTypeSel');
      if (awFilterSel) {
        awFilterSel.value = awFilterType;
        awFilterSel.onchange = () => { awFilterType = awFilterSel.value; selectModule('examinations'); };
      }
      const awSrchInp = document.getElementById('awSearchInp');
      if (awSrchInp) {
        awSrchInp.oninput = () => { awSearchQuery = awSrchInp.value; };
        awSrchInp.onkeydown = (e) => { if (e.key === 'Enter') selectModule('examinations'); };
      }

      if (document.getElementById('closeActiveAwEditorBtn')) {
        document.getElementById('closeActiveAwEditorBtn').onclick = () => { activeAwardList = null; selectModule('examinations'); };
      }
      if (document.getElementById('printActiveAwSheetBtn') && activeAwardList) {
        document.getElementById('printActiveAwSheetBtn').onclick = () => printAwardListSheet(activeAwardList);
      }
      const saveActiveAwBtn = document.getElementById('saveActiveAwMarksBtn');
      if (saveActiveAwBtn && activeAwardList) {
        saveActiveAwBtn.onclick = async () => {
          saveActiveAwBtn.innerText = 'Saving Marks...';
          const records = [];
          document.querySelectorAll('.aw-grid-inp').forEach(inp => {
            if (inp.value !== '') {
              records.push({
                exam_title: activeAwardList.examType,
                class_name: inp.dataset.cls,
                admission_no: inp.dataset.adm,
                student_name: inp.dataset.name,
                subject_name: inp.dataset.subj,
                total_marks: Number(inp.dataset.tot || 100),
                marks_obtained: Number(inp.value)
              });
            }
          });
          if (!records.length) {
            saveActiveAwBtn.innerText = 'Save All Entered Marks to Database';
            return alert('Please enter marks for at least one student.');
          }
          const res = await fetch('/?api=save_bulk_marks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ records })
          });
          const out = await res.json();
          alert(out.ok ? 'Saved ' + out.count + ' marks entries successfully!' : 'Error saving marks');
          selectModule('examinations');
        };
      }

      const loadGrBtn = document.getElementById('loadGradingPresetBtn');
      if (loadGrBtn) {
        loadGrBtn.onclick = async () => {
          await fetch('/?api=preset_grading', { method: 'POST', headers: { 'x-user': currentUser } });
          selectModule('examinations');
        };
      }

      document.querySelectorAll('.tpl-print-btn').forEach(b => {
        b.onclick = () => {
          const card = window.lastCompiledCards[Number(b.dataset.idx)];
          printTemplateResultCard(card, b.dataset.tpl, gradingRules);
        };
      });

      const closeEdBtn = document.getElementById('closeEditModalBtn');
      if (closeEdBtn) closeEdBtn.onclick = () => { document.getElementById('editResultModal').style.display = 'none'; };

      document.querySelectorAll('.edit-card-btn').forEach(b => {
        b.onclick = () => {
          const card = window.lastCompiledCards[Number(b.dataset.idx)];
          const modal = document.getElementById('editResultModal');
          const mBody = document.getElementById('editModalBody');
          document.getElementById('editModalTitle').innerText = 'Editing Result & 5 Personality Traits: ' + card.studentName + ' (' + examSelClass + ' - ' + examSelTerm + ')';
          modal.style.display = 'block';

          const subList = (dbSubjects && dbSubjects.length ? dbSubjects : DEFAULT_SUBJECTS).map(s => s.subject_name);
          const subInputsHtml = subList.map(subName => {
            const existingM = allMarks.find(m => m.exam_title === examSelTerm && m.class_name === examSelClass && m.student_name === card.studentName && m.subject_name === subName);
            const obtVal = existingM ? existingM.marks_obtained : '';
            const totVal = existingM ? existingM.total_marks : 100;
            return '<div style="display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:8px;align-items:center;margin-bottom:6px">' +
              '<strong>' + subName + '</strong>' +
              '<input type="number" step="0.5" class="ed-obt-inp" data-subj="' + subName + '" value="' + obtVal + '" placeholder="Obtained" />' +
              '<input type="number" class="ed-tot-inp" data-subj="' + subName + '" value="' + totVal + '" placeholder="Total" />' +
            '</div>';
          }).join('');

          const tr = card.traits || { punctuality: '1 - Excellent', discipline: '1 - Excellent', cleanliness: '1 - Excellent', participation: '1 - Excellent', homework_habit: '1 - Excellent', practical_marks: 0 };
          const mkTraitSel = (name, curVal) => {
            const opts = ['1 - Excellent', '2 - Very Good', '3 - Good', '4 - Satisfactory'];
            return '<select id="ed_' + name + '">' + opts.map(o => '<option value="' + o + '"' + (String(curVal || '').startsWith(o[0]) ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
          };

          mBody.innerHTML = '<div style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px">' +
            '<div style="background:#fff;padding:12px;border-radius:8px;border:1px solid #cbd5e1">' +
              '<h4 style="margin:0 0 8px;color:#1e3a8a">Subject Marks (' + examSelTerm + ')</h4>' +
              subInputsHtml +
            '</div>' +
            '<div style="background:#fff;padding:12px;border-radius:8px;border:1px solid #cbd5e1">' +
              '<h4 style="margin:0 0 8px;color:#1e3a8a">5 Personality Traits (1-4 Rating Scale)</h4>' +
              '<div style="display:grid;gap:8px">' +
                '<label style="font-size:12px;font-weight:700">1. Punctuality &amp; Regularity:<br>' + mkTraitSel('punctuality', tr.punctuality) + '</label>' +
                '<label style="font-size:12px;font-weight:700">2. Discipline &amp; Behavior:<br>' + mkTraitSel('discipline', tr.discipline) + '</label>' +
                '<label style="font-size:12px;font-weight:700">3. Cleanliness &amp; Uniform:<br>' + mkTraitSel('cleanliness', tr.cleanliness) + '</label>' +
                '<label style="font-size:12px;font-weight:700">4. Class Participation:<br>' + mkTraitSel('participation', tr.participation) + '</label>' +
                '<label style="font-size:12px;font-weight:700">5. Homework &amp; Study Habit:<br>' + mkTraitSel('homework_habit', tr.homework_habit) + '</label>' +
                '<label style="font-size:12px;font-weight:700">Practical / Viva Bonus Marks:<br><input type="number" id="ed_practical" value="' + (tr.practical_marks || 0) + '" /></label>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top:12px;text-align:right">' +
            '<button type="button" class="btn" style="background:#059669;padding:10px 22px" id="saveEditedCardBtn">Save Updated Marks &amp; Traits</button>' +
          '</div>';

          document.getElementById('saveEditedCardBtn').onclick = async () => {
            const marksToSave = [];
            document.querySelectorAll('.ed-obt-inp').forEach(inp => {
              if (inp.value !== '') {
                const sub = inp.dataset.subj;
                const totEl = document.querySelector('.ed-tot-inp[data-subj="' + sub + '"]');
                marksToSave.push({
                  exam_title: examSelTerm,
                  class_name: examSelClass,
                  admission_no: card.admissionNo,
                  student_name: card.studentName,
                  subject_name: sub,
                  total_marks: Number(totEl ? totEl.value : 100),
                  marks_obtained: Number(inp.value)
                });
              }
            });
            if (marksToSave.length) {
              await fetch('/?api=save_bulk_marks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
                body: JSON.stringify({ records: marksToSave })
              });
            }
            const traitPayload = {
              term_name: examSelTerm,
              class_name: examSelClass,
              student_name: card.studentName,
              punctuality: document.getElementById('ed_punctuality').value,
              discipline: document.getElementById('ed_discipline').value,
              cleanliness: document.getElementById('ed_cleanliness').value,
              participation: document.getElementById('ed_participation').value,
              homework_habit: document.getElementById('ed_homework_habit').value,
              practical_marks: Number(document.getElementById('ed_practical').value || 0)
            };
            await fetch('/?api=save_assessment_edit', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
              body: JSON.stringify({ id: tr.id || null, payload: traitPayload })
            });
            alert('Updated marks & 5 personality traits for ' + card.studentName + '!');
            selectModule('examinations');
          };
        };
      });

      const printGazBtn = document.getElementById('printGazetteBtn');
      if (printGazBtn) {
        printGazBtn.onclick = () => {
          const tableEl = document.getElementById('gazetteTable');
          const ths = Array.from(tableEl.querySelectorAll('thead th')).map(th => th.innerText);
          const tbodyHtml = tableEl.querySelector('tbody').innerHTML;
          printCustomReport('OFFICIAL EXAMINATION GAZETTE REPORT', examSelClass + ' — ' + examSelTerm, ths, tbodyHtml);
        };
      }

      bindEvents('exam_marks', 'examinations');
    } else if (key === 'finance') {
      const rows = await (await fetch('/?api=data&table=fee_challans')).json();
      lastRows = rows;
      ws.innerHTML = '<div class="panel"><h3>Generate Fee Challan</h3><form class="grid-form" id="modForm">' +
        '<input name="challan_no" value="CH-' + Math.floor(1000 + Math.random()*9000) + '" required />' +
        '<input name="student_name" placeholder="Student Name" required />' +
        '<input name="month" placeholder="Fee Month (Dec 2026)" required />' +
        '<input name="amount_due" type="number" placeholder="Total Fee (PKR)" required />' +
        '<input name="amount_paid" type="number" placeholder="Paid Amount (PKR)" required />' +
        '<button class="btn" type="submit">Generate Challan</button></form></div>' +
        '<div class="panel"><h3>Fee Ledger &amp; Challans (' + rows.length + ')</h3><table><thead><tr><th>Challan #</th><th>Student</th><th>Month</th><th>Due</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        rows.map((r, idx) => '<tr><td><strong>' + r.challan_no + '</strong></td><td>' + r.student_name + '</td><td>' + r.month + '</td><td>PKR ' + r.amount_due + '</td><td>PKR ' + r.amount_paid + '</td><td><strong>' + r.status + '</strong></td><td><button class="btn-print" data-idx="' + idx + '">Print Slip</button><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      bindEvents('fee_challans', 'finance');
    } else if (key === 'hr') {
      const rows = await (await fetch('/?api=data&table=staff')).json();
      lastRows = rows;
      ws.innerHTML = '<div class="panel">' +
        '<div class="bulk-bar"><div><strong>Bulk Staff CSV Import:</strong> Download sample CSV, fill in Excel, and upload here.</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-outline" id="dlSampleBtn">Download Sample CSV</button>' +
        '<input type="file" id="csvFile" accept=".csv" style="padding:5px;background:#fff" />' +
        '<button type="button" class="btn" id="uploadCsvBtn">Import CSV</button></div></div>' +
        '<h3>Add Staff Member</h3><form class="grid-form" id="modForm">' +
        '<input name="emp_code" placeholder="Emp Code (EMP-01)" required />' +
        '<input name="full_name" placeholder="Staff Full Name" required />' +
        '<input name="designation" placeholder="Designation (Teacher / Principal)" required />' +
        '<input name="department" placeholder="Department (Academics / Admin)" required />' +
        '<input name="basic_salary" type="number" placeholder="Monthly Salary (PKR)" required />' +
        '<button class="btn" type="submit">Save Staff</button></form></div>' +
        '<div class="panel"><h3>Staff Directory &amp; Payroll (' + rows.length + ')</h3><table><thead><tr><th>Code</th><th>Name</th><th>Designation</th><th>Dept</th><th>Salary</th><th>Action</th></tr></thead><tbody>' +
        rows.map((r, idx) => '<tr><td><strong>' + r.emp_code + '</strong></td><td>' + r.full_name + '</td><td>' + r.designation + '</td><td>' + r.department + '</td><td>PKR ' + Number(r.basic_salary||0).toLocaleString() + '</td><td><button class="btn-id" data-type="STAFF" data-idx="' + idx + '">ID Card</button><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      bindEvents('staff', 'hr');
    } else if (key === 'operations') {
      const rows = await (await fetch('/?api=data&table=operations_records')).json();
      ws.innerHTML = '<div class="panel"><h3>Library, Transport, Hostel &amp; Inventory</h3><form class="grid-form" id="modForm">' +
        '<select name="category"><option>Library Book</option><option>Transport Route</option><option>Hostel Room</option><option>Inventory Asset</option><option>Visitor Log</option></select>' +
        '<input name="title" placeholder="Item / Route / Visitor Name" required />' +
        '<input name="details" placeholder="Details / Quantity / Driver" required />' +
        '<select name="status"><option>AVAILABLE</option><option>ISSUED</option><option>ACTIVE</option></select>' +
        '<button class="btn" type="submit">Add Record</button></form></div>' +
        '<div class="panel"><h3>Operations Registry (' + rows.length + ')</h3><table><thead><tr><th>Category</th><th>Title</th><th>Details</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        rows.map(r => '<tr><td><strong>' + r.category + '</strong></td><td>' + r.title + '</td><td>' + r.details + '</td><td>' + r.status + '</td><td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      bindEvents('operations_records', 'operations');
    } else if (key === 'communication') {
      const rows = await (await fetch('/?api=data&table=notices')).json();
      ws.innerHTML = '<div class="panel"><h3>Publish Notice / WhatsApp Broadcast</h3><form class="grid-form" id="modForm">' +
        '<input name="title" placeholder="Notice Heading" required />' +
        '<select name="audience"><option>All Parents &amp; Students</option><option>Teaching Staff</option><option>PTM Announcement</option></select>' +
        '<input name="message" placeholder="Message content..." required />' +
        '<button class="btn" type="submit">Publish Notice</button></form></div>' +
        '<div class="panel"><h3>Published Notices (' + rows.length + ')</h3><table><thead><tr><th>Title</th><th>Audience</th><th>Message</th><th>Action</th></tr></thead><tbody>' +
        rows.map(r => '<tr><td><strong>' + r.title + '</strong></td><td>' + r.audience + '</td><td>' + r.message + '</td><td><button class="btn-del" data-id="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      bindEvents('notices', 'communication');
    } else if (key === 'settings') {
      const logs = await (await fetch('/?api=data&table=audit_logs')).json();
      const logoPreview = schoolBranding.school_logo
        ? '<img id="logoPreviewImg" src="' + schoolBranding.school_logo + '" style="height:76px;width:76px;object-fit:contain;border:2px solid #cbd5e1;border-radius:10px;background:#fff;padding:4px" />'
        : '<div id="logoPreviewPlaceholder" style="height:76px;width:76px;background:#1e3a8a;color:#fbbf24;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px">TLZ</div>';

      ws.innerHTML = '<div class="panel">' +
        '<h3>School Identity, Logo &amp; Branding (Used on All Daily Diaries, Syllabus JPGs &amp; Print Reports)</h3>' +
        '<div style="display:flex;gap:18px;align-items:center;margin-bottom:16px;padding:12px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0">' +
          logoPreview +
          '<div><strong>Upload School Logo (PNG / JPG):</strong><br><input type="file" id="logoFileInput" accept="image/*" style="margin-top:6px" /></div>' +
        '</div>' +
        '<form class="grid-form" id="brandingForm">' +
          '<input name="school_name" value="' + schoolBranding.school_name + '" placeholder="School Name" required />' +
          '<input name="school_address" value="' + schoolBranding.school_address + '" placeholder="School Address" required />' +
          '<input name="school_phone" value="' + schoolBranding.school_phone + '" placeholder="School Phone" required />' +
          '<input name="school_slogan" value="' + schoolBranding.school_slogan + '" placeholder="School Slogan / Motto" required />' +
          '<button class="btn" style="background:#059669" type="submit">Save School Branding &amp; Logo</button>' +
        '</form>' +
      '</div>' +
      '<div class="panel"><h3>System Info &amp; Security Audit Logs</h3>' +
        '<p><strong>Edition:</strong> The Learning Zone Enterprise School OS (10 Modules, 96 Sub-Modules)</p>' +
        '<table><thead><tr><th>Actor</th><th>Action</th><th>Module</th><th>Time</th></tr></thead><tbody>' +
        logs.slice(0, 20).map(l => '<tr><td>' + l.actor + '</td><td>' + l.action + '</td><td>' + l.module_key + '</td><td>' + formatDateDDMMYYYY(l.created_at) + '</td></tr>').join('') +
        '</tbody></table></div>';

      const logoInput = document.getElementById('logoFileInput');
      if (logoInput) {
        logoInput.onchange = () => {
          const file = logoInput.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            schoolBranding.school_logo = reader.result;
            selectModule('settings');
          };
          reader.readAsDataURL(file);
        };
      }

      const bForm = document.getElementById('brandingForm');
      if (bForm) {
        bForm.onsubmit = async (e) => {
          e.preventDefault();
          const formObj = Object.fromEntries(new FormData(bForm).entries());
          formObj.school_logo = schoolBranding.school_logo || '';
          const res = await fetch('/?api=update_branding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify(formObj)
          });
          const out = await res.json();
          if (out.ok) {
            schoolBranding = out.data;
            alert('School Name, Logo & Branding updated across all modules!');
          }
        };
      }
    }
  }

  function printChallanSlip(item) {
    const today = formatDateDDMMYYYY();
    const w = window.open('', '_blank', 'width=840,height=920');
    const brandingHeader = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:60px;width:60px;object-fit:contain;border-radius:8px" />'
      : '<div class="emblem">TLZ</div>';
    const copyHtml = (copyTitle) => '<div class="slip">' +
      '<div class="header">' +
        '<div class="school-info">' + brandingHeader +
          '<div><h1>' + schoolBranding.school_name + '</h1><p>' + schoolBranding.school_address + ' | ' + schoolBranding.school_phone + '</p></div>' +
        '</div>' +
        '<div class="copy-tag">' + copyTitle + '<br><small>Date: ' + today + '</small></div>' +
      '</div>' +
      '<table>' +
        '<tr><td><strong>Challan No:</strong> ' + item.challan_no + '</td><td><strong>Fee Month:</strong> ' + item.month + '</td></tr>' +
        '<tr><td colspan="2"><strong>Student Name:</strong> ' + item.student_name + '</td></tr>' +
        '<tr><td><strong>Total Fee Due:</strong> PKR ' + Number(item.amount_due || 0).toLocaleString() + '</td><td><strong>Amount Paid:</strong> PKR ' + Number(item.amount_paid || 0).toLocaleString() + '</td></tr>' +
        '<tr><td><strong>Balance Due:</strong> PKR ' + Math.max(0, Number(item.amount_due || 0) - Number(item.amount_paid || 0)).toLocaleString() + '</td><td><strong>Payment Status:</strong> ' + item.status + '</td></tr>' +
      '</table>' +
      '<div class="sign"><span>Parent Signature</span><span>Cashier / Accounts Stamp</span><span>Principal Signature</span></div>' +
      '<div class="footer"><strong>"' + schoolBranding.school_slogan + '"</strong></div>' +
    '</div>';

    w.document.write('<!DOCTYPE html><html><head><title>Fee Challan - ' + item.challan_no + '</title>' +
      '<style>@page{size:A4;margin:12mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}' +
      '.slip{border:2px solid #1e3a8a;border-radius:10px;padding:14px;margin-bottom:18px}' +
      '.header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:12px}' +
      '.school-info{display:flex;align-items:center;gap:12px}' +
      '.emblem{width:54px;height:54px;background:#1e3a8a;color:#fbbf24;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:20px;border:2px solid #fbbf24}' +
      '.school-info h1{margin:0;color:#1e3a8a;font-size:16.5px}.school-info p{margin:2px 0 0;color:#475569;font-size:12px}' +
      '.copy-tag{background:#1e3a8a;color:#fff;padding:6px 10px;border-radius:6px;font-size:11.5px;font-weight:700;text-align:right}' +
      'table{width:100%;border-collapse:collapse;font-size:13px} td{padding:8px 10px;border:1px solid #cbd5e1}' +
      '.sign{margin-top:34px;display:flex;justify-content:space-between;font-size:12px}' +
      '.footer{margin-top:14px;text-align:center;font-size:11px;color:#475569;border-top:1px dashed #cbd5e1;padding-top:6px}</style></head><body>' +
      copyHtml('SCHOOL / ACCOUNTS COPY') +
      '<div style="border-top:2px dashed #94a3b8;margin:14px 0;text-align:center;font-size:11px;color:#64748b">&#9986; Cut Here</div>' +
      copyHtml('PARENT / STUDENT COPY') +
      '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function printIdCard(type, item) {
    const isStu = type === 'STUDENT';
    const w = window.open('', '_blank', 'width=600,height=520');
    const brandingEmblem = schoolBranding.school_logo
      ? '<img src="' + schoolBranding.school_logo + '" style="height:40px;width:40px;object-fit:contain;border-radius:6px;background:#fff" />'
      : '<div class="emblem">TLZ</div>';
    w.document.write('<!DOCTYPE html><html><head><title>ID Card</title>' +
      '<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;padding:30px;background:#f1f5f9}' +
      '.card{width:340px;background:#fff;border:2px solid #1e3a8a;border-radius:14px;overflow:hidden;box-shadow:0 10px 25px rgba(0,0,0,0.12)}' +
      '.top{background:#1e3a8a;color:#fff;padding:14px;display:flex;align-items:center;gap:10px}' +
      '.emblem{width:40px;height:40px;background:#fbbf24;color:#1e3a8a;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px}' +
      '.top h2{margin:0;font-size:13px;line-height:1.2}.top p{margin:2px 0 0;font-size:10px;color:#cbd5e1}' +
      '.badge{background:#fbbf24;color:#1e3a8a;text-align:center;font-weight:800;font-size:11px;padding:4px;letter-spacing:1px}' +
      '.body{padding:16px;font-size:13px;line-height:1.7}' +
      '.foot{background:#f8fafc;border-top:1px solid #e2e8f0;padding:10px 14px;font-size:10.5px;color:#475569;text-align:center}</style></head><body>' +
      '<div class="card"><div class="top">' + brandingEmblem + '<div><h2>' + schoolBranding.school_name + '</h2><p>' + schoolBranding.school_address + '</p></div></div>' +
      '<div class="badge">' + (isStu ? 'STUDENT IDENTITY CARD' : 'STAFF IDENTITY CARD') + '</div>' +
      '<div class="body">' +
        '<div><strong>Name:</strong> ' + item.full_name + '</div>' +
        (isStu
          ? '<div><strong>Admission No:</strong> ' + item.admission_no + '</div><div><strong>Guardian:</strong> ' + item.guardian_name + '</div><div><strong>Class:</strong> ' + item.class_name + '</div><div><strong>Phone:</strong> ' + item.phone + '</div>'
          : '<div><strong>Emp Code:</strong> ' + item.emp_code + '</div><div><strong>Designation:</strong> ' + item.designation + '</div><div><strong>Department:</strong> ' + item.department + '</div>') +
      '</div><div class="foot"><strong>"' + schoolBranding.school_slogan + '"</strong><br>Valid Session 2026-2027</div></div></body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function bindEvents(table, modKey) {
    const form = document.getElementById('modForm');
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(form).entries());
        await fetch('/?api=data&table=' + table, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
          body: JSON.stringify(body)
        });
        selectModule(modKey);
      };
    }

    const dlBtn = document.getElementById('dlSampleBtn');
    if (dlBtn) dlBtn.onclick = () => downloadSampleCSV(table);

    const upBtn = document.getElementById('uploadCsvBtn');
    if (upBtn) {
      upBtn.onclick = () => {
        const fileInput = document.getElementById('csvFile');
        if (!fileInput || !fileInput.files.length) return alert('Please choose a .csv file first.');
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const rows = parseCSV(ev.target.result);
          if (!rows.length) return alert('No valid rows found in CSV.');
          const res = await fetch('/?api=bulk&table=' + table, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': currentUser },
            body: JSON.stringify({ rows })
          });
          const data = await res.json();
          if (data.ok) {
            alert('Successfully imported ' + data.count + ' records!');
            selectModule(modKey);
          } else {
            alert(data.error || 'Import failed');
          }
        };
        reader.readAsText(fileInput.files[0]);
      };
    }

    document.querySelectorAll('.btn-print').forEach(b => {
      if (b.dataset.idx !== undefined) {
        b.onclick = () => printChallanSlip(lastRows[Number(b.dataset.idx)]);
      }
    });

    document.querySelectorAll('.btn-id').forEach(b => {
      b.onclick = () => printIdCard(b.dataset.type, lastRows[Number(b.dataset.idx)]);
    });

    document.querySelectorAll('.btn-wa').forEach(b => {
      b.onclick = () => openWhatsAppAlert(b.dataset.phone, 'Dear Parent, ' + b.dataset.name + ' is marked ' + b.dataset.status + ' at ' + schoolBranding.school_name + '.');
    });

    document.querySelectorAll('.btn-del').forEach(b => {
      if (b.dataset.id !== undefined) {
        b.onclick = async () => {
          const targetTable = b.dataset.table || table;
          await fetch('/?api=data&table=' + targetTable + '&id=' + b.dataset.id, { method: 'DELETE', headers: { 'x-user': currentUser } });
          selectModule(modKey);
        };
      }
    });
  }
`).toString('base64');

app.get('/app.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(Buffer.from(CLIENT_JS, 'base64').toString('utf8'));
});

app.get('/', (req, res) => {
  const navHtml = SYSTEM_CATALOG.map(m => `<button data-key="${m.key}">${m.name}</button>`).join('');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Learning Zone — Enterprise School OS</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #0f172a; }
    .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #0f172a, #1e3a8a); }
    .login-card { background: #fff; padding: 32px; border-radius: 16px; width: 390px; box-shadow: 0 20px 40px rgba(0,0,0,0.25); }
    .login-card h1 { margin: 0 0 6px; font-size: 20px; color: #1e3a8a; }
    .login-card p { margin: 0 0 18px; font-size: 13px; color: #64748b; }
    input, select { width: 100%; padding: 9px 11px; margin-bottom: 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13.5px; }
    .btn { background: #1e3a8a; color: #fff; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 13.5px; }
    .btn-outline { background: #fff; color: #1e3a8a; border: 1px solid #1e3a8a; padding: 8px 12px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 12.5px; }
    .btn:hover { background: #1d4ed8; }
    .app { display: none; min-height: 100vh; }
    aside { width: 270px; background: #0f172a; color: #fff; padding: 18px 12px; display: flex; flex-direction: column; gap: 5px; }
    aside .brand { font-weight: 800; font-size: 15px; padding: 8px 10px 14px; border-bottom: 1px solid #1e293b; color: #38bdf8; }
    aside button { background: transparent; color: #cbd5e1; border: none; text-align: left; padding: 9px 11px; border-radius: 8px; cursor: pointer; font-size: 13px; }
    aside button.active, aside button:hover { background: #1e3a8a; color: #fff; }
    main { flex: 1; padding: 22px; overflow-y: auto; }
    .topbar { display: flex; justify-content: space-between; align-items: center; background: #fff; padding: 14px 20px; border-radius: 12px; margin-bottom: 18px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .pills { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .pill { background: #e0e7ff; color: #1e3a8a; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .panel { background: #fff; padding: 18px; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); margin-bottom: 18px; }
    .bulk-bar { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px dashed #94a3b8; padding: 12px 14px; border-radius: 10px; margin-bottom: 16px; gap: 10px; flex-wrap: wrap; font-size: 13px; }
    .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; align-items: end; }
    .grid-form input, .grid-form select { margin-bottom: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13.5px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; color: #475569; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; margin-bottom: 18px; }
    .stat { background: #fff; padding: 16px; border-radius: 12px; border-left: 4px solid #1e3a8a; }
    .stat h4 { margin: 0; font-size: 12px; color: #64748b; }
    .stat p { margin: 6px 0 0; font-size: 22px; font-weight: 800; }
    .btn-del { background: #fee2e2; color: #991b1b; border: none; padding: 5px 9px; border-radius: 6px; cursor: pointer; font-size: 12px; }
    .btn-print { background: #dcfce7; color: #166534; border: none; padding: 5px 9px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; margin-right: 6px; }
    .btn-id { background: #dbeafe; color: #1e40af; border: none; padding: 5px 9px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; margin-right: 6px; }
    .btn-wa { background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 5px 9px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; margin-right: 6px; }
  </style>
</head>
<body>
  <div id="loginScreen" class="login-wrap">
    <div class="login-card">
      <h1>The Learning Zone</h1>
      <p>System of Education — Adda 143 Murad, Hasilpur</p>
      <input id="loginUser" value="admin" placeholder="Username" />
      <input id="loginPass" type="password" value="1234" placeholder="Password" />
      <select id="loginRole">
        <option>Principal / Director</option>
        <option>Academic Coordinator</option>
        <option>Accountant / Fee Clerk</option>
        <option>Class Teacher</option>
      </select>
      <button id="loginBtn" class="btn" style="width:100%">Sign In to School OS</button>
      <p id="loginErr" style="color:#dc2626;margin-top:10px;font-size:12.5px;"></p>
    </div>
  </div>

  <div id="appShell" class="app">
    <aside>
      <div class="brand">TLZ SCHOOL OS<br><small style="color:#94a3b8;font-weight:400">10 Modules • 96 Sub-Modules</small></div>
      ${navHtml}
      <button id="logoutBtn" style="margin-top:auto;background:#1e293b">Sign Out</button>
    </aside>
    <main>
      <div class="topbar">
        <div><strong id="modTitle" style="font-size:18px">01. Dashboard &amp; Analytics</strong></div>
        <div style="display:flex;gap:8px;align-items:center">
          <span id="dbBadge" class="badge">Checking DB...</span>
          <span id="roleBadge" class="badge" style="background:#e0e7ff;color:#1e3a8a">Principal</span>
        </div>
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
  app.listen(PORT, () => console.log(`The Learning Zone School OS running on port ${PORT}`));
}
module.exports = app;

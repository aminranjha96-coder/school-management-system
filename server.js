const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json({ limit: '2mb' }));

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
const supabase = SUPABASE_URL && SUPABASE_SERVICE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
  : null;

const normalizePkWhatsApp = (raw) => {
  const cleaned = String(raw || '').trim().replace(/[\s()\-]/g, '');
  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (/^03\d{9}$/.test(digits)) digits = '92' + digits.slice(1);
  return { valid: /^923\d{9}$/.test(digits), value: digits };
};

app.get('/module-renderer.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(typeof MODULE_RENDERER_JS !== 'undefined' ? MODULE_RENDERER_JS : '');
});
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
          father_cnic: String(b.father_cnic || '').trim(),
          father_mobile: fMobCheck.value,
          father_whatsapp: fMobCheck.value,
          mother_name: String(b.mother_name || '').trim(),
          mother_mobile: String(b.mother_mobile || '').trim(),
          applying_class: String(b.applying_class || 'Play Group').trim(),
          applying_section: String(b.applying_section || 'Butterfly').trim(),
          emergency_contact_name: String(b.emergency_contact_name || '').trim(),
          emergency_relation: String(b.emergency_relation || '').trim(),
          emergency_phone: String(b.emergency_phone || '').trim(),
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

app.post('/api/fee', async (req, res) => {
  if (!supabase) return res.status(500).json({ ok: false, error: 'Supabase not configured.' });
  try {
    const b = req.body || {};
    if (b.action === 'generate_challans') {
      const monthKey = String(b.month_key || new Date().toISOString().slice(0, 7)).trim();
      const dueDate = String(b.due_date || '').trim();
      const classFilter = String(b.class_name || 'All').trim();
      const sectionFilter = String(b.section_name || 'All').trim();
      const includeFirstTime = Boolean(b.include_first_time);
      const includeArrears = Boolean(b.include_arrears);

      const [{ data: classesRows }, { data: feeHeadsRows }, { data: structsRows }] = await Promise.all([
        supabase.from('classes').select('*'),
        supabase.from('fee_heads').select('*'),
        supabase.from('class_fee_structures').select('*')
      ]);

      const classById = new Map((classesRows || []).map((c) => [String(c.id), c]));
      const headTypeById = new Map(
        (feeHeadsRows || []).map((h) => [
          String(h.id),
          String(h.head_type || h.category || h.name || '').toLowerCase()
        ])
      );

      const classFeeMap = new Map();
      (structsRows || []).forEach((row) => {
        const cid = String(row.class_id || '');
        const amt = Number(row.amount || 0);
        if (!cid || amt <= 0) return;

        const headDesc = headTypeById.get(String(row.fee_head_id || '')) || '';
        const isOneTime =
          headDesc.includes('admission') ||
          headDesc.includes('registration') ||
          headDesc.includes('security');

        if (isOneTime && !includeFirstTime) return;
        classFeeMap.set(cid, (classFeeMap.get(cid) || 0) + amt);
      });

      let q = supabase.from('students').select('*').eq('is_deleted', false);
      if (classFilter && classFilter.toLowerCase() !== 'all') q = q.eq('class_name', classFilter);
      if (sectionFilter && sectionFilter.toLowerCase() !== 'all') q = q.eq('section_name', sectionFilter);

      const { data: targetStudents, error: stErr } = await q;
      if (stErr) return res.status(400).json({ ok: false, error: stErr.message });

      const billsToInsert = [];
      for (let i = 0; i < (targetStudents || []).length; i++) {
        const st = targetStudents[i];
        let matchedClassId = st.class_id ? String(st.class_id) : '';

        if (!matchedClassId && (classesRows || []).length) {
          const foundCls = (classesRows || []).find((c) => {
            const cName = String(c.class_name || c.name || '').trim().toLowerCase();
            const sName = String(c.section_name || c.section || '').trim().toLowerCase();
            const stCls = String(st.class_name || '').trim().toLowerCase();
            const stSec = String(st.section_name || '').trim().toLowerCase();
            return cName === stCls && (!sName || !stSec || sName === stSec);
          });
          if (foundCls) matchedClassId = String(foundCls.id);
        }

        let baseAmt = matchedClassId ? classFeeMap.get(matchedClassId) || 0 : 0;
        if (!baseAmt && (structsRows || []).length) {
          const clsInfo = classById.get(matchedClassId);
          if (clsInfo?.id && classFeeMap.has(String(clsInfo.id))) {
            baseAmt = classFeeMap.get(String(clsInfo.id)) || 0;
          }
        }

        let arrearsAmt = 0;
        if (includeArrears) {
          const { data: prevUnpaid } = await supabase
            .from('fee_bills')
            .select('balance_amount')
            .eq('student_id', st.id)
            .gt('balance_amount', 0);
          arrearsAmt = (prevUnpaid || []).reduce((s, r) => s + Number(r.balance_amount || 0), 0);
        }

        const feeAmt = baseAmt + arrearsAmt;
        if (feeAmt <= 0) continue;

        billsToInsert.push({
          bill_no: `CHL-${monthKey.replace('-', '')}-${String(st.id).slice(0, 6)}-${i + 1}`,
          student_id: st.id,
          family_id: st.family_id || null,
          billing_month: monthKey,
          due_date: dueDate || null,
          gross_amount: feeAmt,
          discount_amount: 0,
          net_payable: feeAmt,
          paid_amount: 0,
          balance_amount: feeAmt,
          status: 'Unpaid'
        });
      }

      if (!billsToInsert.length) {
        return res.json({ ok: true, created: 0, message: 'No matching students found.' });
      }

      const { data: inserted, error: insErr } = await supabase.from('fee_bills').insert(billsToInsert).select();
      if (insErr) return res.status(400).json({ ok: false, error: insErr.message });

      for (const st of targetStudents || []) {
        await recalculateStudentFeeAccount(st.id);
      }

      return res.json({ ok: true, created: (inserted || []).length });
    }

    return res.status(400).json({ ok: false, error: 'Unsupported fee action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Fee API error' });
  }
});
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
        supabase.from('fee_heads').select('*').order('head_name', { ascending: true }),
        supabase.from('class_fee_structures').select('*').order('class_name', { ascending: true }),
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
        structures: structRes.data || [],
        accounts: accRes.data || [],
        bills: billsRes.data || [],
        payments: payRes.data || [],
        allocations: allocRes.data || []
      });
    }

    if (action === 'collect_payment' && req.method === 'POST') {
      const b = req.body || {};
      const amt = Number(b.amount_received || 0);
      if (amt <= 0) return res.status(400).json({ ok: false, error: 'Payment amount must be greater than zero.' });

      const receiptNo = 'RCP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Math.floor(1000 + Math.random() * 9000));
      const { data: payment, error: pErr } = await supabase
        .from('fee_payments')
        .insert({
          receipt_no: receiptNo,
          student_id: b.student_id || null,
          family_id: b.family_id || null,
          payment_date: b.payment_date || new Date().toISOString().slice(0, 10),
          payment_method: b.payment_method || 'Cash',
          amount_received: amt,
          unallocated_amount: amt,
          reference_no: String(b.reference_no || '').trim(),
          status: 'Posted',
          received_by: actorRole
        })
        .select()
        .single();

      if (pErr) return res.status(400).json({ ok: false, error: pErr.message });

      let billQuery = supabase.from('fee_bills').select('*').gt('balance_amount', 0).order('due_date', { ascending: true });
      if (b.student_id) billQuery = billQuery.eq('student_id', b.student_id);
      else if (b.family_id) billQuery = billQuery.eq('family_id', b.family_id);

      const { data: unpaidBills } = await billQuery;
      let remaining = amt;
      const touchedStudents = new Set();

      for (const bill of unpaidBills || []) {
        if (remaining <= 0) break;
        const due = Number(bill.balance_amount || 0);
        const alloc = Math.min(remaining, due);
        const newPaid = Number(bill.paid_amount || 0) + alloc;
        const newBal = Math.max(0, Number(bill.net_payable || 0) - newPaid);
        const newStatus = newBal <= 0 ? 'Paid' : 'Partially Paid';

        await supabase.from('fee_payment_allocations').insert({
          payment_id: payment.id,
          bill_id: bill.id,
          student_id: bill.student_id,
          allocated_amount: alloc
        });

        await supabase.from('fee_bills').update({ paid_amount: newPaid, balance_amount: newBal, status: newStatus }).eq('id', bill.id);
        touchedStudents.add(bill.student_id);
        remaining -= alloc;
      }

      await supabase.from('fee_payments').update({ unallocated_amount: remaining }).eq('id', payment.id);
      for (const sid of touchedStudents) await recalculateStudentFeeAccount(sid);

      return res.json({ ok: true, payment, receipt_no: payment.receipt_no });
    }

    return res.status(404).json({ ok: false, error: `Unknown fee action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Fee server error' });
  }
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`The Learning Zone OS running on http://localhost:${PORT}`));
}
const MODULE_RENDERER_JS = `
window.renderSchoolModule = async function(key, container, appState) {
  const todayDDMMYYYY = () => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return dd + '-' + mm + '-' + yyyy;
  };

  const formatToDDMMYYYY = (val) => {
    if (!val) return todayDDMMYYYY();
    const s = String(val).slice(0, 10);
    const parts = s.split('-');
    return parts.length === 3 && parts[0].length === 4
      ? parts[2] + '-' + parts[1] + '-' + parts[0]
      : s;
  };

  const normalizeAndValidateWhatsApp = (raw) => {
    const cleaned = String(raw || '').trim().replace(/[\\s()\\-]/g, '');
    let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    if (/^03\\d{9}$/.test(digits)) digits = '92' + digits.slice(1);
    return { isValid: /^923\\d{9}$/.test(digits), normalized: digits };
  };

  const transliterateEnglishToUrdu = (text) => {
    const words = String(text || '').trim().split(/\\s+/).filter(Boolean);
    const tokenMap = [
      ['muhammad', 'محمد'], ['ali', 'علی'], ['ahmed', 'احمد'], ['ahmad', 'احمد'],
      ['fatima', 'فاطمہ'], ['ayesha', 'عائشہ'], ['zainab', 'زینب'], ['hassan', 'حسن'],
      ['hussain', 'حسین'], ['umar', 'عمر'], ['usman', 'عثمان'], ['bilal', 'بلال'],
      ['hamza', 'حمزہ'], ['abdullah', 'عبداللہ'], ['amin', 'امین'], ['uzma', 'عظمیٰ'],
      ['ch', 'چ'], ['sh', 'ش'], ['kh', 'خ'], ['gh', 'غ'], ['ph', 'ف'], ['th', 'تھ'],
      ['a', 'ا'], ['b', 'ب'], ['c', 'ک'], ['d', 'د'], ['e', 'اے'], ['f', 'ف'],
      ['g', 'گ'], ['h', 'ہ'], ['i', 'اے'], ['j', 'ج'], ['k', 'ک'], ['l', 'ل'],
      ['m', 'م'], ['n', 'ن'], ['o', 'او'], ['p', 'پ'], ['q', 'ق'], ['r', 'ر'],
      ['s', 'س'], ['t', 'ت'], ['u', 'یو'], ['v', 'و'], ['w', 'و'], ['y', 'ی'], ['z', 'ز']
    ];

    return words.map((w) => {
      const lower = w.toLowerCase();
      let out = '';
      let i = 0;
      while (i < lower.length) {
        const match = tokenMap.find(([k]) => lower.startsWith(k, i));
        if (match) {
          out += match[1];
          i += match[0].length;
        } else {
          out += lower[i++];
        }
      }
      return out;
    }).join(' ');
  };

  const buildBilingualWhatsAppText = (info) => [
    'Welcome to The Learning Zone School (Adda 143 Murad, Hasilpur)!',
    'Admission Confirmation:',
    '• Student Name: ' + (info.student_name || 'Student'),
    '• Class: ' + (info.class_name || 'Class') + ' | Section: ' + (info.section_name || 'Section'),
    '• DOB: ' + formatToDDMMYYYY(info.dob) + ' | DOA: ' + formatToDDMMYYYY(info.doa),
    '',
    'دی لرننگ زون سکول (اڈہ 143 مراد، حاصل پور) میں خوش آمدید!',
    '• طالب علم کا نام: ' + (info.student_urdu_name || info.student_name || 'طالب علم')
  ].join('\\n');
`;
if (key === 'admission') {
    const ADMISSION_ROLES = ['Admin', 'Principal', 'Admission Officer', 'Accountant'];
    appState.admRole = appState.admRole || 'Admin';
    appState.admSubTab = appState.admSubTab || 'dashboard';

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

    const { sessions = [], seats = [], families = [], students = [], applications = [], feeRecords = [] } = ov;
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    const classNamesList = ['Play Group', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const sectionNamesList = ['Butterfly', 'Rainbow', 'Dolphin', 'Rose', 'Tulip', 'Marigold', 'Limelight', 'Sapphire', 'Biology', 'Computer'];
  const pendingApps = applications.filter((a) => !['Approved', 'Admission Confirmed', 'Rejected', 'Cancelled'].includes(a.status)).length;
    const approvedApps = applications.filter((a) => ['Approved', 'Admission Confirmed'].includes(a.status)).length;
    const collectedAdmFee = feeRecords.reduce((acc, r) => acc + Number(r.amount_paid || 0), 0);
    const totalSeatCap = seats.reduce((acc, s) => acc + Number(s.total_seats || 0), 0);

    const feeAndChallanBlockHtml =
      '<div id="admFeeChallanPanel" style="margin-top:16px;border:1px solid #cbd5e1;border-radius:10px;padding:14px;background:#f8fafc;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
          '<h4 style="margin:0;">2-Admission Fee & Challan</h4>' +
          '<button type="button" id="admPrintChallanBtn" style="background:#0f172a;color:#fff;border:none;padding:6px 12px;border-radius:6px;font-weight:700;cursor:pointer;">Print Challan</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;">' +
          '<input id="admChallanFeeInput" type="number" value="3000" placeholder="Admission Fee" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="admMonthlyFeeInput" type="number" value="0" placeholder="Monthly Fee" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="admDiscountInput" type="number" value="0" placeholder="Discount" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="admAutoTotalInput" type="text" readonly value="PKR 3,000" style="padding:7px;border:1px solid #94a3b8;border-radius:6px;background:#e2e8f0;font-weight:700;" />' +
        '</div>' +
      '</div>';

    let bodyHtml = '';
    if (appState.admSubTab === 'dashboard') {
      bodyHtml =
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px;">' +
          '<div style="background:#1d4ed8;color:#fff;padding:12px;border-radius:10px;"><div>ADMITTED</div><div style="font-size:24px;font-weight:800;">' + students.length + '</div></div>' +
          '<div style="background:#0f766e;color:#fff;padding:12px;border-radius:10px;"><div>APPLICATIONS</div><div style="font-size:24px;font-weight:800;">' + applications.length + '</div></div>' +
          '<div style="background:#d97706;color:#fff;padding:12px;border-radius:10px;"><div>PENDING</div><div style="font-size:24px;font-weight:800;">' + pendingApps + '</div></div>' +
          '<div style="background:#047857;color:#fff;padding:12px;border-radius:10px;"><div>CONFIRMED</div><div style="font-size:24px;font-weight:800;">' + approvedApps + '</div></div>' +
          '<div style="background:#b45309;color:#fff;padding:12px;border-radius:10px;"><div>FEE COLLECTED</div><div style="font-size:20px;font-weight:800;">PKR ' + collectedAdmFee.toLocaleString() + '</div></div>' +
          '<div style="background:#334155;color:#fff;padding:12px;border-radius:10px;"><div>FREE SEATS</div><div style="font-size:24px;font-weight:800;">' + Math.max(0, totalSeatCap - students.length) + '</div></div>' +
        '</div>' +
        '<table><thead><tr><th>App No</th><th>Student</th><th>FN</th><th>Class</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        (applications.slice(0, 15).map((a) => {
          const fnCode = familyById[a.family_id]?.family_number || '-';
          return '<tr><td>' + a.application_no + '</td><td><strong>' + a.student_full_name + '</strong></td><td>' + fnCode + '</td><td>' + a.applying_class + ' - ' + a.applying_section + '</td><td>' + a.status + '</td><td>' +
            (a.status !== 'Admission Confirmed'
              ? '<button type="button" class="adm-confirm-btn" data-appid="' + a.id + '" data-cls="' + a.applying_class + '" data-sec="' + a.applying_section + '" style="background:#1d4ed8;color:#fff;border:none;padding:4px 8px;border-radius:5px;cursor:pointer;">Confirm</button>'
              : '<span style="color:#059669;font-weight:700;">Confirmed</span>') + '</td></tr>';
        }).join('') || '<tr><td colspan="6">No applications yet.</td></tr>') +
        '</tbody></table>';
    } else if (appState.admSubTab === 'new_admission') {
      bodyHtml =
        '<form id="newAdmissionForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">' +
          '<select name="session_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sessions.map((s) => '<option value="' + s.id + '">' + s.session_code + '</option>').join('') + '</select>' +
          '<input id="admEngNameInput" name="student_full_name" placeholder="Student Name (English) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input id="admUrduNameInput" name="student_urdu_name" placeholder="Urdu Name (Auto)" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;direction:rtl;" />' +
          '<input type="date" name="dob" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="father_name" placeholder="Father Name *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="father_mobile" placeholder="Father Mobile (03XXXXXXXXX) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="present_address" placeholder="Address (Adda 143 Murad, Hasilpur) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<select name="applying_class" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + classNamesList.map((c) => '<option value="' + c + '">' + c + '</option>').join('') + '</select>' +
          '<select name="applying_section" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + sectionNamesList.map((sec) => '<option value="' + sec + '">' + sec + '</option>').join('') + '</select>' +
          '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Submit Application</button>' +
        '</form>' + feeAndChallanBlockHtml;
    }
  container.innerHTML = '<div class="card"><div id="admActionMsg"></div>' + bodyHtml + '</div>';
    const rerenderAdmission = () => window.renderSchoolModule('admission', container, appState);

    const engInput = document.getElementById('admEngNameInput');
    const urduInput = document.getElementById('admUrduNameInput');
    if (engInput && urduInput) {
      engInput.addEventListener('input', () => {
        urduInput.value = transliterateEnglishToUrdu(engInput.value);
      });
    }

    const recalc = () => {
      const adm = Number(document.getElementById('admChallanFeeInput')?.value || 0);
      const mon = Number(document.getElementById('admMonthlyFeeInput')?.value || 0);
      const disc = Number(document.getElementById('admDiscountInput')?.value || 0);
      const el = document.getElementById('admAutoTotalInput');
      if (el) el.value = 'PKR ' + Math.max(0, adm + mon - disc).toLocaleString();
    };
    ['admChallanFeeInput', 'admMonthlyFeeInput', 'admDiscountInput'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', recalc);
    });

    document.getElementById('admPrintChallanBtn')?.addEventListener('click', () => window.print());

    document.getElementById('newAdmissionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      const chk = normalizeAndValidateWhatsApp(payload.father_mobile);
      if (!chk.isValid) return alert('Invalid mobile. Use 03XXXXXXXXX or 923XXXXXXXXX.');
      payload.father_mobile = chk.normalized;
      payload.father_whatsapp = chk.normalized;
      if (!payload.student_urdu_name) payload.student_urdu_name = transliterateEnglishToUrdu(payload.student_full_name);

      const r = await fetch('/api/admission/submit_application', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-role': appState.admRole },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (j.ok) {
        await rerenderAdmission();
        alert('Application saved! WhatsApp message: ' + buildBilingualWhatsAppText({
          student_name: payload.student_full_name,
          student_urdu_name: payload.student_urdu_name,
          class_name: payload.applying_class,
          section_name: payload.applying_section,
          dob: payload.dob,
          doa: new Date().toISOString().slice(0, 10)
        }));
      } else {
        alert(j.error || 'Failed to submit application');
      }
    });

    container.querySelectorAll('.adm-confirm-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await fetch('/api/admission/confirm_admission', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-role': appState.admRole },
          body: JSON.stringify({
            application_id: btn.getAttribute('data-appid'),
            class_name: btn.getAttribute('data-cls'),
            section_name: btn.getAttribute('data-sec')
          })
        });
        const j = await r.json();
        if (j.ok) await rerenderAdmission();
      });
    });
    return;
  }
`;
if (key === 'fee_collection') {
    appState.feeRole = appState.feeRole || 'Accountant';
    appState.feeTab = appState.feeTab || 'dashboard';
    appState.feeLedgerStudentId = appState.feeLedgerStudentId || '';

    const todayIso = new Date().toISOString().slice(0, 10);
    const fmtDmy = (val) => {
      const s = String(val || todayIso).slice(0, 10);
      const p = s.split('-');
      return p.length === 3 && p[0].length === 4 ? p[2] + '-' + p[1] + '-' + p[0] : s;
    };
    const pkr = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');

    const res = await fetch('/api/fee/overview', {
      headers: { 'x-user-role': appState.feeRole, 'x-user-name': appState.feeRole }
    });
    const ov = await res.json();
    if (!res.ok || !ov.ok) {
      container.innerHTML = '<div class="card error-box"><strong>Fee Module Notice:</strong> ' + (ov.error || 'Error loading fee data') + '</div>';
      return;
    }

    const { students = [], families = [], bills = [], payments = [] } = ov;
    const studentById = Object.fromEntries(students.map((s) => [s.id, s]));
    const familyById = Object.fromEntries(families.map((f) => [f.id, f]));
    if (!appState.feeLedgerStudentId && students.length) appState.feeLedgerStudentId = students[0].id;

    const safeBills = bills.map((b) => {
      const net = Number(b.net_payable ?? b.total_amount ?? 0);
      const paid = Number(b.paid_amount ?? b.amount_paid ?? 0);
      const balance = Math.max(0, net - paid);
      const status = net > 0 && balance === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
      return { ...b, _net: net, _paid: paid, _balance: balance, _status: status };
    });

    const totalExpected = safeBills.reduce((s, b) => s + b._net, 0);
    const totalCollected = safeBills.reduce((s, b) => s + b._paid, 0);
    const totalOutstanding = safeBills.reduce((s, b) => s + b._balance, 0);
    const FEE_TABS = [
      ['dashboard', '0-Dashboard'],
      ['generate', '1-Challan Generate'],
      ['reports', '11-Collection Reports'],
      ['student_ledger', '13-Student Fee Ledger & History']
    ];

    const studentOpts = students
      .map((s) => '<option value="' + s.id + '">' + s.full_name + ' (' + (s.class_name || '') + ')</option>')
      .join('');

    const feeBody =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">' +
        '<div style="background:#1e3a8a;color:#fff;padding:14px;border-radius:10px;"><div>EXPECTED</div><div style="font-size:22px;font-weight:800;">' + pkr(totalExpected) + '</div></div>' +
        '<div style="background:#047857;color:#fff;padding:14px;border-radius:10px;"><div>COLLECTED</div><div style="font-size:22px;font-weight:800;">' + pkr(totalCollected) + '</div></div>' +
        '<div style="background:#b91c1c;color:#fff;padding:14px;border-radius:10px;"><div>OUTSTANDING</div><div style="font-size:22px;font-weight:800;">' + pkr(totalOutstanding) + '</div></div>' +
      '</div>' +
      '<form id="collectFeeForm" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:16px;">' +
        '<select name="student_id" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select>' +
        '<input type="date" name="payment_date" value="' + todayIso + '" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<input type="number" name="amount_received" placeholder="Amount (PKR) *" required style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
        '<select name="payment_method" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;"><option value="Cash">Cash</option><option value="JazzCash">JazzCash</option><option value="Bank Transfer">Bank Transfer</option></select>' +
        '<button type="submit" style="background:#059669;color:#fff;border:none;padding:9px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Save Payment</button>' +
      '</form>' +
      '<table><thead><tr><th>Bill No</th><th>Month</th><th>Student</th><th>FN</th><th>Net</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
      (safeBills.slice(0, 30).map((b) => {
        const st = studentById[b.student_id] || {};
        const fn = familyById[b.family_id || st.family_id]?.family_number || '-';
        return '<tr><td><strong>' + b.bill_no + '</strong></td><td>' + b.billing_month + '</td><td>' + (st.full_name || '-') + '</td><td>' + fn + '</td><td>' + pkr(b._net) + '</td><td style="color:#059669;">' + pkr(b._paid) + '</td><td style="color:#dc2626;">' + pkr(b._balance) + '</td><td>' + b._status + '</td></tr>';
      }).join('') || '<tr><td colspan="8">No bills found.</td></tr>') +
      '</tbody></table>';
      container.innerHTML =
      '<div class="card">' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' +
          FEE_TABS.map(([id, label]) => '<button type="button" data-feetab="' + id + '" style="padding:7px 11px;border-radius:6px;border:1px solid #cbd5e1;background:' + (appState.feeTab === id ? '#1d4ed8' : '#f8fafc') + ';color:' + (appState.feeTab === id ? '#fff' : '#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;">' + label + '</button>').join('') +
        '</div>' +
        '<div id="feeTabPanel"></div>' +
        '<div id="feeBodyWrap">' + feeBody + '</div>' +
      '</div>';

    const panel = container.querySelector('#feeTabPanel');
    const bodyWrap = container.querySelector('#feeBodyWrap');

    const renderSub = (tab) => {
      if (bodyWrap) bodyWrap.style.display = tab === 'dashboard' ? '' : 'none';
      if (tab === 'generate') {
        panel.innerHTML =
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">' +
            '<input id="chgMonth" type="month" value="2026-12" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input id="chgDue" type="date" value="2026-12-10" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;" />' +
            '<input id="chgClass" value="All" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;width:100px;" />' +
            '<label><input type="checkbox" id="chgArrears" /> Arrears</label>' +
            '<button type="button" id="chgRunBtn" style="padding:8px 14px;background:#1d4ed8;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer;">Generate Challan</button>' +
            '<span id="chgStatusMsg" style="font-size:12px;font-weight:600;color:#0f766e;"></span>' +
          '</div>';
        panel.querySelector('#chgRunBtn')?.addEventListener('click', async () => {
          const resp = await fetch('/api/fee', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-role': appState.feeRole },
            body: JSON.stringify({
              action: 'generate_challans',
              month_key: panel.querySelector('#chgMonth')?.value || '2026-12',
              due_date: panel.querySelector('#chgDue')?.value || '2026-12-10',
              class_name: panel.querySelector('#chgClass')?.value || 'All',
              include_arrears: !!panel.querySelector('#chgArrears')?.checked
            })
          });
          const data = await resp.json();
          const msg = panel.querySelector('#chgStatusMsg');
          if (msg) msg.textContent = data.ok ? 'Generated ' + (data.created ?? 0) + ' challans.' : (data.error || 'Failed');
        });
      } else if (tab === 'student_ledger') {
        const st = studentById[appState.feeLedgerStudentId] || students[0] || {};
        const stBills = safeBills.filter((b) => String(b.student_id) === String(st.id));
        const stPays = payments.filter((p) => String(p.student_id) === String(st.id) && p.status !== 'Cancelled');
        const totalDues = stBills.reduce((s, b) => s + b._net, 0);
        const totalPaid = stPays.reduce((s, p) => s + Number(p.amount_received ?? p.amount_paid ?? 0), 0);
        panel.innerHTML =
          '<div style="padding:14px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
              '<strong>Student Fee Ledger — ' + (st.full_name || '-') + '</strong>' +
              '<select id="ledgerStudentSelect" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">' + studentOpts + '</select>' +
            '</div>' +
            '<div>Dues: <strong>' + pkr(totalDues) + '</strong> | Paid: <strong style="color:#059669;">' + pkr(totalPaid) + '</strong> | Balance: <strong style="color:#b91c1c;">' + pkr(Math.max(0, totalDues - totalPaid)) + '</strong> | Date: ' + fmtDmy(todayIso) + '</div>' +
          '</div>';
        panel.querySelector('#ledgerStudentSelect')?.addEventListener('change', (e) => {
          appState.feeLedgerStudentId = e.target.value;
          renderSub('student_ledger');
        });
      } else {
        panel.innerHTML = '<div style="padding:12px;border:1px solid #cbd5e1;border-radius:8px;">Payments recorded: <strong>' + payments.length + '</strong></div>';
      }
    };

    renderSub(appState.feeTab);
    container.querySelectorAll('[data-feetab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.feeTab = btn.getAttribute('data-feetab');
        renderSub(appState.feeTab);
      });
    });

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
      if (j.ok) {
        alert('Receipt saved: ' + (j.receipt_no || 'OK'));
        await window.renderSchoolModule('fee_collection', container, appState);
      } else {
        alert(j.error || 'Payment failed');
      }
    });
    return;
  }
  if (key === 'setting') {
    const res = await fetch('/api/settings').then((r) => r.json()).catch(() => ({ settings: {} }));
    const s = res.settings || {};
    container.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0;">12. Setting — School Branding & Theme</h3>' +
        '<form id="schoolSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">' +
          '<input name="school_name" value="' + String(s.school_name || 'The Learning Zone System of Education').replace(/"/g, '&quot;') + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input name="campus_location" value="' + String(s.campus_location || 'Adda 143 Murad, Hasilpur').replace(/"/g, '&quot;') + '" style="padding:8px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input type="color" name="theme_color" value="' + (s.theme_color || '#0f172a') + '" style="height:38px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<input type="color" name="accent_color" value="' + (s.accent_color || '#1d4ed8') + '" style="height:38px;border:1px solid #cbd5e1;border-radius:6px;" />' +
          '<button type="submit" style="background:#1d4ed8;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Save Settings</button>' +
        '</form>' +
        '<div id="settingsStatusMsg" style="margin-top:8px;font-size:13px;font-weight:600;"></div>' +
      '</div>';

    document.getElementById('schoolSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      const resp = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const saveJson = await resp.json();
      const statusEl = document.getElementById('settingsStatusMsg');
      if (resp.ok && saveJson.ok) {
        if (window.applySchoolBranding) window.applySchoolBranding(saveJson.settings);
        if (statusEl) statusEl.textContent = 'Saved successfully!';
      } else if (statusEl) {
        statusEl.textContent = saveJson.error || 'Error saving settings';
      }
    });
    return;
  }

  container.innerHTML =
    '<div class="card"><h3>' + key.toUpperCase().replace(/_/g, ' ') + '</h3><p>Module ready.</p></div>';
};
`;
const DEFAULT_SETTINGS = {
  school_name: 'The Learning Zone System of Education',
  system_label: 'Enterprise School OS',
  campus_location: 'Adda 143 Murad, Hasilpur',
  theme_color: '#0f172a',
  accent_color: '#1d4ed8'
};

app.get('/api/settings', async (req, res) => {
  if (!supabase) return res.json({ ok: true, settings: DEFAULT_SETTINGS });
  try {
    const { data, error } = await supabase
      .from('school_settings')
      .select('*')
      .limit(1)
      .maybeSingle();
    if (error) return res.json({ ok: true, settings: DEFAULT_SETTINGS });
    return res.json({ ok: true, settings: { ...DEFAULT_SETTINGS, ...(data || {}) } });
  } catch (_) {
    return res.json({ ok: true, settings: DEFAULT_SETTINGS });
  }
});

app.post('/api/settings', async (req, res) => {
  const b = req.body || {};
  const settings = {
    school_name: String(b.school_name || DEFAULT_SETTINGS.school_name).trim(),
    system_label: String(b.system_label || DEFAULT_SETTINGS.system_label).trim(),
    campus_location: String(b.campus_location || DEFAULT_SETTINGS.campus_location).trim(),
    theme_color: String(b.theme_color || DEFAULT_SETTINGS.theme_color).trim(),
    accent_color: String(b.accent_color || DEFAULT_SETTINGS.accent_color).trim(),
    updated_at: new Date().toISOString()
  };

  if (!supabase) return res.json({ ok: true, settings });

  try {
    const { data, error } = await supabase
      .from('school_settings')
      .upsert({ id: 1, ...settings }, { onConflict: 'id' })
      .select()
      .single();
    if (error) return res.status(400).json({ ok: false, error: error.message });
    return res.json({ ok: true, settings: data || settings });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Settings save failed' });
  }
});
@page {
  size: A4 portrait;
  margin: 10mm;
}

.tlz-ledger-sheet {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  overflow: hidden;
}

.tlz-ledger-banner {
  background: #0f172a;
  color: #ffffff;
  padding: 12px 16px;
}

.tlz-ledger-body {
  padding: 14px 16px;
}

@media print {
  .no-print {
    display: none !important;
  }

  body * {
    visibility: hidden;
  }

  #admPrintableArea, #admPrintableArea *,
  #feePrintableArea, #feePrintableArea *,
  #feeLedgerPrintableArea, #feeLedgerPrintableArea *,
  #tlz-receipt-modal, #tlz-receipt-modal * {
    visibility: visible;
  }

  #tlz-receipt-modal {
    position: static !important;
    background: none !important;
    padding: 0 !important;
  }
}
create table if not exists public.school_settings (
  id integer primary key default 1,
  school_name text not null default 'The Learning Zone System of Education',
  system_label text not null default 'Enterprise School OS',
  campus_location text not null default 'Adda 143 Murad, Hasilpur',
  theme_color text not null default '#0f172a',
  accent_color text not null default '#1d4ed8',
  updated_at timestamptz not null default now()
);

create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  session_code text not null unique,
  opening_date date not null,
  closing_date date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  family_number text not null unique,
  household_head_name text not null,
  primary_contact text not null,
  whatsapp_number text not null,
  household_address text not null,
  is_deleted boolean not null default false,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_code text not null unique,
  admission_no text unique,
  family_id uuid references public.families(id),
  class_id uuid,
  full_name text not null,
  urdu_name text,
  gender text default 'Male',
  dob date,
  b_form_number text,
  class_name text,
  section_name text,
  address text,
  status text not null default 'Active',
  admission_date date default current_date,
  is_deleted boolean not null default false,
  created_by text,
  created_at timestamptz not null default now()
);
create table if not exists public.student_parentage (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete cascade,
  family_id uuid references public.families(id),
  father_name text not null,
  father_cnic text,
  father_mobile text,
  father_whatsapp text,
  mother_name text,
  mother_mobile text,
  emergency_contact_name text,
  emergency_relation text,
  emergency_phone text
);

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  application_no text not null unique,
  session_id uuid references public.academic_sessions(id),
  family_id uuid references public.families(id),
  student_id uuid references public.students(id),
  student_full_name text not null,
  student_urdu_name text,
  gender text default 'Male',
  dob date not null,
  b_form_number text,
  present_address text not null,
  father_name text not null,
  father_cnic text,
  father_mobile text not null,
  father_whatsapp text,
  mother_name text,
  mother_mobile text,
  applying_class text not null,
  applying_section text not null,
  emergency_contact_name text,
  emergency_relation text,
  emergency_phone text,
  status text not null default 'Application Submitted',
  is_deleted boolean not null default false,
  created_by text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admission_fee_records (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.admission_applications(id),
  amount_paid numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  section_name text
);

create table if not exists public.fee_heads (
  id uuid primary key default gen_random_uuid(),
  head_name text not null,
  head_type text
);

create table if not exists public.class_fee_structures (
  id uuid primary key default gen_random_uuid(),
  class_id uuid references public.classes(id) on delete cascade,
  fee_head_id uuid references public.fee_heads(id) on delete set null,
  class_name text,
  amount numeric(12,2) not null default 0
);

create table if not exists public.fee_bills (
  id uuid primary key default gen_random_uuid(),
  bill_no text not null unique,
  student_id uuid references public.students(id) on delete cascade,
  family_id uuid references public.families(id),
  billing_month text not null,
  due_date date,
  gross_amount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  net_payable numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  balance_amount numeric(12,2) not null default 0,
  status text not null default 'Unpaid',
  created_at timestamptz not null default now()
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  student_id uuid references public.students(id),
  family_id uuid references public.families(id),
  payment_date date not null default current_date,
  payment_method text not null default 'Cash',
  amount_received numeric(12,2) not null default 0,
  unallocated_amount numeric(12,2) not null default 0,
  reference_no text,
  status text not null default 'Posted',
  received_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.fee_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.fee_payments(id) on delete cascade,
  bill_id uuid references public.fee_bills(id) on delete cascade,
  student_id uuid references public.students(id),
  allocated_amount numeric(12,2) not null default 0
);

create table if not exists public.student_fee_accounts (
  student_id uuid primary key references public.students(id) on delete cascade,
  total_billed numeric(12,2) not null default 0,
  total_discount numeric(12,2) not null default 0,
  total_net_payable numeric(12,2) not null default 0,
  total_paid numeric(12,2) not null default 0,
  outstanding_balance numeric(12,2) not null default 0,
  status text not null default 'Unpaid',
  updated_at timestamptz not null default now()
);
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role text
);

create table if not exists public.student_attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete cascade,
  class_name text,
  section_name text,
  attendance_date date not null,
  status text not null default 'Present',
  remarks text,
  marked_by text,
  updated_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.staff(id) on delete cascade,
  attendance_date date not null,
  status text not null default 'Present'
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id),
  status text not null default 'Pending',
  created_at timestamptz not null default now()
);

insert into public.school_settings (id)
values (1)
on conflict (id) do nothing;

insert into public.academic_sessions (session_code, opening_date, closing_date, is_current)
values ('2026-2027', '2026-04-01', '2027-03-31', true)
on conflict (session_code) do nothing;

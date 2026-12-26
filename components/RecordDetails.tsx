"use client";
import { useState, type ReactNode } from "react";
import { Download, Printer } from "lucide-react";
import { useRecordQuery, useSearchText } from "@/lib/records-client";
import { balance, currency, dateLabel, feeStatus, overdue, paid, today, type Branch } from "@/lib/management";
import type { ClassDetail, ClassItem, ClassItems, FeeCollection, FeeDetail, Receipt, RecordRole, SearchPage, StudentDetail } from "@/lib/school-records-types";
import type { Fee } from "@/lib/management";
import { Badge } from "./SchoolBadge";
import { RecordModal } from "./RecordModal";
import { RecordFeedback, SearchInput } from "./RecordControls";
import { ClassRecordForm, PaymentRecordForm, ReversePaymentForm, StudentRecordForm, SubjectRecordForm } from "./RecordForms";
import { StudentReportView } from "./StudentReports";
import { TimetableGrid } from "./TimetableGrid";
import { TermResultsPanel } from "./TermResults";
import { StudentIdCard } from "./StudentIdCard";
import { PaymentReceipt } from "./PaymentReceipt";
import { PrintDocument } from "./PrintDocument";
import { VoucherDocument } from "./VoucherDocument";
import { formatPhone } from "@/lib/phone";

export function StudentRecordDialog({ id, role, campus, onClose, onChanged, scanNext }: {
  id: string; role: RecordRole; campus: string; onClose: () => void; onChanged: () => void; scanNext?: ReactNode;
}) {
  const query = useRecordQuery<StudentDetail>("student", { id });
  const [edit, setEdit] = useState(false);
  const [feesOpen, setFeesOpen] = useState(false);
  function reload() {
    if (!edit || window.confirm("Discard this draft and load the latest student record?")) query.refresh();
  }
  const student = query.data?.record;
  return <RecordModal title={student?.name || "Student record"} onClose={onClose}>
    {!edit && scanNext}
    <RecordFeedback {...query} onRetry={query.refresh}>
      {student && query.data && (edit ? <StudentRecordForm key={query.data.revision} record={student} classroom={query.data.class}
        revision={query.data.revision} campus={campus} onReload={reload} onSaved={() => { setEdit(false); query.refresh(); onChanged(); }} />
        : <div className="management-detail">
          <Badge text={student.status} /><dl>
            <div><dt>Student ID</dt><dd>{student.id}</dd></div>
            <div><dt>Class</dt><dd>{query.data.class.name}</dd></div><div><dt>Roll number</dt><dd>{student.roll}</dd></div>
            <div><dt>Parent/Guardian</dt><dd>{student.guardian}</dd></div><div><dt>Parent/Guardian number</dt><dd>{formatPhone(student.phone) || "Not provided"}</dd></div>
            {role === "Management" && <><div><dt>Monthly fee</dt><dd>{student.monthlyFee === null || student.monthlyFee === undefined
                ? "Not set — needed before vouchers are generated" : currency(student.monthlyFee)}</dd></div>
              <div><dt>Admission date</dt><dd>{student.admissionDate ? dateLabel(student.admissionDate) : "Not recorded"}</dd></div>
              <div><dt>Contact email</dt><dd>{student.email || "Not provided"}</dd></div>
              <div><dt>Notes</dt><dd>{student.note || "None"}</dd></div></>}
          </dl>
          {role !== "IT" && <StudentReportView id={id} role={role} canPrint={role === "Management"} />}
          {role === "Management" && <TermResultsPanel key={"results:" + id} studentId={id} />}
          {role === "Management" && <section className="fee-accordion">
            <button type="button" className="secondary" aria-expanded={feesOpen} onClick={() => setFeesOpen(open => !open)}>Fee details</button>
            {feesOpen && <StudentFeeDetails id={id} />}
          </section>}
          <StudentIdCard key={"card:" + id} student={student} className={query.data.class.name} canEdit={role === "Management"} />
          <div className="dialog-actions">{role === "Management" && <button className="primary" onClick={() => setEdit(true)}>Edit student</button>}
            <button className="secondary" onClick={query.refresh}>Refresh record</button></div>
        </div>)}
    </RecordFeedback>
  </RecordModal>;
}

function StudentFeeDetails({ id }: { id: string }) {
  const query = useRecordQuery<Fee[]>("student-fees", { id });
  const [selected, setSelected] = useState("");
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data?.length === 0 && <p>No vouchers issued.</p>}
    {query.data?.map(fee => <article className="records-compact-row" key={fee.id}>
      <span><strong>{fee.month} · {currency(balance(fee))} outstanding</strong>
        {fee.payments.map(p => <small key={p.id}>{dateLabel(p.date)} · {currency(p.amount)} · {p.reference}</small>)}</span>
      <button className="secondary" onClick={() => setSelected(fee.id)}>Open voucher</button>
    </article>)}
    {selected && <FeeRecordDialog id={selected} onClose={() => setSelected("")} onChanged={query.refresh} />}
  </RecordFeedback>;
}

export function FeeRecordDialog({ id, onClose, onChanged, scanNext }: { id: string; onClose: () => void; onChanged: () => void; scanNext?: ReactNode }) {
  const query = useRecordQuery<FeeDetail>("fee", { id });
  const collection = useRecordQuery<FeeCollection>("fee-collection", { id });
  const [payment, setPayment] = useState(false);
  const [reversing, setReversing] = useState<{ id: string; amount: number } | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [printing, setPrinting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function download() {
    if (!query.data) return;
    try {
      const { createFeeVoucher } = await import("@/lib/fee-voucher-pdf");
      const bytes = await createFeeVoucher(query.data.record, query.data.student, query.data.className);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      const link = document.createElement("a"); link.href = url; link.download = `fee-voucher-${query.data.record.id}.pdf`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError("Could not create the voucher PDF. Please try again."); }
  }
  function reload() {
    if (!payment || window.confirm("Discard this payment draft and load the latest voucher?")) { setPayment(false); query.refresh(); }
  }
  const fee = query.data?.record;
  return <RecordModal title="Fee voucher" onClose={onClose}>
    {!payment && scanNext}
    <RecordFeedback {...query} onRetry={query.refresh}>
      {fee && query.data && <>
        <div className="management-detail">
          <h3>{query.data.student.name}</h3><p>{query.data.className} · Roll {query.data.student.roll} · {fee.month}</p>
          <dl><div><dt>Voucher number</dt><dd>{fee.scanCode || fee.id}</dd></div><div><dt>Total fee</dt><dd>{currency(fee.amount)}</dd></div>
            <div><dt>Paid</dt><dd>{currency(paid(fee))}</dd></div>
            <div><dt>Outstanding</dt><dd>{currency(balance(fee))}</dd></div>
            <div><dt>Due date</dt><dd>{fee.dueDate ? dateLabel(fee.dueDate) : "Not set"}</dd></div>
            <div><dt>Status</dt><dd><Badge text={feeStatus(fee)} />{overdue(fee, today()) && <Badge text="Overdue" />}</dd></div></dl>
          {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
          <div className="records-actions no-print">
            {balance(fee) > 0 && !payment && !reversing && <button className="primary" onClick={() => setPayment(true)}>Record payment</button>}
            <button className="secondary" onClick={() => void download()}><Download size={17} /> Download voucher</button>
            <button className="secondary" disabled={!fee.scanCode} onClick={() => setPrinting(true)}><Printer size={17} /> Print voucher</button>
            <button className="secondary" onClick={reload}>Refresh voucher</button>
          </div>
          {collection.data && <p>Other previous dues · {currency(collection.data.otherDues)}</p>}
          {balance(fee) <= 0 && <p role="status">This voucher is paid.</p>}
          <h3>Payment history</h3>
          {!fee.payments.length && <p>No payments recorded.</p>}
          {fee.payments.map(item => <div className="history-line" key={item.id}>
            <span>{dateLabel(item.date)}<small>{item.reference}</small>
              {item.amount < 0 && <small>Reversal entry</small>}</span>
            <strong>{currency(item.amount)}</strong>
            {item.amount > 0 && !(collection.data?.reversals || []).includes(item.id) && !payment && !reversing &&
              <button type="button" className="secondary no-print" onClick={() => { setReversing({ id: item.id, amount: item.amount }); setMessage(""); }}>Reverse</button>}
            {item.amount > 0 && (collection.data?.reversals || []).includes(item.id) && <span className="scope-note">Reversed</span>}
          </div>)}
          {reversing && <ReversePaymentForm key={reversing.id} paymentId={reversing.id} amount={reversing.amount} revision={query.data.revision}
            onReload={() => { setReversing(null); query.refresh(); collection.refresh(); }}
            onSaved={() => { setReversing(null); setMessage("Payment reversed."); query.refresh(); collection.refresh(); onChanged(); }}
            onCancel={() => setReversing(null)} />}
        </div>
        {payment && <PaymentRecordForm key={query.data.revision} feeId={id} balance={balance(fee)} revision={query.data.revision}
          onReload={reload} onSaved={result => { setPayment(false); setReceipt(result.receipt || null);
            setMessage(result.receipt ? "Payment recorded. The receipt is ready to print." : "Payment recorded."); query.refresh(); collection.refresh(); onChanged(); }} />}
        {(receipt ? [receipt, ...(collection.data?.receipts || []).filter(r => r.number !== receipt.number).reverse()] : [...collection.data?.receipts || []].reverse())
          .map(item => <PaymentReceipt key={item.number} receipt={item} fresh={item.number === receipt?.number} autoPrint={item.number === receipt?.number}
            reversed={(collection.data?.reversals || []).includes(item.paymentId)} />)}
        <StudentReportView id={query.data.student.id} role="Management" />
        {printing && <PrintDocument onDone={() => setPrinting(false)}>
          <VoucherDocument fee={fee} student={query.data.student} className={query.data.className} />
        </PrintDocument>}
      </>}
    </RecordFeedback>
  </RecordModal>;
}

export function ClassRecordDialog({ id, branches, role, onClose, onChanged }: {
  id: string; branches: Branch[]; role: RecordRole; onClose: () => void; onChanged: () => void;
}) {
  const query = useRecordQuery<ClassDetail>("class", { id });
  const [tab, setTab] = useState("Overview");
  const [edit, setEdit] = useState(false);
  const [admit, setAdmit] = useState(false);
  const [admittedId, setAdmittedId] = useState("");
  const [subjectEdit, setSubjectEdit] = useState<ClassItem | null>(null);
  const [subjectNew, setSubjectNew] = useState(false);
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const { query: text, ready } = useSearchText(search);
  const roster = useRecordQuery<SearchPage>("class-students", { id, q: text, limit: 20, offset }, tab === "Students" && ready && !edit);
  const subjects = useRecordQuery<ClassItems>("class-subjects", { id }, tab === "Subjects" && !edit);
  const timetable = useRecordQuery<ClassItems>("class-timetable", { id }, tab === "Timetable" && !edit);
  const classroom = query.data?.record;
  function reload() { if (!edit || window.confirm("Discard this draft and load the latest class?")) query.refresh(); }
  return <RecordModal title={classroom?.name || "Class details"} onClose={onClose}>
    <RecordFeedback {...query} onRetry={query.refresh}>
      {classroom && query.data && (edit ? <ClassRecordForm key={query.data.revision} record={classroom} branches={branches} revision={query.data.revision}
        campus={classroom.branchId} onReload={reload} onSaved={() => { setEdit(false); query.refresh(); onChanged(); }} />
        : <div className="management-detail">
          <nav className="records-detail-tabs" aria-label="Class information">{["Overview", "Students", "Subjects", "Timetable"].map(name =>
            <button type="button" key={name} aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)}>{name}</button>)}</nav>
          {tab === "Overview" && <><dl>
            <div><dt>Class teacher</dt><dd>{query.data.teacherName || "Not assigned"}</dd></div><div><dt>Active students</dt><dd>{query.data.studentCount}</dd></div></dl>
            {role === "Management" && <button className="primary" onClick={() => setEdit(true)}>Edit class</button>}
            <p className="scope-note">Open a section above to load its records.</p></>}
          {tab === "Students" && <>
            {role === "Management" && !admit && !admittedId && <button className="primary" onClick={() => setAdmit(true)}>Admit student to this class</button>}
            {admittedId ? <><CreatedStudentCard id={admittedId} /><button className="secondary" onClick={() => setAdmittedId("")}>Back to class</button></> :
              admit ? <><StudentRecordForm revision={query.data.revision} classroom={classroom} campus={classroom.branchId}
              onReload={() => { if (window.confirm("Discard this admission draft and load the latest class?")) { setAdmit(false); query.refresh(); } }}
              onSaved={result => { setAdmit(false); setAdmittedId(result.id); query.refresh(); roster.refresh(); onChanged(); }} />
              <button className="secondary" onClick={() => setAdmit(false)}>Cancel admission</button></> : <>
            <SearchInput label="Search class students" value={search} onChange={value => { setSearch(value); setOffset(0); }} placeholder="Name, student ID or roll number" />
            <RecordFeedback loading={!ready || roster.loading} error={roster.error} onRetry={roster.refresh}>
              {roster.data?.items.map(student => <article className="records-compact-row" key={student.id}><span><strong>{student.name}</strong><small>Roll {student.roll}</small></span><Badge text={student.status || "Active"} />
                {role !== "IT" && <a className="secondary report-edit-link" href={`#${role.toLowerCase()}/student-reports?student=${encodeURIComponent(student.id)}&name=${encodeURIComponent(student.name)}`}>
                  {role === "Teacher" && student.status === "Active" ? "Write report" : "Open report"}</a>}</article>)}
              {roster.data?.items.length === 0 && <p>No matching students in this class.</p>}
              <div className="records-pagination"><button className="secondary" disabled={!offset} onClick={() => setOffset(n => Math.max(0, n - 20))}>Previous</button>
                <span>Page {Math.floor(offset / 20) + 1}</span><button className="secondary" disabled={!roster.data?.hasMore} onClick={() => setOffset(n => n + 20)}>Next</button></div>
            </RecordFeedback>
            </>}
          </>}
          {tab === "Subjects" && <RecordFeedback {...subjects} onRetry={subjects.refresh}>
            {role === "Management" && !subjectEdit && !subjectNew && <button className="primary" onClick={() => setSubjectNew(true)}>Assign subject</button>}
            {(subjectEdit || subjectNew) && subjects.data ? <><SubjectRecordForm key={subjects.data.revision + (subjectEdit?.id || "new")}
              item={subjectEdit || undefined} classId={id} campus={classroom.branchId} revision={subjects.data.revision}
              onReload={() => { if (window.confirm("Discard this subject draft and reload?")) { setSubjectEdit(null); setSubjectNew(false); subjects.refresh(); } }}
              onSaved={() => { setSubjectEdit(null); setSubjectNew(false); subjects.refresh(); onChanged(); }} />
              <button className="secondary" onClick={() => { setSubjectEdit(null); setSubjectNew(false); }}>Cancel subject changes</button></>
              : subjects.data?.items.map(item => <article className="records-compact-row" key={item.id}><span><strong>{item.name}</strong><small>{item.teacherName || "Unassigned teacher"}</small><small>{item.books}</small></span>
                {role === "Management" && <button className="secondary" onClick={() => setSubjectEdit(item)}>Edit subject</button>}</article>)}
            {subjects.data?.items.length === 0 && <p>No subjects assigned.</p>}
          </RecordFeedback>}
          {tab === "Timetable" && <RecordFeedback {...timetable} onRetry={timetable.refresh}>
            {timetable.data && <TimetableGrid caption={`${classroom.name} weekly timetable`} lessons={timetable.data.items.map(item => ({ id: item.id,
              subject: item.subject || item.name || "Lesson", weekday: item.weekday || 0, start: item.start || "", end: item.end || "", room: item.room, teacher: item.teacherName }))} />}
          </RecordFeedback>}
        </div>)}
    </RecordFeedback>
  </RecordModal>;
}

function CreatedStudentCard({ id }: { id: string }) {
  const query = useRecordQuery<StudentDetail>("student", { id });
  return <RecordFeedback {...query} onRetry={query.refresh}>
    {query.data && <StudentIdCard student={query.data.record} className={query.data.class.name} />}
  </RecordFeedback>;
}

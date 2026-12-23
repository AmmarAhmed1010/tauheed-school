"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { commandRecords, RecordRequestError } from "@/lib/records-client";
import type { Branch, ClassRoom, Student } from "@/lib/management";
import { currency, month, today } from "@/lib/management";
import type { ClassItem, CommandResult, RecordCommand, SearchRecord } from "@/lib/school-records-types";
import { RecordPicker } from "./RecordControls";

export function useRecordCommand() {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  async function send(command: RecordCommand) {
    if (locked.current) return null;
    locked.current = true; setBusy(true); setError(""); setConflict(false);
    try { return await commandRecords(command); }
    catch (error) {
      setError(error instanceof Error ? error.message : "Could not save this record. Try again.");
      setConflict(error instanceof RecordRequestError && error.status === 409);
      return null;
    } finally { locked.current = false; setBusy(false); }
  }
  return { send, busy, error, conflict, setError };
}

function FormFrame({ title, children, busy, error, conflict, onReload, onSubmit, submitLabel = "Save record" }: {
  title?: string; children: ReactNode; busy: boolean; error: string; conflict: boolean; onReload: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; submitLabel?: string;
}) {
  return <form className="management-form records-form" onSubmit={onSubmit}>
    {title && <h3>{title}</h3>}
    {error && <div className="records-error" role="alert"><p>{error}</p>
      {conflict && <button type="button" className="secondary" onClick={onReload}>Reload latest record</button>}</div>}
    <fieldset disabled={busy}>{children}</fieldset>
    <div className="dialog-actions"><button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button></div>
  </form>;
}

export function StudentRecordForm({ record, classroom, revision, campus, onSaved, onReload }: {
  record?: Student; classroom?: ClassRoom; revision: number; campus: string;
  onSaved: (result: CommandResult) => void; onReload: () => void;
}) {
  const [selectedClass, setSelectedClass] = useState<SearchRecord | null>(classroom ? { id: classroom.id, name: classroom.name } : null);
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedClass) { action.setError("Search for and select a class."); return; }
    const values = new FormData(event.currentTarget);
    const input = Object.fromEntries(["name", "roll", "guardian", "phone", "email", "note", "fatherName", "status"].map(key => [key, String(values.get(key) || "")]));
    const saved = await action.send({ revision, action: record ? "student.update" : "student.create", input: { ...input, id: record?.id || "", classId: selectedClass.id,
      monthlyFee: Number(values.get("monthlyFee")), admissionDate: String(values.get("admissionDate") || "") } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} submitLabel={record ? "Save student" : "Admit student"}>
    <label className="field">Student name<input name="name" defaultValue={record?.name} maxLength={120} required /></label>
    <RecordPicker label="Class" value={selectedClass} onChange={setSelectedClass} campus={campus} required />
    <label className="field">Roll number<input name="roll" defaultValue={record?.roll} maxLength={40} required /></label>
    <label className="field">Father’s name (optional)<input name="fatherName" defaultValue={record?.fatherName} maxLength={120} /></label>
    <label className="field">Guardian name<input name="guardian" defaultValue={record?.guardian} maxLength={120} required /></label>
    <label className="field">Guardian phone<input name="phone" type="tel" defaultValue={record?.phone} maxLength={50} required /></label>
    <label className="field">School contact email (optional)<input name="email" type="email" defaultValue={record?.email} maxLength={200} /></label>
    <label className="field">Monthly fee (PKR)<input name="monthlyFee" type="number" min="0" max="999999999999.99" step="0.01" required
      defaultValue={record?.monthlyFee ?? ""} /></label>
    <p className="scope-note">Include any agreed discount in this amount. Changing it affects later vouchers only.</p>
    <label className="field">Admission date<input name="admissionDate" type="date" max={today()} required
      defaultValue={record?.admissionDate ?? today()} /></label>
    <label className="field">Status<select name="status" defaultValue={record?.status || "Active"}><option>Active</option><option>Inactive</option></select></label>
    <label className="field">Notes (optional)<textarea name="note" defaultValue={record?.note} maxLength={2000} /></label>
  </FormFrame>;
}

export function ClassRecordForm({ record, branches, revision, campus, onSaved, onReload }: {
  record?: ClassRoom; branches: Branch[]; revision: number; campus: string;
  onSaved: (result: CommandResult) => void; onReload: () => void;
}) {
  const branch = record?.branchId || branches.find(item => item.active)?.id || campus;
  const [teacher, setTeacher] = useState<SearchRecord | null>(record?.teacherId ? { id: record.teacherId, name: "Current class teacher" } : null);
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!branch) { action.setError("School settings are unavailable. Please retry."); return; }
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ revision, action: record ? "class.update" : "class.create", input: {
      id: record?.id || "", name: String(values.get("name") || ""), branchId: branch, teacherId: teacher?.id || "",
    } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} submitLabel={record ? "Save class" : "Create class"}>
    <label className="field">Class name<input name="name" defaultValue={record?.name} required maxLength={120} /></label>
    {branch && <RecordPicker label="Class teacher" kind="teachers" value={teacher} onChange={setTeacher} campus={branch} />}
    <p className="scope-note">Students, subjects and timetable entries stay attached to this class.</p>
  </FormFrame>;
}

export function IssueFeesForm({ revision, campus, onSaved, onReload }: {
  revision: number; campus: string; onSaved: (result: CommandResult) => void; onReload: () => void;
}) {
  const [classroom, setClassroom] = useState<SearchRecord | null>(null);
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!classroom) { action.setError("Search for and select a class."); return; }
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ revision, action: "fees.issue", input: { classId: classroom.id, month: String(values.get("month")), amount: Number(values.get("amount")) } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} submitLabel="Issue fee vouchers">
    <p className="scope-note">Create missing vouchers for active students in one class. Existing vouchers and payments stay unchanged.</p>
    <RecordPicker label="Class" value={classroom} onChange={setClassroom} campus={campus} required />
    <label className="field">Fee month<input name="month" type="month" defaultValue={month()} required /></label>
    <label className="field">Monthly fee per student (PKR)<input name="amount" type="number" min="0.01" max="999999999999.99" step="0.01" required /></label>
  </FormFrame>;
}

export function PaymentRecordForm({ feeId, balance, revision, onSaved, onReload }: {
  feeId: string; balance: number; revision: number; onSaved: (result: CommandResult) => void; onReload: () => void;
}) {
  const requestId = useRef(crypto.randomUUID());
  const [amount, setAmount] = useState(String(balance));
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ revision, action: "fee.pay", input: {
      id: feeId, requestId: requestId.current, amount: Number(amount), date: String(values.get("date")), reference: String(values.get("reference")),
    } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} title="Record a payment" submitLabel="Confirm payment">
    <p className="receipt-total">Outstanding balance · {currency(balance)}</p>
    <label className="field">Amount received (PKR)<input name="amount" type="number" min="0.01" max={balance} step="0.01" required
      value={amount} onChange={event => setAmount(event.target.value)} /></label>
    <button type="button" className="secondary" onClick={() => setAmount(String(balance))}>Pay the full balance</button>
    <label className="field">Payment date<input name="date" type="date" defaultValue={today()} max={today()} required /></label>
    <label className="field">Payment method or receipt reference<input name="reference" maxLength={300} required /></label>
    <p className="scope-note">A part payment leaves the remaining balance on this voucher.</p>
  </FormFrame>;
}

export function ReversePaymentForm({ paymentId, amount, revision, onSaved, onReload, onCancel }: {
  paymentId: string; amount: number; revision: number; onSaved: (result: CommandResult) => void; onReload: () => void; onCancel: () => void;
}) {
  const requestId = useRef(crypto.randomUUID());
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ revision, action: "fee.reverse", input: {
      paymentId, requestId: requestId.current, reason: String(values.get("reason")),
    } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} title="Reverse this payment" submitLabel="Confirm reversal">
    <p className="receipt-total">Reversing {currency(amount)}</p>
    <label className="field">Reason for the reversal<textarea name="reason" maxLength={500} required /></label>
    <p className="scope-note">The original payment and its receipt are kept. A matching reversal is added to the history.</p>
    <button type="button" className="secondary" onClick={onCancel}>Cancel reversal</button>
  </FormFrame>;
}

export function GenerateVouchersForm({ revision, onSaved, onReload }: {
  revision: number; onSaved: (result: CommandResult) => void; onReload: () => void;
}) {
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ revision, action: "fees.generate", input: { month: String(values.get("month")) } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} title="Generate monthly vouchers" submitLabel="Generate vouchers">
    <p className="scope-note">Creates one voucher for every active student with a saved monthly fee. Running it again creates nothing further.</p>
    <label className="field">Fee month<input name="month" type="month" defaultValue={month()} required /></label>
  </FormFrame>;
}

export function SubjectRecordForm({ item, classId, campus, revision, onSaved, onReload }: {
  item?: ClassItem; classId: string; campus: string; revision: number; onSaved: () => void; onReload: () => void;
}) {
  const [teacher, setTeacher] = useState<SearchRecord | null>(item?.teacherId ? { id: item.teacherId, name: item.teacherName || "Assigned teacher" } : null);
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teacher) { action.setError("Select a subject teacher."); return; }
    const values = new FormData(event.currentTarget);
    const saved = await action.send({ action: "subject.save", revision, input: { id: item?.id || "", classId,
      name: String(values.get("name") || ""), teacherId: teacher.id, books: String(values.get("books") || "") } });
    if (saved) onSaved();
  }
  return <FormFrame {...action} onSubmit={event => void submit(event)} onReload={onReload} submitLabel="Save subject">
    <label className="field">Subject name<input name="name" defaultValue={item?.name} required maxLength={120} /></label>
    <RecordPicker label="Subject teacher" kind="teachers" value={teacher} onChange={setTeacher} campus={campus} required />
    <label className="field">Reading list (optional)<textarea name="books" defaultValue={item?.books} maxLength={2000} /></label>
  </FormFrame>;
}

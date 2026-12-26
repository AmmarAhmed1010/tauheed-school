"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { commandRecords, RecordRequestError } from "@/lib/records-client";
import type { Branch, ClassRoom, Student } from "@/lib/management";
import { currency, today } from "@/lib/management";
import type { ClassItem, CommandResult, RecordCommand, SearchRecord } from "@/lib/school-records-types";
import { RecordPicker } from "./RecordControls";
import { announceLogin, PhoneField } from "./LoginNotice";
import { defaultPassword } from "@/lib/phone";

// Printed on the receipt as the payment method, followed by any reference.
const paymentMethods = ["Cash", "Bank deposit", "Online transfer", "Cheque"];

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
  const [guardian, setGuardian] = useState(record?.guardian || "");
  const action = useRecordCommand();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedClass) { action.setError("Search for and select a class."); return; }
    const values = new FormData(event.currentTarget);
    const input = Object.fromEntries(["name", "roll", "guardian", "phone", "email", "note", "fatherName", "status", "parentPassword"].map(key => [key, String(values.get(key) || "")]));
    const saved = await action.send({ revision, action: record ? "student.update" : "student.create", input: { ...input, id: record?.id || "", classId: selectedClass.id,
      monthlyFee: Number(values.get("monthlyFee")), admissionDate: String(values.get("admissionDate") || "") } });
    if (saved) { announceLogin(saved.login); onSaved(saved); }
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} submitLabel={record ? "Save student" : "Admit student"}>
    <label className="field">Student name<input name="name" defaultValue={record?.name} maxLength={120} required /></label>
    <RecordPicker label="Class" value={selectedClass} onChange={setSelectedClass} campus={campus} required />
    <label className="field">Roll number<input name="roll" defaultValue={record?.roll} maxLength={40} required /></label>
    <label className="field">Father’s name (optional)<input name="fatherName" defaultValue={record?.fatherName} maxLength={120} /></label>
    <label className="field">Parent/Guardian name<input name="guardian" defaultValue={record?.guardian} maxLength={120} required
      onChange={event => setGuardian(event.target.value)} /></label>
    <PhoneField label="Parent/Guardian number" name="phone" defaultValue={record?.phone} />
    <label className="field">Parent login password<small> Optional</small><input name="parentPassword" type="text" autoComplete="off"
      minLength={6} maxLength={128} placeholder={guardian.trim() ? defaultPassword(guardian) : "Parent name + 1234"} /></label>
    <p className="scope-note">The number is the parent’s login. A new number creates the login, with the password above or the
      parent’s name followed by 1234. A number already in use links this student to that parent.</p>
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
    <label className="field">Class name<input name="name" defaultValue={record?.name} required maxLength={120} placeholder="e.g. Class 6 A" /></label>
    {branch && <RecordPicker label="Class teacher" kind="teachers" value={teacher} onChange={setTeacher} campus={branch} />}
    <p className="scope-note">Students, subjects and timetable entries stay attached to this class.</p>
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
    const note = String(values.get("reference") || "").trim();
    const saved = await action.send({ revision, action: "fee.pay", input: {
      id: feeId, requestId: requestId.current, amount: Number(amount), date: String(values.get("date")),
      reference: String(values.get("method")) + (note ? " · " + note : ""),
    } });
    if (saved) onSaved(saved);
  }
  return <FormFrame {...action} onReload={onReload} onSubmit={event => void submit(event)} title="Record a payment" submitLabel="Confirm payment">
    <p className="receipt-total">Outstanding balance · {currency(balance)}</p>
    <label className="field">Amount received (PKR)<input name="amount" type="number" min="0.01" max={balance} step="0.01" required
      value={amount} onChange={event => setAmount(event.target.value)} /></label>
    <button type="button" className="secondary" onClick={() => setAmount(String(balance))}>Pay the full balance</button>
    <label className="field">Payment date<input name="date" type="date" defaultValue={today()} max={today()} required /></label>
    <label className="field">Payment method<select name="method" defaultValue="Cash">
      {paymentMethods.map(method => <option key={method}>{method}</option>)}</select></label>
    <label className="field">Reference number (optional)<input name="reference" maxLength={200}
      placeholder="Bank slip, transaction or cheque number" /></label>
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

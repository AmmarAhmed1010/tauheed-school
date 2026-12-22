"use client";
import { useState } from "react";
import { GraduationCap, Printer } from "lucide-react";
import type { Student } from "@/lib/management";
import { useRecordQuery } from "@/lib/records-client";
import { ScanBarcode } from "./ScanBarcode";
import { PrintDocument } from "./PrintDocument";

export function StudentIdCard({ student, className, canEdit = false }: { student: Student; className: string; canEdit?: boolean }) {
  const photo = useRecordQuery<{ image: string | null; version: string | null }>("photo", { id: student.id });
  const [preview, setPreview] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [printing, setPrinting] = useState(false);
  const image = preview || (photo.data?.image ? "data:image/jpeg;base64," + photo.data.image : "");
  async function save(remove = false) {
    setBusy(true); setMessage("");
    try {
      const body = new FormData(); body.set("student", student.id); body.set("version", photo.data?.version || "");
      if (remove) body.set("remove", "true"); else if (file) body.set("photo", file);
      const response = await fetch("/api/school/photo", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Could not save photo.");
      setFile(null); setPreview(""); photo.refresh(); setMessage(remove ? "Photo removed." : "Photo saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save photo."); }
    finally { setBusy(false); }
  }
  function select(selected?: File) {
    setMessage(""); setFile(null); setPreview("");
    if (!selected) return;
    if (selected.size > 5000000 || !["image/jpeg", "image/png", "image/webp"].includes(selected.type)) {
      setMessage("Choose a JPEG, PNG or WebP under 5 MB."); return;
    }
    const reader = new FileReader();
    reader.onload = () => { setPreview(String(reader.result)); setFile(selected); };
    reader.readAsDataURL(selected);
  }
  const card = <article className="school-id-card" aria-label={`Student ID card for ${student.name}`}>
    <header><GraduationCap size={24} /><div><strong>Tauheed School</strong><small>Student identity card</small></div></header>
    <div className="school-id-info">
      {image ? <img src={image} alt="Student photo" /> : <span className="school-id-placeholder">No photo</span>}
      <div><strong style={{ fontSize: student.name.length > 35 ? "8pt" : undefined }}>{student.name}</strong><span>Class · {className}</span><span>Roll · {student.roll}</span></div>
    </div>
    <small className="school-id-record">Student ID · {student.id}</small>
    {student.scanCode && <><ScanBarcode code={student.scanCode} /><small className="school-id-code">{student.scanCode}</small></>}
  </article>;
  return <section className="school-id-section">
    <h3>Student ID card</h3>
    {canEdit && <div className="records-form">
      <label className="field">Student photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photo.loading || busy || !!photo.error} onChange={e => select(e.target.files?.[0])} /></label>
      <div className="records-actions">
        {file && <button className="primary" disabled={busy} onClick={() => void save()}>Save photo</button>}
        {photo.data?.image && <button className="secondary" disabled={busy} onClick={() => void save(true)}>Remove photo</button>}
        {file && <button className="secondary" onClick={() => { setFile(null); setPreview(""); }}>Cancel replacement</button>}
      </div>
    </div>}
    {message && <p role="status">{message}</p>}
    {card}
    <button type="button" className="secondary no-print" disabled={!student.scanCode || photo.loading || !!photo.error || !!file}
      onClick={() => setPrinting(true)}><Printer size={17} /> Print / save ID card</button>
    {printing && <PrintDocument size="card" onDone={() => setPrinting(false)}>{card}</PrintDocument>}
  </section>;
}

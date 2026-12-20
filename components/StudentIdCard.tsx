"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { GraduationCap, Printer } from "lucide-react";
import type { Student } from "@/lib/management";
import { studentQr } from "@/lib/student-qr";

export function StudentIdCard({ student, className }: { student: Student; className: string }) {
  const qr = useMemo(() => studentQr(student.id), [student.id]);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    document.body.classList.add("printing-student-id");
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
      document.body.classList.remove("printing-student-id");
    };
  }, [printing]);
  const card = <article className="student-id-card" aria-label={`Student ID card for ${student.name}`}>
    <header><span className="student-id-icon"><GraduationCap size={25} /></span>
      <div><strong>Tauheed School</strong><small>Student identity card</small></div></header>
    <div className="student-id-content">
      <div><h3>{student.name}</h3><p>Class · {className}</p><p>Roll · {student.roll}</p></div>
      <svg role="img" aria-label="Student ID QR code" viewBox={`0 0 ${qr.dimension} ${qr.dimension}`} className="student-id-qr" shapeRendering="crispEdges">
        <rect width={qr.dimension} height={qr.dimension} fill="white" /><path d={qr.path} fill="black" />
      </svg>
    </div>
    <footer><small>Student ID</small><span>{student.id}</span></footer>
  </article>;
  return <section className="student-id-section">
    <h3>Student ID card</h3>{card}
    <button type="button" className="secondary no-print" onClick={() => setPrinting(true)}><Printer size={17} /> Print / save ID card</button>
    {printing && createPortal(<div className="student-id-print">{card}</div>, document.body)}
  </section>;
}

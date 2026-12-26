import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { balance, SchoolData } from "../../types/school";
import type { Section } from "./sections";
import { barcodeSvg } from "./scan-barcode";

// "2026-12" → "December 2026" and "2026-12-10" → "10 Dec 2026", as the website prints them.
const monthLabel = (month: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T12:00:00Z")) : month;
const dateLabel = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
  .format(new Date(day.slice(0, 10) + "T12:00:00Z"));

const escape = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// The card carries the student's Code 128 barcode, the same one the website
// prints, so the office scanner opens the student from either card.
export function studentIdDocument(student: SchoolData["students"][number], className: string) {
  const barcode = student.scanCode ? `<div class="code">${barcodeSvg(student.scanCode, 0.45, 10)}<p>${student.scanCode}</p></div>` : "";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{font-family:Arial,sans-serif;color:#22243a}.card{box-sizing:border-box;width:85.6mm;border:0.4mm solid #6051cf;border-radius:3mm;padding:3mm}
    header{border-bottom:0.5mm solid #6051cf;padding-bottom:2mm;color:#5143bb;font-weight:bold}
    .content{padding:2mm 0}h2,p{margin:1mm 0}h2{font-size:12pt}p,footer{font-size:8pt}
    .code{display:flex;flex-direction:column;align-items:center;padding-bottom:1mm}.code p{font-family:monospace;letter-spacing:0.5mm}
    footer{border-top:0.3mm solid #d5d1ee;padding-top:1mm;overflow-wrap:anywhere}</style></head><body>
    <article class="card"><header>Tauheed School · Student ID</header><div class="content"><h2>${escape(student.name)}</h2>
    <p>Class · ${escape(className)}</p><p>Roll · ${escape(student.roll)}</p></div>${barcode}
    <footer>Student ID · ${escape(student.id)}</footer></article></body></html>`;
}

export function documentHtml(section: Section, id: string, d: SchoolData) {
  let title = "";
  let lines: string[] = [];
  let barcode = "";
  const student = (sid: string) => d.students.find(s => s.id === sid);
  const className = (cid?: string) => d.classes.find(c => c.id === cid)?.name || "";
  if (section === "fees") {
    const f = d.fees.find(x => x.id === id);
    if (!f) throw new Error("Voucher not found.");
    const s = student(f.studentId);
    title = "Fee voucher · " + monthLabel(f.month);
    lines = ["Student: " + s?.name, "Class: " + className(s?.classId) + " · Roll " + s?.roll,
      "Amount: PKR " + f.amount, ...(f.dueDate ? ["Due date: " + dateLabel(f.dueDate)] : []),
      "Outstanding: PKR " + balance(f), "Payments",
      ...f.payments.map(p => p.date + " · PKR " + p.amount + " · " + p.reference)];
    // The office scans this to open the voucher at the counter.
    if (f.scanCode) barcode = "<div class='code'>" + barcodeSvg(f.scanCode, 0.4, 14) + "<p>Voucher no. " + f.scanCode + "</p></div>";
  } else if (section === "results") {
    const [examId, studentId] = JSON.parse(id) as [string, string];
    const exam = d.academic.exams.find(e => e.id === examId && e.published);
    const mark = d.academic.marks.find(m => m.examId === examId && m.studentId === studentId);
    const s = student(studentId);
    if (!exam || !mark || !s) throw new Error("Published result not found.");
    title = "Result card · " + exam.title;
    lines = ["Student: " + s.name, "Class: " + className(s.classId) + " · Roll " + s.roll,
      "Subject: " + exam.subject, "Date: " + exam.date, "Marks: " + mark.score + " / " + exam.maxMarks,
      "Feedback: " + (mark.feedback || "—")];
  } else throw new Error("Document unavailable.");
  return "<!doctype html><html><head><meta name='viewport' content='width=device-width, initial-scale=1'>" +
    "<style>body{font-family:Arial,sans-serif;padding:28px;color:#22243a}h1{color:#5849d3}p{padding:8px 0;border-bottom:1px solid #ddd}" +
    ".code{margin-top:18px}.code p{border:0;font-family:monospace}</style>" +
    "</head><body><h1>Tauheed School</h1><h2>" + escape(title) + "</h2>" +
    lines.map(l => "<p>" + escape(l) + "</p>").join("") + barcode + "</body></html>";
}

export async function printDocument(html: string) {
  await Print.printAsync({ html });
}

export async function saveDocument(html: string, filename: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9_-]/g, "_") + ".pdf";
  const directory = Platform.OS === "android" ? await Directory.pickDirectoryAsync() : null;
  const result = await Print.printToFileAsync({ html });
  const source = new File(result.uri);
  if (directory) {
    const destination = directory.createFile(safeName, "application/pdf");
    await destination.write(await source.bytes());
    return "downloaded";
  }
  const file = new File(Paths.document, safeName);
  if (file.exists) await file.delete();
  await source.copy(file);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
  return "saved";
}

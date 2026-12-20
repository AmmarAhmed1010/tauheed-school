import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { balance, SchoolData } from "../../types/school";
import type { Section } from "./sections";

const escape = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function documentHtml(section: Section, id: string, d: SchoolData) {
  let title = "";
  let lines: string[] = [];
  const student = (sid: string) => d.students.find(s => s.id === sid);
  const className = (cid?: string) => d.classes.find(c => c.id === cid)?.name || "";
  if (section === "fees") {
    const f = d.fees.find(x => x.id === id);
    if (!f) throw new Error("Voucher not found.");
    const s = student(f.studentId);
    title = "Fee voucher · " + f.month;
    lines = ["Student: " + s?.name, "Class: " + className(s?.classId) + " · Roll " + s?.roll,
      "Amount: PKR " + f.amount, "Outstanding: PKR " + balance(f), "Payments",
      ...f.payments.map(p => p.date + " · PKR " + p.amount + " · " + p.reference)];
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
    "<style>body{font-family:Arial,sans-serif;padding:28px;color:#22243a}h1{color:#5849d3}p{padding:8px 0;border-bottom:1px solid #ddd}</style>" +
    "</head><body><h1>Tauheed School</h1><h2>" + escape(title) + "</h2>" +
    lines.map(l => "<p>" + escape(l) + "</p>").join("") + "</body></html>";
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

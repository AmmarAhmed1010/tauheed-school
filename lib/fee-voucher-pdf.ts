import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Fee, Student } from "./management";
import { currency, dateLabel } from "./management";

export async function createFeeVoucher(fee: Fee, student: Student, className: string) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 790;
  function line(value: string, heading = false) {
    if (y < 55) { page = pdf.addPage([595, 842]); y = 790; }
    const face = heading ? bold : font;
    const safe = [...value].map(c => {
      try { face.encodeText(c); return c; } catch { return "?"; }
    }).join("");
    page.drawText(safe.slice(0, 95), { x: 42, y, size: heading ? 15 : 11, font: face, color: rgb(0.15, 0.25, 0.2) });
    y -= heading ? 28 : 20;
  }
  const paid = fee.payments.reduce((sum, p) => sum + p.amount, 0);
  line("Tauheed School", true);
  line("Fee voucher - " + fee.month, true);
  line("Student: " + student.name);
  line("Class: " + className + "   Roll: " + student.roll);
  line("Amount: " + currency(fee.amount));
  line("Paid: " + currency(paid));
  line("Balance: " + currency(fee.amount - paid));
  y -= 14;
  line("Payment history", true);
  if (!fee.payments.length) line("No payments recorded.");
  for (const payment of fee.payments)
    line(dateLabel(payment.date) + "  " + currency(payment.amount) + "  " + (payment.reference || ""));
  return pdf.save();
}

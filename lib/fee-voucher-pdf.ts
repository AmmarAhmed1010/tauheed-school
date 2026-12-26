import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { Fee, Student } from "./management";
import { balance, currency, dateLabel, monthLabel } from "./management.ts";
import { scanBarcode } from "./scan-barcode.ts";

export type VoucherPrint = { fee: Fee; student: Student; className: string };
const A4 = [595.28, 841.89] as const;

function printable(value: string, font: PDFFont) {
  return [...value].map(c => { try { font.encodeText(c); return c; } catch { return "?"; } }).join("");
}

export async function createVoucherBatch(vouchers: VoucherPrint[]) {
  if (!vouchers.length) throw Error("No vouchers to print.");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0, 0, 0);
  for (let i = 0; i < vouchers.length; i += 2) {
    const page = pdf.addPage([...A4]);
    if (i + 1 < vouchers.length) page.drawLine({ start: { x: 20, y: A4[1] / 2 }, end: { x: A4[0] - 20, y: A4[1] / 2 },
      thickness: .6, dashArray: [4, 4], color: black });
    for (let slot = 0; slot < 2 && i + slot < vouchers.length; slot++) {
      const { fee, student, className } = vouchers[i + slot];
      if (!fee.scanCode) throw Error("Voucher scan identifier is unavailable.");
      const top = A4[1] - slot * A4[1] / 2 - 36;
      let y = top;
      function line(text: string, size = 11, face = font) {
        let safe = printable(text, face);
        while (face.widthOfTextAtSize(safe, size) > 505 && size > 9) size--;
        while (face.widthOfTextAtSize(safe, size) > 505) safe = safe.slice(0, -1);
        page.drawText(safe, { x: 44, y, size, font: face, color: black }); y -= size + 11;
      }
      line("Tauheed School", 17, bold); line("Fee voucher · " + monthLabel(fee.month), 14, bold);
      line("Student: " + student.name); line("Class: " + className + "     Roll: " + student.roll);
      line("Amount: " + currency(fee.amount));
      if (fee.dueDate) line("Due date: " + dateLabel(fee.dueDate), 11, bold);
      line("Outstanding: " + currency(balance(fee)), 13, bold);
      const barcode = scanBarcode(fee.scanCode);
      const scale = 280 / barcode.width;
      for (const bar of barcode.bars) page.drawRectangle({ x: 44 + bar.x * scale, y: y - 44, width: bar.width * scale, height: 42, color: black });
      y -= 58; line(fee.scanCode, 10);
    }
  }
  return pdf.save();
}

export function createFeeVoucher(fee: Fee, student: Student, className: string) {
  return createVoucherBatch([{ fee, student, className }]);
}

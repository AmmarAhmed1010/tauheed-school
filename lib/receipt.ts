import type { Receipt } from "./school-records-types";
import { currency, dateLabel } from "./management.ts";

export type ReceiptWidth = 58 | 80;
export type ReceiptRow = { label: string; value: string; strong?: boolean };

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const belowHundred = (n: number) => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
const belowThousand = (n: number) => [n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" : "", n % 100 ? belowHundred(n % 100) : ""]
  .filter(Boolean).join(" ");

// Thousand, lakh and crore, as amounts are written on receipts in Pakistan.
function words(n: number): string {
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 1e7), lakh = Math.floor(n % 1e7 / 1e5), thousand = Math.floor(n % 1e5 / 1e3), rest = n % 1e3;
  return [crore ? words(crore) + " Crore" : "", lakh ? belowHundred(lakh) + " Lakh" : "",
    thousand ? belowHundred(thousand) + " Thousand" : "", rest ? belowThousand(rest) : ""].filter(Boolean).join(" ");
}

export function amountInWords(amount: number) {
  const total = Math.round(Math.abs(amount) * 100), rupees = Math.floor(total / 100), paisa = total % 100;
  return `Rupees ${words(rupees)}${paisa ? ` and ${belowHundred(paisa)} Paisa` : ""} Only`;
}

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" });
export const receiptTime = (value: string | Date) => dateTime.format(new Date(value));

export function monthName(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return month;
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
}
const day = (value?: string | null) => value && /^\d{4}-\d{2}-\d{2}/.test(value) ? dateLabel(value.slice(0, 10)) : "";
const money = (n: number) => currency(n).replace(/^PKR /, "Rs ");

export const receiptStatus = (r: Receipt) => r.balance <= 0 ? "PAID IN FULL" : "PART PAYMENT";

// A receipt saved before a staff name was kept shows the office instead.
export function receivedBy(cashier: string) {
  return !cashier || cashier === "Historical record" || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(cashier) ? "School office" : cashier;
}

// The receipt is a snapshot, so older ones lack the newer details; those rows
// are left out rather than printed blank.
export function receiptSections(r: Receipt): ReceiptRow[][] {
  const keep = (rows: (ReceiptRow | false)[]) => rows.filter((row): row is ReceiptRow => !!row && !!row.value);
  const parent: ReceiptRow | false = r.fatherName ? { label: "Father's name", value: r.fatherName }
    : !!r.guardian && { label: "Parent/guardian", value: r.guardian };
  return [
    keep([{ label: "Receipt no.", value: r.number }, { label: "Paid on", value: day(r.date) },
      { label: "Recorded", value: r.recordedAt ? receiptTime(r.recordedAt) : "" }]),
    keep([{ label: "Student", value: r.studentName }, parent,
      { label: "Class / roll", value: `${r.className} / ${r.roll}` }, { label: "Student code", value: r.studentCode || "" }]),
    keep([{ label: "Fee month", value: monthName(r.month) }, { label: "Voucher no.", value: r.voucher },
      { label: "Due date", value: day(r.dueDate) },
      r.feeAmount !== undefined && r.feeAmount !== null && { label: "Voucher total", value: money(r.feeAmount) },
      r.paidBefore !== undefined && r.paidBefore !== null && { label: "Paid before", value: money(r.paidBefore) },
      { label: "PAID NOW", value: money(r.amount), strong: true },
      { label: "Balance left", value: money(r.balance) },
      { label: "Status", value: receiptStatus(r), strong: true },
      r.otherDues > 0 && { label: "Other unpaid fees", value: money(r.otherDues) }]),
  ].filter(section => section.length);
}

export function receiptFooter(r: Receipt): ReceiptRow[] {
  return [{ label: "Payment method", value: r.reference || "Not stated" }, { label: "Received by", value: receivedBy(r.cashier) }];
}

// Printable width of the common 80 mm and 58 mm thermal printers, and the
// barcode's narrowest bar. 0.375 mm is three dots of a 203 dpi head; on 58 mm
// paper 0.3 mm is the widest that fits, and unlike 0.25 mm (two dots) it still
// reads when the print path softens the bar edges.
export const receiptPaper = {
  80: { print: 72, module: 0.375 },
  58: { print: 48, module: 0.3 },
} as const;

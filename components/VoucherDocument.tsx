import type { Fee, Student } from "@/lib/management";
import { balance, currency, dateLabel, monthLabel } from "@/lib/management";
import { ScanBarcode } from "./ScanBarcode";

export function VoucherDocument({ fee, student, className }: { fee: Fee; student: Student; className: string }) {
  return <article className="voucher-document">
    <header><strong>Tauheed School</strong><h2>Fee voucher · {monthLabel(fee.month)}</h2></header>
    <p>Student · {student.name}</p><p>Class · {className} &nbsp; Roll · {student.roll}</p>
    <p>Fee amount · {currency(fee.amount)}</p>
    {fee.dueDate && <p>Due date · <strong>{dateLabel(fee.dueDate)}</strong></p>}
    <p>Outstanding · <strong>{currency(balance(fee))}</strong></p>
    {fee.scanCode && <><ScanBarcode code={fee.scanCode} /><small>{fee.scanCode}</small></>}
  </article>;
}

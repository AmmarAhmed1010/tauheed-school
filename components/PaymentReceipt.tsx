"use client";
import { useState } from "react";
import type { Receipt } from "@/lib/school-records-types";
import { currency } from "@/lib/management";
import { PrintDocument } from "./PrintDocument";

export function PaymentReceipt({ receipt }: { receipt: Receipt }) {
  const [width, setWidth] = useState<58 | 80>(80);
  const [printing, setPrinting] = useState(false);
  const content = <article className="thermal-receipt" style={{ width: (width - 6) + "mm" }}>
    <header><strong>Tauheed School</strong><span>Payment receipt</span>
      {receipt.schoolAddress && <small>{receipt.schoolAddress}</small>}
      {receipt.schoolPhone && <small>{receipt.schoolPhone}</small>}
      {receipt.schoolEmail && <small>{receipt.schoolEmail}</small>}</header>
    <dl>
      <div><dt>Receipt</dt><dd>{receipt.number}</dd></div>
      <div><dt>Recorded</dt><dd>{new Date(receipt.recordedAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}</dd></div>
      <div><dt>Payment date</dt><dd>{receipt.date}</dd></div>
      <div><dt>Student</dt><dd>{receipt.studentName}</dd></div>
      <div><dt>Class / roll</dt><dd>{receipt.className} / {receipt.roll}</dd></div>
      <div><dt>Voucher</dt><dd>{receipt.voucher}</dd></div>
      <div><dt>Fee month</dt><dd>{receipt.month}</dd></div>
      <div><dt>Method / reference</dt><dd>{receipt.reference}</dd></div>
      <div><dt>Cashier</dt><dd>{receipt.cashier}</dd></div>
    </dl>
    <p className="receipt-total">Amount received <strong>{currency(receipt.amount)}</strong></p>
    <p>Selected voucher balance · {currency(receipt.balance)}</p>
    {receipt.otherDues > 0 && <p>Other dues · {currency(receipt.otherDues)}</p>}
  </article>;
  return <section className="receipt-preview"><h3>Saved receipt</h3>
    <label className="field">Paper width<select value={width} onChange={e => setWidth(Number(e.target.value) as 58 | 80)}>
      <option value={80}>80 mm</option><option value={58}>58 mm</option></select></label>
    {content}
    <button className="secondary" onClick={() => setPrinting(true)}>Print / reprint receipt</button>
    {printing && <PrintDocument size={width === 58 ? "receipt58" : "receipt80"} onDone={() => setPrinting(false)}>{content}</PrintDocument>}
  </section>;
}

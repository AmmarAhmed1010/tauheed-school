"use client";
import { useState, useSyncExternalStore } from "react";
import { Printer } from "lucide-react";
import type { Receipt } from "@/lib/school-records-types";
import { amountInWords, receiptFooter, receiptPaper, receiptSections, receiptTime, type ReceiptWidth } from "@/lib/receipt";
import { PrintDocument } from "./PrintDocument";
import { ScanBarcode } from "./ScanBarcode";

// Each office computer keeps the paper width it was set to.
const widthKey = "tauheed.receipt-width";
const listeners = new Set<() => void>();
function readWidth(): ReceiptWidth {
  try { return localStorage.getItem(widthKey) === "58" ? 58 : 80; } catch { return 80; }
}
function saveWidth(width: ReceiptWidth) {
  try { localStorage.setItem(widthKey, String(width)); } catch { /* the choice lasts for this page only */ }
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener); window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}

function ReceiptPaper({ receipt, width, reprintedAt, reprint, reversed }: {
  receipt: Receipt; width: ReceiptWidth; reprint: boolean; reprintedAt?: Date; reversed: boolean;
}) {
  const campus = receipt.campus && receipt.campus !== "Tauheed School" ? receipt.campus : "";
  const row = (item: { label: string; value: string; strong?: boolean }) =>
    <div key={item.label} className={item.strong ? "thermal-strong" : undefined}><dt>{item.label}</dt><dd>{item.value}</dd></div>;
  return <article className={`thermal-receipt thermal-${width}`} style={{ width: receiptPaper[width].print + "mm" }}>
    <header>
      <strong className="thermal-school">TAUHEED SCHOOL</strong>
      {campus && <span>{campus}</span>}
      {receipt.schoolAddress && <span>{receipt.schoolAddress}</span>}
      {receipt.schoolPhone && <span>{receipt.schoolPhone}</span>}
      <strong className="thermal-title">FEE RECEIPT</strong>
      <span>Parent copy</span>
      {reprint && <span className="thermal-flag">REPRINT{reprintedAt ? " · " + receiptTime(reprintedAt) : ""}</span>}
      {reversed && <span className="thermal-flag">REVERSED · this payment was cancelled</span>}
    </header>
    {receiptSections(receipt).map((section, i) => <dl key={i}>{section.map(row)}</dl>)}
    <p className="thermal-words">{amountInWords(receipt.amount)}</p>
    <dl>{receiptFooter(receipt).map(row)}</dl>
    {receipt.voucher && <div className="thermal-barcode">
      <ScanBarcode code={receipt.voucher} moduleMm={receiptPaper[width].module} heightMm={width === 80 ? 10 : 9} />
      <small>{receipt.voucher}</small>
    </div>}
    <footer>Computer-generated receipt. Please keep it safe.</footer>
  </article>;
}

// fresh: the receipt was saved just now, so it prints as the original parent
// copy, and autoPrint opens the print window straight away. A receipt opened
// later from the payment history prints marked as a reprint.
export function PaymentReceipt({ receipt, fresh = false, autoPrint = false, reversed = false }: {
  receipt: Receipt; fresh?: boolean; autoPrint?: boolean; reversed?: boolean;
}) {
  const width = useSyncExternalStore<ReceiptWidth>(subscribe, readWidth, () => 80);
  const [printedAt, setPrintedAt] = useState<Date | null>(() => autoPrint ? new Date() : null);
  const paper = (at?: Date) => <ReceiptPaper receipt={receipt} width={width} reprint={!fresh} reprintedAt={at} reversed={reversed} />;
  return <section className="receipt-preview">
    <h3>{fresh ? "Receipt for this payment" : `Receipt ${receipt.number}`}</h3>
    <label className="field">Thermal paper width<select value={width} onChange={e => saveWidth(Number(e.target.value) === 58 ? 58 : 80)}>
      <option value={80}>80 mm</option><option value={58}>58 mm</option></select></label>
    {paper()}
    <button type="button" className="secondary no-print" disabled={!!printedAt} onClick={() => setPrintedAt(new Date())}>
      <Printer size={17} /> {fresh ? "Print receipt" : "Reprint receipt"}</button>
    {printedAt && <PrintDocument size={width === 58 ? "receipt58" : "receipt80"} onDone={() => setPrintedAt(null)}>{paper(printedAt)}</PrintDocument>}
  </section>;
}

import assert from "node:assert/strict";
import sharp from "sharp";
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from "@zxing/library";
import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { scanBarcode } from "../lib/scan-barcode.ts";
import { createVoucherBatch } from "../lib/fee-voucher-pdf.ts";

function decode(rgba, width, height) {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i*4] + 2*rgba[i*4+1] + rgba[i*4+2]) / 4;
  return new MultiFormatReader().decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)))).getText();
}
function fixture(i) {
  const code = i.toString(36).toUpperCase().padStart(8, "0");
  return { fee: { id: "fee-" + i, studentId: "student-" + i, scanCode: "V" + code, month: "2026-12", dueDate: "2026-12-10", amount: 100, payments: [] },
    student: { id: "student-" + i, scanCode: "S" + code, name: "Student " + i, roll: String(i) }, className: "Class 1" };
}
assert.throws(() => scanBarcode("student-private-name"));
for (const code of ["S0000002B", "V000000NG", "SZZZZZZZZ"]) {
  const barcode = scanBarcode(code);
  // Rasterize the same vector bars at 300 dpi, at ID-card and voucher print sizes.
  for (const [mmWidth, mmHeight] of [[76,10],[98,15]]) {
    const width = Math.round(mmWidth / 25.4 * 300), height = Math.round(mmHeight / 25.4 * 300);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${barcode.width} 1" preserveAspectRatio="none"><rect width="${barcode.width}" height="1" fill="white"/><path d="${barcode.path}" fill="black"/></svg>`;
    const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    assert.equal(decode(pixels, width, height), code);
  }
}
Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const rows = Array.from({ length: 3 }, (_, i) => fixture(i + 1));
const bytes = await createVoucherBatch(rows);
assert.equal((await PDFDocument.load(bytes)).getPageCount(), 2);
const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
const doc = await task.promise;
try {
  for (let p = 1; p <= 2; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const text = (await page.getTextContent()).items.map(x => x.str || "").join(" ");
    for (let slot = 0; slot < (p === 1 ? 2 : 1); slot++) {
      const row = rows[(p-1)*2+slot];
      assert.ok(text.includes(row.student.name));
      assert.ok(text.includes("Fee voucher · December 2026") && text.includes("Due date: 10 Dec 2026"));
      // PDF drawing places bars at y = top - 7 text lines - 44 points.
      const y = Math.round((36 + slot * 841.89 / 2 + (17+11)+(14+11)+(11+11)*4+(13+11)) * 2.5);
      const crop = ctx.getImageData(100, y, 720, 125);
      assert.equal(decode(crop.data, crop.width, crop.height), row.fee.scanCode);
    }
    if (p === 2) assert.ok(!text.includes("Student 4"));
  }
} finally { await task.destroy(); }
assert.equal((await PDFDocument.load(await createVoucherBatch(Array.from({ length: 30 }, (_, i) => fixture(i+1))))).getPageCount(), 15);
console.log("Code 128 raster decoding, PDF pairing and page counts passed.");

import JsBarcode from "jsbarcode";

// The same Code 128 bars as the website's lib/scan-barcode.ts, so the office
// barcode scanner reads a card or voucher printed from the phone exactly like
// one printed from the website. A code is "S" (student) or "V" (voucher).
export function scanBarcode(code: string) {
  if (!/^[SV][0-9A-Z]{8,13}$/.test(code)) throw Error("Invalid scan identifier");
  const output = {} as { encodings: { data: string }[] };
  JsBarcode(output, code, { format: "CODE128", displayValue: false });
  const bits = output.encodings.map(e => e.data).join("");
  const quiet = 12;
  const bars: { x: number; width: number }[] = [];
  for (let i = 0; i < bits.length;) {
    if (bits[i] !== "1") { i++; continue; }
    const start = i;
    while (bits[i] === "1") i++;
    bars.push({ x: start + quiet, width: i - start });
  }
  return { width: bits.length + quiet * 2, bars, path: bars.map(b => `M${b.x} 0h${b.width}v1h-${b.width}z`).join("") };
}

// For printed documents. One bar unit is moduleMm wide; the code is checked
// above, so it is safe to place in the markup.
export function barcodeSvg(code: string, moduleMm: number, heightMm: number) {
  const barcode = scanBarcode(code);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${barcode.width} 1" preserveAspectRatio="none" ` +
    `shape-rendering="crispEdges" style="display:block;max-width:100%;width:${barcode.width * moduleMm}mm;height:${heightMm}mm">` +
    `<rect width="${barcode.width}" height="1" fill="white"/><path d="${barcode.path}" fill="black"/></svg>`;
}

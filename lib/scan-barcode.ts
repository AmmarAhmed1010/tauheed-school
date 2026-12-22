import JsBarcode from "jsbarcode";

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

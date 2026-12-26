import { useMemo } from "react";
import { scanBarcode } from "@/lib/scan-barcode";

// moduleMm fixes the width of one bar unit, so a thermal printer can draw
// every bar on whole dots; otherwise the barcode fills its box.
export function ScanBarcode({ code, moduleMm, heightMm }: { code: string; moduleMm?: number; heightMm?: number }) {
  const barcode = useMemo(() => scanBarcode(code), [code]);
  const style = moduleMm ? { width: barcode.width * moduleMm + "mm", height: (heightMm || 10) + "mm" } : undefined;
  return <svg className="scan-barcode" role="img" aria-label={`Code 128: ${code}`} style={style}
    viewBox={`0 0 ${barcode.width} 1`} preserveAspectRatio="none" shapeRendering="crispEdges">
    <rect width={barcode.width} height="1" fill="white" />
    {barcode.bars.map(bar => <rect key={bar.x} x={bar.x} width={bar.width} height="1" fill="black" />)}
  </svg>;
}

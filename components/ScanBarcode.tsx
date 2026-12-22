import { useMemo } from "react";
import { scanBarcode } from "@/lib/scan-barcode";

export function ScanBarcode({ code }: { code: string }) {
  const barcode = useMemo(() => scanBarcode(code), [code]);
  return <svg className="scan-barcode" role="img" aria-label={`Code 128: ${code}`}
    viewBox={`0 0 ${barcode.width} 1`} preserveAspectRatio="none" shapeRendering="crispEdges">
    <rect width={barcode.width} height="1" fill="white" />
    {barcode.bars.map(bar => <rect key={bar.x} x={bar.x} width={bar.width} height="1" fill="black" />)}
  </svg>;
}

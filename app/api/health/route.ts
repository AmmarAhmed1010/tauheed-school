export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { status: "ok", release: process.env.RELEASE_SHA || "local" },
    { headers: { "Cache-Control": "no-store" } },
  );
}

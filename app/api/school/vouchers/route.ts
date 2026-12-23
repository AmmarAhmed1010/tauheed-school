import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { configured, json } from "@/lib/supabase-server";
import { generateMonthlyVouchers, RecordServiceError } from "@/lib/school-records-server";
import { month } from "@/lib/management";

export const dynamic = "force-dynamic";

// Vercel Cron calls this nightly at 19:00 UTC, which is midnight in
// Asia/Karachi. Generation is idempotent, so only the first run of a month
// creates anything. Running every night means a failed or skipped night heals
// itself, and a student admitted mid-month gets their first voucher at once.
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const sent = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return sent.length === want.length && timingSafeEqual(sent, want);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return json({ error: "Request denied." }, 403);
  if (!configured()) return json({ error: "The school record service is unavailable." }, 503);
  try {
    const result = await generateMonthlyVouchers(month());
    return json({ month: result.id, created: result.created, revision: result.revision });
  } catch (error) {
    return error instanceof RecordServiceError ? json({ error: error.message }, error.status)
      : json({ error: "Could not generate monthly vouchers." }, 503);
  }
}

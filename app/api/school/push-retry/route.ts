import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { configured, json } from "@/lib/supabase-server";
import { sendQueuedPush } from "@/lib/push-send";

export const dynamic = "force-dynamic";

// The scheduled retry, and nothing else.
//
// A notification is sent by the request that causes it, so by the time this
// runs the outbox is normally empty. It exists for the messages that did not
// get through: the push service was down, or an invocation was cut off
// mid-send. Nothing else would ever pick those up again.
//
// It runs at 09:00 UTC, which is 2pm in Asia/Karachi. The school day is ending
// then, so an absence recovered here still reaches a parent while it means
// something. Hobby projects fire somewhere inside the scheduled hour rather
// than on the minute, which is close enough for a backstop.
//
// Fee vouchers are deliberately not generated here. School Admin issues a
// month's vouchers from "Generate missing vouchers" on Fees and prints the class in one
// go. When to bill is a decision, not something to do unasked at night.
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
  const push = await sendQueuedPush().catch(error => ({ error: (error as Error).message }));
  return json(push);
}

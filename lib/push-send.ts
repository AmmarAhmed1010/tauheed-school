import "server-only";
import { procedure } from "./school-records-server";

// Expo's push service. Batches are capped at 100 messages per request and the
// service asks for fewer than 600 notifications a second, so the drain paces
// itself rather than relying on Expo to throttle it.
const endpoint = "https://exp.host/--/api/v2/push/send";
const batchSize = 100;
const perSecond = 500;

export type PushMessage = { id: number; title: string; body: string; tokens: string[]; payload?: unknown };
type Ticket = { status?: string; message?: string; details?: { error?: string } };

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const chunk = <T,>(items: T[], size: number) => {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) out.push(items.slice(at, at + size));
  return out;
};

async function post(body: unknown): Promise<Ticket[]> {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  // Expo only needs a token for projects that enforce one, so it stays optional.
  if (process.env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  const response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`Expo refused the batch (${response.status}).`);
  const result = await response.json() as { data?: Ticket[] };
  return Array.isArray(result.data) ? result.data : [];
}

// Drains the outbox. Returns what it did so the cron can report it.
export async function sendQueuedPush(limit = 50) {
  const due = await procedure("school_push_due", { p_school: "main", p_limit: limit }) as { items: PushMessage[] };
  const messages = due.items || [];
  const addressed = messages.filter(m => m.tokens.length);
  // A message with no device to send to is settled, not retried: nobody has the
  // app installed yet and waiting changes nothing.
  const unaddressed = messages.filter(m => !m.tokens.length).map(m => m.id);
  if (unaddressed.length)
    await procedure("school_push_settle", { p_school: "main", p_ids: unaddressed, p_error: "No registered device" });

  const envelopes = addressed.flatMap(message => message.tokens.map(token => ({
    to: token, title: message.title, body: message.body, sound: "default",
    data: { ...(typeof message.payload === "object" && message.payload ? message.payload : {}), id: message.id },
    outboxId: message.id,
  })));

  const stale = new Set<string>();
  const failed = new Map<number, string>();
  for (const [index, batch] of chunk(envelopes, batchSize).entries()) {
    if (index) await sleep(Math.ceil((batchSize / perSecond) * 1000));
    let tickets: Ticket[] = [];
    try {
      // outboxId is ours for settling afterwards; Expo must not see it.
      tickets = await post(batch.map(envelope => {
        const sending = { ...envelope } as Partial<typeof envelope>;
        delete sending.outboxId;
        return sending;
      }));
    } catch (error) {
      for (const envelope of batch) failed.set(envelope.outboxId, (error as Error).message);
      continue;
    }
    tickets.forEach((ticket, at) => {
      const envelope = batch[at];
      if (!envelope || ticket.status === "ok") return;
      // A token that no longer belongs to an install would waste a slot in every
      // later batch, so it is dropped rather than retried.
      if (ticket.details?.error === "DeviceNotRegistered") stale.add(envelope.to);
      else failed.set(envelope.outboxId, ticket.message || "Expo rejected the notification");
    });
  }

  if (stale.size)
    await procedure("school_forget_push_tokens", { p_school: "main", p_tokens: [...stale] });
  const sent = addressed.map(m => m.id).filter(id => !failed.has(id));
  if (sent.length) await procedure("school_push_settle", { p_school: "main", p_ids: sent, p_error: null });
  // A failed message is held, not settled: it keeps its attempt count and the
  // next drain tries it again once its lease has run out.
  for (const [id, error] of failed)
    await procedure("school_push_fail", { p_school: "main", p_ids: [id], p_error: error })
      .catch(() => undefined);

  return { queued: messages.length, sent: sent.length, failed: failed.size,
    skipped: unaddressed.length, forgotten: stale.size };
}

// Drains the outbox from after(), once the response has already gone out.
// Nothing here may throw: there is no longer anyone to answer, and an unhandled
// rejection would take down the invocation. A drain that fails leaves its
// messages claimed, and the lease hands them to the next one.
export async function flushPush() {
  try { return await sendQueuedPush(); }
  catch (error) {
    console.error("Could not send queued notifications.", error);
    return { error: (error as Error).message };
  }
}

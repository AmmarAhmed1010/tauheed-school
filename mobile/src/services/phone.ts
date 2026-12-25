// Pakistani mobile numbers are the parent and teacher login, so every form, the
// server and the sign-in box read them the same way: 03XX-XXXXXXX in any common
// spelling, stored as +923XXXXXXXXX and shown as 03XX-XXXXXXX.
// A copy of lib/phone.ts for the app: keep the two in step.

export const phoneHint = "03XX-XXXXXXX";
export const phoneRule = "Enter a Pakistani mobile number, for example 0300-1234567.";

// Returns +923XXXXXXXXX, or null when the text is not a Pakistani mobile.
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  const bare = digits.replace(/^\+/, "");
  const local = /^03\d{9}$/.test(bare) ? bare.slice(1)
    : /^923\d{9}$/.test(bare) ? bare.slice(2)
      : /^00923\d{9}$/.test(bare) ? bare.slice(4) : null;
  return local ? "+92" + local : null;
}

// 0300-1234567 for a valid number; anything else is shown as it was saved.
export function formatPhone(raw: unknown): string {
  const phone = normalizePhone(raw);
  if (!phone) return typeof raw === "string" ? raw : "";
  const local = "0" + phone.slice(3);
  return local.slice(0, 4) + "-" + local.slice(4);
}

// Formats while typing, so the field reads 0300-1234567 as digits arrive.
export function typePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const local = digits.startsWith("92") ? "0" + digits.slice(2) : digits.startsWith("0092") ? "0" + digits.slice(4) : digits;
  const trimmed = local.slice(0, 11);
  return trimmed.length > 4 ? trimmed.slice(0, 4) + "-" + trimmed.slice(4) : trimmed;
}

// The default password: the person's name, lower case, letters and digits only,
// then 1234. "Sana Khan" becomes sanakhan1234.
export function defaultPassword(name: string): string {
  const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  return (base || "school") + "1234";
}

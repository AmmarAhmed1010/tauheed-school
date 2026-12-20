import provisionedAccounts from "./provisioned-school-accounts.json";

export function metadataAccountName(metadata: Record<string, unknown> | null | undefined) {
  const value = [metadata?.full_name, metadata?.name]
    .find(name => typeof name === "string" && name.trim());
  return typeof value === "string" ? value.trim().slice(0, 120) : undefined;
}

export function provisionedAccountName(email: string | undefined, role: string) {
  if (!email) return undefined;
  const normalized = email.trim().toLowerCase();
  return provisionedAccounts.find(account => account.email === normalized && account.role === role)?.name;
}

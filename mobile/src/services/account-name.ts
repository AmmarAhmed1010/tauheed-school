// Older school APIs omit the name from the account response. The verified
// access token also carries the Auth profile name for display purposes.
export function accountNameFromToken(token: string): string | undefined {
  try {
    const payload = token.split(".")[1];
    if (!payload || payload.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(payload)) return;
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let bits = 0;
    let value = 0;
    let encoded = "";
    for (const char of payload) {
      value = (value << 6) | alphabet.indexOf(char);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        encoded += "%" + ((value >> bits) & 255).toString(16).padStart(2, "0");
      }
    }
    const name = JSON.parse(decodeURIComponent(encoded))?.user_metadata?.full_name;
    return typeof name === "string" ? name.trim().slice(0, 120) || undefined : undefined;
  } catch { return undefined; }
}

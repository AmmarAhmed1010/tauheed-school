import { Account, SchoolData } from "../types/school";

const origin = (process.env.EXPO_PUBLIC_SCHOOL_API_URL || "https://tauheed-school.vercel.app").replace(/\/$/, "");
export type Session = { accessToken: string; refreshToken: string; expiresIn: number };
export type Login = { session: Session; account: Account };
export type Snapshot = { data: SchoolData; revision: number };
// A login the server made or linked while saving: shown once so the admin can pass it on.
export type LoginNotice = { message: string; display?: string; password?: string; created?: boolean; linked?: boolean };
export type SavedSnapshot = Snapshot & { logins?: LoginNotice[] };
export type FamilyFeedItem = { id: string; title: string; content: string; date: string; createdAt: string; tab?: string; kind?: string };
export type SchoolAccount = { user_id: string; role: string; person_id: string | null; student_ids: string[]; name: string;
  email: string; phone: string; password: string; passwordSource: string };
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function request<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${origin}/api/school/${path}`, {
      method, signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(result.error || "School service unavailable.", response.status);
    return result as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error("Cannot reach the school service. Check your connection and try again.");
  } finally { clearTimeout(timeout); }
}
// The server reads a mobile number or an email in the same field.
export const login = (identifier: string, password: string) =>
  request<Login>("mobile-session", "POST", { email: identifier, password });
export const refresh = (refreshToken: string) =>
  request<Login>("mobile-session", "POST", { refreshToken });
export const getData = (token: string) => request<Snapshot>("data", "GET", undefined, token);
export const putData = (token: string, snapshot: Snapshot & { loginPasswords?: Record<string, string> }) =>
  request<SavedSnapshot>("data", "POST", snapshot, token);
export const query = <T,>(token: string, params: Record<string, string | number>) =>
  request<T>("records?" + Object.entries(params).map(([k, v]) => k + "=" + encodeURIComponent(String(v))).join("&"), "GET", undefined, token);
export const command = <T,>(token: string, body: { revision: number; action: string; input: Record<string, unknown> }) =>
  request<T>("records", "POST", body, token);
export const familyFeed = (token: string) =>
  query<{ items: FamilyFeedItem[] }>(token, { kind: "family-feed", limit: 20 });
export const getAccounts = (token: string) =>
  request<{ accounts: SchoolAccount[]; currentUserId: string }>("accounts", "GET", undefined, token);
export const resetPassword = (token: string, userId: string, password?: string) =>
  request<{ password: string }>("accounts", "PATCH", { userId, action: "reset-password", password: password || "" }, token);
export const changeName = (token: string, name: string) =>
  request<{ name: string }>("profile", "PUT", { name }, token);
export const changePassword = (token: string, currentPassword: string, newPassword: string) =>
  request<{ ok: true }>("password", "POST", { currentPassword, newPassword }, token);
export const getStudentReport = (token: string, id: string) =>
  request<import("../types/student-report").StudentReport>(`records?kind=student-report&id=${encodeURIComponent(id)}`, "GET", undefined, token);
export const registerPushDevice = (token: string, device: string, platform: string) =>
  request<{ registered: boolean }>("push-device", "POST", { token: device, platform }, token);
export const forgetPushDevice = (token: string, device: string) =>
  request<{ removed: number }>("push-device", "DELETE", { token: device }, token);
export type ReportCommand = { revision: number; action: "report.save"; input: Record<string, unknown> };
export const saveStudentReport = (token: string, command: ReportCommand) =>
  request<{ revision: number; id: string }>("records", "POST", command, token);

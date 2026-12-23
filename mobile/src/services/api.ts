import { Account, SchoolData } from "../types/school";

const origin = (process.env.EXPO_PUBLIC_SCHOOL_API_URL || "https://tauheed-school.vercel.app").replace(/\/$/, "");
export type Session = { accessToken: string; refreshToken: string; expiresIn: number };
export type Login = { session: Session; account: Account };
export type Snapshot = { data: SchoolData; revision: number };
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
export const login = (email: string, password: string) =>
  request<Login>("mobile-session", "POST", { email, password });
export const refresh = (refreshToken: string) =>
  request<Login>("mobile-session", "POST", { refreshToken });
export const getData = (token: string) => request<Snapshot>("data", "GET", undefined, token);
export const putData = (token: string, snapshot: Snapshot) =>
  request<Snapshot>("data", "POST", snapshot, token);
export const getStudentReport = (token: string, id: string) =>
  request<import("../types/student-report").StudentReport>(`records?kind=student-report&id=${encodeURIComponent(id)}`, "GET", undefined, token);
export const registerPushDevice = (token: string, device: string, platform: string) =>
  request<{ registered: boolean }>("push-device", "POST", { token: device, platform }, token);
export const forgetPushDevice = (token: string, device: string) =>
  request<{ removed: number }>("push-device", "DELETE", { token: device }, token);
export type ReportCommand = { revision: number; action: "report.save"; input: Record<string, unknown> };
export const saveStudentReport = (token: string, command: ReportCommand) =>
  request<{ revision: number; id: string }>("records", "POST", command, token);

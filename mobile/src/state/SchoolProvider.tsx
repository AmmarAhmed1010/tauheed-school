import * as SecureStore from "expo-secure-store";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as api from "../services/api";
import { accountNameFromToken } from "../services/account-name";
import { devicePushToken } from "../services/push";
import { Account, SchoolData } from "../types/school";

type SchoolState = {
  ready: boolean; busy: boolean; account: Account | null;
  snapshot: api.Snapshot | null; error: string;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
  save: (data: SchoolData, loginPasswords?: Record<string, string>) => Promise<boolean>;
  // Logins made by the last save, for the admin to pass on; cleared when read.
  logins: api.LoginNotice[];
  clearLogins: () => void;
  withToken: <T,>(action: (token: string) => Promise<T>) => Promise<T>;
  renamed: (name: string) => void;
  getReport: (id: string) => Promise<import("../types/student-report").StudentReport>;
  saveReport: (command: api.ReportCommand) => Promise<void>;
};
const Context = createContext<SchoolState | null>(null);
const refreshKey = "tauheed.refresh";
const syncInterval = 15000;
export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [snapshot, setSnapshot] = useState<api.Snapshot | null>(null);
  const [error, setError] = useState("");
  const [logins, setLogins] = useState<api.LoginNotice[]>([]);
  const session = useRef<api.Session | null>(null);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const polling = useRef(false);
  const pushDevice = useRef<string | null>(null);
  const refreshing = useRef<{ session: api.Session; promise: Promise<api.Session> } | null>(null);
  function message(e: unknown) { setError(e instanceof Error ? e.message : "Something went wrong."); }
  const remember = useCallback(async (result: api.Login, expected?: api.Session) => {
    if (expected && session.current !== expected) throw new Error("Please sign in again.");
    session.current = result.session;
    try { await SecureStore.setItemAsync(refreshKey, result.session.refreshToken); }
    catch (e) {
      if (session.current === result.session) session.current = null;
      throw e;
    }
    if (session.current !== result.session) throw new Error("Please sign in again.");
  }, []);
  const authenticated = useCallback(async <T,>(action: (token: string) => Promise<T>): Promise<T> => {
    const current = session.current;
    if (!current) throw new Error("Please sign in again.");
    try { return await action(current.accessToken); }
    catch (e) {
      if (!(e instanceof api.ApiError) || e.status !== 401) throw e;
      if (session.current !== current) {
        if (!session.current) throw new Error("Please sign in again.");
        return action(session.current.accessToken);
      }
      if (refreshing.current?.session !== current) {
        const promise = (async () => {
          const result = await api.refresh(current.refreshToken);
          if (session.current !== current) throw new Error("Please sign in again.");
          await remember(result, current);
          return result.session;
        })();
        refreshing.current = { session: current, promise };
      }
      const pending = refreshing.current;
      try { return await action((await pending.promise).accessToken); }
      finally { if (refreshing.current === pending) refreshing.current = null; }
    }
  }, [remember]);
  async function accept(result: api.Login) {
    await remember(result);
    const data = await authenticated(api.getData);
    setSnapshot(data); setAccount({ ...result.account,
      name: result.account.name || accountNameFromToken(result.session.accessToken) });
    void registerDevice();
  }
  // Registering a device must never hold up or fail a sign-in: without a token
  // the app simply works without notifications.
  async function registerDevice() {
    try {
      const device = await devicePushToken();
      if (!device) return;
      pushDevice.current = device.token;
      await authenticated(token => api.registerPushDevice(token, device.token, device.platform));
    } catch { /* The next sign-in tries again. */ }
  }
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const token = await SecureStore.getItemAsync(refreshKey);
        if (token) {
          const result = await api.refresh(token);
          if (active) await accept(result);
        }
      } catch (e) {
        if (e instanceof api.ApiError && e.status === 401) await SecureStore.deleteItemAsync(refreshKey).catch(() => {});
      } finally { if (active) setReady(true); }
    })();
    return () => { active = false; };
    // Restore once when the provider mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!account) return;
    const isParent = account.role === "Parent";
    let active = true;
    let appState = AppState.currentState;
    async function sync() {
      if (!active || (appState && appState !== "active") || inFlight.current || polling.current || !session.current) return;
      const started = generation.current;
      polling.current = true;
      try {
        const result = await authenticated(api.getData);
        if (active && !inFlight.current && generation.current === started) {
          setSnapshot(previous => previous?.revision === result.revision &&
            JSON.stringify(previous.data.students.map(s => s.id)) === JSON.stringify(result.data.students.map(s => s.id))
            ? previous : result);
          if (isParent) {
            const ids = result.data.students.map(s => s.id);
            setAccount(previous => previous?.role === "Parent" &&
              JSON.stringify(previous.student_ids || []) !== JSON.stringify(ids)
              ? { ...previous, student_ids: ids } : previous);
          }
        }
      } catch { /* Keep the last confirmed records and retry when connected. */ }
      finally { polling.current = false; }
    }
    const timer = setInterval(() => { void sync(); }, syncInterval);
    const listener = AppState.addEventListener("change", state => {
      appState = state;
      if (state === "active") void sync();
    });
    return () => { active = false; clearInterval(timer); listener.remove(); };
  }, [account, authenticated]);
  async function run(action: () => Promise<void>) {
    if (inFlight.current) return false;
    inFlight.current = true; generation.current++; setBusy(true); setError("");
    try { await action(); return true; }
    catch (e) { message(e); return false; }
    finally { inFlight.current = false; setBusy(false); }
  }
  const signIn = (email: string, password: string) => run(async () => {
    await accept(await api.login(email.trim(), password));
  });
  async function signOut() {
    if (inFlight.current) return;
    // Give the token up first, while the session is still usable, so a shared
    // device stops notifying whoever used it last.
    const device = pushDevice.current;
    if (device) await authenticated(token => api.forgetPushDevice(token, device)).catch(() => {});
    pushDevice.current = null;
    generation.current++;
    session.current = null; setAccount(null); setSnapshot(null); setError("");
    await SecureStore.deleteItemAsync(refreshKey).catch(() => {});
  }
  async function reload() {
    await run(async () => setSnapshot(await authenticated(api.getData)));
  }
  async function save(data: SchoolData, loginPasswords?: Record<string, string>) {
    if (!account || !snapshot) return false;
    return run(async () => {
      const { logins: made, ...result } = await authenticated(token => api.putData(token, { data, revision: snapshot.revision, loginPasswords }));
      setSnapshot(result);
      setLogins(made || []);
    });
  }
  const getReport = useCallback((id: string) => authenticated(token => api.getStudentReport(token, id)), [authenticated]);
  const saveReport = useCallback(async (command: api.ReportCommand) => {
    await authenticated(token => api.saveStudentReport(token, command));
    const started = ++generation.current;
    // Refresh the workspace revision for subsequent snapshot edits.
    try {
      const data = await authenticated(api.getData);
      if (generation.current === started && !inFlight.current) setSnapshot(data);
    } catch { /* The regular refresh will retry when connected. */ }
  }, [authenticated]);
  return <Context.Provider value={{ ready, busy, account, snapshot, error, signIn, signOut, reload, save, getReport, saveReport,
    logins, clearLogins: () => setLogins([]), withToken: authenticated,
    renamed: (name: string) => setAccount(previous => previous ? { ...previous, name } : previous) }}>
    {children}
  </Context.Provider>;
}
export function useSchool() {
  const value = useContext(Context);
  if (!value) throw new Error("SchoolProvider is required.");
  return value;
}

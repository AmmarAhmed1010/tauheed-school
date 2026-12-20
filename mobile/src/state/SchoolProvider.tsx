import * as SecureStore from "expo-secure-store";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import * as api from "../services/api";
import { demoAccount } from "../data/demo";
import { loadDemo, saveDemo } from "../data/demo-store";
import { Account, Role, SchoolData } from "../types/school";

type SchoolState = {
  ready: boolean; busy: boolean; account: Account | null; demo: boolean;
  snapshot: api.Snapshot | null; error: string;
  signIn: (email: string, password: string) => Promise<boolean>;
  enterDemo: (role: Role) => Promise<boolean>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
  save: (data: SchoolData) => Promise<boolean>;
};
const Context = createContext<SchoolState | null>(null);
const refreshKey = "tauheed.refresh";
export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [demo, setDemo] = useState(false);
  const [snapshot, setSnapshot] = useState<api.Snapshot | null>(null);
  const [error, setError] = useState("");
  const session = useRef<api.Session | null>(null);
  const inFlight = useRef(false);
  function message(e: unknown) { setError(e instanceof Error ? e.message : "Something went wrong."); }
  async function remember(result: api.Login) {
    await SecureStore.setItemAsync(refreshKey, result.session.refreshToken);
    session.current = result.session;
  }
  async function authenticated<T>(action: (token: string) => Promise<T>): Promise<T> {
    if (!session.current) throw new Error("Please sign in again.");
    try { return await action(session.current.accessToken); }
    catch (e) {
      if (!(e instanceof api.ApiError) || e.status !== 401) throw e;
      const result = await api.refresh(session.current.refreshToken);
      await remember(result);
      return action(result.session.accessToken);
    }
  }
  async function accept(result: api.Login) {
    await remember(result);
    const data = await authenticated(api.getData);
    setSnapshot(data); setAccount(result.account); setDemo(false);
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
  async function run(action: () => Promise<void>) {
    if (inFlight.current) return false;
    inFlight.current = true; setBusy(true); setError("");
    try { await action(); return true; }
    catch (e) { message(e); return false; }
    finally { inFlight.current = false; setBusy(false); }
  }
  const signIn = (email: string, password: string) => run(async () => {
    await accept(await api.login(email.trim(), password));
  });
  const enterDemo = (role: Role) => run(async () => {
    const data = await loadDemo(role);
    session.current = null; setAccount(demoAccount(role)); setDemo(true); setSnapshot({ data, revision: 0 });
  });
  async function signOut() {
    if (inFlight.current) return;
    session.current = null; setAccount(null); setSnapshot(null); setDemo(false); setError("");
    await SecureStore.deleteItemAsync(refreshKey).catch(() => {});
  }
  async function reload() {
    if (demo) return;
    await run(async () => setSnapshot(await authenticated(api.getData)));
  }
  async function save(data: SchoolData) {
    if (!account || !snapshot) return false;
    return run(async () => {
      if (demo) {
        await saveDemo(account.role, data);
        setSnapshot({ data, revision: snapshot.revision + 1 });
      } else {
        const result = await authenticated(token => api.putData(token, { data, revision: snapshot.revision }));
        setSnapshot(result);
      }
    });
  }
  return <Context.Provider value={{ ready, busy, account, demo, snapshot, error, signIn, enterDemo, signOut, reload, save }}>
    {children}
  </Context.Provider>;
}
export function useSchool() {
  const value = useContext(Context);
  if (!value) throw new Error("SchoolProvider is required.");
  return value;
}

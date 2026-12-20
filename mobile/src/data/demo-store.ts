import * as SQLite from "expo-sqlite";
import { Role, SchoolData } from "../types/school";
import { makeDemo } from "./demo";

let database: Promise<SQLite.SQLiteDatabase> | undefined;
function open() {
  if (!database) database = (async () => {
    const db = await SQLite.openDatabaseAsync("tauheed-demo.db");
    await db.execAsync("CREATE TABLE IF NOT EXISTS demo (role TEXT PRIMARY KEY, data TEXT NOT NULL)");
    return db;
  })().catch(error => { database = undefined; throw error; });
  return database;
}
export async function loadDemo(role: Role): Promise<SchoolData> {
  const db = await open();
  const row = await db.getFirstAsync<{ data: string }>("SELECT data FROM demo WHERE role = ?", role);
  return row ? JSON.parse(row.data) as SchoolData : makeDemo(role);
}
export async function saveDemo(role: Role, data: SchoolData) {
  const db = await open();
  await db.runAsync("INSERT OR REPLACE INTO demo (role, data) VALUES (?, ?)", role, JSON.stringify(data));
}

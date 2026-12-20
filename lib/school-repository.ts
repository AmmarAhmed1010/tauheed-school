import "server-only";
import { database } from "./supabase-server";
import type { SchoolData } from "./academic";

export type Workspace = { revision: number; data: SchoolData };
export function readWorkspace(id: "main" | "role-demo") {
  return database("rpc/school_read_workspace", {
    method: "POST", body: JSON.stringify({ p_school: id })
  }) as Promise<Workspace | null>;
}
export function commitWorkspace(id: "main" | "role-demo", revision: number, data: SchoolData, actor: string) {
  return database("rpc/school_commit_workspace", {
    method: "POST", body: JSON.stringify({ p_school: id, p_revision: revision, p_data: data, p_actor: actor })
  }) as Promise<Workspace | { conflict: true }>;
}
export function setParentChildren(userId: string, studentIds: string[]) {
  return database("rpc/school_set_parent_children", {
    method: "POST", body: JSON.stringify({ p_user: userId, p_students: studentIds })
  });
}

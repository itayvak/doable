import "server-only";
import type { MaterialSymbol } from "anvilui";
import { cache } from "react";
import { cookies } from "next/headers";
import type { PoolClient } from "pg";
import { isHttps, requireUser } from "./auth";
import { query, transaction } from "./db";
import { MATERIAL_SYMBOLS } from "./material-symbols";
import {
  DEFAULT_WORKSPACE_ICON,
  NAME_MAX_LENGTH,
  WORKSPACE_COOKIE,
  type Workspace,
  type WorkspaceInput,
} from "./types";
import { isUuid } from "./users";

// A user's tasks, properties and views each belong to one of their
// workspaces. Which workspace a browser shows is kept in WORKSPACE_COOKIE, but
// that only decides what's rendered: actions on a task, property or view check
// that its own workspace is the caller's, and those that create something (or
// reorder) are told the workspace, so a tab left open on another workspace
// can't write into the wrong one.

const ICONS = new Set<string>(MATERIAL_SYMBOLS);

const WORKSPACE_COLUMNS = `id, name, icon, rtl_tasks AS "rtlTasks"`;

/** The workspace new users start with. */
const FIRST_WORKSPACE = { name: "Personal", icon: "home" as MaterialSymbol };

async function listWorkspaces(userId: string) {
  const { rows } = await query<Workspace>(
    `SELECT ${WORKSPACE_COLUMNS} FROM workspaces WHERE user_id = $1 ORDER BY position, created_at`,
    [userId],
  );
  return rows;
}

/** The user's workspaces, in order. A user with none (new ones) gets one. */
async function userWorkspaces(userId: string): Promise<Workspace[]> {
  const workspaces = await listWorkspaces(userId);
  if (workspaces.length) return workspaces;
  await transaction(async (client) => {
    // Serialised per user, so two requests at once don't both make one.
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    await client.query(
      `INSERT INTO workspaces (user_id, name, icon, position)
       SELECT $1, $2, $3, 0 WHERE NOT EXISTS (SELECT 1 FROM workspaces WHERE user_id = $1)`,
      [userId, FIRST_WORKSPACE.name, FIRST_WORKSPACE.icon],
    );
  });
  return listWorkspaces(userId);
}

/**
 * The logged-in user, their workspaces, and the one this browser shows: the
 * cookie's, or their first if it names none of theirs. Sends everyone else to
 * login. Reads the database once per request.
 */
export const requireWorkspace = cache(async () => {
  const user = await requireUser();
  const workspaces = await userWorkspaces(user.id);
  const id = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const workspace = workspaces.find((w) => w.id === id) ?? workspaces[0];
  return { user, workspace, workspaces };
});

/**
 * Locks one of the user's workspaces for the rest of the transaction, so
 * creates in it are serialised (their count and next position stay right).
 * False if it isn't theirs.
 */
export async function lockWorkspace(client: PoolClient, userId: string, workspaceId: unknown) {
  if (typeof workspaceId !== "string" || !isUuid(workspaceId)) return false;
  const { rowCount } = await client.query(
    "SELECT 1 FROM workspaces WHERE id = $1 AND user_id = $2 FOR UPDATE",
    [workspaceId, userId],
  );
  return rowCount === 1;
}

/** Whether a workspace is the user's. */
export async function ownsWorkspace(userId: string, workspaceId: unknown) {
  if (typeof workspaceId !== "string" || !isUuid(workspaceId)) return false;
  const { rowCount } = await query("SELECT 1 FROM workspaces WHERE id = $1 AND user_id = $2", [
    workspaceId,
    userId,
  ]);
  return rowCount === 1;
}

/** Makes this browser show a workspace. Call from a server action. */
export async function setWorkspaceCookie(workspaceId: string) {
  (await cookies()).set(WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isHttps(),
    path: "/",
    maxAge: 400 * 24 * 60 * 60,
  });
}

/** Checks and tidies what the workspace dialog sent. Errors are keyed by field. */
export function validateWorkspaceInput(
  raw: unknown,
): { ok: true; input: WorkspaceInput } | { ok: false; errors: Record<string, string> } {
  const value = raw as Partial<WorkspaceInput> | null;
  const errors: Record<string, string> = {};
  const name = typeof value?.name === "string" ? value.name.trim() : "";
  if (!name) errors.name = "Enter a name.";
  else if (name.length > NAME_MAX_LENGTH) errors.name = `Use at most ${NAME_MAX_LENGTH} characters.`;
  const icon = (value?.icon ?? DEFAULT_WORKSPACE_ICON) as MaterialSymbol;
  if (typeof icon !== "string" || !ICONS.has(icon)) errors.icon = "Choose an icon.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, input: { name, icon } };
}

"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation, query, transaction } from "@/lib/db";
import { MAX_WORKSPACES, WORKSPACE_COOKIE, type ActionResult } from "@/lib/types";
import { isUuid } from "@/lib/users";
import { ownsWorkspace, setWorkspaceCookie, validateWorkspaceInput } from "@/lib/workspaces";

// Every action checks the session and only touches the caller's own workspaces.
// Those that change which workspace is shown go to All Tasks, since the page
// the browser was on (a view) belongs to the old one.

const SIGNED_OUT: ActionResult = { ok: false, message: "Your session ended. Log in again." };
const NOT_FOUND: ActionResult = { ok: false, message: "That workspace doesn't exist anymore." };

/** Turns a duplicate name into a field error. Rethrows anything else. */
function duplicateName(error: unknown): ActionResult {
  if (isUniqueViolation(error, "workspaces_name_key")) {
    return { ok: false, errors: { name: "You have another workspace with this name." } };
  }
  throw error;
}

/** Creates an empty workspace and switches to it. */
export async function createWorkspace(raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const result = validateWorkspaceInput(raw);
  if (!result.ok) return result;
  const { name, icon } = result.input;

  let outcome: { ok: true; id: string } | ActionResult;
  try {
    outcome = await transaction(async (client) => {
      // Serialise creates per user, so the count and the next position are right.
      await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [me.id]);
      const { rows } = await client.query<{ count: number; next: number }>(
        `SELECT count(*)::int AS count, COALESCE(max(position) + 1, 0) AS next
           FROM workspaces WHERE user_id = $1`,
        [me.id],
      );
      if (rows[0].count >= MAX_WORKSPACES) {
        return { ok: false, message: `You can have at most ${MAX_WORKSPACES} workspaces.` };
      }
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO workspaces (user_id, name, icon, position)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [me.id, name, icon, rows[0].next],
      );
      return { ok: true, id: inserted.rows[0].id };
    });
  } catch (error) {
    return duplicateName(error);
  }
  if (!outcome.ok || !("id" in outcome)) return outcome;

  await setWorkspaceCookie(outcome.id);
  redirect("/");
}

/** Makes this browser show another of the user's workspaces. */
export async function switchWorkspace(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!(await ownsWorkspace(me.id, id))) return NOT_FOUND;

  await setWorkspaceCookie(id);
  redirect("/");
}

/** Renames a workspace, or changes its icon. */
export async function updateWorkspace(id: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const result = validateWorkspaceInput(raw);
  if (!result.ok) return result;

  try {
    const { rowCount } = await query(
      "UPDATE workspaces SET name = $3, icon = $4 WHERE id = $1 AND user_id = $2",
      [id, me.id, result.input.name, result.input.icon],
    );
    if (!rowCount) return NOT_FOUND;
  } catch (error) {
    return duplicateName(error);
  }
  refresh();
  return { ok: true };
}

/** Sets whether a workspace's tasks are shown right to left. */
export async function setWorkspaceRtl(id: string, rtl: boolean): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id) || typeof rtl !== "boolean") return NOT_FOUND;

  const { rowCount } = await query(
    "UPDATE workspaces SET rtl_tasks = $3 WHERE id = $1 AND user_id = $2",
    [id, me.id, rtl],
  );
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/**
 * Deletes a workspace and everything in it: its tasks, properties and views.
 * The user's last workspace can't be deleted. If this browser was showing it,
 * it shows their first one instead.
 */
export async function deleteWorkspace(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const outcome = await transaction(async (client): Promise<ActionResult> => {
    // Serialised per user, so two deletes at once can't remove the last two.
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [me.id]);
    const { rows } = await client.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM workspaces WHERE user_id = $1",
      [me.id],
    );
    if (rows[0].count <= 1) return { ok: false, message: "You can't delete your only workspace." };
    // Its tasks, properties and views go with it (ON DELETE CASCADE).
    const { rowCount } = await client.query("DELETE FROM workspaces WHERE id = $1 AND user_id = $2", [
      id,
      me.id,
    ]);
    return rowCount ? { ok: true } : NOT_FOUND;
  });
  if (!outcome.ok) return outcome;

  const store = await cookies();
  if (store.get(WORKSPACE_COOKIE)?.value === id) store.delete(WORKSPACE_COOKIE);
  redirect("/");
}

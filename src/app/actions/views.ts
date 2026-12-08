"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { query, transaction } from "@/lib/db";
import { MAX_VIEWS, type ActionResult } from "@/lib/types";
import { isUuid } from "@/lib/users";
import { validateViewInput, validateViewSettings } from "@/lib/views";
import { lockWorkspace } from "@/lib/workspaces";

// Every action checks the session and only touches views in the caller's own workspaces.

const SIGNED_OUT = { ok: false, message: "Your session ended. Log in again." } as const;
const NOT_FOUND = { ok: false, message: "That view doesn't exist anymore." } as const;
const NO_WORKSPACE = { ok: false, message: "That workspace doesn't exist anymore." } as const;

/**
 * Creates a view in one of the user's workspaces, with a name, icon and layout,
 * at the end of the list. It starts with no filters or sort.
 */
export async function createView(
  workspaceId: string,
  raw: unknown,
): Promise<{ ok: true; id: string } | Exclude<ActionResult, { ok: true }>> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const result = validateViewInput(raw);
  if (!result.ok) return result;
  const { name, icon, layout, showCount } = result.input;

  const outcome = await transaction(async (client) => {
    // Serialise creates per workspace, so the count and the next position are right.
    if (!(await lockWorkspace(client, me.id, workspaceId))) return NO_WORKSPACE;
    const { rows } = await client.query<{ count: number; next: number }>(
      `SELECT count(*)::int AS count, COALESCE(max(position) + 1, 0) AS next
         FROM task_views WHERE workspace_id = $1`,
      [workspaceId],
    );
    if (rows[0].count >= MAX_VIEWS) {
      return { ok: false, message: `A workspace can have at most ${MAX_VIEWS} views.` } as const;
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO task_views (workspace_id, name, icon, layout, show_count, position)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [workspaceId, name, icon, layout, showCount, rows[0].next],
    );
    return { ok: true, id: inserted.rows[0].id } as const;
  });
  if (!outcome.ok) return outcome;

  refresh();
  return outcome;
}

/** Renames a view, or changes its icon, layout or whether the sidebar counts its tasks. */
export async function updateView(id: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const result = validateViewInput(raw);
  if (!result.ok) return result;

  const { rowCount } = await query(
    `UPDATE task_views SET name = $3, icon = $4, layout = $5, show_count = $6
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)`,
    [id, me.id, result.input.name, result.input.icon, result.input.layout, result.input.showCount],
  );
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/** Saves a view's filters, sort, grouping and "Show completed tasks". */
export async function saveViewSettings(id: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const settings = validateViewSettings(raw);
  if (!settings) return { ok: false, message: "Couldn't save the view's settings." };

  // Grouping only by the view's workspace's properties: any other id (or one
  // just deleted) saves as none.
  const { rowCount } = await query(
    `UPDATE task_views v
        SET filters = $3::jsonb, sorts = $4::jsonb, show_completed = $5,
            group_by = (SELECT p.id FROM task_properties p
                         WHERE p.id = $6 AND p.workspace_id = v.workspace_id),
            unset_group = $7, show_empty_groups = $8, empty_group_exceptions = $9::jsonb
      WHERE v.id = $1 AND v.workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)`,
    [
      id,
      me.id,
      JSON.stringify(settings.filters),
      JSON.stringify(settings.sorts),
      settings.showCompleted,
      settings.groupBy,
      settings.unsetGroup,
      settings.showEmptyGroups,
      JSON.stringify(settings.emptyGroupExceptions),
    ],
  );
  if (!rowCount) return NOT_FOUND;
  // So a page restored later (back / forward) gets the saved settings, not the old ones.
  refresh();
  return { ok: true };
}

/** Deletes a view. Its tasks stay: a view only shows them. */
export async function deleteView(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query(
    `DELETE FROM task_views
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)`,
    [id, me.id],
  );
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/** Puts a workspace's views in the order of `ids`, which must list each of them once. */
export async function reorderViews(workspaceId: string, ids: string[]): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    return { ok: false, message: "Invalid order." };
  }

  const matched = await transaction(async (client) => {
    if (!(await lockWorkspace(client, me.id, workspaceId))) return false;
    const { rows } = await client.query<{ id: string }>(
      "SELECT id FROM task_views WHERE workspace_id = $1 FOR UPDATE",
      [workspaceId],
    );
    const existing = new Set(rows.map((row) => row.id));
    if (ids.length !== rows.length || new Set(ids).size !== ids.length || !ids.every((id) => existing.has(id))) {
      return false;
    }
    await client.query(
      `UPDATE task_views v SET position = o.position - 1
         FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, position)
        WHERE v.id = o.id`,
      [ids],
    );
    return true;
  });

  // Refresh either way: on a mismatch the page is out of date.
  refresh();
  return matched ? { ok: true } : { ok: false, message: "Your views changed. Try again." };
}

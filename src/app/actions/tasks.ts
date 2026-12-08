"use server";

import { refresh } from "next/cache";
import type { PoolClient } from "pg";
import { getCurrentUser } from "@/lib/auth";
import { query, transaction } from "@/lib/db";
import { listProperties, validateValue } from "@/lib/properties";
import {
  TITLE_MAX_LENGTH,
  type ActionResult,
  type ChecklistItem,
  type PropertyValue,
  type TaskInput,
} from "@/lib/types";
import { isUuid } from "@/lib/users";
import { ownsWorkspace } from "@/lib/workspaces";

const SIGNED_OUT: ActionResult = { ok: false, message: "Your session ended. Log in again." };
const NOT_FOUND: ActionResult = { ok: false, message: "That task doesn't exist anymore." };
const NO_WORKSPACE: ActionResult = { ok: false, message: "That workspace doesn't exist anymore." };

/** Which task_values column holds each scalar type. */
const VALUE_COLUMNS = {
  text: "text_value",
  long_text: "text_value",
  number: "number_value",
  boolean: "boolean_value",
  date: "date_value",
  datetime: "datetime_value",
} as const;

type Value = { propertyId: string; type: string; value: PropertyValue };

/**
 * Checks a task's title and values against its workspace's properties,
 * including that required ones have a value. Errors are keyed `title` or `prop:<id>`.
 */
async function validateTask(
  workspaceId: string,
  raw: unknown,
): Promise<{ ok: true; title: string; values: Value[] } | Exclude<ActionResult, { ok: true }>> {
  const input = raw as Partial<TaskInput> | null;
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const errors: Record<string, string> = {};
  if (!title) errors.title = "Enter a title.";
  else if (title.length > TITLE_MAX_LENGTH) errors.title = `Use at most ${TITLE_MAX_LENGTH} characters.`;

  const rawValues =
    input?.values && typeof input.values === "object" ? Object.entries(input.values) : [];
  const properties = new Map((await listProperties(workspaceId)).map((p) => [p.id, p]));
  const values: Value[] = [];
  for (const [propertyId, rawValue] of rawValues) {
    const property = properties.get(propertyId);
    if (!property) {
      return { ok: false, message: "One of the properties was changed or removed. Try again." };
    }
    const result = validateValue(property, rawValue);
    if ("error" in result) errors[`prop:${propertyId}`] = result.error;
    else if (result.value !== null) {
      values.push({ propertyId, type: property.type, value: result.value });
    }
  }
  for (const property of properties.values()) {
    const key = `prop:${property.id}`;
    if (property.required && !errors[key] && !values.some((v) => v.propertyId === property.id)) {
      errors[key] = `${property.name} is required.`;
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, title, values };
}

/** Stores a task's values. The task must have none yet. */
async function insertValues(client: PoolClient, taskId: string, values: Value[]) {
  for (const { propertyId, type, value } of values) {
    if (type === "select" || type === "multi_select") {
      await client.query(
        `INSERT INTO task_option_values (task_id, property_id, option_id)
         SELECT $1, $2, unnest($3::uuid[])`,
        [taskId, propertyId, Array.isArray(value) ? value : [value]],
      );
    } else if (type === "checklist") {
      const items = value as ChecklistItem[];
      await client.query(
        `INSERT INTO task_checklist_items (task_id, property_id, text, done, position)
         SELECT $1, $2, i.text, i.done, i.position - 1
           FROM unnest($3::text[], $4::boolean[]) WITH ORDINALITY AS i(text, done, position)`,
        [taskId, propertyId, items.map((item) => item.text), items.map((item) => item.done)],
      );
    } else {
      const column = VALUE_COLUMNS[type as keyof typeof VALUE_COLUMNS];
      await client.query(
        `INSERT INTO task_values (task_id, property_id, ${column}) VALUES ($1, $2, $3)`,
        [taskId, propertyId, value],
      );
    }
  }
}

/** The workspace of one of the user's tasks that isn't deleted, or null. */
async function taskWorkspace(userId: string, id: string) {
  const { rows } = await query<{ workspace_id: string }>(
    `SELECT t.workspace_id FROM tasks t JOIN workspaces w ON w.id = t.workspace_id
      WHERE t.id = $1 AND w.user_id = $2 AND t.deleted_at IS NULL`,
    [id, userId],
  );
  return rows[0]?.workspace_id ?? null;
}

/** Creates a task in one of the user's workspaces, with values for any of its properties. */
export async function createTask(workspaceId: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!(await ownsWorkspace(me.id, workspaceId))) return NO_WORKSPACE;

  const result = await validateTask(workspaceId, raw);
  if (!result.ok) return result;

  await transaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      "INSERT INTO tasks (workspace_id, title) VALUES ($1, $2) RETURNING id",
      [workspaceId, result.title],
    );
    await insertValues(client, rows[0].id, result.values);
  });

  refresh();
  return { ok: true };
}

/** Saves a task's title and values. Properties left out of `values` are cleared. */
export async function updateTask(id: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;
  const workspaceId = await taskWorkspace(me.id, id);
  if (!workspaceId) return NOT_FOUND;

  const result = await validateTask(workspaceId, raw);
  if (!result.ok) return result;

  const found = await transaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE tasks SET title = $3, updated_at = now()
        WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL`,
      [id, workspaceId, result.title],
    );
    if (!rowCount) return false;
    await client.query("DELETE FROM task_values WHERE task_id = $1", [id]);
    await client.query("DELETE FROM task_option_values WHERE task_id = $1", [id]);
    await client.query("DELETE FROM task_checklist_items WHERE task_id = $1", [id]);
    await insertValues(client, id, result.values);
    return true;
  });
  if (!found) return NOT_FOUND;

  refresh();
  return { ok: true };
}

/**
 * Sets one property of a task, leaving the rest as they are. `null` clears
 * it, unless the property is required. Used when a task is dragged to
 * another group.
 */
export async function setTaskValue(id: string, propertyId: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;
  const workspaceId = await taskWorkspace(me.id, id);
  if (!workspaceId) return NOT_FOUND;

  const property = (await listProperties(workspaceId)).find((p) => p.id === propertyId);
  if (!property) return { ok: false, message: "That property doesn't exist anymore." };
  const result = validateValue(property, raw);
  if ("error" in result) return { ok: false, message: result.error };
  if (property.required && result.value === null) {
    return { ok: false, message: `${property.name} is required.` };
  }

  const found = await transaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE tasks SET updated_at = now()
        WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL`,
      [id, workspaceId],
    );
    if (!rowCount) return false;
    await client.query("DELETE FROM task_values WHERE task_id = $1 AND property_id = $2", [id, propertyId]);
    await client.query("DELETE FROM task_option_values WHERE task_id = $1 AND property_id = $2", [
      id,
      propertyId,
    ]);
    await client.query("DELETE FROM task_checklist_items WHERE task_id = $1 AND property_id = $2", [
      id,
      propertyId,
    ]);
    if (result.value !== null) {
      await insertValues(client, id, [{ propertyId, type: property.type, value: result.value }]);
    }
    return true;
  });
  if (!found) return NOT_FOUND;

  refresh();
  return { ok: true };
}

/** Marks one of the user's tasks done or not done. */
export async function setTaskDone(id: string, done: boolean): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query(
    `UPDATE tasks
        SET completed_at = CASE WHEN $3::boolean THEN COALESCE(completed_at, now()) END,
            updated_at = now()
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)
        AND deleted_at IS NULL`,
    [id, me.id, done],
  );
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/** How long a deleted task can be brought back before it's gone for good. */
const UNDO_HOURS = 24;

/**
 * Deletes one of the user's tasks. It's only hidden at first, so `restoreTask`
 * can undo it; tasks deleted more than UNDO_HOURS ago are removed for good.
 */
export async function deleteTask(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query(
    `UPDATE tasks SET deleted_at = now()
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)
        AND deleted_at IS NULL`,
    [id, me.id],
  );
  if (!rowCount) return NOT_FOUND;
  // Opportunistic cleanup, like expired sessions. Values go with them (ON DELETE CASCADE).
  await query(
    `DELETE FROM tasks
      WHERE workspace_id IN (SELECT id FROM workspaces WHERE user_id = $1)
        AND deleted_at < now() - make_interval(hours => $2::int)`,
    [me.id, UNDO_HOURS],
  );
  refresh();
  return { ok: true };
}

/** Undoes `deleteTask`, while the task hasn't been removed for good. */
export async function restoreTask(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query(
    `UPDATE tasks SET deleted_at = NULL
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)
        AND deleted_at IS NOT NULL`,
    [id, me.id],
  );
  if (!rowCount) return { ok: false, message: "That task can't be brought back anymore." };
  refresh();
  return { ok: true };
}

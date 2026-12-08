"use server";

import { refresh } from "next/cache";
import type { PoolClient } from "pg";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation, query, transaction } from "@/lib/db";
import { validatePropertyInput } from "@/lib/properties";
import {
  isSelectType,
  MAX_PROPERTIES,
  optionIds,
  switchableTypes,
  type ActionResult,
  type DefaultValue,
  type PropertyType,
  type PropertyValue,
} from "@/lib/types";
import { isUuid } from "@/lib/users";
import { lockWorkspace } from "@/lib/workspaces";

// Every action checks the session and only touches properties in the caller's
// own workspaces.

const SIGNED_OUT: ActionResult = { ok: false, message: "Your session ended. Log in again." };
const NOT_FOUND: ActionResult = { ok: false, message: "That property doesn't exist anymore." };
const NO_WORKSPACE: ActionResult = { ok: false, message: "That workspace doesn't exist anymore." };

/**
 * Creates a property in one of the user's workspaces, or updates one when `id`
 * is given (in whichever workspace it's in). Takes the whole option list.
 */
export async function saveProperty(workspaceId: string, raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const result = validatePropertyInput(raw);
  if (!result.ok) return result;
  const {
    id,
    name,
    type,
    icon,
    required,
    showInList,
    options,
    min,
    max,
    prefix,
    relativeDates,
    defaultValue,
  } = result.input;

  try {
    const outcome = await transaction(async (client): Promise<ActionResult | null> => {
      let propertyId: string;

      if (!id) {
        // Serialise creates per workspace, so the count and the next position are right.
        if (!(await lockWorkspace(client, me.id, workspaceId))) return NO_WORKSPACE;
        const { rows } = await client.query<{ count: number; next: number }>(
          `SELECT count(*)::int AS count, COALESCE(max(position) + 1, 0) AS next
             FROM task_properties WHERE workspace_id = $1`,
          [workspaceId],
        );
        if (rows[0].count >= MAX_PROPERTIES) {
          return { ok: false, message: `A workspace can have at most ${MAX_PROPERTIES} properties.` };
        }
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO task_properties
             (workspace_id, name, type, icon, required, show_in_list, min_value, max_value, prefix,
              relative_dates, position)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [workspaceId, name, type, icon, required, showInList, min, max, prefix, relativeDates, rows[0].next],
        );
        propertyId = inserted.rows[0].id;
      } else {
        const { rows } = await client.query<{ type: PropertyType }>(
          `SELECT type FROM task_properties
            WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)
              FOR UPDATE`,
          [id, me.id],
        );
        if (!rows[0]) return NOT_FOUND;
        const oldType = rows[0].type;
        // Only types that store values the same way can switch.
        if (!switchableTypes(oldType).includes(type)) {
          return { ok: false, errors: { type: "A property's type can't be changed." } };
        }
        await client.query(
          `UPDATE task_properties
              SET name = $2, type = $3, icon = $4, required = $5, show_in_list = $6,
                  min_value = $7, max_value = $8, prefix = $9, relative_dates = $10
            WHERE id = $1`,
          [id, name, type, icon, required, showInList, min, max, prefix, relativeDates],
        );
        propertyId = id;
      }

      if (isSelectType(type)) {
        await saveOptions(client, propertyId, options);
      }
      await saveDefault(client, propertyId, type, defaultValue);
      if (id && type === "select") {
        // From multi-select: keep each task's first chosen option.
        await client.query(
          `DELETE FROM task_option_values ov
            WHERE ov.property_id = $1
              AND ov.option_id <> (
                SELECT ov2.option_id FROM task_option_values ov2
                  JOIN task_property_options o ON o.id = ov2.option_id
                 WHERE ov2.task_id = ov.task_id AND ov2.property_id = $1
                 ORDER BY o.position LIMIT 1)`,
          [propertyId],
        );
      }
      return null;
    });
    if (outcome) return outcome;
  } catch (error) {
    if (isUniqueViolation(error, "task_properties_name_key")) {
      return { ok: false, errors: { name: "Another property has this name." } };
    }
    if (isUniqueViolation(error, "task_property_options_label_key")) {
      return { ok: false, message: "Two options have the same label." };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

/**
 * Makes the property's options match `options`, in that order: removes the
 * missing ones (and so their values on tasks), updates the rest, adds new ones.
 */
async function saveOptions(
  client: PoolClient,
  propertyId: string,
  options: { id?: string; label: string; color: string }[],
) {
  const { rows } = await client.query<{ id: string }>(
    "SELECT id FROM task_property_options WHERE property_id = $1",
    [propertyId],
  );
  const existing = new Set(rows.map((row) => row.id));
  const kept = options.filter((o) => o.id && existing.has(o.id)).map((o) => o.id!);

  await client.query(
    "DELETE FROM task_property_options WHERE property_id = $1 AND NOT (id = ANY($2::uuid[]))",
    [propertyId, kept],
  );
  // Labels are unique, so park the kept ones on their ids first: swapping two
  // labels would otherwise collide halfway through.
  await client.query(
    "UPDATE task_property_options SET label = id::text WHERE property_id = $1",
    [propertyId],
  );
  for (const [position, option] of options.entries()) {
    if (option.id && existing.has(option.id)) {
      await client.query(
        "UPDATE task_property_options SET label = $2, color = $3, position = $4 WHERE id = $1",
        [option.id, option.label, option.color, position],
      );
    } else {
      await client.query(
        `INSERT INTO task_property_options (property_id, label, color, position)
         VALUES ($1, $2, $3, $4)`,
        [propertyId, option.label, option.color, position],
      );
    }
  }
}

/**
 * Stores a property's default. Select types arrive as option labels, so this
 * comes after the options are saved, when every option has its id.
 */
async function saveDefault(
  client: PoolClient,
  propertyId: string,
  type: PropertyType,
  value: DefaultValue | null,
) {
  let stored = value;
  if (isSelectType(type) && value !== null) {
    const { rows } = await client.query<{ id: string; label: string }>(
      "SELECT id, label FROM task_property_options WHERE property_id = $1",
      [propertyId],
    );
    const ids = optionIds(value as PropertyValue).flatMap((label) => {
      const row = rows.find((r) => r.label === label);
      return row ? [row.id] : [];
    });
    stored = type === "select" ? (ids[0] ?? null) : ids.length ? ids : null;
  }
  // As JSON text: pg would send a string as-is and an array as a Postgres array.
  await client.query("UPDATE task_properties SET default_value = $2 WHERE id = $1", [
    propertyId,
    stored === null ? null : JSON.stringify(stored),
  ]);
}

/** Deletes a property and, with it, its options and every task's value for it. */
export async function deleteProperty(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query(
    `DELETE FROM task_properties
      WHERE id = $1 AND workspace_id IN (SELECT id FROM workspaces WHERE user_id = $2)`,
    [id, me.id],
  );
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/**
 * Puts a workspace's properties in the order of `ids`, which must list each of
 * them once. Visible properties always come before hidden ones, so each keeps
 * to its own group.
 */
export async function reorderProperties(workspaceId: string, ids: string[]): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    return { ok: false, message: "Invalid order." };
  }

  const matched = await transaction(async (client) => {
    if (!(await lockWorkspace(client, me.id, workspaceId))) return false;
    const { rows } = await client.query<{ id: string; show_in_list: boolean }>(
      "SELECT id, show_in_list FROM task_properties WHERE workspace_id = $1 FOR UPDATE",
      [workspaceId],
    );
    const visible = new Map(rows.map((row) => [row.id, row.show_in_list]));
    if (ids.length !== rows.length || new Set(ids).size !== ids.length || !ids.every((id) => visible.has(id))) {
      return false;
    }
    const ordered = [...ids.filter((id) => visible.get(id)), ...ids.filter((id) => !visible.get(id))];
    // Renumber everything, which also closes gaps left by deletes.
    await client.query(
      `UPDATE task_properties p SET position = o.position - 1
         FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, position)
        WHERE p.id = o.id`,
      [ordered],
    );
    return true;
  });

  // Refresh either way: on a mismatch the page is out of date.
  refresh();
  return matched ? { ok: true } : { ok: false, message: "Your properties changed. Try again." };
}

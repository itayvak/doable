"use server";

import { refresh } from "next/cache";
import type { PoolClient } from "pg";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation, query, transaction } from "@/lib/db";
import { validatePropertyInput } from "@/lib/properties";
import {
  isSelectType,
  MAX_PROPERTIES,
  switchableTypes,
  type ActionResult,
  type PropertyType,
} from "@/lib/types";
import { isUuid } from "@/lib/users";

// Every action checks the session and only touches the caller's own properties.

const SIGNED_OUT: ActionResult = { ok: false, message: "Your session ended. Log in again." };
const NOT_FOUND: ActionResult = { ok: false, message: "That property doesn't exist anymore." };

/** Creates a property, or updates one when `id` is given. Takes the whole option list. */
export async function saveProperty(raw: unknown): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const result = validatePropertyInput(raw);
  if (!result.ok) return result;
  const { id, name, type, icon, required, showInList, options } = result.input;

  try {
    const outcome = await transaction(async (client): Promise<ActionResult | null> => {
      let propertyId: string;

      if (!id) {
        // Serialise creates per user, so the count and the next position are right.
        await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [me.id]);
        const { rows } = await client.query<{ count: number; next: number }>(
          `SELECT count(*)::int AS count, COALESCE(max(position) + 1, 0) AS next
             FROM task_properties WHERE user_id = $1`,
          [me.id],
        );
        if (rows[0].count >= MAX_PROPERTIES) {
          return { ok: false, message: `You can have at most ${MAX_PROPERTIES} properties.` };
        }
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO task_properties
             (user_id, name, type, icon, required, show_in_list, position)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [me.id, name, type, icon, required, showInList, rows[0].next],
        );
        propertyId = inserted.rows[0].id;
      } else {
        const { rows } = await client.query<{ type: PropertyType }>(
          "SELECT type FROM task_properties WHERE id = $1 AND user_id = $2 FOR UPDATE",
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
              SET name = $2, type = $3, icon = $4, required = $5, show_in_list = $6
            WHERE id = $1`,
          [id, name, type, icon, required, showInList],
        );
        propertyId = id;
      }

      if (isSelectType(type)) {
        await saveOptions(client, propertyId, options);
      }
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

/** Deletes a property and, with it, its options and every task's value for it. */
export async function deleteProperty(id: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const { rowCount } = await query("DELETE FROM task_properties WHERE id = $1 AND user_id = $2", [
    id,
    me.id,
  ]);
  if (!rowCount) return NOT_FOUND;
  refresh();
  return { ok: true };
}

/**
 * Moves a property one place up or down in the user's order. Visible properties
 * always come before hidden ones, so it only swaps within its own group.
 */
export async function moveProperty(id: string, direction: "up" | "down"): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;
  if (!isUuid(id)) return NOT_FOUND;

  const found = await transaction(async (client) => {
    const { rows } = await client.query<{ id: string; show_in_list: boolean }>(
      `SELECT id, show_in_list FROM task_properties WHERE user_id = $1
        ORDER BY NOT show_in_list, position, created_at FOR UPDATE`,
      [me.id],
    );
    const from = rows.findIndex((row) => row.id === id);
    if (from === -1) return false;
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= rows.length || rows[to].show_in_list !== rows[from].show_in_list) {
      return true;
    }
    const ids = rows.map((row) => row.id);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    // Renumber everything in display order, which also closes gaps left by deletes.
    await client.query(
      `UPDATE task_properties p SET position = o.position - 1
         FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, position)
        WHERE p.id = o.id`,
      [ids],
    );
    return true;
  });
  if (!found) return NOT_FOUND;

  refresh();
  return { ok: true };
}

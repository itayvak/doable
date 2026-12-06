import "server-only";
import type { MaterialSymbol } from "anvilui";
import { query } from "./db";
import { MATERIAL_SYMBOLS } from "./material-symbols";
import {
  isSelectType,
  LONG_TEXT_VALUE_MAX_LENGTH,
  MAX_OPTIONS,
  NAME_MAX_LENGTH,
  OPTION_COLORS,
  PROPERTY_TYPES,
  TEXT_VALUE_MAX_LENGTH,
  type OptionColor,
  type PropertyInput,
  type PropertyType,
  type PropertyValue,
  type TaskProperty,
} from "./types";
import { isUuid } from "./users";

const ICONS = new Set<string>(MATERIAL_SYMBOLS);

/** The user's task properties with their options: visible ones first, each group in the user's order. */
export async function listProperties(userId: string): Promise<TaskProperty[]> {
  const { rows } = await query<TaskProperty>(
    `SELECT p.id, p.name, p.type, p.icon, p.required, p.show_in_list AS "showInList",
            COALESCE(
              (SELECT json_agg(json_build_object('id', o.id, 'label', o.label, 'color', o.color)
                               ORDER BY o.position)
                 FROM task_property_options o WHERE o.property_id = p.id),
              '[]'::json
            ) AS options
       FROM task_properties p
      WHERE p.user_id = $1
      ORDER BY NOT p.show_in_list, p.position, p.created_at`,
    [userId],
  );
  return rows;
}

/** Checks and tidies what the property dialog sent. Errors are keyed by field. */
export function validatePropertyInput(
  raw: unknown,
):
  | { ok: true; input: PropertyInput }
  | { ok: false; message?: string; errors?: Record<string, string> } {
  const value = raw as Partial<PropertyInput> | null;
  if (!value || typeof value !== "object") return { ok: false, message: "Invalid property." };

  const id = typeof value.id === "string" && value.id ? value.id : undefined;
  if (id && !isUuid(id)) return { ok: false, message: "That property doesn't exist anymore." };

  const errors: Record<string, string> = {};
  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) errors.name = "Enter a name.";
  else if (name.length > NAME_MAX_LENGTH) errors.name = `Use at most ${NAME_MAX_LENGTH} characters.`;

  const type = value.type as PropertyType;
  if (!PROPERTY_TYPES.includes(type)) errors.type = "Choose a type.";

  const icon = value.icon as MaterialSymbol;
  if (typeof icon !== "string" || !ICONS.has(icon)) errors.icon = "Choose an icon.";

  const options: PropertyInput["options"] = [];
  if (isSelectType(type)) {
    const rawOptions = Array.isArray(value.options) ? value.options : [];
    if (rawOptions.length > MAX_OPTIONS) {
      return { ok: false, message: `A property can have at most ${MAX_OPTIONS} options.` };
    }
    const seen = new Set<string>();
    rawOptions.forEach((option, index) => {
      const label = typeof option?.label === "string" ? option.label.trim() : "";
      const key = `option:${index}`;
      if (!label) errors[key] = "Enter a label, or remove this option.";
      else if (label.length > NAME_MAX_LENGTH) errors[key] = `Use at most ${NAME_MAX_LENGTH} characters.`;
      else if (seen.has(label.toLowerCase())) errors[key] = "Another option has this label.";
      seen.add(label.toLowerCase());

      const optionId = typeof option?.id === "string" && isUuid(option.id) ? option.id : undefined;
      const color = OPTION_COLORS.includes(option?.color as OptionColor)
        ? (option.color as OptionColor)
        : "gray";
      options.push({ id: optionId, label, color });
    });
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const required = value.required === true;
  const showInList = value.showInList !== false;
  return { ok: true, input: { id, name, type, icon, required, showInList, options } };
}

/**
 * Checks one value from the new-task sheet against its property. Returns the
 * value to store, `null` for "no value", or an error message.
 */
export function validateValue(
  property: TaskProperty,
  raw: unknown,
): { value: PropertyValue | null } | { error: string } {
  if (raw === null || raw === undefined || raw === "") return { value: null };

  switch (property.type) {
    case "text": {
      if (typeof raw !== "string") return { error: "Enter text." };
      const text = raw.trim();
      if (text.length > TEXT_VALUE_MAX_LENGTH) {
        return { error: `Use at most ${TEXT_VALUE_MAX_LENGTH} characters.` };
      }
      return { value: text || null };
    }
    case "long_text": {
      if (typeof raw !== "string") return { error: "Enter text." };
      // Keeps line breaks; only trims blank space at the ends.
      const text = raw.replace(/\r\n/g, "\n").trim();
      if (text.length > LONG_TEXT_VALUE_MAX_LENGTH) {
        return { error: `Use at most ${LONG_TEXT_VALUE_MAX_LENGTH} characters.` };
      }
      return { value: text || null };
    }
    case "number": {
      const number = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
      return Number.isFinite(number) ? { value: number } : { error: "Enter a number." };
    }
    case "date":
      return typeof raw === "string" && isValidDate(raw) ? { value: raw } : { error: "Enter a date." };
    case "datetime": {
      const match = typeof raw === "string" && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(raw);
      if (!match || !isValidDate(match[1]) || +match[2] > 23 || +match[3] > 59) {
        return { error: "Enter a date and a time." };
      }
      return { value: raw as string };
    }
    case "select": {
      if (typeof raw !== "string" || !property.options.some((o) => o.id === raw)) {
        return { error: "Choose one of the options." };
      }
      return { value: raw };
    }
    case "multi_select": {
      if (!Array.isArray(raw)) return { error: "Choose from the options." };
      const ids = [...new Set(raw)];
      if (!ids.every((id) => property.options.some((o) => o.id === id))) {
        return { error: "Choose from the options." };
      }
      return { value: ids.length ? (ids as string[]) : null };
    }
  }
}

/** A real calendar date in "YYYY-MM-DD" form. */
function isValidDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

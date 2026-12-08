import "server-only";
import type { MaterialSymbol } from "anvilui";
import { query } from "./db";
import { MATERIAL_SYMBOLS } from "./material-symbols";
import {
  CHECKLIST_ITEM_MAX_LENGTH,
  isDateType,
  isSelectType,
  MAX_CHECKLIST_ITEMS,
  LONG_TEXT_VALUE_MAX_LENGTH,
  MAX_DEFAULT_DAYS,
  MAX_OPTIONS,
  defaultPrefix,
  NAME_MAX_LENGTH,
  OPTION_COLORS,
  PREFIX_MAX_LENGTH,
  PROPERTY_TYPES,
  TEXT_VALUE_MAX_LENGTH,
  type ChecklistItem,
  type DateDefault,
  type DefaultValue,
  type OptionColor,
  type PropertyInput,
  type PropertyType,
  type PropertyValue,
  type TaskProperty,
} from "./types";
import { isUuid } from "./users";

const ICONS = new Set<string>(MATERIAL_SYMBOLS);

/** A workspace's task properties with their options: visible ones first, each group in the user's order. */
export async function listProperties(workspaceId: string): Promise<TaskProperty[]> {
  const { rows } = await query<TaskProperty>(
    `SELECT p.id, p.name, p.type, p.icon, p.required, p.show_in_list AS "showInList",
            p.min_value AS min, p.max_value AS max, p.prefix,
            p.relative_dates AS "relativeDates", p.default_value AS "defaultValue",
            COALESCE(
              (SELECT json_agg(json_build_object('id', o.id, 'label', o.label, 'color', o.color)
                               ORDER BY o.position)
                 FROM task_property_options o WHERE o.property_id = p.id),
              '[]'::json
            ) AS options
       FROM task_properties p
      WHERE p.workspace_id = $1
      ORDER BY NOT p.show_in_list, p.position, p.created_at`,
    [workspaceId],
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

  let min: number | null = null;
  let max: number | null = null;
  if (type === "number") {
    min = value.min ?? null;
    max = value.max ?? null;
    if (min !== null && !(typeof min === "number" && Number.isFinite(min))) errors.min = "Enter a number.";
    if (max !== null && !(typeof max === "number" && Number.isFinite(max))) errors.max = "Enter a number.";
    if (!errors.min && !errors.max && min !== null && max !== null && min > max) {
      errors.max = "Use a maximum no lower than the minimum.";
    }
  }

  // Kept as typed: spaces are part of it. Matching the default is stored as
  // the default, so it follows renames.
  let prefix = typeof value.prefix === "string" ? value.prefix : null;
  if (prefix !== null && prefix.length > PREFIX_MAX_LENGTH) {
    errors.prefix = `Use at most ${PREFIX_MAX_LENGTH} characters.`;
  }
  if (prefix === defaultPrefix(name)) prefix = null;

  let defaultValue: DefaultValue | null = null;
  if (!errors.type && !errors.min && !errors.max) {
    const checked = validateDefault(type, value.defaultValue, options, min, max);
    if ("error" in checked) errors.defaultValue = checked.error;
    else defaultValue = checked.value;
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const required = value.required === true;
  const showInList = value.showInList !== false;
  const relativeDates = isDateType(type) && value.relativeDates === true;
  return {
    ok: true,
    input: {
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
    },
  };
}

/**
 * Checks a property's default against the rest of what the dialog sent. Date
 * types take a day relative to when a task is added; select types take
 * option labels (kept as labels: new options get their ids when saved).
 */
function validateDefault(
  type: PropertyType,
  raw: unknown,
  options: PropertyInput["options"],
  min: number | null,
  max: number | null,
): { value: DefaultValue | null } | { error: string } {
  if (raw === null || raw === undefined) return { value: null };

  if (isDateType(type)) {
    const { days, time = null } = (raw ?? {}) as Partial<DateDefault>;
    if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > MAX_DEFAULT_DAYS) {
      return { error: "Choose a day." };
    }
    if (type === "date") return { value: { days, time: null } };
    if (time !== null && !(typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
      return { error: "Enter a time." };
    }
    return { value: { days, time } };
  }

  if (isSelectType(type)) {
    const labels = typeof raw === "string" ? [raw] : Array.isArray(raw) ? raw : null;
    if (!labels || !labels.every((l) => typeof l === "string" && options.some((o) => o.label === l))) {
      return { error: "Choose from the options." };
    }
    const unique = [...new Set(labels as string[])];
    if (type === "select") return { value: unique[0] ?? null };
    return { value: unique.length ? unique : null };
  }

  return validateValue({ type, min, max, options: [] }, raw);
}

/**
 * Checks one value from the new-task sheet against its property. Returns the
 * value to store, `null` for "no value", or an error message.
 */
export function validateValue(
  property: Pick<TaskProperty, "type" | "min" | "max" | "options">,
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
      if (!Number.isFinite(number)) return { error: "Enter a number." };
      const { min, max } = property;
      if ((min !== null && number < min) || (max !== null && number > max)) {
        return { error: rangeError(min, max) };
      }
      return { value: number };
    }
    case "boolean":
      return typeof raw === "boolean" ? { value: raw } : { error: "Choose yes or no." };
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
    case "checklist": {
      if (!Array.isArray(raw)) return { error: "Add items to the list." };
      const items: ChecklistItem[] = [];
      for (const item of raw as Partial<ChecklistItem>[]) {
        if (typeof item?.text !== "string" || typeof item.done !== "boolean") {
          return { error: "Add items to the list." };
        }
        const text = item.text.trim();
        // Blank items are ones the user added but didn't fill in.
        if (!text) continue;
        if (text.length > CHECKLIST_ITEM_MAX_LENGTH) {
          return { error: `Use at most ${CHECKLIST_ITEM_MAX_LENGTH} characters per item.` };
        }
        // The id is the database's to give.
        items.push({ id: "", text, done: item.done });
      }
      if (items.length > MAX_CHECKLIST_ITEMS) {
        return { error: `A list can have at most ${MAX_CHECKLIST_ITEMS} items.` };
      }
      return { value: items.length ? items : null };
    }
  }
}

/** Says which numbers a property with this range takes. */
function rangeError(min: number | null, max: number | null) {
  if (min !== null && max !== null) return `Enter a number from ${min} to ${max}.`;
  return min !== null ? `Enter a number of at least ${min}.` : `Enter a number of at most ${max}.`;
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

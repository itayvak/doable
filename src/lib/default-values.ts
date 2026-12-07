// Shared by client components: the values a new task starts with.

import {
  DEFAULT_TIME,
  isDateType,
  type ChecklistItem,
  type DateDefault,
  type PropertyValue,
  type TaskProperty,
} from "./types";

/** The days a date default can be set to, in the property dialog. */
export const DATE_DEFAULT_CHOICES: { days: number; label: string }[] = [
  { days: 0, label: "Today" },
  { days: 1, label: "Tomorrow" },
  { days: 2, label: "In 2 days" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "In a week" },
  { days: 14, label: "In 2 weeks" },
  { days: 30, label: "In 30 days" },
];

/** Each property's default for a task added now, leaving out those without one. */
export function defaultValues(properties: TaskProperty[]): Record<string, PropertyValue> {
  const values: Record<string, PropertyValue> = {};
  for (const property of properties) {
    const value = resolveDefault(property);
    if (value !== null) values[property.id] = value;
  }
  return values;
}

/**
 * A property's default as a value for a task added now: date defaults become
 * that many days from today, and options that no longer exist are dropped.
 */
function resolveDefault(property: TaskProperty): PropertyValue | null {
  const value = property.defaultValue;
  if (value === null || value === undefined) return null;

  if (isDateType(property.type)) {
    const { days, time } = value as DateDefault;
    if (typeof days !== "number") return null;
    const date = new Date();
    date.setDate(date.getDate() + days);
    const day = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    return property.type === "date" ? day : `${day}T${time ?? DEFAULT_TIME}`;
  }

  const exists = (id: unknown) => property.options.some((o) => o.id === id);
  switch (property.type) {
    case "select":
      return exists(value) ? (value as string) : null;
    case "multi_select": {
      const ids = Array.isArray(value) ? value.filter(exists) : [];
      return ids.length ? (ids as string[]) : null;
    }
    case "checklist":
      // Fresh ids: the editor tells items apart by them.
      return Array.isArray(value)
        ? (value as ChecklistItem[]).map((item, i) => ({ ...item, id: `default-${i}` }))
        : null;
    default:
      return value as PropertyValue;
  }
}

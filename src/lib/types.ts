// Shared by server and client code.

import type { MaterialSymbol } from "anvilui";

/** What the client may know about a user. Never includes the password hash. */
export type PublicUser = {
  id: string;
  username: string;
  email: string;
  isAdmin: boolean;
  /** Versioned URL of the profile picture, or null for none. */
  avatarUrl: string | null;
};

/** What a server action returns to a form: errors are keyed by input name. */
export type ActionResult =
  | { ok: true }
  | { ok: false; message?: string; errors?: Partial<Record<string, string>> };

export const SESSION_COOKIE = "doable_session";

export const PASSWORD_MIN_LENGTH = 8;

// Tasks and their user-defined properties

export const PROPERTY_TYPES = [
  "text",
  "long_text",
  "number",
  "boolean",
  "date",
  "datetime",
  "select",
  "multi_select",
  "checklist",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** Label for each property type, and the icon a new property of that type starts with. */
export const PROPERTY_TYPE_INFO: Record<PropertyType, { label: string; icon: MaterialSymbol }> = {
  text: { label: "Text", icon: "notes" },
  long_text: { label: "Long text", icon: "subject" },
  number: { label: "Number", icon: "tag" },
  boolean: { label: "Checkbox", icon: "check_box" },
  date: { label: "Date", icon: "calendar_today" },
  datetime: { label: "Date & time", icon: "schedule" },
  select: { label: "Select", icon: "arrow_drop_down_circle" },
  multi_select: { label: "Multi-select", icon: "list" },
  checklist: { label: "Task list", icon: "checklist" },
};

export const isSelectType = (type: PropertyType) => type === "select" || type === "multi_select";

/** Types that store values the same way, so an existing property can switch between them. */
const TYPE_GROUPS: PropertyType[][] = [
  ["text", "long_text"],
  ["select", "multi_select"],
];

/** The types an existing property of `type` can become, itself included. */
export function switchableTypes(type: PropertyType): PropertyType[] {
  return TYPE_GROUPS.find((group) => group.includes(type)) ?? [type];
}

export const OPTION_COLORS = ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"] as const;
export type OptionColor = (typeof OPTION_COLORS)[number];

export const MAX_PROPERTIES = 50;
export const MAX_OPTIONS = 100;
export const NAME_MAX_LENGTH = 50;
export const PREFIX_MAX_LENGTH = 50;
export const TITLE_MAX_LENGTH = 500;
export const TEXT_VALUE_MAX_LENGTH = 2000;
export const LONG_TEXT_VALUE_MAX_LENGTH = 10000;
export const MAX_CHECKLIST_ITEMS = 100;
export const CHECKLIST_ITEM_MAX_LENGTH = 500;

export type PropertyOption = { id: string; label: string; color: OptionColor };

export type TaskProperty = {
  id: string;
  name: string;
  type: PropertyType;
  icon: MaterialSymbol;
  /** New tasks must have a value for it. */
  required: boolean;
  /** Off: the task sheet hides its chip behind a "more" chip until that's pressed. */
  showInList: boolean;
  /** Choices, for select and multi_select. Empty for other types. */
  options: PropertyOption[];
  /** Number properties: the lowest and highest value allowed. Null for no limit, and for other types. */
  min: number | null;
  max: number | null;
  /** Shown before the value on the task list's chips. Null: the default, see `chipPrefix`. Empty: none. */
  prefix: string | null;
};

/** The prefix a property's chips show by default: "Priority: ", space included. */
export const defaultPrefix = (name: string) => `${name.trim()}: `;

/** What goes before a property's value on the task list's chips. May be empty. */
export const chipPrefix = (property: TaskProperty) => property.prefix ?? defaultPrefix(property.name);

/** "0–10", "≥ 0" or "≤ 10" for a number property's range, in the viewer's locale. Null for none. */
export function formatRange(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) return `${min.toLocaleString()}–${max.toLocaleString()}`;
  if (min !== null) return `≥ ${min.toLocaleString()}`;
  if (max !== null) return `≤ ${max.toLocaleString()}`;
  return null;
}

/**
 * A task's value for one property, by the property's type:
 * text and long_text: string, number: number, boolean: boolean, date: "YYYY-MM-DD",
 * datetime: "YYYY-MM-DDTHH:mm", select: an option id, multi_select: option ids,
 * checklist: its items, in order.
 */
export type PropertyValue = string | number | boolean | string[] | ChecklistItem[];

/** No value: nothing, blank text, no options, or a list with only blank items. */
export function isEmptyValue(value: PropertyValue | null | undefined) {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.every((v) => typeof v === "object" && !v.text.trim());
  return false;
}

/** A select or multi_select value as a list of option ids. */
export function optionIds(value: PropertyValue | null): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
}

/** One item of a checklist ("Task list") value. */
export type ChecklistItem = {
  /** Only identifies the item while it's edited: the database gives each save new ones. */
  id: string;
  text: string;
  done: boolean;
};

export type Task = {
  id: string;
  title: string;
  done: boolean;
  /** By property id. Properties without a value are left out. */
  values: Record<string, PropertyValue>;
};

/** What the property dialog sends. Options without an id are new. */
export type PropertyInput = {
  id?: string;
  name: string;
  type: PropertyType;
  icon: MaterialSymbol;
  required: boolean;
  showInList: boolean;
  options: { id?: string; label: string; color: OptionColor }[];
  /** Number properties only. Null for no limit. */
  min: number | null;
  max: number | null;
  /** Null: the default. */
  prefix: string | null;
};

/** What the new-task sheet sends. */
export type TaskInput = {
  title: string;
  values: Record<string, PropertyValue | null>;
};

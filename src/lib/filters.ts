// Client-side filtering of the task list by property values.

import {
  DEFAULT_TIME,
  isEmptyValue,
  optionIds,
  type ChecklistItem,
  type PropertyType,
  type PropertyValue,
  type Task,
  type TaskProperty,
} from "./types";

export type FilterOp =
  | "text_is"
  | "number_is"
  | "date_is"
  | "set"
  | "unset"
  | "longer"
  | "shorter"
  | "greater"
  | "less"
  | "checked"
  | "unchecked"
  | "before"
  | "after"
  | "is"
  | "any_of"
  | "items_above"
  | "items_below"
  | "done_above"
  | "done_below";

/** One rule. Only the fields its `op` uses matter; the rest keep what was typed, in case the op changes back. */
export type FilterRule = {
  kind: "rule";
  /** Only identifies the rule while it's edited. */
  id: string;
  propertyId: string;
  op: FilterOp;
  /** Kept as typed, so a half-typed number isn't lost. */
  number: string;
  /** Text "is": the text to match. */
  text: string;
  /** Date "is": days from today (negative for past days), or null to match `date`. */
  days: number | null;
  /** "YYYY-MM-DD", or null for none. */
  date: string | null;
  /** Date & time properties: "HH:mm", or null to compare by day only. */
  time: string | null;
  /** Select: one id. Multi-select: any number. */
  options: string[];
};

/** Rules that a task has to match all of. */
export type FilterGroup = {
  kind: "group";
  id: string;
  rules: FilterRule[];
};

/** The task list's filters: a task shows if it matches any of them. */
export type Filter = FilterRule | FilterGroup;

export const FILTER_OP_LABELS: Record<FilterOp, string> = {
  text_is: "Is",
  number_is: "Is",
  date_is: "Is",
  set: "Is set",
  unset: "Is not set",
  longer: "Longer than",
  shorter: "Shorter than",
  greater: "Greater than",
  less: "Less than",
  checked: "Is checked",
  unchecked: "Is not checked",
  before: "Before",
  after: "After",
  is: "Is",
  any_of: "Is any of",
  items_above: "More tasks than",
  items_below: "Fewer tasks than",
  done_above: "More completed than",
  done_below: "Fewer completed than",
};

const TYPE_OPS: Record<PropertyType, FilterOp[]> = {
  text: ["text_is", "longer", "shorter"],
  long_text: ["text_is", "longer", "shorter"],
  number: ["number_is", "greater", "less"],
  boolean: ["checked", "unchecked"],
  date: ["date_is", "before", "after"],
  datetime: ["date_is", "before", "after"],
  select: ["is"],
  multi_select: ["any_of"],
  checklist: ["items_above", "items_below", "done_above", "done_below"],
};

/** The ways a property can be filtered. Set / not set only when it isn't required. */
export function filterOps(property: TaskProperty): FilterOp[] {
  return property.required ? TYPE_OPS[property.type] : [...TYPE_OPS[property.type], "set", "unset"];
}

/** The relative days a date "is" rule can match, besides an exact date. */
export const FILTER_DAY_CHOICES: { days: number; label: string }[] = [
  { days: 0, label: "Today" },
  { days: 1, label: "Tomorrow" },
  { days: -1, label: "Yesterday" },
  { days: 2, label: "In 2 days" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "In a week" },
  { days: -7, label: "A week ago" },
];

/** What a rule with this op compares against. "day" is a relative day or an exact date. */
export function opInput(op: FilterOp): "none" | "text" | "number" | "date" | "day" | "option" | "options" {
  switch (op) {
    case "text_is":
      return "text";
    case "date_is":
      return "day";
    case "set":
    case "unset":
    case "checked":
    case "unchecked":
      return "none";
    case "before":
    case "after":
      return "date";
    case "is":
      return "option";
    case "any_of":
      return "options";
    default:
      return "number";
  }
}

/** A new rule for a property, with its first op and nothing filled in. */
export function newRule(id: string, property: TaskProperty): FilterRule {
  return {
    kind: "rule",
    id,
    propertyId: property.id,
    op: filterOps(property)[0],
    number: "",
    text: "",
    days: null,
    date: null,
    time: null,
    options: [],
  };
}

/** A rule that filters something: its property still exists, the op still applies, and it's filled in. */
export function isActive(rule: FilterRule, property: TaskProperty | undefined): property is TaskProperty {
  if (!property || !filterOps(property).includes(rule.op)) return false;
  switch (opInput(rule.op)) {
    case "none":
      return true;
    case "text":
      return rule.text.trim() !== "";
    case "day":
      return rule.days !== null || rule.date !== null;
    case "number":
      return rule.number.trim() !== "" && Number.isFinite(Number(rule.number));
    case "date":
      return rule.date !== null;
    case "option":
    case "options":
      // Options removed from the property don't count.
      return rule.options.some((id) => property.options.some((o) => o.id === id));
  }
}

/**
 * The tasks that match any of the filters: a rule, or every rule of a group.
 * Rules that don't filter anything are left out, and so are groups with none that do.
 */
export function applyFilters(tasks: Task[], properties: TaskProperty[], filters: Filter[]): Task[] {
  const active = activeFilters(properties, filters);
  if (!active.length) return tasks;
  return tasks.filter((task) =>
    active.some((rules) =>
      rules.every(({ rule, property }) => matches(rule, property, task.values[property.id])),
    ),
  );
}

/** How many rules filter something, groups' included. */
export function activeCount(properties: TaskProperty[], filters: Filter[]) {
  const rules = filters.flatMap((filter) => (filter.kind === "rule" ? [filter] : filter.rules));
  return activeRules(rules, properties).length;
}

/**
 * The chips that would say the same on every shown task, by key: a property's
 * id, or "propertyId:optionId" for one option of a multi-select. A property
 * is in it when every filter matches it exactly, to the same value; a date &
 * time matched by its day only isn't, as the times still differ. A
 * multi-select's option is in it when every filter requires it, with "Is any
 * of" and only that option; the task's other options still show.
 */
export function hiddenChips(properties: TaskProperty[], filters: Filter[]): Set<string> {
  const active = activeFilters(properties, filters);
  const hidden = new Set<string>();
  if (!active.length) return hidden;
  for (const property of properties) {
    const keys = active.map((rules) => {
      const exact = rules.find(({ rule, property: p }) => p === property && exactValue(rule, p) !== null);
      return exact ? exactValue(exact.rule, property) : null;
    });
    if (keys[0] !== null && keys.every((key) => key === keys[0])) hidden.add(property.id);

    if (property.type !== "multi_select") continue;
    // Each filter's required options; the ones all of them require are hidden.
    const required = active.map(
      (rules) =>
        new Set(
          rules.flatMap(({ rule, property: p }) => {
            const ids = p === property && rule.op === "any_of" ? existingOptions(rule, p) : [];
            return ids.length === 1 ? ids : [];
          }),
        ),
    );
    for (const id of required[0]) {
      if (required.every((ids) => ids.has(id))) hidden.add(`${property.id}:${id}`);
    }
  }
  return hidden;
}

/** The one value an active rule lets its property have, as a key to compare, or null if it allows more. */
function exactValue(rule: FilterRule, property: TaskProperty): string | null {
  switch (rule.op) {
    case "text_is":
      return `text:${rule.text.trim().toLowerCase()}`;
    case "number_is":
      return `number:${Number(rule.number)}`;
    case "checked":
    case "unchecked":
      return rule.op;
    case "is": {
      const [id] = existingOptions(rule, property);
      return id ? `option:${id}` : null;
    }
    case "date_is":
      if (property.type === "datetime" && (rule.days !== null || rule.time === null)) return null;
      if (rule.days !== null) return `days:${rule.days}`;
      return rule.time === null ? `date:${rule.date}` : `date:${rule.date}T${rule.time}`;
    default:
      return null;
  }
}

/** A rule's options that its property still has. */
function existingOptions(rule: FilterRule, property: TaskProperty) {
  return rule.options.filter((id) => property.options.some((o) => o.id === id));
}

/** Each filter's active rules, with their properties, leaving out filters without any. */
export function activeFilters(properties: TaskProperty[], filters: Filter[]) {
  return filters.flatMap((filter) => {
    const rules = activeRules(filter.kind === "rule" ? [filter] : filter.rules, properties);
    return rules.length ? [rules] : [];
  });
}

/**
 * The value an active rule gives a new task so it matches: null for none, or
 * undefined when the rule doesn't settle on one (set, before, greater than...).
 * "Is any of" gives the first option; a date & time matched by its day gets
 * the default time.
 */
export function valueForRule(rule: FilterRule, property: TaskProperty): PropertyValue | null | undefined {
  switch (rule.op) {
    case "text_is":
      return rule.text.trim();
    case "number_is":
      return Number(rule.number);
    case "checked":
      return true;
    case "unchecked":
      return false;
    case "unset":
      return null;
    case "is":
      return existingOptions(rule, property)[0];
    case "any_of":
      return [existingOptions(rule, property)[0]];
    case "date_is": {
      const day = rule.days !== null ? dayFromToday(rule.days) : rule.date!;
      if (property.type === "date") return day;
      return `${day}T${rule.days === null && rule.time !== null ? rule.time : DEFAULT_TIME}`;
    }
    default:
      return undefined;
  }
}

function activeRules(rules: FilterRule[], properties: TaskProperty[]) {
  return rules.flatMap((rule) => {
    const property = properties.find((p) => p.id === rule.propertyId);
    return isActive(rule, property) ? [{ rule, property }] : [];
  });
}

/**
 * Whether a value passes a rule. Lengths and counts treat no value as zero;
 * text, number and date comparisons, checked / not checked and option rules
 * never match no value. Text matches ignore case and surrounding spaces.
 */
export function matches(rule: FilterRule, property: TaskProperty, value: PropertyValue | undefined): boolean {
  const empty = isEmptyValue(value);
  const n = Number(rule.number);
  switch (rule.op) {
    case "text_is":
      return !empty && String(value).trim().toLowerCase() === rule.text.trim().toLowerCase();
    case "number_is":
      return !empty && Number(value) === n;
    case "date_is": {
      if (empty) return false;
      const own = String(value);
      // A relative day, and an exact date without a time, match a date & time by its day.
      if (rule.days !== null) return own.slice(0, 10) === dayFromToday(rule.days);
      if (property.type === "datetime" && rule.time !== null) return own === `${rule.date}T${rule.time}`;
      return own.slice(0, 10) === rule.date;
    }
    case "set":
      return !empty;
    case "unset":
      return empty;
    case "longer":
      return textLength(value) > n;
    case "shorter":
      return textLength(value) < n;
    case "greater":
      return !empty && Number(value) > n;
    case "less":
      return !empty && Number(value) < n;
    case "checked":
      return value === true;
    case "unchecked":
      return value === false;
    case "before":
    case "after": {
      if (empty) return false;
      // Both are "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm", so they compare as text.
      // Without a time, a date & time compares by its day.
      const withTime = property.type === "datetime" && rule.time !== null;
      const own = withTime ? String(value) : String(value).slice(0, 10);
      const target = withTime ? `${rule.date}T${rule.time}` : rule.date!;
      return rule.op === "before" ? own < target : own > target;
    }
    case "is":
    case "any_of": {
      const ids = optionIds(value ?? null);
      return rule.options.some((id) => ids.includes(id));
    }
    case "items_above":
      return checklistItems(value).length > n;
    case "items_below":
      return checklistItems(value).length < n;
    case "done_above":
      return checklistItems(value).filter((item) => item.done).length > n;
    case "done_below":
      return checklistItems(value).filter((item) => item.done).length < n;
  }
}

/** The day `days` from today, as "YYYY-MM-DD" in local time. */
function dayFromToday(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function textLength(value: PropertyValue | undefined) {
  return typeof value === "string" ? value.trim().length : 0;
}

function checklistItems(value: PropertyValue | undefined): ChecklistItem[] {
  return Array.isArray(value)
    ? (value as ChecklistItem[]).filter((item) => typeof item === "object" && item.text.trim())
    : [];
}

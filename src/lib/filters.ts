// Client-side filtering of the task list by property values.

import {
  isEmptyValue,
  optionIds,
  type ChecklistItem,
  type PropertyType,
  type PropertyValue,
  type Task,
  type TaskProperty,
} from "./types";

export type FilterOp =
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
  text: ["longer", "shorter"],
  long_text: ["longer", "shorter"],
  number: ["greater", "less"],
  boolean: ["checked", "unchecked"],
  date: ["before", "after"],
  datetime: ["before", "after"],
  select: ["is"],
  multi_select: ["any_of"],
  checklist: ["items_above", "items_below", "done_above", "done_below"],
};

/** The ways a property can be filtered. Set / not set only when it isn't required. */
export function filterOps(property: TaskProperty): FilterOp[] {
  return property.required ? TYPE_OPS[property.type] : [...TYPE_OPS[property.type], "set", "unset"];
}

/** What a rule with this op compares against. */
export function opInput(op: FilterOp): "none" | "number" | "date" | "option" | "options" {
  switch (op) {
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
  return { kind: "rule", id, propertyId: property.id, op: filterOps(property)[0], number: "", date: null, time: null, options: [] };
}

/** A rule that filters something: its property still exists, the op still applies, and it's filled in. */
export function isActive(rule: FilterRule, property: TaskProperty | undefined): property is TaskProperty {
  if (!property || !filterOps(property).includes(rule.op)) return false;
  switch (opInput(rule.op)) {
    case "none":
      return true;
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
  const active = filters.flatMap((filter) => {
    const rules = activeRules(filter.kind === "rule" ? [filter] : filter.rules, properties);
    return rules.length ? [rules] : [];
  });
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

function activeRules(rules: FilterRule[], properties: TaskProperty[]) {
  return rules.flatMap((rule) => {
    const property = properties.find((p) => p.id === rule.propertyId);
    return isActive(rule, property) ? [{ rule, property }] : [];
  });
}

/**
 * Whether a value passes a rule. Lengths and counts treat no value as zero;
 * number and date comparisons, checked / not checked and option rules never
 * match no value.
 */
function matches(rule: FilterRule, property: TaskProperty, value: PropertyValue | undefined): boolean {
  const empty = isEmptyValue(value);
  const n = Number(rule.number);
  switch (rule.op) {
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

function textLength(value: PropertyValue | undefined) {
  return typeof value === "string" ? value.trim().length : 0;
}

function checklistItems(value: PropertyValue | undefined): ChecklistItem[] {
  return Array.isArray(value)
    ? (value as ChecklistItem[]).filter((item) => typeof item === "object" && item.text.trim())
    : [];
}

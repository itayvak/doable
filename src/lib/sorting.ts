// Client-side sorting of the task list by property values.

import {
  isEmptyValue,
  optionIds,
  type ChecklistItem,
  type PropertyType,
  type PropertyValue,
  type Task,
  type TaskProperty,
} from "./types";

export type SortMode =
  | "set_first"
  | "unset_first"
  | "shortest"
  | "longest"
  | "smallest"
  | "biggest"
  | "checked_first"
  | "unchecked_first"
  | "earliest"
  | "latest"
  | "option_order"
  | "option_order_reverse"
  | "most_selected"
  | "fewest_selected"
  | "most_items"
  | "fewest_items"
  | "most_done"
  | "fewest_done";

/** Sorts by one property. Later rules only order tasks that earlier ones leave tied. */
export type SortRule = {
  /** Only identifies the rule while it's edited. */
  id: string;
  propertyId: string;
  mode: SortMode;
};

export const SORT_MODE_LABELS: Record<SortMode, string> = {
  set_first: "Set first",
  unset_first: "Not set first",
  shortest: "Shortest first",
  longest: "Longest first",
  smallest: "Smallest first",
  biggest: "Biggest first",
  checked_first: "Checked first",
  unchecked_first: "Unchecked first",
  earliest: "Earliest first",
  latest: "Latest first",
  option_order: "Option order",
  option_order_reverse: "Reverse option order",
  most_selected: "Most selected first",
  fewest_selected: "Fewest selected first",
  most_items: "Most tasks first",
  fewest_items: "Fewest tasks first",
  most_done: "Most completed first",
  fewest_done: "Fewest completed first",
};

const TYPE_MODES: Record<PropertyType, SortMode[]> = {
  text: ["shortest", "longest"],
  long_text: ["shortest", "longest"],
  number: ["smallest", "biggest"],
  boolean: ["checked_first", "unchecked_first"],
  date: ["earliest", "latest"],
  datetime: ["earliest", "latest"],
  select: ["option_order", "option_order_reverse"],
  multi_select: ["most_selected", "fewest_selected"],
  checklist: ["most_items", "fewest_items", "most_done", "fewest_done"],
};

/** The ways a property can be sorted by. Set / not set first only when it isn't required. */
export function sortModes(property: TaskProperty): SortMode[] {
  return property.required
    ? TYPE_MODES[property.type]
    : [...TYPE_MODES[property.type], "set_first", "unset_first"];
}

export function newSortRule(id: string, property: TaskProperty): SortRule {
  return { id, propertyId: property.id, mode: sortModes(property)[0] };
}

/** Rules whose property still exists and can still be sorted that way. */
function activeRules(properties: TaskProperty[], rules: SortRule[]) {
  return rules.flatMap((rule) => {
    const property = properties.find((p) => p.id === rule.propertyId);
    return property && sortModes(property).includes(rule.mode) ? [{ rule, property }] : [];
  });
}

export function activeSortCount(properties: TaskProperty[], rules: SortRule[]) {
  return activeRules(properties, rules).length;
}

/**
 * The tasks in the rules' order. Open tasks stay before done ones, and ties
 * keep the order they came in (newest first).
 */
export function sortTasks(tasks: Task[], properties: TaskProperty[], rules: SortRule[]): Task[] {
  const active = activeRules(properties, rules);
  if (!active.length) return tasks;
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    for (const { rule, property } of active) {
      const order = compare(rule.mode, property, a.values[property.id], b.values[property.id]);
      if (order) return order;
    }
    return 0;
  });
}

type Key = number | string | null;

/**
 * Orders two values by a mode. Lengths and counts treat no value as zero;
 * numbers, checkboxes, dates and options without a value go last either way.
 */
function compare(mode: SortMode, property: TaskProperty, a?: PropertyValue, b?: PropertyValue) {
  const [key, descending] = sortKey(mode, property);
  const ka = key(a);
  const kb = key(b);
  if (ka === kb) return 0;
  if (ka === null) return 1;
  if (kb === null) return -1;
  const order = ka < kb ? -1 : 1;
  return descending ? -order : order;
}

function sortKey(mode: SortMode, property: TaskProperty): [(value?: PropertyValue) => Key, boolean] {
  switch (mode) {
    case "set_first":
    case "unset_first":
      return [(v) => (isEmptyValue(v) ? 1 : 0), mode === "unset_first"];
    case "shortest":
    case "longest":
      return [(v) => (typeof v === "string" ? v.trim().length : 0), mode === "longest"];
    case "smallest":
    case "biggest":
      return [(v) => (isEmptyValue(v) ? null : Number(v)), mode === "biggest"];
    case "checked_first":
    case "unchecked_first":
      return [(v) => (v === true ? 0 : v === false ? 1 : null), mode === "unchecked_first"];
    case "earliest":
    case "latest":
      // "YYYY-MM-DD" and "YYYY-MM-DDTHH:mm" both order correctly as text.
      return [(v) => (isEmptyValue(v) ? null : String(v)), mode === "latest"];
    case "option_order":
    case "option_order_reverse":
      return [
        (v) => {
          const index = property.options.findIndex((o) => o.id === optionIds(v ?? null)[0]);
          return index === -1 ? null : index;
        },
        mode === "option_order_reverse",
      ];
    case "most_selected":
    case "fewest_selected":
      return [(v) => optionIds(v ?? null).length, mode === "most_selected"];
    case "most_items":
    case "fewest_items":
      return [(v) => checklistItems(v).length, mode === "most_items"];
    case "most_done":
    case "fewest_done":
      return [(v) => checklistItems(v).filter((item) => item.done).length, mode === "most_done"];
  }
}

function checklistItems(value?: PropertyValue): ChecklistItem[] {
  return Array.isArray(value)
    ? (value as ChecklistItem[]).filter((item) => typeof item === "object" && item.text.trim())
    : [];
}

// Client-side grouping of the task list by one property's value.

import { activeFilters, applyFilters, matches, valueForRule, type Filter } from "./filters";
import { formatValue } from "./format-value";
import {
  DEFAULT_TIME,
  isEmptyValue,
  optionIds,
  type PropertyOption,
  type PropertyType,
  type PropertyValue,
  type Task,
  type TaskProperty,
  type ViewSettings,
} from "./types";

/**
 * Types whose values make sensible groups. Long text and task lists are left
 * out: almost every task would be a group of its own.
 */
const GROUPABLE_TYPES: PropertyType[] = ["text", "number", "boolean", "date", "datetime", "select", "multi_select"];

export const canGroupBy = (property: TaskProperty) => GROUPABLE_TYPES.includes(property.type);

/**
 * Whether the Unset group can be turned off: only for optional properties.
 * Tasks can still lack a required property's value (it was made required
 * later), and those are always shown.
 */
export const hasUnsetGroup = (property: TaskProperty) => !property.required;

/** Types whose groups can all be listed, so they can show with no tasks: options, and checked or not. */
export const canShowEmptyGroups = (property: TaskProperty) =>
  property.type === "select" || property.type === "multi_select" || property.type === "boolean";

/**
 * The groups `allGroups` adds with no tasks, by key and label, for picking
 * which to leave out: every option (or checked and not), and Unset when shown.
 */
export function emptyGroupChoices(
  property: TaskProperty,
  unsetGroup: boolean,
): { key: string; label: string; option?: PropertyOption }[] {
  const choices: { key: string; label: string; option?: PropertyOption }[] = [];
  if (property.type === "select" || property.type === "multi_select") {
    for (const option of property.options) {
      choices.push({ key: optionKey(option), label: option.label, option });
    }
  }
  if (property.type === "boolean") {
    choices.push({ key: "checked", label: "Checked" }, { key: "unchecked", label: "Not checked" });
  }
  if (hasUnsetGroup(property) && unsetGroup) choices.push({ key: NONE, label: "Unset" });
  return choices;
}

const optionKey = (option: PropertyOption) => `option:${option.id}`;

export type TaskGroup = {
  /** Unique among the groups. */
  key: string;
  /** What the group's tasks share, as text. */
  label: string;
  /** Select and multi-select groups: the option, for its color. */
  option?: PropertyOption;
  /**
   * The value the group stands for, as a task would have it: an option id,
   * true or false, a number, text, or a day ("YYYY-MM-DD"). Null for Unset.
   */
  value: PropertyValue | null;
  tasks: Task[];
};

/** Where tasks without a value go, unless left out. Always last. */
const NONE = "none";

/**
 * The tasks in groups by their value for `property`, keeping their order
 * within each group: options in the property's order, checked before not
 * checked, other values from lowest to highest, and tasks without a value
 * last in an "Unset" group, or left out without `unsetGroup` (for optional
 * properties). No value is never read as some other value: an unset
 * checkbox isn't "Not checked". A multi-select task is in the group of each
 * of its options. Date & time values are grouped by day.
 *
 * Only groups with tasks are returned, unless `allGroups` and the property is
 * a select or checkbox: then every option, both checked and not, and Unset
 * (when shown) are too, so tasks can be dragged into them, except those whose
 * keys are in `except`. Other values can't be listed, so only those in use are.
 */
export function groupTasks(
  tasks: Task[],
  property: TaskProperty,
  {
    unsetGroup,
    allGroups = false,
    except = [],
  }: { unsetGroup: boolean; allGroups?: boolean; except?: string[] },
): TaskGroup[] {
  const groups = new Map<string, { group: TaskGroup; order: number | string }>();
  /** Adds the task to a group, making the group first. Without a task, only makes it. */
  const add = (
    task: Task | null,
    key: string,
    order: number | string,
    value: PropertyValue | null,
    label: () => string,
    option?: PropertyOption,
  ) => {
    let entry = groups.get(key);
    if (!entry) {
      entry = { group: { key, label: label(), option, value, tasks: [] }, order };
      groups.set(key, entry);
    }
    if (task) entry.group.tasks.push(task);
  };
  const none = (task: Task | null) => {
    if (unsetGroup || !hasUnsetGroup(property)) add(task, NONE, 0, null, () => "Unset");
  };
  const optionGroup = (task: Task | null, option: PropertyOption) =>
    add(task, optionKey(option), property.options.indexOf(option), option.id, () => option.label, option);
  const checkedGroup = (task: Task | null, checked: boolean) =>
    checked
      ? add(task, "checked", 0, true, () => "Checked")
      : add(task, "unchecked", 1, false, () => "Not checked");

  if (allGroups && canShowEmptyGroups(property)) {
    const shown = (key: string) => !except.includes(key);
    if (property.type === "select" || property.type === "multi_select") {
      for (const option of property.options) if (shown(optionKey(option))) optionGroup(null, option);
    }
    if (property.type === "boolean") {
      if (shown("checked")) checkedGroup(null, true);
      if (shown("unchecked")) checkedGroup(null, false);
    }
    // A required property's tasks can't be moved to Unset, so it only shows with tasks in it.
    if (hasUnsetGroup(property) && shown(NONE)) none(null);
  }

  for (const task of tasks) {
    const value: PropertyValue | undefined = task.values[property.id];
    switch (property.type) {
      case "select":
      case "multi_select": {
        const ids = optionIds(value ?? null);
        // Options removed from the property don't count.
        const options = property.options.filter((o) => ids.includes(o.id));
        if (!options.length) none(task);
        for (const option of options) optionGroup(task, option);
        break;
      }
      case "boolean":
        if (typeof value === "boolean") checkedGroup(task, value);
        else none(task);
        break;
      case "number":
        if (isEmptyValue(value)) none(task);
        else {
          const number = Number(value);
          add(task, `number:${number}`, number, number, () => formatValue(property, number));
        }
        break;
      case "date":
      case "datetime": {
        if (isEmptyValue(value)) {
          none(task);
          break;
        }
        // "YYYY-MM-DD" either way; ordered as the number YYYYMMDD.
        const day = String(value).slice(0, 10);
        const order = Number(day.replaceAll("-", ""));
        add(task, `date:${day}`, order, day, () => formatValue({ ...property, type: "date" }, day));
        break;
      }
      default: {
        const text = typeof value === "string" ? value.trim() : "";
        if (!text) none(task);
        else add(task, `text:${text}`, text, text, () => text);
      }
    }
  }

  return [...groups.values()]
    .sort((a, b) => {
      if (a.group.key === NONE) return 1;
      if (b.group.key === NONE) return -1;
      if (typeof a.order === "number" && typeof b.order === "number") return a.order - b.order;
      // Text in the viewer's language's order.
      return String(a.order).localeCompare(String(b.order), undefined, { numeric: true });
    })
    .map((entry) => entry.group);
}

/**
 * How many tasks a view shows: open ones (or all, with completed shown) that
 * match its filters, less those a hidden Unset group leaves out. A task in
 * several groups counts once.
 */
export function viewTaskCount(tasks: Task[], properties: TaskProperty[], view: ViewSettings): number {
  const toDo = view.showCompleted ? tasks : tasks.filter((task) => !task.done);
  const filtered = applyFilters(toDo, properties, view.filters);
  const property = properties.find((p) => p.id === view.groupBy && canGroupBy(p));
  if (!property) return filtered.length;
  const groups = groupTasks(filtered, property, { unsetGroup: view.unsetGroup });
  return new Set(groups.flatMap((group) => group.tasks.map((task) => task.id))).size;
}

/** Whether a task can be dropped into a group: not into Unset when the property is required. */
export const canDropInto = (property: TaskProperty, group: TaskGroup) =>
  group.value !== null || !property.required;

/**
 * A task's new value for the grouped property once it's moved from one group
 * to another, or null for none. A multi-select task swaps the option it was
 * moved from for the one it's moved to, keeping its others; a date & time
 * keeps its time of day.
 */
export function movedValue(
  property: TaskProperty,
  current: PropertyValue | undefined,
  from: TaskGroup,
  to: TaskGroup,
): PropertyValue | null {
  if (property.type === "multi_select" && Array.isArray(current) && typeof from.value === "string") {
    current = (current as string[]).filter((id) => id !== from.value);
  }
  return valueInGroup(property, current ?? null, to);
}

/**
 * A value changed so it's in a group, or null for Unset: a multi-select adds
 * the group's option to its others, and a date & time keeps its time of day
 * (or gets the default time).
 */
function valueInGroup(property: TaskProperty, current: PropertyValue | null, group: TaskGroup): PropertyValue | null {
  if (group.value === null) return null;
  switch (property.type) {
    case "multi_select": {
      const ids = new Set([...optionIds(current), group.value as string]);
      // In the property's order, like the task sheet keeps them.
      return property.options.filter((o) => ids.has(o.id)).map((o) => o.id);
    }
    case "datetime": {
      const time = typeof current === "string" && current.length > 10 ? current.slice(11, 16) : DEFAULT_TIME;
      return `${group.value}T${time}`;
    }
    default:
      return group.value;
  }
}

/**
 * The values a task added to a board's column starts with, so it shows
 * there: the column's value, and the values the filters' rules settle on
 * (see valueForRule), from the first filter the column's value doesn't rule
 * out. Rules that don't settle on a value, like Before or Greater than, are
 * left to be filled in. Null clears a property's default.
 */
export function newTaskValues(
  properties: TaskProperty[],
  filters: Filter[],
  property: TaskProperty,
  group: TaskGroup,
): Record<string, PropertyValue | null> {
  const candidates = activeFilters(properties, filters).map((rules) => {
    const values: Record<string, PropertyValue | null> = {};
    for (const { rule, property: p } of rules) {
      const value = valueForRule(rule, p);
      if (value === undefined) continue;
      // Several option rules in one filter: the task gets all of their options.
      const current = values[p.id];
      values[p.id] =
        p.type === "multi_select" && Array.isArray(current) && Array.isArray(value)
          ? [...new Set([...(current as string[]), ...(value as string[])])]
          : value;
    }
    values[property.id] = valueInGroup(property, values[property.id] ?? null, group);
    const fits = rules.every(
      ({ rule, property: p }) => p !== property || matches(rule, p, values[p.id] ?? undefined),
    );
    return { values, fits };
  });
  return (
    candidates.find((c) => c.fits)?.values ?? {
      [property.id]: valueInGroup(property, null, group),
    }
  );
}

/**
 * The property a board's columns follow until one is chosen: the first
 * select, else multi-select, else checkbox, else any that can group.
 */
export function defaultBoardGroup(properties: TaskProperty[]): TaskProperty | undefined {
  const groupable = properties.filter(canGroupBy);
  for (const type of ["select", "multi_select", "boolean"] satisfies PropertyType[]) {
    const property = groupable.find((p) => p.type === type);
    if (property) return property;
  }
  return groupable[0];
}

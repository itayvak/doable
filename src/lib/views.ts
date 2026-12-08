import "server-only";
import type { MaterialSymbol } from "anvilui";
import { query } from "./db";
import { FILTER_OP_LABELS, type Filter, type FilterOp, type FilterRule } from "./filters";
import { MATERIAL_SYMBOLS } from "./material-symbols";
import { SORT_MODE_LABELS, type SortMode, type SortRule } from "./sorting";
import {
  LONG_TEXT_VALUE_MAX_LENGTH,
  MAX_OPTIONS,
  MAX_VIEW_RULES,
  NAME_MAX_LENGTH,
  VIEW_LAYOUTS,
  type ViewLayout,
  type TaskView,
  type ViewInput,
  type ViewSettings,
} from "./types";
import { isUuid } from "./users";

const ICONS = new Set<string>(MATERIAL_SYMBOLS);

/** A group that can show with no tasks: an option's, checked, not checked, or Unset. */
const isGroupKey = (key: string) =>
  ["checked", "unchecked", "none"].includes(key) ||
  (key.startsWith("option:") && isUuid(key.slice("option:".length)));

/** A workspace's views, in the user's order. */
export async function listViews(workspaceId: string): Promise<TaskView[]> {
  const { rows } = await query<TaskView>(
    `SELECT id, name, icon, layout, show_count AS "showCount", filters, sorts, show_completed AS "showCompleted", group_by AS "groupBy",
            unset_group AS "unsetGroup", show_empty_groups AS "showEmptyGroups",
            empty_group_exceptions AS "emptyGroupExceptions"
       FROM task_views
      WHERE workspace_id = $1
      ORDER BY position, created_at`,
    [workspaceId],
  );
  return rows.map((view) => ({
    ...view,
    filters: view.filters.map((f) =>
      f.kind === "rule" ? withRuleDefaults(f) : { ...f, rules: f.rules.map(withRuleDefaults) },
    ),
  }));
}

/** Fills in fields that rules saved before they existed don't have. */
const withRuleDefaults = (rule: FilterRule): FilterRule => ({ ...rule, text: rule.text ?? "", days: rule.days ?? null });

/** Checks and tidies what the view dialog sent. Errors are keyed by field. */
export function validateViewInput(
  raw: unknown,
): { ok: true; input: ViewInput } | { ok: false; errors: Record<string, string> } {
  const value = raw as Partial<ViewInput> | null;
  const errors: Record<string, string> = {};
  const name = typeof value?.name === "string" ? value.name.trim() : "";
  if (!name) errors.name = "Enter a name.";
  else if (name.length > NAME_MAX_LENGTH) errors.name = `Use at most ${NAME_MAX_LENGTH} characters.`;
  const icon = value?.icon as MaterialSymbol;
  if (typeof icon !== "string" || !ICONS.has(icon)) errors.icon = "Choose an icon.";
  const layout = value?.layout as ViewLayout;
  if (!VIEW_LAYOUTS.includes(layout)) errors.layout = "Choose a layout.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, input: { name, icon, layout, showCount: value?.showCount === true } };
}

/**
 * Checks the filter, sort and group dialogs' settings before they're saved, keeping only
 * the fields each rule has. Returns null for anything malformed. Rules get new
 * ids, which only need to be unique within the view.
 */
export function validateViewSettings(raw: unknown): ViewSettings | null {
  const value = raw as Partial<ViewSettings> | null;
  if (!value || !Array.isArray(value.filters) || !Array.isArray(value.sorts)) return null;
  if (typeof value.showCompleted !== "boolean") return null;
  const groupBy = value.groupBy ?? null;
  if (groupBy !== null && !(typeof groupBy === "string" && isUuid(groupBy))) return null;
  if (typeof value.unsetGroup !== "boolean") return null;
  if (typeof value.showEmptyGroups !== "boolean") return null;
  const exceptions = value.emptyGroupExceptions;
  if (!Array.isArray(exceptions) || exceptions.length > MAX_OPTIONS + 3) return null;
  if (!exceptions.every((key) => typeof key === "string" && isGroupKey(key))) return null;

  let nextId = 0;
  const newId = () => `saved-${nextId++}`;
  let ruleCount = 0;

  const filters: Filter[] = [];
  for (const rawFilter of value.filters as unknown[]) {
    const filter = rawFilter as Partial<Filter> | null;
    if (filter?.kind === "rule") {
      const rule = validateRule(filter, newId());
      if (!rule) return null;
      filters.push(rule);
      ruleCount++;
    } else if (filter?.kind === "group" && Array.isArray(filter.rules) && filter.rules.length) {
      const rules: FilterRule[] = [];
      for (const rawRule of filter.rules as unknown[]) {
        const rule = validateRule(rawRule, newId());
        if (!rule) return null;
        rules.push(rule);
      }
      filters.push({ kind: "group", id: newId(), rules });
      ruleCount += rules.length;
    } else {
      return null;
    }
  }
  if (ruleCount > MAX_VIEW_RULES) return null;

  const sorts: SortRule[] = [];
  for (const rawSort of value.sorts as unknown[]) {
    const sort = rawSort as Partial<SortRule> | null;
    if (typeof sort?.propertyId !== "string" || !isUuid(sort.propertyId)) return null;
    if (typeof sort.mode !== "string" || !Object.hasOwn(SORT_MODE_LABELS, sort.mode)) return null;
    sorts.push({ id: newId(), propertyId: sort.propertyId, mode: sort.mode as SortMode });
  }
  if (sorts.length > MAX_VIEW_RULES) return null;

  return {
    filters,
    sorts,
    showCompleted: value.showCompleted,
    groupBy,
    unsetGroup: value.unsetGroup,
    showEmptyGroups: value.showEmptyGroups,
    emptyGroupExceptions: [...new Set(exceptions as string[])],
  };
}

function validateRule(raw: unknown, id: string): FilterRule | null {
  const rule = raw as Partial<FilterRule> | null;
  if (rule?.kind !== "rule") return null;
  if (typeof rule.propertyId !== "string" || !isUuid(rule.propertyId)) return null;
  if (typeof rule.op !== "string" || !Object.hasOwn(FILTER_OP_LABELS, rule.op)) return null;
  // Kept as typed, like the dialog does; only its length is checked.
  if (typeof rule.number !== "string" || rule.number.length > 50) return null;
  const text = rule.text ?? "";
  if (typeof text !== "string" || text.length > LONG_TEXT_VALUE_MAX_LENGTH) return null;
  const days = rule.days ?? null;
  if (days !== null && !(Number.isInteger(days) && Math.abs(days) <= 3650)) return null;
  if (rule.date !== null && !(typeof rule.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rule.date))) {
    return null;
  }
  if (rule.time !== null && !(typeof rule.time === "string" && /^\d{2}:\d{2}$/.test(rule.time))) {
    return null;
  }
  if (!Array.isArray(rule.options) || rule.options.length > MAX_OPTIONS) return null;
  if (!rule.options.every((option) => typeof option === "string" && isUuid(option))) return null;
  return {
    kind: "rule",
    id,
    propertyId: rule.propertyId,
    op: rule.op as FilterOp,
    number: rule.number,
    text,
    days,
    date: rule.date,
    time: rule.time,
    options: rule.options,
  };
}

"use client";

import { Fragment, useRef } from "react";
import {
  Button,
  Card,
  DateInput,
  Dialog,
  DialogActions,
  DialogClose,
  DialogPopup,
  DialogTitle,
  IconButton,
  Input,
  Select,
  SelectItem,
  Switch,
  TimePicker,
  Typography,
} from "anvilui";
import {
  FILTER_DAY_CHOICES,
  FILTER_OP_LABELS,
  filterOps,
  newRule,
  opInput,
  type Filter,
  type FilterOp,
  type FilterRule,
} from "@/lib/filters";
import type { TaskProperty } from "@/lib/types";
import { OptionDot } from "./option-chip";
import { Joiner, PropertyMenu, RuleProperty } from "./rule-parts";

/**
 * Edits the task list's filters. A task shows if it matches any filter; a
 * group's rules all have to match. Changes apply as they're made; a rule
 * that isn't filled in yet doesn't filter anything. Completed tasks are
 * hidden unless "Show completed tasks" is on.
 */
export function FilterDialog({
  open,
  onOpenChange,
  properties,
  filters,
  onFiltersChange,
  showCompleted,
  onShowCompletedChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  properties: TaskProperty[];
  filters: Filter[];
  onFiltersChange: (filters: Filter[]) => void;
  showCompleted: boolean;
  onShowCompletedChange: (show: boolean) => void;
}) {
  const nextId = useRef(0);
  const newId = () => `filter-${nextId.current++}`;

  const addRule = (property: TaskProperty) => onFiltersChange([...filters, newRule(newId(), property)]);
  const addGroup = (property: TaskProperty) =>
    onFiltersChange([...filters, { kind: "group", id: newId(), rules: [newRule(newId(), property)] }]);
  const addToGroup = (groupId: string, property: TaskProperty) =>
    onFiltersChange(
      filters.map((f) =>
        f.kind === "group" && f.id === groupId ? { ...f, rules: [...f.rules, newRule(newId(), property)] } : f,
      ),
    );
  const updateRule = (id: string, change: Partial<FilterRule>) => {
    const apply = (rule: FilterRule) => (rule.id === id ? { ...rule, ...change } : rule);
    onFiltersChange(filters.map((f) => (f.kind === "rule" ? apply(f) : { ...f, rules: f.rules.map(apply) })));
  };
  // Removing a group's last rule removes the group.
  const removeRule = (id: string) =>
    onFiltersChange(
      filters.flatMap((f): Filter[] => {
        if (f.kind === "rule") return f.id === id ? [] : [f];
        const rules = f.rules.filter((rule) => rule.id !== id);
        return rules.length ? [{ ...f, rules }] : [];
      }),
    );
  const removeGroup = (id: string) => onFiltersChange(filters.filter((f) => f.id !== id));

  const propertyOf = (rule: FilterRule) => properties.find((p) => p.id === rule.propertyId);
  const ruleRow = (rule: FilterRule, property: TaskProperty) => (
    <RuleRow
      key={rule.id}
      rule={rule}
      property={property}
      onChange={(change) => updateRule(rule.id, change)}
      onRemove={() => removeRule(rule.id)}
    />
  );

  // Rules of deleted properties are left out, and groups with only those.
  const shown = filters.flatMap((filter) => {
    const rules = (filter.kind === "rule" ? [filter] : filter.rules).flatMap((rule) => {
      const property = propertyOf(rule);
      return property ? [{ rule, property }] : [];
    });
    return rules.length ? [{ filter, rules }] : [];
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-wide">
        <DialogTitle>Filters</DialogTitle>
        <label className="switch-row">
          Show completed tasks
          <Switch checked={showCompleted} onCheckedChange={onShowCompletedChange} />
        </label>
        <div className="rule-list">
          {properties.length === 0 && (
            <Typography className="muted">Add properties to your tasks to filter by them.</Typography>
          )}
          {shown.map(({ filter, rules }, index) => (
            <Fragment key={filter.id}>
              {index > 0 && <Joiner>Or</Joiner>}
              {filter.kind === "rule" ? (
                ruleRow(rules[0].rule, rules[0].property)
              ) : (
                <Card role="group" className="filter-group" aria-label="Group: matches all of its rules">
                  {rules.map(({ rule, property }, i) => (
                    <Fragment key={rule.id}>
                      {i > 0 && <Joiner>And</Joiner>}
                      {ruleRow(rule, property)}
                    </Fragment>
                  ))}
                  <div className="filter-group-actions">
                    <PropertyMenu
                      label="Add rule"
                      properties={properties}
                      onPick={(property) => addToGroup(filter.id, property)}
                    />
                    <Button fillType="text" color="container" onClick={() => removeGroup(filter.id)}>
                      Remove group
                    </Button>
                  </div>
                </Card>
              )}
            </Fragment>
          ))}
          {properties.length > 0 && (
            <div className="rule-add">
              <PropertyMenu label="Add rule" properties={properties} onPick={addRule} />
              <PropertyMenu label="Add group" icon="add_box" properties={properties} onPick={addGroup} />
            </div>
          )}
        </div>
        <DialogActions>
          {filters.length > 0 && (
            <Button fillType="text" className="push-start" onClick={() => onFiltersChange([])}>
              Clear all
            </Button>
          )}
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogActions>
      </DialogPopup>
    </Dialog>
  );
}

/** One rule: the property, how to compare, and what to compare against. */
function RuleRow({
  rule,
  property,
  onChange,
  onRemove,
}: {
  rule: FilterRule;
  property: TaskProperty;
  onChange: (change: Partial<FilterRule>) => void;
  onRemove: () => void;
}) {
  const ops = filterOps(property);
  const opItems = ops.map((value) => ({ value, label: FILTER_OP_LABELS[value] }));
  const optionItems = property.options.map((o) => ({ value: o.id, label: o.label }));
  const optionList = property.options.map((o) => (
    <SelectItem key={o.id} value={o.id}>
      <span className="option-label">
        <OptionDot color={o.color} />
        {o.label}
      </span>
    </SelectItem>
  ));

  const dateInputs = (
    <>
      <DateInput
        size="small"
        label="Date"
        value={rule.date}
        onValueChange={(date) => onChange({ date })}
        className="rule-value"
      />
      {property.type === "datetime" && (
        <TimePicker
          size="small"
          type="input"
          label="Time (optional)"
          value={rule.time}
          onValueChange={(time) => onChange({ time })}
          className="rule-value"
        />
      )}
    </>
  );

  let input = null;
  switch (opInput(rule.op)) {
    case "text":
      input = (
        <Input
          size="small"
          label="Text"
          value={rule.text}
          onValueChange={(text) => onChange({ text })}
          autoComplete="off"
          className="rule-value"
          autoFocus
        />
      );
      break;
    case "number":
      input = (
        <Input
          size="small"
          label={numberLabel(rule.op)}
          type="number"
          step="any"
          inputMode="decimal"
          value={rule.number}
          onValueChange={(number) => onChange({ number })}
          autoComplete="off"
          className="rule-value"
          autoFocus
        />
      );
      break;
    case "date":
      input = dateInputs;
      break;
    case "day":
      input = (
        <>
          <Select
            size="small"
            label="Day"
            items={DAY_ITEMS}
            value={rule.days === null ? EXACT_DAY : String(rule.days)}
            onValueChange={(value) => value && onChange({ days: value === EXACT_DAY ? null : Number(value) })}
            className="rule-value"
          >
            {DAY_ITEMS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </Select>
          {rule.days === null && dateInputs}
        </>
      );
      break;
    case "option":
      input = (
        <Select
          size="small"
          label="Option"
          items={optionItems}
          value={rule.options[0] ?? null}
          onValueChange={(id) => onChange({ options: id ? [id] : [] })}
          className="rule-value"
        >
          {optionList}
        </Select>
      );
      break;
    case "options":
      input = (
        <Select
          multiple
          size="small"
          label="Options"
          items={optionItems}
          value={rule.options}
          onValueChange={(options) => onChange({ options })}
          className="rule-value"
        >
          {optionList}
        </Select>
      );
      break;
  }

  return (
    <div className="rule-row">
      <RuleProperty property={property} />
      <Select
        size="small"
        label="Condition"
        items={opItems}
        value={rule.op}
        onValueChange={(op) => op && onChange({ op })}
        className="rule-op"
      >
        {opItems.map(({ value, label }) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </Select>
      {input}
      <IconButton
        icon="close"
        aria-label={`Remove ${property.name} rule`}
        fillType="text"
        color="container"
        size="small"
        onClick={onRemove}
        className="rule-remove"
      />
    </div>
  );
}

const EXACT_DAY = "exact";
const DAY_ITEMS = [
  ...FILTER_DAY_CHOICES.map(({ days, label }) => ({ value: String(days), label })),
  { value: EXACT_DAY, label: "Exact date" },
];

function numberLabel(op: FilterOp) {
  if (op === "longer" || op === "shorter") return "Characters";
  if (op === "number_is" || op === "greater" || op === "less") return "Value";
  return "Tasks";
}

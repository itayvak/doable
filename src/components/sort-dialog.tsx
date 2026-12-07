"use client";

import { Fragment, useRef } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogPopup,
  DialogTitle,
  IconButton,
  Select,
  SelectItem,
  Typography,
} from "anvilui";
import { newSortRule, SORT_MODE_LABELS, sortModes, type SortRule } from "@/lib/sorting";
import type { TaskProperty } from "@/lib/types";
import { Joiner, PropertyMenu, RuleProperty } from "./rule-parts";

/**
 * Edits the task list's sort rules. The first rule orders the tasks; each
 * later one orders the tasks the ones before it leave tied. Changes apply as they're made.
 */
export function SortDialog({
  open,
  onOpenChange,
  properties,
  rules,
  onRulesChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  properties: TaskProperty[];
  rules: SortRule[];
  onRulesChange: (rules: SortRule[]) => void;
}) {
  const nextId = useRef(0);
  const add = (property: TaskProperty) =>
    onRulesChange([...rules, newSortRule(`sort-${nextId.current++}`, property)]);
  const update = (id: string, change: Partial<SortRule>) =>
    onRulesChange(rules.map((rule) => (rule.id === id ? { ...rule, ...change } : rule)));
  const remove = (id: string) => onRulesChange(rules.filter((rule) => rule.id !== id));

  // Rules of deleted properties are left out.
  const shown = rules.flatMap((rule) => {
    const property = properties.find((p) => p.id === rule.propertyId);
    return property ? [{ rule, property }] : [];
  });
  // Sorting by a property twice would do nothing, so each is offered once.
  const unused = properties.filter((p) => !rules.some((rule) => rule.propertyId === p.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-form">
        <DialogTitle>Sort</DialogTitle>
        <div className="rule-list">
          {properties.length === 0 && (
            <Typography className="muted">Add properties to your tasks to sort by them.</Typography>
          )}
          {shown.map(({ rule, property }, index) => {
            const items = sortModes(property).map((value) => ({ value, label: SORT_MODE_LABELS[value] }));
            return (
              <Fragment key={rule.id}>
                {index > 0 && <Joiner>Then by</Joiner>}
                <div className="rule-row">
                  <RuleProperty property={property} />
                  <Select
                    size="small"
                    label="Order"
                    items={items}
                    value={rule.mode}
                    onValueChange={(mode) => mode && update(rule.id, { mode })}
                    className="rule-value"
                  >
                    {items.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </Select>
                  <IconButton
                    icon="close"
                    aria-label={`Stop sorting by ${property.name}`}
                    fillType="text"
                    color="container"
                    size="small"
                    onClick={() => remove(rule.id)}
                    className="rule-remove"
                  />
                </div>
              </Fragment>
            );
          })}
          {properties.length > 0 && (
            <div className="rule-add">
              <PropertyMenu
                label={shown.length ? "Then sort by" : "Sort by"}
                properties={unused}
                onPick={add}
              />
            </div>
          )}
        </div>
        <DialogActions>
          {rules.length > 0 && (
            <Button fillType="text" className="push-start" onClick={() => onRulesChange([])}>
              Clear all
            </Button>
          )}
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogActions>
      </DialogPopup>
    </Dialog>
  );
}

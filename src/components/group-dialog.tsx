"use client";

import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
  Icon,
  Select,
  SelectItem,
  Switch,
  Typography,
} from "anvilui";
import { canGroupBy, canShowEmptyGroups, hasUnsetGroup } from "@/lib/grouping";
import type { TaskProperty } from "@/lib/types";

/**
 * Picks the property whose values group the task list: one heading per value,
 * each over its tasks. Changes apply as they're made.
 */
export function GroupDialog({
  open,
  onOpenChange,
  properties,
  groupBy,
  onGroupByChange,
  unsetGroup,
  onUnsetGroupChange,
  showEmptyGroups,
  onShowEmptyGroupsChange,
  board = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  properties: TaskProperty[];
  groupBy: string | null;
  onGroupByChange: (propertyId: string | null) => void;
  unsetGroup: boolean;
  onUnsetGroupChange: (show: boolean) => void;
  showEmptyGroups: boolean;
  onShowEmptyGroupsChange: (show: boolean) => void;
  /** A board's columns: always grouped, so there's no "Don't group". */
  board?: boolean;
}) {
  const groupable = properties.filter(canGroupBy);
  const items = groupable.map((p) => ({ value: p.id, label: p.name }));
  // A property that was deleted, or can't group anymore, shows as none.
  const property = groupable.find((p) => p.id === groupBy);
  const value = property ? property.id : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-form">
        <DialogTitle>{board ? "Columns" : "Group by"}</DialogTitle>
        {groupable.length === 0 ? (
          <Typography className="muted">
            Add a text, number, checkbox, date or select property to group by it.
          </Typography>
        ) : (
          <Select
            label="Property"
            items={items}
            value={value}
            onValueChange={(id) => onGroupByChange(id ?? null)}
          >
            {groupable.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <span className="option-label">
                  <Icon name={p.icon} />
                  {p.name}
                </span>
              </SelectItem>
            ))}
          </Select>
        )}
        {property && hasUnsetGroup(property) && (
          <label className="switch-row">
            <span>
              Show unset tasks
            </span>
            <Switch checked={unsetGroup} onCheckedChange={onUnsetGroupChange} />
          </label>
        )}
        {property && canShowEmptyGroups(property) && (
          <label className="switch-row">
            <span>
              {"Show groups with no tasks"}
            </span>
            <Switch checked={showEmptyGroups} onCheckedChange={onShowEmptyGroupsChange} />
          </label>
        )}
        <DialogActions>
          {value && !board && (
            <Button fillType="text" className="push-start" onClick={() => onGroupByChange(null)}>
              Remove grouping
            </Button>
          )}
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogActions>
      </DialogPopup>
    </Dialog>
  );
}

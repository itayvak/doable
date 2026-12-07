"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Button,
  Calendar,
  Checkbox,
  Chip,
  IconButton,
  Input,
  Menu,
  MenuGroup,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
  Textarea,
  TimePicker,
} from "anvilui";
import { formatValue } from "@/lib/format-value";
import {
  CHECKLIST_ITEM_MAX_LENGTH,
  DEFAULT_TIME,
  formatRange,
  isEmptyValue,
  LONG_TEXT_VALUE_MAX_LENGTH,
  MAX_CHECKLIST_ITEMS,
  optionIds,
  TEXT_VALUE_MAX_LENGTH,
  type ChecklistItem,
  type PropertyValue,
  type TaskProperty,
} from "@/lib/types";
import { OptionDot } from "./option-chip";

type Props = {
  property: TaskProperty;
  value: PropertyValue | null;
  onChange: (value: PropertyValue | null) => void;
  invalid?: boolean;
  /** The chip's text without a value. Defaults to the property's name. */
  placeholder?: string;
  /** Mount with the chip's menu or popover open, e.g. when picked from the "more" menu. */
  defaultOpen?: boolean;
};

/**
 * A chip for one property in the new-task sheet. Shows the property's name
 * until it has a value, then the value. Clicking it opens a menu of options
 * (select types), a yes/no menu (boolean) or a popover with an editor (the rest).
 */
export function PropertyChip({
  property,
  value,
  onChange,
  invalid,
  placeholder,
  defaultOpen,
}: Props) {
  const chipRef = useRef<HTMLButtonElement>(null);
  const hasValue = !isEmptyValue(value);
  const text = hasValue
    ? formatValue(property, value!)
    : placeholder !== undefined
      ? placeholder
      : property.required
      ? `${property.name} *`
      : property.name;

  const chip = (
    <Chip
      ref={chipRef}
      type="button"
      startIcon={property.icon}
      className="property-chip"
      data-set={hasValue || undefined}
      data-invalid={invalid || undefined}
      title={property.name}
      aria-label={hasValue || placeholder !== undefined ? `${property.name}: ${text}` : text}
    />
  );

  if (property.type === "select" || property.type === "multi_select") {
    const multiple = property.type === "multi_select";
    const chosen = optionIds(value);
    const choose = (id: string) => {
      if (!multiple) return onChange(id);
      const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id];
      onChange(next.length ? next : null);
    };
    return (
      <Menu defaultOpen={defaultOpen}>
        <MenuTrigger render={chip}>
          <span className="chip-text">{text}</span>
        </MenuTrigger>
        <MenuPopup align="start">
          <MenuGroup>
            {property.options.length === 0 && <MenuItem disabled>No options yet</MenuItem>}
            {property.options.map((option) => (
              <MenuItem
                key={option.id}
                closeOnClick={!multiple}
                endIcon={chosen.includes(option.id) ? "check" : undefined}
                onClick={() => choose(option.id)}
              >
                <OptionDot color={option.color} />
                {option.label}
              </MenuItem>
            ))}
          </MenuGroup>
          {hasValue && (
            <MenuGroup>
              <MenuItem startIcon="close" onClick={() => onChange(null)}>
                Clear
              </MenuItem>
            </MenuGroup>
          )}
        </MenuPopup>
      </Menu>
    );
  }

  if (property.type === "boolean") {
    return (
      <Menu defaultOpen={defaultOpen}>
        <MenuTrigger render={chip}>
          <span className="chip-text">{text}</span>
        </MenuTrigger>
        <MenuPopup align="start">
          <MenuGroup>
            {[true, false].map((choice) => (
              <MenuItem
                key={String(choice)}
                endIcon={value === choice ? "check" : undefined}
                onClick={() => onChange(choice)}
              >
                {choice ? "Yes" : "No"}
              </MenuItem>
            ))}
          </MenuGroup>
          {hasValue && (
            <MenuGroup>
              <MenuItem startIcon="close" onClick={() => onChange(null)}>
                Clear
              </MenuItem>
            </MenuGroup>
          )}
        </MenuPopup>
      </Menu>
    );
  }

  return (
    <EditorPopover
      property={property}
      value={value}
      onChange={onChange}
      defaultOpen={defaultOpen}
      chip={chip}
      chipRef={chipRef}
      text={text}
    />
  );
}

function EditorPopover({
  property,
  value,
  onChange,
  defaultOpen,
  chip,
  chipRef,
  text,
}: Props & {
  chip: React.ReactElement;
  chipRef: React.RefObject<HTMLButtonElement | null>;
  text: string;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const close = () => setOpen(false);
  // Enter in a text box closes the popover rather than doing nothing.
  const closeOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      close();
    }
  };
  const current = typeof value === "string" ? value : value === null ? "" : String(value);
  // Long text and task lists get the whole width of the form (the sheet's), for room to write.
  const wide = property.type === "long_text" || property.type === "checklist";

  let editor: React.ReactNode;
  switch (property.type) {
    case "text":
      editor = (
        <Input
          label={property.name}
          value={current}
          onValueChange={(next) => onChange(next || null)}
          onKeyDown={closeOnEnter}
          maxLength={TEXT_VALUE_MAX_LENGTH}
          autoComplete="off"
          autoFocus
        />
      );
      break;
    case "long_text":
      // Enter adds a line here; Done closes.
      editor = (
        <Textarea
          label={property.name}
          className="long-text-field"
          value={current}
          onValueChange={(next) => onChange(next || null)}
          maxLength={LONG_TEXT_VALUE_MAX_LENGTH}
          autoFocus
        />
      );
      break;
    case "number": {
      const range = formatRange(property.min, property.max);
      editor = (
        <Input
          label={range ? `${property.name} (${range})` : property.name}
          type="number"
          step="any"
          min={property.min ?? undefined}
          max={property.max ?? undefined}
          inputMode="decimal"
          value={current}
          onValueChange={(next) => onChange(next || null)}
          onKeyDown={closeOnEnter}
          autoFocus
        />
      );
      break;
    }
    case "checklist":
      editor = (
        <ChecklistEditor
          items={Array.isArray(value) ? (value as ChecklistItem[]) : []}
          onChange={onChange}
        />
      );
      break;
    case "date":
      editor = (
        <Calendar
          value={current || null}
          onValueChange={(date) => {
            onChange(date);
            close();
          }}
        />
      );
      break;
    case "datetime": {
      const [date, time] = current ? current.split("T") : [null, null];
      editor = (
        <>
          <Calendar
            value={date}
            onValueChange={(next) => onChange(`${next}T${time ?? DEFAULT_TIME}`)}
          />
          <TimePicker
            label="Time"
            type="input"
            disabled={!date}
            value={time}
            onValueChange={(next) => date && onChange(`${date}T${next ?? DEFAULT_TIME}`)}
          />
        </>
      );
      break;
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={chip}>
        <span className="chip-text">{text}</span>
      </PopoverTrigger>
      <PopoverPopup
        side="top"
        align="start"
        anchor={wide ? () => acrossForm(chipRef.current) : undefined}
        className="value-popover"
        data-wide={wide || undefined}
      >
        <PopoverTitle className="value-popover-title">{property.name}</PopoverTitle>
        {editor}
        <div className="popover-actions">
          {value !== null && (
            <Button
              fillType="text"
              onClick={() => {
                onChange(null);
                close();
              }}
            >
              Clear
            </Button>
          )}
          <Button onClick={close}>Done</Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

let nextItemKey = 0;

/**
 * A task list's items: a checkbox and text each. Enter adds an item below,
 * Backspace in an empty one removes it. Blank items are dropped on save.
 */
function ChecklistEditor({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[] | null) => void;
}) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  // The item to focus once it's rendered: a new one, or the one above a removed one.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    inputs.current.get(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const update = (index: number, change: Partial<ChecklistItem>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...change } : item)));
  const add = (at: number) => {
    if (items.length >= MAX_CHECKLIST_ITEMS) return;
    const item = { id: `new-${nextItemKey++}`, text: "", done: false };
    focusNext.current = item.id;
    onChange([...items.slice(0, at), item, ...items.slice(at)]);
  };
  const remove = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    focusNext.current = next[Math.max(0, index - 1)]?.id ?? null;
    onChange(next.length ? next : null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === "Enter") {
      event.preventDefault();
      add(index + 1);
    } else if (event.key === "Backspace" && !items[index].text) {
      event.preventDefault();
      remove(index);
    }
  };

  return (
    <>
      {items.length > 0 && (
        <ul className="checklist-editor">
          {items.map((item, index) => (
            <li key={item.id} className="checklist-row" data-done={item.done || undefined}>
              <Checkbox
                checked={item.done}
                onCheckedChange={(done) => update(index, { done })}
                aria-label={`Done: ${item.text || `item ${index + 1}`}`}
              />
              <Input
                ref={(element: HTMLInputElement | null) => {
                  if (element) inputs.current.set(item.id, element);
                  else inputs.current.delete(item.id);
                }}
                size="small"
                className="grow"
                label={`Item ${index + 1}`}
                value={item.text}
                onValueChange={(text) => update(index, { text })}
                onKeyDown={(event) => onKeyDown(event, index)}
                maxLength={CHECKLIST_ITEM_MAX_LENGTH}
                autoComplete="off"
              />
              <IconButton
                icon="close"
                aria-label={`Remove item ${index + 1}`}
                fillType="text"
                color="container"
                size="small"
                onClick={() => remove(index)}
              />
            </li>
          ))}
        </ul>
      )}
      <Button
        fillType="text"
        startIcon="add"
        className="start"
        disabled={items.length >= MAX_CHECKLIST_ITEMS}
        onClick={() => add(items.length)}
        autoFocus={items.length === 0}
      >
        Add item
      </Button>
    </>
  );
}

/**
 * An anchor as wide as the chip's form, at the chip's height, so a popover
 * placed on it spans the form (its width is in `--anchor-width`) and still
 * opens next to the chip. Falls back to the chip outside a form.
 */
function acrossForm(chip: HTMLElement | null) {
  const form = chip?.closest("form");
  if (!chip || !form) return chip;
  return {
    contextElement: chip,
    getBoundingClientRect() {
      const area = form.getBoundingClientRect();
      const own = chip.getBoundingClientRect();
      return new DOMRect(area.x, own.y, area.width, own.height);
    },
  };
}

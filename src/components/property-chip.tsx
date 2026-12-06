"use client";

import { useState, type KeyboardEvent } from "react";
import {
  Button,
  Calendar,
  Chip,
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
  LONG_TEXT_VALUE_MAX_LENGTH,
  TEXT_VALUE_MAX_LENGTH,
  type PropertyValue,
  type TaskProperty,
} from "@/lib/types";
import { OptionDot } from "./option-chip";

/** The time a date & time value gets until one is picked. */
const DEFAULT_TIME = "09:00";

type Props = {
  property: TaskProperty;
  value: PropertyValue | null;
  onChange: (value: PropertyValue | null) => void;
  invalid?: boolean;
};

/**
 * A chip for one property in the new-task sheet. Shows the property's name
 * until it has a value, then the value. Clicking it opens a menu of options
 * (select types) or a popover with an editor (the rest).
 */
export function PropertyChip({ property, value, onChange, invalid }: Props) {
  const hasValue = value !== null && !(Array.isArray(value) && value.length === 0);
  const text = hasValue
    ? formatValue(property, value)
    : property.required
      ? `${property.name} *`
      : property.name;

  const chip = (
    <Chip
      type="button"
      startIcon={property.icon}
      className="property-chip"
      data-set={hasValue || undefined}
      data-invalid={invalid || undefined}
      title={property.name}
      aria-label={hasValue ? `${property.name}: ${text}` : text}
    />
  );

  if (property.type === "select" || property.type === "multi_select") {
    const multiple = property.type === "multi_select";
    const chosen = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    const choose = (id: string) => {
      if (!multiple) return onChange(id);
      const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id];
      onChange(next.length ? next : null);
    };
    return (
      <Menu>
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

  return <EditorPopover property={property} value={value} onChange={onChange} chip={chip} text={text} />;
}

function EditorPopover({
  property,
  value,
  onChange,
  chip,
  text,
}: Props & { chip: React.ReactElement; text: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  // Enter in a text box closes the popover rather than doing nothing.
  const closeOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      close();
    }
  };
  const current = typeof value === "string" ? value : value === null ? "" : String(value);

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
          rows={6}
          value={current}
          onValueChange={(next) => onChange(next || null)}
          maxLength={LONG_TEXT_VALUE_MAX_LENGTH}
          autoFocus
        />
      );
      break;
    case "number":
      editor = (
        <Input
          label={property.name}
          type="number"
          step="any"
          inputMode="decimal"
          value={current}
          onValueChange={(next) => onChange(next || null)}
          onKeyDown={closeOnEnter}
          autoFocus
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
        className="value-popover"
        data-wide={property.type === "long_text" || undefined}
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

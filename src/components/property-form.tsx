"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Accessibility, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/dom";
import { isSortable } from "@dnd-kit/dom/sortable";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import {
  Button,
  Card,
  CardContent,
  DialogActions,
  DialogClose,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  Icon,
  IconButton,
  Input,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Select,
  SelectItem,
  Switch,
  TimePicker,
  Typography,
  type MaterialSymbol,
} from "anvilui";
import { saveProperty } from "@/app/actions/properties";
import { DATE_DEFAULT_CHOICES } from "@/lib/default-values";
import {
  DEFAULT_TIME,
  isDateType,
  isEmptyValue,
  isSelectType,
  MAX_OPTIONS,
  optionIds,
  defaultPrefix,
  NAME_MAX_LENGTH,
  OPTION_COLORS,
  PREFIX_MAX_LENGTH,
  PROPERTY_TYPE_INFO,
  PROPERTY_TYPES,
  switchableTypes,
  type DateDefault,
  type OptionColor,
  type PropertyType,
  type PropertyValue,
  type TaskProperty,
} from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { IconPicker } from "./icon-picker";
import { OptionDot } from "./option-chip";
import { PropertyChip } from "./property-chip";
import { useWorkspace } from "./workspaces";

type DraftOption = { key: string; id?: string; label: string; color: OptionColor };

const COLOR_LABELS: Record<OptionColor, string> = {
  gray: "Gray",
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  purple: "Purple",
  pink: "Pink",
};

/** Creates a property, or edits one when `property` is given. Goes inside a DialogPopup. */
export function PropertyForm({
  property,
  onDone,
}: {
  property?: TaskProperty;
  onDone: (name: string) => void;
}) {
  const nextKey = useRef(0);
  const newKey = () => `new-${nextKey.current++}`;

  const [name, setName] = useState(property?.name ?? "");
  const [type, setType] = useState<PropertyType>(property?.type ?? "text");
  // A new property shows its type's icon until one is picked.
  const [pickedIcon, setPickedIcon] = useState<MaterialSymbol | null>(property?.icon ?? null);
  const icon = pickedIcon ?? PROPERTY_TYPE_INFO[type].icon;
  const [required, setRequired] = useState(property?.required ?? false);
  const [showInList, setShowInList] = useState(property?.showInList ?? true);
  const [relativeDates, setRelativeDates] = useState(property?.relativeDates ?? false);
  // Null until edited: then it shows the default, which follows the name.
  const [prefix, setPrefix] = useState<string | null>(property?.prefix ?? null);
  const shownPrefix = prefix ?? (name.trim() ? defaultPrefix(name) : "");
  // Number properties: kept as typed, so a half-typed number isn't lost.
  const [min, setMin] = useState(property?.min?.toString() ?? "");
  const [max, setMax] = useState(property?.max?.toString() ?? "");
  const [options, setOptions] = useState<DraftOption[]>(
    () => property?.options.map((o) => ({ key: o.id, ...o })) ?? [],
  );
  // The default, as the task sheet's chip edits it. Select types hold option
  // keys (an existing option's key is its id). Date types have their own.
  const [defaultValue, setDefaultValue] = useState<PropertyValue | null>(() =>
    property && !isDateType(property.type) ? (property.defaultValue as PropertyValue | null) : null,
  );
  const [dateDefault, setDateDefault] = useState<DateDefault | null>(() =>
    property && isDateType(property.type) ? (property.defaultValue as DateDefault | null) : null,
  );

  const { workspace } = useWorkspace();
  const { run, pending, message, error, invalid, clear, reset } = useAction(saveProperty, () =>
    onDone(name.trim()),
  );

  // An existing property can only switch to a type that stores values the same way.
  const typeChoices = property ? switchableTypes(property.type) : PROPERTY_TYPES;
  const typeItems = typeChoices.map((value) => ({ value, label: PROPERTY_TYPE_INFO[value].label }));

  const changeType = (next: PropertyType) => {
    setType(next);
    setDefaultValue((current) => convertDefault(current, type, next));
    clear("defaultValue");
  };

  // The property as it stands in the form, for the default value's chip.
  const draftProperty: TaskProperty = {
    id: property?.id ?? "new",
    name: name.trim() || "Default value",
    type,
    icon,
    required: false,
    showInList,
    options: options.map((o, index) => ({
      id: o.key,
      label: o.label.trim() || `Option ${index + 1}`,
      color: o.color,
    })),
    min: finiteOrNull(min),
    max: finiteOrNull(max),
    prefix: null,
    relativeDates: false,
    defaultValue: null,
  };

  /** The default to send: select types by label, nothing for an empty value. */
  const defaultInput = () => {
    if (isDateType(type)) {
      return dateDefault && { ...dateDefault, time: type === "datetime" ? dateDefault.time : null };
    }
    if (isEmptyValue(defaultValue)) return null;
    if (!isSelectType(type)) return defaultValue;
    const labels = optionIds(defaultValue).flatMap((key) => {
      const option = options.find((o) => o.key === key);
      return option ? [option.label.trim()] : [];
    });
    if (type === "select") return labels[0] ?? null;
    return labels.length ? labels : null;
  };

  const updateOption = (index: number, change: Partial<DraftOption>) => {
    setOptions((current) => current.map((o, i) => (i === index ? { ...o, ...change } : o)));
    clear(`option:${index}`);
  };
  const addOption = () => {
    // Cycle through the colors so new options are easy to tell apart.
    const color = OPTION_COLORS[options.length % OPTION_COLORS.length];
    setOptions((current) => [...current, { key: newKey(), label: "", color }]);
  };
  const removeOption = (index: number) => {
    setOptions((current) => current.filter((_, i) => i !== index));
  };
  // The rows move as they're dragged; the order is kept once one is dropped.
  const dropOption = (event: DragEndEvent) => {
    const { source } = event.operation;
    if (event.canceled || !isSortable(source) || source.initialIndex === source.index) return;
    const { initialIndex: from, index: to } = source;
    setOptions((current) => {
      const next = [...current];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
    // Option errors are keyed by position, which just changed.
    reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(workspace.id, {
      id: property?.id,
      name,
      type,
      icon,
      required,
      showInList,
      options: isSelectType(type)
        ? options.map(({ id, label, color }) => ({ id, label, color }))
        : [],
      prefix: shownPrefix,
      min: type === "number" ? toNumber(min) : null,
      max: type === "number" ? toNumber(max) : null,
      relativeDates: isDateType(type) && relativeDates,
      defaultValue: defaultInput(),
    });
  };

  return (
    <>
      <DialogTitle>{property ? "Edit property" : "New property"}</DialogTitle>
      <form className="form" onSubmit={submit}>
        <div className="name-row">
          <IconPicker
            value={icon}
            onValueChange={(value) => {
              setPickedIcon(value);
              clear("icon");
            }}
          />
          <Field invalid={invalid("name")} className="grow">
            <Input
              label="Name"
              value={name}
              onValueChange={(value) => {
                setName(value);
                clear("name");
              }}
              maxLength={NAME_MAX_LENGTH}
              autoComplete="off"
              required
              autoFocus
            />
            <FieldError match={invalid("name")}>{error("name")}</FieldError>
          </Field>
        </div>
        {error("icon") && (
          <Typography type="caption" className="error-text" role="alert">
            {error("icon")}
          </Typography>
        )}

        <Field invalid={invalid("type")}>
          <Select
            label="Type"
            items={typeItems}
            value={type}
            onValueChange={(value) => value && changeType(value)}
            disabled={typeChoices.length === 1}
          >
            {typeItems.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </Select>
          {property && (
            <FieldDescription>
              {property.type === "multi_select" && type === "select"
                ? "Tasks with several options keep only the first one."
                : typeChoices.length > 1
                  ? `Can switch between ${typeChoices
                      .map((t) => PROPERTY_TYPE_INFO[t].label.toLowerCase())
                      .join(" and ")}.`
                  : "This can't be changed."}
            </FieldDescription>
          )}
          <FieldError match={invalid("type")}>{error("type")}</FieldError>
        </Field>

        <Field invalid={invalid("prefix")}>
          <Input
            label="Prefix"
            value={shownPrefix}
            onValueChange={(value) => {
              setPrefix(value);
              clear("prefix");
            }}
            maxLength={PREFIX_MAX_LENGTH}
            autoComplete="off"
          />
          <FieldDescription>Shown before the value in the task list. Leave empty for none.</FieldDescription>
          <FieldError match={invalid("prefix")}>{error("prefix")}</FieldError>
        </Field>

        {type === "number" && (
          <div className="range-row">
            <Field invalid={invalid("min")} className="grow">
              <Input
                label="Minimum"
                type="number"
                step="any"
                inputMode="decimal"
                value={min}
                onValueChange={(value) => {
                  setMin(value);
                  clear("min");
                  clear("max");
                }}
                autoComplete="off"
              />
              <FieldError match={invalid("min")}>{error("min")}</FieldError>
            </Field>
            <Field invalid={invalid("max")} className="grow">
              <Input
                label="Maximum"
                type="number"
                step="any"
                inputMode="decimal"
                value={max}
                onValueChange={(value) => {
                  setMax(value);
                  clear("max");
                }}
                autoComplete="off"
              />
              <FieldError match={invalid("max")}>{error("max")}</FieldError>
            </Field>
          </div>
        )}

        {isDateType(type) ? (
          <div className="range-row">
            <Select
              label="Default value"
              items={dateDefaultItems}
              value={dateDefault ? String(dateDefault.days) : "none"}
              onValueChange={(value) => {
                setDateDefault(
                  !value || value === "none" ? null : { days: Number(value), time: dateDefault?.time ?? null },
                );
                clear("defaultValue");
              }}
              className="grow"
            >
              {dateDefaultItems.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </Select>
            {type === "datetime" && (
              <TimePicker
                label="Time"
                type="input"
                disabled={!dateDefault}
                value={dateDefault?.time ?? DEFAULT_TIME}
                onValueChange={(time) => {
                  if (dateDefault) setDateDefault({ ...dateDefault, time: time ?? null });
                  clear("defaultValue");
                }}
                className="grow"
              />
            )}
          </div>
        ) : (
          <div className="default-row">
            Default value
            <PropertyChip
              property={draftProperty}
              value={defaultValue}
              onChange={(value) => {
                setDefaultValue(value);
                clear("defaultValue");
              }}
              invalid={invalid("defaultValue")}
              placeholder="None"
            />
          </div>
        )}
        {error("defaultValue") && (
          <Typography type="caption" className="error-text" role="alert">
            {error("defaultValue")}
          </Typography>
        )}

        {isDateType(type) && (
          <label className="switch-row">
            Relative dates
            <Switch checked={relativeDates} onCheckedChange={setRelativeDates} />
          </label>
        )}

        <label className="switch-row">
          Required
          <Switch checked={required} onCheckedChange={setRequired} />
        </label>

        <label className="switch-row">
          Show in list
          <Switch checked={showInList} onCheckedChange={setShowInList} />
        </label>

        {isSelectType(type) && (
          <fieldset className="options-editor">
            <legend>
              <Typography type="caption" className="muted">
                Options
              </Typography>
            </legend>
            {options.length === 0 && (
              <Typography className="muted">Add the choices a task can pick from.</Typography>
            )}
            <DragDropProvider
              plugins={(defaults) => [...defaults, OPTION_DRAG_ACCESSIBILITY]}
              onDragEnd={dropOption}
            >
              {options.map((option, index) => (
                <SortableOption
                  key={option.key}
                  id={option.key}
                  index={index}
                  name={option.label.trim() || `option ${index + 1}`}
                >
                  <Menu>
                    <MenuTrigger
                      className="swatch-button"
                      aria-label={`Color of option ${index + 1}: ${COLOR_LABELS[option.color]}`}
                    >
                      <OptionDot color={option.color} />
                    </MenuTrigger>
                    <MenuPopup align="start">
                      {OPTION_COLORS.map((color) => (
                        <MenuItem
                          key={color}
                          endIcon={color === option.color ? "check" : undefined}
                          onClick={() => updateOption(index, { color })}
                        >
                          <OptionDot color={color} />
                          {COLOR_LABELS[color]}
                        </MenuItem>
                      ))}
                    </MenuPopup>
                  </Menu>
                  <Field invalid={invalid(`option:${index}`)} className="grow">
                    <Input
                      size="small"
                      label={`Option ${index + 1}`}
                      value={option.label}
                      onValueChange={(label) => updateOption(index, { label })}
                      maxLength={NAME_MAX_LENGTH}
                      autoComplete="off"
                      required
                      autoFocus={!option.id && index === options.length - 1}
                    />
                    <FieldError match={invalid(`option:${index}`)}>
                      {error(`option:${index}`)}
                    </FieldError>
                  </Field>
                  <IconButton
                    icon="close"
                    aria-label={`Remove option ${index + 1}`}
                    fillType="text"
                    color="container"
                    size="small"
                    onClick={() => removeOption(index)}
                  />
                </SortableOption>
              ))}
            </DragDropProvider>
            <Button
              fillType="text"
              startIcon="add"
              className="start"
              disabled={options.length >= MAX_OPTIONS}
              onClick={addOption}
            >
              Add option
            </Button>
            {property?.options.some((o) => !options.some((d) => d.id === o.id)) && (
              <Typography type="caption" className="muted">
                Removed options are taken off every task that has them.
              </Typography>
            )}
          </fieldset>
        )}

        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            {property ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </form>
    </>
  );
}

/**
 * One option's row, reordered by dragging its handle (or picking it up with
 * space and moving it with the arrow keys). `children` is the rest of the row.
 */
function SortableOption({
  id,
  index,
  name,
  children,
}: {
  id: string;
  index: number;
  /** For the handle's label and screen reader announcements. */
  name: string;
  children: ReactNode;
}) {
  const { ref, handleRef } = useSortable({ id, index, data: { name } });
  return (
    <div ref={ref} className="option-row">
      <button ref={handleRef} type="button" className="drag-handle" aria-label={`Reorder ${name}`}>
        <Icon name="drag_indicator" />
      </button>
      {children}
    </div>
  );
}

const nameOf = (entity: { data?: { name?: string } } | null) => entity?.data?.name ?? "the option";

/** Screen reader text for dragging, by option label rather than id. */
const OPTION_DRAG_ACCESSIBILITY = Accessibility.configure({
  screenReaderInstructions: {
    draggable:
      "To reorder, press space to pick up the option, use the arrow keys to move it, then press space again to drop it. Press escape to cancel.",
  },
  announcements: {
    dragstart: ({ operation: { source } }: DragStartEvent) => `Picked up ${nameOf(source)}.`,
    dragover: ({ operation: { source, target } }: DragOverEvent) =>
      source && isSortable(target) && source.id !== target.id
        ? `Moved ${nameOf(source)} to position ${target.index + 1}.`
        : undefined,
    dragend: ({ operation: { source }, canceled }: DragEndEvent) =>
      canceled ? `Cancelled moving ${nameOf(source)}.` : `Dropped ${nameOf(source)}.`,
  },
});

const dateDefaultItems = [
  { value: "none", label: "None" },
  ...DATE_DEFAULT_CHOICES.map(({ days, label }) => ({ value: String(days), label })),
];

/**
 * A default carried over to another type, where it still makes sense: text
 * to long text (and back, keeping the first line), and between the select
 * types. Anything else starts with no default.
 */
function convertDefault(value: PropertyValue | null, from: PropertyType, to: PropertyType) {
  if (value === null || from === to) return value;
  if (from === "long_text" && to === "text") return String(value).split("\n", 1)[0];
  if (from === "text" && to === "long_text") return value;
  if (from === "select" && to === "multi_select") return optionIds(value);
  if (from === "multi_select" && to === "select") return optionIds(value)[0] ?? null;
  return null;
}

/** A typed limit as a number, for the default's editor; null when empty or not a number. */
function finiteOrNull(text: string): number | null {
  const number = toNumber(text);
  return number !== null && Number.isFinite(number) ? number : null;
}

/** A typed limit as a number, or null when left empty. Not-a-number is left for the server to reject. */
function toNumber(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

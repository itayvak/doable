"use client";

import { useRef, useState, type FormEvent } from "react";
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
  IconButton,
  Input,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Select,
  SelectItem,
  Switch,
  Typography,
  type MaterialSymbol,
} from "anvilui";
import { saveProperty } from "@/app/actions/properties";
import {
  isSelectType,
  MAX_OPTIONS,
  defaultPrefix,
  NAME_MAX_LENGTH,
  OPTION_COLORS,
  PREFIX_MAX_LENGTH,
  PROPERTY_TYPE_INFO,
  PROPERTY_TYPES,
  switchableTypes,
  type OptionColor,
  type PropertyType,
  type TaskProperty,
} from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { IconPicker } from "./icon-picker";
import { OptionDot } from "./option-chip";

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
  // Null until edited: then it shows the default, which follows the name.
  const [prefix, setPrefix] = useState<string | null>(property?.prefix ?? null);
  const shownPrefix = prefix ?? (name.trim() ? defaultPrefix(name) : "");
  // Number properties: kept as typed, so a half-typed number isn't lost.
  const [min, setMin] = useState(property?.min?.toString() ?? "");
  const [max, setMax] = useState(property?.max?.toString() ?? "");
  const [options, setOptions] = useState<DraftOption[]>(
    () => property?.options.map((o) => ({ key: o.id, ...o })) ?? [],
  );

  const { run, pending, message, error, invalid, clear } = useAction(saveProperty, () =>
    onDone(name.trim()),
  );

  // An existing property can only switch to a type that stores values the same way.
  const typeChoices = property ? switchableTypes(property.type) : PROPERTY_TYPES;
  const typeItems = typeChoices.map((value) => ({ value, label: PROPERTY_TYPE_INFO[value].label }));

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run({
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
            onValueChange={(value) => value && setType(value)}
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
            {options.map((option, index) => (
              <div key={option.key} className="option-row">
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
              </div>
            ))}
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

/** A typed limit as a number, or null when left empty. Not-a-number is left for the server to reject. */
function toNumber(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

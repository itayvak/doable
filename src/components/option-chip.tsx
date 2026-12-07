"use client";

import { InputChip, type MaterialSymbol } from "anvilui";
import type { OptionColor, PropertyOption } from "@/lib/types";

/** A small colored circle for a select option. Colors are in globals.css. */
export function OptionDot({ color }: { color: OptionColor }) {
  return <span className="option-dot" data-option-color={color} aria-hidden />;
}

/** A select option shown as a tinted, read-only chip, with its property's icon. */
export function OptionChip({
  option,
  icon,
  propertyName,
  prefix,
}: {
  option: PropertyOption;
  icon?: MaterialSymbol;
  /** Shown on hover, so the chip says which property it belongs to. */
  propertyName?: string;
  /** Shown right before the label, like "Status: ". */
  prefix?: string;
}) {
  return (
    <InputChip
      size="small"
      startIcon={icon}
      title={propertyName}
      className="option-chip"
      data-option-color={option.color}
    >
      {prefix}
      {option.label}
    </InputChip>
  );
}

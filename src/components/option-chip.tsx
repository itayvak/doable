"use client";

import { InputChip } from "anvilui";
import type { OptionColor, PropertyOption } from "@/lib/types";

/** A small colored circle for a select option. Colors are in globals.css. */
export function OptionDot({ color }: { color: OptionColor }) {
  return <span className="option-dot" data-option-color={color} aria-hidden />;
}

/** A select option shown as a tinted, read-only chip. */
export function OptionChip({ option }: { option: PropertyOption }) {
  return (
    <InputChip size="small" className="option-chip" data-option-color={option.color}>
      {option.label}
    </InputChip>
  );
}

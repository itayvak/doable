// Shared by client components: how a property value reads on a chip.

import type { PropertyValue, TaskProperty } from "./types";

/**
 * A value as short text, in the viewer's locale: option labels for selects,
 * a formatted date or time, or the text itself.
 */
export function formatValue(property: TaskProperty, value: PropertyValue): string {
  switch (property.type) {
    case "number":
      return Number(value).toLocaleString();
    case "date":
      return new Date(`${value}T00:00`).toLocaleDateString(undefined, { dateStyle: "medium" });
    case "datetime":
      return new Date(String(value)).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    case "select":
    case "multi_select": {
      const ids = Array.isArray(value) ? value : [value];
      return property.options
        .filter((o) => ids.includes(o.id))
        .map((o) => o.label)
        .join(", ");
    }
    case "long_text":
      // The first line, as a preview.
      return String(value).split("\n", 1)[0];
    default:
      return String(value);
  }
}

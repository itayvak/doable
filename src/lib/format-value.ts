// Shared by client components: how a property value reads on a chip.

import { optionIds, type ChecklistItem, type PropertyValue, type TaskProperty } from "./types";

/**
 * A value as short text, in the viewer's locale: option labels for selects,
 * a formatted date or time, or the text itself.
 */
export function formatValue(property: TaskProperty, value: PropertyValue): string {
  switch (property.type) {
    case "number":
      return Number(value).toLocaleString();
    case "boolean":
      return value ? "Yes" : "No";
    case "date": {
      const date = new Date(`${value}T00:00`);
      return (
        (property.relativeDates && relativeDay(date)) ||
        date.toLocaleDateString(undefined, { dateStyle: "medium" })
      );
    }
    case "datetime": {
      const date = new Date(String(value));
      const day = property.relativeDates && relativeDay(date);
      if (day) return `${day}, ${date.toLocaleTimeString(undefined, { timeStyle: "short" })}`;
      return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    }
    case "select":
    case "multi_select": {
      const ids = optionIds(value);
      return property.options
        .filter((o) => ids.includes(o.id))
        .map((o) => o.label)
        .join(", ");
    }
    case "checklist": {
      // Progress, like "2/5".
      const items = (value as ChecklistItem[]).filter((item) => item.text.trim());
      return `${items.filter((item) => item.done).length}/${items.length}`;
    }
    case "long_text":
      // The first line, as a preview.
      return String(value).split("\n", 1)[0];
    default:
      return String(value);
  }
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A day near today in words: "Yesterday", "Today", "Tomorrow", the weekday
 * for the rest of this week ("Friday"), or "Next Tuesday" for next week.
 * Null for any other day, which is shown as a date.
 */
function relativeDay(date: Date): string | null {
  const today = new Date();
  const days = dayNumber(date) - dayNumber(today);
  if (days === -1) return "Yesterday";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return null;

  // Weeks start on the viewer's locale's first day (Sunday or Monday, mostly).
  const sinceWeekStart = (today.getDay() - firstDayOfWeek() + 7) % 7;
  const week = Math.floor((sinceWeekStart + days) / 7);
  const weekday = WEEKDAYS[date.getDay()];
  if (week === 0) return weekday;
  if (week === 1) return `Next ${weekday}`;
  return null;
}

/** Days since the epoch for a local calendar date, ignoring the time and daylight saving. */
function dayNumber(date: Date) {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

/** The first day of the week in the viewer's locale: 0 for Sunday, 1 for Monday. */
function firstDayOfWeek(): number {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    // 1–7 for Monday–Sunday. Older engines have a getter instead of the method.
    const firstDay = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
    if (firstDay) return firstDay % 7;
  } catch {
    // No navigator (on the server) or no week info: fall through.
  }
  return 0;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import {
  IconButton,
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
  Search,
  Typography,
  type MaterialSymbol,
} from "anvilui";

/** Shown before anything is typed: icons that suit task properties. */
const SUGGESTED: MaterialSymbol[] = [
  "notes", "tag", "calendar_today", "schedule", "event", "alarm", "timer", "hourglass_empty",
  "flag", "priority_high", "star", "bookmark", "label", "sell", "category", "folder",
  "work", "home", "person", "group", "location_on", "link", "attach_money", "shopping_cart",
  "fitness_center", "school", "favorite", "lightbulb", "bolt", "local_fire_department",
  "trending_up", "check_circle", "list", "checklist", "arrow_drop_down_circle", "repeat",
  "mood", "pets", "restaurant", "flight", "directions_car", "call", "mail", "chat",
  "code", "build", "palette", "music_note",
];

/** Most icons are shown for a search; type more to see the rest. */
const MAX_RESULTS = 120;

// The full list is ~65 KB, so it's only fetched once a picker opens.
let allIcons: Promise<readonly MaterialSymbol[]> | null = null;
const loadIcons = () =>
  (allIcons ??= import("@/lib/material-symbols").then((m) => m.MATERIAL_SYMBOLS));

/** A button showing the chosen icon; opens a searchable grid of every Material Symbol. */
export function IconPicker({
  value,
  onValueChange,
  label = "Icon",
}: {
  value: MaterialSymbol;
  onValueChange: (icon: MaterialSymbol) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [icons, setIcons] = useState<readonly MaterialSymbol[] | null>(null);

  useEffect(() => {
    if (open && !icons) loadIcons().then(setIcons);
  }, [open, icons]);

  const { shown, more } = useMemo(() => search(icons, query), [icons, query]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <IconButton
            icon={value}
            aria-label={`${label}: ${readable(value)}. Change`}
            fillType="outlined"
            color="container"
          />
        }
      />
      <PopoverPopup side="bottom" align="start" className="icon-picker">
        <PopoverTitle className="icon-picker-title">{label}</PopoverTitle>
        <Search
          aria-label="Search icons"
          placeholder="Search icons"
          color="container"
          value={query}
          onValueChange={setQuery}
        />
        <div className="icon-grid" role="listbox" aria-label="Icons">
          {shown.map((icon) => (
            <IconButton
              key={icon}
              icon={icon}
              aria-label={readable(icon)}
              title={readable(icon)}
              role="option"
              aria-selected={icon === value}
              fillType={icon === value ? "filled" : "text"}
              color={icon === value ? "tonal" : "container"}
              onClick={() => {
                onValueChange(icon);
                setOpen(false);
                setQuery("");
              }}
            />
          ))}
        </div>
        <Typography type="caption" className="muted" aria-live="polite">
          {query.trim() && !icons
            ? "Loading icons…"
            : query.trim() && shown.length === 0
              ? "No icons match."
              : more > 0
                ? `${more} more. Keep typing to narrow it down.`
                : !query.trim()
                  ? "Search to see all icons."
                  : null}
        </Typography>
      </PopoverPopup>
    </Popover>
  );
}

/** "calendar_today" → "calendar today". */
const readable = (icon: string) => icon.replaceAll("_", " ");

/** Icons whose name contains every typed word, names that start with the query first. */
function search(icons: readonly MaterialSymbol[] | null, query: string) {
  const words = query.trim().toLowerCase().split(/[\s_]+/).filter(Boolean);
  if (!words.length) return { shown: SUGGESTED, more: 0 };
  if (!icons) return { shown: [], more: 0 };

  const joined = words.join("_");
  const matches = icons.filter((icon) => words.every((word) => icon.includes(word)));
  matches.sort((a, b) => rank(a, joined) - rank(b, joined) || a.length - b.length);
  return { shown: matches.slice(0, MAX_RESULTS), more: Math.max(0, matches.length - MAX_RESULTS) };
}

function rank(icon: string, query: string) {
  if (icon === query) return 0;
  if (icon.startsWith(query)) return 1;
  if (icon.includes(query)) return 2;
  return 3;
}

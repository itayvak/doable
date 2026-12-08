"use client";

import { useEffect, useState } from "react";
import { FAB, Kbd, Tooltip } from "anvilui";
import type { TaskProperty } from "@/lib/types";
import { TaskSheet } from "./task-sheet";

/** Opening a page with this in the URL opens the sheet (the app's "New task" shortcut). */
const OPEN_PARAM = "new-task";

/** The floating "+" button and the sheet (or dialog) it opens to add a task. */
export function NewTaskSheet({ properties }: { properties: TaskProperty[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(OPEN_PARAM)) return;
    // Taken out of the URL, so reloading or going back doesn't open it again.
    url.searchParams.delete(OPEN_PARAM);
    window.history.replaceState(null, "", url);
    setOpen(true);
  }, []);

  // Q opens it, on any screen with a keyboard. Matched by the key's place
  // (KeyQ), so it works in any keyboard layout. Left alone while typing,
  // or while a dialog or menu is open and the key is theirs.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "KeyQ" || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      event.preventDefault();
      if (!event.repeat) setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Tooltip
        side="left"
        className="shortcut-tooltip"
        label={
          <>
            New task <Kbd>Q</Kbd>
          </>
        }
      >
        <FAB
          icon="add"
          aria-label="New task"
          aria-keyshortcuts="Q"
          className="fab-new-task"
          onClick={() => setOpen(true)}
        />
      </Tooltip>
      <TaskSheet open={open} onOpenChange={setOpen} properties={properties} />
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { BottomSheetTrigger, FAB } from "anvilui";
import type { TaskProperty } from "@/lib/types";
import { TaskSheet } from "./task-sheet";

/** Opening a page with this in the URL opens the sheet (the app's "New task" shortcut). */
const OPEN_PARAM = "new-task";

/** The floating "+" button and the sheet it opens to add a task. */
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

  return (
    <TaskSheet
      open={open}
      onOpenChange={setOpen}
      properties={properties}
      trigger={
        <BottomSheetTrigger
          render={<FAB icon="add" aria-label="New task" className="fab-new-task" />}
        />
      }
    />
  );
}

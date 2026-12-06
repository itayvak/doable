"use client";

import { useState } from "react";
import { BottomSheetTrigger, FAB } from "anvilui";
import type { TaskProperty } from "@/lib/types";
import { TaskSheet } from "./task-sheet";

/** The floating "+" button and the sheet it opens to add a task. */
export function NewTaskSheet({ properties }: { properties: TaskProperty[] }) {
  const [open, setOpen] = useState(false);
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

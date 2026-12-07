"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import {
  Card,
  CardContent,
  Checkbox,
  InputChip,
  List,
  ListItem,
  Typography,
} from "anvilui";
import { chipPrefix, optionIds, type PropertyValue, type Task, type TaskProperty } from "@/lib/types";
import { formatValue } from "@/lib/format-value";
import { useSetTaskDone } from "@/lib/use-set-task-done";
import { OptionChip } from "./option-chip";
import { TaskSheet } from "./task-sheet";

/** The tasks page: the user's tasks, with a checkbox each and their property values as chips. */
export function TaskList(props: { tasks: Task[]; properties: TaskProperty[] }) {
  return (
    <div className="page">
      <Typography type="h4" as="h1">
        Tasks
      </Typography>
      <Tasks {...props} />
    </div>
  );
}

function Tasks({ tasks, properties }: { tasks: Task[]; properties: TaskProperty[] }) {
  const setDone = useSetTaskDone();
  // Each task's checkbox, so the confetti bursts from the one that was ticked.
  const checkboxes = useRef(new Map<string, HTMLElement>());
  const [optimisticDone, setOptimisticDone] = useOptimistic(
    new Map(tasks.map((t) => [t.id, t.done])),
    (current, { id, done }: { id: string; done: boolean }) => new Map(current).set(id, done),
  );
  // Kept apart from `editOpen`, so the sheet's content stays put while it animates closed.
  const [editing, setEditing] = useState<Task | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const edit = (task: Task) => {
    setEditing(task);
    setEditOpen(true);
  };

  const toggle = (task: Task, done: boolean) => {
    startTransition(async () => {
      setOptimisticDone({ id: task.id, done });
      await setDone(task.id, done, checkboxes.current.get(task.id));
    });
  };

  if (tasks.length === 0) {
    return (
      <Card>
        <CardContent>No tasks yet. Add one with the + button.</CardContent>
      </Card>
    );
  }

  return (
    <>
      <List divided aria-label="Tasks" className="task-list">
        {tasks.map((task) => {
          const done = optimisticDone.get(task.id) ?? task.done;
          const chips = properties.flatMap((property) => {
            const value = task.values[property.id];
            return value === undefined ? [] : [valueChips(property, value)];
          });
          return (
            // Clicking anywhere on the row edits the task; the title is the
            // button for keyboard users. The checkbox only marks it done.
            <ListItem
              key={task.id}
              className={done ? "task-row task-done" : "task-row"}
              onClick={() => edit(task)}
              label={
                <button type="button" className="task-title" aria-label={`Edit ${task.title}`}>
                  {task.title}
                </button>
              }
              description={chips.length ? <span className="value-chips">{chips}</span> : undefined}
              start={
                <span className="task-check" onClick={(event) => event.stopPropagation()}>
                  <Checkbox
                    ref={(element) => {
                      if (element) checkboxes.current.set(task.id, element);
                      else checkboxes.current.delete(task.id);
                    }}
                    checked={done}
                    onCheckedChange={(checked) => toggle(task, checked)}
                    aria-label={`Done: ${task.title}`}
                  />
                </span>
              }
            />
          );
        })}
      </List>
      <TaskSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        properties={properties}
        task={editing}
      />
    </>
  );
}

/**
 * One property's value as chips, each led by the property's prefix: one per
 * chosen option, or one with the formatted value.
 */
function valueChips(property: TaskProperty, value: PropertyValue) {
  const prefix = chipPrefix(property);
  if (property.type === "select" || property.type === "multi_select") {
    const ids = optionIds(value);
    return property.options
      .filter((o) => ids.includes(o.id))
      .map((o) => (
        <OptionChip
          key={`${property.id}:${o.id}`}
          option={o}
          icon={property.icon}
          propertyName={property.name}
          prefix={prefix}
        />
      ));
  }
  return (
    <InputChip
      key={property.id}
      size="small"
      startIcon={property.icon}
      title={property.name}
      className="value-chip"
    >
      {/* Dates are formatted in the viewer's locale, which the server can't know. */}
      <span suppressHydrationWarning>
        {prefix}
        {formatValue(property, value)}
      </span>
    </InputChip>
  );
}

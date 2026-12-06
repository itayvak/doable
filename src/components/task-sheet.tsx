"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BottomSheet,
  BottomSheetClose,
  BottomSheetPopup,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Field,
  FieldError,
  Input,
  Typography,
  useSnackbar,
} from "anvilui";
import { createTask, deleteTask, restoreTask, updateTask } from "@/app/actions/tasks";
import { TITLE_MAX_LENGTH, type PropertyValue, type Task, type TaskProperty } from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { useSetTaskDone } from "@/lib/use-set-task-done";
import { PropertyChip } from "./property-chip";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  properties: TaskProperty[];
  /** The task to edit. Leave out to add a new one. */
  task?: Task | null;
  /** Rendered inside the sheet's root, e.g. a BottomSheetTrigger. */
  trigger?: ReactNode;
};

/**
 * The bottom sheet for adding a task, or editing one when `task` is given:
 * a title and a chip per property. The form starts fresh each time it opens.
 */
export function TaskSheet({ open, onOpenChange, properties, task, trigger }: Props) {
  // Remounts the form on every open, so it starts from `task` (or empty) and
  // without old errors. Kept until the next open, so it doesn't change while
  // the sheet animates closed.
  const [session, setSession] = useState(0);
  // Counted when `open` turns true, however it was opened (trigger or parent state).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      {trigger}
      {/* No visible title, so the sheet is named for screen readers here. */}
      <BottomSheetPopup aria-label={task ? "Edit task" : "New task"}>
        <TaskForm
          key={`${task?.id ?? "new"}:${session}`}
          properties={properties}
          task={task ?? undefined}
          onDone={() => onOpenChange(false)}
        />
      </BottomSheetPopup>
    </BottomSheet>
  );
}

function TaskForm({
  properties,
  task,
  onDone,
}: {
  properties: TaskProperty[];
  task?: Task;
  onDone: () => void;
}) {
  const snackbar = useSnackbar();
  const [title, setTitle] = useState(task?.title ?? "");
  const [values, setValues] = useState<Record<string, PropertyValue | null>>(task?.values ?? {});

  // Completing from the sheet saves straight away, like the checkbox in the list.
  const setTaskDone = useSetTaskDone();
  const [done, setDone] = useState(task?.done ?? false);
  const checkbox = useRef<HTMLElement>(null);
  const [deleting, setDeleting] = useState(false);
  const remove = async () => {
    if (!task) return;
    setDeleting(true);
    const result = await deleteTask(task.id);
    setDeleting(false);
    if (!result.ok) {
      snackbar.show({ message: result.message ?? "Couldn't delete the task." });
      return;
    }
    const { id } = task;
    // anvilui's action button doesn't close its snackbar (despite its docs), so Undo does.
    const snackbarId = snackbar.show({
      message: "Task deleted",
      action: {
        label: "Undo",
        onClick: async () => {
          snackbar.close(snackbarId);
          const restored = await restoreTask(id);
          if (!restored.ok) {
            snackbar.show({ message: restored.message ?? "Couldn't bring the task back." });
          }
        },
      },
    });
    onDone();
  };

  const toggleDone = async (next: boolean) => {
    if (!task) return;
    setDone(next);
    if (!(await setTaskDone(task.id, next, checkbox.current))) setDone(!next);
  };

  const { run, pending, message, error, invalid, clear } = useAction(
    (input: unknown) => (task ? updateTask(task.id, input) : createTask(input)),
    () => {
      snackbar.show({ message: task ? "Task saved" : "Task added" });
      onDone();
    },
  );

  const setValue = (id: string, value: PropertyValue | null) => {
    setValues((current) => ({ ...current, [id]: value }));
    revealed.add(id);
    clear(`prop:${id}`);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Only values for current properties, and none that are empty.
    const sent: Record<string, PropertyValue> = {};
    for (const property of properties) {
      const value = values[property.id];
      if (isEmpty(value)) continue;
      sent[property.id] = value!;
    }
    run({ title, values: sent });
  };

  // Properties not shown in the list wait behind a "more" chip, unless they have
  // a value or an error, so nothing set or missing is out of sight. Once shown,
  // a chip stays, so clearing its value doesn't make it vanish.
  const [showAll, setShowAll] = useState(false);
  const [revealed] = useState(
    () => new Set(properties.filter((p) => !isEmpty(task?.values[p.id])).map((p) => p.id)),
  );
  const shownProperties = properties.filter(
    (p) => showAll || p.showInList || revealed.has(p.id) || Boolean(invalid(`prop:${p.id}`)),
  );
  const hiddenCount = properties.length - shownProperties.length;

  const propertyErrors = properties.flatMap((p) => {
    const message = error(`prop:${p.id}`);
    return message ? [{ id: p.id, message }] : [];
  });

  return (
    <>
      <form className="sheet-form" onSubmit={submit}>
        <div className="title-row">
          {task && (
            <Checkbox
              ref={checkbox}
              checked={done}
              onCheckedChange={toggleDone}
              aria-label="Done"
            />
          )}
          <Field invalid={invalid("title")} className="grow">
            <Input
              label={task ? "Edit task" : "New task"}
              value={title}
              onValueChange={(value) => {
                setTitle(value);
                clear("title");
              }}
              maxLength={TITLE_MAX_LENGTH}
              autoComplete="off"
              required
              autoFocus={!task}
            />
            <FieldError match={invalid("title")}>{error("title")}</FieldError>
          </Field>
        </div>

        {properties.length > 0 ? (
          <div className="property-chips" role="group" aria-label="Properties">
            {shownProperties.map((property) => (
              <PropertyChip
                key={property.id}
                property={property}
                value={values[property.id] ?? null}
                onChange={(value) => setValue(property.id, value)}
                invalid={invalid(`prop:${property.id}`)}
              />
            ))}
            {hiddenCount > 0 && (
              <Chip
                type="button"
                size="small"
                startIcon="more_horiz"
                className="property-chip more-chip"
                aria-label={`Show ${hiddenCount} more ${hiddenCount === 1 ? "property" : "properties"}`}
                title="More properties"
                onClick={() => setShowAll(true)}
              />
            )}
          </div>
        ) : (
          <Typography type="caption" className="muted">
            Want due dates, tags or priorities?{" "}
            <Link href="/properties" onClick={onDone}>
              Add properties
            </Link>
            .
          </Typography>
        )}

        {properties.some((p) => p.required) && (
          <Typography type="caption" className="muted">
            * Required
          </Typography>
        )}

        {propertyErrors.map(({ id, message }) => (
          <Typography key={id} type="caption" className="error-text" role="alert">
            {message}
          </Typography>
        ))}

        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <div className="sheet-actions">
          {task && (
            <Button
              fillType="text"
              color="error"
              startIcon="delete"
              className="push-start"
              loading={deleting}
              disabled={pending}
              onClick={remove}
            >
              Delete
            </Button>
          )}
          <BottomSheetClose render={<Button fillType="text" />}>Cancel</BottomSheetClose>
          <Button type="submit" startIcon={task ? "check" : "add"} loading={pending}>
            {task ? "Save" : "Add task"}
          </Button>
        </div>
      </form>
    </>
  );
}

function isEmpty(value: PropertyValue | null | undefined) {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
  );
}

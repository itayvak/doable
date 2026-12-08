"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BottomSheet,
  BottomSheetPopup,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogPopup,
  Field,
  FieldError,
  Input,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Typography,
  useSnackbar,
} from "anvilui";
import { createTask, deleteTask, restoreTask, updateTask } from "@/app/actions/tasks";
import {
  isEmptyValue,
  TITLE_MAX_LENGTH,
  type ActionResult,
  type PropertyValue,
  type Task,
  type TaskInput,
  type TaskProperty,
} from "@/lib/types";
import { defaultValues } from "@/lib/default-values";
import { useNarrow } from "@/lib/use-narrow";
import { useSetTaskDone } from "@/lib/use-set-task-done";
import { PropertyChip } from "./property-chip";
import { useRtlTasks } from "./rtl-tasks";
import { useWorkspace } from "./workspaces";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  properties: TaskProperty[];
  /** The task to edit. Leave out to add a new one. */
  task?: Task | null;
  /** A new task's values to start with, over the properties' defaults. Null clears one. */
  values?: Record<string, PropertyValue | null>;
};

/** What was sent when a save failed, to put back in the form with its errors. */
type Draft = { taskId?: string; input: TaskInput; result: ActionResult };

/**
 * The bottom sheet (a dialog on wide screens) for adding a task, or editing
 * one when `task` is given: a title and a chip per property. The form starts
 * fresh each time it opens.
 *
 * Saving closes the sheet straight away and saves in the background, with a
 * snackbar once it's done. If it fails, the sheet opens again with what was
 * entered and the errors.
 */
export function TaskSheet({ open, onOpenChange, properties, task, values }: Props) {
  const snackbar = useSnackbar();
  const { workspace } = useWorkspace();
  // Remounts the form on every open, so it starts from `task` (or empty) and
  // without old errors. Kept until the next open, so it doesn't change while
  // the sheet animates closed.
  const [session, setSession] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Counted when `open` turns true, however it was opened (trigger or parent state).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
    // A draft is only for the open right after its save failed.
    else setDraft(null);
  }

  // Where the sheet is when a background save finishes.
  const latest = useRef({ open, taskId: task?.id });
  useEffect(() => {
    latest.current = { open, taskId: task?.id };
  }, [open, task?.id]);

  const save = async (input: TaskInput) => {
    const taskId = task?.id;
    onOpenChange(false);
    let result: ActionResult;
    try {
      result = await (taskId ? updateTask(taskId, input) : createTask(workspace.id, input));
    } catch {
      result = { ok: false, message: "Couldn't reach the server. Check your connection and try again." };
    }
    if (result.ok) {
      snackbar.show({ message: taskId ? "Task saved" : "Task added" });
      return;
    }
    // Reopen with the draft, unless the sheet is in use for something else by now.
    if (!latest.current.open && latest.current.taskId === taskId) {
      setDraft({ taskId, input, result });
      onOpenChange(true);
    } else {
      snackbar.show({
        message: result.message ?? (taskId ? "Couldn't save the task." : "Couldn't add the task."),
      });
    }
  };

  // Like saving: closes straight away, then deletes in the background.
  const remove = async () => {
    if (!task) return;
    const { id } = task;
    onOpenChange(false);
    let result: ActionResult;
    try {
      result = await deleteTask(id);
    } catch {
      result = { ok: false, message: "Couldn't reach the server. Check your connection and try again." };
    }
    if (!result.ok) {
      snackbar.show({ message: result.message ?? "Couldn't delete the task." });
      return;
    }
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
  };

  const narrow = useNarrow();
  const form = (
    <TaskForm
      key={`${task?.id ?? "new"}:${session}`}
      properties={properties}
      task={task ?? undefined}
      values={values}
      draft={draft?.taskId === task?.id ? draft : null}
      onSave={save}
      onDelete={remove}
      onDone={() => onOpenChange(false)}
    />
  );
  // No visible title, so the sheet or dialog is named for screen readers here.
  const label = task ? "Edit task" : "New task";

  return narrow ? (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetPopup aria-label={label}>{form}</BottomSheetPopup>
    </BottomSheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup aria-label={label} className="task-dialog">
        {form}
      </DialogPopup>
    </Dialog>
  );
}

function TaskForm({
  properties,
  task,
  values: startValues,
  draft,
  onSave,
  onDelete,
  onDone,
}: {
  properties: TaskProperty[];
  task?: Task;
  values?: Record<string, PropertyValue | null>;
  /** A failed save's input and errors, to start from instead of `task`. */
  draft: Draft | null;
  onSave: (input: TaskInput) => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const { rtlTasks } = useRtlTasks();
  const [title, setTitle] = useState(draft?.input.title ?? task?.title ?? "");
  // A new task starts with each property's default, unless it's given values.
  const [values, setValues] = useState<Record<string, PropertyValue | null>>(
    () => draft?.input.values ?? task?.values ?? { ...defaultValues(properties), ...startValues },
  );

  // Completing from the sheet saves straight away, like the checkbox in the list.
  const setTaskDone = useSetTaskDone();
  const [done, setDone] = useState(task?.done ?? false);
  const checkbox = useRef<HTMLElement>(null);

  const toggleDone = async (next: boolean) => {
    if (!task) return;
    setDone(next);
    if (!(await setTaskDone(task.id, next, checkbox.current))) setDone(!next);
  };

  // Errors from the client-side check below, or from a failed save (the draft).
  const [result, setResult] = useState<ActionResult | null>(draft?.result ?? null);
  const errors = result && !result.ok ? (result.errors ?? {}) : {};
  const message = result && !result.ok ? result.message : undefined;
  const error = (name: string) => errors[name];
  const invalid = (name: string) => (errors[name] ? true : undefined);
  /** Clears one field's error (and the form message) after an edit. */
  const clear = (name: string) => {
    if (result && !result.ok && (result.errors?.[name] || result.message)) {
      setResult({ ...result, message: undefined, errors: { ...result.errors, [name]: undefined } });
    }
  };

  const setValue = (id: string, value: PropertyValue | null) => {
    setValues((current) => ({ ...current, [id]: value }));
    revealed.add(id);
    clear(`prop:${id}`);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Only values for current properties, and none that are empty. Missing
    // required ones are caught here, without a round trip; the server checks again.
    const sent: Record<string, PropertyValue> = {};
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = "Enter a title.";
    for (const property of properties) {
      const value = values[property.id];
      if (isEmptyValue(value)) {
        if (property.required) errors[`prop:${property.id}`] = `${property.name} is required.`;
        continue;
      }
      sent[property.id] = value!;
    }
    if (Object.keys(errors).length) return setResult({ ok: false, errors });
    onSave({ title, values: sent });
  };

  // Properties not shown in the list wait in a "more" menu, unless they have a
  // value or an error, so nothing set or missing is out of sight. Picking one
  // from the menu adds its chip, already open. Once shown, a chip stays, so
  // clearing its value doesn't make it vanish.
  const [revealed] = useState(
    () => new Set(properties.filter((p) => !isEmptyValue(values[p.id])).map((p) => p.id)),
  );
  const [picked, setPicked] = useState<string | null>(null);
  // Set while the menu closes after a pick, so focus isn't pulled back to the menu's chip.
  const picking = useRef(false);
  const isShown = (p: TaskProperty) =>
    p.showInList || revealed.has(p.id) || p.id === picked || Boolean(invalid(`prop:${p.id}`));
  const shownProperties = properties.filter(isShown);
  const hiddenProperties = properties.filter((p) => !isShown(p));
  const reveal = (id: string) => {
    revealed.add(id);
    picking.current = true;
    setPicked(id);
  };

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
              dir={rtlTasks ? "rtl" : undefined}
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
          <div
            className="property-chips"
            data-rtl={rtlTasks || undefined}
            role="group"
            aria-label="Properties"
          >
            {shownProperties.map((property) => (
              <PropertyChip
                key={property.id}
                property={property}
                value={values[property.id] ?? null}
                onChange={(value) => setValue(property.id, value)}
                invalid={invalid(`prop:${property.id}`)}
                defaultOpen={property.id === picked}
              />
            ))}
            {hiddenProperties.length > 0 && (
              <Menu>
                <MenuTrigger
                  render={
                    <Chip
                      type="button"
                      size="small"
                      startIcon="more_horiz"
                      className="property-chip more-chip"
                      aria-label={`${hiddenProperties.length} more ${hiddenProperties.length === 1 ? "property" : "properties"}`}
                      title="More properties"
                    />
                  }
                />
                {/* The picked property's chip opens in its place, so focus goes there, not back here. */}
                <MenuPopup
                  align="start"
                  finalFocus={() => {
                    const returnFocus = !picking.current;
                    picking.current = false;
                    return returnFocus;
                  }}
                >
                  {hiddenProperties.map((property) => (
                    <MenuItem
                      key={property.id}
                      startIcon={property.icon}
                      onClick={() => reveal(property.id)}
                    >
                      {property.required ? `${property.name} *` : property.name}
                    </MenuItem>
                  ))}
                </MenuPopup>
              </Menu>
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
              onClick={onDelete}
            >
              Delete
            </Button>
          )}
          <Button fillType="text" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" startIcon={task ? "check" : "add"}>
            {task ? "Save" : "Add task"}
          </Button>
        </div>
      </form>
    </>
  );
}

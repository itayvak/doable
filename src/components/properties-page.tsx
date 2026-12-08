"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Accessibility, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/dom";
import { SortableKeyboardPlugin } from "@dnd-kit/dom/sortable";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import {
  Button,
  Card,
  CardContent,
  ContextMenu,
  ContextMenuTrigger,
  Dialog,
  DialogActions,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
  HoldButton,
  Icon,
  IconButton,
  List,
  ListItem,
  Menu,
  MenuGroup,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Typography,
  useSnackbar,
} from "anvilui";
import { deleteProperty, reorderProperties } from "@/app/actions/properties";
import { formatRange, MAX_PROPERTIES, PROPERTY_TYPE_INFO, type TaskProperty } from "@/lib/types";
import { PropertyForm } from "./property-form";
import { useWorkspace } from "./workspaces";

type Task = { kind: "create" } | { kind: "edit" | "delete"; property: TaskProperty };

/** The properties page: the user's task properties, with create, edit, reorder and delete. */
export function PropertiesPage({ properties }: { properties: TaskProperty[] }) {
  const snackbar = useSnackbar();
  // Kept apart from `open`, so the dialog's content stays put while it animates closed.
  const [task, setTask] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);

  const start = (next: Task) => {
    setTask(next);
    setOpen(true);
  };
  const finish = (message: string) => {
    setOpen(false);
    snackbar.show({ message });
  };

  // The order while a row is being dragged, until it's saved.
  const [dragIds, setDragIds] = useState<string[] | null>(null);
  const { workspace } = useWorkspace();
  // A saved order shows at once, and falls back if saving it fails.
  const [ordered, setOrdered] = useOptimistic(properties, (current, ids: string[]) =>
    ids.flatMap((id) => current.find((property) => property.id === id) ?? []),
  );
  const [, startTransition] = useTransition();
  const reorder = (ids: string[]) =>
    startTransition(async () => {
      setOrdered(ids);
      // Part of the transition, so a dropped row stays put until the saved order replaces it.
      setDragIds(null);
      const result = await reorderProperties(workspace.id, ids);
      if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't move the property." });
    });
  const move = (index: number, by: -1 | 1) => {
    const ids = ordered.map((property) => property.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorder(ids);
  };

  const shown = dragIds
    ? dragIds.flatMap((id) => ordered.find((property) => property.id === id) ?? [])
    : ordered;
  const visibleCount = shown.filter((property) => property.showInList).length;

  return (
    <div className="page">
      <div className="section-header">
        <Typography type="h4" as="h1" className="page-title grow">
          Task Properties
        </Typography>
        <Button
          startIcon="add"
          disabled={properties.length >= MAX_PROPERTIES}
          onClick={() => start({ kind: "create" })}
        >
          New property
        </Button>
      </div>

      {properties.length === 0 ? (
        <Card>
          <CardContent>
            No properties yet. Tasks only have a title until you add some.
          </CardContent>
        </Card>
      ) : (
        <DragDropProvider
          plugins={(defaults) => [...defaults, DRAG_ACCESSIBILITY]}
          onDragStart={() => setDragIds(ordered.map((property) => property.id))}
          onDragOver={(event) => {
            const { source, target } = event.operation;
            if (!source || !target || source.id === target.id) return;
            setDragIds((ids) => {
              if (!ids) return ids;
              const from = ids.indexOf(String(source.id));
              const to = ids.indexOf(String(target.id));
              if (from === -1 || to === -1) return ids;
              const next = [...ids];
              next.splice(to, 0, ...next.splice(from, 1));
              return next;
            });
          }}
          onDragEnd={(event) => {
            const before = ordered.map((property) => property.id);
            if (!event.canceled && dragIds && dragIds.join() !== before.join()) reorder(dragIds);
            else setDragIds(null);
          }}
        >
          <List divided aria-label="Task properties">
            {shown.map((property, index) => (
              <PropertyRow
                key={property.id}
                property={property}
                // Visible properties always come before hidden ones, so each sorts within its own group.
                index={property.showInList ? index : index - visibleCount}
                actions={
                  <>
                    <MenuGroup>
                      <MenuItem startIcon="edit" onClick={() => start({ kind: "edit", property })}>
                        Edit
                      </MenuItem>
                      <MenuItem
                        startIcon="arrow_upward"
                        disabled={shown[index - 1]?.showInList !== property.showInList}
                        onClick={() => move(index, -1)}
                      >
                        Move up
                      </MenuItem>
                      <MenuItem
                        startIcon="arrow_downward"
                        disabled={shown[index + 1]?.showInList !== property.showInList}
                        onClick={() => move(index, 1)}
                      >
                        Move down
                      </MenuItem>
                    </MenuGroup>
                    <MenuGroup>
                      <MenuItem
                        startIcon="delete"
                        onClick={() => start({ kind: "delete", property })}
                      >
                        Delete
                      </MenuItem>
                    </MenuGroup>
                  </>
                }
              />
            ))}
          </List>
        </DragDropProvider>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="dialog-form">
          {task?.kind === "create" && (
            <PropertyForm onDone={(name) => finish(`Created ${name}`)} />
          )}
          {task?.kind === "edit" && (
            <PropertyForm
              key={task.property.id}
              property={task.property}
              onDone={(name) => finish(`Saved ${name}`)}
            />
          )}
          {task?.kind === "delete" && (
            <DeleteProperty
              property={task.property}
              onDone={() => finish(`Deleted ${task.property.name}`)}
            />
          )}
        </DialogPopup>
      </Dialog>
    </div>
  );
}

const nameOf = (entity: { data?: { name?: string } } | null) => entity?.data?.name ?? "the property";

/** Screen reader text for dragging, by property name rather than id. */
const DRAG_ACCESSIBILITY = Accessibility.configure({
  screenReaderInstructions: {
    draggable:
      "To reorder, press space to pick up the property, use the arrow keys to move it, then press space again to drop it. Press escape to cancel.",
  },
  announcements: {
    dragstart: ({ operation: { source } }: DragStartEvent) => `Picked up ${nameOf(source)}.`,
    dragover: ({ operation: { source, target } }: DragOverEvent) =>
      source && isSortable(target) && source.id !== target.id
        ? `Moved ${nameOf(source)} to position ${target.index + 1}.`
        : undefined,
    dragend: ({ operation: { source }, canceled }: DragEndEvent) =>
      canceled ? `Cancelled moving ${nameOf(source)}.` : `Dropped ${nameOf(source)}.`,
  },
});

/**
 * One property: drag its handle to reorder (or pick it up with space), and its
 * actions on right-click (long-press on touch) anywhere on the row or from ⋮.
 */
function PropertyRow({
  property,
  index,
  actions,
}: {
  property: TaskProperty;
  index: number;
  actions: ReactNode;
}) {
  const group = property.showInList ? "visible" : "hidden";
  const { ref, handleRef } = useSortable({
    id: property.id,
    index,
    group,
    // Rows only swap places with rows of the same group.
    type: group,
    accept: group,
    data: { name: property.name },
    // No optimistic sorting: it moves the row out of its <li>. The page reorders
    // the rows itself as the drag goes over them.
    plugins: [SortableKeyboardPlugin],
  });

  return (
    <ContextMenu>
      <ListItem
        ref={ref}
        label={property.name}
        description={<PropertySubtitle property={property} />}
        start={
          <span className="property-row-start">
            <button
              ref={handleRef}
              type="button"
              className="drag-handle"
              aria-label={`Reorder ${property.name}`}
              // Keep a long press on the handle from opening the row's menu.
              onTouchStart={(event) => event.stopPropagation()}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <Icon name="drag_indicator" />
            </button>
            <Icon name={property.icon} />
          </span>
        }
        render={<ContextMenuTrigger />}
        end={
          <Menu>
            <MenuTrigger
              render={
                <IconButton
                  icon="more_vert"
                  aria-label={`Actions for ${property.name}`}
                  fillType="text"
                  color="container"
                />
              }
            />
            <MenuPopup align="end">{actions}</MenuPopup>
          </Menu>
        }
      />
      <MenuPopup>{actions}</MenuPopup>
    </ContextMenu>
  );
}

/** The property's type (and a number's range), then small icons for Required and Hidden (named for screen readers). */
function PropertySubtitle({ property }: { property: TaskProperty }) {
  const range = formatRange(property.min, property.max);
  return (
    <span className="property-subtitle">
      {PROPERTY_TYPE_INFO[property.type].label}
      {range && ` · ${range}`}
      {property.required && (
        <span className="subtitle-flag" title="Required">
          <Icon name="asterisk" aria-hidden />
          <span className="visually-hidden">, required</span>
        </span>
      )}
      {!property.showInList && (
        <span className="subtitle-flag" title="Hidden from the list">
          <Icon name="visibility_off" aria-hidden />
          <span className="visually-hidden">, hidden from the list</span>
        </span>
      )}
    </span>
  );
}

function DeleteProperty({ property, onDone }: { property: TaskProperty; onDone: () => void }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  const confirm = async () => {
    setPending(true);
    const result = await deleteProperty(property.id);
    setPending(false);
    if (result.ok) onDone();
    else setMessage(result.message ?? "Couldn't delete the property.");
  };

  return (
    <>
      <DialogTitle>Delete {property.name}?</DialogTitle>
      <DialogDescription>
        Every task loses its {property.name} value. This can&apos;t be undone.
      </DialogDescription>
      {message && (
        <Card color="error" role="alert">
          <CardContent>{message}</CardContent>
        </Card>
      )}
      <DialogActions>
        <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
        <HoldButton color="error" startIcon="delete" disabled={pending} onConfirm={confirm}>
          Hold to delete
        </HoldButton>
      </DialogActions>
    </>
  );
}

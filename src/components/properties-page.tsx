"use client";

import { useState } from "react";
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
import { deleteProperty, moveProperty } from "@/app/actions/properties";
import { MAX_PROPERTIES, PROPERTY_TYPE_INFO, type TaskProperty } from "@/lib/types";
import { PropertyForm } from "./property-form";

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
  const move = async (property: TaskProperty, direction: "up" | "down") => {
    const result = await moveProperty(property.id, direction);
    if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't move the property." });
  };

  return (
    <div className="page">
      <div className="section-header">
        <div className="grow">
          <Typography type="h4" as="h1">
            Task Properties
          </Typography>
        </div>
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
        <List divided aria-label="Task properties">
          {properties.map((property, index) => {
            const items = (
              <>
                <MenuGroup>
                  <MenuItem startIcon="edit" onClick={() => start({ kind: "edit", property })}>
                    Edit
                  </MenuItem>
                  <MenuItem
                    startIcon="arrow_upward"
                    disabled={properties[index - 1]?.showInList !== property.showInList}
                    onClick={() => move(property, "up")}
                  >
                    Move up
                  </MenuItem>
                  <MenuItem
                    startIcon="arrow_downward"
                    disabled={properties[index + 1]?.showInList !== property.showInList}
                    onClick={() => move(property, "down")}
                  >
                    Move down
                  </MenuItem>
                </MenuGroup>
                <MenuGroup>
                  <MenuItem startIcon="delete" onClick={() => start({ kind: "delete", property })}>
                    Delete
                  </MenuItem>
                </MenuGroup>
              </>
            );
            // The same actions on right-click (long-press on touch) anywhere on the row,
            // and from the ⋮ button for keyboard users.
            return (
              <ContextMenu key={property.id}>
                <ListItem
                  label={property.name}
                  description={<PropertySubtitle property={property} />}
                  start={<Icon name={property.icon} />}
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
                      <MenuPopup align="end">{items}</MenuPopup>
                    </Menu>
                  }
                />
                <MenuPopup>{items}</MenuPopup>
              </ContextMenu>
            );
          })}
        </List>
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

/** The property's type, then small icons for Required and Hidden (named for screen readers). */
function PropertySubtitle({ property }: { property: TaskProperty }) {
  return (
    <span className="property-subtitle">
      {PROPERTY_TYPE_INFO[property.type].label}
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

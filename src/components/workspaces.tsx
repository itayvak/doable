"use client";

import { createContext, use, useState, type FormEvent } from "react";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogClose,
  DialogPopup,
  DialogTitle,
  Field,
  FieldError,
  Input,
  Typography,
  type MaterialSymbol,
} from "anvilui";
import { createWorkspace } from "@/app/actions/workspaces";
import { DEFAULT_WORKSPACE_ICON, NAME_MAX_LENGTH, type Workspace } from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { IconPicker } from "./icon-picker";

const WorkspaceContext = createContext<{
  /** The workspace this browser shows. */
  workspace: Workspace;
  /** All of the user's workspaces, in order. */
  workspaces: Workspace[];
  /** Opens the dialog that creates a workspace. */
  openCreate: () => void;
} | null>(null);

export function useWorkspace() {
  const context = use(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}

/**
 * Gives the app the current workspace and the user's others, and holds the
 * dialog that creates one. Creating (like switching) goes to the new
 * workspace's All Tasks, which remounts the app, closing the dialog.
 */
export function WorkspaceProvider({
  workspace,
  workspaces,
  children,
}: {
  workspace: Workspace;
  workspaces: Workspace[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Changes on every open, so the form starts over.
  const [formKey, setFormKey] = useState(0);
  const openCreate = () => {
    setFormKey((key) => key + 1);
    setOpen(true);
  };

  return (
    <WorkspaceContext value={{ workspace, workspaces, openCreate }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="dialog-form">
          <WorkspaceForm key={formKey} />
        </DialogPopup>
      </Dialog>
    </WorkspaceContext>
  );
}

/** Creates a workspace, which starts empty: no tasks, properties or views. */
function WorkspaceForm() {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<MaterialSymbol>(DEFAULT_WORKSPACE_ICON);
  // On success the action redirects, so this only sees errors.
  const { run, pending, message, error, invalid, clear } = useAction(createWorkspace);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run({ name, icon });
  };

  return (
    <>
      <DialogTitle>New workspace</DialogTitle>
      <form className="form" onSubmit={submit}>
        <div className="name-row">
          <IconPicker
            value={icon}
            onValueChange={(value) => {
              setIcon(value);
              clear("icon");
            }}
          />
          <Field invalid={invalid("name")} className="grow">
            <Input
              label="Name"
              value={name}
              onValueChange={(value) => {
                setName(value);
                clear("name");
              }}
              maxLength={NAME_MAX_LENGTH}
              autoComplete="off"
              required
              autoFocus
            />
            <FieldError match={invalid("name")}>{error("name")}</FieldError>
          </Field>
        </div>
        {error("icon") && (
          <Typography type="caption" className="error-text" role="alert">
            {error("icon")}
          </Typography>
        )}
        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            Create
          </Button>
        </DialogActions>
      </form>
    </>
  );
}

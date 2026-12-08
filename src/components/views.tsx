"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  use,
  useOptimistic,
  useState,
  useTransition,
  type FormEvent,
  type ReactElement,
} from "react";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
  Field,
  FieldError,
  Input,
  Menu,
  MenuGroup,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  Typography,
  useSnackbar,
  type MaterialSymbol,
} from "anvilui";
import { createView, deleteView, reorderViews, updateView } from "@/app/actions/views";
import {
  DEFAULT_VIEW_ICON,
  NAME_MAX_LENGTH,
  type ActionResult,
  type TaskView,
  type ViewInput,
  type ViewLayout,
} from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { IconPicker } from "./icon-picker";
import { useWorkspace } from "./workspaces";

type Editing = { kind: "create" } | { kind: "edit" | "delete"; view: TaskView };

const ViewsContext = createContext<{
  /** The user's views, in their order. */
  views: TaskView[];
  /** Opens the dialog to create a view, or to edit or delete one. */
  open: (editing: Editing) => void;
  /** Moves a view one place up or down. */
  move: (id: string, by: -1 | 1) => void;
} | null>(null);

export function useViews() {
  const context = use(ViewsContext);
  if (!context) throw new Error("useViews must be used inside ViewsProvider");
  return context;
}

/**
 * Gives the sidebar and the pages the user's views, and holds the dialog that
 * creates, edits and deletes them. A new view opens once it's created.
 */
export function ViewsProvider({ views, children }: { views: TaskView[]; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const snackbar = useSnackbar();
  const { workspace } = useWorkspace();
  // Kept apart from `dialogOpen`, so the dialog's content stays put while it animates closed.
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // A moved view shows in its new place at once, and falls back if saving fails.
  const [ordered, setOrdered] = useOptimistic(views, (current, ids: string[]) =>
    ids.flatMap((id) => current.find((view) => view.id === id) ?? []),
  );
  const [, startTransition] = useTransition();
  const move = (id: string, by: -1 | 1) => {
    const ids = ordered.map((view) => view.id);
    const index = ids.indexOf(id);
    if (index === -1 || !ids[index + by]) return;
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    startTransition(async () => {
      setOrdered(ids);
      const result = await reorderViews(workspace.id, ids);
      if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't move the view." });
    });
  };

  const open = (next: Editing) => {
    setEditing(next);
    setDialogOpen(true);
  };
  const finish = (message: string) => {
    setDialogOpen(false);
    snackbar.show({ message });
  };

  return (
    <ViewsContext value={{ views: ordered, open, move }}>
      {children}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogPopup className="dialog-form">
          {editing?.kind === "create" && (
            <ViewForm
              onDone={(name, id) => {
                finish(`Created ${name}`);
                if (id) router.push(`/views/${id}`);
              }}
            />
          )}
          {editing?.kind === "edit" && (
            <ViewForm key={editing.view.id} view={editing.view} onDone={(name) => finish(`Saved ${name}`)} />
          )}
          {editing?.kind === "delete" && (
            <DeleteView
              view={editing.view}
              onDone={() => {
                finish(`Deleted ${editing.view.name}`);
                if (pathname === `/views/${editing.view.id}`) router.push("/");
              }}
            />
          )}
        </DialogPopup>
      </Dialog>
    </ViewsContext>
  );
}

/**
 * A view's actions in a menu: edit and delete, and with `reorder`, move up and
 * down. `onBeforeOpen` runs before a dialog opens, e.g. to close the drawer.
 */
export function ViewMenu({
  view,
  trigger,
  reorder = false,
  align = "start",
  onBeforeOpen,
}: {
  view: TaskView;
  trigger: ReactElement;
  reorder?: boolean;
  align?: "start" | "end";
  onBeforeOpen?: () => void;
}) {
  const { views, open, move } = useViews();
  const index = views.findIndex((v) => v.id === view.id);
  const start = (kind: "edit" | "delete") => {
    onBeforeOpen?.();
    open({ kind, view });
  };

  return (
    <Menu>
      <MenuTrigger render={trigger} />
      <MenuPopup align={align}>
        <MenuGroup>
          <MenuItem startIcon="edit" onClick={() => start("edit")}>
            Edit
          </MenuItem>
          {reorder && (
            <>
              <MenuItem startIcon="arrow_upward" disabled={index <= 0} onClick={() => move(view.id, -1)}>
                Move up
              </MenuItem>
              <MenuItem
                startIcon="arrow_downward"
                disabled={index === -1 || index === views.length - 1}
                onClick={() => move(view.id, 1)}
              >
                Move down
              </MenuItem>
            </>
          )}
        </MenuGroup>
        <MenuGroup>
          <MenuItem startIcon="delete" onClick={() => start("delete")}>
            Delete
          </MenuItem>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

/** Creates a view, or edits its name, icon and layout when `view` is given. Goes inside a DialogPopup. */
function ViewForm({ view, onDone }: { view?: TaskView; onDone: (name: string, id?: string) => void }) {
  const [name, setName] = useState(view?.name ?? "");
  const [icon, setIcon] = useState<MaterialSymbol>(view?.icon ?? DEFAULT_VIEW_ICON);
  const [layout, setLayout] = useState<ViewLayout>(view?.layout ?? "list");
  const [showCount, setShowCount] = useState(view?.showCount ?? false);
  const { workspace } = useWorkspace();

  const save = (input: ViewInput): Promise<ActionResult | { ok: true; id: string }> =>
    view ? updateView(view.id, input) : createView(workspace.id, input);
  const { run, pending, message, error, invalid, clear } = useAction(save, (result) =>
    onDone(name.trim(), "id" in result ? result.id : undefined),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run({ name, icon, layout, showCount });
  };

  return (
    <>
      <DialogTitle>{view ? "Edit view" : "New view"}</DialogTitle>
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
        <div className="layout-field">
          <Typography type="caption" className="muted" id="view-layout-label">
            Layout
          </Typography>
          <ToggleGroup
            aria-labelledby="view-layout-label"
            value={layout}
            onValueChange={(value) => {
              setLayout(value);
              clear("layout");
            }}
          >
            <ToggleGroupItem value="list" startIcon="view_list">
              List
            </ToggleGroupItem>
            <ToggleGroupItem value="board" startIcon="view_kanban">
              Board
            </ToggleGroupItem>
          </ToggleGroup>
          <Typography type="caption" className="muted">
            {layout === "board"
              ? "A column for each value of a property, chosen with Group by. Drag tasks between columns to change it."
              : "One list of tasks, which can be grouped by a property."}
          </Typography>
          {error("layout") && (
            <Typography type="caption" className="error-text" role="alert">
              {error("layout")}
            </Typography>
          )}
        </div>
        <label className="switch-row">
          <span>
            Show task count
          </span>
          <Switch checked={showCount} onCheckedChange={setShowCount} />
        </label>
        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            {view ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </form>
    </>
  );
}

function DeleteView({ view, onDone }: { view: TaskView; onDone: () => void }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  const confirm = async () => {
    setPending(true);
    const result = await deleteView(view.id);
    setPending(false);
    if (result.ok) onDone();
    else setMessage(result.message ?? "Couldn't delete the view.");
  };

  return (
    <>
      <DialogTitle>Delete view "{view.name}"?</DialogTitle>
      {message && (
        <Card color="error" role="alert">
          <CardContent>{message}</CardContent>
        </Card>
      )}
      <DialogActions>
        <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
        <Button color="error" startIcon="delete" loading={pending} onClick={confirm}>
          Delete
        </Button>
      </DialogActions>
    </>
  );
}

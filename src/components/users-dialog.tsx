"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Avatar,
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
  FieldDescription,
  FieldError,
  HoldButton,
  IconButton,
  Input,
  List,
  ListItem,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Progress,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  useSnackbar,
} from "anvilui";
import {
  createUser,
  deleteUser,
  getUsers,
  resetUserPassword,
  updateUser,
} from "@/app/actions/users";
import { PASSWORD_MIN_LENGTH, type PublicUser } from "@/lib/types";
import { useFormAction } from "@/lib/use-form-action";

type Props = {
  me: PublicUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Task =
  | { kind: "create" }
  | { kind: "edit" | "password" | "delete"; user: PublicUser };

const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
} as const;

/** Admins only: a table of every user, with create, edit, reset password and delete. */
export function UsersDialog({ me, open, onOpenChange }: Props) {
  const snackbar = useSnackbar();
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Kept apart from `taskOpen`, so the nested dialog's content stays put while it animates closed.
  const [task, setTask] = useState<Task | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);

  const reload = useCallback(() => {
    setLoadFailed(false);
    getUsers().then(setUsers, () => setLoadFailed(true));
  }, []);

  useEffect(() => {
    if (open) reload();
  }, [open, reload]);

  const start = (next: Task) => {
    setTask(next);
    setTaskOpen(true);
  };
  const finish = (message: string) => {
    setTaskOpen(false);
    snackbar.show({ message });
    reload();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-wide">
        <DialogTitle>Manage users</DialogTitle>

        {loadFailed ? (
          <Card color="error" role="alert">
            <CardContent>Couldn&apos;t load the users.</CardContent>
          </Card>
        ) : !users ? (
          <Progress type="circular" value={null} aria-label="Loading users" className="center" />
        ) : (
          <div className="table-scroll">
            <Table aria-label="Users">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>User</TableHeaderCell>
                  <TableHeaderCell>Email</TableHeaderCell>
                  <TableHeaderCell>Role</TableHeaderCell>
                  <TableHeaderCell>
                    <span style={visuallyHidden}>Actions</span>
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <span className="user-cell">
                        <Avatar
                          name={user.username}
                          src={user.avatarUrl ?? undefined}
                          size="small"
                          aria-hidden
                        />
                        {user.username}
                        {user.id === me.id && " (you)"}
                      </span>
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>{user.isAdmin ? "Admin" : "User"}</TableCell>
                    <TableCell>
                      <Menu>
                        <MenuTrigger
                          render={
                            <IconButton
                              icon="more_vert"
                              aria-label={`Actions for ${user.username}`}
                              fillType="text"
                              color="container"
                            />
                          }
                        />
                        <MenuPopup align="end">
                          <MenuItem startIcon="edit" onClick={() => start({ kind: "edit", user })}>
                            Edit
                          </MenuItem>
                          <MenuItem
                            startIcon="lock_reset"
                            onClick={() => start({ kind: "password", user })}
                          >
                            Reset password
                          </MenuItem>
                          <MenuItem
                            startIcon="delete"
                            disabled={user.id === me.id}
                            onClick={() => start({ kind: "delete", user })}
                          >
                            Delete
                          </MenuItem>
                        </MenuPopup>
                      </Menu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogActions>
          <Button
            color="tonal"
            startIcon="person_add"
            className="push-start"
            onClick={() => start({ kind: "create" })}
          >
            New user
          </Button>
          <DialogClose render={<Button fillType="text" />}>Close</DialogClose>
        </DialogActions>

        {/* Nested inside the popup, so it stacks on top of this dialog. */}
        <Dialog open={taskOpen} onOpenChange={setTaskOpen}>
          <DialogPopup className="dialog-form">
            {task?.kind === "create" && (
              <UserForm onDone={(name) => finish(`Created ${name}`)} />
            )}
            {task?.kind === "edit" && (
              <UserForm
                user={task.user}
                isSelf={task.user.id === me.id}
                onDone={(name) => finish(`Saved ${name}`)}
              />
            )}
            {task?.kind === "password" && (
              <ResetPasswordForm
                user={task.user}
                onDone={() => finish(`Reset ${task.user.username}'s password`)}
              />
            )}
            {task?.kind === "delete" && (
              <DeleteUser
                user={task.user}
                onDone={() => finish(`Deleted ${task.user.username}`)}
              />
            )}
          </DialogPopup>
        </Dialog>
      </DialogPopup>
    </Dialog>
  );
}

/** Creates a user, or edits one when `user` is given. */
function UserForm({
  user,
  isSelf = false,
  onDone,
}: {
  user?: PublicUser;
  isSelf?: boolean;
  onDone: (username: string) => void;
}) {
  const { formProps, pending, message, error, invalid } = useFormAction(
    (formData) => (user ? updateUser(user.id, formData) : createUser(formData)),
    (form) => onDone(new FormData(form).get("username") as string),
  );

  return (
    <>
      <DialogTitle>{user ? `Edit ${user.username}` : "New user"}</DialogTitle>
      <form {...formProps} className="form">
        <Field invalid={invalid("username")}>
          <Input
            label="Username"
            name="username"
            defaultValue={user?.username}
            autoComplete="off"
            autoCapitalize="none"
            required
            autoFocus
          />
          <FieldError match={invalid("username")}>{error("username")}</FieldError>
        </Field>
        <Field invalid={invalid("email")}>
          <Input
            label="Email"
            name="email"
            type="email"
            defaultValue={user?.email}
            autoComplete="off"
            required
          />
          <FieldError match={invalid("email")}>{error("email")}</FieldError>
        </Field>
        {!user && (
          <Field invalid={invalid("password")}>
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              required
            />
            <FieldDescription>
              At least {PASSWORD_MIN_LENGTH} characters. They can change it in their settings.
            </FieldDescription>
            <FieldError match={invalid("password")}>{error("password")}</FieldError>
          </Field>
        )}
        <List>
          <ListItem
            label="Admin"
            description={
              isSelf ? "You can't remove your own admin role." : "Can create, edit and delete users."
            }
            end={<Switch name="isAdmin" defaultChecked={user?.isAdmin} disabled={isSelf} />}
            render={<label />}
          />
        </List>
        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            {user ? "Save" : "Create"}
          </Button>
        </DialogActions>
      </form>
    </>
  );
}

function ResetPasswordForm({ user, onDone }: { user: PublicUser; onDone: () => void }) {
  const { formProps, pending, message, error, invalid } = useFormAction(
    (formData) => resetUserPassword(user.id, formData),
    onDone,
  );

  return (
    <>
      <DialogTitle>Reset {user.username}&apos;s password</DialogTitle>
      <DialogDescription>
        They&apos;ll be logged out everywhere and need the new password to log in.
      </DialogDescription>
      <form {...formProps} className="form">
        <Field invalid={invalid("password")}>
          <Input
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            required
            autoFocus
          />
          <FieldDescription>At least {PASSWORD_MIN_LENGTH} characters.</FieldDescription>
          <FieldError match={invalid("password")}>{error("password")}</FieldError>
        </Field>
        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            Reset password
          </Button>
        </DialogActions>
      </form>
    </>
  );
}

function DeleteUser({ user, onDone }: { user: PublicUser; onDone: () => void }) {
  const snackbar = useSnackbar();
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    const result = await deleteUser(user.id);
    setPending(false);
    if (result.ok) onDone();
    else snackbar.show({ message: result.message ?? "Couldn't delete the user." });
  };

  return (
    <>
      <DialogTitle>Delete {user.username}?</DialogTitle>
      <DialogDescription>
        Their account is deleted for good, and they&apos;re logged out everywhere. This can&apos;t
        be undone.
      </DialogDescription>
      <DialogActions>
        <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
        <HoldButton color="error" startIcon="delete" disabled={pending} onConfirm={confirm}>
          Hold to delete
        </HoldButton>
      </DialogActions>
    </>
  );
}

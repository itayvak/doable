"use client";

import { useEffect, useMemo, useState } from "react";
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
  FileInput,
  IconButton,
  Input,
  NavigationList,
  NavigationListItem,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  Typography,
  useAnvil,
  useSnackbar,
  type ColorModeSetting,
  type MaterialSymbol,
} from "anvilui";
import { changePassword, updateProfile } from "@/app/actions/account";
import { deleteWorkspace, updateWorkspace } from "@/app/actions/workspaces";
import { resizeImage } from "@/lib/resize-image";
import { NAME_MAX_LENGTH, PASSWORD_MIN_LENGTH, type PublicUser, type Workspace } from "@/lib/types";
import { useAction } from "@/lib/use-action";
import { useFormAction } from "@/lib/use-form-action";
import { useNarrow } from "@/lib/use-narrow";
import { IconPicker } from "./icon-picker";
import { useRtlTasks } from "./rtl-tasks";
import { useWorkspace } from "./workspaces";

type Props = {
  user: PublicUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Section = "profile" | "workspace" | "appearance";

/** The dialog's sections, in the order they're listed. */
const SECTIONS: { value: Section; label: string; icon: MaterialSymbol }[] = [
  { value: "profile", label: "Profile", icon: "person" },
  { value: "workspace", label: "Workspace", icon: "workspaces" },
  { value: "appearance", label: "Appearance", icon: "palette" },
];

/**
 * The app's settings, in sections. On wide screens the sections are listed
 * beside the one that's open, starting with the first. On narrow ones the
 * list comes first, and a section opens in its place, with a back button.
 */
export function SettingsDialog({ user, open, onOpenChange }: Props) {
  const narrow = useNarrow();
  // Null until one is picked: the list on narrow screens, the first section on wide ones.
  const [picked, setPicked] = useState<Section | null>(null);
  // Every open starts over from the list or the first section.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(null);
  }
  const section = SECTIONS.find((s) => s.value === (picked ?? (narrow ? null : SECTIONS[0].value)));
  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-wide settings-dialog">
        {narrow && section ? (
          <div className="settings-back">
            <IconButton
              icon="arrow_back"
              aria-label="All settings"
              fillType="text"
              onClick={() => setPicked(null)}
            />
            <DialogTitle>{section.label}</DialogTitle>
          </div>
        ) : (
          <DialogTitle>Settings</DialogTitle>
        )}
        <div className="settings-layout">
          {(!narrow || !section) && (
            <NavigationList aria-label="Settings sections" className="settings-nav">
              {SECTIONS.map(({ value, label, icon }) => (
                <NavigationListItem
                  key={value}
                  icon={icon}
                  label={label}
                  active={!narrow && value === section?.value}
                  onClick={() => setPicked(value)}
                  render={<button type="button" />}
                />
              ))}
            </NavigationList>
          )}
          {section && (
            <section className="settings-section" aria-label={section.label}>
              {!narrow && (
                <Typography type="h6" as="h3">
                  {section.label}
                </Typography>
              )}
              {section.value === "profile" && <ProfileForm user={user} onDone={close} />}
              {section.value === "workspace" && <WorkspaceSettings onDone={close} />}
              {section.value === "appearance" && <AppearanceSettings />}
            </section>
          )}
        </div>
      </DialogPopup>
    </Dialog>
  );
}

const COLOR_MODES: { value: ColorModeSetting; label: string; icon: MaterialSymbol }[] = [
  { value: "system", label: "System", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
];

/** The theme, light, dark or the device's. It changes as it's picked, with nothing to save. */
function AppearanceSettings() {
  const { colorModeSetting, setColorMode } = useAnvil();
  return (
    <div className="setting-row">
      <Typography id="theme-label">Theme</Typography>
      <ToggleGroup<ColorModeSetting>
        aria-labelledby="theme-label"
        value={colorModeSetting}
        onValueChange={(value) => setColorMode(value)}
      >
        {COLOR_MODES.map(({ value, label, icon }) => (
          <ToggleGroupItem key={value} value={value} startIcon={icon}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/**
 * The current workspace: its name and icon (saved with Save), whether its
 * tasks are right to left (as it's switched), and deleting it.
 */
function WorkspaceSettings({ onDone }: { onDone: () => void }) {
  const { workspace, workspaces } = useWorkspace();
  const { rtlTasks, setRtlTasks } = useRtlTasks();
  const snackbar = useSnackbar();
  const [name, setName] = useState(workspace.name);
  const [icon, setIcon] = useState<MaterialSymbol>(workspace.icon);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { run, pending, message, error, invalid, clear } = useAction(updateWorkspace, () => {
    snackbar.show({ message: "Workspace saved" });
    onDone();
  });
  const only = workspaces.length <= 1;

  return (
    <>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          run(workspace.id, { name, icon });
        }}
      >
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
            />
            <FieldError match={invalid("name")}>{error("name")}</FieldError>
          </Field>
        </div>
        {error("icon") && (
          <Typography type="caption" className="error-text" role="alert">
            {error("icon")}
          </Typography>
        )}
        <label className="setting-row">
          <span className="setting-text">
            <Typography as="span">RTL tasks</Typography>
            <Typography type="caption" className="muted">
              Shows this workspace&apos;s tasks right to left, for titles in Hebrew or Arabic.
            </Typography>
          </span>
          <Switch checked={rtlTasks} onCheckedChange={setRtlTasks} />
        </label>
        <Button
          fillType="outlined"
          color="error"
          startIcon="delete"
          className="start"
          disabled={only}
          onClick={() => setDeleteOpen(true)}
        >
          Delete workspace
        </Button>
        {only && (
          <Typography type="caption" className="muted">
            This is your only workspace, so it can&apos;t be deleted.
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
            Save
          </Button>
        </DialogActions>
      </form>
      {/* Outside the form, like the password dialog. */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogPopup className="dialog-form">
          <DeleteWorkspace workspace={workspace} />
        </DialogPopup>
      </Dialog>
    </>
  );
}

/** Confirms deleting a workspace. On success the action goes to another workspace's All Tasks. */
function DeleteWorkspace({ workspace }: { workspace: Workspace }) {
  const { run, pending, message } = useAction(deleteWorkspace);
  return (
    <>
      <DialogTitle>Delete workspace &quot;{workspace.name}&quot;?</DialogTitle>
      <DialogDescription>
        Every task, property and view in it is deleted for good. This can&apos;t be undone.
      </DialogDescription>
      {message && (
        <Card color="error" role="alert">
          <CardContent>{message}</CardContent>
        </Card>
      )}
      <DialogActions>
        <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
        <Button color="error" startIcon="delete" loading={pending} onClick={() => run(workspace.id)}>
          Delete
        </Button>
      </DialogActions>
    </>
  );
}

function ProfileForm({ user, onDone }: { user: PublicUser; onDone: () => void }) {
  const snackbar = useSnackbar();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [picture, setPicture] = useState<File[]>([]);
  const [removePicture, setRemovePicture] = useState(false);

  const previewUrl = useMemo(
    () => (picture[0] ? URL.createObjectURL(picture[0]) : null),
    [picture],
  );
  useEffect(() => () => void (previewUrl && URL.revokeObjectURL(previewUrl)), [previewUrl]);

  const { formProps, pending, message, error, invalid } = useFormAction(
    async (formData) => {
      if (picture[0]) {
        try {
          formData.set("avatar", await resizeImage(picture[0]));
        } catch {
          return { ok: false, errors: { avatar: "Couldn't read that picture. Try another one." } };
        }
      }
      if (removePicture) formData.set("removeAvatar", "1");
      return updateProfile(formData);
    },
    () => {
      snackbar.show({ message: "Profile saved" });
      onDone();
    },
  );

  const shownPicture = previewUrl ?? (removePicture ? undefined : (user.avatarUrl ?? undefined));

  return (
    <>
      <form {...formProps} className="form">
        <div className="avatar-row">
          <Avatar name={user.username} src={shownPicture} size="big" aria-hidden />
          <Field invalid={invalid("avatar")} className="grow">
            <FileInput
              name="avatar"
              size="small"
              accept="image/*"
              label="Choose a picture"
              value={picture}
              onValueChange={(files) => {
                setPicture(files);
                if (files.length) setRemovePicture(false);
              }}
            />
            <FieldError match={invalid("avatar")}>{error("avatar")}</FieldError>
          </Field>
        </div>
        {user.avatarUrl && !removePicture && !picture.length && (
          <Button
            fillType="text"
            color="error"
            startIcon="delete"
            className="start"
            onClick={() => setRemovePicture(true)}
          >
            Remove picture
          </Button>
        )}
        <Field invalid={invalid("username")}>
          <Input
            label="Username"
            name="username"
            defaultValue={user.username}
            autoComplete="username"
            autoCapitalize="none"
            required
          />
          <FieldError match={invalid("username")}>{error("username")}</FieldError>
        </Field>
        <Field invalid={invalid("email")}>
          <Input
            label="Email"
            name="email"
            type="email"
            defaultValue={user.email}
            autoComplete="email"
            required
          />
          <FieldError match={invalid("email")}>{error("email")}</FieldError>
        </Field>
        <Button
          fillType="outlined"
          startIcon="lock"
          className="start"
          onClick={() => setPasswordOpen(true)}
        >
          Change password
        </Button>
        {message && (
          <Card color="error" role="alert">
            <CardContent>{message}</CardContent>
          </Card>
        )}
        <DialogActions>
          <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
          <Button type="submit" loading={pending}>
            Save
          </Button>
        </DialogActions>
      </form>
      {/* Outside the form: React sends events up through portals, so the
          password form's submit would reach this one too. */}
      <PasswordDialog user={user} open={passwordOpen} onOpenChange={setPasswordOpen} />
    </>
  );
}

/** Changing the password, in a dialog over the settings. */
function PasswordDialog({
  user,
  open,
  onOpenChange,
}: {
  user: PublicUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-form">
        <DialogTitle>Change password</DialogTitle>
        <PasswordForm user={user} onDone={() => onOpenChange(false)} />
      </DialogPopup>
    </Dialog>
  );
}

function PasswordForm({ user, onDone }: { user: PublicUser; onDone: () => void }) {
  const snackbar = useSnackbar();
  const { formProps, pending, message, error, invalid } = useFormAction(changePassword, () => {
    snackbar.show({ message: "Password changed. Your other sessions were logged out." });
    onDone();
  });

  return (
    <form {...formProps} className="form">
      {/* Tells password managers which account this is. */}
      <input type="text" autoComplete="username" value={user.username} readOnly hidden />
      <Field invalid={invalid("currentPassword")}>
        <Input
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
        <FieldError match={invalid("currentPassword")}>{error("currentPassword")}</FieldError>
      </Field>
      <Field invalid={invalid("newPassword")}>
        <Input
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          required
        />
        <FieldDescription>At least {PASSWORD_MIN_LENGTH} characters.</FieldDescription>
        <FieldError match={invalid("newPassword")}>{error("newPassword")}</FieldError>
      </Field>
      <Field invalid={invalid("confirmPassword")}>
        <Input
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
        <FieldError match={invalid("confirmPassword")}>{error("confirmPassword")}</FieldError>
      </Field>
      {message && (
        <Card color="error" role="alert">
          <CardContent>{message}</CardContent>
        </Card>
      )}
      <DialogActions>
        <DialogClose render={<Button fillType="text" />}>Cancel</DialogClose>
        <Button type="submit" loading={pending}>
          Change password
        </Button>
      </DialogActions>
    </form>
  );
}

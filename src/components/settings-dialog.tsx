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
  DialogPopup,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FileInput,
  Input,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  useSnackbar,
} from "anvilui";
import { changePassword, updateProfile } from "@/app/actions/account";
import { resizeImage } from "@/lib/resize-image";
import { PASSWORD_MIN_LENGTH, type PublicUser } from "@/lib/types";
import { useFormAction } from "@/lib/use-form-action";

type Props = {
  user: PublicUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** The current user's account: profile and password. */
export function SettingsDialog({ user, open, onOpenChange }: Props) {
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="dialog-form">
        <DialogTitle>Account</DialogTitle>
        <Tabs defaultValue="profile">
          <TabsList>
            <TabsTab value="profile" icon="person">
              Profile
            </TabsTab>
            <TabsTab value="password" icon="lock">
              Password
            </TabsTab>
          </TabsList>
          <TabsPanel value="profile" className="tab-panel">
            <ProfileForm user={user} onDone={close} />
          </TabsPanel>
          <TabsPanel value="password" className="tab-panel">
            <PasswordForm user={user} onDone={close} />
          </TabsPanel>
        </Tabs>
      </DialogPopup>
    </Dialog>
  );
}

function ProfileForm({ user, onDone }: { user: PublicUser; onDone: () => void }) {
  const snackbar = useSnackbar();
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

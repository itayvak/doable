"use server";

import { refresh } from "next/cache";
import { endUserSessions, getCurrentUser } from "@/lib/auth";
import { readAvatar } from "@/lib/avatar";
import { query } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import type { ActionResult } from "@/lib/types";
import {
  duplicateError,
  getPasswordHash,
  profileErrors,
  setPassword,
  text,
  validatePassword,
} from "@/lib/users";

const SIGNED_OUT: ActionResult = { ok: false, message: "Your session ended. Log in again." };

/** Saves the current user's username, email and profile picture. */
export async function updateProfile(formData: FormData): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const username = text(formData, "username").trim();
  const email = text(formData, "email").trim();
  const errors = profileErrors(username, email);
  if (errors) return { ok: false, errors };

  // "set" a new picture, "remove" it, or "keep" the current one.
  let avatarChange: "set" | "remove" | "keep" = formData.get("removeAvatar") ? "remove" : "keep";
  let avatar: { data: Buffer; type: string } | null = null;
  const file = formData.get("avatar");
  if (file instanceof File && file.size > 0) {
    const result = await readAvatar(file);
    if ("error" in result) return { ok: false, errors: { avatar: result.error } };
    avatar = result;
    avatarChange = "set";
  }

  try {
    await query(
      `UPDATE users SET
         username = $2,
         email = $3,
         avatar = CASE $4::text WHEN 'set' THEN $5::bytea WHEN 'remove' THEN NULL ELSE avatar END,
         avatar_type = CASE $4::text WHEN 'set' THEN $6 WHEN 'remove' THEN NULL ELSE avatar_type END,
         avatar_updated_at = CASE $4::text WHEN 'set' THEN now() WHEN 'remove' THEN NULL
                                           ELSE avatar_updated_at END
       WHERE id = $1`,
      [me.id, username, email, avatarChange, avatar?.data ?? null, avatar?.type ?? null],
    );
  } catch (error) {
    return duplicateError(error);
  }

  refresh();
  return { ok: true };
}

/** Changes the current user's password and logs out their other sessions. */
export async function changePassword(formData: FormData): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me) return SIGNED_OUT;

  const hash = await getPasswordHash(me.id);
  if (!hash || !(await verifyPassword(text(formData, "currentPassword"), hash))) {
    return { ok: false, errors: { currentPassword: "That's not your current password." } };
  }
  const password = text(formData, "newPassword");
  const error = validatePassword(password);
  if (error) return { ok: false, errors: { newPassword: error } };
  if (password !== text(formData, "confirmPassword")) {
    return { ok: false, errors: { confirmPassword: "The passwords don't match." } };
  }

  await setPassword(me.id, password);
  await endUserSessions(me.id, true);
  return { ok: true };
}

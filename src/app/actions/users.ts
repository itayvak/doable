"use server";

import { refresh } from "next/cache";
import { endUserSessions, getAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import type { ActionResult, PublicUser } from "@/lib/types";
import {
  duplicateError,
  isUuid,
  listUsers,
  profileErrors,
  setPassword,
  text,
  validatePassword,
} from "@/lib/users";

// Every action checks that the caller is an admin: hiding the menu item
// doesn't stop anyone from calling these directly.

const FORBIDDEN: ActionResult = { ok: false, message: "Only admins can manage users." };
const NOT_FOUND: ActionResult = { ok: false, message: "That user doesn't exist anymore." };

export async function getUsers(): Promise<PublicUser[]> {
  if (!(await getAdmin())) throw new Error("Only admins can manage users.");
  return listUsers();
}

export async function createUser(formData: FormData): Promise<ActionResult> {
  if (!(await getAdmin())) return FORBIDDEN;

  const username = text(formData, "username").trim();
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const errors = { ...profileErrors(username, email), password: validatePassword(password) };
  if (Object.values(errors).some(Boolean)) return { ok: false, errors };

  try {
    await query(
      "INSERT INTO users (username, email, password_hash, is_admin) VALUES ($1, $2, $3, $4)",
      [username, email, await hashPassword(password), formData.get("isAdmin") === "on"],
    );
  } catch (error) {
    return duplicateError(error);
  }
  return { ok: true };
}

export async function updateUser(id: string, formData: FormData): Promise<ActionResult> {
  const admin = await getAdmin();
  if (!admin) return FORBIDDEN;
  if (!isUuid(id)) return NOT_FOUND;

  const username = text(formData, "username").trim();
  const email = text(formData, "email").trim();
  const errors = profileErrors(username, email);
  if (errors) return { ok: false, errors };
  // Admins can't remove their own role, so there's always at least one admin.
  const isAdmin = id === admin.id || formData.get("isAdmin") === "on";

  try {
    const { rowCount } = await query(
      "UPDATE users SET username = $2, email = $3, is_admin = $4 WHERE id = $1",
      [id, username, email, isAdmin],
    );
    if (!rowCount) return NOT_FOUND;
  } catch (error) {
    return duplicateError(error);
  }

  if (id === admin.id) refresh();
  return { ok: true };
}

/** Sets a user's password and logs them out everywhere. */
export async function resetUserPassword(id: string, formData: FormData): Promise<ActionResult> {
  const admin = await getAdmin();
  if (!admin) return FORBIDDEN;
  if (!isUuid(id)) return NOT_FOUND;

  const password = text(formData, "password");
  const error = validatePassword(password);
  if (error) return { ok: false, errors: { password: error } };

  await setPassword(id, password);
  await endUserSessions(id, id === admin.id);
  return { ok: true };
}

export async function deleteUser(id: string): Promise<ActionResult> {
  const admin = await getAdmin();
  if (!admin) return FORBIDDEN;
  if (id === admin.id) return { ok: false, message: "You can't delete your own account." };
  if (!isUuid(id)) return NOT_FOUND;

  // Their sessions go with them (ON DELETE CASCADE).
  const { rowCount } = await query("DELETE FROM users WHERE id = $1", [id]);
  return rowCount ? { ok: true } : NOT_FOUND;
}

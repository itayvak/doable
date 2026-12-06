import "server-only";
import { isUniqueViolation, query } from "./db";
import { hashPassword } from "./password";
import { PASSWORD_MIN_LENGTH, type ActionResult, type PublicUser } from "./types";

export type UserRow = {
  id: string;
  username: string;
  email: string;
  is_admin: boolean;
  avatar_updated_at: Date | null;
};

/** Columns for UserRow. Leaves out the password hash and the picture's bytes. */
export const USER_COLUMNS = "u.id, u.username, u.email, u.is_admin, u.avatar_updated_at";

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    isAdmin: row.is_admin,
    avatarUrl: row.avatar_updated_at
      ? `/api/avatars/${row.id}?v=${row.avatar_updated_at.getTime()}`
      : null,
  };
}

export async function hasUsers() {
  const { rows } = await query<{ exists: boolean }>("SELECT EXISTS (SELECT 1 FROM users)");
  return rows[0].exists;
}

export async function listUsers() {
  const { rows } = await query<UserRow>(
    `SELECT ${USER_COLUMNS} FROM users u ORDER BY lower(u.username)`,
  );
  return rows.map(toPublicUser);
}

export async function getUser(id: string) {
  if (!isUuid(id)) return null;
  const { rows } = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`, [id]);
  return rows[0] ? toPublicUser(rows[0]) : null;
}

/** Usernames can't contain "@" and emails must, so one lookup takes either. */
export async function findUserForLogin(identifier: string) {
  const { rows } = await query<UserRow & { password_hash: string }>(
    `SELECT ${USER_COLUMNS}, u.password_hash FROM users u
      WHERE lower(u.username) = lower($1) OR lower(u.email) = lower($1)`,
    [identifier],
  );
  return rows[0] ?? null;
}

export async function getPasswordHash(id: string) {
  const { rows } = await query<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = $1",
    [id],
  );
  return rows[0]?.password_hash ?? null;
}

export async function setPassword(id: string, password: string) {
  await query("UPDATE users SET password_hash = $2 WHERE id = $1", [id, await hashPassword(password)]);
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

// Form input

export function text(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function validateUsername(username: string) {
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(username)) {
    return "Use 3–32 letters, numbers, dots, dashes or underscores.";
  }
}

export function validateEmail(email: string) {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter a valid email address.";
  }
}

export function validatePassword(password: string) {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > 256) return "Use at most 256 characters.";
}

/** Field errors for a username and email, or null if both are fine. */
export function profileErrors(username: string, email: string) {
  const errors = { username: validateUsername(username), email: validateEmail(email) };
  return errors.username || errors.email ? errors : null;
}

/** Turns a duplicate username or email into a field error. Rethrows anything else. */
export function duplicateError(error: unknown): ActionResult {
  if (isUniqueViolation(error, "users_username_key")) {
    return { ok: false, errors: { username: "That username is taken." } };
  }
  if (isUniqueViolation(error, "users_email_key")) {
    return { ok: false, errors: { email: "Another user has that email." } };
  }
  throw error;
}

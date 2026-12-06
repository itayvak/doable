"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth";
import { transaction } from "@/lib/db";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/password";
import type { ActionResult } from "@/lib/types";
import {
  duplicateError,
  findUserForLogin,
  profileErrors,
  text,
  validatePassword,
} from "@/lib/users";

// Failed logins per username or email, to slow down password guessing. In
// memory, so it resets on restart and isn't shared between instances.
const MAX_FAILURES = 10;
const LOCKOUT_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

function recordFailure(key: string) {
  const now = Date.now();
  if (failures.size > 10_000) {
    for (const [k, v] of failures) if (v.until < now) failures.delete(k);
  }
  const entry = failures.get(key);
  if (entry && entry.until > now) entry.count++;
  else failures.set(key, { count: 1, until: now + LOCKOUT_MS });
}

export async function login(formData: FormData): Promise<ActionResult> {
  const identifier = text(formData, "identifier").trim();
  const password = text(formData, "password");
  if (!identifier || !password) {
    return { ok: false, message: "Enter your username or email, and your password." };
  }

  const key = identifier.toLowerCase();
  const entry = failures.get(key);
  if (entry && entry.until > Date.now() && entry.count >= MAX_FAILURES) {
    return { ok: false, message: "Too many failed attempts. Try again in a few minutes." };
  }

  const user = await findUserForLogin(identifier);
  const valid = await verifyPassword(password, user?.password_hash ?? (await getDummyHash()));
  if (!user || !valid) {
    recordFailure(key);
    return { ok: false, message: "Wrong username, email or password." };
  }

  failures.delete(key);
  await startSession(user.id);
  redirect("/");
}

/** Creates the first user, an admin. Does nothing once any user exists. */
export async function setup(formData: FormData): Promise<ActionResult> {
  const username = text(formData, "username").trim();
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const errors = {
    ...profileErrors(username, email),
    password: validatePassword(password),
    confirmPassword:
      password !== text(formData, "confirmPassword") ? "The passwords don't match." : undefined,
  };
  if (Object.values(errors).some(Boolean)) return { ok: false, errors };

  const passwordHash = await hashPassword(password);
  let id: string | null;
  try {
    id = await transaction(async (client) => {
      // Two setups at once can't both see an empty table.
      await client.query("LOCK TABLE users IN EXCLUSIVE MODE");
      const { rows } = await client.query<{ exists: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM users)",
      );
      if (rows[0].exists) return null;
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (username, email, password_hash, is_admin)
         VALUES ($1, $2, $3, true) RETURNING id`,
        [username, email, passwordHash],
      );
      return inserted.rows[0].id;
    });
  } catch (error) {
    return duplicateError(error);
  }

  if (!id) redirect("/login");
  await startSession(id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

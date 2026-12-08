import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "./db";
import { hasUsers, toPublicUser, USER_COLUMNS, type UserRow } from "./users";
import { SESSION_COOKIE, type PublicUser } from "./types";

// Sessions are random tokens in an HttpOnly cookie; the database stores only
// their SHA-256. The database decides when a session ends: SESSION_DAYS after
// it was last used. The cookie itself lives as long as browsers allow, since
// cookies can't be renewed while a page renders.

const SESSION_DAYS = 30;
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Secure cookies only over HTTPS, so a plain-HTTP LAN install still works. */
export async function isHttps() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim();
  return proto === "https" || (h.get("origin") ?? "").startsWith("https://");
}

/** Logs the user in on this browser. Call from a server action. */
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await query(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3::int))",
    [hashToken(token), userId, SESSION_DAYS],
  );
  // Opportunistic cleanup of expired sessions.
  await query("DELETE FROM sessions WHERE expires_at < now()");
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isHttps(),
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

/** Logs out this browser. Call from a server action. */
export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE id = $1", [hashToken(token)]);
  store.delete(SESSION_COOKIE);
}

/** Logs a user out everywhere, except on this browser when `keepCurrent` is set. */
export async function endUserSessions(userId: string, keepCurrent = false) {
  const token = keepCurrent ? (await cookies()).get(SESSION_COOKIE)?.value : undefined;
  await query("DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2", [
    userId,
    token ? hashToken(token) : null,
  ]);
}

/** The logged-in user, or null. Reads the database once per request. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = hashToken(token);
  const { rows } = await query<UserRow & { renew: boolean }>(
    `SELECT ${USER_COLUMNS},
            s.expires_at < now() + make_interval(days => $2::int - 1) AS renew
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now()`,
    [id, SESSION_DAYS],
  );
  const row = rows[0];
  if (!row) return null;
  // Slide the expiry at most once a day, not on every request.
  if (row.renew) {
    await query(
      "UPDATE sessions SET expires_at = now() + make_interval(days => $2::int) WHERE id = $1",
      [id, SESSION_DAYS],
    );
  }
  return toPublicUser(row);
});

/** The logged-in user. Sends everyone else to login, or to first-user setup. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect((await hasUsers()) ? "/login" : "/setup");
  return user;
}

/** The logged-in user if they're an admin, else null. For server actions and route handlers. */
export async function getAdmin() {
  const user = await getCurrentUser();
  return user?.isAdmin ? user : null;
}

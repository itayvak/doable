import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isUuid } from "@/lib/users";

/** A user's profile picture. Logged-in users only. */
export async function GET(_request: Request, { params }: RouteContext<"/api/avatars/[id]">) {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return new Response(null, { status: 404 });

  const { rows } = await query<{ avatar: Buffer; avatar_type: string }>(
    "SELECT avatar, avatar_type FROM users WHERE id = $1 AND avatar IS NOT NULL",
    [id],
  );
  const row = rows[0];
  if (!row) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(row.avatar), {
    headers: {
      "Content-Type": row.avatar_type,
      // The URL carries a version (?v=), so a changed picture gets a new URL.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import "server-only";

// The browser resizes pictures before upload (see resize-image.ts), so a
// real one is far below this. The type comes from the file's bytes, not
// from what the browser claims, and SVG is never accepted.
const MAX_BYTES = 512 * 1024;

const SIGNATURES: { type: string; matches: (b: Buffer) => boolean }[] = [
  { type: "image/png", matches: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  { type: "image/jpeg", matches: (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  { type: "image/gif", matches: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  {
    type: "image/webp",
    matches: (b) =>
      b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

/** The picture's bytes and type, or an error message. */
export async function readAvatar(
  file: File,
): Promise<{ data: Buffer; type: string } | { error: string }> {
  if (file.size > MAX_BYTES) return { error: "That picture is too big. Try a smaller one." };
  const data = Buffer.from(await file.arrayBuffer());
  const type = SIGNATURES.find((s) => s.matches(data))?.type;
  if (!type) return { error: "Use a PNG, JPEG, WebP or GIF picture." };
  return { data, type };
}

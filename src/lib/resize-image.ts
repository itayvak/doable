// Browser only. Profile pictures are cropped to a square and shrunk before
// upload, so a phone photo of several MB becomes a few KB.

const SIZE = 256;

export async function resizeImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas
    .getContext("2d")!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
  bitmap.close();
  // WebP where the browser can encode it; it falls back to PNG otherwise.
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new Error("Couldn't read that picture.");
  return new File([blob], "avatar", { type: blob.type });
}

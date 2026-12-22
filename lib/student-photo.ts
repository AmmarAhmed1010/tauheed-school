import sharp from "sharp";

export async function prepareStudentPhoto(input: Buffer) {
  if (!input.length || input.length > 5000000) throw Error("Choose an image under 5 MB.");
  const source = sharp(input, { limitInputPixels: 25000000, failOn: "error" });
  const meta = await source.metadata();
  if (!["jpeg", "png", "webp"].includes(meta.format || "") || !meta.width || !meta.height ||
    meta.width < 100 || meta.height < 100 || meta.width > 8000 || meta.height > 8000 || (meta.pages || 1) > 1)
    throw Error("Use a JPEG, PNG or WebP image between 100 and 8000 pixels per side.");
  return source.rotate().resize(600, 700, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
}

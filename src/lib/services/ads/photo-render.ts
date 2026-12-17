import sharp from "sharp";
import type { Recipe } from "./photo";

export async function renderPhoto(
  bytes: Buffer,
  edit: Pick<Recipe, "fit" | "position" | "accent">,
) {
  const oriented = sharp(bytes, { limitInputPixels: 40000000 })
    .rotate()
    .flatten({ background: "#ffffff" });
  const { data, info } = await (
    edit.fit
      ? oriented.resize(1080, 1080, { fit: "contain", background: "#ffffff" })
      : oriented
  )
    .raw()
    .toBuffer({ resolveWithObject: true });
  let image = sharp(data, { raw: info });
  if (!edit.fit) {
    const size = Math.min(info.width, info.height);
    image = image
      .extract({
        left: Math.round(((info.width - size) * edit.position) / 100),
        top: Math.round(((info.height - size) * edit.position) / 100),
        width: size,
        height: size,
      })
      .resize(1080, 1080);
  }
  if (edit.accent)
    image = image.composite([
      {
        input: {
          create: {
            width: 1080,
            height: 32,
            channels: 3,
            background: edit.accent,
          },
        },
        gravity: "south",
      },
    ]);
  return image.jpeg({ quality: 92 }).toBuffer();
}

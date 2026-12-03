import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const directory = new URL("../app/home-2/banner/images/", import.meta.url);
await mkdir(directory, { recursive: true });
for (const slide of [4, 5, 6]) {
  const source = new URL(`../public/assets/images/bannerslider${slide}.jpg`, import.meta.url);
  for (const width of [768, 1920]) {
    const dest = new URL(`slide-${slide}-${width}.webp`, directory);
    await sharp(fileURLToPath(source)).resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 }).toFile(fileURLToPath(dest));
  }
}

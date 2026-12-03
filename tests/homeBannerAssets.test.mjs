import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import sharp from "sharp";

for (const slide of [4, 5, 6]) {
  test(`homepage slide ${slide} ships decodable, bounded mobile and desktop images`, async () => {
    for (const [width, budget] of [[768, 64 * 1024], [1920, 256 * 1024]]) {
      const file = fileURLToPath(new URL(`../app/home-2/banner/images/slide-${slide}-${width}.webp`, import.meta.url));
      assert.ok((await stat(file)).size <= budget, `slide ${slide} exceeds the ${width}px transfer budget`);
      const image = sharp(file);
      assert.equal((await image.metadata()).format, "webp");
      const { info } = await image.raw().toBuffer({ resolveWithObject: true });
      assert.equal(info.width, width);
      assert.equal(info.height, width * 9 / 16);
    }
  });
}

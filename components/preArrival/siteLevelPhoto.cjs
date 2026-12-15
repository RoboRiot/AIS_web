// Local framing aid only. These thresholds describe pixels in one style of
// spirit vial. They are not tolerances, a measurement or authority to release.
const review = (message) => ({ status: "review", message });
const framing =
  "Enter the reading below or retake a close-up of the horizontal yellow-green vial with both marks and the full bubble visible.";
const unclear =
  "The bubble or marks are unclear. Enter the reading below or retake without glare.";

function runs(length, matches) {
  const result = [];
  for (let i = 0; i < length;) {
    if (!matches(i)) {
      i++;
      continue;
    }
    const start = i++;
    while (i < length && matches(i)) i++;
    result.push({ start, end: i, size: i - start });
  }
  return result;
}

// Look for a single horizontal band of illuminated yellow/green liquid.
// Keep the analysis bounded to a small raster, even for camera originals.
function inspectLevelPixels({ width: w, height: h, data } = {}) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 180 ||
    h < 60 ||
    w * h > 800000 ||
    data?.length !== w * h * 4
  )
    return review(framing);
  const light = new Uint8Array(w * h);
  const liquid = new Uint8Array(w * h);
  const rowCount = new Uint32Array(h);
  const margin = Math.round(w * 0.14);
  for (let i = 0; i < light.length; i++) {
    const r = data[4 * i],
      g = data[4 * i + 1],
      b = data[4 * i + 2];
    if (data[4 * i + 3] < 250) return review(unclear);
    light[i] = (r * 3 + g * 6 + b) / 10;
    const x = i % w;
    if (
      g >= 88 &&
      g - b > 42 &&
      g >= r * 0.83 &&
      r >= g * 0.38 &&
      r > b * 0.8
    ) {
      liquid[i] = 1;
      if (x >= margin && x < w - margin) rowCount[Math.floor(i / w)]++;
    }
  }
  const bands = runs(h, (y) => rowCount[y] >= (w - 2 * margin) * 0.42).filter(
    (b) => b.size >= Math.max(26, w * 0.075),
  );
  if (bands.length !== 1) return review(framing);
  const { start: top, end: bottom, size: height } = bands[0];
  if (
    top < 2 ||
    bottom > h - 2 ||
    height > w * 0.45 ||
    Math.abs((top + bottom) / 2 - h / 2) > h * 0.23
  )
    return review(framing);

  let count = 0,
    total = 0,
    chroma = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = margin; x < w - margin; x++) {
      const i = y * w + x;
      if (!liquid[i]) continue;
      count++;
      total += light[i];
      chroma += data[4 * i + 1] - data[4 * i + 2];
    }
  }
  const mean = total / count;
  if (mean < 105 || chroma / count < 56) return review(unclear);
  // Require two narrow, near-vertical ink lines spanning nearly the entire
  // vial. Glare, occlusion, duplicate rulings and angled shots fail closed.
  const marks = runs(w, (x) => {
    if (x < margin || x >= w - margin) return false;
    let n = 0;
    for (let y = top; y < bottom; y++) if (light[y * w + x] < mean * 0.52) n++;
    return n >= height * 0.82;
  });
  if (
    marks.length !== 2 ||
    marks.some((m) => m.size < 2 || m.size > height * 0.17)
  )
    return review(unclear);
  const [left, right] = marks;
  const gap = right.start - left.end;
  if (
    Math.abs((left.end + right.start) / 2 - w / 2) > w * 0.115 ||
    gap < Math.max(22, w * 0.1, height * 0.53) ||
    gap > Math.min(w * 0.41, height * 2.6) ||
    Math.max(left.size, right.size) > 1.7 * Math.min(left.size, right.size)
  )
    return review(framing);

  // Sharp ink edges should be surrounded by fluid, not the dark housing.
  const step = Math.max(2, Math.round(height * 0.04));
  for (const mark of marks) {
    for (const x of [mark.start - step, mark.end + step - 1]) {
      let fluid = 0;
      for (let y = top; y < bottom; y++) fluid += liquid[y * w + x];
      if (fluid < height * 0.78) return review(unclear);
    }
  }
  const pale = (i) =>
    light[i] > mean + 9 &&
    data[4 * i + 1] - data[4 * i + 2] < (chroma / count) * 0.49 &&
    data[4 * i] > data[4 * i + 1] * 0.73;
  const rows = [];
  for (let y = top; y < bottom; y++) {
    const spans = runs(gap, (x) => pale(y * w + left.end + x)).filter(
      (s) => s.size >= Math.max(4, gap * 0.1),
    );
    if (spans.length > 1) return review(unclear);
    if (spans.length === 1) rows.push({ y, ...spans[0] });
  }
  const n = rows.length;
  if (
    n < Math.max(12, height * 0.22) ||
    n > height * 0.78 ||
    rows[n - 1].y - rows[0].y !== n - 1
  )
    return review(unclear);
  const width = Math.max(...rows.map((row) => row.size));
  if (
    width < gap * 0.49 ||
    width > gap * 0.91 ||
    width < n * 0.86 ||
    width > n * 3
  )
    return review(unclear);
  // Verify a curved, dark boundary on both sides of the same pale oval,
  // including the caps. A white rectangle or a reflection is insufficient.
  const rim = (i, delta) => {
    for (let j = 1; j <= step + 1; j++)
      if (light[i + j * delta] < mean * 0.72) return true;
    return false;
  };
  const centers = [];
  let outlined = 0,
    curved = 0;
  for (let k = 0; k < n; k++) {
    const { start, end, size, y } = rows[k];
    if (start <= step + 1 || end >= gap - step - 1) return review(unclear);
    const base = y * w + left.end;
    if (rim(base + start, -1) && rim(base + end - 1, 1)) outlined++;
    const t = (2 * (k + 0.5)) / n - 1;
    if (Math.abs(size / width - Math.sqrt(1 - t * t)) < 0.13) curved++;
    centers.push((start + end) / 2);
  }
  if (
    outlined < n * 0.82 ||
    curved < n * 0.9 ||
    rows[0].size > width * 0.62 ||
    rows[n - 1].size > width * 0.62 ||
    !rim(rows[0].y * w + left.end + Math.floor(centers[0]), -w) ||
    !rim(rows[n - 1].y * w + left.end + Math.floor(centers[n - 1]), w)
  )
    return review(unclear);
  const center = centers.reduce((a, b) => a + b, 0) / n;
  if (centers.some((x) => Math.abs(x - center) > width * 0.065))
    return review(unclear);
  if (Math.abs(center - gap / 2) > Math.min(2, gap * 0.025))
    return review(
      "The bubble looks off center. Recheck the instrument and enter its reading below.",
    );
  return {
    status: "centered",
    message:
      "The bubble appears centered between the marks. Confirm the instrument reading.",
  };
}

// Never resolve a remote URL or submit the photo to a service. A decode
// failure is not a reading. The caller separately enforces saved evidence.
async function analyzeLevelPhoto(source) {
  let owned;
  try {
    if (typeof source === "string") {
      if (!/^(?:blob:|data:image\/(?:jpeg|png|webp);base64,)/i.test(source))
        return review(unclear);
    } else if (
      source instanceof Blob &&
      /^image\/(?:jpeg|png|webp)$/i.test(source.type) &&
      source.size <= 20 * 1024 * 1024
    ) {
      owned = URL.createObjectURL(source);
    } else return review(unclear);
    const image = new Image();
    image.src = owned || source;
    await image.decode();
    const scale = Math.min(
      1,
      640 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    const width = (canvas.width = Math.round(image.naturalWidth * scale));
    const height = (canvas.height = Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, width, height);
    return inspectLevelPixels(ctx.getImageData(0, 0, width, height));
  } catch {
    return review(unclear);
  } finally {
    if (owned) URL.revokeObjectURL(owned);
  }
}

// Use the nominal center of a spirit vial as an approximate starting point.
// The division scale and camera orientation are unknown. Never infer degrees
// from pixel distance, or keep a previous photo's measurement or signoff.
function initialLevelReading(analysis) {
  const centered = analysis?.status === "centered";
  return {
    measurement: centered ? "0" : "",
    unit: "°",
    confirmation: "",
    source: centered ? "photo" : "manual",
  };
}

module.exports = { analyzeLevelPhoto, inspectLevelPixels, initialLevelReading };

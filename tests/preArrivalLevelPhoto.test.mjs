import test from "node:test";
import assert from "node:assert/strict";
import {
  inspectLevelPixels,
  analyzeLevelPhoto,
  initialLevelReading,
} from "../components/preArrival/siteLevelPhoto.cjs";

// Generate an independent image of a vial with a tinted liquid, diffuse
// falloff and noise. No inspection photos are stored in the test suite.
function vial({
  w = 480,
  h = 300,
  offset = 0,
  marks = [-57, 57],
  tilt = 0,
  shape = "oval",
  brightness = 1,
  noise = 4,
  fill = [164, 219, 41],
  glare = false,
  outline = true,
  vertical = 0,
  shift = 0,
} = {}) {
  const data = new Uint8ClampedArray(w * h * 4);
  const scale = w / 480;
  let seed = 473;
  for (let i = 0; i < w * h; i++) {
    const x = ((i % w) + 0.5 - w / 2) / scale - shift;
    const y = (Math.floor(i / w) + 0.5 - h / 2) / scale - vertical - x * tilt;
    let rgb = [56, 61, 65];
    if (Math.abs(y) < 50 && Math.abs(x) < 210) {
      rgb = fill;
      const dx = Math.abs(x - offset),
        dy = Math.abs(y + 9);
      const boundary =
        shape === "square"
          ? Math.max(dx / 38, dy / 26)
          : Math.hypot(dx / 38, dy / 26);
      if (shape !== "none") {
        if (outline && boundary <= 1.13) rgb = [73, 87, 34];
        if (boundary <= 1) rgb = [237, 246, 214];
      }
      if (marks.some((m) => Math.abs(m - x) < 3)) rgb = [23, 28, 21];
      if (glare && x > 4 && x < 35) rgb = [255, 255, 255];
    }
    for (let j = 0; j < 3; j++) {
      seed = (seed * 16807) % 2147483647;
      data[i * 4 + j] =
        rgb[j] * brightness * (1 - (y * y) / 48000) +
        (seed / 2147483647 - 0.5) * 2 * noise;
    }
    data[i * 4 + 3] = 255;
  }
  return { data, width: w, height: h };
}

test("a tightly framed centered bubble is a visual hint, never a level signoff", () => {
  for (const options of [
    {},
    { w: 320, h: 230, brightness: 0.83 },
    { w: 600, h: 260, shift: -20, vertical: 25, noise: 12 },
    { tilt: 0.012 },
  ]) {
    const result = inspectLevelPixels(vial(options));
    assert.equal(result.status, "centered", JSON.stringify(options));
    assert.match(result.message, /confirm the instrument reading/i);
  }
});

test("photo estimates never confirm a side or carry readings forward on retake", () => {
  const centered = inspectLevelPixels(vial());
  const estimate = initialLevelReading(centered);
  assert.deepEqual(estimate, {
    measurement: "0",
    unit: "°",
    source: "photo",
    confirmation: "",
  });
  estimate.measurement = "-0.25";
  estimate.confirmation = "engineer";
  for (const analysis of [
    inspectLevelPixels(vial({ offset: 7 })),
    inspectLevelPixels(vial({ marks: [] })),
    inspectLevelPixels(vial({ glare: true })),
    null,
    {},
  ]) {
    assert.deepEqual(initialLevelReading(analysis), {
      measurement: "",
      unit: "°",
      source: "manual",
      confirmation: "",
    });
  }
  const retake = initialLevelReading(centered);
  assert.equal(retake.measurement, "0");
  assert.equal(retake.confirmation, "");
});

test("off-center, obscured and clipped bubbles require review", () => {
  for (const offset of [-100, -48, -26, -9, -4, 4, 9, 26, 48, 100]) {
    assert.equal(
      inspectLevelPixels(vial({ offset })).status,
      "review",
      String(offset),
    );
  }
  for (const options of [
    { glare: true },
    { shape: "none" },
    { outline: false },
    { shape: "square" },
    { vertical: 121 },
    { tilt: 0.14 },
    { brightness: 0.42 },
  ]) {
    assert.equal(
      inspectLevelPixels(vial(options)).status,
      "review",
      JSON.stringify(options),
    );
  }
});

test("ambiguous marks and unsupported instruments defer to the engineer", () => {
  for (const options of [
    { marks: [] },
    { marks: [-57] },
    { marks: [-57, 57, 85] },
    { marks: [-68, 56] },
    { fill: [167, 173, 165] },
    { fill: [20, 31, 169] },
    { w: 150, h: 84 },
  ]) {
    assert.equal(
      inspectLevelPixels(vial(options)).status,
      "review",
      JSON.stringify(options),
    );
  }
});

test("heavy defocus, blank, transparent, unrelated or malformed input cannot yield a reading", () => {
  const frame = vial();
  const data = frame.data.slice();
  for (let i = 0; i < frame.data.length; i++) {
    if (i % 4 === 3) continue;
    let value = 0;
    for (let d = -9; d <= 9; d++) value += data[i + d * 4] || 0;
    frame.data[i] = value / 19;
  }
  assert.equal(inspectLevelPixels(frame).status, "review");
  // Highly textured yellow-green scene with bright details and dark shadows.
  for (let i = 0; i < frame.data.length; i += 4) {
    const tone = 114 + Math.sin(i * 0.018) * 90;
    frame.data[i] = tone;
    frame.data[i + 1] = tone + 37;
    frame.data[i + 2] = tone * 0.3;
  }
  assert.equal(inspectLevelPixels(frame).status, "review");
  for (const gray of [0, 127, 255]) {
    for (let i = 0; i < frame.data.length; i++)
      frame.data[i] = i % 4 === 3 ? 255 : gray;
    assert.equal(inspectLevelPixels(frame).status, "review");
  }
  const transparent = vial();
  transparent.data[3] = 0;
  for (const input of [
    transparent,
    {},
    undefined,
    { width: 401, height: 120, data: [] },
  ])
    assert.equal(inspectLevelPixels(input).status, "review");
});

test("remote input, unsupported formats and local decode errors fall back without network access", async () => {
  for (const source of [
    null,
    "https://example.invalid/input.jpg",
    "file:///level.png",
    "data:image/svg+xml;base64,AA==",
    new Blob(["bad"], { type: "image/jpeg" }),
  ]) {
    assert.equal((await analyzeLevelPhoto(source)).status, "review");
  }
});

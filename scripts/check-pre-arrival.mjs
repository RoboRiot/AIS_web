// Exercise only the isolated preview. Never accepts a deployed origin.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { PDFDocument } from "pdf-lib";
const magmo = createRequire(resolve(process.argv[2], "package.json"));
const { chromium } = magmo(
  process.env.PLAYWRIGHT_MODULE_PATH ||
    "./tmp/trailer-handoff-v2/tools/node_modules/playwright",
);
const sharp = magmo("sharp");
const port = Number(process.argv[3] || 3238),
  origin = "http://127.0.0.1:" + port;
const receipt = JSON.parse(
  readFileSync(".tmp/pre-arrival-preview-" + port + ".json"),
);
assert.equal(receipt.webOrigin, origin);
const out = resolve(".tmp/pre-arrival-evidence");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const failures = [];
let customer, review;
const button = (page, name) => page.getByRole("button", { name });
const label = (page, name) => page.getByLabel(name, { exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true }).first().waitFor();
const clickNext = () => button(customer, /Continue/).click();
async function check(page, name) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
    "Overflow on " + name,
  );
  await page.screenshot({
    path: join(out, name + ".png"),
    animations: "disabled",
  });
}
async function kind(width) {
  const page = await browser.newPage({
    viewport: { width, height: width > 900 ? 960 : 844 },
    hasTouch: width < 900,
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (err) => failures.push(err.message));
  page.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      !msg.text().includes("Failed to load resource")
    )
      failures.push(msg.text().slice(0, 300));
  });
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    failures.push("Unexpected external resource");
    return route.abort();
  });
  return page;
}
async function fields(pairs) {
  for (const [key, value] of Object.entries(pairs))
    await label(customer, key).fill(value);
}
async function upload(scope = customer) {
  const files = scope.locator("input[type=file]:not([capture])");
  const count = await files.count();
  for (let n = 0; n < count; n++) {
    const bytes = await sharp({
      create: {
        width: 700,
        height: 500,
        channels: 3,
        background: n ? "#2e405a" : "#429e97",
      },
    })
      .png()
      .toBuffer();
    await files.nth(n).setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: bytes,
    });
    await scope
      .getByText(/Checking the vial on this device|Preparing image/)
      .waitFor({ state: "hidden" });
    await scope
      .getByText(/Photo added/)
      .nth(n)
      .waitFor();
  }
}
try {
  review = await kind(1280);
  await review.goto(origin + "/pre-arrival-review");
  await review.getByText("Create a customer report link").click();
  await button(review, "Generate secure link").click();
  const link = await label(review, "Customer link").inputValue(),
    code = await label(review, "Access code").inputValue();
  assert.ok(link.startsWith(origin + "/pre-arrival#"));
  const id = link.split("#")[1];
  customer = await kind(390);
  const locked = await customer.goto(origin + "/pre-arrival");
  assert.match(locked.headers()["x-robots-tag"], /noindex/);
  await customer.getByText(/Open the full invitation link/).waitFor();
  assert.equal(await customer.getByRole("textbox").count(), 0);
  // Following a second private fragment in the same tab must open the new link.
  await customer.goto(link);
  const unlock = async (value) => {
    await customer.getByLabel("Access code").fill(value);
    await button(customer, /Open site check/).click();
  };
  await customer.getByLabel("Access code").waitFor();
  await check(customer, "gate-mobile");
  await unlock(code === "00000000" ? "00000001" : "00000000");
  await customer.getByRole("alert").waitFor();
  await unlock(code);
  const search = label(customer, "Trailer number or system");
  await search.fill("#9");
  await check(customer, "search-mobile");
  await search.press("Enter");
  await heading(customer, "Trailer and site");
  assert.match(await customer.locator("main").innerText(), /AIS09/);
  await fields({
    "Facility name": "East Wing Test Clinic",
    "Street address, city, state and ZIP": "10 Sample Way, Example, CA 00000",
    "Site check date": "2026-12-15",
    "Your name": "Pat Example",
    "Your work email": "pat@example.invalid",
  });
  await clickNext();
  await heading(customer, "Ground and level");
  const pad = customer.locator("svg[data-corner]");
  const corners = ["front-left", "front-right", "back-right", "back-left"];
  const axes = ["across", "along"];
  const editorFor = (axis) => customer.locator(`section[data-axis='${axis}']`);
  const verified = (editor) =>
    editor.getByRole("checkbox", {
      name: /I verified this reading/,
    });
  const advance = () => button(customer, /Next corner|Review readings/);
  async function assertPad(corner, axis) {
    const current = customer.locator(
      'svg[data-corner="' + corner + '"][data-axis="' + axis + '"]',
    );
    await current.waitFor();
    assert.equal(await pad.count(), 1);
    assert.equal(
      await current.locator("g[data-indicator]").getAttribute("transform"),
      axis === "along" ? "rotate(90)" : "rotate(0)",
    );
    assert.equal(
      await current
        .locator("g[data-indicator]")
        .evaluate((el) => el.parentNode.getAttribute("transform")),
      [
        "translate(97 55)",
        "translate(263 55)",
        "translate(263 189)",
        "translate(97 189)",
      ][corners.indexOf(corner)],
    );
  }
  async function assertCorner(corner) {
    await customer.locator(`svg[data-corner='${corner}']`).waitFor();
    assert.equal(await pad.count(), 1);
    assert.equal(await customer.getByRole("table").count(), 1);
    for (const name of ["Left / right", "Front / back"])
      await customer.getByRole("columnheader", { name, exact: true }).waitFor();
    for (const axis of axes) {
      const editor = editorFor(axis);
      assert.equal(await editor.count(), 1);
      assert.equal(
        await editor.isVisible(),
        true,
        axis + " editor is visible without toggling",
      );
      assert.equal(
        await editor.locator("input[type=file]:not([capture])").count(),
        1,
      );
    }
  }
  async function editorState(editor) {
    return {
      measurement: await label(editor, "Measurement").inputValue(),
      unit: await label(editor, "Unit").inputValue(),
      confirmed: await verified(editor).isChecked(),
      photo: await editor.locator("img").first().getAttribute("src"),
    };
  }
  for (let point = 0; point < corners.length; point++) {
    const corner = corners[point];
    await assertCorner(corner);
    assert.equal(await advance().isDisabled(), true);
    if (point === 1) {
      // Back returns one whole corner, preserving both independent readings.
      await button(customer, /^Back$/).click();
      await assertCorner("front-left");
      assert.equal(
        await label(editorFor("across"), "Measurement").inputValue(),
        "-0.25",
      );
      assert.equal(
        await label(editorFor("along"), "Measurement").inputValue(),
        "0.01",
      );
      for (const axis of axes)
        assert.equal(await verified(editorFor(axis)).isChecked(), true);
      await button(customer, /Next corner/).click();
      await assertCorner(corner);
    }
    for (let direction = 0; direction < axes.length; direction++) {
      const i = point * 2 + direction,
        axis = axes[direction];
      const editor = editorFor(axis),
        measurement = label(editor, "Measurement"),
        verify = verified(editor);
      if (i === 3) {
        // Three of eight confirmed: point2/across survives; point2/along is pending.
        const { photo: beforePhoto, ...beforeSave } = await editorState(
          editorFor("across"),
        );
        await button(customer, /Save & close/).click();
        await customer.getByText(/Your draft is saved/).waitFor();
        await customer.reload();
        await unlock(code);
        await clickNext();
        await assertCorner("front-right");
        await assertPad("front-right", "along");
        const { photo: resumedPhoto, ...resumedReading } = await editorState(
          editorFor("across"),
        );
        assert.deepEqual(resumedReading, beforeSave);
        assert.match(beforePhoto, /^data:image\/jpeg;base64,/);
        assert.match(resumedPhoto, /^data:image\/jpeg;base64,/);
        assert.equal(
          await editorFor("along")
            .getByRole("checkbox", {
              name: /I verified this reading/,
              checked: true,
            })
            .count(),
          0,
        );
        assert.equal(await advance().isDisabled(), true);
        await check(customer, "pad-resume-three-readings");
      }
      // Pointer interaction with either visible editor highlights that axis.
      await editor.click({ position: { x: 8, y: 8 } });
      await assertPad(corner, axis);
      await check(customer, "pad-" + (i + 1) + "-" + corner + "-" + axis);
      assert.equal(await advance().isDisabled(), true);
      if (i === 5) {
        const vial = await sharp(
          Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="480" height="300" fill="#383d41"/><rect x="30" y="100" width="420" height="100" fill="#a4db29"/><path d="M183 100v100m114-100v100" stroke="#171c15" stroke-width="6"/><ellipse cx="240" cy="141" rx="40" ry="28" fill="#edf6d6" stroke="#495722" stroke-width="4"/></svg>',
          ),
        )
          .png()
          .toBuffer();
        await editor.locator("input[type=file]:not([capture])").setInputFiles({
          name: "centered-vial.png",
          mimeType: "image/png",
          buffer: vial,
        });
        await editor
          .getByText("Bubble appears centered", { exact: true })
          .waitFor();
        assert.equal(await measurement.inputValue(), "0");
        assert.equal(await advance().isDisabled(), true);
      } else await upload(editor);
      await measurement.waitFor();
      // Keyboard focus also selects the diagram direction without a toggle.
      await measurement.focus();
      await assertPad(corner, axis);
      assert.equal(await verify.isChecked(), false);
      if (i === 0) {
        await button(editor, "Set zero").click();
        await button(editor, "Increase reading").click();
        assert.equal(await measurement.inputValue(), "0.01");
        await verify.check();
        await button(editor, "Decrease reading").click();
        assert.equal(await verify.isChecked(), false);
        const dial = button(editor, "Adjust tilt");
        await dial.scrollIntoViewIfNeeded();
        const box = await dial.boundingBox();
        await customer.mouse.move(
          box.x + box.width * 0.85,
          box.y + box.height * 0.5,
        );
        await customer.mouse.down();
        await customer.mouse.move(
          box.x + box.width * 0.85,
          box.y + box.height * 0.3,
        );
        await customer.mouse.up();
        assert.ok(Number(await measurement.inputValue()) > 0);
        await measurement.fill("0.25");
        await button(editor, "Reverse sign").click();
        assert.equal(await measurement.inputValue(), "-0.25");
        await verify.check();
        await upload(editor);
        await editor
          .getByRole("checkbox", {
            name: /I verified this reading/,
            checked: false,
          })
          .waitFor();
        assert.equal(await measurement.inputValue(), "");
        await measurement.fill("-0.25");
      } else if (i !== 5) {
        await label(editor, "Unit").selectOption(i % 2 ? "%" : "°");
        await measurement.fill("0.0" + i);
      }
      await verify.check();
      // One verified axis cannot advance the corner; both can.
      assert.equal(await advance().isDisabled(), direction === 0);
      if (i === 0 || i === 7) {
        await button(editor, "Adjust tilt").evaluate((el) =>
          el.scrollIntoView({ block: "center" }),
        );
        await check(customer, "level-tool-" + i);
      }
      if (i === 2) await customer.setViewportSize({ width: 360, height: 780 });
      if (i === 5) await customer.setViewportSize({ width: 1280, height: 960 });
      if (i === 6) await customer.setViewportSize({ width: 390, height: 844 });
    }
    for (const axis of axes) {
      const editor = editorFor(axis);
      assert.equal(await button(editor, "Adjust tilt").isVisible(), true);
      assert.equal(await label(editor, "Measurement").isVisible(), true);
      assert.equal(await editor.getByText(/Photo added/).isVisible(), true);
    }
    if (point === 0) {
      // Retaking either photo resets only its own reading and verification.
      for (const axis of axes) {
        const editor = editorFor(axis),
          sibling = editorFor(axis === "across" ? "along" : "across");
        const untouched = await editorState(sibling);
        await upload(editor);
        await editor
          .getByRole("checkbox", {
            name: /I verified this reading/,
            checked: false,
          })
          .waitFor();
        assert.equal(await label(editor, "Measurement").inputValue(), "");
        assert.deepEqual(await editorState(sibling), untouched);
        assert.equal(await advance().isDisabled(), true);
        await label(editor, "Unit").selectOption(axis === "across" ? "°" : "%");
        await label(editor, "Measurement").fill(
          axis === "across" ? "-0.25" : "0.01",
        );
        await verified(editor).check();
        assert.equal(await advance().isDisabled(), false);
      }
    }
    await check(customer, "corner-" + (point + 1) + "-both-readings");
    await button(
      customer,
      point === 3 ? /Review readings/ : /Next corner/,
    ).click();
  }
  await heading(customer, "All four corners recorded");
  await check(customer, "level-summary");
  for (const axis of axes) {
    await button(
      customer,
      axis === "across"
        ? /Edit Point 2 .* Left to right/
        : /Edit Point 2 .* Front to back/,
    ).click();
    await assertCorner("front-right");
    await assertPad("front-right", axis);
    assert.equal(
      await label(editorFor("across"), "Measurement").inputValue(),
      "0.02",
    );
    assert.equal(
      await label(editorFor("along"), "Measurement").inputValue(),
      "0.03",
    );
    for (const direction of axes)
      assert.equal(await verified(editorFor(direction)).isChecked(), true);
    assert.equal(await button(customer, /Review readings/).isDisabled(), false);
    await button(customer, /Review readings/).click();
    await heading(customer, "All four corners recorded");
  }
  await fields({ "Landing pad location and surface": "East concrete pad" });

  await label(customer, "Pad condition").selectOption({ index: 1 });
  await clickNext();
  await heading(customer, "Surrounding clearance");
  await fields({
    "Usable pad length": "70",
    "Usable pad width": "38",
    "Clear in front": "12",
    "Clear behind": "10",
    "Driver side": "14",
    "Passenger side": "15",
    "Lowest overhead clearance": "17",
  });
  await label(customer, "Delivery access").selectOption({ index: 1 });
  await upload();
  await customer.evaluate(() => window.scrollTo(0, 0));
  await check(customer, "clearance-mobile");
  await customer.setViewportSize({ width: 1280, height: 960 });
  await check(customer, "clearance-desktop");
  await button(customer, /Save & close/).click();
  await customer.getByText(/Your draft is saved/).waitFor();
  const rejected = await customer.request.post(origin + "/api/pre-arrival", {
    data: { action: "load", id },
    headers: { "X-AIS-Check": "1" },
  });
  assert.equal(rejected.status(), 401);
  await customer.reload();
  await unlock(code);
  await heading(customer, "Trailer and site");
  assert.equal(
    await label(customer, "Facility name").inputValue(),
    "East Wing Test Clinic",
  );
  await clickNext();
  await clickNext();
  assert.equal(await customer.getByText(/Photo added/).count(), 2);
  await clickNext();
  await heading(customer, "Russellstoll power");
  await check(customer, "power-desktop");
  await customer.setViewportSize({ width: 360, height: 780 });
  await check(customer, "power-mobile");
  await fields({
    "Pad to Russellstoll": "23",
    "Location, mounting and connector type or model":
      "West wall exterior, test model",
    "Rated voltage": "480",
    "Receptacle rating": "200",
    "Supply breaker or fuse rating": "200",
  });
  for (const name of ["Receptacle setup", "Supply phase"])
    await label(customer, name).selectOption({ index: 1 });
  await upload();
  await clickNext();
  await heading(customer, "Nearest entrance");
  await fields({
    "Entrance and route description": "East lobby curb cut",
    "Walking distance to trailer": "42",
  });
  await label(customer, "Route accessibility").selectOption({ index: 1 });
  await upload();
  await clickNext();
  await heading(customer, "Water supply");
  await label(customer, "Water access").selectOption({ index: 1 });
  await fields({
    "Spigot location and access arrangements": "North wall",
    "Hose route to pad": "56",
  });
  await clickNext();
  await heading(customer, "Injector use");
  const injectorChoice = (name) =>
    customer.getByRole("radio", { name, exact: true });
  const injectorSection = (page) =>
    page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Injector use", exact: true }),
      });
  assert.equal(await customer.getByRole("radio", { checked: true }).count(), 0);
  await clickNext();
  await heading(customer, "Injector use");
  await injectorChoice("No").check();
  assert.ok(await injectorChoice("No").isChecked());
  await check(customer, "injector-mobile");
  await clickNext();
  await heading(customer, "Site contacts");
  await button(customer, /Add another contact/).click();
  await label(customer, "Role").fill("Security");
  for (let i = 0; i < 5; i++) {
    await label(customer, "Name")
      .nth(i)
      .fill("Sample " + i);
    await label(customer, "Phone")
      .nth(i)
      .fill("202-555-010" + i);
    await label(customer, "Email")
      .nth(i)
      .fill("test" + i + "@example.invalid");
  }
  await clickNext();
  await heading(customer, "Review site check");
  await injectorSection(customer).getByText("No", { exact: true }).waitFor();
  await check(customer, "review-mobile");
  async function submit() {
    assert.equal(
      await button(customer, "Send for AIS review").isDisabled(),
      true,
    );
    await customer.getByRole("checkbox").check();
    await button(customer, "Send for AIS review").click();
    await heading(customer, "Sent for review");
  }
  await submit();
  const reviewUrl = origin + "/pre-arrival-review?id=" + id;
  await review.goto(reviewUrl);
  await heading(review, "Review decision");
  assert.equal(await button(review, /Open evidence/).count(), 12);
  await injectorSection(review).getByText("No", { exact: true }).waitFor();
  await check(review, "internal-desktop");
  await review
    .locator("#review-notes")
    .fill("Please update the hose route distance.");
  await button(review, "Return for corrections").click();
  await review.getByText(/Corrections recorded/).waitFor();
  await customer.reload();
  await unlock(code);
  await customer.getByText("Please update the hose route distance.").waitFor();
  await button(customer, "Checklist").click();
  await button(customer, /Water supply/)
    .filter({ visible: true })
    .click();
  await label(customer, "Hose route to pad").fill("60");
  await clickNext();
  await heading(customer, "Injector use");
  assert.ok(await injectorChoice("No").isChecked());
  await injectorChoice("Yes").check();
  assert.equal(await injectorChoice("No").isChecked(), false);
  await label(customer, "Notes and follow-up").fill(
    "The site will supply its own injector.",
  );
  await clickNext();
  await clickNext();
  await injectorSection(customer).getByText("Yes", { exact: true }).waitFor();
  await submit();
  await review.reload();
  await heading(review, "Review decision");
  await review.getByText("60 ft", { exact: true }).waitFor();
  await injectorSection(review).getByText("Yes", { exact: true }).waitFor();
  await injectorSection(review)
    .getByText("The site will supply its own injector.")
    .waitFor();
  await review
    .getByRole("checkbox", { name: /I have reviewed the measurements/ })
    .check();
  await button(review, "Approve preliminary report").click();
  const approved = await review
    .getByRole("link", { name: /Open approved report PDF/ })
    .getAttribute("href");
  assert.ok(approved.startsWith(origin + "/pre-arrival/report#"));
  const pdf = await kind(390);
  const pending = pdf.waitForResponse(
    (r) => r.url() === origin + "/api/pre-arrival" && r.status() === 200,
  );
  await pdf.goto(approved);
  await pdf.getByText("Download PDF").waitFor();
  const response = await pending;
  assert.match(response.headers()["content-type"], /application\/pdf/);
  const download = pdf.waitForEvent("download");
  await pdf.getByText("Download PDF").click();
  const downloaded = await download;
  await downloaded.saveAs(join(out, "approved-site-check.pdf"));
  const bytes = readFileSync(join(out, "approved-site-check.pdf"));
  const count = (await PDFDocument.load(bytes)).getPageCount();
  assert.ok(count >= 3);
  await customer.reload();
  await unlock(code);
  await heading(customer, "Site check approved");
  assert.deepEqual(failures, []);
  console.log(
    "PASS - invitation, code gate, AIS09, 4 corner tables, 8 independent readings, focus and pointer indicators, retake and tilt controls, 12 photos, partial resume, injector No and Yes, correction, resubmit, review, PDF (" +
      count +
      " pages), 360 / 390 / 1280 px, no external requests or JS errors.",
  );
} catch (error) {
  console.error(failures);
  for (const [name, page] of [
    ["customer", customer],
    ["review", review],
  ])
    if (page) {
      console.error((await page.locator("body").innerText()).slice(0, 600));
      await page.screenshot({ path: join(out, name + "-error.png") });
    }
  throw error;
} finally {
  await browser.close();
}

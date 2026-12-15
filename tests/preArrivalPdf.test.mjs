import assert from "node:assert/strict";
import test from "node:test";
import { PDFArray, PDFDocument, PDFName, StandardFonts, decodePDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { renderReport } from "../components/preArrival/renderReport.mjs";

const groups = [
  { key: "level", title: "Ground and level", fields: [
    { key: "pad", label: "Landing pad location and surface", long: true },
    { key: "gradeUnit", label: "Slope unit" },
    { key: "longSlope", label: "Front to back", unit: "slope" },
    { key: "crossSlope", label: "Side to side", unit: "slope" },
  ] },
  { key: "power", title: "Russellstoll power", fields: [
    { key: "cable", label: "Pad to Russellstoll", unit: "ft" },
    { key: "volts", label: "Rated voltage", unit: "V" },
    { key: "amps", label: "Receptacle rating", unit: "A" },
    { key: "serviceAmps", label: "Supply breaker or fuse rating", unit: "A" },
    { key: "powerNotes", label: "Notes and follow-up", long: true },
  ] },
];
const slots = [
  ["approach", "Approach to the landing pad"],
  ["clearance", "Pad and surrounding space"],
  ["power", "Russellstoll location and label"],
  ["entry", "Route to the entrance"],
];
const imageData = await sharp({ create: { width: 120, height: 80, channels: 3, background: "#147e7a" } }).jpeg().toBuffer();
const fixture = () => ({
  id: "0123456789abcdef0123456789abcdef", revision: 3, status: "approved",
  trailer: { id: "trailer-13", number: 13, model: "Synthetic CT" },
  site: { name: "Synthetic planning facility", address: "123 Example Lane, Test City, CA 90000", date: "2026-12-15", preparedBy: "Zoë García", email: "preparer@example.test" },
  approvedBy: "reviewer@example.test", approvedAt: "2026-12-15T19:45:00.000Z",
  reviewedBy: "reviewer@example.test", reviewedAt: "2026-12-15T19:45:00.000Z",
  submittedAt: "2026-12-15T18:30:00.000Z", notes: "Facilities will verify the supply rating before delivery.",
  fields: { pad: "West asphalt pad", gradeUnit: "Percent grade", longSlope: "0.5", crossSlope: "0.25", cable: "32.5", volts: "480", amps: "200", serviceAmps: "Not verified", powerNotes: "Facilities to confirm the fuse rating." },
  flags: ["Russellstoll power — Supply breaker or fuse rating"],
  contacts: ["Site manager", "Lead technologist", "Facilities manager", "IT contact"].map((role, index) => ({ role, name: `Contact ${index + 1}`, phone: `+1 555 010 100${index}`, email: `contact${index + 1}@example.test` })),
  photos: slots.map(([key, label]) => ({ key, label, dataUrl: `data:image/jpeg;base64,${imageData.toString("base64")}` })),
  // Internal capability URLs and authentication details must never be printed.
  pdfUrl: "https://example.test/report#private-token-not-for-print", approvedUid: "private-reviewer-uid",
});
const cornerGroups = [{ key: "level", title: "Ground and level", fields: [
  { key: "pad", label: "Landing pad location and surface", long: true },
  { key: "condition", label: "Pad condition" },
  { key: "levelNotes", label: "Notes and follow-up", long: true },
] }, groups[1]];
const cornerFixture = () => {
  const report = fixture();
  for (const key of ["gradeUnit", "longSlope", "crossSlope"]) delete report.fields[key];
  report.fields.condition = "Needs verification";
  report.fields.levelNotes = "Confirm the marked footprint with the AIS coordinator.";
  const values = [["-0.25", "°"], ["0", "°"], ["1.2", "%"], ["-2", "mm/m"], ["+0.125", "in/ft"], ["4", "mm"], ["-.5", "in"], ["0.35", "degrees"]];
  report.levels = ["front-left", "front-right", "back-right", "back-left"].flatMap((corner, point) => ["across", "along"].map((axis, index) => {
    const readingIndex = point * 2 + index;
    return { key: `pad-${corner}-${axis}`, point: point + 1, corner, axis,
      label: `Point ${point + 1} · ${corner.replace("-", " ")} · ${axis === "across" ? "Left to right" : "Front to back"}`,
      measurement: values[readingIndex][0], unit: values[readingIndex][1],
      source: readingIndex === 1 ? "photo" : "manual", confirmation: readingIndex === 1 ? "centered" : "engineer" };
  }));
  report.photos.push(...report.levels.map(reading => ({ key: reading.key, label: reading.label, dataUrl: `data:image/jpeg;base64,${imageData.toString("base64")}` })));
  return report;
};

async function inspect(bytes) {
  const pdf = await PDFDocument.load(bytes);
  const atoms = [], images = [], pageImageCounts = [];
  for (const [pageIndex, page] of pdf.getPages().entries()) {
    pageImageCounts[pageIndex] = 0;
    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
    for (const ref of streams) {
      const operators = new TextDecoder().decode(decodePDFRawStream(pdf.context.lookup(ref)).decode());
      for (const match of operators.matchAll(/BT\s+([\s\S]*?)\s+ET/g)) {
        const block = match[1];
        const hex = /<([\da-f]+)>\s*Tj/i.exec(block)?.[1];
        if (!hex) continue;
        const matrix = /1 0 0 1 ([\d.-]+) ([\d.-]+) Tm/.exec(block);
        const font = /\/(\S+) ([\d.]+) Tf/.exec(block);
        // Node builds with limited ICU can decode windows-1252 as Latin-1.
        const winAnsi = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
        const decoded = Buffer.from(hex, "hex").toString("latin1").replace(/[\x80-\x9f]/g, character => winAnsi[character.charCodeAt(0) - 128]);
        atoms.push({ text: decoded, x: Number(matrix[1]), y: Number(matrix[2]), size: Number(font[2]), bold: font[1].includes("Bold"), pageIndex });
      }
    }
    const objects = page.node.Resources()?.lookup(PDFName.of("XObject"));
    if (objects) for (const ref of objects.values()) {
      const object = pdf.context.lookup(ref);
      if (object.dict?.get(PDFName.of("Subtype"))?.toString() === "/Image") { images.push(object); pageImageCounts[pageIndex]++; }
    }
  }
  return { pdf, atoms, text: atoms.map(atom => atom.text).join("\n"), images, pageImageCounts };
}

test("only approved site checks with complete readable photo evidence can be exported", async () => {
  for (const status of ["draft", "pending", "changes", undefined]) {
    await assert.rejects(renderReport({ ...fixture(), status }, groups), /Only an approved/);
  }
  const incomplete = fixture();
  incomplete.photos.pop();
  await assert.rejects(renderReport(incomplete, groups), /all four/);
  const duplicate = fixture();
  duplicate.photos[1].key = "approach";
  await assert.rejects(renderReport(duplicate, groups), /all four/);
  const damaged = fixture();
  damaged.photos[0].dataUrl = "data:image/jpeg;base64,YmFk";
  await assert.rejects(renderReport(damaged, groups), /could not be read/);
});

test("the approved PDF includes review, site, every contact, photo and explicit measurement units", async () => {
  const report = fixture();
  const bytes = await renderReport(report, groups);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), "%PDF-");
  const result = await inspect(bytes);
  for (const expected of [report.site.name, report.site.address, report.site.preparedBy, report.site.email, report.approvedBy, report.notes, report.id, "Revision 3", "AIS13 - Synthetic CT", "Dec 15, 2026, 19:45 UTC", "0.5% grade", "0.25% grade", "32.5 ft", "480 V", "200 A", "Not verified", "Russellstoll power", "Supply breaker or fuse rating"]) {
    assert.ok(result.text.includes(expected), `Missing PDF text: ${expected}`);
  }
  for (const contact of report.contacts) for (const value of Object.values(contact)) assert.ok(result.text.includes(value));
  for (const [, label] of slots) assert.ok(result.text.includes(label));
  assert.equal(result.images.length, 4);
  assert.ok(!result.text.includes("Not verified A"));
  assert.ok(!result.text.includes("private-token-not-for-print"));
  assert.ok(!result.text.includes("private-reviewer-uid"));
  assert.match(result.pdf.getTitle(), /AIS13.*Synthetic planning facility/);
});

test("the approved PDF preserves both injector use choices and any site notes", async () => {
  const injector = { key: "injector", title: "Injector use", fields: [
    { key: "injectorUse", label: "Does your site plan to use a contrast injector in this trailer?" },
    { key: "injectorNotes", label: "Notes and follow-up", long: true, optional: true },
  ] };
  for (const answer of ["Yes", "No"]) {
    const report = fixture();
    report.fields.injectorUse = answer;
    report.fields.injectorNotes = "Injector plan confirmed with the site.";
    const { atoms } = await inspect(await renderReport(report, [...groups, injector]));
    assert.ok(atoms.some(atom => atom.text === "Injector use"));
    assert.ok(atoms.some(atom => atom.text === answer));
    assert.ok(atoms.some(atom => atom.text === report.fields.injectorNotes));
  }
});

test("degree measurements remain degrees and Unicode text cannot break report generation", async () => {
  const report = fixture();
  report.fields.gradeUnit = "Degrees";
  report.fields.pad = "Concrete pad – northeast → entrance; contact 李";
  const result = await inspect(await renderReport(report, groups));
  assert.ok(result.text.includes("0.5 degrees"));
  assert.ok(result.text.includes("0.25 degrees"));
  assert.ok(!result.text.includes("% grade"));
  assert.ok(result.text.includes("[U+2192]"));
  assert.ok(result.text.includes("[U+674E]"));
});

test("four corner readings retain signs, units and confirmation beside all eight keyed photos", async () => {
  const report = cornerFixture();
  // Retrieval order must not change the relationship between a reading and photo.
  report.levels.reverse();
  report.photos.reverse();
  const result = await inspect(await renderReport(report, cornerGroups));
  assert.equal(result.pdf.getAuthor(), "Advanced Imaging Services");
  assert.ok(result.text.includes("ADVANCED IMAGING SERVICES"));
  for (const value of ["-0.25°", "0°", "1.2 %", "-2 mm/m", "+0.125 in/ft", "4 mm", "-.5 in", "0.35 degrees"]) {
    assert.equal(result.atoms.filter(atom => atom.text === value).length, 2, `Measurement missing from table or photo: ${value}`);
  }
  for (const corner of ["Front left", "Front right", "Back right", "Back left"]) assert.ok(result.text.includes(corner));
  assert.ok(result.text.includes("Verified on instrument"));
  assert.ok(result.text.includes("Confirmed photo estimate"));
  assert.ok(!result.text.includes("Engineer verified"));
  assert.equal(result.images.length, 12);
  assert.deepEqual(result.pageImageCounts.filter(Boolean), [2, 2, 6, 2]);
  const firstSheet = result.atoms.find(atom => atom.text === "Landing pad level photos").pageIndex;
  const firstPage = result.atoms.filter(atom => atom.pageIndex === firstSheet).map(atom => atom.text);
  assert.ok(firstPage.includes("Point 1 · Front left"));
  assert.ok(firstPage.includes("Point 3 · Back right"));
  assert.ok(!firstPage.includes("Point 4 · Back left"));
  const finalPage = result.atoms.filter(atom => atom.pageIndex === firstSheet + 1).map(atom => atom.text);
  assert.equal(finalPage.filter(value => value === "Point 4 · Back left").length, 2);
  assert.ok(finalPage.includes("-.5 in") && finalPage.includes("0.35 degrees"));
});

test("incomplete, duplicate or mismatched corner readings and evidence cannot produce an approved PDF", async () => {
  const missingReading = cornerFixture();
  missingReading.levels.pop();
  await assert.rejects(renderReport(missingReading, cornerGroups), /both readings at all four corners/);
  const wrongPoint = cornerFixture();
  wrongPoint.levels[0].point = 4;
  await assert.rejects(renderReport(wrongPoint, cornerGroups), /both readings at all four corners/);
  const missingUnit = cornerFixture();
  missingUnit.levels[0].unit = "";
  await assert.rejects(renderReport(missingUnit, cornerGroups), /both readings at all four corners/);
  const missingPhoto = cornerFixture();
  missingPhoto.photos.pop();
  await assert.rejects(renderReport(missingPhoto, cornerGroups), /own matching photo/);
  const duplicatePhoto = cornerFixture();
  duplicatePhoto.photos[5].key = duplicatePhoto.photos[4].key;
  await assert.rejects(renderReport(duplicatePhoto, cornerGroups), /own matching photo/);
});

test("older reports retain their original slope values when exported with current field definitions", async () => {
  const result = await inspect(await renderReport(fixture(), cornerGroups));
  assert.ok(result.text.includes("0.5% grade"));
  assert.ok(result.text.includes("0.25% grade"));
  assert.ok(result.text.includes("This report predates the four-corner"));
  assert.equal(result.images.length, 4);
  assert.ok(!result.text.includes("Landing pad level photos"));
});

test("long notes and twenty contacts paginate without losing text or crossing page margins", async () => {
  const report = cornerFixture();
  report.levels[0].measurement = "+123456789012345678901234567890123456789";
  report.notes = `${"Reviewer instruction about the proposed landing pad. ".repeat(22)}REVIEW_END`;
  report.fields.pad = `${"UnbrokenReference".repeat(35)}PAD_END`;
  report.fields.powerNotes = `${"Facilities follow-up for the supply and access. ".repeat(12)}POWER_END`;
  report.contacts = Array.from({ length: 20 }, (_, index) => ({ role: `Additional site contact ${index + 1}`, name: `Contact ${index + 1} ${"Long family name ".repeat(4)}`, phone: `+1 555 010 ${String(index).padStart(4, "0")}`, email: `${"longcontact".repeat(10)}${index}@example.test` }));
  const result = await inspect(await renderReport(report, cornerGroups));
  assert.ok(result.pdf.getPageCount() >= 5);
  for (const sentinel of ["REVIEW_END", "PAD_END", "POWER_END"]) assert.ok(result.text.replace(/\s/g, "").includes(sentinel));
  for (const contact of report.contacts) {
    assert.ok(result.text.includes(contact.role));
    assert.ok(result.text.includes(contact.phone));
    assert.ok(result.text.replace(/\s/g, "").includes(contact.email));
  }
  assert.equal(result.images.length, 12);
  assert.ok(result.text.replace(/\s/g, "").includes(report.levels[0].measurement));
  const measureDoc = await PDFDocument.create();
  const regular = await measureDoc.embedFont(StandardFonts.Helvetica);
  const bold = await measureDoc.embedFont(StandardFonts.HelveticaBold);
  for (const atom of result.atoms) {
    const right = atom.x + (atom.bold ? bold : regular).widthOfTextAtSize(atom.text, atom.size);
    assert.ok(atom.x >= 42 && right <= 570.01, `Horizontal overflow on page ${atom.pageIndex + 1}: ${atom.text}`);
    assert.ok(atom.y >= 24 && atom.y + atom.size <= 767, `Vertical overflow on page ${atom.pageIndex + 1}: ${atom.text}`);
  }
  for (let index = 0; index < result.pdf.getPageCount(); index++) {
    assert.ok(result.atoms.some(atom => atom.pageIndex === index && atom.text === `${index + 1} / ${result.pdf.getPageCount()}`));
  }
});

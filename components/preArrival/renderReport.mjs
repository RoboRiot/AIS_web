import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const PAGE = [612, 792];
const MARGIN = 42;
const WIDTH = PAGE[0] - MARGIN * 2;
const BOTTOM = 59;
const colors = {
  ink: rgb(0.11, 0.235, 0.314),
  teal: rgb(0.078, 0.494, 0.478),
  orange: rgb(0.957, 0.604, 0.271),
  pale: rgb(0.957, 0.976, 0.973),
  line: rgb(0.82, 0.875, 0.88),
  muted: rgb(0.35, 0.42, 0.46),
  white: rgb(1, 1, 1),
};
const photoSlots = [
  ["approach", "Approach to the landing pad"],
  ["clearance", "Pad and surrounding space"],
  ["power", "Russellstoll location and label"],
  ["entry", "Route to the entrance"],
];
const corners = [
  ["front-left", "Front left"],
  ["front-right", "Front right"],
  ["back-right", "Back right"],
  ["back-left", "Back left"],
];
const axes = [["across", "Left to right"], ["along", "Front to back"]];
const levelSlots = corners.flatMap(([corner, cornerLabel], index) => axes.map(([axis, axisLabel]) => ({
  key: `pad-${corner}-${axis}`, point: index + 1, corner, cornerLabel, axis, axisLabel,
  label: `Point ${index + 1} · ${cornerLabel} · ${axisLabel}`,
})));
const legacySlopes = [
  { key: "gradeUnit", label: "Slope unit" },
  { key: "longSlope", label: "Front to back", unit: "slope" },
  { key: "crossSlope", label: "Side to side", unit: "slope" },
];
const levelValue = reading => `${reading.measurement}${reading.unit === "°" ? "" : " "}${reading.unit}`;
const sourceLabel = reading => reading.source === "photo" ? "From level photo" : reading.source === "manual" ? "Entered reading" : "Source not recorded";
const confirmationLabel = reading => reading.confirmation === "centered" ? "Confirmed photo estimate" : reading.confirmation === "engineer" ? "Verified on instrument" : "Confirmation not recorded";

function displayDate(value, dateOnly = false) {
  if (!value) return "Not recorded";
  const date = new Date(dateOnly ? `${value}T12:00:00Z` : value);
  if (!Number.isFinite(date.getTime())) return String(value);
  const day = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  }).format(date);
  return dateOnly ? day : `${day}, ${date.toISOString().slice(11, 16)} UTC`;
}

function measurement(field, value, fields) {
  if (!field.unit || !value || value === "Not verified") return value;
  if (field.unit === "slope") {
    if (fields.gradeUnit === "Degrees") return `${value} degrees`;
    if (fields.gradeUnit === "Percent grade") return `${value}% grade`;
    return `${value} (slope unit not recorded)`;
  }
  return `${value} ${field.unit}`;
}

/** Render the approved, immutable report returned by the private report endpoint. */
export async function renderReport(report, groups) {
  if (report?.status !== "approved") {
    throw new Error("Only an approved site check can be exported.");
  }
  if (!Array.isArray(groups) || !groups.length || groups.some(group => !Array.isArray(group.fields))) {
    throw new Error("The site check field definitions are unavailable.");
  }
  let levels = [];
  if (report.levels != null) {
    if (!Array.isArray(report.levels) || report.levels.length !== levelSlots.length ||
        levelSlots.some(slot => report.levels.filter(reading => reading?.key === slot.key &&
          reading.point === slot.point && reading.corner === slot.corner && reading.axis === slot.axis &&
          String(reading.measurement ?? "").trim() && String(reading.unit ?? "").trim()).length !== 1)) {
      throw new Error("The approved site check must include both readings at all four corners.");
    }
    levels = levelSlots.map(slot => ({ ...slot, ...report.levels.find(reading => reading.key === slot.key) }));
  }
  if (!Array.isArray(report.photos) ||
      photoSlots.some(([key]) => report.photos.filter(photo => photo?.key === key).length !== 1)) {
    throw new Error("The approved site check must include all four site photos.");
  }
  if (report.photos.length !== photoSlots.length + levels.length ||
      levels.some(reading => report.photos.filter(photo => photo?.key === reading.key).length !== 1)) {
    throw new Error("Each landing pad reading must have its own matching photo.");
  }

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // Standard PDF fonts support Latin text. Preserve other characters as explicit
  // Unicode code points rather than dropping them or failing an entire export.
  const supported = new Map();
  const text = value => Array.from(String(value ?? "").normalize("NFC")
    .replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ""))
    .map(character => {
      if (character === "\n") return character;
      if (!supported.has(character)) {
        try { font.encodeText(character); supported.set(character, character); }
        catch { supported.set(character, `[U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`); }
      }
      return supported.get(character);
    }).join("");

  const trailer = `AIS${report.trailer?.number ?? "?"}`;
  const revision = String(report.revision ?? "Not recorded");
  pdf.setTitle(text(`${trailer} - Pre-arrival site check - ${report.site?.name || "Site"}`));
  pdf.setAuthor("Advanced Imaging Services");
  pdf.setSubject("Approved preliminary site planning record");
  pdf.setCreator("Advanced Imaging Services");

  // Decode every image before drawing so damaged or missing evidence cannot
  // silently become a completed report with an empty photo panel.
  const images = [], levelImages = [];
  for (const [key, label] of [...photoSlots, ...levels.map(reading => [reading.key, reading.label])]) {
    const photo = report.photos.find(item => item.key === key);
    if (typeof photo.dataUrl !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo.dataUrl)) {
      throw new Error(`The site photo for ${label.toLowerCase()} is unavailable.`);
    }
    try {
      const image = await pdf.embedJpg(photo.dataUrl);
      if (!(image.width > 0 && image.height > 0)) throw new Error("Invalid image size");
      if (key.startsWith("pad-")) levelImages.push({ image, reading: levels.find(reading => reading.key === key) });
      else images.push({ image, label: photo.label || label });
    } catch {
      throw new Error(`The site photo for ${label.toLowerCase()} could not be read.`);
    }
  }

  let page, cursor;
  const wrap = (value, width, size = 10, face = font) => {
    const lines = [];
    for (const paragraph of text(value).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        if (face.widthOfTextAtSize(line ? `${line} ${word}` : word, size) <= width) {
          line = line ? `${line} ${word}` : word;
          continue;
        }
        if (line) { lines.push(line); line = ""; }
        // Email addresses, identifiers and unbroken notes must also wrap.
        for (const character of word) {
          if (line && face.widthOfTextAtSize(line + character, size) > width) {
            lines.push(line); line = "";
          }
          line += character;
        }
      }
      lines.push(line);
    }
    return lines;
  };
  const draw = (value, x, top, size = 10, face = font, color = colors.ink) => {
    page.drawText(text(value), { x, y: top - size, size, font: face, color });
  };
  const rule = (y, color = colors.line) => page.drawLine({
    start: { x: MARGIN, y }, end: { x: PAGE[0] - MARGIN, y }, thickness: 0.65, color,
  });
  const newPage = (first = false) => {
    page = pdf.addPage(PAGE);
    page.drawRectangle({ x: 0, y: PAGE[1] - 7, width: PAGE[0], height: 7, color: colors.orange });
    if (first) {
      draw("AIS", MARGIN, 766, 35, bold);
      draw("ADVANCED IMAGING SERVICES", 112, 761, 12, bold);
      draw("Site readiness & delivery planning", 112, 742, 9.5, font, colors.muted);
      draw("PRELIMINARY PLANNING RECORD", MARGIN, 711, 8.5, bold, colors.teal);
      draw("Pre-arrival site check", MARGIN, 693, 25, bold);
      cursor = 651;
    } else {
      draw("AIS", MARGIN, 762, 24, bold);
      draw("Pre-arrival site check", 99, 757, 14, bold);
      draw(`${trailer}  /  REV ${revision}`, 425, 753, 9, bold, colors.teal);
      rule(729);
      cursor = 714;
    }
  };
  const ensure = height => { if (cursor - height < BOTTOM) newPage(); };
  const paragraph = (value, { size = 10, face = font, color = colors.ink, gap = 10, inset = 0 } = {}) => {
    const leading = size * 1.45;
    for (const line of wrap(value, WIDTH - inset, size, face)) {
      ensure(leading);
      draw(line, MARGIN + inset, cursor, size, face, color);
      cursor -= leading;
    }
    cursor -= gap;
  };
  const section = (title, description = "", nextHeight = 65) => {
    const descriptionHeight = description ? wrap(description, WIDTH, 9.5).length * 9.5 * 1.45 + 10 : 0;
    ensure(35 + descriptionHeight + nextHeight);
    cursor -= 4;
    page.drawRectangle({ x: MARGIN, y: cursor - 23, width: 3, height: 20, color: colors.orange });
    draw(title, MARGIN + 12, cursor, 14, bold);
    cursor -= 31;
    if (description) paragraph(description, { size: 9.5, color: colors.muted, gap: 10 });
  };
  const rowHeight = (label, value) => Math.max(wrap(label, 140, 9.5, bold).length,
    wrap(value === "" || value == null ? "Not provided" : value, WIDTH - 176, 10).length) * 14.5 + 18;
  const row = (label, value) => {
    const size = 10, leading = 14.5, padding = 9, labelWidth = 158;
    const labelLines = wrap(label, labelWidth - padding * 2, 9.5, bold);
    const valueLines = wrap(value === "" || value == null ? "Not provided" : value, WIDTH - labelWidth - padding * 2, size);
    const total = Math.max(labelLines.length, valueLines.length);
    let offset = 0;
    // Keep an ordinary row intact. Exceptionally long rows continue naturally.
    if (total * leading + padding * 2 <= 650) ensure(total * leading + padding * 2);
    while (offset < total) {
      ensure(leading + padding * 2);
      const available = Math.max(1, Math.floor((cursor - BOTTOM - padding * 2) / leading));
      const count = Math.min(available, total - offset);
      const height = count * leading + padding * 2;
      page.drawRectangle({ x: MARGIN, y: cursor - height, width: labelWidth, height, color: colors.pale });
      for (let index = 0; index < count; index++) {
        const top = cursor - padding - index * leading;
        if (labelLines[offset + index]) draw(labelLines[offset + index], MARGIN + padding, top, 9.5, bold);
        else if (offset && index === 0) draw("(continued)", MARGIN + padding, top, 9, font, colors.muted);
        if (valueLines[offset + index]) draw(valueLines[offset + index], MARGIN + labelWidth + padding, top, size);
      }
      cursor -= height;
      rule(cursor);
      offset += count;
      if (offset < total) newPage();
    }
  };
  const levelTable = () => {
    // Keep this small four-row table together so both axes remain easy to compare.
    const readingLines = levels.map(reading => wrap(levelValue(reading), 182, 11, bold));
    const heights = corners.map((_, index) => Math.max(55, Math.max(readingLines[index * 2].length, readingLines[index * 2 + 1].length) * 13 + 38));
    ensure(135 + heights.reduce((sum, height) => sum + height, 0));
    section("Landing pad readings", "Four corners of the planned trailer footprint, with a reading in each direction at every point.");
    const widths = [128, 200, 200];
    const headings = ["POINT / LOCATION", "LEFT TO RIGHT", "FRONT TO BACK"];
    let x = MARGIN;
    page.drawRectangle({ x, y: cursor - 26, width: WIDTH, height: 26, color: colors.ink });
    headings.forEach((heading, index) => { draw(heading, x + 9, cursor - 8, 8.5, bold, colors.white); x += widths[index]; });
    cursor -= 26;
    corners.forEach(([, label], index) => {
      const height = heights[index];
      page.drawRectangle({ x: MARGIN, y: cursor - height, width: WIDTH, height, color: index % 2 === 0 ? colors.pale : colors.white });
      draw(`Point ${index + 1}`, MARGIN + 9, cursor - 9, 10, bold);
      draw(label, MARGIN + 9, cursor - 26, 9, font, colors.muted);
      for (let axis = 0; axis < 2; axis++) {
        const reading = levels[index * 2 + axis];
        const left = MARGIN + widths[0] + axis * widths[1] + 9;
        const lines = readingLines[index * 2 + axis];
        lines.forEach((line, lineIndex) => draw(line, left, cursor - 7 - lineIndex * 13, 11, bold));
        draw(sourceLabel(reading), left, cursor - 10 - lines.length * 13, 8.2, font, colors.muted);
        draw(confirmationLabel(reading), left, cursor - 23 - lines.length * 13, 8.2, font, colors.muted);
      }
      cursor -= height;
      rule(cursor);
    });
    cursor -= 9;
    if (levels.some(reading => reading.source === "photo")) paragraph("A centered-bubble photo records an approximate zero, not a measured numeric angle.", { size: 9, color: colors.muted, gap: 8 });
  };

  newPage(true);
  paragraph("REVIEWED AND APPROVED", { size: 10, face: bold, color: colors.teal, gap: 5 });
  paragraph("Measurements and photos describe the proposed site. Confirm requirements against the assigned trailer's current drawing.", { size: 9.5, color: colors.muted, gap: 15 });
  row("Facility", report.site?.name);
  row("Site address", report.site?.address);
  row("Assigned trailer", `${trailer}${report.trailer?.model ? ` - ${report.trailer.model}` : ""}`);
  row("Site check date", displayDate(report.site?.date, true));
  row("Prepared by", report.site?.preparedBy);
  row("Preparer email", report.site?.email);

  section("AIS review");
  row("Approved by", report.approvedBy);
  row("Approved at", displayDate(report.approvedAt));
  if (report.reviewedBy && report.reviewedBy !== report.approvedBy) row("Reviewed by", report.reviewedBy);
  if (report.reviewedAt && report.reviewedAt !== report.approvedAt) row("Reviewed at", displayDate(report.reviewedAt));
  row("Submitted at", displayDate(report.submittedAt));
  row("Report reference", `${report.id || "Not recorded"}\nRevision ${revision}`);
  row("Reviewer notes", report.notes || "No additional reviewer notes.");

  const firstFlag = Array.isArray(report.flags) ? report.flags[0] : null;
  section("Follow-up items", "These recorded items remain visible after review. Refer to the section notes and reviewer instructions for next steps.", firstFlag ? wrap(`1. ${firstFlag}`, WIDTH).length * 14.5 + 7 : 30);
  if (Array.isArray(report.flags) && report.flags.length) {
    report.flags.forEach((flag, index) => paragraph(`${index + 1}. ${flag}`, { size: 10, gap: 7 }));
  } else {
    paragraph("No follow-up items were flagged in the submitted site check.");
  }

  const legacy = !levels.length && legacySlopes.some(field => report.fields?.[field.key] != null);
  let hasLevelTable = false;
  for (const group of groups) {
    const oldLevel = group.key === "level" && legacy && !group.fields.some(field => field.unit === "slope");
    const first = group.fields[0];
    const firstHeight = first ? Math.min(300, rowHeight(first.label, measurement(first, report.fields?.[first.key], report.fields || {}))) : 65;
    section(group.title, oldLevel ? "Previously recorded site slopes. This report predates the four-corner measurement checklist." : group.description, firstHeight);
    for (const field of group.fields) {
      row(field.label, measurement(field, report.fields?.[field.key], report.fields || {}));
    }
    if (oldLevel) for (const field of legacySlopes) {
      if (!group.fields.some(item => item.key === field.key)) row(field.label, measurement(field, report.fields?.[field.key], report.fields || {}));
    }
    cursor -= 12;
    if (group.key === "level" && levels.length) { levelTable(); hasLevelTable = true; }
  }
  if (levels.length && !hasLevelTable) levelTable();

  const contactValue = contact => [contact.name || "Name not recorded", `Phone: ${contact.phone || "Not recorded"}`, `Email: ${contact.email || "Not recorded"}`].join("\n");
  const firstContact = report.contacts?.[0];
  section("Site contacts", "Contacts supplied for delivery planning and site coordination.", firstContact ? rowHeight(firstContact.role || "Site contact", contactValue(firstContact)) : 30);
  if (Array.isArray(report.contacts) && report.contacts.length) {
    for (const contact of report.contacts) {
      row(contact.role || "Site contact", contactValue(contact));
    }
  } else {
    paragraph("No site contacts were recorded.");
  }

  // Two large, uncropped evidence images per page retain readable labels and
  // enough detail to review the approach, pad, power connection and entry route.
  for (let index = 0; index < images.length; index++) {
    if (index % 2 === 0) {
      newPage();
      section(index === 0 ? "Site photo evidence" : "Site photo evidence (continued)");
    }
    const { image, label } = images[index];
    const captionLines = wrap(`${index + 1}. ${label}`, WIDTH - 20, 11, bold);
    const captionHeight = captionLines.length * 15 + 20;
    const imageHeight = 225;
    ensure(captionHeight + imageHeight + 16);
    page.drawRectangle({ x: MARGIN, y: cursor - captionHeight - imageHeight, width: WIDTH, height: captionHeight + imageHeight, color: colors.pale, borderColor: colors.line, borderWidth: 0.6 });
    captionLines.forEach((line, lineIndex) => draw(line, MARGIN + 10, cursor - 10 - lineIndex * 15, 11, bold));
    const scaled = image.scaleToFit(WIDTH - 20, imageHeight - 16);
    page.drawImage(image, { x: MARGIN + (WIDTH - scaled.width) / 2, y: cursor - captionHeight - imageHeight + (imageHeight - scaled.height) / 2, width: scaled.width, height: scaled.height });
    cursor -= captionHeight + imageHeight + 18;
  }

  // Six uncropped level photos per page, matched by reading key rather than
  // upload order. Both directions of each point appear next to one another.
  const gap = 12, cardWidth = (WIDTH - gap) / 2, cardHeight = 184;
  let sheetTop;
  for (let index = 0; index < levelImages.length; index++) {
    if (index % 6 === 0) {
      newPage();
      section(index === 0 ? "Landing pad level photos" : "Landing pad level photos (continued)", "Each photo is paired with its recorded measurement. See the reading table for source and confirmation.");
      sheetTop = cursor;
    }
    const { image, reading } = levelImages[index];
    const x = MARGIN + (index % 2) * (cardWidth + gap);
    const top = sheetTop - Math.floor((index % 6) / 2) * (cardHeight + gap);
    page.drawRectangle({ x, y: top - cardHeight, width: cardWidth, height: cardHeight, color: colors.pale, borderColor: colors.line, borderWidth: 0.6 });
    draw(`Point ${reading.point} · ${reading.cornerLabel}`, x + 9, top - 9, 9.5, bold);
    draw(reading.axisLabel, x + 9, top - 23, 9, font, colors.muted);
    const values = wrap(levelValue(reading), cardWidth - 18, 11, bold);
    values.forEach((value, lineIndex) => draw(value, x + 9, top - 39 - lineIndex * 13, 11, bold, colors.teal));
    const imageHeight = 118 - (values.length - 1) * 13;
    const scaled = image.scaleToFit(cardWidth - 18, imageHeight);
    page.drawImage(image, { x: x + (cardWidth - scaled.width) / 2, y: top - cardHeight + 8 + (imageHeight - scaled.height) / 2, width: scaled.width, height: scaled.height });
  }

  const pages = pdf.getPages();
  pages.forEach((item, index) => {
    page = item;
    rule(43);
    draw(`${trailer}  |  Preliminary site check  |  Revision ${revision}`, MARGIN, 33, 8, font, colors.muted);
    const count = `${index + 1} / ${pages.length}`;
    draw(count, PAGE[0] - MARGIN - font.widthOfTextAtSize(count, 8), 33, 8, font, colors.muted);
  });
  return pdf.save();
}

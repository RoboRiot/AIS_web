"use strict";

const displayNumber = (number) => "AIS" + String(number).padStart(2, "0");
const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

// A standalone number refers to a trailer, even when a different scanner's
// model, machine ID or VIN happens to contain the same digits.
function numberQuery(term) {
  const match = normalize(term).match(
    /^(?:(?:trailer|ais)\s*)?[-_#]?\s*([0-9]+)$/,
  );
  return match ? match[1].replace(/^0+(?=\d)/, "") : "";
}

// Build once per directory snapshot. Numeric prefixes resolve from a map and
// the text search reuses normalized fields. Keep the original order at rest.
function buildTrailerSearch(fleet, includeDirectoryFields = false) {
  const rows = Array.isArray(fleet) ? fleet : [];
  const prefixes = new Map();
  const entries = rows.map((row) => {
    const n = Number(row.number);
    const digits = Number.isSafeInteger(n) && n > 0 ? String(n) : "";
    if (digits) {
      for (const key of new Set([digits, digits.padStart(2, "0")])) {
        for (let i = 1; i <= key.length; i++) {
          const prefix = key.slice(0, i);
          if (!prefixes.has(prefix)) prefixes.set(prefix, []);
          prefixes.get(prefix).push(row);
        }
      }
    }
    const values = [
      digits && displayNumber(n),
      digits && "AIS" + digits,
      row.name,
      row.model,
      row.machineId,
      row.associatedMachineId,
    ];
    if (includeDirectoryFields) {
      values.push(
        row.id,
        row.vin,
        row.currentClientName,
        row.currentClientAddress,
        row.mondayFolderName,
      );
    }
    return { row, digits, fields: values.filter(Boolean).map(normalize) };
  });
  for (const list of prefixes.values())
    list.sort((a, b) => Number(a.number) - Number(b.number));

  return function search(term) {
    const q = normalize(term);
    if (!q) return rows;
    const digits = numberQuery(q);
    if (digits) {
      const hits = prefixes.get(digits) || [];
      if (!includeDirectoryFields) return hits;
      // The fleet directory also supports searching partial VINs and sites.
      const first = new Set(hits);
      return [
        ...hits,
        ...entries
          .filter(
            ({ row, fields }) =>
              !first.has(row) && fields.some((v) => v.includes(q)),
          )
          .map(({ row }) => row),
      ];
    }
    const words = q
      .split(" ")
      .map((part) => ({
        part,
        explicit: /^(?:ais|#)/.test(part) ? numberQuery(part) : "",
      }));
    return entries
      .filter(({ fields, digits }) =>
        words.every(({ part, explicit }) =>
          explicit
            ? digits === explicit
            : fields.some((value) => value.includes(part)),
        ),
      )
      .map(({ row }) => row);
  };
}

module.exports = { buildTrailerSearch, displayNumber, numberQuery };

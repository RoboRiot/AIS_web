// Exact historical records verified against the checked-in CT OEM catalogs.
// Fill missing identifiers only; never change visibility, inventory, or images.
const verifiedRecords = {
  "0fb5612eaccc": ["2378286", "GE", "CT"],
  "1ba963141b0b": ["2326523", "GE", "CT"],
  "temp-62": ["5120815", "GE", "CT"],
  "3c00dfa56d1e": ["2266521-4", "GE", "CT"],
  "e7efa173f606": ["5116570", "GE", "CT"],
  "f1002a70b12d": ["2137958-3", "GE", "CT"],
  "a761c231a605": ["5136400-3", "GE", "CT"],
  "7aa4615a6b0f": ["2318808-3", "GE", "CT"],
  "782a42ec330f": ["2256729", "GE", "CT"],
};

const namedCtParts = new Map([
  ["temp-50", ["46-321056G1", "Stationary Buffer"]],
  ["temp-52", ["46288512G1", "Gentry I/O Board"]],
  ["dc6656cc138a", ["46-321053P1", "Stationary Terminal"]],
]);

export const getVerifiedLegacyMetadata = (product = {}) => {
  // Research and source links are recorded in docs/product-url-research-2026-09-16.md.
  const id = String(product.id);
  const pn = String(product.PN || "").trim().toUpperCase();
  const named = namedCtParts.get(id);
  if (named && product.OEM === "GE" && product.Modality === "CT" &&
      (!pn || pn === named[0]) && product.Name === named.join(" ") &&
      String(product.Description || "").startsWith(named.join(" "))) {
    return { PN: named[0], Description: `${product.Name} for GE CT. Contact AIS to confirm compatibility, availability and pricing.` };
  }
  // Exact GE listing: services.gehealthcare.com/gehcstorefront/p/5371622-50.
  // Repair this imported record only, without changing inventory or visibility.
  if (id === "8d681b73850a" && pn === "5371622-50" &&
      /^(?:-50\s+)?Bezel Cable Harness$/i.test(String(product.Name || "").trim()) &&
      /^(?:5371622-50\s+A Bezel Cable Harness Hypertronics|GE MRI A Bezel Cable Harness, part number 5371622-50\.)/i.test(String(product.Description || "").trim()) &&
      (!product.OEM || /^GE$/i.test(String(product.OEM)))) {
    return { PN: "5371622-50", OEM: "GE", Modality: "MRI", replacesLegacyModality: "CT",
      Description: "GE MRI A Bezel Cable Harness, part number 5371622-50. Contact Advanced Imaging Services to confirm compatibility, condition, current availability, and lead time." };
  }
  // Original item and official GE listing agree on the exact motor, not -H.
  // The historical CT classification was an import error; see the URL audit.
  if (id === "9f27cda675d8" && (!pn || pn === "46-282360P1") &&
      /^46-282360P1\s+Long Drive Motor$/i.test(String(product.Name || "").trim()) &&
      /^46-282360P1\s+Long Drive Motor MG3-A7\b/i.test(String(product.Description || "").trim()) &&
      (!product.OEM || /^GE$/i.test(String(product.OEM)))) {
    return { PN: "46-282360P1", OEM: "GE", Modality: "MRI", replacesLegacyModality: "CT",
      Description: "GE MRI long drive motor, part number 46-282360P1. Contact Advanced Imaging Services to confirm compatibility, condition, current availability, and lead time." };
  }
  // The historical and current record both identify this preamp in its name.
  if (id === "bbebb2371560" && (!pn || pn === "46-264442G3") &&
      /^46-264442G3\s+1\.5T\s+Preamp$/i.test(String(product.Name || "").trim())) {
    return { PN: "46-264442G3", OEM: "GE", Modality: "MRI" };
  }
  // Exact record + name guards; evidence is in docs/lead-measurement-repairs-2026-09-21.md.
  if (id === "temp-41" && (!pn || pn === "46-170021P10") &&
      /^46-170021p10\s+fuse$/i.test(String(product.Name || "").trim())) {
    return { PN: "46-170021P10", OEM: "GE", Modality: "CT" };
  }
  if (id === "a60097f343dc" && (!pn || pn === "BSX73-0893E") &&
      /^BSX73-0893E\s+Converter-16$/i.test(String(product.Name || "").trim())) {
    return { PN: "BSX73-0893E", OEM: "Toshiba", Modality: "CT" };
  }
  if (id === "b2ede27a56cb" && ["0977", "BSX73-0977E"].includes(pn) &&
      /BSX73-0977\*?E\s+ADC2/i.test(product.Description || "")) {
    return { PN: "BSX73-0977E", OEM: "Toshiba", Modality: "CT" };
  }
  if (id === "temp-296" && (!pn || pn === "CXB-400C") &&
      /Toshiba\s+CXB\s*[-\u2013\u2014]\s*400C\s+CT\s+Tube/i.test(product.Name || "")) {
    return { PN: "CXB-400C", OEM: "Toshiba", Modality: "CT" };
  }
  const match = verifiedRecords[String(product.id)];
  if (!match || String(product.PN || "").trim().toUpperCase() !== match[0]) return {};
  return { OEM: match[1], Modality: match[2] };
};

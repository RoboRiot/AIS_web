import { PRODUCTION_SITE_URL } from "../../site.config.mjs";
import { categoryFor, oldCategoryDestinations } from "./seoRoutes.mjs";
import { buildProductIdSuffix, parseProductIdSuffix } from "./productIdSlug.mjs";
import { cleanCatalogProductName } from "./catalogProductQuality.mjs";

export const BASE_URL = PRODUCTION_SITE_URL;

const PRODUCT_CODE_PATTERN = /\b(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9-]{4,}\b/gi;

export const cleanText = (value) => {
  if (!value || /^nan$/i.test(String(value).trim())) return "";
  return value
    .toString()
    .replace(/\?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export const truncateText = (value, maxLength = 160) => {
  const text = cleanText(value);
  if (text.length <= maxLength) return text;
  const truncated = text.slice(0, maxLength + 1);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${truncated.slice(0, lastSpace > 80 ? lastSpace : maxLength).trim()}...`;
};

export const slugify = (value) => {
  if (!value) return "";
  return value
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

export const buildProductSlug = (product) => {
  if (!product) return "";
  const existingId = parseProductIdSuffix(product.Slug);
  if (existingId && existingId === String(product.id || "")) {
    return String(product.Slug).toLowerCase();
  }

  const storedSlug = slugify(product.Slug);
  const nameSlug = slugify(cleanCatalogProductName(product));
  const partNumbers = getProductPartNumbers(product).map(slugify).filter(Boolean);
  const pieces = [storedSlug || nameSlug];

  for (const partNumber of partNumbers.slice(0, 2)) {
    if (partNumber && !nameSlug.includes(partNumber)) pieces.push(partNumber);
  }

  const idSuffix = buildProductIdSuffix(product.id);
  const maxLength = 180;
  const prefixLimit = Math.max(1, maxLength - idSuffix.length);
  const prefix = pieces
    .filter(Boolean)
    .join("-")
    .slice(0, prefixLimit)
    .replace(/-+$/g, "") || "part";

  return `${prefix}${idSuffix}`;
};

export const buildProductHref = (product) => {
  const slug = buildProductSlug(product);
  return slug ? `/products/${slug}` : null;
};

export const parseProductSlug = (slug) => {
  if (!slug) return { id: null, nameSlug: "" };
  const encodedId = parseProductIdSuffix(slug);
  const nameSlug = slugify(slug);
  const idPatterns = [
    /(?:^|-)(temp-\d+)$/i,
    /(?:^|-)(sc[a-z0-9]{8,})$/i,
    /(?:^|-)([a-f0-9]{12,13})$/i,
    /(?:^|-)(\d{5,})$/,
  ];
  const matchedId = idPatterns
    .map((pattern) => nameSlug.match(pattern)?.[1])
    .find(Boolean) || null;
  return {
    id: encodedId || (
      matchedId && matchedId.toLowerCase().startsWith("sc")
        ? matchedId.toUpperCase()
        : matchedId?.toLowerCase() || null
    ),
    nameSlug,
  };
};

export const getProductUrl = (slug) =>
  `${BASE_URL}/products/${slug}`;

export const parseProductSpecs = (product) => {
  const specs = {};
  const fields = { "part number": "partNumber", "serial number": "serialNumber",
    "system model": "systemModel", "system manufacturer": "manufacturer", category: "category" };
  // Catalog normalization may flatten newlines; a following label still ends the value.
  const labels = [...Object.keys(fields), "call for pricing", "description"].join("|");
  const pattern = new RegExp(`\\b(${labels})\\s*:\\s*([^\\r\\n]*?)(?=\\r?\\n|\\b(?:${labels})\\s*:|$)`, "gi");
  for (const match of String(product?.Description || "").matchAll(pattern)) {
    const field = fields[match[1].toLowerCase()];
    const value = cleanText(match[2]);
    if (field && value) specs[field] = value;
  }
  return specs;
};

export const getProductPartNumbers = (product) => {
  const specs = parseProductSpecs(product);
  const explicitPartValues = [product?.PN, specs.partNumber];
  const searchableTextValues = [product?.Name, product?.Description];
  const values = new Set();

  explicitPartValues.filter(Boolean).forEach((value) => {
    cleanText(value)
      .split(/[,/|;]/)
      .map((part) => cleanText(part))
      .filter(Boolean)
      .forEach((part) => values.add(part));
  });

  [...explicitPartValues, ...searchableTextValues].filter(Boolean).forEach((value) => {
    const matches = cleanText(value).match(PRODUCT_CODE_PATTERN) || [];
    matches.forEach((match) => values.add(match.toUpperCase()));
  });

  return [...values].filter((value) => !/^temp-\d+$/i.test(value)).slice(0, 8);
};

export const buildProductKeywords = (product) => {
  const specs = parseProductSpecs(product);
  const partNumbers = getProductPartNumbers(product);
  const name = cleanText(product?.Name);
  const oem = cleanText(product?.OEM || specs.manufacturer);
  const modality = cleanText(product?.Modality || specs.category);
  const model = cleanText(product?.Machine || specs.systemModel);
  const productType = name.match(/\b(CT Tube|MRI|CT|PET\/CT|Tube|Coil|Detector|Board|Power Supply)\b/i)?.[0];

  return [
    name,
    ...partNumbers,
    ...partNumbers.map((part) => `${part} ${productType || "part"}`),
    model,
    model && productType ? `${model} ${productType}` : "",
    oem && modality ? `${oem} ${modality} part` : "",
    modality && productType ? `${modality} ${productType}` : "",
    "medical imaging parts",
    "CT and MRI parts",
  ].filter(Boolean);
};

export const buildProductSeoTitle = (product) => {
  const name = cleanCatalogProductName(product) || "Imaging Part";
  const specs = parseProductSpecs(product);
  const partNumbers = getProductPartNumbers(product);
  const primaryPart = partNumbers[0] && !name.toLowerCase().includes(partNumbers[0].toLowerCase())
    ? partNumbers[0]
    : "";
  const oem = cleanText(product?.OEM || specs.manufacturer);
  const modality = cleanText(product?.Modality || specs.category);
  const productLabel = [name, primaryPart].filter(Boolean).join(" ");
  const suffix = [oem, modality && `${modality} Part`].filter(Boolean).join(" ");
  const title = suffix
    ? `${productLabel} | ${suffix} | Advanced Imaging Services`
    : `${productLabel} | Advanced Imaging Services`;

  if (title.length <= 70) return title;
  const compactTitle = suffix ? `${productLabel} | ${suffix}` : `${productLabel} | AIS`;
  if (compactTitle.length <= 70) return compactTitle;

  if (primaryPart) {
    const compactSuffix = ` ${primaryPart} | AIS`;
    const availableNameLength = Math.max(18, 70 - compactSuffix.length - 3);
    return `${truncateText(name, availableNameLength)}${compactSuffix}`;
  }

  return `${truncateText(name, 61)} | AIS`;
};

export const buildProductSeoDescription = (product) => {
  const name = cleanCatalogProductName(product) || "Imaging part";
  const specs = parseProductSpecs(product);
  const partNumbers = getProductPartNumbers(product);
  const oem = cleanText(product?.OEM || specs.manufacturer);
  const modality = cleanText(product?.Modality || specs.category);
  const model = cleanText(product?.Machine || specs.systemModel);
  const identifiers = partNumbers.length ? ` Part numbers: ${partNumbers.slice(0, 4).join(", ")}.` : "";
  const compatibility = [oem, model, modality].filter(Boolean).join(" ");

  return truncateText(
    `${name} medical imaging part sourcing support from Advanced Imaging Services.${identifiers} Request current availability, pricing, and compatibility confirmation${compatibility ? ` for ${compatibility} systems` : ""}.`,
    170
  );
};

export const buildProductImageAlt = (product, index = 0) => {
  const name = cleanCatalogProductName(product) || "Imaging part";
  const partNumbers = getProductPartNumbers(product);
  const primaryPart = partNumbers[0] ? ` ${partNumbers[0]}` : "";
  return cleanText(`${name}${primaryPart} product image${index ? ` ${index + 1}` : ""}`);
};

export const buildPartsCategoryHref = (oem, modality) => {
  const normalizedOem = slugify(oem);
  const normalizedModality = slugify(modality);
  const oemSlug = normalizedOem.startsWith("ge")
    ? "ge"
    : normalizedOem.startsWith("siemens")
      ? "siemens"
      : /^(toshiba|canon)/.test(normalizedOem)
        ? "toshiba"
        : normalizedOem.startsWith("philips")
          ? "philips"
          : normalizedOem;
  const modalitySlug = normalizedModality.includes("pet")
    ? "pet-ct"
    : normalizedModality.includes("mri") || normalizedModality === "mr"
      ? "mri"
      : normalizedModality.includes("ct")
        ? "ct"
        : normalizedModality;
  const path = `/parts/${oemSlug}/${modalitySlug}`;
  return categoryFor({ oem: oemSlug, modality: modalitySlug })
    ? path : oldCategoryDestinations.get(path) || "/parts";
};

const modalities = [
  { slug: "mri", label: "MRI" },
  { slug: "ct", label: "CT" },
  { slug: "pet-ct", label: "PET/CT" },
];

// Rendering, navigation, links and sitemap must agree on supported combinations.
export const catalogGroups = ["GE", "Siemens", "Toshiba", "Philips"].map((name) => ({
  name,
  slug: name.toLowerCase(),
  modalities: name === "Toshiba" ? modalities.slice(0, 2) : modalities,
}));
export const PART_CATEGORY_PATHS = catalogGroups.flatMap((group) =>
  group.modalities.map(({ slug }) => `/parts/${group.slug}/${slug}`));

export function categoryFor({ oem, modality }) {
  const group = catalogGroups.find((item) => item.slug === oem);
  const type = group?.modalities.find((item) => item.slug === modality);
  return type ? { oem: group.name, modality: type.label } : null;
}

export const oldCategoryDestinations = new Map([
  ["/parts/ge/cath-lab", "/parts?modality=Cath%20Lab"],
  // The source records include both GE and Ge; OEM filters are case-sensitive.
  ["/parts/ge/r-f", "/parts?modality=R%2FF"],
  ["/parts/philips/r-f", "/parts?modality=R%2FF"],
  ["/parts/nan/nan", "/parts"],
]);

export const CORE_SITEMAP_ENTRIES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/parts", changeFrequency: "weekly", priority: 0.8 },
  { path: "/services", changeFrequency: "weekly", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/trailers", changeFrequency: "weekly", priority: 0.85 },
  ...PART_CATEGORY_PATHS.map((path) => ({
    path,
    changeFrequency: "weekly",
    priority: 0.76,
  })),
];

export const STATIC_SITEMAP_PATHS = [
  "/sitemaps/core/sitemap.xml",
  "/sitemaps/services/sitemap.xml",
  "/sitemaps/trailers/sitemap.xml",
];

export const LEGACY_TRAILER_REDIRECTS = [
  ["/mobile-mri-and-ct-trailer-rentals", "/trailers"],
  ["/services/mobile-mri-trailer-rental", "/trailers/mobile-mri-trailer-rental"],
  ["/services/mobile-ct-trailer-rental", "/trailers/mobile-ct-trailer-rental"],
  ["/services/mobile-pet-ct-trailer", "/trailers/mobile-pet-ct-trailer-rental"],
].map(([source, destination]) => ({ source, destination, permanent: true }));

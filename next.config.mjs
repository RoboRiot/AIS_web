import { PRODUCTION_SITE_URL } from "./site.config.mjs";
import { LEGACY_TRAILER_REDIRECTS, oldCategoryDestinations } from "./app/data/seoRoutes.mjs";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} from "next/constants.js";
import {
  getReleaseDistDir,
  readCurrentReleaseId,
  sanitizeReleaseId,
} from "./scripts/release-config.mjs";

const buildContentSecurityPolicy = (isDevelopment) => {
  const developmentScriptPolicy = isDevelopment ? " 'unsafe-eval'" : "";
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline'${developmentScriptPolicy} https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://www.recaptcha.net/recaptcha/ https://www.gstatic.com https://js-na2.hs-scripts.com https://js-na2.hscollectedforms.net https://*.hubspot.com https://*.hs-analytics.net https://*.hs-banner.com https://*.usemessages.com`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.google-analytics.com https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://www.google.com https://*.hubspot.com https://*.hubspotusercontent.com https://*.hsforms.com",
    "connect-src 'self' https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://ad.doubleclick.net https://www.google.com https://www.recaptcha.net/recaptcha/ https://www.gstatic.com https://*.googleapis.com https://*.firebaseio.com https://firebasestorage.googleapis.com https://*.hubspot.com https://*.hsforms.com https://*.hscollectedforms.net https://*.hs-analytics.net https://*.hs-banner.com",
    "frame-src https://www.googletagmanager.com https://www.google.com https://www.recaptcha.net/recaptcha/ https://recaptcha.google.com https://*.hubspot.com https://*.hsforms.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self' https://firebasestorage.googleapis.com https://storage.googleapis.com",
  ];

  if (PRODUCTION_SITE_URL.startsWith("https://")) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
};

const securityHeaders = (contentSecurityPolicy, releaseId) => [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups",
  },
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-site",
  },
  {
    key: "X-Permitted-Cross-Domain-Policies",
    value: "none",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  ...(releaseId
    ? [
        {
          key: "X-AIS-Release",
          value: releaseId,
        },
      ]
    : []),
];

export default function createNextConfig(phase) {
  const isDevelopment =
    phase === PHASE_DEVELOPMENT_SERVER || process.env.NODE_ENV === "development";
  const isProductionBuild = phase === PHASE_PRODUCTION_BUILD;
  const configuredDistDir = process.env.AIS_NEXT_DIST_DIR;
  const releaseId =
    sanitizeReleaseId(process.env.AIS_RELEASE_ID) ||
    (!isProductionBuild ? readCurrentReleaseId() : null);

  if (isProductionBuild && !configuredDistDir && !releaseId) {
    throw new Error(
      "Production builds must run through `npm run build` so they are written to an immutable release directory.",
    );
  }

  if (!isDevelopment && !configuredDistDir && !releaseId) {
    throw new Error(
      "No completed production release was found. Run `npm run build` before starting the server.",
    );
  }

  const distDir =
    configuredDistDir ||
    (isDevelopment ? ".next-dev" : getReleaseDistDir(releaseId));
  const contentSecurityPolicy = buildContentSecurityPolicy(isDevelopment);

  /** @type {import('next').NextConfig} */
  const nextConfig = {
    distDir,
    ...(releaseId
      ? {
          deploymentId: releaseId,
          generateBuildId: async () => releaseId,
        }
      : {}),
    poweredByHeader: false,
    async redirects() {
      return [
        { source: "/about-us", destination: "/about", permanent: true },
        { source: "/ct", destination: "/services/ct-service", permanent: true },
        ...Array.from(oldCategoryDestinations, ([source, destination]) => ({ source, destination, permanent: true })),
        // No public listing for the scale; the old latch and new listing disagree on modality.
        // Offer an exact-PN inquiry, not a permanent assertion of compatibility.
        { source: "/products/linear-scale-assy-5127674", destination: "/contact?inquiry=parts&pn=5127674", permanent: false },
        { source: "/products/46-271203p1-latch-set--id-382e3833393139452b3131", destination: "/contact?inquiry=parts&pn=46-271203P1", permanent: false },
        { source: "/product/:slug", destination: "/products/:slug", permanent: true },
        // The old numbered archive is replaced by the searchable catalog.
        { source: "/parts/page/:page([1-9]\\d*)", destination: "/parts", permanent: true },
        { source: "/product-category/ct-scanner", destination: "/parts?modality=CT", permanent: true },
        { source: "/product-category/ct-scanner/page/:page([1-9]\\d*)", destination: "/parts?modality=CT", permanent: true },
        { source: "/product-category/cath-lab", destination: "/parts?modality=Cath%20Lab", permanent: true },
        { source: "/product-category/cath-lab/page/:page([1-9]\\d*)", destination: "/parts?modality=Cath%20Lab", permanent: true },
        { source: "/sitemaps/products/sitemap.xml", destination: "/sitemap.xml", permanent: true },
        ...LEGACY_TRAILER_REDIRECTS,
      ];
    },
    images: {
      remotePatterns: [
        {
          protocol: "https",
          hostname: "firebasestorage.googleapis.com",
        },
        {
          protocol: "https",
          hostname: "storage.googleapis.com",
        },
      ],
    },
    async headers() {
      return [
        {
          source: "/_next/static/:path*",
          headers: [
            {
              key: "Cache-Control",
              value: isDevelopment
                ? "no-store, max-age=0"
                : "public, max-age=31536000, immutable",
            },
          ],
        },
        {
          source: "/assets/next-static/:path*",
          headers: [
            {
              key: "Cache-Control",
              value: isDevelopment
                ? "no-store, max-age=0"
                : "public, max-age=31536000, immutable",
            },
          ],
        },
        {
          source: "/(.*)",
          headers: securityHeaders(contentSecurityPolicy, releaseId),
        },
      ];
    },
  };

  return nextConfig;
}

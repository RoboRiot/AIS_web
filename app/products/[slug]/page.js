import { cache } from "react";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Subheader from "@/components/subheader/Subheader";
import FoundYourPart from "@/app/product-detail/found-your-part/FoundYourPart";
import {
  buildPartsCategoryHref,
  buildProductSlug,
  buildProductKeywords,
  buildProductSeoDescription,
  buildProductSeoTitle,
  cleanText,
  getProductUrl,
  getProductPartNumbers,
  parseProductSlug,
  parseProductSpecs,
} from "@/app/data/seoProducts";
import SeoProductClient from "./SeoProductClient";
import { fetchProductById, fetchProductBySlug, fetchProductByLegacySlug } from "@/app/data/serverFirestoreProducts";
import { isCampaignReadyProduct } from "@/app/data/catalogProductQuality.mjs";
import { DEFAULT_SOCIAL_IMAGES } from "@/app/data/siteMetadata";
import { legacyProductGroups, matchesLegacyGroupMember } from "@/app/data/legacyProductGroups.mjs";
import LegacyProductGroup from "./LegacyProductGroup";
import { BUSINESS_PHONE, BUSINESS_PHONE_HREF } from "@/app/data/businessContact.mjs";

// Cache product data, not redirect HTML: ISR can retain a 308 without Location.
export const dynamic = "force-dynamic";

const getProductBySlug = cache(unstable_cache(async (slug) => {
  const { id, nameSlug } = parseProductSlug(slug);
  if (!nameSlug) return null;

  if (id) {
    const product = await fetchProductById(id);
    if (product && isCampaignReadyProduct(product)) return product;
  }

  const product = await fetchProductBySlug(nameSlug);
  if (product && isCampaignReadyProduct(product)) return product;
  // A stale incomplete import must not shadow a reviewed, identity-checked alias.
  return fetchProductByLegacySlug(nameSlug);
}, ["public-product-resolution-v10"], { revalidate: 900 }));

const getLegacyGroup = cache(async (slug) => {
  if (!Object.hasOwn(legacyProductGroups, slug)) return null;
  const group = legacyProductGroups[slug];
  if (!group) return null;
  const products = await Promise.all(group.members.map(async (member) => {
    const product = await fetchProductById(member.id);
    return product && isCampaignReadyProduct(product) &&
      matchesLegacyGroupMember(member, product, getProductPartNumbers(product))
      ? { product, partNumber: member.partNumber } : null;
  }));
  const visibleProducts = products.filter(Boolean);
  return visibleProducts.length ? { group, products: visibleProducts } : null;
});

export async function generateMetadata({ params }) {
  params = await params;
  const legacyGroup = await getLegacyGroup(params.slug);
  if (legacyGroup) return {
    title: `${legacyGroup.group.title} | Advanced Imaging Services`,
    description: legacyGroup.group.description,
    alternates: { canonical: getProductUrl(params.slug) },
    robots: { index: false, follow: true },
  };
  const product = await getProductBySlug(params.slug);
  if (!product) {
    return {};
  }

  const canonicalSlug = buildProductSlug(product);
  if (params.slug !== canonicalSlug) {
    permanentRedirect(`/products/${canonicalSlug}`);
  }
  const url = getProductUrl(canonicalSlug);
  const title = buildProductSeoTitle(product);
  const description = buildProductSeoDescription(product);
  const keywords = buildProductKeywords(product);
  const images = Array.isArray(product.Images)
    ? product.Images.filter((image) => typeof image === "string" && image.startsWith("http"))
    : [];
  const socialImages = images.length ? images : DEFAULT_SOCIAL_IMAGES;

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      images: socialImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: socialImages,
    },
  };
}

export default async function ProductSeoPage({ params }) {
  params = await params;
  const legacyGroup = await getLegacyGroup(params.slug);
  if (legacyGroup) return <LegacyProductGroup {...legacyGroup} />;
  const product = await getProductBySlug(params.slug);
  if (!product) {
    notFound();
  }

  const canonicalSlug = buildProductSlug(product);
  if (params.slug !== canonicalSlug) {
    permanentRedirect(`/products/${canonicalSlug}`);
  }
  const url = getProductUrl(canonicalSlug);
  const specs = parseProductSpecs(product);
  const partNumbers = getProductPartNumbers(product);
  const title = buildProductSeoTitle(product);
  const description = buildProductSeoDescription(product);
  const manufacturer = cleanText(product.OEM || specs.manufacturer);
  const modality = cleanText(product.Modality || specs.category);
  const systemModel = cleanText(product.Machine || specs.systemModel);
  const primaryPartNumber = partNumbers[0] || cleanText(product.PN) || product.id;
  const productName = cleanText(product.Name) || "Medical Imaging Part";
  const displayHeading = [
    productName,
    primaryPartNumber && !productName.toLowerCase().includes(String(primaryPartNumber).toLowerCase())
      ? primaryPartNumber
      : "",
  ].filter(Boolean).join(" ");
  const categoryHref = manufacturer && modality
    ? buildPartsCategoryHref(manufacturer, modality)
    : "/parts";
  // Quote-only catalog pages have no published offers or product reviews.
  // Describe the page without requesting an ineligible Product rich result.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    name: displayHeading,
    description,
    isPartOf: { "@id": "https://advancedimagingparts.com/#website" },
    about: {
      "@type": "Thing",
      name: productName,
      identifier: partNumbers.map((value) => ({ "@type": "PropertyValue", name: "Part Number", value })),
    },
    image: Array.isArray(product.Images)
      ? product.Images.filter((image) => typeof image === "string" && image.startsWith("http"))
      : undefined,
    url,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://advancedimagingparts.com",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Parts",
        item: "https://advancedimagingparts.com/parts",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.Name || title,
        item: url,
      },
    ],
  };

  return (
    <>
      <Subheader title={displayHeading} extraClass="product_bg" />
      <div className="container" data-product-id={product.id}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c") }}
        />
        <div className="seo-fallback">
          <div className="grid-container-2" style={{ margin: "40px 0" }}>
            <div>
              <h2>{displayHeading}</h2>
              <p>
                {description}
              </p>
              <ul className="list-none">
                <li>
                  <b>AIS Item ID:</b> {product.id || "N/A"}
                </li>
                <li>
                  <b>Product Name:</b> {product.Name || "N/A"}
                </li>
                <li>
                  <b>Part Number:</b> {partNumbers.length ? partNumbers.join(", ") : "N/A"}
                </li>
                <li>
                  <b>System Model:</b> {systemModel || "N/A"}
                </li>
                <li>
                  <b>Manufacturer:</b> {manufacturer || "N/A"}
                </li>
                <li>
                  <b>Category:</b> {modality || "N/A"}
                </li>
                <li>
                  <b>Availability:</b> Request current availability
                </li>
                {product.Condition && (
                  <li>
                    <b>Condition:</b> {product.Condition}
                  </li>
                )}
              </ul>
              <p>
                Call for pricing: <Link href={BUSINESS_PHONE_HREF}>{BUSINESS_PHONE}</Link> or{" "}
                <Link href="/contact">request availability and compatibility support</Link>.
              </p>
            </div>
            <div>
              <h2>Compatibility and Availability</h2>
              <p>
                Compatibility can vary by scanner configuration, software level, and revision.
                Send the exact part number and installed system model so our team can confirm fit
                before a quote is prepared.
              </p>
              <p>
                Advanced Imaging Parts can help confirm condition, current availability, lead time,
                and related replacement options for {manufacturer || "medical imaging"} {modality || "equipment"} systems.
              </p>
              <p>
                Browse more <Link href={categoryHref}>{categoryHref === "/parts" ? "medical imaging" : [manufacturer, modality].join(" ")} parts</Link> or learn about{" "}
                <Link href="/services">MRI, CT, and PET/CT service support</Link>.
              </p>
            </div>
          </div>
        </div>
      </div>
      <SeoProductClient initialProduct={product} />
      <FoundYourPart />
    </>
  );
}

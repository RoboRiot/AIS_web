import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import TrailerImageCarousel from "./TrailerImageCarousel";
import QuickInquiryForm from "@/components/forms/QuickInquiryForm";
import { BASE_URL } from "@/app/data/seoProducts";
import {
  getTrailerLandingPage,
  startingLeasePrice,
  trailerLandingPages,
  serviceLandingPages,
} from "@/app/data/serviceLandingPages";
import { getTrailerImages } from "@/app/data/trailerImages";
import styles from "@/app/services/landingPage.module.scss";
import { BUSINESS_PHONE, BUSINESS_PHONE_HREF, BUSINESS_PHONE_E164 } from "@/app/data/businessContact.mjs";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return trailerLandingPages.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }) {
  params = await params;
  const page = getTrailerLandingPage(params.slug);
  if (!page) return {};
  const primaryImage = getTrailerImages(page.slug)[0];
  const socialImage = primaryImage?.src
    ? primaryImage.src.startsWith("http")
      ? primaryImage.src
      : `${BASE_URL}${primaryImage.src}`
    : undefined;

  return {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    alternates: {
      canonical: `${BASE_URL}/trailers/${page.slug}`,
    },
    openGraph: {
      title: page.title,
      description: page.description,
      url: `${BASE_URL}/trailers/${page.slug}`,
      type: "website",
      ...(socialImage ? { images: [{ url: socialImage, alt: primaryImage.alt }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      ...(socialImage ? { images: [socialImage] } : {}),
    },
  };
}

export default async function TrailerLandingPage({ params }) {
  params = await params;
  const page = getTrailerLandingPage(params.slug);
  if (!page) notFound();

  const trailerImages = getTrailerImages(page.slug);
  const brandLabel = page.brand || "Mobile";
  const modelCoverage = page.modelCoverage || [];
  const modelCoverageItems = modelCoverage.flatMap((group) => group.models);
  const relatedServices = serviceLandingPages.filter((service) => {
    if (page.brand) return service.brand === page.brand && service.modality === page.modality;
    return !service.brand && service.modality === page.modality;
  });
  const relatedTrailers = trailerLandingPages
    .filter((item) => item.slug !== page.slug && item.modality === page.modality)
    .slice(0, 6);
  const rentalWorkflow = [
    {
      title: "Match",
      text: "Confirm modality, OEM preference, timing, clinical volume, and site constraints for the rental need.",
    },
    {
      title: "Plan",
      text: "Align short-term or long-term lease coverage with downtime, renovations, replacement, or overflow demand.",
    },
    {
      title: "Deploy",
      text: "Coordinate availability, service expectations, uptime needs, and operational communication.",
    },
    {
      title: "Support",
      text: "Back the trailer rental with technical service planning and parts coordination where needed.",
    },
  ];
  const rentalUseCaseDescriptions = [
    "Plan around scanner downtime, project schedules, site readiness, and the clinical capacity your team needs to maintain.",
    "Choose interim coverage sized for the expected term, patient volume, and transition back to your permanent system.",
    "Coordinate technical support, uptime communication, and response planning throughout the rental period.",
    "Align equipment availability, delivery sequencing, site access, and replacement-parts support before deployment.",
  ];
  const fleetPricing = page.fleetPricing || [];
  const startingPrice = startingLeasePrice(fleetPricing);
  const modalityLabel = page.modality === "pet-ct" ? "PET/CT" : page.modality.toUpperCase();
  const trailerFaqs = [
    {
      question: `What information is needed to check mobile ${modalityLabel} trailer availability?`,
      answer: "Start with your name and callback number. During the call, we can review your facility location, target dates, rental term and preferred system.",
    },
    {
      question: `Can AIS support mobile ${modalityLabel} trailer rentals nationwide?`,
      answer: "AIS supports nationwide rental and lease planning, including availability review, deployment timing, site coordination, and technical service expectations.",
    },
    {
      question: `What happens after a mobile ${modalityLabel} trailer request is submitted?`,
      answer: "A rental specialist calls you to review your dates, location and system needs, then checks availability and pricing.",
    },
    {
      question: `What site information should our facility prepare for a mobile ${modalityLabel} rental?`,
      answer: `${page.planningPoints?.[0] || "Confirm site access, utilities, connectivity, and patient flow before deployment."} Ask for the selected unit's site-planning documents before committing to site work; electrical requirements, dimensions, clearances, and connections depend on the actual trailer and configuration.`,
    },
    {
      question: "What affects the cost of a mobile trailer rental?",
      answer: "Pricing depends on the term, equipment configuration, transport, site work and technical support. Published monthly rates are illustrative starting points for a one-year lease, not an all-inclusive quote. Shorter terms require a separate quote.",
    },
    {
      question: `How do we confirm a mobile ${modalityLabel} scanner and delivery date?`,
      answer: "Submit your facility location, required start date, expected term, and clinical requirements. Availability and configuration must be confirmed for your dates. Coordinate the delivery schedule with site readiness and your facility's acceptance process; a website inquiry does not reserve a trailer.",
    },
    ...(page.modality === "mri"
      ? [{
          question: "Which MRI field strength is used for mobile trailer rentals?",
          answer: "Mobile MRI trailer programs are based on 1.5T systems. AIS can help match the requested OEM and model family to current fleet availability.",
        }]
      : []),
  ];
  const pricingImage = trailerImages.find((image) => image.category === "Exterior") ||
    trailerImages[0] || {
      src: "/assets/images/mobile-mri2.jpg",
      alt: `${page.h1} exterior`,
    };
  const trailerJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${BASE_URL}/trailers/${page.slug}#service`,
    url: `${BASE_URL}/trailers/${page.slug}`,
    name: page.shortTitle,
    serviceType: page.shortTitle,
    description: page.description,
    provider: {
      "@id": `${BASE_URL}/#organization`,
      "@type": "Organization",
      name: "Advanced Imaging Services",
      url: BASE_URL,
      telephone: BUSINESS_PHONE_E164,
    },
    areaServed: {
      "@type": "Country",
      name: "United States",
    },
    availableChannel: {
      "@type": "ServiceChannel",
      servicePhone: {
        "@type": "ContactPoint",
        telephone: BUSINESS_PHONE_E164,
        contactType: "rental availability",
      },
    },
    ...(modelCoverageItems.length > 0
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: `${page.shortTitle} model coverage`,
            itemListElement: modelCoverageItems.map((model) => ({
              "@type": "Offer",
              itemOffered: {
                "@type": "Service",
                name: `${model.name} mobile MRI trailer rental and service planning`,
                serviceType: page.shortTitle,
              },
            })),
          },
        }
      : {}),
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: BASE_URL },
      { "@type": "ListItem", position: 2, name: "Trailer Rentals", item: `${BASE_URL}/trailers` },
      { "@type": "ListItem", position: 3, name: page.shortTitle, item: `${BASE_URL}/trailers/${page.slug}` },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: trailerFaqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(trailerJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <section className={`${styles.section} ${styles.landingHero} ${styles.trailerHero}`}>
        <div className="container">
          <div className={styles.introGrid}>
            <article className={styles.heroCopy}>
              <span className={styles.kicker}>For hospitals and imaging centers</span>
              <h1 className={styles.title}>{page.h1}</h1>
              <p className={styles.lead}>
                Rent a mobile {modalityLabel} trailer for scanner downtime, renovations or extra capacity.
                Nationwide delivery planning and technical support for facilities.
              </p>
              <p className={styles.leasePrice}>
                {startingPrice ? (
                  <>
                    <strong>From {startingPrice}/month</strong> on a one-year lease.
                    {" "}<a href="#pricing" data-analytics="trailer-model-pricing">See model rates</a>
                  </>
                ) : (
                  <strong>Custom pricing by system and rental term</strong>
                )}
              </p>
              <div className={styles.ctaRow}>
                <a
                  href="#request"
                  className="simple-btn"
                  data-analytics="trailer-hero-availability"
                  data-analytics-label={`Get ${page.shortTitle} pricing`}
                >
                  Get Rental Pricing
                </a>
                <a
                  href={BUSINESS_PHONE_HREF}
                  data-analytics="trailer-hero-phone"
                  data-analytics-source={page.slug}
                >
                  Call {BUSINESS_PHONE}
                </a>
              </div>
              <ul className={`${styles.heroProofList} list-none`} aria-label="Rental support highlights">
                <li>Nationwide planning</li>
                <li>OEM-specific fleet options</li>
                <li>Technical service support</li>
              </ul>
              <p className={styles.rentalTerms}>
                Equipment rentals for facilities, not patient scan appointments.
                {" "}Short-term rates, transport and site costs vary by project.
              </p>
            </article>
            <TrailerImageCarousel title={page.h1} galleryKey={page.slug} slides={trailerImages} />
          </div>
        </div>
      </section>
      <QuickInquiryForm
        compact
        callback
        formType="trailer_request"
        source={page.slug}
        title={`Get ${modalityLabel} trailer pricing`}
        intro="A rental specialist will call you to discuss rates and availability for your location and dates."
        detailsPlaceholder="Facility, location, target dates or preferred system"
        submitLabel="Request a Callback"
      />
      <div className={`${styles.trailerMobileGallery} container`}>
        <TrailerImageCarousel title={page.h1} slides={trailerImages} priority={false} />
      </div>
      <section className={styles.trailerOverview}>
        <div className="container">
          <p className={styles.sectionCopy}>{page.intro}</p>
          <div className={styles.heroSystems}>
            <h2>Systems We Cover</h2>
            <ul className="list-none">
              {page.systems.map((system) => <li key={system}>{system}</li>)}
            </ul>
          </div>
          <nav className={styles.quickNav} aria-label={`${page.h1} page sections`}>
            {modelCoverage.length > 0 && <a href="#mri-models">{brandLabel} MRI Models</a>}
            <a href="#pricing">Pricing</a>
            <a href="#rental-use-cases">Use Cases</a>
            <a href="#rental-workflow">Rental Workflow</a>
            <a href="#related">Related Pages</a>
          </nav>
        </div>
      </section>
      {modelCoverage.length > 0 && (
        <section id="mri-models" className={styles.modelCoverageSection}>
          <div className="container">
            <div className={styles.modelIntro}>
              <div>
                <span className={styles.kicker}>{brandLabel} MRI model coverage</span>
                <h2 className={styles.sectionHeading}>{brandLabel} 1.5T MRI Platforms <span>We Cover</span></h2>
                <p className={styles.sectionCopy}>
                  Mobile MRI trailer programs are built around 1.5T systems, so this list focuses on the
                  {` ${brandLabel} MRI platforms`} that fit mobile rental, lease availability, replacement coverage, and
                  trailer service searches.
                </p>
              </div>
            </div>
            <div className={`${styles.modelGroups} ${modelCoverage.length === 1 ? styles.modelGroupsSingle : ""}`}>
              {modelCoverage.map((group) => (
                <article key={group.category} className={styles.modelGroup}>
                  <div className={styles.modelGroupHeader}>
                    <h3>{group.category}</h3>
                    <p>{group.summary}</p>
                  </div>
                  <ul className={`${styles.modelList} list-none`}>
                    {group.models.map((model) => (
                      <li key={model.name}>
                        <h4>{model.name}</h4>
                        {model.aliases?.length > 0 && (
                          <p>Also searched as: {model.aliases.join(", ")}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className={styles.coverageNote}>
              Mobile trailer availability varies by fleet timing and configuration, but AIS can help verify
              1.5T coverage paths for {brandLabel} MRI platform searches.
            </p>
          </div>
        </section>
      )}
      <section id="pricing" className={styles.pricingSection}>
        <div className="container">
          <div className={styles.pricingGrid}>
            <figure>
              <Image
                src={pricingImage.src}
                alt={pricingImage.alt || `${page.h1} mobile imaging fleet pricing`}
                width={900}
                height={620}
              />
            </figure>
            <article>
              <span className={styles.kicker}>Fleet pricing</span>
              <h2 className={styles.sectionHeading}>Our Mobile <span>Fleet</span></h2>
              <p className={styles.sectionCopy}>
                {startingPrice && "Illustrative monthly starting points for a one-year lease. "}
                Rental term, configuration, transport, site work and service coverage affect final pricing.
              </p>
              <ul className={`${styles.pricingList} list-none`}>
                {fleetPricing.map((item) => (
                  <li key={item.system}>
                    {item.system}
                    <span>{item.price}</span>
                  </li>
                ))}
              </ul>
              <a href="#request" className="simple-btn" data-analytics="trailer-fleet-pricing">Get Rental Pricing</a>
            </article>
          </div>
        </div>
      </section>
      <section className={styles.routeSection}>
        <div className="container">
          <span className={styles.kicker}>Site and deployment planning</span>
          <h2 className={styles.sectionHeading}>Plan Before the Trailer <span>Arrives</span></h2>
          <p className={styles.sectionCopy}>
            Early coordination helps avoid delivery delays and makes the transition into temporary
            imaging capacity easier for patients, technologists, and facility teams.
          </p>
          <div className={styles.cardGrid}>
            {(page.planningPoints || []).map((point, index) => (
              <article key={point} className={styles.systemCard}>
                <h3>{["Site Readiness", "Clinical Fit", "Deployment Coordination"][index]}</h3>
                <p>{point}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="rental-use-cases" className={styles.systemsBand}>
        <div className="container">
          <h2 className={styles.sectionHeading}>Rental <span>Use Cases</span></h2>
          <p className={styles.sectionCopy}>
            Mobile imaging trailers are commonly used for scanner downtime, planned renovations,
            equipment replacement, overflow demand, rural access, and temporary service-line expansion.
          </p>
          <div className={styles.systemRail}>
            {page.rentalPoints.map((point, index) => (
              <article key={point} className={styles.systemTile}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{point}</h3>
                <p>
                  {rentalUseCaseDescriptions[index] ||
                    "Coordinate rental timing, site requirements, and service support around your clinical schedule."}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="rental-workflow" className={styles.workflowSection}>
        <div className="container">
          <h2 className={styles.sectionHeading}>Rental <span>Workflow</span></h2>
          <p className={styles.sectionCopy}>
            The goal is simple: match your facility with the right mobile imaging trailer coverage,
            reduce disruption, and keep patient access moving while the primary scanner or site is constrained.
          </p>
          <div className={styles.workflowGrid}>
            {rentalWorkflow.map((step, index) => (
              <article key={step.title} className={styles.workflowItem}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
          <div className={styles.trailerClosingCta}>
            <p>Planning downtime, construction, or added imaging capacity?</p>
            <a
              href="#request"
              className="simple-btn"
              data-analytics="trailer-workflow-availability"
              data-analytics-label={`Get ${page.shortTitle} pricing`}
            >
              Get Rental Pricing
            </a>
          </div>
        </div>
      </section>
      <section className={styles.faqSection} aria-labelledby={`${page.slug}-faq-heading`}>
        <div className="container">
          <span className={styles.kicker}>Rental planning answers</span>
          <h2 id={`${page.slug}-faq-heading`} className={styles.sectionHeading}>
            Mobile {modalityLabel} Trailer <span>Questions</span>
          </h2>
          <div className={styles.faqList}>
            {trailerFaqs.map((item) => (
              <article key={item.question} className={styles.faqItem}>
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      {(relatedServices.length > 0 || relatedTrailers.length > 0) && (
        <section id="related" className={styles.routeSection}>
          <div className="container">
            <h2 className={styles.sectionHeading}>Related <span>Pages</span></h2>
            <p className={styles.sectionCopy}>
              Continue to service support or another rental page that matches your modality or OEM.
            </p>
            <div className={styles.routeGrid}>
              {relatedServices.map((item) => (
                <Link key={item.slug} href={`/services/${item.slug}`} className={styles.routeCard}>
                  <h3>{item.shortTitle}</h3>
                  <p>Preventive maintenance, emergency repair, parts support, and diagnostics.</p>
                </Link>
              ))}
              {relatedTrailers.map((item) => (
                <Link key={item.slug} href={`/trailers/${item.slug}`} className={styles.routeCard}>
                  <h3>{item.shortTitle}</h3>
                  <p>Rental planning and lease support for similar mobile imaging searches.</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
      <div className={styles.mobileActionSpacer} aria-hidden="true" />
      <nav className={styles.mobileActionBar} aria-label={`${page.shortTitle} contact options`}>
        <a
          href={BUSINESS_PHONE_HREF}
          data-analytics="trailer-mobile-phone"
          data-analytics-source={page.slug}
        >
          Call AIS
        </a>
        <a
          href="#request"
          data-analytics="trailer-mobile-availability"
          data-analytics-label={`Get ${page.shortTitle} pricing`}
        >
          Get Rental Pricing
        </a>
      </nav>
    </>
  );
}

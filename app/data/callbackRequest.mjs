import { serviceModalities, trailerLandingPages } from "./serviceLandingPages.js";

const serviceCallbacks = new Map([
  ["/services/mri-service", "MRI"],
  ["/services/ct-service", "CT"],
]);

// Only approved page/form pairs can submit without an email or message.
export function resolveCallback(formType, sourcePage) {
  if (formType === "service_request") {
    const modality = serviceCallbacks.get(sourcePage);
    if (!modality) return null;
    return {
      modality,
      context: `${modality.toLowerCase()}-service-callback`,
      leadType: `${modality} service callback`,
      subject: `[AIS WEBSITE] ${modality} Service Callback Request`,
    };
  }
  if (formType !== "trailer_request") return null;
  if (sourcePage === "/contact") {
    return { context: "contact_page", leadType: "Trailer rental pricing callback" };
  }
  const page = trailerLandingPages.find(({ slug }) => sourcePage === `/trailers/${slug}`);
  if (!page) return null;
  return {
    modality: serviceModalities[page.modality].label,
    context: page.slug,
    leadType: `${page.shortTitle} pricing callback`,
  };
}

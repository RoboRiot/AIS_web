import { BUSINESS_PHONE_HREF } from "./businessContact.mjs";

export function getPhoneClickMeasurement({ element, consent, tagState } = {}) {
  const href = element?.getAttribute("href") || "";
  return {
    marketing_consent: ["granted", "denied"].includes(consent) ? consent : "unknown",
    google_tag_state: ["loaded", "failed"].includes(tagState) ? tagState : "not_loaded",
    call_number_type: href === BUSINESS_PHONE_HREF ? "business_number" : "other",
    ...(href === BUSINESS_PHONE_HREF && { call_line: "ais_toll_free" }),
  };
}

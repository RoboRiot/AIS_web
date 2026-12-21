import { shouldCollectBrowserAnalytics } from "@/app/data/analyticsPolicy.mjs";
import { analyticsReferrerUrl, redactAnalyticsText } from "@/app/data/analyticsPrivacy.mjs";
import { CLICK_ID_KEYS, createAttributionReader } from "@/app/data/browserAttribution.mjs";
import { createLeadEventDispatcher, ensureGoogleAnalytics, measurementUrl } from "@/app/data/browserGoogleAnalytics.mjs";
import { readAttributionHistory } from "@/app/data/attributionHistory.mjs";
import { browserMeasurementConsent } from "@/app/data/marketingConsent.mjs";
import { getLeadMeasurement } from "@/app/data/leadMeasurement.mjs";
import { createOpenAiAttributionReader } from "@/app/data/openAiAttribution.mjs";

const VISITOR_KEY = "ais_visitor_id";
const SESSION_KEY = "ais_session_id";
const LAST_PART_SEARCH_KEY = "ais_last_part_search";
const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-L0236JT5N3";
const readAttribution = createAttributionReader();
const readOpenAiAttribution = createOpenAiAttributionReader();
const dispatchLead = createLeadEventDispatcher();
const memoryIds = new Map();

const randomId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};
export const createLeadId = () => randomId();

const browserStorage = (name) => {
  try { return window[name]; } catch { return undefined; }
};
const analyticsStorage = (name) => browserMeasurementConsent(window).analytics === "granted" ? browserStorage(name) : undefined;

const storedId = (storage, key) => {
  try {
    const current = storage?.getItem(key);
    if (current) return current;
  } catch { /* Restricted storage. */ }
  if (!memoryIds.has(key)) memoryIds.set(key, randomId());
  const id = memoryIds.get(key);
  try { storage?.setItem(key, id); } catch { /* Use the memory copy. */ }
  return id;
};

const gaEventName = (eventType) => ({
  product_view: "view_item",
  product_select: "select_item",
  form_submit: "generate_lead",
  search: "search",
}[eventType] || eventType);

const sessionAttribution = () => {
  openAiAttribution();
  const current = readAttribution({ href: window.location.href, referrer: document.referrer,
    storage: browserMeasurementConsent(window).advertising === "granted" ? browserStorage("sessionStorage") : undefined });
  readAttributionHistory({ current, storage: browserStorage("localStorage"),
    allowed: browserMeasurementConsent(window).advertising === "granted" });
  return current;
};

const openAiAttribution = () => readOpenAiAttribution({
  href: window.location.href,
  storage: browserStorage("localStorage"),
  allowed: browserMeasurementConsent(window).advertising === "granted" &&
    shouldCollectBrowserAnalytics({ hostname: window.location.hostname,
      userAgent: navigator.userAgent, webdriver: navigator.webdriver }),
});

export const refreshMarketingAttribution = () => {
  if (typeof window === "undefined") return;
  try { sessionAttribution(); } catch { /* Optional measurement must not interrupt consent. */ }
};

export const getLeadAnalyticsContext = (leadId = "") => {
  if (typeof window === "undefined") return {};
  const consent = browserMeasurementConsent(window);
  const measurement = getLeadMeasurement({ browser: window, navigator,
    consent: consent.advertising, analyticsConsent: consent.analytics });
  if (measurement.eligibility !== "eligible") return { leadId, measurement };
  const attribution = sessionAttribution();
  let lastPartSearch = {};
  try {
    lastPartSearch = JSON.parse(analyticsStorage("sessionStorage")?.getItem(LAST_PART_SEARCH_KEY) || "{}");
  } catch { /* Search attribution is optional. */ }
  return {
    leadId: leadId || createLeadId(),
    measurement,
    visitorId: storedId(analyticsStorage("localStorage"), VISITOR_KEY),
    sessionId: storedId(analyticsStorage("sessionStorage"), SESSION_KEY),
    sourcePage: window.location.pathname.slice(0, 300),
    referrer: analyticsReferrerUrl(document.referrer),
    search_term: redactAnalyticsText(lastPartSearch?.search_term || "", 100),
    search_kind: String(lastPartSearch?.search_kind || "").slice(0, 40),
    ...attribution,
    oppref: openAiAttribution(),
    attribution_history: readAttributionHistory({ current: attribution, storage: browserStorage("localStorage"),
      allowed: browserMeasurementConsent(window).advertising === "granted" }),
  };
};

const recordWebsiteEvent = (eventType, properties = {}, options = {}) => {
  if (typeof window === "undefined" || navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true) return;
  if (!shouldCollectBrowserAnalytics({
    hostname: window.location.hostname,
    userAgent: navigator.userAgent,
    webdriver: navigator.webdriver,
  })) return;

  const attribution = Object.fromEntries(Object.entries(sessionAttribution())
    .filter(([key]) => !CLICK_ID_KEYS.includes(key)));
  const safeProperties = Object.fromEntries(
    Object.entries(properties)
      .filter(([key]) => !CLICK_ID_KEYS.includes(key) && key !== "source")
      .filter(([, value]) => ["string", "number", "boolean"].includes(typeof value))
      .map(([key, value]) => [key, typeof value === "string" ? redactAnalyticsText(value, 300) : value])
      .slice(0, 20)
  );
  if (eventType === "search" && safeProperties.search_location === "parts_catalog" && safeProperties.search_term) {
    try {
      analyticsStorage("sessionStorage")?.setItem(LAST_PART_SEARCH_KEY, JSON.stringify({
        search_term: safeProperties.search_term,
        search_kind: safeProperties.search_kind || "keyword",
      }));
    } catch { /* Analytics must never interrupt catalog use. */ }
  }
  const payload = {
    eventType,
    path: window.location.pathname.slice(0, 300),
    referrer: analyticsReferrerUrl(document.referrer),
    visitorId: storedId(analyticsStorage("localStorage"), VISITOR_KEY),
    sessionId: storedId(analyticsStorage("sessionStorage"), SESSION_KEY),
    occurredAt: new Date().toISOString(),
    properties: safeProperties,
    attribution,
  };
  if (options.recordInternally !== false) {
    fetch("/api/analytics", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), keepalive: true,
    }).catch(() => {});
  }
  if (eventType !== "page_view" && options.sendToGoogle !== false) {
    if (eventType === "phone_click" && browserMeasurementConsent(window).analytics !== "granted") return;
    // Queue safely even if the Google script has not finished loading. Privacy gates above still apply.
    const gtag = ensureGoogleAnalytics(window, measurementId);
    const gaProperties = {
      ...safeProperties,
      ...attribution,
      page_path: payload.path,
      page_location: measurementUrl(window),
      page_referrer: analyticsReferrerUrl(document.referrer),
      send_to: measurementId,
    };
    if (eventType === "form_submit") {
      // These are delivery diagnostics, not additional leads or proof of GA receipt.
      const diagnostic = (type) => {
        fetch("/api/analytics", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, eventType: type,
            properties: { lead_id: safeProperties.lead_id, form_type: safeProperties.form_type } }),
          keepalive: true,
        }).catch(() => {});
      };
      if (dispatchLead({ gtag, properties: gaProperties, storage: analyticsStorage("localStorage"),
        onProcessed: () => diagnostic("lead_tag_processed") })) diagnostic("lead_event_queued");
    } else {
      gtag("event", gaEventName(eventType), gaProperties);
    }
  }
};

export const trackWebsiteEvent = (eventType, properties = {}, options = {}) => {
  try { recordWebsiteEvent(eventType, properties, options); } catch {
    // Analytics failure must never turn an accepted inquiry into a form error.
  }
};

export const announceFormOpen = (formType, source = "", leadId = createLeadId()) => {
  trackWebsiteEvent("form_open", { form_type: formType, form_source: source, lead_id: leadId });
  return leadId;
};

import { analyticsPageUrl, analyticsReferrerUrl } from "./analyticsPrivacy.mjs";
import { getLeadEventName } from "./leadAnalytics.mjs";
import { browserMeasurementConsent, synchronizeGoogleConsent } from "./marketingConsent.mjs";

export function measurementUrl(browser) {
  const url = new URL(analyticsPageUrl(browser.location.href));
  if (browserMeasurementConsent(browser).advertising !== "granted") {
    for (const key of ["gclid", "gbraid", "wbraid", "msclkid"]) url.searchParams.delete(key);
  }
  return url.href;
}

export function createPageViewReporter() {
  let path;
  let reported = false;
  return (browser, measurementId) => {
    if (path !== browser.location.pathname) {
      path = browser.location.pathname;
      reported = false;
    }
    // A late opt-in covers the current page only, never the browsing history.
    if (reported || browserMeasurementConsent(browser).analytics !== "granted") return false;
    const gtag = ensureGoogleAnalytics(browser, measurementId);
    gtag("event", "page_view", {
      page_path: path,
      page_location: measurementUrl(browser),
      page_referrer: analyticsReferrerUrl(browser.document?.referrer),
      page_title: browser.document?.title,
      send_to: measurementId,
    });
    reported = true;
    return true;
  };
}

export function ensureGoogleAnalytics(browser, measurementId) {
  synchronizeGoogleConsent(browser);
  if (browser.__aisGaMeasurementId !== measurementId) {
    browser.gtag("js", new Date());
    browser.gtag("config", measurementId, {
      anonymize_ip: true, send_page_view: false,
      page_location: measurementUrl(browser),
      page_referrer: analyticsReferrerUrl(browser.document?.referrer),
    });
    browser.__aisGaMeasurementId = measurementId;
  }
  return browser.gtag;
}

const LEDGER_KEY = "ais_queued_lead_events";
const RETENTION_MS = 7 * 24 * 60 * 60_000;

export function createLeadEventDispatcher() {
  const queued = new Map();
  return ({ gtag, properties, storage, onProcessed, now = Date.now() }) => {
    const id = properties.lead_id;
    if (!id || !getLeadEventName(properties.form_type)) return false;
    try {
      for (const [key, timestamp] of JSON.parse(storage?.getItem(LEDGER_KEY) || "[]")) {
        if (Number.isFinite(timestamp) && now - timestamp < RETENTION_MS) queued.set(key, timestamp);
      }
    } catch { /* Memory deduplication still works when storage is restricted. */ }
    if (queued.has(id)) return false;
    let processed = false;
    const processedOnce = () => {
      if (processed) return;
      processed = true;
      onProcessed?.();
    };
    // An accepted duplicate response can recover a lost first response. Deduplicate by lead, not HTTP attempt.
    gtag("event", "generate_lead", {
      ...properties,
      ...(onProcessed ? { event_callback: processedOnce } : {}),
    });
    queued.set(id, now);
    try {
      storage?.setItem(LEDGER_KEY, JSON.stringify([...queued].filter(([, time]) => now - time < RETENTION_MS).slice(-200)));
    } catch { /* Queued is not a claim of receipt by Google. */ }
    gtag("event", getLeadEventName(properties.form_type), properties);
    return true;
  };
}

"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createLeadId, trackWebsiteEvent } from "@/components/utils/analytics";
import { browserMeasurementConsent } from "@/app/data/marketingConsent.mjs";
import { getPhoneClickMeasurement } from "@/app/data/websiteCallTracking.mjs";

const labelFor = (element) =>
  (element.dataset.analyticsLabel ||
    element.getAttribute("aria-label") ||
    element.getAttribute("title") ||
    element.textContent ||
    element.tagName)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);

const destinationFor = (element) => {
  const href = element.getAttribute("href");
  if (!href) return "";
  try {
    const url = new URL(href, window.location.origin);
    return url.origin === window.location.origin ? url.pathname : url.hostname;
  } catch {
    return "";
  }
};

const communicationEventFor = (element) => {
  const href = String(element.getAttribute("href") || "").toLowerCase();
  if (href.startsWith("tel:")) return "phone_click";
  if (href.startsWith("mailto:")) return "email_click";
  return "";
};

export default function WebsiteAnalytics() {
  const pathname = usePathname();

  useEffect(() => {
    trackWebsiteEvent("page_view", { page_path: pathname || "/" });
  }, [pathname]);

  useEffect(() => {
    const startedForms = new WeakMap();

    const onClick = (event) => {
      const element = event.target.closest?.("a, button, [data-analytics]");
      if (!element || element.dataset.analyticsIgnore === "true") return;
      const communicationEvent = communicationEventFor(element);
      const label = communicationEvent === "phone_click" ? "Call AIS" : labelFor(element);
      trackWebsiteEvent("click", {
        element: element.dataset.analytics || element.tagName.toLowerCase(),
        label,
        destination: destinationFor(element),
        link_location: pathname || "/",
      }, { sendToGoogle: communicationEvent !== "phone_click" });
      if (communicationEvent) {
        trackWebsiteEvent(communicationEvent, {
          label,
          element: element.dataset.analytics || "a",
          destination: destinationFor(element),
          link_location: element.dataset.analyticsSource || pathname || "/",
          ...(communicationEvent === "phone_click" ? getPhoneClickMeasurement({
            element, consent: browserMeasurementConsent(window).advertising,
            tagState: window.__aisGoogleTagState,
          }) : {}),
        });
      }
    };
    const onFocus = (event) => {
      const form = event.target.closest?.("form");
      const formType = form?.dataset.formType;
      if (!formType) return;
      const leadId = form.dataset.leadId || createLeadId();
      const startKey = `${leadId}:${formType}`;
      if (startedForms.get(form) === startKey) return;
      startedForms.set(form, startKey);
      form.dataset.leadId = leadId;
      trackWebsiteEvent("form_start", {
        form_type: formType,
        form_source: form.dataset.formSource || "",
        lead_id: leadId,
      });
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("focusin", onFocus, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocus, true);
    };
  }, [pathname]);

  return null;
}

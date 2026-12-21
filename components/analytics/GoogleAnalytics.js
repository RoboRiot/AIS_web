"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { shouldCollectBrowserAnalytics } from "@/app/data/analyticsPolicy.mjs";
import { createPageViewReporter, ensureGoogleAnalytics } from "@/app/data/browserGoogleAnalytics.mjs";
import { MARKETING_CONSENT_EVENT } from "@/app/data/marketingConsent.mjs";
import { startGoogleTagLoader } from "@/app/data/googleTagLoader.mjs";
import { trackWebsiteEvent } from "@/components/utils/analytics";

const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-L0236JT5N3";

export default function GoogleAnalytics() {
  const [enabled, setEnabled] = useState(false);
  const [report] = useState(createPageViewReporter);
  const pathname = usePathname();

  useEffect(() => {
    if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true) {
      setEnabled(false);
      return;
    }
    setEnabled(
      shouldCollectBrowserAnalytics({
        hostname: window.location.hostname,
        userAgent: navigator.userAgent,
        webdriver: navigator.webdriver,
      })
    );
  }, []);

  useEffect(() => {
    if (!enabled) return;

    ensureGoogleAnalytics(window, measurementId);
    startGoogleTagLoader(window, document, measurementId, (status) => {
      trackWebsiteEvent("google_tag_status", status, { sendToGoogle: false });
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const onConsent = () => report(window, measurementId);
    onConsent();
    window.addEventListener(MARKETING_CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(MARKETING_CONSENT_EVENT, onConsent);
  }, [enabled, pathname, report]);

  return null;
}

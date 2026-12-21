import test from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.mjs";
import { buildPartsCategoryHref, parseProductSlug } from "../app/data/seoProducts.js";
import { PART_CATEGORY_PATHS, categoryFor, oldCategoryDestinations } from "../app/data/seoRoutes.mjs";
import { getVerifiedLegacyMetadata } from "../app/data/legacyCatalogMetadata.mjs";
import { buildLegacyProductAliases, matchesLegacyProduct } from "../app/data/legacyProductAliases.mjs";
import { createPageViewReporter } from "../app/data/browserGoogleAnalytics.mjs";
import { saveMeasurementConsent } from "../app/data/marketingConsent.mjs";

test("browse links only advertise categories the router and sitemap actually serve", () => {
  assert.equal(PART_CATEGORY_PATHS.length, 11);
  for (const path of PART_CATEGORY_PATHS) {
    const [, , oem, modality] = path.split("/");
    const labels = categoryFor({ oem, modality });
    assert.equal(buildPartsCategoryHref(labels.oem, labels.modality), path);
  }
  for (const [oem, type, value] of [["Philips", "R/F", "R/F"], ["Ge", "R/F", "R/F"], ["GE", "Cath Lab", "Cath Lab"]]) {
    const destination = new URL(buildPartsCategoryHref(oem, type), "https://example.org");
    assert.equal(destination.pathname, "/parts");
    assert.equal(destination.searchParams.get("modality"), value);
  }
  for (const [oem, type] of [["Toshiba", "PET/CT"], ["NaN", "NaN"], ["Unknown", "X-ray"]]) {
    assert.equal(buildPartsCategoryHref(oem, type), "/parts");
  }
});

test("retired categories redirect permanently but uncertain product matches only offer a PN inquiry", async () => {
  const rules = await config("phase-development-server").redirects();
  for (const [source, destination] of oldCategoryDestinations) {
    assert.deepEqual(rules.find(rule => rule.source === source), { source, destination, permanent: true });
  }
  for (const pn of ["46-271203P1", "5127674"]) {
    const rule = rules.find(r => r.source.includes(pn.toLowerCase()));
    assert.equal(rule.permanent, false);
    assert.equal(rule.destination, "/contact?inquiry=parts&pn=" + pn);
  }
});

test("legacy part numbers and aliases require the reviewed catalog identity", () => {
  const name = "46-321056G1 Stationary Buffer";
  const row = { id: "temp-50", Name: name, Description: name, OEM: "GE", Modality: "CT" };
  assert.equal(getVerifiedLegacyMetadata(row).PN, "46-321056G1");
  for (const change of [{ PN: "other" }, { id: "other" }, { Name: "different" }, { OEM: "other" }, { Modality: "MR" }]) {
    assert.deepEqual(getVerifiedLegacyMetadata({ ...row, ...change }), {});
  }
  const { nameSlug } = parseProductSlug("46-317758p18-squeeze-bulb-and-tubing--id-74656d702d3438");
  const alias = buildLegacyProductAliases([]).get(nameSlug);
  const target = { id: "SCD3D07AFF8FD7", PN: "46-317758P18", OEM: "GE" };
  assert.equal(matchesLegacyProduct(alias, target), true);
  assert.equal(matchesLegacyProduct(alias, { ...target, OEM: "Siemens" }), false);
  assert.equal(matchesLegacyProduct(alias, { ...target, PN: "46-317758P19" }), false);
});

test("late analytics consent sends one current view without replay, private query data or denied ad identifiers", () => {
  const browser = { location: new URL("https://example.org/"), navigator: {}, document: { title: "Rental" } };
  const report = createPageViewReporter();
  const view = () => report(browser, "G-TEST");
  assert.equal(view(), false);
  browser.location = new URL("https://example.org/ct?email=private&gclid=test&utm_source=google#request");
  saveMeasurementConsent(browser, { analytics: "denied", advertising: "granted" });
  assert.equal(view(), false);
  saveMeasurementConsent(browser, { analytics: "granted", advertising: "denied" });
  assert.equal(view(), true);
  assert.equal(view(), false);
  const views = () => browser.dataLayer.filter(item => item[1] === "page_view");
  assert.equal(views().length, 1);
  assert.equal(views()[0][2].page_location, "https://example.org/ct?utm_source=google");
  browser.location.pathname = "/mri";
  assert.equal(view(), true);
  browser.location.pathname = "/ct";
  assert.equal(view(), true);
  browser.navigator.globalPrivacyControl = true;
  browser.location.pathname = "/pet";
  assert.equal(view(), false);
  assert.equal(views().length, 3);
});

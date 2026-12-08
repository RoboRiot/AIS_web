'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const origin = 'http://127.0.0.1:3098';
const expected = 'tel:+18002003583';
const oldPhone = /(?:\+?1[-.\s]?)?\(?559\)?[-.\s]*\d{3}[-.\s]*\d{4}/;
const splitLabel = /\b(?:new|existing)\s+customers?\b/i;
const routes = ['/', '/about', '/contact', '/parts', '/services', '/service-request', '/services/ct-service', '/services/mri-service', '/trailers', '/trailers/mobile-ct-trailer-rental', '/trailers/mobile-mri-trailer-rental'];

(async () => {
  assert(process.env.RELEASE && process.env.RUNNER_TEMP);
  const previews = path.join(process.env.RUNNER_TEMP, 'phone-preview');
  fs.mkdirSync(previews, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: false });
  const checks = [];
  try {
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, serviceWorkers: 'block' });
      const errors = [], unexpectedWrites = [];
      // No external analytics, captcha, API calls or production submissions.
      await context.route('**/*', route => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin) return route.abort();
        if (!['GET', 'HEAD'].includes(request.method())) {
          if (new URL(request.url()).pathname === '/api/analytics') return route.fulfill({ status: 204 });
          unexpectedWrites.push(request.method() + ' ' + new URL(request.url()).pathname);
          return route.abort();
        }
        return route.continue();
      });
      await context.addInitScript(() => {
        window.__phonePreflightForwardingCalls = 0;
        window._googWcmGet = () => { window.__phonePreflightForwardingCalls++; };
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      async function check(label) {
        await page.locator('footer').waitFor();
        await page.waitForFunction(() => [...document.querySelectorAll('a[href^="tel:"]')].length >= 2);
        const state = await page.evaluate(() => ({
          text: document.body.innerText,
          phones: [...document.querySelectorAll('a[href^="tel:"]')].map(a => ({ href: a.getAttribute('href'), text: a.textContent, label: a.getAttribute('aria-label') || '' })),
          forwardingSources: document.querySelectorAll('[data-ais-call-source], [data-ais-forwarding-href]').length,
          forwardingCalls: window.__phonePreflightForwardingCalls,
        }));
        assert.match(state.text, /\(800\) 200-3583/, label + ' visible number');
        assert(!oldPhone.test(state.text), label + ' contains a 559 phone');
        assert(!splitLabel.test(state.text), label + ' contains customer split');
        assert(state.phones.length >= 2);
        for (const phone of state.phones) {
          assert.equal(phone.href, expected, label + ' telephone destination');
          assert(!oldPhone.test(phone.text + phone.label), label + ' telephone label');
          assert(!splitLabel.test(phone.text + phone.label), label + ' customer label');
        }
        assert.equal(state.forwardingSources, 0, label + ' Google replacement target');
        assert.equal(state.forwardingCalls, 0, label + ' forwarding initialization');
        checks.push({ width, path: new URL(page.url()).pathname, label, phoneLinks: state.phones.length });
      }
      async function consent(granted) {
        const panel = page.getByRole('region', { name: 'Marketing measurement preferences' });
        if (!await panel.isVisible()) await page.getByRole('button', { name: 'Marketing privacy', exact: true }).click();
        if (!granted) await panel.getByRole('button', { name: 'Decline all', exact: true }).click();
        else {
          for (const checkbox of await panel.getByRole('checkbox').all()) await checkbox.check();
          await panel.getByRole('button', { name: 'Save choices', exact: true }).click();
        }
        await page.waitForFunction(value => JSON.parse(localStorage.getItem('ais_marketing_measurement_consent')).status === value, granted ? 'granted' : 'denied');
        await check(granted ? 'consent granted' : 'consent denied');
      }
      for (const route of routes) {
        const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), 200, route);
        assert.equal(response.headers()['x-ais-release'], process.env.RELEASE, route + ' release');
        await check('direct render');
        if (route === '/') {
          await consent(false);
          await consent(true);
          if (width < 600) {
            await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click();
            await check('mobile menu');
            await page.screenshot({ path: path.join(previews, 'mobile-menu.png') });
            await page.getByRole('button', { name: 'Close navigation menu', exact: true }).click();
          }
        }
        if (route === '/about') {
          await page.evaluate(() => { window.__phoneClientNavigation = true; });
          await page.locator('footer a[href="/contact"]').click();
          await page.waitForURL(origin + '/contact');
          assert.equal(await page.evaluate(() => window.__phoneClientNavigation), true, 'Expected real client navigation');
          await check('client navigation with consent');
          await consent(false);
          await consent(true);
        }
        if (route === '/parts') {
          const product = page.locator('a[href^="/products/"]').first();
          await product.waitFor();
          const productPath = await product.getAttribute('href');
          assert(productPath && productPath.startsWith('/products/'));
          // A direct request also checks the dynamic document's status/release,
          // instead of mistaking the prior listing shell for product success.
          const productResponse = await page.goto(origin + productPath, { waitUntil: 'domcontentloaded' });
          assert.equal(productResponse.status(), 200, 'Product document');
          assert.equal(productResponse.headers()['x-ais-release'], process.env.RELEASE);
          await page.locator('h1').waitFor();
          assert(!/404|page not found|application error/i.test(await page.locator('h1').innerText()));
          await check('product full page with public catalog fixture');
        }
        if (route === '/contact') await page.screenshot({ path: path.join(previews, width < 600 ? 'mobile-contact.png' : 'desktop-contact.png'), fullPage: true });
      }
      assert.deepEqual(errors, [], 'Client runtime errors');
      assert.deepEqual(unexpectedWrites, [], 'Unexpected local submissions');
      await context.close();
    }
  } finally {
    await browser.close();
  }
  const report = { release: process.env.RELEASE, localOnly: true, externalRequestsBlocked: true, productData: 'read-only public catalog fixture', productionVerified: false, checks };
  fs.writeFileSync(path.join(process.env.RUNNER_TEMP, 'phone-browser-report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(previews, 'phone-browser-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
})().catch(error => { console.error(error); process.exitCode = 1; });

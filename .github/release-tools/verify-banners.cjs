const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: false });
  const origin = 'http://127.0.0.1:3098';
  try {
    for (const [width, height, imageWidth] of [[3840, 1200, 1920], [390, 844, 768]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      const requests = [];
      const images = new Map();
      page.on('request', r => requests.push(r.url()));
      page.on('response', r => images.set(r.url(), [r.status(),r.headers()['content-type']]));
      const response = await page.goto(origin, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      for (const slide of [4, 5, 6]) {
        const prefix = '/_next/static/media/slide-' + slide + '-' + imageWidth + '.';
        const handle = await page.waitForFunction(p => {
          const img = [...document.images].find(i => i.currentSrc.includes(p));
          return img && img.complete && img.naturalWidth && img.clientWidth > 0 && img.clientHeight > 0 && img.currentSrc;
        }, prefix, { timeout: 35000 });
        const url = await handle.jsonValue();
        const [status, mime] = images.get(url) || [];
        assert.equal(status, 200, url);
        assert.match(mime, /^image\/webp/, url);
        console.log('Banner verified', width, new URL(url).pathname);
      }
      assert(!requests.some(url => url.includes('/_next/image?') && /bannerslider|slide-[456]-/.test(decodeURIComponent(url))));
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

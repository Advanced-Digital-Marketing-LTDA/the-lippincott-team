// LIP-87/88: mobile lab capture on a built site (Chromium emulation, CPU 4x, 1.6 Mbps / 150 ms, cold cache, 3 runs).
// Usage: serve dist/client on 127.0.0.1:4321, then `CHROMIUM_PATH=/path/to/chromium node lip-87-mobile-lab.cjs` (needs playwright; CHROMIUM_PATH is optional).
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:4321';
const PAGES = {
  home: '/',
  city: '/northwest-houston-real-estate/cypress-tx-real-estate/',
  article: '/blog/how-real-estate-agents-price-homes/',
  contact: '/contact-us/',
};
const KNOWN_PATHS = new Set(Object.values(PAGES));
const RUNS = 3;
const SETTLE_MS = 2500;
const DEVICE = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
};

// Runs in the page before any script: collects LCP, CLS and long tasks.
function installObservers() {
  const metrics = { lcp: null, cls: 0, longTaskMs: 0, longTasks: 0 };
  window.__metrics = metrics;
  const observe = (type, onEntry) =>
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) onEntry(entry);
    }).observe({ type, buffered: true });
  observe('largest-contentful-paint', (e) => {
    metrics.lcp = { ms: e.startTime, url: e.url, tag: e.element?.tagName, size: e.size };
  });
  observe('layout-shift', (e) => {
    if (!e.hadRecentInput) metrics.cls += e.value;
  });
  observe('longtask', (e) => {
    metrics.longTaskMs += e.duration;
    metrics.longTasks += 1;
  });
}

function readPage() {
  const images = [...document.images];
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    ...window.__metrics,
    images: images.length,
    imagesWithoutWidthHeight: images.filter((i) => !i.getAttribute('width') || !i.getAttribute('height')).length,
    lazyImages: images.filter((i) => i.loading === 'lazy').length,
    srcsetImages: images.filter((i) => i.srcset).length,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    load: nav.loadEventEnd,
  };
}

async function captureRun(browser, path) {
  if (!KNOWN_PATHS.has(path)) throw new Error(`Unexpected path ${path}`); // fixed site paths only
  const context = await browser.newContext(DEVICE);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const urls = new Map();
  const sizes = new Map();
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => sizes.set(e.requestId, e.encodedDataLength));

  await page.addInitScript(installObservers);
  await page.goto(new URL(path, BASE).href, { waitUntil: 'load' });
  await page.waitForTimeout(SETTLE_MS); // fixed settle window so late LCP/CLS entries are captured
  const result = await page.evaluate(readPage);
  const transferKiB = Math.round([...sizes.values()].reduce((a, b) => a + b, 0) / 1024);
  const largest = [...sizes.entries()]
    .map(([id, size]) => [urls.get(id)?.replace(BASE, ''), Math.round(size / 1024)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([url, kib]) => `${url} ${kib}KiB`);
  await context.close();
  return { ...result, transferKiB, largest };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const entries = [];
  for (const [name, path] of Object.entries(PAGES)) {
    const runs = [];
    for (let i = 0; i < RUNS; i += 1) runs.push(await captureRun(browser, path));
    entries.push([name, {
      lcpMs: runs.map((r) => Math.round(r.lcp.ms)),
      lcpElement: runs[0].lcp,
      cls: runs.map((r) => Number(r.cls.toFixed(4))),
      fcpMs: runs.map((r) => Math.round(r.fcp)),
      loadMs: runs.map((r) => Math.round(r.load)),
      longTaskMs: runs.map((r) => Math.round(r.longTaskMs)),
      transferKiB: runs.map((r) => r.transferKiB),
      images: runs[0].images,
      imagesWithoutWidthHeight: runs[0].imagesWithoutWidthHeight,
      lazyImages: runs[0].lazyImages,
      srcsetImages: runs[0].srcsetImages,
      largest: runs[0].largest,
    }]);
  }
  console.log(JSON.stringify(Object.fromEntries(entries), null, 1));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

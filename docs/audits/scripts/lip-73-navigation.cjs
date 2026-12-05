// LIP-73: direct-load, client-navigation and history checks on a built site.
// Usage: serve dist/client on 127.0.0.1:4321, then `CHROMIUM_PATH=/path/to/chromium node lip-73-navigation.cjs` (needs playwright; CHROMIUM_PATH is optional).
// A navigation that does not reach its target route throws, so the run fails instead of recording the wrong page.
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:4321';
const ROUTES = {
  home: '/',
  about: '/about/',
  blog: '/blog/how-real-estate-agents-price-homes/',
  city: '/northwest-houston-real-estate/cypress-tx-real-estate/',
  reviews: '/reviews/',
  contact: '/contact-us/',
};
const NAVIGATIONS = [
  ['/', '/about/'],
  ['/about/', '/'],
  ['/', '/reviews/'],
  ['/', '/contact-us/'],
  ['/', '/northwest-houston-real-estate/'],
  ['/blog/', ROUTES.blog],
  ['/northwest-houston-real-estate/', ROUTES.city],
];
const SWAP_TRAIL = ['/about/', '/', '/about/', '/', '/about/', '/', '/reviews/', '/', '/contact-us/'];
const NAV_TIMEOUT = 8000;
const KNOWN_PATHS = new Set([...Object.values(ROUTES), ...NAVIGATIONS.flat(), ...SWAP_TRAIL]);

// Only fixed site paths from this file may be loaded, never an externally supplied URL.
function open(page, path) {
  if (!KNOWN_PATHS.has(path)) throw new Error(`Unexpected path ${path}`);
  return page.goto(new URL(path, BASE).href, { waitUntil: 'load' });
}

function pageState() {
  const ldBlocks = [...document.querySelectorAll('script[type="application/ld+json"]')];
  const scriptSources = [...document.querySelectorAll('script[src]')].map((s) => s.src);
  return {
    path: location.pathname,
    title: document.title,
    canonical: document.querySelector('link[rel=canonical]')?.href.replace(location.origin, ''),
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()).join('|').slice(0, 60),
    h1Count: document.querySelectorAll('h1').length,
    ldCount: ldBlocks.length,
    ldTypes: ldBlocks.map((s) => JSON.parse(s.textContent)['@type'] ?? '@graph').join(','),
    inlinksTags: scriptSources.filter((src) => src.includes('inlinks')).length,
    duplicateScriptSources: scriptSources.length - new Set(scriptSources).size,
  };
}

// Ready = URL is the target and the new route's own <title> and <h1> are in the DOM.
async function waitForRoute(page, path) {
  await page.waitForFunction(
    (target) => location.pathname === target && document.title !== '' && document.querySelectorAll('h1').length === 1,
    path,
    { timeout: NAV_TIMEOUT },
  );
}

const snapshot = (page) => page.evaluate(pageState);

async function clickLink(page, path) {
  const clicked = await page.evaluate((target) => {
    const link = [...document.querySelectorAll('a[href]')].find((a) => new URL(a.href).pathname === target);
    link?.click();
    return Boolean(link);
  }, path);
  if (!clicked) throw new Error(`No link to ${path} on ${page.url()}`);
  await waitForRoute(page, path);
}

async function navigate(page, from, to) {
  await open(page, from);
  await page.evaluate(() => {
    window.__survivesNavigation = true; // lost if the document is reloaded
  });
  await clickLink(page, to);
  const fullReload = !(await page.evaluate(() => window.__survivesNavigation === true));
  return { fullReload, ...(await snapshot(page)) };
}

async function history(page, direction) {
  const before = page.url();
  await (direction === 'back' ? page.goBack() : page.goForward());
  await page.waitForFunction((previous) => location.href !== previous, before, { timeout: NAV_TIMEOUT });
  await page.waitForFunction(() => document.querySelectorAll('h1').length === 1, null, { timeout: NAV_TIMEOUT });
  return snapshot(page);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => {
    const external = /jscloud|ERR_|Failed to load resource/.test(m.text());
    if (m.type() === 'error' && !external) errors.push(`console ${m.text()}`);
  });
  const results = [];

  for (const [name, path] of Object.entries(ROUTES)) {
    await open(page, path);
    results.push([`direct ${name}`, await snapshot(page)]);
  }
  for (const [from, to] of NAVIGATIONS) results.push([`nav ${from} -> ${to}`, await navigate(page, from, to)]);

  await open(page, '/');
  for (const path of SWAP_TRAIL) {
    await clickLink(page, path);
    results.push([`swap ${path}`, await snapshot(page)]);
  }
  for (const direction of ['back', 'back', 'back', 'forward', 'forward']) {
    results.push([direction, await history(page, direction)]);
  }

  for (const [label, state] of results) console.log(label, JSON.stringify(state));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

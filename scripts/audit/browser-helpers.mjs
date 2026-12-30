// Shared by the browser suites that run-browser-tests.mjs starts.
import * as fc from 'fast-check';
import { chromium } from 'playwright';

// Each generated case is a whole browser visit, so shrinking a failure would take many minutes.
fc.configureGlobal({ endOnFailure: true });

export const base = process.env.LEGACY_REDIRECTS_BASE;
if (!base || new URL(base).hostname !== '127.0.0.1') {
	throw new Error('Browser suites only run against a build served on 127.0.0.1. Use run-browser-tests.mjs.');
}

export const launch = () => chromium.launch({ headless: true, executablePath: process.env.LEGACY_REDIRECTS_CHROMIUM });

export const devices = [['desktop', 1320], ['mobile', 390]];

/** A fresh visitor on the local site. Third-party requests are blocked. */
export async function visit(browser, path, { width = 1320, headers = {} } = {}) {
	const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', extraHTTPHeaders: headers });
	// The site is local, so anything slower than this is broken.
	context.setDefaultTimeout(5_000);
	await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(base).origin
		? route.continue() : route.abort());
	const page = await context.newPage();
	await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' });
	return { context, page };
}

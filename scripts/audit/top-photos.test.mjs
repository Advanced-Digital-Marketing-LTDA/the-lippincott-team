// Pages whose main content is their top photo must send each screen a copy that fits it (LIP-241).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { base, launch } from './browser-helpers.mjs';

const PHOTO = 'main img[fetchpriority="high"]';

async function load(browser, path, screen) {
	const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height }, deviceScaleFactor: screen.density, reducedMotion: 'reduce' });
	try {
		context.setDefaultTimeout(5_000);
		await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
		const page = await context.newPage();
		const requested = [];
		page.on('request', (request) => requested.push(request.url()));
		await page.goto(new URL(path, base).href, { waitUntil: 'load' });
		const photo = await page.locator(PHOTO).evaluate((image) => {
			const box = image.getBoundingClientRect();
			const sources = [...image.closest('picture').querySelectorAll('source, img')];
			const copies = sources.map((element) => element.srcset.split(',').map((entry) => entry.trim().split(/\s+/)))
				.find((entries) => entries.some(([address]) => new URL(address, document.baseURI).href === image.currentSrc));
			return {
				address: image.currentSrc,
				drawn: Math.max(box.width, (box.height * image.naturalWidth) / image.naturalHeight),
				copies: copies.map(([address, width]) => ({ address: new URL(address, document.baseURI).href, width: Number.parseInt(width, 10) })),
			};
		});
		return { ...photo, requested, width: photo.copies.find((copy) => copy.address === photo.address).width, widest: Math.max(...photo.copies.map((copy) => copy.width)) };
	} finally {
		await context.close();
	}
}

const agents = async () => {
	const index = await (await fetch(new URL('/sitemap-0.xml', base))).text();
	return [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname).filter((path) => /^\/about\/[^/]+\/$/.test(path));
};
const screen = fc.record({ width: fc.integer({ min: 320, max: 1920 }), height: fc.integer({ min: 560, max: 1200 }), density: fc.constantFrom(1, 2, 3) });

test('each screen downloads one copy of the top photo, sharp enough for it, from the page host', async () => {
	const page = fc.oneof(fc.constant('/buy/'), fc.constant('/sell/'), fc.constantFrom(...await agents()));
	const browser = await launch();
	try {
		await fc.assert(fc.asyncProperty(page, screen, async (path, view) => {
			const photo = await load(browser, path, view);
			assert.equal(new URL(photo.address).origin, new URL(base).origin);
			const name = new URL(photo.address).pathname.split('/').at(-1).split('.').at(0);
			const downloads = photo.requested.filter((address) => new URL(address).pathname.split('/').at(-1).startsWith(`${name}.`));
			assert.deepEqual(downloads, [photo.address], 'one copy only');
			const needed = photo.drawn * view.density;
			assert.ok(photo.width >= needed * 0.75 || photo.width === photo.widest, `${path} ${JSON.stringify(view)}: ${photo.width}px copy for ${Math.round(needed)}px`);
			const smaller = photo.copies.filter((copy) => copy.width < photo.width && copy.width >= needed * 1.3);
			assert.deepEqual(smaller, [], `${path} ${JSON.stringify(view)}: a smaller copy was enough for ${Math.round(needed)}px`);
		}), { numRuns: 40 });
	} finally {
		await browser.close();
	}
});

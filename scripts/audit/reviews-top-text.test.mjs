// The text at the top of the reviews page is its main content, so it must not wait for the scroll reveal (LIP-241).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { base, launch } from './browser-helpers.mjs';

const size = fc.record({ width: fc.integer({ min: 320, max: 1920 }), height: fc.integer({ min: 560, max: 1200 }) });

test('the top text of the reviews page shows without waiting for the scroll reveal', async () => {
	const browser = await launch();
	try {
		await fc.assert(fc.asyncProperty(size, async (viewport) => {
			const context = await browser.newContext({ viewport });
			try {
				const page = await context.newPage();
				// Hold back the two things that reveal content: the scroll observer and the timer behind it.
				await page.addInitScript(() => {
					globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
					globalThis.setTimeout = () => 0;
				});
				await page.goto(new URL('/reviews/', base).href, { waitUntil: 'domcontentloaded' });
				const shown = await page.locator('.home-v2 section').first().evaluate((section) => [...section.querySelectorAll('*')]
					.filter((element) => [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim()))
					.map((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
				assert.ok(shown.length > 0, 'top text');
				assert.ok(shown.every(Boolean), `${shown.filter((visible) => !visible).length} of ${shown.length} texts are hidden`);
			} finally {
				await context.close();
			}
		}), { numRuns: 15 });
	} finally {
		await browser.close();
	}
});

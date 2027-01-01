// Homepage sections far from the screen are skipped until they are needed (LIP-241).
// That must never leave a visitor with a blank section or a page of a different length.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { launch, visit } from './browser-helpers.mjs';

const width = fc.integer({ min: 320, max: 1600 });
const SECTIONS = '.home-page > section:not(.hero)';

const isRendered = (section) => section.firstElementChild.checkVisibility({ contentVisibilityAuto: true });

test('a section is skipped while far away, then renders and reveals its content when reached', async () => {
	const browser = await launch();
	try {
		await fc.assert(fc.asyncProperty(width, fc.nat(), async (viewport, pick) => {
			const { context, page } = await visit(browser, '/', { width: viewport });
			try {
				// visit() asks for reduced motion, which shows everything at once. Reveals need motion on.
				await page.emulateMedia({ reducedMotion: 'no-preference' });
				await page.clock.install();
				await page.reload({ waitUntil: 'load' });
				// V2Motion once shows whatever is on screen shortly after load. Let that pass before scrolling.
				await page.clock.fastForward(5_000);
				const sections = page.locator(SECTIONS);
				const count = await sections.count();
				assert.ok(count > 1, 'homepage sections');
				assert.equal(await sections.last().evaluate(isRendered), false, 'the last section starts skipped');
				const target = sections.nth(pick % count);
				await target.evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
				await page.waitForFunction(([selector, index]) => {
					const section = document.querySelectorAll(selector).item(index);
					const seen = [...section.querySelectorAll('.reveal')].filter((element) => {
						const { top, bottom, height } = element.getBoundingClientRect();
						return height > 0 && top >= 0 && bottom <= innerHeight;
					});
					return section.firstElementChild.checkVisibility({ contentVisibilityAuto: true })
						&& seen.every((element) => getComputedStyle(element).opacity === '1');
				}, [SECTIONS, pick % count]);
			} finally {
				await context.close();
			}
		}), { numRuns: 12 });
	} finally {
		await browser.close();
	}
});

test('sections take the same space as when nothing is skipped', async () => {
	const browser = await launch();
	try {
		await fc.assert(fc.asyncProperty(width, async (viewport) => {
			const { context, page } = await visit(browser, '/', { width: viewport });
			try {
				await page.evaluate(() => document.fonts.ready);
				const sections = page.locator(SECTIONS);
				const heights = [];
				for (let index = 0; index < await sections.count(); index += 1) {
					const section = sections.nth(index);
					await section.evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
					await page.waitForFunction(([selector, at]) => document.querySelectorAll(selector).item(at).firstElementChild
						.checkVisibility({ contentVisibilityAuto: true }), [SECTIONS, index]);
					heights.push(await section.evaluate((element) => element.getBoundingClientRect().height));
				}
				// The skipping rule only applies inside .home-page, so dropping the class gives the plain layout.
				const expected = await sections.evaluateAll((all) => {
					all[0].parentElement.classList.remove('home-page');
					return all.map((element) => element.getBoundingClientRect().height);
				});
				heights.forEach((height, index) => assert.ok(Math.abs(height - expected.at(index)) < 1, `section ${index} at ${viewport}px: ${height} vs ${expected.at(index)}`));
			} finally {
				await context.close();
			}
		}), { numRuns: 6 });
	} finally {
		await browser.close();
	}
});

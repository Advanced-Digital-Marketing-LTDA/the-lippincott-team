// The calculator as a visitor uses it: every input must reach the totals on screen.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import * as fc from 'fast-check';
import { devices, launch, visit } from './browser-helpers.mjs';

const path = '/sell/seller-net-proceeds-calculator/';
const RUNS = 5;

let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser.close(); });

const money = (cents) => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
const price = fc.bigInt({ min: 10_000_000n, max: 250_000_000n });
const cost = fc.bigInt({ min: 1n, max: 2_000_000n });

const dollarInputs = {
	firstMortgage: '[data-field="payoffs.firstMortgage"]',
	aggregate: '[data-field="aggregateClosingCosts"]',
	listing: '[data-compensation="listingCompensation"] [data-comp-value="dollars"]',
	buyer: '[data-compensation="buyerAgentCompensation"] [data-comp-value="dollars"]',
	titleEscrow: '[data-field="detailedClosingCosts.titleEscrow"]',
	tax: '[data-field="detailedClosingCosts.propertyTaxHoaSettlement"]',
	concessions: '[data-field="detailedClosingCosts.concessions"]',
	repairs: '[data-field="detailedClosingCosts.repairsWarrantySurvey"]',
	other: '[data-field="detailedClosingCosts.other"]',
	preparation: '[data-field="otherExpenses.preparation"]',
	moving: '[data-field="otherExpenses.moving"]',
	carrying: '[data-field="otherExpenses.carrying"]',
};
const itemized = ['listing', 'buyer', 'titleEscrow', 'tax', 'concessions', 'repairs', 'other'];
const afterClosing = ['preparation', 'moving', 'carrying'];

async function open(width) {
	const { context, page } = await visit(browser, path, { width });
	await page.locator('[data-snp-calculator][data-bound="true"]').waitFor();
	const mode = (value) => page.locator(`[data-cost-mode][value="${value}"]`).check();
	const fill = (selector, text) => page.locator(selector).fill(text);
	/** [cash at closing, final proceeds] in cents, as shown. */
	const totals = async () => (await page.locator('.snp-ledger-result .snp-ledger-value').allTextContents())
		.map((text) => BigInt(text.replace(/[$,.]/g, '')));
	const set = async (key, cents) => {
		if (key === 'aggregate') await mode('aggregate');
		if (itemized.includes(key)) await mode('detailed');
		await fill(dollarInputs[key], cents === null ? '' : money(cents));
	};
	return { context, page, mode, fill, set, totals };
}

for (const [device, width] of devices) {
	test(`${device}: each cost lowers final proceeds, and cash at closing only when paid at closing`, async () => {
		await fc.assert(fc.asyncProperty(price, fc.array(cost, { minLength: 13, maxLength: 13 }), async (salePrice, costs) => {
			const calculator = await open(width);
			try {
				await calculator.fill('[data-field="salePrice"]', money(salePrice));
				const keys = Object.keys(dollarInputs);
				for (const [i, key] of keys.entries()) {
					await calculator.set(key, 0n);
					const zero = await calculator.totals();
					await calculator.set(key, costs[i]);
					const paid = afterClosing.includes(key) ? 0n : costs[i];
					assert.deepEqual(await calculator.totals(), [zero[0] - paid, zero[1] - costs[i]], key);
				}
				const beforeExtra = await calculator.totals();
				await calculator.page.locator('[data-add-payoff]').click();
				await calculator.fill('[data-additional-payoff]', money(costs[12]));
				assert.deepEqual(await calculator.totals(), [beforeExtra[0] - costs[12], beforeExtra[1] - costs[12]], 'extra loan');
			} finally {
				await calculator.context.close();
			}
		}), { numRuns: RUNS });
	});

	test(`${device}: percentages apply to the sale price, and only the selected cost method counts`, async () => {
		const percent = fc.integer({ min: 1, max: 10_000 });
		await fc.assert(fc.asyncProperty(price, percent, cost, async (salePrice, hundredths, oneTotal) => {
			const calculator = await open(width);
			try {
				await calculator.fill('[data-field="salePrice"]', money(salePrice));
				await calculator.set('aggregate', oneTotal);
				const aggregate = await calculator.totals();
				assert.equal(aggregate[0], salePrice - oneTotal);

				await calculator.mode('detailed');
				for (const name of ['listingCompensation', 'buyerAgentCompensation']) {
					const group = `[data-compensation="${name}"]`;
					await calculator.page.locator(`${group} [data-comp-mode][value="percent"]`).check();
					await calculator.fill(`${group} [data-comp-value="percent"]`, `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, '0')}`);
				}
				const oneSide = (salePrice * BigInt(hundredths) + 5_000n) / 10_000n;
				assert.equal((await calculator.totals())[0], salePrice - 2n * oneSide);

				await calculator.mode('aggregate');
				assert.deepEqual(await calculator.totals(), aggregate);
			} finally {
				await calculator.context.close();
			}
		}), { numRuns: RUNS });
	});

	test(`${device}: a blank is left out while zero is listed, and a shortfall is shown as negative`, async () => {
		const amount = fc.bigInt({ min: 100n, max: 500_000_000n });
		await fc.assert(fc.asyncProperty(amount, amount, async (salePrice, payoff) => {
			const calculator = await open(width);
			try {
				const { page } = calculator;
				await calculator.fill('[data-field="salePrice"]', money(salePrice));
				const rows = page.locator('.snp-ledger-deduction');
				assert.equal(await rows.count(), 0);
				await calculator.set('moving', 0n);
				assert.equal(await rows.count(), 1);
				await calculator.set('moving', null);
				assert.equal(await rows.count(), 0);
				assert.equal(await page.locator('[data-omissions]').isVisible(), true);

				await calculator.set('firstMortgage', payoff);
				assert.deepEqual(await calculator.totals(), [salePrice - payoff, salePrice - payoff]);
				assert.equal(await page.locator('[data-negative-warning]').isVisible(), payoff > salePrice);
			} finally {
				await calculator.context.close();
			}
		}), { numRuns: RUNS, examples: [[100n, 500_000_000n]] });
	});

	test(`${device}: an unusable amount is announced on its own field and hides the estimate`, async () => {
		const unusable = fc.oneof(
			fc.string({ unit: fc.constantFrom(...'abcxyz!?'), minLength: 1, maxLength: 6 }),
			fc.bigInt({ min: 1n, max: 1_000_000n }).map((n) => `-${n}`),
			fc.bigInt({ min: 500_000_001n, max: 900_000_000n }).map(money),
		);
		const field = fc.constantFrom('firstMortgage', 'aggregate', ...afterClosing);
		await fc.assert(fc.asyncProperty(price, field, unusable, async (salePrice, key, text) => {
			const calculator = await open(width);
			try {
				const { page } = calculator;
				await calculator.fill('[data-field="salePrice"]', money(salePrice));
				const input = page.locator(dollarInputs[key]);
				await input.fill(text);
				assert.equal(await input.getAttribute('aria-invalid'), 'true');
				const described = (await input.getAttribute('aria-describedby')).split(' ').map((id) => `#${id}`).join(', ');
				const messages = await page.locator(described).filter({ visible: true }).allTextContents();
				assert.ok(messages.join('').trim().length > 0, 'the field must describe its error');
				assert.equal(await page.locator('[data-result-content]').isVisible(), false);

				await input.fill('');
				assert.equal(await input.getAttribute('aria-invalid'), null);
				assert.equal(await page.locator('[data-result-content]').isVisible(), true);
			} finally {
				await calculator.context.close();
			}
		}), { numRuns: RUNS });
	});
}

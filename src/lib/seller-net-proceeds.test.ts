import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import {
	calculateSellerNetProceeds,
	formatCurrencyCents,
	MAX_CURRENCY_CENTS,
	parseCurrencyCents,
	parsePercentage,
	type SellerNetProceedsInput,
	type SellerNetProceedsResult,
} from './seller-net-proceeds.js';

function baseInput(): SellerNetProceedsInput {
	return {
		salePrice: '400000',
		payoffs: { firstMortgage: '200000', additional: ['10000'] },
		closingCostMode: 'aggregate',
		aggregateClosingCosts: '19000',
		detailedClosingCosts: {
			listingCompensation: { mode: 'percent', value: '' },
			buyerAgentCompensation: { mode: 'dollars', value: '' },
			titleEscrow: '',
			propertyTaxHoaSettlement: '',
			concessions: '',
			repairsWarrantySurvey: '',
			other: '',
		},
		otherExpenses: { preparation: '', moving: '', carrying: '' },
	};
}

function detailedInput(): SellerNetProceedsInput {
	const input = baseInput();
	input.closingCostMode = 'detailed';
	input.detailedClosingCosts.listingCompensation = { mode: 'percent', value: '2' };
	input.detailedClosingCosts.buyerAgentCompensation = { mode: 'dollars', value: '6000' };
	input.detailedClosingCosts.other = '5000';
	return input;
}

function result(input: SellerNetProceedsInput): SellerNetProceedsResult {
	const outcome = calculateSellerNetProceeds(input);
	if (!outcome.ok) throw new Error(`Unexpected validation errors: ${JSON.stringify(outcome.errors)}`);
	return outcome.result;
}

test('aggregate cost mode subtracts shared first and additional loan payoffs', () => {
	const calculated = result(baseInput());
	assert.equal(calculated.totalPayoffsCents, 21_000_000n);
	assert.equal(calculated.totalClosingCostsCents, 1_900_000n);
	assert.equal(calculated.cashAtClosingCents, 17_100_000n);
	assert.equal(calculated.amountAfterOtherExpensesCents, 17_100_000n);
});

test('detailed mode substitutes itemized costs and rounds percentage lines once', () => {
	const input = detailedInput();
	input.aggregateClosingCosts = '999999';

	const calculated = result(input);
	assert.equal(calculated.totalClosingCostsCents, 1_900_000n);
	assert.equal(calculated.cashAtClosingCents, 17_100_000n);
	assert.equal(calculated.inactiveClosingCostMode, 'aggregate');
	assert.deepEqual(calculated.closingCostLines.map((line) => line.cents), [800_000n, 600_000n, 500_000n]);
});

test('other expenses are separate from cash at closing', () => {
	const input = detailedInput();
	input.otherExpenses.preparation = '3000';

	const calculated = result(input);
	assert.equal(calculated.cashAtClosingCents, 17_100_000n);
	assert.equal(calculated.totalOtherExpensesCents, 300_000n);
	assert.equal(calculated.amountAfterOtherExpensesCents, 16_800_000n);
});

test('negative proceeds remain negative and format without clamping', () => {
	const input = baseInput();
	input.salePrice = '400000';
	input.payoffs = { firstMortgage: '396000', additional: [] };
	input.aggregateClosingCosts = '19000';

	const calculated = result(input);
	assert.equal(calculated.cashAtClosingCents, -1_500_000n);
	assert.equal(formatCurrencyCents(calculated.cashAtClosingCents), '-$15,000.00');
});

test('each percentage line rounds half-up independently to integer cents', () => {
	const input = baseInput();
	input.salePrice = '1.00';
	input.payoffs = { firstMortgage: '', additional: [] };
	input.closingCostMode = 'detailed';
	input.aggregateClosingCosts = '';
	input.detailedClosingCosts.listingCompensation = { mode: 'percent', value: '0.5' };
	input.detailedClosingCosts.buyerAgentCompensation = { mode: 'percent', value: '0.5' };

	const calculated = result(input);
	assert.deepEqual(calculated.closingCostLines.map((line) => line.cents), [1n, 1n]);
	assert.equal(calculated.totalClosingCostsCents, 2n);
	assert.equal(calculated.cashAtClosingCents, 98n);

	input.detailedClosingCosts.buyerAgentCompensation = { mode: 'dollars', value: '' };
	assert.equal(result(input).totalClosingCostsCents, 1n);
});

test('blank optional inputs are omitted while explicit zero remains an entered line', () => {
	const input = baseInput();
	input.payoffs.additional = [''];
	input.detailedClosingCosts.listingCompensation = { mode: 'dollars', value: '0' };
	input.detailedClosingCosts.buyerAgentCompensation = { mode: 'dollars', value: '' };
	input.detailedClosingCosts.other = '0';
	input.closingCostMode = 'detailed';
	input.aggregateClosingCosts = '';

	const calculated = result(input);
	assert.deepEqual(calculated.closingCostLines.map((line) => line.cents), [0n, 0n]);
	assert.ok(calculated.omittedFields.includes('Additional loan payoff 1'));
	assert.ok(calculated.omittedFields.includes('Buyer-agent compensation'));
	assert.ok(!calculated.omittedFields.includes('Listing-side compensation'));
	assert.ok(!calculated.omittedFields.includes('Other closing expenses'));
});

test('inactive detailed values are preserved as inactive and do not affect aggregate mode', () => {
	const input = baseInput();
	input.detailedClosingCosts.listingCompensation = { mode: 'percent', value: 'not a rate' };
	input.detailedClosingCosts.other = '123456';

	const calculated = result(input);
	assert.equal(calculated.cashAtClosingCents, 17_100_000n);
	assert.equal(calculated.inactiveClosingCostMode, 'detailed');
});

test('currency parser handles grouped dollars and rejects malformed or negative values', () => {
	assert.deepEqual(parseCurrencyCents(' $400,000.05 '), { kind: 'value', value: 40_000_005n });
	assert.deepEqual(parseCurrencyCents('.5'), { kind: 'value', value: 50n });
	assert.deepEqual(parseCurrencyCents('0'), { kind: 'value', value: 0n });
	assert.equal(parseCurrencyCents(' ').kind, 'blank');
	assert.equal(parseCurrencyCents('1,23').kind, 'invalid');
	assert.equal(parseCurrencyCents('12.345').kind, 'invalid');
	assert.equal(parseCurrencyCents('-1.00').kind, 'invalid');
	assert.equal(parseCurrencyCents('Infinity').kind, 'invalid');
	assert.equal(parseCurrencyCents('1e309').kind, 'invalid');
	assert.equal(parseCurrencyCents('5000000.00').kind, 'value');
	assert.equal(parseCurrencyCents('5000000.01').kind, 'invalid');
	assert.equal(MAX_CURRENCY_CENTS, 500_000_000n);
});

test('sale price, payoffs, and closing costs enforce the five-million-dollar limit', () => {
	const input = baseInput();
	input.salePrice = '5,000,000.00';
	input.payoffs.firstMortgage = '5,000,000.00';
	input.payoffs.additional = [];
	input.aggregateClosingCosts = '5,000,000.00';
	assert.equal(result(input).cashAtClosingCents, -500_000_000n);

	input.salePrice = '5000000.01';
	input.payoffs.firstMortgage = '5000000.01';
	input.aggregateClosingCosts = '5000000.01';
	const outcome = calculateSellerNetProceeds(input);
	assert.equal(outcome.ok, false);
	if (outcome.ok) return;
	for (const field of ['salePrice', 'payoffs.firstMortgage', 'aggregateClosingCosts']) {
		assert.match(outcome.errors[field], /\$5,000,000\.00/);
	}
});

test('percentage parser accepts the inclusive 0–100 range and rejects invalid values', () => {
	assert.equal(parsePercentage('0').kind, 'value');
	assert.equal(parsePercentage('100%').kind, 'value');
	assert.equal(parsePercentage(' ').kind, 'blank');
	assert.equal(parsePercentage('-0.01').kind, 'invalid');
	assert.equal(parsePercentage('100.01').kind, 'invalid');
	assert.equal(parsePercentage('Infinity').kind, 'invalid');
	assert.equal(parsePercentage('1e2').kind, 'invalid');
});

test('required sale price and active cost inputs produce clear errors', () => {
	const input = baseInput();
	input.salePrice = '';
	input.payoffs.firstMortgage = '-100';
	input.aggregateClosingCosts = 'not dollars';
	const outcome = calculateSellerNetProceeds(input);
	assert.equal(outcome.ok, false);
	if (outcome.ok) return;
	assert.match(outcome.errors.salePrice, /expected sale price/i);
	assert.match(outcome.errors['payoffs.firstMortgage'], /nonnegative/i);
	assert.match(outcome.errors.aggregateClosingCosts, /dollar amount/i);
});

test('zero sale price and out-of-range active percentage values are invalid', () => {
	const zeroPrice = baseInput();
	zeroPrice.salePrice = '0';
	const zeroOutcome = calculateSellerNetProceeds(zeroPrice);
	assert.equal(zeroOutcome.ok, false);
	if (zeroOutcome.ok) return;
	assert.match(zeroOutcome.errors.salePrice, /greater than/i);

	const outOfRange = baseInput();
	outOfRange.closingCostMode = 'detailed';
	outOfRange.detailedClosingCosts.listingCompensation = { mode: 'percent', value: '101' };
	const rateOutcome = calculateSellerNetProceeds(outOfRange);
	assert.equal(rateOutcome.ok, false);
	if (rateOutcome.ok) return;
	assert.match(rateOutcome.errors['detailedClosingCosts.listingCompensation.value'], /0 to 100/);
});

// Generated properties. Amounts are whole cents and every expected figure is worked out here,
// without the calculator's own parsing or summing.
const CAP = 500_000_000n;
const amount = fc.oneof(fc.constant(0n), fc.bigInt({ min: 1n, max: 10_000n }), fc.bigInt({ min: 0n, max: CAP }));
/** null is a field left blank. */
const optionalAmount = fc.option(amount, { nil: null, freq: 4 });

const rate = fc.integer({ min: 0, max: 3 }).chain((decimals) =>
	fc.integer({ min: 0, max: 100 * 10 ** decimals }).map((units) => ({ units, decimals })));
const compensation = fc.oneof(
	fc.record({ mode: fc.constant('dollars' as const), cents: optionalAmount }),
	fc.record({ mode: fc.constant('percent' as const), rate: fc.option(rate, { nil: null, freq: 4 }) }),
);

const DETAILED = ['titleEscrow', 'propertyTaxHoaSettlement', 'concessions', 'repairsWarrantySurvey', 'other'] as const;
const EXPENSES = ['preparation', 'moving', 'carrying'] as const;

const scenario = fc.record({
	price: fc.bigInt({ min: 1n, max: CAP }),
	firstMortgage: optionalAmount,
	additional: fc.array(optionalAmount, { maxLength: 8 }),
	mode: fc.constantFrom('aggregate' as const, 'detailed' as const),
	aggregate: optionalAmount,
	listing: compensation,
	buyer: compensation,
	titleEscrow: optionalAmount,
	propertyTaxHoaSettlement: optionalAmount,
	concessions: optionalAmount,
	repairsWarrantySurvey: optionalAmount,
	other: optionalAmount,
	preparation: optionalAmount,
	moving: optionalAmount,
	carrying: optionalAmount,
	dollarSign: fc.boolean(),
	commas: fc.boolean(),
});
type Scenario = typeof scenario extends fc.Arbitrary<infer T> ? T : never;

function money(cents: bigint | null, { dollarSign, commas }: { dollarSign: boolean; commas: boolean }): string {
	if (cents === null) return '';
	const dollars = String(cents / 100n);
	const grouped = commas ? dollars.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : dollars;
	return `${dollarSign ? '$' : ''}${grouped}.${String(cents % 100n).padStart(2, '0')}`;
}

function percentText({ units, decimals }: { units: number; decimals: number }): string {
	const digits = String(units).padStart(decimals + 1, '0');
	return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
}

function toInput(s: Scenario): SellerNetProceedsInput {
	const entry = (value: Scenario['listing']) => ({
		mode: value.mode,
		value: value.mode === 'dollars' ? money(value.cents, s) : value.rate ? percentText(value.rate) : '',
	});
	return {
		salePrice: money(s.price, s),
		payoffs: { firstMortgage: money(s.firstMortgage, s), additional: s.additional.map((cents) => money(cents, s)) },
		closingCostMode: s.mode,
		aggregateClosingCosts: money(s.aggregate, s),
		detailedClosingCosts: {
			listingCompensation: entry(s.listing),
			buyerAgentCompensation: entry(s.buyer),
			titleEscrow: money(s.titleEscrow, s),
			propertyTaxHoaSettlement: money(s.propertyTaxHoaSettlement, s),
			concessions: money(s.concessions, s),
			repairsWarrantySurvey: money(s.repairsWarrantySurvey, s),
			other: money(s.other, s),
		},
		otherExpenses: {
			preparation: money(s.preparation, s),
			moving: money(s.moving, s),
			carrying: money(s.carrying, s),
		},
	};
}

function compensationCents(price: bigint, value: Scenario['listing']): bigint | null {
	if (value.mode === 'dollars') return value.cents;
	if (!value.rate) return null;
	const product = price * BigInt(value.rate.units);
	const divisor = 100n * 10n ** BigInt(value.rate.decimals);
	return product / divisor + (2n * (product % divisor) >= divisor ? 1n : 0n);
}

function expected(s: Scenario) {
	const payoffs = [s.firstMortgage, ...s.additional];
	const closing = s.mode === 'aggregate'
		? [s.aggregate]
		: [compensationCents(s.price, s.listing), compensationCents(s.price, s.buyer), ...DETAILED.map((key) => s[key])];
	const expenses = EXPENSES.map((key) => s[key]);
	const entered = (values: (bigint | null)[]) => values.filter((value): value is bigint => value !== null);
	const sum = (values: (bigint | null)[]) => entered(values).reduce((total, value) => total + value, 0n);
	const cashAtClosing = s.price - sum(payoffs) - sum(closing);
	return {
		lines: [entered(payoffs), entered(closing), entered(expenses)],
		blanks: [...payoffs, ...closing, ...expenses].filter((value) => value === null).length,
		totals: [sum(payoffs), sum(closing), cashAtClosing, sum(expenses), cashAtClosing - sum(expenses)],
	};
}

const totals = (r: SellerNetProceedsResult) => [
	r.totalPayoffsCents,
	r.totalClosingCostsCents,
	r.cashAtClosingCents,
	r.totalOtherExpensesCents,
	r.amountAfterOtherExpensesCents,
];
const sortedCents = (cents: bigint[]) => cents.map(String).sort();

test('every entered cost is listed and totalled, and every blank one is reported as left out', async () => {
	await fc.assert(fc.property(scenario, (s) => {
		const calculated = result(toInput(s));
		const want = expected(s);
		assert.deepEqual(totals(calculated), want.totals);
		assert.deepEqual(
			[calculated.payoffLines, calculated.closingCostLines, calculated.otherExpenseLines]
				.map((lines) => sortedCents(lines.map((line) => line.cents))),
			want.lines.map(sortedCents),
		);
		assert.equal(calculated.omittedFields.length, want.blanks);
	}), { numRuns: 500 });
});

type CostKey = 'firstMortgage' | 'additional' | 'aggregate' | 'listing' | 'buyer' | (typeof DETAILED)[number] | (typeof EXPENSES)[number];

/** The scenario with one dollar cost set to `cents`, in the mode where that cost counts. */
function withCost(s: Scenario, key: CostKey, cents: bigint): Scenario {
	if (key === 'additional') return { ...s, additional: [...s.additional.slice(0, 7), cents] };
	if (key === 'aggregate') return { ...s, mode: 'aggregate', aggregate: cents };
	if (key === 'listing' || key === 'buyer') return { ...s, mode: 'detailed', [key]: { mode: 'dollars', cents } };
	if ((DETAILED as readonly string[]).includes(key)) return { ...s, mode: 'detailed', [key]: cents };
	return { ...s, [key]: cents };
}

test('raising any one cost lowers final proceeds by that much, and cash at closing only if it is paid at closing', async () => {
	const keys: CostKey[] = ['firstMortgage', 'additional', 'aggregate', 'listing', 'buyer', ...DETAILED, ...EXPENSES];
	const base = fc.bigInt({ min: 0n, max: CAP / 2n });
	const increase = fc.bigInt({ min: 1n, max: CAP / 2n });
	await fc.assert(fc.property(scenario, base, increase, (s, from, extra) => {
		for (const key of keys) {
			const before = result(toInput(withCost(s, key, from)));
			const after = result(toInput(withCost(s, key, from + extra)));
			const atClosing = (EXPENSES as readonly string[]).includes(key) ? 0n : extra;
			assert.equal(before.cashAtClosingCents - after.cashAtClosingCents, atClosing, `${key} at closing`);
			assert.equal(before.amountAfterOtherExpensesCents - after.amountAfterOtherExpensesCents, extra, `${key} final`);
		}
	}));
});

test('the order of extra loans and anything typed in the unused cost mode leave the totals unchanged', async () => {
	const reordered = fc.array(optionalAmount, { maxLength: 8 }).chain((loans) =>
		fc.tuple(fc.constant(loans), fc.shuffledSubarray(loans, { minLength: loans.length })));
	const typed = fc.oneof(fc.constant(''), fc.string());
	await fc.assert(fc.property(scenario, reordered,fc.array(typed, { minLength: 7, maxLength: 7 }), (s, [loans, shuffled], junk) => {
		const original = toInput({ ...s, additional: loans });
		const changed = toInput({ ...s, additional: shuffled });
		if (s.mode === 'aggregate') {
			const [listing, buyer, titleEscrow, propertyTaxHoaSettlement, concessions, repairsWarrantySurvey, other] = junk;
			changed.detailedClosingCosts = {
				listingCompensation: { mode: s.listing.mode, value: listing },
				buyerAgentCompensation: { mode: s.buyer.mode, value: buyer },
				titleEscrow, propertyTaxHoaSettlement, concessions, repairsWarrantySurvey, other,
			};
		} else {
			changed.aggregateClosingCosts = junk[0];
		}
		assert.deepEqual(totals(result(changed)), totals(result(original)));
	}));
});

test('a typed amount or rate is accepted up to 128 characters and rejected beyond that', async () => {
	const length = fc.oneof(fc.integer({ min: 120, max: 136 }), fc.integer({ min: 8, max: 400 }));
	await fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), length,(value, size) => {
		const padded = String(value).padStart(size, '0');
		const kind = size <= 128 ? 'value' : 'invalid';
		assert.equal(parseCurrencyCents(padded).kind, kind);
		assert.equal(parsePercentage(padded).kind, kind);
	}), { numRuns: 300 });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import * as fc from 'fast-check';
import { hasRichText, richTextToPlainText } from './rich-text.js';

test('richTextToPlainText flattens paragraphs and strips link markup', () => {
	assert.equal(
		richTextToPlainText({
			type: 'root',
			children: [
				{ type: 'p', children: [{ type: 'text', text: 'Before' }, { type: 'a', url: '/example', children: [{ type: 'text', text: 'link' }] }, { type: 'text', text: 'After' }] },
				{ type: 'p', children: [{ type: 'text', text: 'Next paragraph' }] },
			],
		}),
		'BeforelinkAfter Next paragraph',
	);
});

// Pins the phantom-container convention: Tina returns an empty root-node
// object for unset rich-text fields, and templates rely on hasRichText to
// treat that (and strings) correctly.
test('hasRichText treats the empty root node and blank strings as unset', () => {
	assert.equal(hasRichText({ type: 'root', children: [] }), false);
	assert.equal(hasRichText(undefined), false);
	assert.equal(hasRichText('   '), false);
	assert.equal(
		hasRichText({ type: 'root', children: [{ type: 'p', children: [{ type: 'text', text: 'x' }] }] }),
		true,
	);
	assert.equal(hasRichText('hello'), true);
});

// Generated documents, shaped like Tina's rich-text tree.
const word = fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$%.,'), minLength: 1, maxLength: 8 });
const sentence = fc.array(word, { minLength: 1, maxLength: 6 }).map((words) => words.join(' '));
const text = (value: string) => ({ type: 'text', text: value });
const wrap = {
	plain: (value: string) => text(value),
	bold: (value: string) => ({ ...text(value), bold: true }),
	link: (value: string) => ({ type: 'a', url: '/page', children: [text(value)] }),
};
/** A sentence cut at arbitrary points, mid-word included, with each piece plain, bold or linked. */
const formatted = sentence.chain((full) =>
	fc.tuple(
		fc.uniqueArray(fc.integer({ min: 0, max: full.length }), { maxLength: 6 }),
		fc.array(fc.constantFrom('plain' as const, 'bold' as const, 'link' as const), { minLength: 7, maxLength: 7 }),
	).map(([cuts, styles]) => {
		const edges = [0, ...cuts.sort((a, b) => a - b), full.length];
		const children = edges.slice(1).map((end, i) => wrap[styles[i]](full.slice(edges[i], end)));
		return { full, paragraph: { type: 'p', children } };
	}));

test('formatting never splits a word', async () => {
	await fc.assert(fc.property(formatted, ({ full, paragraph }) => {
		assert.equal(richTextToPlainText({ type: 'root', children: [paragraph] }), full);
	}));
});

test('table cells, rows and neighboring tables are each separated by one space', async () => {
	const table = fc.array(fc.array(formatted, { minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 4 });
	await fc.assert(fc.property(fc.array(table,{ minLength: 1, maxLength: 3 }), (tables) => {
		const children = tables.map((rows) => ({
			type: 'table',
			children: rows.map((cells) => ({
				type: 'tr',
				children: cells.map((cell) => ({ type: 'td', children: [cell.paragraph] })),
			})),
		}));
		assert.equal(
			richTextToPlainText({ type: 'root', children }),
			tables.flat(2).map((cell) => cell.full).join(' '),
		);
	}));
});

test('a line break separates the words on either side of it', async () => {
	await fc.assert(fc.property(fc.array(sentence, { minLength: 2, maxLength: 5 }), fc.boolean(), (lines, linked) => {
		const children = lines.flatMap((line, i) => [...(i ? [{ type: 'break' }] : []), text(line)]);
		const inline = linked ? [{ type: 'a', url: '/page', children }] : children;
		assert.equal(richTextToPlainText({ type: 'root', children: [{ type: 'p', children: inline }] }), lines.join(' '));
	}));
});

// old-urls.json is kept by hand, apart from the site's own redirect mapping, so a
// mapping that is removed or repointed shows up here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { base } from './browser-helpers.mjs';

const { keepQuery, pathOnly } = JSON.parse(readFileSync(new URL('./old-urls.json', import.meta.url), 'utf8'));

const word = fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'), minLength: 1, maxLength: 8 });
const query = fc.array(fc.tuple(word, fc.string({ unit: 'grapheme', maxLength: 8 })), { maxLength: 4 })
	.map((pairs) => (pairs.length ? `?${new URLSearchParams(pairs)}` : ''));
const slash = fc.boolean();
const method = fc.constantFrom('GET', 'HEAD');

/** The old address with or without its final slash, or a generated address under a "*" family. */
function address(from, tail, withSlash) {
	if (from.endsWith('*')) return `${from.slice(0, -1)}${tail.join('/')}${withSlash ? '/' : ''}`;
	if (from.includes('.')) return from;
	return `${from.replace(/\/$/, '')}${withSlash ? '/' : ''}`;
}

async function land(destination) {
	if (!destination.startsWith('/')) return;
	const response = await fetch(new URL(destination, base), { redirect: 'manual' });
	assert.equal(response.status, 200, `${destination} must answer directly`);
}

test('every old address answers one permanent redirect to its new page, keeping the query', async () => {
	for (const [from, to] of keepQuery) {
		await land(to);
		await fc.assert(fc.asyncProperty(query, slash, method, async (suffix, withSlash, verb) => {
			const response = await fetch(new URL(address(from, [], withSlash) + suffix, base), { method: verb, redirect: 'manual' });
			assert.equal(response.status, 301, from);
			assert.equal(response.headers.get('location'), to + suffix, from);
		}), { numRuns: 8 });
	}
});

test('every retired page and section answers one permanent redirect to its new page', async () => {
	const tail = fc.array(word, { minLength: 1, maxLength: 3 });
	for (const [from, to] of pathOnly) {
		await land(to);
		await fc.assert(fc.asyncProperty(tail, query, slash, method, async (parts, suffix, withSlash, verb) => {
			const response = await fetch(new URL(address(from, parts, withSlash) + suffix, base), { method: verb, redirect: 'manual' });
			// Redirects declared in astro.config.mjs answer HEAD with 308, the other permanent status.
			assert.ok([301, 308].includes(response.status), `${from} answered ${response.status}`);
			assert.equal(response.headers.get('location').split('?')[0], to, from);
		}), { numRuns: 8 });
	}
});

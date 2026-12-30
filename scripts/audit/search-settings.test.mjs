// Canonical, robots and sitemap settings must agree with each other on the built site.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'node-html-parser';
import { base } from './browser-helpers.mjs';

const THANK_YOU = '/contact-us/thank-you/';

async function read(pathname) {
	const response = await fetch(new URL(pathname, base), { redirect: 'manual' });
	assert.equal(response.status, 200, pathname);
	return response.text();
}
const pathOf = (url) => new URL(url).pathname;
const locations = (xml) => parse(xml).querySelectorAll('loc').map((node) => node.text.trim());

async function published() {
	const robots = await read('/robots.txt');
	const index = /^Sitemap: (\S+)$/m.exec(robots)?.[1];
	assert.ok(index, 'robots.txt must name the sitemap');
	const pages = [];
	for (const part of locations(await read(pathOf(index)))) pages.push(...locations(await read(pathOf(part))));
	const blocked = [...robots.matchAll(/^Disallow: (\S+)$/gm)].map((match) => match[1]);
	return { origin: new URL(index).origin, pages, blocked };
}

async function head(pathname) {
	const document = parse(await read(pathname));
	return {
		canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
		robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
	};
}

test('every page in the sitemap is open to search and names itself as canonical', async () => {
	const { origin, pages, blocked } = await published();
	const paths = pages.map(pathOf);
	assert.ok(paths.includes('/'), 'home');
	assert.ok(paths.includes('/sell/seller-net-proceeds-calculator/'), 'calculator');
	assert.ok(paths.some((path) => /^\/blog\/[^/]+\/$/.test(path)), 'articles');
	for (const url of pages) {
		assert.equal(new URL(url).origin, origin, url);
		assert.ok(!blocked.some((prefix) => pathOf(url).startsWith(prefix)), `${url} is blocked by robots.txt`);
		const { canonical, robots } = await head(pathOf(url));
		assert.equal(canonical, url);
		assert.doesNotMatch(robots, /noindex/i, url);
	}
});

test('the thank-you page is kept out of search', async () => {
	const { origin, pages } = await published();
	assert.ok(!pages.map(pathOf).includes(THANK_YOU));
	const { canonical, robots } = await head(THANK_YOU);
	assert.equal(canonical, origin + THANK_YOU);
	assert.match(robots, /noindex/i);
});

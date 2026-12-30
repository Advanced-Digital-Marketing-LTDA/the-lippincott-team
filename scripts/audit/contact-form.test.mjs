// The contact form end to end, with a local stand-in in place of Sierra.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import * as fc from 'fast-check';
import { devices, launch, visit } from './browser-helpers.mjs';

const standInPort = Number(process.env.SIERRA_STANDIN_PORT);
if (!standInPort) throw new Error('SIERRA_STANDIN_PORT is not set. Use run-browser-tests.mjs.');
const THANK_YOU = /\/contact-us\/thank-you\/$/;
const accepted = { status: 200, body: JSON.stringify({ success: true, data: { leadId: 1 } }) };

let browser;
let leads = [];
/** Decides what the stand-in answers; tests replace it to delay or refuse. */
let answer;
let visitors = 0;

const standIn = createServer((request, response) => {
	let body = '';
	request.on('data', (chunk) => { body += chunk; });
	request.on('end', async () => {
		leads.push({ key: request.headers['sierra-apikey'], lead: JSON.parse(body) });
		const reply = await answer();
		response.writeHead(reply.status, { 'content-type': 'application/json' }).end(reply.body);
	});
});

before(async () => {
	await new Promise((resolve) => standIn.listen(standInPort, '127.0.0.1', resolve));
	browser = await launch();
});
after(async () => {
	await browser.close();
	standIn.close();
});
beforeEach(() => {
	leads = [];
	answer = async () => accepted;
});

const letters = (maxLength) => fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), minLength: 1, maxLength });
const words = fc.array(letters(8), { minLength: 1, maxLength: 4 });
const visitorInput = fc.record({
	name: words,
	email: fc.tuple(letters(8), letters(8), letters(4)).map(([user, domain, end]) => `${user}@${domain}.${end}x`),
	phone: fc.option(fc.integer({ min: 2_000_000_000, max: 9_999_999_999 }).map(String), { nil: '' }),
	message: fc.array(letters(8), { maxLength: 6 }).map((list) => list.join(' ')),
	interest: fc.nat(),
});

/** Opens the form as a new visitor (its own address, so the rate limit never applies) and fills it. */
async function fillForm(width, input) {
	visitors += 1;
	const { context, page } = await visit(browser, '/contact-us/', { width, headers: { 'x-real-ip': `198.51.${Math.floor(visitors / 250)}.${visitors % 250}` } });
	await page.locator('form[name="contact"][data-bound]').waitFor();
	const options = await page.locator('#contact-interest option').evaluateAll((list) => list.map((option) => option.value));
	const interest = options[input.interest % options.length];
	await page.locator('#contact-name').fill(input.name.join(' '));
	await page.locator('#contact-email').fill(input.email);
	await page.locator('#contact-phone').fill(input.phone);
	await page.locator('#contact-interest').selectOption(interest);
	await page.locator('#contact-message').fill(input.message);
	const submit = page.locator('form[name="contact"] button[type="submit"]');
	return { context, page, submit, interest };
}

async function refused(page, submit) {
	await page.locator('#contact-error').waitFor({ state: 'visible' });
	assert.ok((await page.locator('#contact-error').textContent()).trim());
	assert.doesNotMatch(page.url(), THANK_YOU);
	assert.equal(await submit.isEnabled(), true);
}

/** A held reply: the stand-in waits until release() is called. */
function hold() {
	let release;
	let arrived;
	const released = new Promise((resolve) => { release = resolve; });
	const received = new Promise((resolve, reject) => {
		arrived = resolve;
		setTimeout(() => reject(new Error('The lead never reached the stand-in.')), 5_000).unref();
	});
	answer = async () => { arrived(); await released; return accepted; };
	return { release, received };
}

for (const [device, width] of devices) {
	test(`${device}: one lead with the visitor's details is stored before success shows`, async () => {
		await fc.assert(fc.asyncProperty(visitorInput, async (input) => {
			leads = [];
			const held = hold();
			const { context, page, submit, interest } = await fillForm(width, input);
			try {
				await submit.click();
				await held.received;
				assert.doesNotMatch(page.url(), THANK_YOU);
				held.release();
				await page.waitForURL(THANK_YOU);
				assert.equal(leads.length, 1);
				const [{ key, lead }] = leads;
				const [leadType, label] = interest.split('|');
				assert.equal(key, 'browser-test-key');
				assert.equal(lead.firstName, input.name[0]);
				assert.equal(lead.lastName, input.name.slice(1).join(' ') || undefined);
				assert.equal(lead.email, input.email);
				assert.equal(lead.phone, input.phone || undefined);
				assert.equal(lead.leadType, Number(leadType));
				assert.ok(lead.note.includes(label));
				assert.ok(lead.note.includes(input.message));
			} finally {
				held.release();
				await context.close();
			}
		}), { numRuns: 6 });
	});

	test(`${device}: a double click sends one lead`, async () => {
		await fc.assert(fc.asyncProperty(visitorInput, async (input) => {
			leads = [];
			const held = hold();
			const { context, page, submit } = await fillForm(width, input);
			try {
				await submit.dblclick();
				await held.received;
				held.release();
				await page.waitForURL(THANK_YOU);
				assert.equal(leads.length, 1);
			} finally {
				held.release();
				await context.close();
			}
		}), { numRuns: 3 });
	});

	test(`${device}: input the server rejects sends no lead and shows no success`, async () => {
		const broken = fc.oneof(
			fc.record({ email: fc.tuple(letters(8), letters(8)).map(([user, domain]) => `${user}@${domain}`) }),
			fc.record({ name: fc.integer({ min: 1, max: 6 }).map((n) => [' '.repeat(n)]) }),
		);
		await fc.assert(fc.asyncProperty(visitorInput, broken, async (input, fault) => {
			leads = [];
			const { context, page, submit } = await fillForm(width, { ...input, ...fault });
			try {
				await submit.click();
				await refused(page, submit);
				assert.equal(leads.length, 0);
			} finally {
				await context.close();
			}
		}), { numRuns: 6 });
	});

	test(`${device}: when Sierra does not accept the lead, no success shows`, async () => {
		const failure = fc.oneof(
			fc.record({ status: fc.constantFrom(400, 401, 403, 429, 500, 502, 503), body: fc.constantFrom(accepted.body, '{}', 'unavailable') }),
			fc.record({ status: fc.constant(200), body: fc.constantFrom('{"success":false}', '{"success":true,"data":{}}', '<html></html>') }),
		);
		await fc.assert(fc.asyncProperty(visitorInput, failure, async (input, reply) => {
			leads = [];
			answer = async () => reply;
			const { context, page, submit } = await fillForm(width, input);
			try {
				await submit.click();
				await refused(page, submit);
				assert.equal(leads.length, 1);
			} finally {
				await context.close();
			}
		}), { numRuns: 6 });
	});
}

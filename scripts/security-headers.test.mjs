// Unit tests for scripts/deploy/security-headers.mjs (node:test).
// Run with: node --test scripts/security-headers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	BASE_SECURITY_HEADERS,
	contentSecurityPolicy,
	isAdminPath,
	securityHeadersFor,
} from './deploy/security-headers.mjs';

const directives = (csp) => Object.fromEntries(
	csp.split('; ').map((part) => {
		const [name, ...values] = part.split(' ');
		return [name, values];
	}),
);

test('site pages get every base header plus the CSP', () => {
	const csp = contentSecurityPolicy(null);
	const headers = securityHeadersFor('/contact-us/', csp);
	for (const [name, value] of Object.entries(BASE_SECURITY_HEADERS)) {
		assert.equal(headers[name], value);
	}
	assert.equal(headers['Content-Security-Policy'], csp);
});

test('the TinaCloud admin gets the base headers without the CSP', () => {
	const headers = securityHeadersFor('/admin/index.html', contentSecurityPolicy(null));
	assert.equal(headers['Content-Security-Policy'], undefined);
	assert.equal(headers['X-Frame-Options'], 'SAMEORIGIN');
	assert.ok(isAdminPath('/admin'));
	assert.ok(!isAdminPath('/administrator/'));
});

test('contact form: same-origin POST and native form submit are allowed', () => {
	const d = directives(contentSecurityPolicy(null));
	assert.ok(d['connect-src'].includes("'self'"));
	assert.deepEqual(d['form-action'], ["'self'"]);
	assert.ok(d['script-src'].includes('https://www.google.com'));
	assert.ok(d['script-src'].includes('https://www.gstatic.com/recaptcha/'));
	assert.ok(d['frame-src'].includes('https://www.google.com/recaptcha/'));
});

test('framing is limited to the same origin', () => {
	const d = directives(contentSecurityPolicy(null));
	assert.deepEqual(d['frame-ancestors'], ["'self'"]);
	assert.deepEqual(d['object-src'], ["'none'"]);
});

test('HAR review widget can set its base URL', () => {
	assert.deepEqual(directives(contentSecurityPolicy(null))['base-uri'], ["'self'", 'https://members.har.com']);
});

test('media-only builds allow the Bunny media origin for video', () => {
	assert.deepEqual(directives(contentSecurityPolicy(null))['media-src'], ["'self'"]);
	assert.deepEqual(
		directives(contentSecurityPolicy('https://media.example.com'))['media-src'],
		["'self'", 'https://media.example.com'],
	);
});

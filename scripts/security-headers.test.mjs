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
	assert.deepEqual(securityHeadersFor('/contact-us/', csp), {
		...BASE_SECURITY_HEADERS,
		'Content-Security-Policy': csp,
	});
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
	assert.equal(d['connect-src'][0], "'self'");
	assert.deepEqual(d['form-action'], ["'self'"]);
	// reCAPTCHA v3 loads api.js from www.google.com, which pulls its code
	// from www.gstatic.com/recaptcha/ and runs in a www.google.com/recaptcha/ frame.
	assert.deepEqual(d['script-src'], [
		"'self'",
		"'unsafe-inline'",
		'https://www.googletagmanager.com',
		'https://www.google.com',
		'https://www.googleadservices.com',
		'https://www.gstatic.com/recaptcha/',
		'https://connect.facebook.net',
		'https://bzrcdn.openai.com',
		'https://members.har.com',
		'https://jscloud.net',
	]);
	assert.deepEqual(d['frame-src'], [
		"'self'",
		'https://www.youtube-nocookie.com',
		'https://player.vimeo.com',
		'https://www.googletagmanager.com',
		'https://www.google.com/recaptcha/',
		'https://recaptcha.google.com/recaptcha/',
	]);
});

test('OpenAI ads pixel can load its settings and send events', () => {
	const d = directives(contentSecurityPolicy(null));
	// script-src is compared in full in the contact form test above.
	assert.deepEqual(d['connect-src'], [
		"'self'",
		'https://www.googletagmanager.com',
		'https://*.google-analytics.com',
		'https://*.google.com',
		'https://*.g.doubleclick.net',
		'https://ad.doubleclick.net',
		'https://pagead2.googlesyndication.com',
		'https://www.googleadservices.com',
		'https://www.facebook.com',
		'https://connect.facebook.net',
		'https://bzrcdn.openai.com',
		'https://bzr.openai.com',
		'https://jscloud.net',
		'https://i.ytimg.com',
	]);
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

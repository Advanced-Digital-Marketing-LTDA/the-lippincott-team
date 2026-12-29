// HTTP security headers for the Coolify/Docker Node server
// (scripts/deploy/server.mjs). Dependency-free so node:test can import it.
//
// CSP allowlist sources (audited from the code and the live GTM container):
// - Google Tag Manager GTM-WM5FTV8R (src/layouts/Base.astro) running GA4 with
//   Google Signals, plus Google Ads, per Google's "Use Tag Manager with a
//   Content Security Policy" guide. Meta Pixel is allowlisted for planned
//   tracking.
// - OpenAI ads pixel, loaded by the same GTM container: script and per-pixel
//   settings from bzrcdn.openai.com, events to bzr.openai.com, per OpenAI's
//   "JavaScript Pixel" guide.
// - reCAPTCHA v3 on the contact form (src/components/blocks/ContactForm.astro).
// - HAR review widget, which runs in a srcdoc iframe that inherits this policy
//   and sets <base href="https://members.har.com/">, hence base-uri
//   (src/components/standalone/HarReviewFeed.astro).
// - InLinks (src/components/Footer.astro) loads JSON from jscloud.net.
// - YouTube facade thumbnails/HEAD probe (i.ytimg.com) and youtube-nocookie /
//   Vimeo players (src/components/ui/YouTubeFacade.astro, blocks/Video.astro).
// - Bunny media origin in media-only builds (scripts/cdn-config.mjs).
//
// No upgrade-insecure-requests: every allowlisted origin is already HTTPS,
// and the directive breaks the contact form's redirect when served over
// plain HTTP (local runs of this server).
//
// 'unsafe-inline' is required for scripts: the site ships many is:inline
// scripts and GTM tags inject inline code.

/** Builds the CSP for site pages. `mediaUrl` is the Bunny media origin or null. */
export function contentSecurityPolicy(mediaUrl) {
	const media = mediaUrl ? [mediaUrl] : [];
	const directives = {
		'default-src': ["'self'"],
		'script-src': [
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
		],
		'style-src': ["'self'", "'unsafe-inline'", 'https://members.har.com'],
		'img-src': ["'self'", 'data:', 'blob:', 'https:'],
		'font-src': ["'self'", 'data:', 'https://members.har.com'],
		'connect-src': [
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
		],
		'media-src': ["'self'", ...media],
		'frame-src': [
			"'self'",
			'https://www.youtube-nocookie.com',
			'https://player.vimeo.com',
			'https://www.googletagmanager.com',
			'https://www.google.com/recaptcha/',
			'https://recaptcha.google.com/recaptcha/',
		],
		'object-src': ["'none'"],
		'base-uri': ["'self'", 'https://members.har.com'],
		'form-action': ["'self'"],
		'frame-ancestors': ["'self'"],

	};
	return Object.entries(directives)
		.map(([name, values]) => [name, ...values].join(' '))
		.join('; ');
}

/** Headers sent on every response. */
export const BASE_SECURITY_HEADERS = Object.freeze({
	'Strict-Transport-Security': 'max-age=31536000',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
	'X-Frame-Options': 'SAMEORIGIN',
	'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
});

/** True for the TinaCloud admin app, which is served without the site CSP. */
export function isAdminPath(pathname) {
	return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** Returns the headers for a request path, given the site CSP string. */
export function securityHeadersFor(pathname, csp) {
	if (isAdminPath(pathname)) return { ...BASE_SECURITY_HEADERS };
	return { ...BASE_SECURITY_HEADERS, 'Content-Security-Policy': csp };
}

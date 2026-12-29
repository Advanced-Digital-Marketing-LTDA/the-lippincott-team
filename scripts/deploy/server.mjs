// Coolify/Docker server: Astro's standalone Node handler (static files and
// on-demand routes) with HTTP security headers on every response.
// Astro middleware cannot do this because prerendered pages bypass it.
import http from 'node:http';
import { parseCdnBuildRecord } from '../cdn-config.mjs';
import { contentSecurityPolicy, securityHeadersFor } from './security-headers.mjs';

// Keep @astrojs/node from starting its own listener on import.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
const { handler } = await import('../../dist/server/entry.mjs');

// The media origin comes from the build record, so the CSP matches the
// URLs the pages were rendered with.
const { default: bunnyConfig } = await import('../../dist/client/__bunny_config.json', { with: { type: 'json' } });
const buildRecord = parseCdnBuildRecord(bunnyConfig);
const csp = contentSecurityPolicy(buildRecord.mediaUrl);

const port = Number(process.env.PORT);
const host = process.env.HOST;
if (!Number.isInteger(port) || port <= 0) throw new Error('PORT must be set to a positive integer');
if (!host) throw new Error('HOST must be set');

const server = http.createServer((req, res) => {
	// A malformed address such as `//` parses to null. Throwing here instead
	// would stop the whole process, taking the site down for everyone.
	const url = URL.parse(req.url, 'http://localhost');
	for (const [name, value] of Object.entries(securityHeadersFor(url?.pathname ?? '/', csp))) {
		res.setHeader(name, value);
	}
	if (!url) {
		res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
		res.end('Bad Request');
		return;
	}
	handler(req, res);
});

server.listen(port, host, () => {
	console.log(`[server] listening on http://${host}:${port}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Coolify/Docker server: Astro's standalone Node handler (static files and
// on-demand routes) with HTTP security headers on every response.
// Astro middleware cannot do this because prerendered pages bypass it.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { parseCdnBuildRecord } from '../cdn-config.mjs';
import { contentSecurityPolicy, securityHeadersFor } from './security-headers.mjs';

// Keep @astrojs/node from starting its own listener on import.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
const { handler } = await import('../../dist/server/entry.mjs');

// The media origin comes from the build record, so the CSP matches the
// URLs the pages were rendered with.
const buildRecord = parseCdnBuildRecord(
	JSON.parse(readFileSync(new URL('../../dist/client/__bunny_config.json', import.meta.url), 'utf8')),
);
const csp = contentSecurityPolicy(buildRecord.mediaUrl);

const port = Number(process.env.PORT);
const host = process.env.HOST;
if (!Number.isInteger(port) || port <= 0) throw new Error('PORT must be set to a positive integer');
if (!host) throw new Error('HOST must be set');

const server = http.createServer((req, res) => {
	const { pathname } = new URL(req.url, 'http://localhost');
	for (const [name, value] of Object.entries(securityHeadersFor(pathname, csp))) {
		res.setHeader(name, value);
	}
	handler(req, res);
});

server.listen(port, host, () => {
	console.log(`[server] listening on http://${host}:${port}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

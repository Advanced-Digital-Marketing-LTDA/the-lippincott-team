// Runs the real scripts/deploy/server.mjs against a stub Astro build.
// Run with: node --test scripts/server-malformed-address.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = fileURLToPath(new URL('.', import.meta.url));

async function freePort() {
	const probe = net.createServer().listen(0, '127.0.0.1');
	await once(probe, 'listening');
	const { port } = probe.address();
	probe.close();
	await once(probe, 'close');
	return port;
}

// Raw sockets, because fetch and http.request rewrite or reject bad targets.
function rawRequest(port, target) {
	return new Promise((resolve, reject) => {
		let response = '';
		const socket = net.connect(port, '127.0.0.1', () => {
			socket.write(`GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
		});
		socket.setTimeout(5_000, () => socket.destroy(new Error(`no answer for ${target}`)));
		socket.on('data', (chunk) => { response += chunk; });
		socket.on('error', reject);
		socket.on('close', () => {
			const [head, body = ''] = response.split('\r\n\r\n');
			resolve({ status: Number(head.split(' ')[1]), head: head.toLowerCase(), body });
		});
	});
}

async function startServer(t) {
	const root = await mkdtemp(join(tmpdir(), 'site-server-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	await cp(join(SCRIPTS, 'deploy'), join(root, 'scripts/deploy'), { recursive: true });
	await cp(join(SCRIPTS, 'cdn-config.mjs'), join(root, 'scripts/cdn-config.mjs'));
	await mkdir(join(root, 'dist/server'), { recursive: true });
	await mkdir(join(root, 'dist/client'), { recursive: true });
	await writeFile(join(root, 'dist/server/entry.mjs'), 'export const handler = (req, res) => res.end(`page ${req.url}`);');
	await writeFile(join(root, 'dist/client/__bunny_config.json'), JSON.stringify({
		version: 1, commit: 'a'.repeat(40), mode: 'full-site', mediaUrl: null,
	}));

	const port = await freePort();
	const child = spawn(process.execPath, [join(root, 'scripts/deploy/server.mjs')], {
		env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	t.after(() => child.kill('SIGKILL'));
	let stderr = '';
	child.stderr.on('data', (chunk) => { stderr += chunk; });
	await Promise.race([
		once(child.stdout, 'data'),
		once(child, 'exit').then(() => { throw new Error(`server did not start: ${stderr}`); }),
	]);
	return { port, child, stderr: () => stderr };
}

test('malformed addresses get a 400 and the server keeps serving pages', async (t) => {
	const { port, child, stderr } = await startServer(t);
	for (const target of ['//', '///', '//?a=1', 'http://', 'http://[', '//[::1', '//a:99999/', '//%zz/']) {
		const response = await rawRequest(port, target);
		assert.equal(response.status, 400, target);
		assert.match(response.head, /x-content-type-options: nosniff/, target);
		assert.doesNotMatch(response.body, /page/, target);
		assert.equal(child.exitCode, null, `${target} stopped the server: ${stderr()}`);

		const page = await rawRequest(port, '/about/');
		assert.equal(page.status, 200);
		assert.match(page.head, /content-security-policy: default-src/);
		assert.match(page.body, /page \/about\//);
	}
});

test('any printable address gets an answer and never stops the server', async (t) => {
	const { port, child, stderr } = await startServer(t);
	// Fixed-seed generator, so a failing address can be replayed.
	let seed = 20261229;
	const next = (limit) => {
		seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
		return (seed >>> 8) % limit;
	};
	const pieces = ['/', '//', '\\', ':', '@', '[', ']', '%', '%00', '%2f', '?', '#', '..', 'http:', 'a', '1', '99999', '|', '^', '{'];
	const targets = Array.from({ length: 1_500 }, () =>
		(next(5) ? '/' : '') + Array.from({ length: 1 + next(7) }, () => pieces[next(pieces.length)]).join(''));
	for (let i = 0; i < targets.length; i += 50) {
		const batch = targets.slice(i, i + 50);
		const responses = await Promise.all(batch.map((target) => rawRequest(port, target)));
		responses.forEach(({ status }, n) => assert.ok(status === 200 || status === 400, `${batch[n]} answered ${status}`));
		assert.equal(child.exitCode, null, `server stopped: ${stderr()}`);
	}
	assert.equal((await rawRequest(port, '/')).status, 200);
});

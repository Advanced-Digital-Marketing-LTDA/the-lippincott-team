// Serves the built site on this machine only and runs every browser suite against it.
// Build first (pnpm build:local), then: node scripts/audit/run-browser-tests.mjs
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:net';

if (process.env.LEGACY_REDIRECTS_BASE) {
	throw new Error('This runner serves its own local build. Unset LEGACY_REDIRECTS_BASE.');
}

const freePort = () => new Promise((resolve, reject) => {
	const probe = createServer().once('error', reject).listen(0, '127.0.0.1', () => {
		const { port } = probe.address();
		probe.close(() => resolve(port));
	});
});

const port = await freePort();
const standInPort = await freePort();
const base = `http://127.0.0.1:${port}`;
const env = {
	...process.env,
	PORT: String(port),
	HOST: '127.0.0.1',
	LEGACY_REDIRECTS_BASE: base,
	CONTACT_ALLOWED_ORIGINS: base,
	// Leads go to the stand-in the contact suite runs, with a key that only it knows.
	SIERRA_API_URL: `http://127.0.0.1:${standInPort}/leads`,
	SIERRA_API_KEY: 'browser-test-key',
	SIERRA_STANDIN_PORT: String(standInPort),
	RECAPTCHA_SECRET_KEY: '',
};

const server = spawn(process.execPath, ['scripts/deploy/server.mjs'], { env, stdio: 'inherit' });

async function waitForSite() {
	const deadline = Date.now() + 30_000;
	while (Date.now() < deadline) {
		if (server.exitCode !== null) throw new Error(`The site server exited with code ${server.exitCode}.`);
		const status = await fetch(`${base}/sell/`).then((response) => response.status, () => 0);
		if (status === 200) return;
		await new Promise((resolve) => setTimeout(resolve, 200));
	}
	throw new Error(`The site did not answer at ${base}/sell/ within 30 seconds.`);
}

const failures = [];
try {
	await waitForSite();
	const directory = 'scripts/audit';
	for (const name of readdirSync(directory).filter((file) => file.endsWith('.test.mjs')).sort()) {
		console.log(`\n=== ${name}`);
		const run = spawnSync(process.execPath, ['--test-reporter=tap', `${directory}/${name}`], {
			env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000,
		});
		process.stdout.write(run.stdout ?? '');
		process.stderr.write(run.stderr ?? '');
		const count = (label) => Number(new RegExp(String.raw`^# ${label} (\d+)$`, 'm').exec(run.stdout ?? '')?.[1]);
		if (run.status !== 0) failures.push(`${name} failed`);
		else if (!count('tests') || count('skipped') !== 0 || count('todo') !== 0) failures.push(`${name} did not run all its tests`);
	}
} finally {
	server.kill();
}

if (failures.length) {
	console.error(`\n${failures.join('\n')}`);
	process.exitCode = 1;
}

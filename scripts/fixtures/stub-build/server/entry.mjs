// Stands in for Astro's built handler in scripts/server-malformed-address.test.mjs.
export const handler = (req, res) => {
	res.setHeader('Content-Type', 'text/plain; charset=utf-8');
	res.end(`page ${req.url}`);
};

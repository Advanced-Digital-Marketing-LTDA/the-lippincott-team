import type { APIRoute } from 'astro';

// Legacy alias: /home → /. A route, not a config redirect, so queries are kept.
export const prerender = false;

export const ALL: APIRoute = ({ url, redirect }) =>
	redirect(`/${url.search}`, 301);

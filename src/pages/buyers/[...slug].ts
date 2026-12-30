import type { APIRoute } from 'astro';

// Legacy WordPress URL family: /buyers/* → /buy/. Mirrors the
// public/_redirects rule for non-Netlify hosts.
export const prerender = false;

export const ALL: APIRoute = ({ url, redirect }) =>
	redirect(`/buy/${url.search}`, 301);

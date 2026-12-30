import type { APIRoute } from 'astro';

// Legacy WordPress page: /team-member-page-design/ → /about/. Keeps queries.
export const prerender = false;

export const ALL: APIRoute = ({ url, redirect }) =>
	redirect(`/about/${url.search}`, 301);

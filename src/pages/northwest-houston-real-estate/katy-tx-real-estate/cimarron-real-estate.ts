import type { APIRoute } from 'astro';

// Cimarron community guide was unpublished (the team does not sell there); send
// the old URL to the Katy guide so indexed links do not 404. Keeps queries.
export const prerender = false;

export const ALL: APIRoute = ({ url, redirect }) =>
	redirect(`/northwest-houston-real-estate/katy-tx-real-estate/${url.search}`, 301);

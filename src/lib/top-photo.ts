import type { ImageMetadata } from 'astro';

// Every photo an editor can pick from the repository. Lazy, so a page only
// pulls in the photo it shows.
const uploads = new Map(Object.entries(
	import.meta.glob<ImageMetadata>('/public/uploads/**/*.{jpg,jpeg,png,webp,avif}', { import: 'default' }),
));

export async function loadTopPhoto(path: string): Promise<ImageMetadata> {
	const load = uploads.get(`/public${path}`);
	if (!load) throw new Error(`Top photo "${path}" is not in public/uploads.`);
	return load();
}

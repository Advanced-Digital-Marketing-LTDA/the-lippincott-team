import type { ImageMetadata } from 'astro';
import { findUpload } from './top-photo-size';

// Every photo an editor can pick from the repository. Lazy, so a page only
// pulls in the photo it shows.
const uploads = new Map(Object.entries(
	import.meta.glob<ImageMetadata>('/public/uploads/**/*.{jpg,jpeg,png,webp,avif,gif}', { import: 'default', caseSensitive: false }),
));
const names = new Set(uploads.keys());

/**
 * A page whose top photo is not in the repository must not be published. Main
 * only takes pull requests and each one builds the site (tina-lock.yml), so
 * this stops that pull request and names the photo; the live site is untouched.
 */
export async function loadTopPhoto(path: string): Promise<ImageMetadata> {
	const name = findUpload(names, `/public${path}`);
	const load = name && uploads.get(name);
	if (!load) throw new Error(`Top photo "${path}" is not a JPG, PNG, WebP, AVIF or GIF file in public/uploads.`);
	return load();
}

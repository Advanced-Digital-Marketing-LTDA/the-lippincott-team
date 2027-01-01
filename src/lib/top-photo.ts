import type { ImageMetadata } from 'astro';
import { uploadFile } from './top-photo-size';

// Every photo an editor can pick from the repository. Lazy, so a page only
// pulls in the photo it shows.
const uploads = new Map(Object.entries(
	import.meta.glob<ImageMetadata>('/public/uploads/**/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}', { import: 'default' }),
));

export async function loadTopPhoto(path: string): Promise<ImageMetadata> {
	const load = uploads.get(`/public${uploadFile(path)}`);
	if (!load) throw new Error(`Top photo "${path}" is not a JPG, PNG, WebP or AVIF file in public/uploads.`);
	return load();
}

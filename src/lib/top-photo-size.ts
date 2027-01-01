export interface Size { width: number; height: number }

/** The CSS box a photo covers, as it is on one range of screens. */
export interface Frame {
	/** Media condition for this range; the last frame has none. */
	media?: string;
	/** CSS width of the box. */
	width: string;
	/** Fixed proportions of the box. */
	ratio?: Size;
	/** CSS height of the box, when that does not follow from its width. */
	height?: string;
}

/** Widest copy a top photo needs: full-bleed heroes on large screens. */
export const MAX_TOP_PHOTO_WIDTH = 1920;

/** The photo's own proportions, no wider than a full-bleed hero needs. */
export function fitTopPhoto(photo: Size): Size {
	const width = Math.min(photo.width, MAX_TOP_PHOTO_WIDTH);
	return { width, height: Math.round((photo.height * width) / photo.width) };
}

/**
 * The middle of the photo at full height, at most square and no wider than
 * screens need. Any frame that is taller than wide and centers its photo shows
 * the same picture from this crop.
 */
export function middleCrop(photo: Size): Size {
	return fitTopPhoto({ width: Math.min(photo.width, photo.height), height: photo.height });
}

/**
 * The upload a stored address names, out of all uploads. The address may be the
 * file name as it is, or its web form: percent codes, a query or a fragment.
 * A percent sign that starts no code is part of the name.
 */
export function findUpload(uploads: ReadonlySet<string>, address: string): string | undefined {
	const [path] = address.split(/[?#]/, 1);
	const decoded = path.replace(/(?:%[0-9a-f]{2})+/gi, (codes) => Buffer.from(codes.replaceAll('%', ''), 'hex').toString());
	return [address, decoded].find((name) => uploads.has(name));
}

/** Widths to offer for a photo this wide: common screen steps, never enlarged. */
export function copyWidths(width: number): number[] {
	return [...[640, 750, 828, 1080, 1280, 1668].filter((step) => step < width), width];
}

/**
 * The `sizes` value for a photo that covers its frames (`object-fit: cover`).
 * A photo wider than its frame is drawn wider than the frame and cut off, so
 * the frame's width alone would make browsers pick a copy that is too small.
 */
export function coverSizes(photo: Size, frames: Frame[]): string {
	const proportions = photo.width / photo.height;
	return frames.map(({ media, width, ratio, height }) => {
		let drawn = `calc(${width})`;
		if (ratio) drawn = `calc((${width}) * ${Math.max(1, proportions / (ratio.width / ratio.height)).toFixed(3)})`;
		if (height) drawn = `max(${width}, (${height}) * ${proportions.toFixed(3)})`;
		return media ? `${media} ${drawn}` : drawn;
	}).join(', ');
}

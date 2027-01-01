import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { MAX_TOP_PHOTO_WIDTH, copyWidths, coverSizes, findUpload, fitTopPhoto, middleCrop } from '../src/lib/top-photo-size.ts';

const side = fc.integer({ min: 200, max: 8000 });
const photo = fc.record({ width: side, height: side });
const ratio = fc.record({ width: fc.integer({ min: 1, max: 20 }), height: fc.integer({ min: 1, max: 20 }) });
const px = fc.integer({ min: 100, max: 3000 });

test('a fitted photo keeps its proportions and is never enlarged', async () => {
  await fc.assert(fc.property(photo, (size) => {
    const fitted = fitTopPhoto(size);
    assert.ok(fitted.width <= size.width && fitted.width <= MAX_TOP_PHOTO_WIDTH);
    assert.ok(fitted.width === size.width || fitted.width === MAX_TOP_PHOTO_WIDTH);
    assert.ok(Math.abs(fitted.height - (size.height * fitted.width) / size.width) <= 0.5);
  }));
});

test('the middle crop shows a tall centered frame the same part of the photo', async () => {
  // The part of a centered photo that a frame shows, in photo heights.
  const shown = (size, frame) => {
    const scale = Math.max(frame.width / size.width, frame.height / size.height);
    return { width: frame.width / scale / size.height, height: frame.height / scale / size.height };
  };
  await fc.assert(fc.property(photo, px, px, (size, a, b) => {
    const frame = { width: Math.min(a, b), height: Math.max(a, b) };
    const crop = middleCrop(size);
    assert.ok(crop.width <= Math.min(size.width, crop.height, MAX_TOP_PHOTO_WIDTH) && crop.height <= size.height);
    const [before, after] = [shown(size, frame), shown(crop, frame)];
    assert.ok(Math.abs(before.width - after.width) < 2 / crop.height && Math.abs(before.height - after.height) < 2 / crop.height);
  }));
});

test('offered widths rise to the photo itself and never beyond it', async () => {
  // Photos exactly as wide as an offered step matter too.
  const anyWidth = fc.oneof(side, fc.constantFrom(...copyWidths(MAX_TOP_PHOTO_WIDTH)));
  await fc.assert(fc.property(anyWidth, (width) => {
    const widths = copyWidths(width);
    assert.equal(widths.at(-1), width);
    widths.slice(1).forEach((next, index) => assert.ok(next > widths.at(index)));
  }));
  await fc.assert(fc.property(side, side, (a, b) => {
    assert.ok(copyWidths(Math.min(a, b)).length <= copyWidths(Math.max(a, b)).length);
  }));
});

test('sizes name the width a covering photo is drawn at', async () => {
  // Works out the CSS length that coverSizes writes, for frames given in px:
  // max(width, height * proportions) or calc(width * scale).
  const length = (css) => {
    const [first, second = 1, third] = css.match(/[\d.]+/g).map(Number);
    return css.startsWith('max(') ? Math.max(first, second * third) : first * second;
  };
  const drawn = (size, width, height) => Math.max(width, (height * size.width) / size.height);
  await fc.assert(fc.property(photo, px, px, ratio, (size, width, height, proportions) => {
    const near = (actual, expected) => assert.ok(Math.abs(actual - expected) <= expected * 0.002 + 2, `${actual} vs ${expected}`);
    near(length(coverSizes(size, [{ width: `${width}px`, height: `${height}px` }])), drawn(size, width, height));
    near(length(coverSizes(size, [{ width: `${width}px`, ratio: proportions }])), drawn(size, width, (width * proportions.height) / proportions.width));
    assert.equal(length(coverSizes(size, [{ width: `${width}px` }])), width);
  }));
});

test('an upload is found by its name or its web address, and only when it is there', async () => {
  const name = fc.string({ minLength: 1, unit: 'grapheme' }).filter((text) => !/[/\\]/.test(text));
  const suffix = fc.constantFrom('', '?', '#').chain((mark) => fc.webQueryParameters().map((text) => (mark ? mark + text : '')));
  await fc.assert(fc.property(name, suffix, (text, extra) => {
    const file = `/uploads/${text}.jpg`;
    const other = `/uploads/other ${text}.jpg`;
    const web = file.split('/').map(encodeURIComponent).join('/') + extra;
    for (const address of [file, web]) {
      assert.equal(findUpload(new Set([other, file]), address), file);
      assert.equal(findUpload(new Set([other]), address), undefined);
    }
  }));
});

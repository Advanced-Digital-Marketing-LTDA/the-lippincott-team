import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { sanitizeHref, sanitizeImageSrc } from '@tinacms/astro/sanitize';
import { parseCdnConfig, resolveMediaUrl } from './cdn-config.mjs';
import { isExternal, safeHref } from '../src/lib/url.ts';
import { HERO_MOBILE_MEDIA } from '../src/lib/hero-media.ts';

const site = 'https://thelippincottteam.com';
const path = '/uploads/2026/Photo%20One.webp?version=2#view';
const read = name => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const cases = {
  'components/standalone/HomeBody.astro': ['hero.video', 'hero.videoMobile', 'team.video', 'team.videoPoster', 'testi.video', 'testi.videoPoster', 'card.image'],
  'components/standalone/BuySellBody.astro': ['hero.image'],
  'components/standalone/BlogIndexBody.astro': ['post.heroImage'],
  'components/islands/BlogBody.astro': ['author.photo', 'data.heroImage', 'post.heroImage'],
  'components/islands/TeamBody.astro': ['data.photo', 'data.marketLogo'],
  'components/islands/CommunityBody.astro': ['data.heroImage'],
  'components/ui/Avatar.astro': ['src'],
  'components/blocks/Hero.astro': ['data.backgroundImage', 'data.backgroundVideo', 'data.image.src'],
  'components/blocks/GuideHero.astro': ['stackedImage', 'data.backgroundImage'],
  'components/blocks/Video.astro': ['data.poster', 's.src'],
  'components/blocks/TestimonialShowcase.astro': ['data.poster', 'data.videoUrl'],
  'components/blocks/TeamGrid.astro': ['lead.photo', 'member.photo'],
  'components/blocks/TeamBanner.astro': ['data.backgroundImage'],
  'components/blocks/TrustStrip.astro': ['item.ratingImage', 'item.image', 'item.link'],
  'components/blocks/Split.astro': ['data.image.src'],
  'components/blocks/PhotoCardGrid.astro': ['card.image'],
  'components/blocks/CommunityGrid.astro': ['node.heroImage'],
};
for (const mode of ['full-site', 'media-only']) {
  const config = parseCdnConfig({ PUBLIC_CDN_MODE: mode, PUBLIC_MEDIA_URL: 'https://media.example.invalid' });
  const mediaUrl = value => resolveMediaUrl(value, config, site);
  for (const [file, fields] of Object.entries(cases)) {
    test(`${mode}: ${file} resolves actual media attribute expressions`, () => {
      const source = read(file);
      for (const field of fields) {
        const expressions = [...source.matchAll(/(?:src|srcset|poster|href)=\{([^}]+)\}/g)].map(m => m[1]).filter(e => e.match(/[\w.]+/g).includes(field));
        assert.ok(expressions.length, `${file}: missing ${field}`);
        const scope = { mediaUrl, safeHref, mediaSite: site, src: path, stackedImage: path };
        Object.assign(scope, Object.fromEntries(['data', 'hero', 'team', 'testi', 'card', 'post', 'author', 'lead', 'member', 'item', 'node', 's'].map(name => [name, { video: path, videoMobile: path, posterMobile: path, videoPoster: path, heroImage: path, photo: path, marketLogo: path, backgroundImage: path, backgroundVideo: path, poster: path, videoUrl: path, ratingImage: path, src: path, image: { src: path }, hero: { poster: path, posterMobile: path } }])));
        scope.card.image = scope.item.image = path;
        scope.hero.image = path;
        scope.item.link = path;
        for (const expr of expressions) assert.equal(runInNewContext(expr, scope), mediaUrl(path), `${file}: ${expr}`);
      }
    });
  }
  test(`${mode}: trust-strip links retain navigation and reject unsafe URLs`, () => {
    const expression = read('components/blocks/TrustStrip.astro').match(/href=\{([^}]+)\}/)[1];
    for (const link of ['/about/', '#reviews', 'https://other.test/uploads/a.pdf', 'javascript:alert(1)', '//evil.test/a']) {
      assert.equal(runInNewContext(expression, { item: { link }, mediaUrl, safeHref, mediaSite: site }), mediaUrl(safeHref(link)));
    }
  });
  test(`${mode}: rich-text overrides retain Tina sanitization and resolve owned URLs`, () => {
    for (const [file, attribute, sanitizer] of [['MediaImage', 'src', sanitizeImageSrc], ['MediaLink', 'href', sanitizeHref], ['AboutIntroLink', 'href', sanitizeHref]]) {
      let source;
      try { source = read(`components/mdx/${file}.astro`); } catch { assert.fail(`${file} override missing`); }
      const frontmatter = stripTypeScriptTypes(source.split('---')[1].replace(/^import .+;$/gm, ''));
      const expression = source.match(new RegExp(`${attribute}=\\{([^}]+)\\}`))[1];
      for (const url of [path, 'https://assets.tina.io/uploads/preview.png', 'tel:+17134941818', 'javascript:alert(1)', '//evil.test/a', 'data:image/svg+xml,evil']) {
        const actual = runInNewContext(`${frontmatter}\n${expression}`, { Astro: { props: { url }, site: new URL(site), url: new URL(site) }, mediaUrl, safeHref, isExternal, sanitizeHref, sanitizeImageSrc });
        const expectedSanitized = file === 'AboutIntroLink' && /^tel:/i.test(url) ? safeHref(url) : sanitizer(url);
        assert.equal(actual, mediaUrl(expectedSanitized));
      }
    }
  });
}

test('phones and larger screens each select only their own hero files', () => {
  const home = read('components/standalone/HomeBody.astro');
  const index = read('pages/index.astro');
  const tags = (source, tag, field) => [...source.matchAll(/<(\w+) [^>]*?(?:src|srcset|href)=\{(?:mediaUrl\()?([\w.]+)[^>]*>/g)].filter(m => m[1] === tag && m[2] === field);
  const mediaOf = (source, tag, field, scope) => {
    const found = tags(source, tag, field);
    assert.equal(found.length, 1, `${field}: expected one <${tag}>`);
    const expression = /\bmedia=\{(.+?)\} (?:src|srcset|fetchpriority)=/.exec(found[0][0])?.[1];
    return expression && runInNewContext(expression, { HERO_MOBILE_MEDIA, ...scope });
  };
  const withMobile = { data: { hero: { poster: path, posterMobile: path } } };
  const withoutMobile = { data: { hero: { poster: path } } };

  assert.equal(mediaOf(home, 'source', 'hero.posterMobile'), HERO_MOBILE_MEDIA);
  assert.equal(mediaOf(home, 'source', 'hero.videoMobile'), HERO_MOBILE_MEDIA);
  assert.equal(mediaOf(index, 'link', 'data.hero.posterMobile', withMobile), HERO_MOBILE_MEDIA);
  assert.equal(mediaOf(index, 'link', 'data.hero.poster', withMobile), `not all and ${HERO_MOBILE_MEDIA}`);
  assert.equal(mediaOf(index, 'link', 'data.hero.poster', withoutMobile), undefined);
  // Browsers play the first matching source, so the phone video must come first.
  assert.ok(tags(home, 'source', 'hero.videoMobile')[0].index < tags(home, 'source', 'hero.video')[0].index);
});

test('each hero poster loads from the page host, at the address its preload names', async () => {
  const index = read('pages/index.astro');
  const home = read('components/standalone/HomeBody.astro');
  // Every link, source and img address in the source that reads this field.
  const addresses = (source, field) => [...source.matchAll(/<(?:link|source|img) [^>]*?(?:src|srcset|href)=\{([^}]+)\}/g)]
    .map(m => m[1]).filter(e => e.match(/[\w.]+/g).includes(field));
  const upload = fc.tuple(fc.integer({ min: 2000, max: 2999 }), fc.integer({ min: 10, max: 12 }), fc.stringMatching(/^[a-z0-9][a-z0-9-]{0,20}$/), fc.constantFrom('webp', 'jpg', 'png', 'avif'))
    .map(([year, month, name, type]) => `/uploads/${year}/${month}/${name}.${type}`);
  const config = fc.oneof(
    fc.constant(parseCdnConfig({ PUBLIC_CDN_MODE: 'full-site' })),
    fc.domain().map(host => parseCdnConfig({ PUBLIC_CDN_MODE: 'media-only', PUBLIC_MEDIA_URL: `https://${host}` })),
  );
  await fc.assert(fc.property(upload, upload, config, (poster, posterMobile, cdn) => {
    const hero = { poster, posterMobile };
    const scope = { hero, data: { hero }, mediaSite: site, mediaUrl: value => resolveMediaUrl(value, cdn, site) };
    for (const [field, stored] of Object.entries(hero)) {
      for (const [source, name] of [[index, `data.hero.${field}`], [home, `hero.${field}`]]) {
        const found = addresses(source, name);
        assert.equal(found.length, 1, `${name}: expected one address`);
        const address = new URL(runInNewContext(found[0], scope), site);
        assert.equal(address.href, new URL(stored, site).href, name);
      }
    }
  }));
});

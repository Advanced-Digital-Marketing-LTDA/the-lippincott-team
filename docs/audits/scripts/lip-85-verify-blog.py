"""LIP-85: compare each built article's BlogPosting JSON-LD with its visible content.

Usage: run from the repo root after `pnpm build:local`: python3 -I docs/audits/scripts/lip-85-verify-blog.py
"""
import glob
import html
import json
import os
import re

CANONICAL = re.compile(r'<link rel="canonical" href="([^"]*)"')
ROOT = 'dist/client'
BYLINE = re.compile(r'<b class="block text-sm font-semibold text-ink">([^<]*)</b>')
VISIBLE_DATE = re.compile(r'(Updated|Published)\s*<time datetime="([^"]*)"')


def between(page, opener, closer, start=0):
    """Return (text after the first '>' that ends `opener`, up to `closer`, end index) or None."""
    begin = page.find(opener, start)
    if begin == -1:
        return None
    text_start = page.index('>', begin) + 1
    end = page.index(closer, text_start)
    return page[text_start:end], end


def ld_blocks(page):
    """Return the text of every JSON-LD script block."""
    blocks = []
    position = 0
    while True:
        found = between(page, 'type="application/ld+json"', '</script>', position)
        if not found:
            return blocks
        text, position = found
        blocks.append(text)


def h1_text(page):
    text, _ = between(page, '<h1', '</h1>')
    return html.unescape(re.sub('<[^>]+>', '', text)).strip()


def normalize(iso):
    return (iso or '').replace('.000Z', 'Z')


def blog_postings(page):
    """Parse every JSON-LD block and return the BlogPosting nodes."""
    nodes = []
    for block in ld_blocks(page):
        data = json.loads(block)
        nodes.extend(data if isinstance(data, list) else [data])
    return [n for n in nodes if n.get('@type') == 'BlogPosting']


def date_issue(posting, visible):
    if not visible:
        return 'no visible date'
    label, stamp = visible
    expected = posting.get('dateModified') if label == 'Updated' else posting.get('datePublished')
    if normalize(stamp) != normalize(expected):
        return f'visible {visible} != json {expected}'
    return None


def author_url_issue(posting):
    url = posting.get('author', {}).get('url')
    if url and not os.path.exists(os.path.join(ROOT, urlpath(url), 'index.html')):
        return 'author url not built'
    return None


def urlpath(url):
    return re.sub(r'^https?://[^/]+', '', url).strip('/')


def check_article(page):
    """Return (title, issues) for one article page."""
    postings = blog_postings(page)
    if len(postings) != 1:
        return None, [f'expected 1 BlogPosting, found {len(postings)}']
    posting = postings[0]
    h1 = h1_text(page)
    byline = html.unescape(BYLINE.search(page).group(1)).strip()
    visible = VISIBLE_DATE.search(page)
    checks = [
        None if posting.get('headline') == h1 else 'headline != h1',
        None if posting.get('author', {}).get('name') == byline else 'author != byline',
        None if posting.get('datePublished') else 'no datePublished',
        None if CANONICAL.search(page).group(1) == posting.get('mainEntityOfPage') else 'canonical != mainEntityOfPage',
        date_issue(posting, visible.groups() if visible else None),
        'dateModified before datePublished' if (posting.get('dateModified') or '~') < (posting.get('datePublished') or '') else None,
        author_url_issue(posting),
    ]
    return posting, [c for c in checks if c]


def main():
    clean = 0
    authors = set()
    same_dates = []
    for folder in sorted(glob.glob(os.path.join(ROOT, 'blog', '*/'))):
        slug = os.path.basename(folder.rstrip('/'))
        with open(os.path.join(folder, 'index.html'), encoding='utf8') as handle:
            posting, issues = check_article(handle.read())
        if posting:
            authors.add(posting.get('author', {}).get('name'))
            if posting.get('dateModified') == posting.get('datePublished'):
                same_dates.append(slug)
        if issues:
            print('ISSUE', slug, issues)
        else:
            clean += 1
    print('clean articles:', clean, '| authors:', authors)
    print('dateModified == datePublished:', same_dates)


if __name__ == '__main__':
    main()

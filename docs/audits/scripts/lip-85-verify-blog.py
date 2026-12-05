"""LIP-85: compare each built article's BlogPosting JSON-LD with its visible content.

Usage: python3 -I lip-85-verify-blog.py [dist/client]
"""
import glob
import html
import json
import os
import re
import sys

JSONLD = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S)
CANONICAL = re.compile(r'<link rel="canonical" href="([^"]*)"')
H1 = re.compile(r'<h1[^>]*>(.*?)</h1>', re.S)
BYLINE = re.compile(r'<b class="block text-sm font-semibold text-ink">([^<]*)</b>')
VISIBLE_DATE = re.compile(r'(Updated|Published)\s*<time datetime="([^"]*)"')


def normalize(iso):
    return (iso or '').replace('.000Z', 'Z')


def blog_postings(page):
    """Parse every JSON-LD block and return the BlogPosting nodes."""
    nodes = []
    for block in JSONLD.findall(page):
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


def author_url_issue(posting, root):
    url = posting.get('author', {}).get('url')
    if url and not os.path.exists(os.path.join(root, urlpath(url), 'index.html')):
        return 'author url not built'
    return None


def urlpath(url):
    return re.sub(r'^https?://[^/]+', '', url).strip('/')


def check_article(page, root):
    """Return (title, issues) for one article page."""
    postings = blog_postings(page)
    if len(postings) != 1:
        return None, [f'expected 1 BlogPosting, found {len(postings)}']
    posting = postings[0]
    h1 = html.unescape(re.sub('<[^>]+>', '', H1.search(page).group(1))).strip()
    byline = html.unescape(BYLINE.search(page).group(1)).strip()
    visible = VISIBLE_DATE.search(page)
    checks = [
        None if posting.get('headline') == h1 else 'headline != h1',
        None if posting.get('author', {}).get('name') == byline else 'author != byline',
        None if posting.get('datePublished') else 'no datePublished',
        None if CANONICAL.search(page).group(1) == posting.get('mainEntityOfPage') else 'canonical != mainEntityOfPage',
        date_issue(posting, visible.groups() if visible else None),
        'dateModified before datePublished' if (posting.get('dateModified') or '~') < (posting.get('datePublished') or '') else None,
        author_url_issue(posting, root),
    ]
    return posting, [c for c in checks if c]


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else 'dist/client'
    clean = 0
    authors = set()
    same_dates = []
    for folder in sorted(glob.glob(os.path.join(root, 'blog', '*/'))):
        slug = os.path.basename(folder.rstrip('/'))
        with open(os.path.join(folder, 'index.html'), encoding='utf8') as handle:
            posting, issues = check_article(handle.read(), root)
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

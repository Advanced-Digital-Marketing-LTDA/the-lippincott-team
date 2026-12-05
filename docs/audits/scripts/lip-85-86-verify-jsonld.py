"""LIP-85 and LIP-86: check the built site's JSON-LD (dist/client).

Usage, from the repo root after `pnpm build:local`:
  python3 docs/audits/scripts/lip-85-86-verify-jsonld.py blog     # LIP-85: BlogPosting vs visible content
  python3 docs/audits/scripts/lip-85-86-verify-jsonld.py people   # LIP-86: Person/business/breadcrumb relationships
"""
import glob
import html
import json
import os
import re
import sys

ROOT = 'dist/client'
CANONICAL = re.compile(r'<link rel="canonical" href="([^"]*)"')
TYPE = '@type'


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

BYLINE = re.compile(r'<b class="block text-sm font-semibold text-ink">([^<]*)</b>')
VISIBLE_DATE = re.compile(r'(Updated|Published)\s*<time datetime="([^"]*)"')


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


def text_issues(posting, page):
    """Compare the BlogPosting's text fields with the visible page."""
    byline = html.unescape(BYLINE.search(page).group(1)).strip()
    checks = [
        None if posting.get('headline') == h1_text(page) else 'headline != h1',
        None if posting.get('author', {}).get('name') == byline else 'author != byline',
        None if CANONICAL.search(page).group(1) == posting.get('mainEntityOfPage') else 'canonical != mainEntityOfPage',
    ]
    return [c for c in checks if c]


def date_issues(posting, page):
    """Check the JSON-LD dates exist, are ordered, and match the visible date."""
    visible = VISIBLE_DATE.search(page)
    published = posting.get('datePublished')
    checks = [
        None if published else 'no datePublished',
        date_issue(posting, visible.groups() if visible else None),
        'dateModified before datePublished' if (posting.get('dateModified') or '~') < (published or '') else None,
    ]
    return [c for c in checks if c]


def check_article(page):
    """Return (posting, issues) for one article page."""
    postings = blog_postings(page)
    if len(postings) != 1:
        return None, [f'expected 1 BlogPosting, found {len(postings)}']
    posting = postings[0]
    issues = text_issues(posting, page) + date_issues(posting, page)
    issue = author_url_issue(posting)
    return posting, issues + ([issue] if issue else [])


def children(node):
    """Return the JSON-LD values nested directly inside a dict or list."""
    if isinstance(node, dict):
        return list(node.values())
    return list(node) if isinstance(node, list) else []


def walk(node):
    """Yield every dict in a JSON-LD structure, depth first."""
    stack = [node]
    while stack:
        current = stack.pop()
        if isinstance(current, dict):
            yield current
        stack.extend(reversed(children(current)))


def read_nodes(path):
    with open(path, encoding='utf8') as handle:
        page = handle.read()
    nodes = [n for block in ld_blocks(page) for n in walk(json.loads(block))]
    return page, nodes


def of_type(nodes, type_name):
    return [n for n in nodes if n.get(TYPE) == type_name]


def summary(node):
    keys = (TYPE, '@id', 'name', 'url', 'jobTitle')
    return {k: v for k, v in node.items() if k in keys and not isinstance(v, (dict, list))}


def breadcrumb_names(nodes):
    return [[i.get('name') for i in n.get('itemListElement', [])] for n in of_type(nodes, 'BreadcrumbList')]


def report_page(route):
    _, nodes = read_nodes(os.path.join(ROOT, route.strip('/'), 'index.html'))
    print('##', route, [summary(n) for n in nodes if TYPE in n][:12])
    print(' breadcrumb', breadcrumb_names(nodes))


def report_profile(folder):
    slug = os.path.basename(folder.rstrip('/'))
    page, nodes = read_nodes(os.path.join(folder, 'index.html'))
    people = of_type(nodes, 'Person')
    h1 = h1_text(page)
    canonical_ok = CANONICAL.search(page).group(1).endswith(f'/about/{slug}/')
    types = sorted({str(n[TYPE]) for n in nodes if TYPE in n})
    print('##', slug, '| h1:', h1, '| canon-ok:', canonical_ok)
    print('   types', types, '| person names', {p.get('name') for p in people},
          '| bc', breadcrumb_names(nodes), '| ids', [p.get('@id') for p in people])
    return slug, [p.get('@id') for p in people]

def run_blog():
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


def run_people():
    for route in ('/', '/about/'):
        report_page(route)
    owners = {}
    for folder in sorted(glob.glob(os.path.join(ROOT, 'about', '*/'))):
        slug, ids = report_profile(folder)
        for person_id in ids:
            owners.setdefault(person_id, []).append(slug)
    shared = {k: v for k, v in owners.items() if len(v) > 1}
    print('person @id shared across profiles (None = no @id):', shared)



if __name__ == '__main__':
    modes = {'blog': run_blog, 'people': run_people}
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    if mode not in modes:
        sys.exit('usage: lip-85-86-verify-jsonld.py blog|people')
    modes[mode]()

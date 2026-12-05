"""LIP-86: report Person/business/breadcrumb JSON-LD on the built home, About and profile pages.

Usage: run from the repo root after `pnpm build:local`: python3 -I docs/audits/scripts/lip-86-verify-people.py
"""
import glob
import html
import json
import os
import re

ROOT = 'dist/client'
TYPE = '@type'
CANONICAL = re.compile(r'<link rel="canonical" href="([^"]*)"')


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


def main():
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
    main()

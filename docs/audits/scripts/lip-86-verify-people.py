"""LIP-86: report Person/business/breadcrumb JSON-LD on the built home, About and profile pages.

Usage: python3 -I lip-86-verify-people.py [dist/client]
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
    nodes = [n for block in JSONLD.findall(page) for n in walk(json.loads(block))]
    return page, nodes


def of_type(nodes, type_name):
    return [n for n in nodes if n.get('@type') == type_name]


def summary(node):
    keys = ('@type', '@id', 'name', 'url', 'jobTitle')
    return {k: v for k, v in node.items() if k in keys and not isinstance(v, (dict, list))}


def breadcrumb_names(nodes):
    return [[i.get('name') for i in n.get('itemListElement', [])] for n in of_type(nodes, 'BreadcrumbList')]


def report_page(root, route):
    _, nodes = read_nodes(os.path.join(root, route.strip('/'), 'index.html'))
    print('##', route, [summary(n) for n in nodes if '@type' in n][:12])
    print(' breadcrumb', breadcrumb_names(nodes))


def report_profile(root, folder):
    slug = os.path.basename(folder.rstrip('/'))
    page, nodes = read_nodes(os.path.join(folder, 'index.html'))
    people = of_type(nodes, 'Person')
    h1 = html.unescape(re.sub('<[^>]+>', '', H1.search(page).group(1))).strip()
    canonical_ok = CANONICAL.search(page).group(1).endswith(f'/about/{slug}/')
    types = sorted({str(n['@type']) for n in nodes if '@type' in n})
    print('##', slug, '| h1:', h1, '| canon-ok:', canonical_ok)
    print('   types', types, '| person names', {p.get('name') for p in people},
          '| bc', breadcrumb_names(nodes), '| ids', [p.get('@id') for p in people])
    return slug, [p.get('@id') for p in people]


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else 'dist/client'
    for route in ('/', '/about/'):
        report_page(root, route)
    owners = {}
    for folder in sorted(glob.glob(os.path.join(root, 'about', '*/'))):
        slug, ids = report_profile(root, folder)
        for person_id in ids:
            owners.setdefault(person_id, []).append(slug)
    shared = {k: v for k, v in owners.items() if len(v) > 1}
    print('person @id shared across profiles (None = no @id):', shared)


if __name__ == '__main__':
    main()

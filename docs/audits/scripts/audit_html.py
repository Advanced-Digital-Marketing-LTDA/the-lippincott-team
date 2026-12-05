"""Shared helpers for the audit scripts that read the built site in dist/client."""
import html
import re

ROOT = 'dist/client'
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

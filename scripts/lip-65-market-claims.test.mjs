import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('shared data tables retain accessible captions, scoped headers, and left-aligned row labels', async () => {
  const table = await readFile(new URL('../src/components/blocks/DataTable.astro', import.meta.url), 'utf8');
  assert.match(table, /<caption class="sr-only">\{tableCaption\}<\/caption>/);
  assert.match(table, /<th scope="col"/);
  assert.match(table, /<th scope="row"[^\n]*class=\{`\$\{cellClass\} text-left`\}/);
});

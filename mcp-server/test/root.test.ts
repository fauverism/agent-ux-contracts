import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveCatalogRoot } from '../src/root.js';

test('catalog root: override, then bundled catalog/, then repo root', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'catalog-root-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const dist = join(repo, 'mcp-server', 'dist');
  const catalog = join(repo, 'mcp-server', 'catalog');
  mkdirSync(dist, { recursive: true });

  assert.equal(resolveCatalogRoot(dist), repo, 'checkout without a bundle');
  mkdirSync(catalog);
  assert.equal(resolveCatalogRoot(dist), catalog, 'bundled catalog');
  assert.equal(resolveCatalogRoot(dist, '/elsewhere'), '/elsewhere', 'override wins');
});

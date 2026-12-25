/**
 * Copies the files the server reads at runtime into mcp-server/catalog/, so
 * the npm package works without the repo around it (DESIGN.md amendment 21).
 * The layout mirrors the repo root. `--clean` only removes the copy.
 *
 * Reference tests are included on purpose: scaffold_pattern returns them.
 */
import { chmodSync, cpSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(packageRoot, '..');
const catalogRoot = join(packageRoot, 'catalog');

/** Must match the file names scaffold.ts reads for each framework. */
const IMPLEMENTATION_FILES = {
  react: (name) => [`${name}.tsx`, `${name}.test.tsx`, 'COMPLIANCE.md'],
  vanilla: (name) => [`${name}.js`, `${name}.test.mjs`, 'COMPLIANCE.md'],
};

const pascalName = (id) =>
  id
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');

// cpSync throws on a missing source, so an incomplete catalog fails the pack.
const copy = (...segments) =>
  cpSync(join(repoRoot, ...segments), join(catalogRoot, ...segments));

rmSync(catalogRoot, { recursive: true, force: true });

if (!process.argv.includes('--clean')) {
  copy('schema', 'pattern-contract.schema.json');
  copy('scripts', 'setup-dom.mjs');

  const ids = readdirSync(join(repoRoot, 'patterns'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  for (const id of ids) {
    copy('patterns', id, 'pattern.contract.json');
    copy('patterns', id, 'doc.mdx');
    const contract = JSON.parse(
      readFileSync(join(repoRoot, 'patterns', id, 'pattern.contract.json'), 'utf8'),
    );
    for (const framework of contract.implementations) {
      const filesFor = IMPLEMENTATION_FILES[framework];
      if (!filesFor) throw new Error(`${id}: no bundling rule for framework "${framework}"`);
      for (const file of filesFor(pascalName(id))) copy('patterns', id, framework, file);
    }
  }

  // tsc keeps the shebang but not the executable bit.
  chmodSync(join(packageRoot, 'dist', 'index.js'), 0o755);
  // stderr: `npm pack --json` output on stdout must stay parseable.
  console.error(`Bundled ${ids.length} patterns into catalog/.`);
}

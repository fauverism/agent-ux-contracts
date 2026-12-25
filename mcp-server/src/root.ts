/**
 * Where the catalog lives (DESIGN.md amendment 21). The root is a directory
 * containing patterns/, schema/, and scripts/setup-dom.mjs.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * @param moduleDir directory of the running entry point (src/ or dist/)
 * @param override AGENT_UX_CONTRACTS_ROOT, when set
 */
export function resolveCatalogRoot(moduleDir: string, override?: string): string {
  if (override !== undefined) return resolve(override);
  // npm package: the catalog is bundled beside dist/.
  const bundled = join(moduleDir, '..', 'catalog');
  if (existsSync(bundled)) return resolve(bundled);
  // Checkout: src/ or dist/ → mcp-server/ → repo root.
  return resolve(moduleDir, '..', '..');
}

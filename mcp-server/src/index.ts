#!/usr/bin/env node
/**
 * Entry point: stdio transport. The catalog root is AGENT_UX_CONTRACTS_ROOT,
 * else the catalog/ bundled in the npm package, else the repo root.
 */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { resolveCatalogRoot } from './root.js';
import { createServer } from './server.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolveCatalogRoot(here, process.env.AGENT_UX_CONTRACTS_ROOT);

const { server } = createServer({ repoRoot });

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('agent-ux-contracts MCP server ready (stdio).\n');

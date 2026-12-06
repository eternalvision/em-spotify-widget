import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/**
 * Serves the fixture pages on port 5190. `.compare.local/` is the one public folder, so the two
 * builds are under `/2x/` and `/3x/` (plan 3.7). The Worker routes are not served.
 */
export default defineConfig({
  root: here('.'),
  publicDir: here('../../../.compare.local'),
  appType: 'mpa',
  server: { host: '127.0.0.1', port: 5190, strictPort: true, hmr: false },
});

import { version } from './package.json';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;
export default defineConfig({
  plugins: [
    tailwindcss(),
    svelte(),
    { name: 'sow-version', transformIndexHtml: html => html.replace('%SOW_VERSION%', version) }
  ],
  define: {
    __SOW_BUILD_STAMP__: JSON.stringify(
      new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    ),
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || '127.0.0.1',
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: [
        '**/src-tauri/**',
        '**/app/**',
        '**/app-data',
        '**/app-data/**',
        '**/EBWebView/**',
        '**/Backups/**',
        '**/logs/**',
        '**/*.dll',
        '**/*.exe',
      ],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
});
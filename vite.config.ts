import path from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), svelte()],
  resolve: {
    alias: [
      // CLI-generated ui/ files import "$lib/utils.ts.js"; map to the TS source.
      { find: '$lib/utils.ts.js', replacement: path.resolve('./src/lib/utils.ts') },
      { find: '$lib', replacement: path.resolve('./src/lib') },
    ],
  },
});

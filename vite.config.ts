import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { webPage } from './vite-web.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), webPage()],
  // Relative, so that the same files work in any folder of any host.
  base: './',
  resolve: {
    alias: {
      lactatelab: fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'packages/*/test/**/*.test.ts'],
  },
})

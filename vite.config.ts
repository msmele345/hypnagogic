import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { checkedCatalog, firstLoadBudget } from './tools/build/checks.ts'
import vercel from './vercel.json' with { type: 'json' }

export default defineConfig({
  plugins: [
    react(),
    checkedCatalog(new URL('./src/catalog/catalog.json', import.meta.url)),
    firstLoadBudget(120),
  ],
  // The security policy blocks inlined files, so every font stays a file of its own.
  build: { assetsInlineLimit: 0 },
  // Local previews send the same headers as Vercel, so the browser tests cover the real policy.
  preview: {
    headers: Object.fromEntries(vercel.headers.flatMap(({ headers }) => headers.map(({ key, value }) => [key, value]))),
  },
})

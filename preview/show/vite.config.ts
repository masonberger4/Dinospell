import { defineConfig } from 'vite'

// The show kit's test page (preview/show/index.html): Bip, a surprise crate and
// the sample show between questions. Not part of the game.
//   look at it:  npx vite -c preview/show/vite.config.ts
//   build it:    npx vite build -c preview/show/vite.config.ts
export default defineConfig({
  root: 'preview/show',
  base: './',
  build: { outDir: '../../dist-preview/show', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  define: { __AUDIO_VERSIONS__: JSON.stringify({ sounds: {}, voice: {}, words: {} }) },
})
